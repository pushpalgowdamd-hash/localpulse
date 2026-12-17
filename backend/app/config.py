from pathlib import Path
from pydantic_settings import BaseSettings

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    JWT_SECRET: str = "localpulse-dev-secret-key-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7
    CORS_ORIGINS: str = "http://localhost:3000"

    model_config = {
        "env_file": str(BACKEND_DIR / ".env"),
        "extra": "ignore",
    }

    @property
    def sqlalchemy_database_url(self) -> str:
        url = (self.DATABASE_URL or "").strip()
        if not url:
            raise RuntimeError(
                "DATABASE_URL is missing. Configure a Supabase PostgreSQL URI in backend/.env."
            )
        if url.startswith("sqlite"):
            raise RuntimeError(
                "SQLite fallback is disabled. DATABASE_URL must point to PostgreSQL/PostGIS."
            )
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
