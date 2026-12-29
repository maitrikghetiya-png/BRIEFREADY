"""Strict text helpers for case-insensitive verbatim quote matching.

This module intentionally avoids fuzzy matching, stemming, punctuation rewriting,
or internal whitespace collapsing so that any returned quote matches the original
source text verbatim.
"""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class VerbatimMatch:
    """Represents an exact substring match in the original source text."""

    start: int
    end: int
    matched_text: str


# Clause boundaries used to limit preceding negation inspection to the governing clause.
_CLAUSE_BOUNDARY_RE = re.compile(r"[.!?\n;:]|—|--")

# Negation markers that indicate a partial quote may have lost governing negation.
_PRECEDING_NEGATION_RE = re.compile(
    r"\b("
    r"not|no|never|neither|nor|cannot|can't|won't|wouldn't|shouldn't|couldn't|"
    r"don't|do not|does not|didn't|no longer|without|exclude|excluding|except|avoid|skip"
    r")\b",
    re.IGNORECASE,
)

# Max characters examined before a match inside the same clause.
_NEGATION_WINDOW_CHARS = 80


def is_blank(value: str | None) -> bool:
    """Return True when value is None, empty, or whitespace-only."""
    return value is None or not value.strip()


def trim_outer_whitespace(value: str | None) -> str:
    """Return value with only leading/trailing whitespace removed."""
    if value is None:
        return ""
    return value.strip()


def _casefold_with_index_map(text: str) -> tuple[str, list[int]]:
    """Case-insensitively fold text while tracking original character spans."""
    folded_chars: list[str] = []
    orig_indices: list[int] = []
    for idx, ch in enumerate(text):
        lowered = ch.lower()
        for folded_ch in lowered:
            folded_chars.append(folded_ch)
            orig_indices.append(idx)
    return "".join(folded_chars), orig_indices


def find_all_verbatim_matches(
    source_text: str | None,
    candidate_quote: str | None,
) -> list[VerbatimMatch]:
    """Return ALL non-overlapping case-insensitive verbatim matches in `source_text`."""
    if not source_text or is_blank(candidate_quote):
        return []

    needle = trim_outer_whitespace(candidate_quote)
    if not needle:
        return []

    matches: list[VerbatimMatch] = []
    needle_lower = needle.lower()

    # Fast path when lowercasing preserves source length (true for ASCII / most text).
    source_lower = source_text.lower()
    if len(source_lower) == len(source_text):
        search_from = 0
        while True:
            pos = source_lower.find(needle_lower, search_from)
            if pos == -1:
                break
            end = pos + len(needle)
            candidate_slice = source_text[pos:end]
            if candidate_slice.lower() == needle_lower:
                matches.append(VerbatimMatch(start=pos, end=end, matched_text=candidate_slice))
                search_from = end
            else:
                # Fallback to index-mapped search if needle length expanded.
                matches = []
                break
        if matches or source_lower.find(needle_lower) == -1:
            return matches

    # Exact index-mapped fallback for Unicode characters whose .lower() expands length.
    folded_source, index_map = _casefold_with_index_map(source_text)
    search_from = 0
    step = len(needle_lower)
    while step > 0:
        pos = folded_source.find(needle_lower, search_from)
        if pos == -1:
            break
        orig_start = index_map[pos]
        orig_end = index_map[pos + step - 1] + 1
        matched_text = source_text[orig_start:orig_end]
        if matched_text.lower() == needle_lower:
            matches.append(VerbatimMatch(start=orig_start, end=orig_end, matched_text=matched_text))
        search_from = pos + step

    return matches


def find_verbatim_match(
    source_text: str | None,
    candidate_quote: str | None,
) -> VerbatimMatch | None:
    """Find the first case-insensitive verbatim substring match in `source_text`."""
    matches = find_all_verbatim_matches(source_text, candidate_quote)
    return matches[0] if matches else None


def has_word_boundaries(source_text: str, match: VerbatimMatch) -> bool:
    """Return False if the match starts or ends inside an alphanumeric word."""
    if not match.matched_text:
        return False

    starts_alnum = match.matched_text[0].isalnum()
    ends_alnum = match.matched_text[-1].isalnum()

    if starts_alnum and match.start > 0 and source_text[match.start - 1].isalnum():
        return False
    if ends_alnum and match.end < len(source_text) and source_text[match.end].isalnum():
        return False
    return True


def has_preceding_negation(source_text: str, match_start: int) -> bool:
    """Detect negation in the same clause immediately preceding a quote match."""
    if not source_text or match_start <= 0:
        return False

    window_start = max(0, match_start - _NEGATION_WINDOW_CHARS)
    preceding = source_text[window_start:match_start]

    # Restrict strictly to the current clause after the nearest boundary.
    boundary_matches = list(_CLAUSE_BOUNDARY_RE.finditer(preceding))
    if boundary_matches:
        preceding = preceding[boundary_matches[-1].end():]

    if not preceding.strip():
        return False

    # Ignore benign phrases like "without extra" or "no problem" at start of clause.
    cleaned = re.sub(
        r"\b(without\s+(?:extra|additional|hidden|custom|any\s+extra)|no\s+(?:problem|worries|issue|issues))\b",
        "",
        preceding,
        flags=re.IGNORECASE,
    )
    return bool(_PRECEDING_NEGATION_RE.search(cleaned))
