import logging
from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal, engine
from app.services.gemini_service import evaluate_shop_reliability
from app.models import Shop
from app.routers import (
    admin,
    analytics,
    auth,
    health,
    products,
    reports,
    reservations,
    search,
    shops,
    uploads,
    whatsapp,
)

scheduler = BackgroundScheduler()


def refresh_reliability_scores():
    db = SessionLocal()
    try:
        for shop in db.query(Shop).all():
            evaluate_shop_reliability(db, shop.id)
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail loudly if Supabase PostgreSQL or PostGIS is unreachable
    with engine.connect() as conn:
        conn.execute(text("SELECT 1;"))
        postgis = conn.execute(
            text("SELECT extversion FROM pg_extension WHERE extname = 'postgis';")
        ).first()
        if not postgis:
            raise RuntimeError("PostGIS extension is not enabled on the Supabase database.")
        conn.execute(text("ALTER TABLE shops ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT FALSE;"))
        conn.execute(text("ALTER TABLE shops ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"))
        conn.commit()

    if not scheduler.running:
        scheduler.add_job(
            refresh_reliability_scores,
            "interval",
            minutes=15,
            id="ttl_reliability_refresh",
            replace_existing=True,
        )
        scheduler.start()
    yield
    if scheduler.running:
        scheduler.shutdown(wait=False)


app = FastAPI(
    title="LocalPulse API",
    description="Local Business Promotion & Market Analytics Portal API (Supabase PostgreSQL + PostGIS)",
    version="2.0.0",
    lifespan=lifespan,
)

logger = logging.getLogger(__name__)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    headers: dict[str, str] = {}
    origin = (request.headers.get("origin") or "").rstrip("/")
    if origin and origin in settings.cors_origin_list:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
        headers["Vary"] = "Origin"
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error ({exc.__class__.__name__})"},
        headers=headers,
    )


API_PREFIX = "/api/v1"
app.include_router(health.router, prefix=API_PREFIX)
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(shops.router, prefix=API_PREFIX)
app.include_router(search.router, prefix=API_PREFIX)
app.include_router(products.router, prefix=API_PREFIX)
app.include_router(reservations.router, prefix=API_PREFIX)
app.include_router(reports.router, prefix=API_PREFIX)
app.include_router(analytics.router, prefix=API_PREFIX)
app.include_router(admin.router, prefix=API_PREFIX)
app.include_router(uploads.router, prefix=API_PREFIX)
app.include_router(whatsapp.router, prefix=API_PREFIX)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "localpulse-api", "engine": "postgresql"}


# Added last so CORSMiddleware is the outermost wrapper on all responses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "X-Matched-Radius-Km",
        "X-Search-Source",
        "X-Canonical-Query",
        "X-Nearby-Cache",
    ],
)
