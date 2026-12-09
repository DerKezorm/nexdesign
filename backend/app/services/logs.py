"""Logging, from the shared module ``log`` (``app/vendor/nexlog``, log 1.0.0).

nexdesign writes its log to ``data/logs/nexdesign.log``. The file rolls over at a size limit, three older files are
kept, and files older than 14 days are deleted. Four levels (``quiet``, ``normal``, ``detailed``, ``trace``); the two
deep ones switch themselves off; ``NEXDESIGN_LOG_LEVEL`` overrides the stored level. All of it lives in the module now;
this file only tells it what is nexdesign's own and keeps the names every caller used (``from app.services import
logs``).

Messages are English on purpose: log lines end up in bug reports and web searches. ``tests/test_log_language.py``
keeps that rule.

⚠️ What never goes into the log, at any level: texts, images or names from designs, search terms,
passwords, tokens, keys, session identifiers. Paths, sizes, counts, accounts and results do.
``tests/test_log_secrets.py`` scans the code for the obvious mistakes, and ``tests/test_texts.py`` keeps the words of
designs out; the module's blacking out is the net below that rule.
"""

from __future__ import annotations

from pathlib import Path

from .. import private
from ..config import get_settings
from ..vendor import nexlog

# The names of the module, as nexdesign's callers know them.
from ..vendor.nexlog import *

#: The prefixes of nexdesign's tokens (the frame's ``nxa_``, paired devices, MCP, the API; the refresh tokens and codes
#: of MCP programs): what follows them never reaches the log.
KEY_PREFIXES = ("nxa_", "dsd_", "ds_mcp_", "ds_api_", "dsr_", "dsc_")
#: Path segments followed by a secret of nexdesign's own: none yet.
TOKEN_PATHS: tuple[str, ...] = ()


def configure(log_dir: Path | None = None) -> None:
    """What the module needs of nexdesign: its name, folder, environment variable and rules. Done once on import, so
    every caller (the start, the tests) finds it configured. ``log_dir``: another folder (the contract tests)."""
    nexlog.configure(
        nexlog.AppConfig(
            app_name="nexdesign",
            log_dir=log_dir if log_dir is not None else (lambda: get_settings().data_dir / "logs"),
            env_level=lambda: get_settings().log_level or "",
            key_prefixes=KEY_PREFIXES,
            token_paths=TOKEN_PATHS,
            tighten=private.tighten,
        )
    )


configure()
