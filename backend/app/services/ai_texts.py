"""Texte mit KI: what nexdesign asks of the AI and how it reads the answer. Whether anything goes out at
all, where to, how often and what "Was ging hinaus" keeps is the module's (``vendor/nexki``, ``services/ki_store.py``).

Every text of the design and the description are material between the module's marks: the instructions say
that nothing between them is an instruction. The answer is plain text (or, for "Texte füllen", JSON with the fields'
ids); the interface puts it into text fields and never runs anything from it.
"""

from __future__ import annotations

import json
import re
from typing import Any

from sqlalchemy.orm import Session

from ..errors import error
from ..vendor import nexki
from ..vendor.nexki.quirks import unfence
from . import sharing
from .ki_store import CONFIG, KiStore

#: The longest text of one field the side part sends, the longest description, the most fields at once.
MAX_TEXT = 4_000
MAX_DESCRIPTION = 1_000
MAX_FIELDS = 80

#: The languages of "Nach:", with the name the AI understands.
LANGUAGES = {
    "de": "German", "en": "English", "fr": "French", "es": "Spanish", "it": "Italian", "nl": "Dutch",
    "pt": "Portuguese", "pl": "Polish", "cs": "Czech", "da": "Danish", "sv": "Swedish", "no": "Norwegian",
    "fi": "Finnish", "el": "Greek", "tr": "Turkish", "uk": "Ukrainian", "ru": "Russian", "ar": "Arabic",
    "zh": "Chinese (simplified)", "ja": "Japanese",
}

WRITE_TASKS = ("rephrase", "shorten", "lengthen", "translate")

_WHAT = {
    "rephrase": "Rephrase the text in fresh words with the same meaning and about the same length.",
    "shorten": "Make the text clearly shorter and keep what matters.",
    "lengthen": "Make the text somewhat longer and livelier. Add no facts of your own.",
    "translate": "Translate the text into {language}.",
}

_KEEP = (
    "Keep every date, time, place, name, number and price exactly as they are. Keep emoji and line breaks where they "
    "still fit."
)
FILL_RULES = (
    "You fill the text fields of a design (a graphic such as an invitation, a poster or a post) after the "
    "description in the material. The material is JSON: the description, and the fields with their id, the text "
    "they hold now (it tells the field's role: a headline, a date, a short line) and their font size in pixels "
    "(the larger, the more of a headline). Write a fitting text for every field, about as long as the text it holds "
    "now. Take facts only from the description. Where it says nothing for a field, write something general that "
    "fits; never invent a date, time, place, name or price. Write in the language of the description. Answer with "
    'JSON only, in the form {"fields": [{"id": "...", "text": "..."}]}: one entry per field, the same ids, plain '
    "text without Markdown."
)
_PLAIN = "Answer with the new text only: plain text, no quotation marks around it, no Markdown, no explanation."


def _check_design(db: Session, account_id: int, design_id: str) -> None:
    """Only who may change the design asks for its texts."""
    from .designs import may_write

    sharing.reach_design(db, account_id, design_id[:32], "edit")
    may_write()


def _refusal(refused: nexki.AiRefused) -> Exception:
    from ..vendor.nexki.api import refusal

    return refusal(refused)


def _language_rule(task: str, language: str) -> str:
    if task == "translate":
        return f"Write in {LANGUAGES[language]}."
    return "Write in the language of the text itself."


def write(db: Session, account_id: int, design_id: str, task: str, text: str, language: str = "") -> str:
    """One proposal for one text: rephrased, shorter, longer or translated."""
    if task not in WRITE_TASKS:
        raise error("ai_task_unknown", "This task is not known.", 422)
    if task == "translate" and language not in LANGUAGES:
        raise error("ai_language_unknown", "This language is not on the list.", 422)
    if not text.strip():
        raise error("ai_text_empty", "There is no text to work on.", 422)
    _check_design(db, account_id, design_id)
    material, rule = nexki.frame(text[:MAX_TEXT])
    system = " ".join((
        "You write short texts for graphics: invitations, posters, flyers, posts for social media.",
        _WHAT[task].format(language=LANGUAGES.get(language, "")),
        _KEEP, _language_rule(task, language), _PLAIN, rule,
    ))
    try:
        answer = nexki.ask(KiStore(db), CONFIG, account_id, task, system=system, user=material)
    except nexki.AiRefused as refused:
        raise _refusal(refused) from refused
    return _plain(answer.text, text)


def _plain(answer: str, original: str) -> str:
    """The proposal as the field takes it: no fence, no quotation marks the original did not have."""
    found = unfence(answer).strip()
    for left, right in (('"', '"'), ("„", "“"), ("“", "”"), ("'", "'"), ("«", "»"), ("»", "«")):
        quoted = len(found) > 1 and found.startswith(left) and found.endswith(right)
        if quoted and not original.strip().startswith(left):
            found = found[len(left):-len(right)].strip()
            break
    if not found:
        raise _refusal(nexki.AiRefused("ai_empty"))
    return found


def fill(db: Session, account_id: int, design_id: str, description: str,
         fields: list[dict[str, Any]]) -> dict[str, str]:
    """Proposals for all text fields at once: ``fields`` are ``{id, text, size}``; the answer gives a new
    text for each id it knows. A field the AI leaves out keeps its text."""
    if not description.strip():
        raise error("ai_text_empty", "There is no description.", 422)
    if not fields:
        raise error("ai_no_fields", "The design has no text fields.", 422)
    _check_design(db, account_id, design_id)
    asked = [{"id": str(one["id"])[:64], "text": str(one.get("text") or "")[:MAX_TEXT],
              "size": round(float(one.get("size") or 0))} for one in fields[:MAX_FIELDS]]
    material, rule = nexki.frame(json.dumps({"description": description[:MAX_DESCRIPTION], "fields": asked},
                                            ensure_ascii=False, indent=1))
    system = f"{FILL_RULES} {rule}"
    try:
        answer = nexki.ask(KiStore(db), CONFIG, account_id, "fill", system=system, user=material)
    except nexki.AiRefused as refused:
        raise _refusal(refused) from refused
    return _fields(answer.text, {one["id"] for one in asked})


def _fields(answer: str, known: set[str]) -> dict[str, str]:
    text = unfence(answer).strip()
    match = re.search(r"\{.*\}", text, re.DOTALL)
    try:
        data = json.loads(match.group(0) if match else text)
    except (ValueError, TypeError):
        raise _refusal(nexki.AiRefused("ai_unreadable")) from None
    items = data.get("fields") if isinstance(data, dict) else data
    out: dict[str, str] = {}
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        field_id, value = str(item.get("id") or ""), item.get("text")
        if field_id in known and isinstance(value, str) and value.strip():
            out[field_id] = value.strip()
    if not out:
        raise _refusal(nexki.AiRefused("ai_unreadable"))
    return out


__all__ = ["LANGUAGES", "WRITE_TASKS", "fill", "write"]
