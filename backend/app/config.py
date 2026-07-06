from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)


class Settings(BaseSettings):
    """Application settings, overridable via environment or a .env file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "SplitMate"
    database_url: str = f"sqlite:///{BASE_DIR / 'splitmate.db'}"

    # Public base URL of THIS backend (used to build invite links / proof URLs).
    public_base_url: str = "http://localhost:8000"
    # Where the frontend lives (invite acceptance redirects here).
    frontend_base_url: str = "http://localhost:5173"

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # WhatsApp provider: "link" (default, generates wa.me click-to-chat links)
    # or "twilio" (sends real messages via the Twilio WhatsApp API).
    whatsapp_provider: str = "link"

    # Twilio settings (only needed when whatsapp_provider == "twilio").
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_whatsapp_from: str = ""  # e.g. "whatsapp:+14155238886"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
