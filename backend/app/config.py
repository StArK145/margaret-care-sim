from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    groq_api_key: str = ""
    cors_origins: str = "http://localhost:5173"

    primary_llm_model: str = "openai/gpt-oss-120b"
    fallback_llm_models: str = "openai/gpt-oss-20b,qwen/qwen3.8-27b"
    stt_model: str = "whisper-large-v3-turbo"

    session_ttl_seconds: int = 1800  # 30 minutes
    llm_timeout_seconds: float = 20.0
    max_turn_tokens: int = 400
    max_eval_tokens: int = 700
    rolling_window_turns: int = 10

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def llm_model_chain(self) -> list[str]:
        candidates = [
            self.primary_llm_model.strip(),
            *(m.strip() for m in self.fallback_llm_models.split(",")),
        ]
        seen: set[str] = set()
        chain: list[str] = []
        for model in candidates:
            if model and model not in seen:
                seen.add(model)
                chain.append(model)
        return chain


settings = Settings()
