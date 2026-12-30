from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_JWT_FALLBACK = "reclaim-dev-secret-change-in-production"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "RECLAIM — CodeSolstice API"
    app_env: str = "development"
    log_level: str = "INFO"
    cors_origins: str = ""
    database_url: str = (
        "postgresql+psycopg://reclaim:reclaim_dev_password@localhost:5432/reclaim_db"
    )
    jwt_secret_key: str = _DEV_JWT_FALLBACK
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    ai_service_url: str = ""
    ai_service_api_key: str = ""
    ai_service_timeout_seconds: float = 45.0
    voice_max_upload_bytes: int = 10_485_760
    voice_max_duration_seconds: int = 30
    voice_timeout_seconds: float = 30.0
    voice_long_tts_timeout_seconds: float = 90.0
    voice_rate_limit_per_minute: int = 20
    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"
    sarvam_stt_model: str = "saaras:v4"
    sarvam_tts_model: str = "bulbul:v4-flash"
    sarvam_tts_speaker: str = "shubh_enhi_ads"
    sarvam_tts_codec: str = "wav"
    sarvam_tts_sample_rate: int = 22050
    live_search_enabled: bool = False
    live_search_provider: str = "gemini"
    live_search_timeout_seconds: float = 8.0
    live_search_max_requests_per_turn: int = 1
    live_search_max_results: int = 3
    tavily_api_key: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def validate_production_security(self) -> None:
        """Fail fast in production if insecure or weak JWT defaults remain."""
        if self.app_env.lower() == "production":
            secret = self.jwt_secret_key.strip()
            if secret == _DEV_JWT_FALLBACK or len(secret) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be at least 32 characters and not use the "
                    "development default in production."
                )


@lru_cache
def get_settings() -> Settings:
    return Settings()
