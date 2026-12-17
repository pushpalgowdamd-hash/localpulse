from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import get_db
from app.models import User
from app.schemas import DbHealthResponse

router = APIRouter(prefix="/health", tags=["health"])


@router.get("/db", response_model=DbHealthResponse)
def check_database_health(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        postgis_row = db.execute(
            text("SELECT extversion FROM pg_extension WHERE extname = 'postgis';")
        ).first()
        postgis_ver = str(postgis_row[0]) if postgis_row else None

        counts = {}
        for tbl in (
            "shops",
            "products",
            "search_logs",
            "stock_reports",
            "reservations",
            "whatsapp_update_logs",
        ):
            val = db.execute(text(f"SELECT COUNT(*) FROM {tbl};")).scalar_one()
            counts[tbl] = int(val)

        return DbHealthResponse(
            engine="postgresql",
            postgis=bool(postgis_ver),
            postgis_version=postgis_ver,
            table_counts=counts,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Supabase PostgreSQL health check failed: {exc}",
        )
