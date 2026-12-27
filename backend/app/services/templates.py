"""The gallery of templates: the built-in ones (``services/builtin.py``) and those the accounts
offered, found by words, group of formats and occasion, offered, withdrawn and brought back, used and saved as a file.

A template of an account is a copy of a design from the moment it was offered. Its images stay images of the
account that offered it and are read by id like any image; "Verwenden" copies document and images into the account
that uses it, so a design made from a template never depends on the template again.

Every account sees every live template; withdrawing is for who offered it and the operator. An account
deleted hands its templates to the operator until it is brought back; removed for good, the images of its
templates go to the operator as well, so the templates keep drawing. A blocked account changes nothing.
"""

from __future__ import annotations

import json
import unicodedata
from typing import Any

from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..errors import error
from ..models import OPERATOR, Account, Setting, utcnow
from ..models_designs import Design, DesignTemplate
from ..models_media import DesignImage
from . import builtin, designs, document, fonts, formats, images, motion, search_words

OCCASIONS = ("club", "birthday", "family", "wedding", "holiday", "travel", "sale", "gastro", "business", "sport",
             "event")
TAG_MAX = 40
TAGS_MAX = 20
DESCRIPTION_MAX = 2000
PICKS_KEY = "builtin_template_picks"


# ---- Small helpers ---------------------------------------------------------------------------------------------------


def _plain(value: Any, limit: int) -> str:
    """Text without control characters, blanks at the edges gone, umlauts and emoji kept."""
    text = "".join(char for char in str(value or "") if unicodedata.category(char) != "Cc" or char == "\n")
    return unicodedata.normalize("NFC", text).strip()[:limit]


def clean_tags(value: Any) -> list[str]:
    found: list[str] = []
    for item in value if isinstance(value, list) else []:
        tag = _plain(str(item).replace("\n", " "), TAG_MAX)
        if tag and designs.fold(tag) not in {designs.fold(other) for other in found}:
            found.append(tag)
    return found[:TAGS_MAX]


def clean_occasion(value: Any) -> str:
    if value not in OCCASIONS:
        raise error("occasion_invalid", "Choose one of the occasions.", 422)
    return str(value)


def gone() -> Exception:
    return error("template_gone", "This template no longer exists.", 410)


def _operator(db: Session, besides: int | None = None) -> Account | None:
    where = [Account.role == OPERATOR, Account.deleted_at.is_(None)]
    if besides is not None:
        where.append(Account.id != besides)
    return db.scalar(select(Account).where(*where).order_by(Account.id))


def _is_operator(db: Session, account_id: int) -> bool:
    row = db.get(Account, account_id)
    return row is not None and row.role == OPERATOR


def _search_text(name: str, tags: list[str]) -> str:
    return designs.fold("\n".join([name, *tags]))


def _image_ids(doc: dict[str, Any]) -> list[str]:
    found: list[str] = []

    def walk(value: Any) -> None:
        if isinstance(value, dict):
            if isinstance(value.get("image"), str):
                found.append(value["image"])
            for item in value.values():
                walk(item)
        elif isinstance(value, list):
            for item in value:
                walk(item)

    walk(doc.get("pages"))
    return list(dict.fromkeys(found))


# ---- Built-in picks (the operator chooses about 40 of the drafts) ----------------------------------------------------


def picks(db: Session) -> list[str]:
    row = db.get(Setting, PICKS_KEY)
    return [str(item) for item in row.value] if row is not None and isinstance(row.value, list) else []


def set_pick(db: Session, viewer: int, template_id: str, picked: bool) -> list[str]:
    if not builtin.SELECTION_PENDING or not _is_operator(db, viewer):
        raise error("forbidden", "Not allowed.", 403)
    if builtin.by_id(template_id) is None:
        raise error("not_found", "Not found.", 404)
    chosen = [item for item in picks(db) if item != template_id]
    if picked:
        chosen.append(template_id)
    row = db.get(Setting, PICKS_KEY)
    if row is None:
        db.add(Setting(key=PICKS_KEY, value=chosen))
    else:
        row.value = chosen
    db.commit()
    return chosen


