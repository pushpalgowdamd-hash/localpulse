from collections import defaultdict
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models import SearchLog
from app.services.geo_service import haversine_km
from app.services.ttl_service import ensure_utc


def compute_local_search_trends(
    db: Session,
    center_lat: float,
    center_lng: float,
    radius_km: float = 3.0,
    limit: int = 8,
) -> list[dict]:
    """
    Compare search volume in the last 7 days vs. the preceding 7 days
    per normalized term within radius_km and compute trend_pct.
    """
    now = datetime.now(timezone.utc)
    curr_start = now - timedelta(days=7)
    prev_start = now - timedelta(days=14)

    logs = db.query(SearchLog).all()
    curr_counts: dict[str, int] = defaultdict(int)
    prev_counts: dict[str, int] = defaultdict(int)
    seed_flags: dict[str, bool] = defaultdict(bool)

    for log in logs:
        dist = haversine_km(center_lat, center_lng, log.latitude, log.longitude)
        if dist > radius_km:
            continue
        ts = ensure_utc(log.created_at)
        term = (log.query_normalized or log.query_raw).strip().lower()
        if not term:
            continue
        if bool(getattr(log, "is_seed_data", False)):
            seed_flags[term] = True
        if ts >= curr_start:
            curr_counts[term] += 1
        elif ts >= prev_start:
            prev_counts[term] += 1

    all_terms = set(curr_counts.keys()) | set(prev_counts.keys())
    results: list[dict] = []
    for term in all_terms:
        curr = curr_counts[term]
        prev = prev_counts[term]
        if curr == 0 and prev == 0:
            continue
        if prev > 0:
            trend_pct = round(((curr - prev) / prev) * 100.0, 1)
        else:
            trend_pct = 100.0
        results.append(
            {
                "term": term.title(),
                "count": curr,
                "prev_count": prev,
                "trend_pct": trend_pct,
                "is_seed_data": seed_flags.get(term, False),
            }
        )

    results.sort(key=lambda item: (item["count"], item["trend_pct"]), reverse=True)
    return results[:limit]
