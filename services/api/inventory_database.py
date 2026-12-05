"""Optional PostgreSQL/SQLModel database for inventory, independent of TinyDB."""
from __future__ import annotations

import os
from collections.abc import Generator
from functools import lru_cache

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.engine import Engine, make_url
from sqlmodel import Session, SQLModel, create_engine

import inventory_models  # noqa: F401 - registers inventory tables in SQLModel metadata


def get_database_url() -> str | None:
    return os.environ.get("SUPABASE_DATABASE_URL")


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    database_url = get_database_url()
    if not database_url:
        raise RuntimeError("SUPABASE_DATABASE_URL no esta configurada.")
    if database_url.startswith("postgres://"):
        database_url = "postgresql://" + database_url.removeprefix("postgres://")
    url = make_url(database_url)
    # SQLAlchemy versions with psycopg as their default PostgreSQL driver may
    # otherwise choose psycopg 3, although this service installs psycopg2-binary.
    if url.get_backend_name() == "postgresql" and url.drivername == "postgresql":
        url = url.set(drivername="postgresql+psycopg2")
    return create_engine(url, pool_pre_ping=True)


def init_inventory_db() -> None:
    if get_database_url():
        engine = get_engine()
        SQLModel.metadata.create_all(engine)
        if engine.dialect.name == "postgresql":
            with engine.begin() as conn:
                conn.execute(text("""
                    ALTER TABLE IF EXISTS public.assets ENABLE ROW LEVEL SECURITY;
                    ALTER TABLE IF EXISTS public.asset_entries ENABLE ROW LEVEL SECURITY;
                    ALTER TABLE IF EXISTS public.asset_exits ENABLE ROW LEVEL SECURITY;
                    REVOKE ALL PRIVILEGES ON TABLE public.assets, public.asset_entries, public.asset_exits FROM PUBLIC;
                    DO $$
                    DECLARE role_name text;
                    BEGIN
                        FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
                            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
                                EXECUTE format(
                                    'REVOKE ALL PRIVILEGES ON TABLE public.assets, public.asset_entries, public.asset_exits FROM %I',
                                    role_name
                                );
                            END IF;
                        END LOOP;
                    END $$;
                """))


def get_inventory_session() -> Generator[Session, None, None]:
    if not get_database_url():
        raise HTTPException(
            status_code=503,
            detail="La base de datos de inventario no esta configurada.",
        )
    with Session(get_engine()) as session:
        yield session


def is_remote_database(database_url: str) -> bool:
    url = make_url(database_url)
    if url.get_backend_name() == "sqlite":
        return False
    return url.host not in {None, "localhost", "127.0.0.1", "::1"}
