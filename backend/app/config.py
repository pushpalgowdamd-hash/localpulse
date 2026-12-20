from pathlib import Path
from pydantic_settings import BaseSettings

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    JWT_SECRET: str = "localpulse-dev-secret-key-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7
    CORS_ORIGINS: str = "http://localhost:3000"

    # LLM & Embedding APIs (lightweight, zero local PyTorch weights)
    GEMINI_API_KEY: str = ""
    OPENROUTER_API_KEY: str = ""
    GEMINI_PARSER_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-2"
    GEMINI_EMBEDDING_DIM: int = 768
    LLM_TIMEOUT_SECONDS: float = 4.0

    # Supabase Storage (for vendor shop photo uploads)
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "shop-photos"

    # Configurable demo accounts (safe non-admin defaults)
    DEMO_OTP: str = "123456"
    DEMO_CUSTOMER_PHONE: str = "919800000099"
    DEMO_CUSTOMER_NAME: str = "Demo Customer"
    DEMO_VENDOR_PHONE: str = "919800000005"
    DEMO_ADMIN_PHONE: str = "919999999999"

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
