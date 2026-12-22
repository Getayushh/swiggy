from contextlib import asynccontextmanager
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

load_dotenv()

from adapters.swiggy_mcp import swiggy_mcp
from db.database import check_db_health, get_db_path, is_ephemeral_warning_applicable
from db.seed import seed_database
from routes.api import router

DEFAULT_ALLOWED_ORIGINS = [
    "https://swiggy-mauve-xi.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def parse_allowed_origins() -> list[str]:
    raw = os.getenv("CORS_ALLOWED_ORIGINS", "")
    if not raw.strip():
        return list(DEFAULT_ALLOWED_ORIGINS)
    origins: list[str] = []
    for item in raw.split(","):
        origin = item.strip().rstrip("/")
        # Never allow wildcard origins when allow_credentials=True.
        if not origin or origin == "*":
            continue
        if origin not in origins:
            origins.append(origin)
    return origins or list(DEFAULT_ALLOWED_ORIGINS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_database(force=False)
    yield


app = FastAPI(
    title="Piggyback API (Swiggy Food for Thought 2.0 — JIIT Noida)",
    version="1.1.0",
    lifespan=lifespan,
)

ALLOWED_ORIGINS = parse_allowed_origins()
CORS_ORIGIN_REGEX = (os.getenv("CORS_ALLOWED_ORIGIN_REGEX", "").strip() or None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Demo-Reset-Token"],
)

app.include_router(router)


@app.get("/")
def root():
    mcp_status = swiggy_mcp.get_status()
    return {
        "status": "ok",
        "service": "piggyback-backend",
        "campus": "JIIT Noida Campus",
        "version": app.version,
        "docs": "/docs",
        "openapi": "/openapi.json",
        "health": "/health",
        "api_prefix": "/api",
        "mcp_mode": mcp_status["mode"],
    }


@app.get("/health")
def health():
    db_ok, db_error = check_db_health()
    mcp_status = swiggy_mcp.get_status()
    payload = {
        "status": "ok" if db_ok else "error",
        "service": "piggyback-backend",
        "database": "ok" if db_ok else "error",
        "db_path_configured": bool(os.getenv("PIGGYBACK_DB_PATH", "").strip()),
        "ephemeral_storage_warning": is_ephemeral_warning_applicable(),
        "mcp_mode": mcp_status["mode"],
        "cors_allowed_origins_count": len(ALLOWED_ORIGINS),
    }
    if db_error:
        payload["database_error"] = db_error
        return JSONResponse(status_code=503, content=payload)
    return payload