# ---- What the gallery shows ------------------------------------------------------------------------------------------


def _owner_name(db: Session, row: DesignTemplate) -> str:
    if row.owner_id is not None:
        account = db.get(Account, row.owner_id)
        if account is not None:
            return account.shown_name
    return row.owner_name


def summary(db: Session, row: DesignTemplate, viewer: int, *, operator: bool | None = None) -> dict[str, Any]:
    """A tile of the gallery and the head of its view."""
    is_operator = _is_operator(db, viewer) if operator is None else operator
    return {
        "id": row.id,
        "builtin": False,
        "name": row.name,
        "occasion": row.occasion,
        "tags": json.loads(row.tags or "[]"),
        "description": row.description,
        "format_key": row.format_key,
        "format_group": row.format_group,
        "width": row.width,
        "height": row.height,
        "unit": row.unit,
        "pages": row.pages,
        "source": row.source,
        "animated": bool(row.animated),
        "preview": json.loads(row.preview) if row.preview else None,
        "owner_name": _owner_name(db, row),
        "own": row.owner_id == viewer,
        "may_withdraw": row.owner_id == viewer or is_operator,
        "created_at": row.created_at.isoformat(),
        "withdrawn": row.withdrawn_at is not None,
    }


def _builtin_head(item: builtin.Builtin, lang: str) -> dict[str, Any]:
    """What the gallery filters a built-in template by: its name and words, its format, whether it moves. Cheap: no
    document is read."""
    fmt = item.format
    return {
        "id": item.id,
        "builtin": True,
        **builtin.meta(item, lang),
        "format_key": fmt.get("key", ""),
        "format_group": group_of(fmt),
        "width": fmt["width"],
        "height": fmt["height"],
        "unit": fmt["unit"],
        "animated": item.animated,
    }


def _builtin_summary(item: builtin.Builtin, lang: str, chosen: list[str] | None,
                     head: dict[str, Any] | None = None) -> dict[str, Any]:
    doc = builtin.document_in(item, lang)
    found = {
        **(head or _builtin_head(item, lang)),
        "pages": len(doc["pages"]),
        "source": "",
        "preview": document.preview(doc),
        "owner_name": None,
        "own": False,
        "may_withdraw": False,
        "created_at": None,
        "withdrawn": False,
    }
    if chosen is not None:
        found["picked"] = item.id in chosen
    return found


def group_of(fmt: dict[str, Any]) -> str:
    """The group of a predefined format whose size still matches, else "" (an own size)."""
    found = formats.by_key(str(fmt.get("key") or ""))
    if found and (found["width"], found["height"], found["unit"]) == (fmt["width"], fmt["height"], fmt["unit"]):
        return str(found["group"])
    return ""


def _builtin_matches(item: dict[str, Any], group: str, occasion: str, animated_only: bool = False) -> bool:
    if group and item["format_group"] != group:
        return False
    if occasion and item["occasion"] != occasion:
        return False
    return not (animated_only and not item["animated"])


def _builtin_text(item: builtin.Builtin) -> str:
    """What a built-in template is found by: its name and words in both languages."""
    parts: list[str] = []
    for lang in ("de", "en"):
        found = builtin.meta(item, lang)
        parts += [found["name"], *found["tags"]]
    return designs.fold("\n".join(parts))


