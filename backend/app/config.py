import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "Dhiru Art API")
    APP_ENV: str = os.getenv("APP_ENV", "development")
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'dhiru_art.db').as_posix()}")

    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "dhiru-art-dev-secret-change-in-prod-9881736179")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

    CORS_ORIGINS: list[str] = [
        o.strip() for o in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5500,http://127.0.0.1:5500,http://localhost:8000,http://127.0.0.1:8000"
        ).split(",") if o.strip()
    ]

    MAX_UPLOAD_BYTES: int = int(os.getenv("MAX_UPLOAD_MB", "10")) * 1024 * 1024
    UPLOAD_DIR: Path = Path(__file__).resolve().parent / "uploads"

    RAZORPAY_KEY_ID: str = os.getenv("RAZORPAY_KEY_ID", "").strip()
    RAZORPAY_KEY_SECRET: str = os.getenv("RAZORPAY_KEY_SECRET", "").strip()

    SEED_ARTIST_EMAIL: str = os.getenv("SEED_ARTIST_EMAIL", "artist@dhiruart.com")
    SEED_ARTIST_PASSWORD: str = os.getenv("SEED_ARTIST_PASSWORD", "DhiruArt@2026")


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
