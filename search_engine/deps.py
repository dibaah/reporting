from __future__ import annotations

from typing import Iterator

from sqlalchemy.orm import Session

from database.db import get_engine


def get_session() -> Iterator[Session]:
    session = Session(bind=get_engine(), expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