class _Search:
    """A search as the gallery asks it: its words, whether it names motion and the words besides, and the words of a
    vocabulary each of them nearly is."""

    def __init__(self, query: str) -> None:
        folded = search_words.plain(query)
        self.words = search_words.WORD.findall(folded)
        self.motion, rest = motion.split_query(" ".join(self.words))
        self.rest = rest.split()
        self.nearby: dict[str, frozenset[str]] = {}

    def learn(self, vocabulary: frozenset[str], known: dict[str, frozenset[str]] | None = None) -> None:
        """Which words of ``vocabulary`` each searched word nearly is; ``known`` keeps them for the next search (only
        for a vocabulary that is the same for every search)."""
        for word in self.words:
            if motion.split_query(word)[0]:
                continue  # "bewegt", "Video": a word for motion is taken as it is
            found = known.get(word) if known is not None else None
            if found is None:
                found = search_words.near(word, vocabulary)
                if known is not None:
                    if len(known) >= 2000:
                        known.clear()
                    known[word] = found
            self.nearby[word] = self.nearby.get(word, frozenset()) | found

    def rank(self, text: str, animated: bool) -> int | None:
        """0: every word is there; 1: every one at least nearly; None: not found. A word for motion finds every
        template that moves, with the other words as they come."""
        words = search_words.words_of(text)
        ranks = [search_words.match(text, words, self.words, self.nearby)]
        if self.motion and animated:
            ranks.append(search_words.match(text, words, self.rest, self.nearby))
        found = [rank for rank in ranks if rank is not None]
        return min(found) if found else None


class _Shipped:
    """The search texts of the built-in templates and the words of all of them, made once for the set loaded; and
    the near words of that whole vocabulary per searched word, the same whatever a search filters by."""

    def __init__(self, items: Any) -> None:
        self.items = items
        self.texts = {item.id: search_words.plain(_builtin_text(item)) for item in items}
        self.vocabulary = frozenset().union(*(search_words.words_of(text) for text in self.texts.values()))
        self.near: dict[str, frozenset[str]] = {}


_SHIPPED: list[_Shipped | None] = [None]


def _shipped() -> _Shipped:
    items = builtin.all_builtin()
    made = _SHIPPED[0]
    if made is None or made.items is not items:
        made = _SHIPPED[0] = _Shipped(items)
    return made


def gallery(
    db: Session,
    viewer: int,
    *,
    lang: str,
    query: str = "",
    group: str = "",
    occasion: str = "",
    offset: int = 0,
    limit: int = 60,
    favorites_only: bool = False,
    animated_only: bool = False,
) -> dict[str, Any]:
    """The gallery, newest first: the templates of the accounts by the day they were offered, then the
    built-in ones, which carry no date. Found by name and words, group of formats and occasion;
    each says whether it is one of the viewer's favourites, ``favorites_only`` keeps just those, ``animated_only`` the
    ones that move. A search for "animiert", "bewegt", "Video" or "GIF" also finds every template that moves, and
    "bewegt Geburtstag" the moving ones with "Geburtstag"."""
    from . import favorites

    query = query.strip()
    starred = favorites.ids(db, viewer, "template")
    where = [DesignTemplate.withdrawn_at.is_(None)]
    if favorites_only:
        where.append(DesignTemplate.id.in_(favorites.ids_of(viewer, "template")))
    if animated_only:
        where.append(DesignTemplate.animated.is_(True))
    if group:
        where.append(DesignTemplate.format_group == group)
    if occasion:
        where.append(DesignTemplate.occasion == occasion)
    is_operator = _is_operator(db, viewer)
    chosen = picks(db) if builtin.SELECTION_PENDING and is_operator else None
    # Filtered by what costs nothing; only the page shown reads its documents and makes its previews.
    shipped = [(item, head) for item, head in ((item, _builtin_head(item, lang)) for item in builtin.all_builtin())
               if _builtin_matches(head, group, occasion, animated_only)
               and (not favorites_only or item.id in starred)]
    offset = max(offset, 0)
    items: list[dict[str, Any]] = []
    search = _Search(query) if query else None
    if search is not None and not search.words:
        # Only punctuation ("!!!"): there is no word to find.
        total = 0
    elif search is not None:
        # Every word must turn up, in any order; a typo is forgiven. The exact finds come first, the own templates
        # before the built-in ones, each newest first as without a search.
        own_rows = db.execute(select(DesignTemplate.id, DesignTemplate.search_text, DesignTemplate.animated)
                              .where(*where).order_by(DesignTemplate.created_at.desc(), DesignTemplate.id)).all()
        every = _shipped()
        texts = [every.texts[item.id] for item, _head in shipped]
        search.learn(every.vocabulary, every.near)
        own_texts = [search_words.plain(row.search_text or "") for row in own_rows]
        search.learn(frozenset().union(*(search_words.words_of(text) for text in own_texts)))
        found: list[tuple[int, int, int, Any]] = []
        for at, (row, text) in enumerate(zip(own_rows, own_texts, strict=True)):
            rank = search.rank(text, bool(row.animated))
            if rank is not None:
                found.append((rank, 0, at, row.id))
        for at, ((item, head), text) in enumerate(zip(shipped, texts, strict=True)):
            rank = search.rank(text, item.animated)
            if rank is not None:
                found.append((rank, 1, at, (item, head)))
        found.sort(key=lambda one: one[:3])
        for _rank, kind, _at, what in found[offset:offset + limit]:
            if kind == 0:
                row = db.get(DesignTemplate, what)
                if row is not None:
                    items.append(summary(db, row, viewer, operator=is_operator))
            else:
                items.append(_builtin_summary(what[0], lang, chosen, what[1]))
        total = len(found)
    else:
        own_total = int(db.scalar(select(func.count()).select_from(DesignTemplate).where(*where)) or 0)
        if offset < own_total:
            newest = select(DesignTemplate).where(*where).order_by(DesignTemplate.created_at.desc(), DesignTemplate.id)
            rows = db.scalars(newest.offset(offset).limit(limit))
            items = [summary(db, row, viewer, operator=is_operator) for row in rows]
        start = max(0, offset - own_total)
        items += [_builtin_summary(item, lang, chosen, head)
                  for item, head in shipped[start:start + max(0, limit - len(items))]]
        total = own_total + len(shipped)
    items = [{**item, "favorite": item["id"] in starred} for item in items]
    answer: dict[str, Any] = {"items": items, "total": total}
    if chosen is not None:
        answer["selection"] = {"picked": len([item for item in chosen if builtin.by_id(item)]),
                               "of": len(builtin.all_builtin())}
    return answer


