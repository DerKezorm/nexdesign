"""nexdesign's five AI tools: reading ``search_designs``, ``search_templates``, ``read_design`` (a design or a
template), ``export_design``; writing ``create_from_template``. No tool deletes, shares or changes a design that is
there. Each goes through ``services/programs.py`` with the caller's account and folders, so a tool sees and does what
the key may.

Names and parameters stay over updates; new parameters only optional.
"""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException

from ..vendor import nexmcp
from ..vendor.nexmcp import ToolError
from . import programs

_PAGE = {
    "query": {"type": "string", "maxLength": 200, "description": "Words in the name or on the design; empty: all."},
    "offset": {"type": "integer", "minimum": 0, "maximum": 100000, "description": "Skip this many (paging)."},
    "limit": {"type": "integer", "minimum": 1, "maximum": programs.PAGE_MAX, "description": "How many, default 20."},
}
_ID = {"type": "string", "minLength": 1, "maxLength": 64}
#: Optional: only what the person marked with a star.
_FAVORITES = {"favorites": {"type": "boolean", "description": "Only those the person marked as favourites."}}
_ANIMATED = {"animated": {"type": "boolean", "description": "Only templates that move (animations, page durations)."}}


def _scope(ctx: Any) -> programs.Scope:
    caller = ctx.caller
    return programs.Scope(account=caller.account, areas=[str(area) for area in caller.areas]
                          if caller.areas is not None else None, write=caller.level == "write",
                          key_id=int(caller.key_id), key_name=caller.key_name, kind="mcp",
                          approved_by=ctx.approved_by or "")


def _run(work: Any) -> Any:
    try:
        return work()
    except HTTPException as exc:
        detail = exc.detail if isinstance(exc.detail, dict) else {}
        raise ToolError(str(detail.get("message") or "Not found.")) from None


def _search_designs(ctx: Any, args: dict[str, Any]) -> Any:
    db = ctx.store.db
    return _run(lambda: programs.search_designs(db, _scope(ctx), args.get("query", ""), args.get("offset", 0),
                                                args.get("limit", 20), favorites_only=bool(args.get("favorites"))))


def _search_templates(ctx: Any, args: dict[str, Any]) -> Any:
    db = ctx.store.db
    return _run(lambda: programs.search_templates(db, _scope(ctx), args.get("query", ""), args.get("offset", 0),
                                                  args.get("limit", 20), favorites_only=bool(args.get("favorites")),
                                                  animated_only=bool(args.get("animated"))))


def _read(ctx: Any, args: dict[str, Any]) -> Any:
    return _run(lambda: programs.read(ctx.store.db, _scope(ctx), args["id"]))


def _export(ctx: Any, args: dict[str, Any]) -> Any:
    return _run(lambda: programs.export_link(ctx.store.db, _scope(ctx), args["id"], args["format"],
                                             args.get("pages"), args.get("scale", 1)))


def _create(ctx: Any, args: dict[str, Any]) -> Any:
    db = ctx.store.db
    made = _run(lambda: programs.create_from_template(
        db, _scope(ctx), args["template_id"], name=args.get("name"), folder_id=args.get("folder_id"),
        texts=args.get("texts"), pictures=args.get("images")))
    db.commit()
    return made


def _describe(arguments: dict[str, Any], caller: Any = None) -> str:
    """The line on the request page and in the mail, in the account's language."""
    account = getattr(caller, "account", None)
    spoken = (getattr(account, "language", "") or getattr(account, "browser_language", "") or "").lower()
    return "Ein Design aus einer Vorlage anlegen" if spoken.startswith("de") else "Make a design from a template"


TOOLS: tuple[nexmcp.Tool, ...] = (
    nexmcp.Tool(
        name="search_designs",
        group="read",
        level="read",
        description=("Search the person's designs (own ones and, for a key without folders, those shared with them) by "
                     "words in the name or on the design, newest change first. Each comes with name, format, number "
                     "of pages, folder, whether it is a favourite and a link to a preview picture."),
        input_schema={"type": "object", "properties": {**_PAGE, **_FAVORITES}, "additionalProperties": False},
        run=_search_designs,
    ),
    nexmcp.Tool(
        name="search_templates",
        group="read",
        level="read",
        description=("Search the templates of the gallery by words in the name or tags. Each comes with name, format, "
                     "number of pages, occasion, tags, whether it is a favourite, whether it moves (animated) and a "
                     "link to a preview picture."),
        input_schema={"type": "object", "properties": {**_PAGE, **_FAVORITES, **_ANIMATED},
                      "additionalProperties": False},
        run=_search_templates,
    ),
    nexmcp.Tool(
        name="read_design",
        group="read",
        level="read",
        description=("Read a design or a template by its id: its pages with their text fields (id and text) and image "
                     "fields (id, frame or image, filled or empty, size), to know what create_from_template can "
                     "replace."),
        input_schema={"type": "object", "properties": {"id": {**_ID, "description": "A design or template id."}},
                      "required": ["id"], "additionalProperties": False},
        run=_read,
    ),
    nexmcp.Tool(
        name="export_design",
        group="read",
        level="read",
        description=("Export a design as PNG, JPG (several pages come in a ZIP) or a print PDF, the same file as "
                     "'Download' in nexdesign, from its last saved state. Answers with a link to the file that holds "
                     f"for {programs.LINK_MINUTES} minutes."),
        input_schema={"type": "object", "properties": {
            "id": {**_ID, "description": "The design's id."},
            "format": {"type": "string", "enum": list(programs.KINDS)},
            "pages": {"type": "array", "maxItems": 100, "items": {"type": "integer", "minimum": 1, "maximum": 100},
                      "description": "Page numbers from 1; none: every page."},
            "scale": {"type": "integer", "enum": [1, 2], "description": "Size of pictures, 1 or 2 times; default 1."},
        }, "required": ["id", "format"], "additionalProperties": False},
        run=_export,
    ),
    nexmcp.Tool(
        name="create_from_template",
        group="draft",
        level="write",
        description=("Make a new design from a template in the person's own designs, like 'Use' in the gallery, with "
                     "new texts and images in the fields read_design names. A long text grows its field like typing. "
                     "An image is either an image of the person's 'Meine Bilder' (image_id) or a file sent along as "
                     "base64 (file, name), which lands in 'Meine Bilder'; no addresses from the internet. The "
                     "template stays as it is. Answers with the new design as read_design gives it."),
        input_schema={"type": "object", "properties": {
            "template_id": {**_ID, "description": "The template's id from search_templates."},
            "name": {"type": "string", "minLength": 1, "maxLength": 120, "description": "Default: the template's."},
            "folder_id": {"type": "string", "maxLength": 32,
                          "description": "An own folder; default: the top of the person's designs."},
            "texts": {"type": "object", "description": "Text field id → new text (plain text).",
                      "additionalProperties": {"type": "string", "maxLength": programs.TEXT_MAX}},
            "images": {"type": "object", "description": "Image field id → {image_id} or {file, name}.",
                       "additionalProperties": {"type": "object", "properties": {
                           "image_id": {"type": "string", "maxLength": 64},
                           "file": {"type": "string"},
                           "name": {"type": "string", "maxLength": 255},
                       }}},
        }, "required": ["template_id"], "additionalProperties": False},
        run=_create,
        describe=_describe,
    ),
)
