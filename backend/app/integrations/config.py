from functools import lru_cache
from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class IntegrationSettings(BaseSettings):
    """Environment-based configuration for external API integrations."""

    api_timeout_seconds: float = Field(default=15.0, gt=0.0, le=120.0)
    api_max_retries: int = Field(default=2, ge=0, le=5)
    llm_provider: str | None = Field(default=None)
    llm_api_key: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("LLM_API_KEY", "GEMINI_API_KEY"),
    )
    llm_model: str = Field(default="gemini-2.5-flash")
    llm_base_url: str = Field(default="https://generativelanguage.googleapis.com")
    llm_temperature: float = Field(default=0.3, ge=0.0, le=2.0)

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

    def resolved_provider(self) -> str:
        """Return normalized provider name (defaults to 'gemini' when key is set)."""
        if self.llm_provider and self.llm_provider.strip():
            return self.llm_provider.strip().lower()
        return "gemini"


@lru_cache
def get_integration_settings() -> IntegrationSettings:
    """Return cached integration settings loaded from environment variables."""
    return IntegrationSettings()
