from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.feature_extraction.text import TfidfVectorizer
from sqlalchemy.orm import Session

from app.models import SearchLog
from app.services.embeddings import get_embeddings
from app.services.geo_service import haversine_km
from app.services.ttl_service import ensure_utc


def cluster_unmet_demand(
    db: Session,
    center_lat: float,
    center_lng: float,
    radius_km: float = 3.0,
    days: int = 30,
) -> tuple[list[dict], int, str]:
    """Cluster zero-result search_logs within radius_km over the last 30 days.

    Primary engine: cached 768-dim `gemini-embedding-2` vectors + DBSCAN (cosine distance),
    so multilingual queries like 'haalu', 'milk', and 'doodh' group automatically.
    Fallback engine: TF-IDF char n-grams (2,4) + DBSCAN (cosine).

    Returns (top_5_clusters, total_missed_searches, engine_name).
    """
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    logs = db.query(SearchLog).filter(SearchLog.results_count == 0).all()

    local_logs: list[SearchLog] = []
    for log in logs:
        if ensure_utc(log.created_at) < cutoff:
            continue
        dist = haversine_km(center_lat, center_lng, log.latitude, log.longitude)
        if dist <= radius_km:
            local_logs.append(log)

    total_missed = len(local_logs)
    if total_missed < 2:
        return [], total_missed, "tfidf"

    queries_raw = [log.query_raw for log in local_logs]
    queries_norm = [log.query_normalized or log.query_raw.lower() for log in local_logs]
    seed_flags = [bool(getattr(log, "is_seed_data", False)) for log in local_logs]

    engine_name = "tfidf"
    emb_map = get_embeddings(db, queries_raw)
    if emb_map and all(" ".join(q.strip().lower().split()) in emb_map for q in queries_raw):
        matrix = np.vstack(
            [emb_map[" ".join(q.strip().lower().split())] for q in queries_raw]
        )
        clustering = DBSCAN(metric="cosine", eps=0.28, min_samples=2)
        labels = clustering.fit_predict(matrix)
        engine_name = "gemini-embedding-2"
    else:
        vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
        matrix = vectorizer.fit_transform(queries_norm)
        clustering = DBSCAN(metric="cosine", eps=0.45, min_samples=2)
        labels = clustering.fit_predict(matrix)

    grouped_raw: dict[int, list[str]] = defaultdict(list)
    grouped_norm: dict[int, list[str]] = defaultdict(list)
    grouped_seed: dict[int, bool] = defaultdict(bool)
    for idx, label in enumerate(labels):
        if label == -1:
            continue
        grouped_raw[int(label)].append(queries_raw[idx])
        grouped_norm[int(label)].append(queries_norm[idx])
        if seed_flags[idx]:
            grouped_seed[int(label)] = True

    clusters: list[dict] = []
    for cid, raw_list in grouped_raw.items():
        norm_list = grouped_norm[cid]
        most_common_norm = Counter(norm_list).most_common(1)[0][0]
        dedup_samples: list[str] = []
        seen = set()
        for q in raw_list:
            ql = q.strip()
            if ql.lower() not in seen:
                seen.add(ql.lower())
                dedup_samples.append(ql)

        clusters.append(
            {
                "cluster_id": cid,
                "cluster_label": most_common_norm.title(),
                "search_count": len(raw_list),
                "sample_queries": dedup_samples[:5],
                "is_seed_data": grouped_seed.get(cid, False),
                "clustering_method": engine_name,
            }
        )

    clusters.sort(key=lambda c: c["search_count"], reverse=True)
    return clusters[:5], total_missed, engine_name
