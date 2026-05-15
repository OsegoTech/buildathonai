"""Environment config helpers. Lazy — no validation at import time."""
from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()


GEMMA_MODEL_ID_DEFAULT = "google/gemma-4-31b-it:free"


def require_env(name: str) -> str:
    val = os.environ.get(name)
    if not val:
        raise RuntimeError(
            f"Missing required env var: {name}. "
            f"Copy backend/.env.example to backend/.env and fill in values."
        )
    return val


def gemma_model_id() -> str:
    return os.environ.get("GEMMA_MODEL_ID", GEMMA_MODEL_ID_DEFAULT)


def frontend_origin() -> str:
    return os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000")
