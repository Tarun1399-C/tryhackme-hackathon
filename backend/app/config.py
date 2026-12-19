"""Application settings and security configuration."""

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    """Central configuration loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "BriefReady API"
    APP_VERSION: str = "2.0.0"
    APP_ENV: str = "development"
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
    DATABASE_URL: str = f"sqlite:///{(DATA_DIR / 'briefready.db').as_posix()}"

    # AI Integration (optional; falls back to clearly-labelled deterministic demo mode)
    LLM_PROVIDER: str = "auto"  # auto | openai | gemini
    OPENAI_API_KEY: str = ""
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    OPENAI_MODEL: str = "gpt-4o-mini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"

    # Input & Rate Limits
    MAX_REQUEST_CHARS: int = 25000
    MIN_REQUEST_CHARS: int = 15
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = 30
    LLM_TIMEOUT_SECONDS: int = 35

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def has_live_ai_key(self) -> bool:
        provider = self.LLM_PROVIDER.lower().strip()
        if provider == "openai":
            return bool(self.OPENAI_API_KEY.strip())
        if provider == "gemini":
            return bool(self.GEMINI_API_KEY.strip())
        return bool(self.OPENAI_API_KEY.strip() or self.GEMINI_API_KEY.strip())


settings = Settings()
