from functools import lru_cache
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class IntegrationSettings(BaseSettings):
    """Environment-based configuration for external API integrations."""

    api_timeout_seconds: float = Field(default=15.0, gt=0.0, le=120.0)
    api_max_retries: int = Field(default=2, ge=0, le=5)
    llm_provider: str | None = Field(default=None)
    llm_api_key: SecretStr | None = Field(default=None)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def has_llm_credentials(self) -> bool:
        """Return True only when both provider and non-empty API key are set."""
        if not self.llm_provider or not self.llm_provider.strip():
            return False
        if self.llm_api_key is None:
            return False
        return bool(self.llm_api_key.get_secret_value().strip())


@lru_cache
def get_integration_settings() -> IntegrationSettings:
    """Return cached integration settings loaded from environment variables."""
    return IntegrationSettings()
