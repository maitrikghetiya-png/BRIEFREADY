"""Deterministic impact-based question ranking (no AI ranking).

Matches frontend ProjectBrief.jsx weights:
- cost: 3
- timeline: 2
- scope: 1
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence

from app.schemas import EvidenceSource, RequirementItem, RequirementStatus

IMPACT_WEIGHTS: dict[str, int] = {
    "cost": 3,
    "timeline": 2,
    "scope": 1,
}


def _assert_unique_ids(requirements: Sequence[RequirementItem]) -> None:
    seen: set[str] = set()
    for req in requirements:
        if req.id in seen:
            raise ValueError(f"Duplicate requirement ID detected: {req.id}")
        seen.add(req.id)


def _is_user_added(req: RequirementItem) -> bool:
    return (
        req.status == RequirementStatus.ADDED_BY_YOU
        or req.source == EvidenceSource.USER_ADDED
    )


def compute_impact_score(impact: Iterable[str] | None) -> int:
    """Calculate deterministic impact score from deduplicated normalized impact tags."""
    if not impact:
        return 0
    seen: set[str] = set()
    score = 0
    for raw_tag in impact:
        if not isinstance(raw_tag, str):
            continue
        tag = raw_tag.strip().lower()
        if not tag or tag in seen:
            continue
        seen.add(tag)
        score += IMPACT_WEIGHTS.get(tag, 0)
    return score


def rank_unresolved_requirements(
    requirements: Sequence[RequirementItem],
) -> list[RequirementItem]:
    """Return unresolved CLIENT requirements sorted by descending impact score.

    - Excludes `confirmed` requirements and user-added (`added_by_you`) items.
    - Rejects duplicate requirement IDs.
    - Python's Timsort is stable, so ties strictly preserve original order.
    """
    _assert_unique_ids(requirements)
    unresolved = [
        req
        for req in requirements
        if req.status != RequirementStatus.CONFIRMED and not _is_user_added(req)
    ]
    return sorted(
        unresolved,
        key=lambda req: -compute_impact_score(req.impact),
    )


def rank_unresolved_questions(
    requirements: Sequence[RequirementItem],
    *,
    limit: int | None = None,
) -> list[RequirementItem]:
    """Return unresolved client requirements with non-empty questions, ranked by impact."""
    with_questions = [
        req
        for req in rank_unresolved_requirements(requirements)
        if req.question and req.question.strip()
    ]
    if limit is not None:
        return with_questions[: max(limit, 0)]
    return with_questions


def order_requirements_with_ranked_unresolved(
    requirements: Sequence[RequirementItem],
) -> list[RequirementItem]:
    """Order: unresolved client items (impact desc), confirmed client items, user-added items.

    Preserves exact original order among ties and rejects duplicate IDs.
    """
    _assert_unique_ids(requirements)
    ranked_unresolved = rank_unresolved_requirements(requirements)
    confirmed = [
        req
        for req in requirements
        if req.status == RequirementStatus.CONFIRMED and not _is_user_added(req)
    ]
    user_added = [req for req in requirements if _is_user_added(req)]
    return [*ranked_unresolved, *confirmed, *user_added]
