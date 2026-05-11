from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://livepatch:livepatch_dev@localhost:5432/livepatch"
    DATABASE_URL_SYNC: str = "postgresql://livepatch:livepatch_dev@localhost:5432/livepatch"
    REDIS_URL: str = "redis://localhost:6379/0"
    VALIDATION_VM_HOST: str = "192.168.68.100"
    VALIDATION_VM_USER: str = "devalt"
    VALIDATION_VM_PASSWORD: str = ""
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    model_config = {"env_file": ".env"}


settings = Settings()