def _row(db: Session, template_id: str, *, live: bool = True) -> DesignTemplate:
    row = db.get(DesignTemplate, template_id) if len(template_id) <= 32 else None
    if row is None:
        raise error("not_found", "Not found.", 404)
    if live and row.withdrawn_at is not None:
        raise gone()
    return row


def view(db: Session, viewer: int, template_id: str, lang: str) -> dict[str, Any]:
    """The view of one template with its document, for the large preview."""
    from . import favorites

    starred = template_id in favorites.ids(db, viewer, "template")
    item = builtin.by_id(template_id)
    if item is not None:
        chosen = picks(db) if builtin.SELECTION_PENDING and _is_operator(db, viewer) else None
        return {**_builtin_summary(item, lang, chosen), "document": builtin.document_in(item, lang),
                "favorite": starred}
    row = _row(db, template_id)
    return {**summary(db, row, viewer), "document": document.loads(row.document), "favorite": starred}


def mark_animated(engine: Any) -> None:
    """Once, at the start that added the column ``animated``: every template says whether it moves, and its tile
    preview carries the motion of its first page."""
    with Session(engine) as db:
        for row in db.scalars(select(DesignTemplate)):
            doc = document.loads(row.document)
            row.animated = motion.moves(doc)
            if row.animated:
                row.preview = json.dumps(document.preview(doc), ensure_ascii=False, separators=(",", ":"))
        db.commit()


# ---- Offer, withdraw, bring back -------------------------------------------------------------------------------------


def by_request(db: Session, owner: int, request_id: str | None) -> DesignTemplate | None:
    if not request_id:
        return None
    return db.scalar(select(DesignTemplate).where(DesignTemplate.owner_id == owner,
                                                  DesignTemplate.request_id == request_id))


