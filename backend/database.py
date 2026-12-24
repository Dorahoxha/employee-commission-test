"""Small connection layer. PostgreSQL and SQLite share the same commission SQL."""
from contextlib import contextmanager
import os
from pathlib import Path
import re
import sqlite3
from threading import Lock

ROOT = Path(__file__).resolve().parent.parent
SQL_DIR = ROOT / "database"
HERE = Path(__file__).resolve().parent
_INIT_LOCK = Lock()

# Works without dotenv in the quick-start environment.
try:
    from dotenv import load_dotenv
    load_dotenv(HERE / ".env")
except ImportError:
    if (HERE / ".env").exists():
        for line in (HERE / ".env").read_text().splitlines():
            if line.strip() and not line.lstrip().startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def mode():
    value = os.getenv("DB_MODE", "sqlite").lower()
    if value not in {"sqlite", "postgres"}:
        raise ValueError("DB_MODE must be sqlite or postgres")
    return value


@contextmanager
def connect():
    if mode() == "sqlite":
        path = os.getenv("SQLITE_PATH", str(HERE / "demo.sqlite3"))
        conn = sqlite3.connect(path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        # Initialize only a fresh database; do not restore previously deleted records.
        with _INIT_LOCK:
            exists = conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='employees'").fetchone()
            if not exists:
                conn.executescript("BEGIN;\n" + (SQL_DIR / "tables.sql").read_text() + "\n" + (SQL_DIR / "seed.sql").read_text() + "\nCOMMIT;")
    else:
        import psycopg
        from psycopg.rows import dict_row
        conn = psycopg.connect(
            host=os.getenv("DB_HOST", "localhost"),
            port=os.getenv("DB_PORT", "5432"),
            dbname=os.getenv("DB_NAME", "commission_training_db"),
            user=os.getenv("DB_USER", "postgres"),
            password=os.getenv("DB_PASSWORD"),
            options="-c search_path=commission_demo",
            row_factory=dict_row,
        )
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def execute(conn, sql, params=None):
    """Translate named SQL parameters, never interpolate parameter values."""
    if mode() == "postgres":
        sql = re.sub(r":([a-zA-Z_]\w*)", r"%(\1)s", sql)
        # Date strings need explicit date casts in comparison contexts; use
        # datetime.date values for date parameters in the service instead.
    return conn.execute(sql, params or {})


def rows(conn, sql, params=None):
    return [dict(row) for row in execute(conn, sql, params).fetchall()]
