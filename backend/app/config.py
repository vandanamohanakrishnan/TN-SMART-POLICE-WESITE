import secrets
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = "sqlite:///./tn_police.db"
    # Random per start unless set in .env, so no secret is ever committed.
    secret_key: str = Field(default_factory=lambda: secrets.token_urlsafe(48))
    admin_password: str = "DemoAdmin@123"
    access_token_minutes: int = 60
    cors_origins: str = "http://localhost:5173"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

settings = Settings()
