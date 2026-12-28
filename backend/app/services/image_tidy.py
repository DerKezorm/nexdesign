"""Once per database: the full versions of images nobody needs any more go.

Up to 0.7.3 every JPG, PNG and WebP got a second, encoded again version in full size. Now the export draws the file
itself wherever a browser draws it right, so the versions stored before only take room, in the database and in every
backup, and are a little worse than the file. The files themselves stay as they are.

It runs in the background after a start, one image after the other, each in a short transaction of its own: saving
never waits long behind it. A server stopped in between goes on at its next start. The start on a new version has made
a backup before. The room is free for new data at once; the database file itself does not get smaller.
"""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from ..db import SessionLocal
from ..models_media import DesignImage
from . import images, settings_service, storage

logger = logging.getLogger("nexdesign.images")

#: HEIC always keeps its full version, an SVG has its cleaned drawing there.
KINDS = ("jpg", "png", "webp")
DONE = "images_tidied"


def _waiting() -> list[str]:
    with SessionLocal() as db:
        if settings_service.get(db, DONE):
            return []
        return list(db.scalars(select(DesignImage.id).where(DesignImage.kind.in_(KINDS), DesignImage.full.is_not(None))
                               .order_by(DesignImage.id)))


def _drop(image_id: str) -> int:
    with SessionLocal() as db:
        return images.drop_spare(db, image_id)


def _done() -> None:
    with SessionLocal() as db:
        if not settings_service.get(db, DONE):
            settings_service.save(db, {DONE: True})


async def run(stop: asyncio.Event) -> int:
    """Every image that still waits, until ``stop``; answers how many full versions went. A database that does not let
    it write raises, and the next start tries again; an image that cannot be looked at keeps its version."""
    gone = held = 0
    for image_id in await asyncio.to_thread(_waiting):
        if stop.is_set():
            return gone
        try:
            size = await asyncio.to_thread(_drop, image_id)
        except SQLAlchemyError:
            raise
        except Exception:
            logger.warning("An image keeps its full version, it could not be looked at: %s", image_id, exc_info=True)
            continue
        if size:
            gone += 1
            held += size
    await asyncio.to_thread(_done)
    if gone:
        storage.forget_footprint()
        logger.info("Full versions of images nobody needs are gone: %d, %.1f MB", gone, held / 1_000_000)
    return gone