def add(
    db: Session,
    *,
    owner: int,
    owner_name: str,
    name: str,
    occasion: str,
    tags: list[str],
    description: str,
    doc: dict[str, Any],
    group: str,
    source: str,
    request_id: str | None,
) -> DesignTemplate:
    """A new template for all accounts at once, committed. One per request."""
    earlier = by_request(db, owner, request_id)
    if earlier is not None:
        return earlier
    name = designs.clean_name(name, designs.DESIGN_NAME_MAX)
    if occasion not in OCCASIONS:
        # A file with an occasion of a later nexdesign: the person picks one when offering; here "club" is not
        # guessed, the file is refused like a broken one.
        raise error("occasion_invalid", "Choose one of the occasions.", 422)
    tags = clean_tags(tags)
    fmt = doc["format"]
    row = DesignTemplate(
        id=document.new_id(),
        owner_id=owner,
        owner_name=_plain(owner_name, 100),
        name=name,
        occasion=occasion,
        tags=json.dumps(tags, ensure_ascii=False),
        description=_plain(description, DESCRIPTION_MAX),
        format_key=str(fmt.get("key") or "") if group else "",
        format_group=group,
        width=fmt["width"],
        height=fmt["height"],
        unit=fmt["unit"],
        pages=len(doc["pages"]),
        document=document.dumps(doc),
        preview=json.dumps(document.preview(doc), ensure_ascii=False, separators=(",", ":")),
        search_text=_search_text(name, tags),
        source="canva" if source == "canva" else "",
        animated=motion.moves(doc),
        request_id=request_id or None,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        again = by_request(db, owner, request_id)
        if again is None:
            raise
        return again
    return row


def offer(
    db: Session,
    owner: int,
    owner_name: str,
    design_id: str,
    *,
    name: str,
    occasion: Any,
    tags: Any,
    description: str,
    request_id: str | None,
) -> DesignTemplate:
    """"Als Vorlage anbieten": the last saved state of an own design."""
    earlier = by_request(db, owner, request_id)
    if earlier is not None:
        return earlier
    occasion = clean_occasion(occasion)
    source = designs.get_design(db, owner, design_id)
    doc = document.loads(source.document)
    designs.may_write()
    return add(db, owner=owner, owner_name=owner_name, name=name, occasion=occasion, tags=clean_tags(tags),
               description=description, doc=doc, group=source.format_group, source=source.source,
               request_id=request_id)


def offer_facts(db: Session, owner: int, design_id: str) -> dict[str, Any]:
    """What the dialog "Als Vorlage anbieten" says about the design: how many photos of "Meine
    Bilder" go with it, and how many fonts uploaded into brand sets."""
    source = designs.get_design(db, owner, design_id)
    ids = _image_ids(document.loads(source.document))
    own = 0
    if ids:
        own = int(db.scalar(select(func.count()).select_from(DesignImage).where(
            DesignImage.id.in_(ids), DesignImage.owner_id == owner, DesignImage.kind != "svg",
            DesignImage.source.notin_(("pexels", "openverse", "pixabay", "unsplash")))) or 0)
    from . import brands

    used: set[str] = set()
    fonts.families_in(document.loads(source.document), used)
    uploaded = sum(1 for family in used if brands.font_id_of(family) is not None)
    return {"own_photos": own, "brand_fonts": uploaded, "source": source.source}


def _may_withdraw(db: Session, viewer: int, row: DesignTemplate) -> None:
    if row.owner_id != viewer and not _is_operator(db, viewer):
        raise error("forbidden", "Not allowed.", 403)


def withdraw(db: Session, viewer: int, template_id: str) -> None:
    """For all accounts out of the gallery; designs made from it stay. Built-in ones cannot be withdrawn."""
    if builtin.by_id(template_id) is not None:
        raise error("forbidden", "Not allowed.", 403)
    row = _row(db, template_id, live=False)
    _may_withdraw(db, viewer, row)
    if row.withdrawn_at is None:
        row.withdrawn_at = utcnow()
        db.commit()


def bring_back(db: Session, viewer: int, template_id: str) -> DesignTemplate:
    """"Rückgängig" after withdrawing: the template as it was."""
    row = _row(db, template_id, live=False)
    _may_withdraw(db, viewer, row)
    row.withdrawn_at = None
    db.commit()
    return row


# ---- Use and save as a file ------------------------------------------------------------------------------------------


def _copy_images(db: Session, viewer: int, doc: dict[str, Any], shipped: builtin.Builtin | None,
                 skip: frozenset[str] = frozenset()) -> dict[str, str]:
    """Every image of the template as a hidden image of the account: the design owns them.
    ``skip``: images of the account a program put in, which stay as they are."""
    names: dict[str, str] = {}
    for image_id in _image_ids(doc):
        if image_id in skip:
            continue
        if shipped is not None and image_id in shipped.images:
            data, entry = shipped.images[image_id]
            row = images.make(viewer, str(entry.get("name") or "Bild"), data, source=str(entry.get("source") or ""),
                              credit=str(entry.get("credit") or ""), hidden=True, origin=entry.get("origin"),
                              stored=True)
        else:
            source = db.get(DesignImage, image_id) if images.is_id(image_id) else None
            if source is None:
                continue
            now = utcnow()
            row = DesignImage(
                id=images.new_id(), owner_id=viewer, name=source.name, kind=source.kind, width=source.width,
                height=source.height, size=source.size, original=source.original, full=source.full,
                full_type=source.full_type, display=source.display, thumb=source.thumb, source=source.source,
                credit=source.credit, origin=source.origin, created_at=now, deleted_at=now,
            )
        db.add(row)
        names[image_id] = row.id
    return names


def _renamed(value: Any, names: dict[str, str]) -> Any:
    if isinstance(value, dict):
        out = {key: _renamed(item, names) for key, item in value.items()}
        if isinstance(out.get("image"), str):
            if out["image"] in names:
                out["image"] = names[out["image"]]
            else:
                out.pop("image")
        return out
    if isinstance(value, list):
        return [_renamed(item, names) for item in value]
    return value


def use(db: Session, viewer: int, template_id: str, *, lang: str, request_id: str | None,
        folder_id: str | None = None, name: str | None = None, filled: dict[str, Any] | None = None,
        keep: list[str] | None = None, add: list[Any] | None = None, edited_by: int | None = None,
        edited_name: str = "") -> Design:
    """"Verwenden": a copy with the name of the template in "Meine Designs", at the top; the template stays as
    it is. A template withdrawn meanwhile makes nothing.

    For programs: ``filled`` is the template's document with new texts and images already in it,
    ``keep`` the ids of the images it uses besides the template's, ``add`` the new image rows to store with the design
    (all or nothing), ``folder_id`` the own folder it goes to, ``name`` its name, ``edited_*`` who made it."""
    earlier = designs.same_request(db, viewer, request_id)
    if earlier is not None:
        return earlier
    shipped = builtin.by_id(template_id)
    if shipped is not None:
        doc = builtin.document_in(shipped, lang)
        title = builtin.meta(shipped, lang)["name"]
        source = ""
    else:
        row = _row(db, template_id)
        doc = document.loads(row.document)
        title = row.name
        source = row.source
    if filled is not None:
        doc = filled
    designs.may_write()
    for image in add or []:
        db.add(image)
    names = _copy_images(db, viewer, doc, shipped, frozenset(keep or ()))
    names.update({image_id: image_id for image_id in keep or []})
    doc = _renamed(doc, names)
    for page in doc["pages"]:
        page["id"] = document.new_id("p")
    doc = document.check(doc)
    fmt = doc["format"]
    group = group_of(fmt)
    made = Design(
        id=document.new_id(), owner_id=viewer, folder_id=folder_id,
        name=designs.clean_name(name or title, designs.DESIGN_NAME_MAX),
        format_key=str(fmt.get("key") or "") if group else "", format_group=group, width=fmt["width"],
        height=fmt["height"], unit=fmt["unit"], source=source, request_id=request_id or None,
    )
    if edited_name:
        made.edited_by = edited_by
        made.edited_name = edited_name
    designs.store(made, doc)
    return designs.add(db, made, request_id)


def pages_for(db: Session, viewer: int, template_id: str, design_id: str, *, lang: str,
              pages: list[int] | None = None) -> dict[str, Any]:
    """The side part "Vorlagen" of the workbench: the pages of a template (all, or the chosen
    indices) for an open design the account may edit, fitted whole into its format, its images copied as hidden images
    of the account like "Verwenden" does. The workbench puts them into the design and saves; the template stays as
    it is."""
    target, _level = designs.reach(db, viewer, design_id, "edit")
    shipped = builtin.by_id(template_id)
    doc = builtin.document_in(shipped, lang) if shipped is not None else document.loads(_row(db, template_id).document)
    chosen = doc["pages"]
    if pages:
        chosen = [doc["pages"][index] for index in dict.fromkeys(pages) if 0 <= index < len(doc["pages"])]
        if not chosen:
            raise error("not_found", "Not found.", 404)
    part = {**doc, "pages": chosen}
    designs.may_write()
    names = _copy_images(db, viewer, part, shipped)
    db.commit()
    part = _renamed(part, names)
    fmt = document.loads(target.document)["format"]
    if document.page_px(fmt) != document.page_px(part["format"]):
        part = document.adapt(part, fmt)
    for page in part["pages"]:
        page["id"] = document.new_id("p")
    return {"format": doc["format"], "pages": part["pages"]}


def as_file(db: Session, viewer: int, template_id: str, lang: str) -> tuple[str, bytes]:
    """"Als Datei sichern" in the view: a template file (``services/nexfile.py``)."""
    from . import nexfile

    shipped = builtin.by_id(template_id)
    if shipped is not None:
        meta = builtin.meta(shipped, lang)
        data = nexfile.pack(db, name=meta["name"], doc=builtin.document_in(shipped, lang),
                            template={k: meta[k] for k in ("occasion", "tags", "description")},
                            image_bytes=shipped.images)
        return meta["name"], data
    row = _row(db, template_id)
    data = nexfile.pack(db, name=row.name, doc=document.loads(row.document), source=row.source,
                        template={"occasion": row.occasion, "tags": json.loads(row.tags or "[]"),
                                  "description": row.description})
    return row.name, data


# ---- Accounts that go and come back ---------------------------------------------------------------------------


def _account_deleted(db: Session, account_id: int) -> None:
    operator = _operator(db, besides=account_id)
    db.execute(update(DesignTemplate).where(DesignTemplate.owner_id == account_id).values(
        owner_id=operator.id if operator else None, former_owner_id=account_id))
    db.commit()


def _account_restored(db: Session, account_id: int) -> None:
    db.execute(update(DesignTemplate).where(DesignTemplate.former_owner_id == account_id).values(
        owner_id=account_id, former_owner_id=None))
    db.commit()


def _account_purged(db: Session, account_id: int) -> None:
    """Gone for good: its templates stay with the operator, and so do their images, which would go with the account."""
    rows = db.scalars(select(DesignTemplate).where(
        or_(DesignTemplate.former_owner_id == account_id, DesignTemplate.owner_id == account_id))).all()
    operator = _operator(db, besides=account_id)
    ids: set[str] = set()
    for row in rows:
        ids.update(_image_ids(document.loads(row.document)))
        if row.owner_id == account_id:
            row.owner_id = operator.id if operator else None
        row.former_owner_id = None
    if ids and operator is not None:
        db.execute(update(DesignImage).where(DesignImage.id.in_(ids), DesignImage.owner_id == account_id)
                   .values(owner_id=operator.id, deleted_at=utcnow()))
    db.flush()


_installed = False


def _counter(db: Session, account_id: int) -> Any:
    """The room the templates an account offered take (their images are the account's and counted there)."""
    from .account_cleanup import Counts

    size = db.scalar(select(func.coalesce(func.sum(func.length(DesignTemplate.document)
                                                   + func.length(DesignTemplate.preview)), 0))
                     .where(DesignTemplate.owner_id == account_id))
    return Counts(bytes=int(size or 0))


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    from . import account_cleanup

    account_cleanup.on_deleted(_account_deleted)
    account_cleanup.on_restored(_account_restored)
    account_cleanup.on_purged(_account_purged)
    account_cleanup.register_counter(_counter)
