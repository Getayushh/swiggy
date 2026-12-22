import os
import sqlite3
from pathlib import Path
from typing import Optional, Tuple

DB_PATH = Path(os.getenv("PIGGYBACK_DB_PATH", Path(__file__).resolve().parent.parent / "piggyback.db"))
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def get_db_path() -> Path:
    return DB_PATH


def is_ephemeral_warning_applicable() -> bool:
    is_render = os.getenv("RENDER", "").strip().lower() in ("true", "1", "yes")
    custom_path = os.getenv("PIGGYBACK_DB_PATH", "").strip()
    return is_render and not custom_path


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
            conn.executescript(f.read())
        conn.commit()
    finally:
        conn.close()


def check_db_health() -> Tuple[bool, Optional[str]]:
    try:
        conn = get_connection()
        try:
            conn.execute("SELECT 1").fetchone()
            return True, None
        finally:
            conn.close()
    except Exception as exc:
        return False, str(exc)
