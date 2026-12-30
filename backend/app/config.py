from pathlib import Path
from pydantic_settings import BaseSettings

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    JWT_SECRET: str = "localpulse-dev-secret-key-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7
    CORS_ORIGINS: str = "http://localhost:3000"

    # Sarvam AI speech-to-text (saaras:v4 in translate mode)
    SARVAM_API_KEY: str = ""
    SARVAM_STT_URL: str = "https://api.sarvam.ai/speech-to-text"

    # Groq fast free-tier AI engine (primary when GROQ_API_KEY is set)
    GROQ_API_KEY: str = ""
    GROQ_BASE_URL: str = "https://api.groq.com/openai/v1"
    GROQ_TEXT_MODEL: str = "openai/gpt-oss-20b"
    GROQ_WHISPER_MODEL: str = "whisper-large-v3-turbo"

    # Unified Gemini API intelligence layer (fallback when Groq unavailable)
    GEMINI_API_KEY: str = ""
    GEMINI_PARSER_MODEL: str = "gemini-3.5-flash-lite"
    LLM_TIMEOUT_SECONDS: float = 15.0

    # Supabase project config (Auth token verification + Storage photo uploads)
    SUPABASE_URL: str = "https://cdalbyuzqklujdsfzdie.supabase.co"
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "shop-photos"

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
        required_defaults = [
            "https://localpulse-wine.vercel.app",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
        configured = [
            o.strip().rstrip("/")
            for o in (self.CORS_ORIGINS or "").split(",")
            if o.strip()
        ]
        return list(dict.fromkeys(configured + required_defaults))


settings = Settings()
