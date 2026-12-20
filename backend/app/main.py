from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal, engine
from app.services.gemini_service import evaluate_shop_reliability
from app.models import Shop, User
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


def ensure_demo_customer():
    """Idempotently seed the configurable demo customer account on startup."""
    db = SessionLocal()
    try:
        phone = (settings.DEMO_CUSTOMER_PHONE or "919800000099").strip()
        existing = db.query(User).filter(User.phone == phone).first()
        if not existing:
            db.add(
                User(
                    name=(settings.DEMO_CUSTOMER_NAME or "Demo Customer").strip(),
                    phone=phone,
                    role="customer",
                )
            )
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

    ensure_demo_customer()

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

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "X-Matched-Radius-Km",
        "X-Search-Source",
        "X-Canonical-Query",
    ],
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
