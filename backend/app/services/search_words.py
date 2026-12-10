"""Finding templates by words, forgiving: every word of a search must turn up, in any order, and a word with a typo
("Weinachten") still finds its word ("Weihnachten"). A word is found exactly when the text contains it (also inside a
longer word: "geburt" in "Kindergeburtstag"), nearly when a word of the text, or its start, differs by a letter or two.
Short words are taken as they are: with four letters a typo is mostly another word ("clip", "clie(nt)").

No index and no library: the words of a text are a set, and which words of a vocabulary lie near a searched word is
worked out once per vocabulary and word (``near``), not once per template."""

from __future__ import annotations

import re
from collections.abc import Iterable

WORD = re.compile(r"\w+")


def words_of(text: str) -> frozenset[str]:
    """The words of an already folded text."""
    return frozenset(WORD.findall(text))


def allowed(word: str) -> int:
    """How many letters a word may be off: none below five letters, one up to seven, two from eight."""
    return 0 if len(word) < 5 else 1 if len(word) < 8 else 2


def _distance(word: str, other: str, most: int) -> int:
    """How far ``word`` is from ``other`` or a start of it (a letter left out, added, changed or two swapped), or
    ``most + 1`` once it is surely further. The end of ``other`` past the word's length costs nothing: a word being
    typed finds its whole word."""
    other = other[: len(word) + most]
    previous2: list[int] | None = None
    previous = list(range(len(other) + 1))
    for i in range(1, len(word) + 1):
        row = [i] + [0] * len(other)
        for j in range(1, len(other) + 1):
            cost = 0 if word[i - 1] == other[j - 1] else 1
            row[j] = min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost)
            if previous2 is not None and j > 1 and word[i - 1] == other[j - 2] and word[i - 2] == other[j - 1]:
                row[j] = min(row[j], previous2[j - 2] + 1)
        if min(row) > most:
            return most + 1
        previous2, previous = previous, row
    # The whole word against the whole of ``other`` or a start of it at least as long as the word less ``most``.
    return min(previous[max(0, len(word) - most):])


def _may_be_near(word: str, other: str) -> bool:
    """A cheap first look: a typo seldom hits the first two letters at once."""
    if len(other) < len(word) - allowed(word):
        return False
    return word[0] == other[0] or (len(word) > 1 and len(other) > 1 and (word[1] == other[1] or (
        word[0] == other[1] and word[1] == other[0])))


def near(word: str, vocabulary: Iterable[str]) -> frozenset[str]:
    """The words of the vocabulary that ``word`` nearly is (not those that contain it exactly)."""
    most = allowed(word)
    if most == 0:
        return frozenset()
    return frozenset(other for other in vocabulary
                     if word not in other and _may_be_near(word, other) and _distance(word, other, most) <= most)


def match(text: str, words: frozenset[str], asked: list[str], nearby: dict[str, frozenset[str]]) -> int | None:
    """0 when every asked word is in the text, 1 when every one is at least nearly there, else None."""
    rank = 0
    for word in asked:
        if word in text:
            continue
        if words & nearby.get(word, frozenset()):
            rank = 1
            continue
        return None
    return rank
