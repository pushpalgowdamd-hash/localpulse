"""Cached multilingual embeddings using gemini-embedding-2 (768-dim).

Every unique search query or product title is embedded ONLY ONCE and stored in
PostgreSQL `embedding_cache` (`DOUBLE PRECISION[]`). Degrades gracefully to None
when GEMINI_API_KEY is missing or rate-limited so callers fall back to RapidFuzz / TF-IDF.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Iterable, Optional

import numpy as np
from sqlalchemy.orm import Session

from app.config import settings
from app.models import EmbeddingCache

logger = logging.getLogger(__name__)
_executor = ThreadPoolExecutor(max_workers=2)


def _normalize_key(text: str) -> str:
    return " ".join((text or "").strip().lower().split())


def _l2_normalize(vec: list[float]) -> list[float]:
    arr = np.asarray(vec, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm > 0:
        arr = arr / norm
    return arr.tolist()


def get_embeddings(
    db: Session,
    texts: Iterable[str],
) -> Optional[dict[str, np.ndarray]]:
    """Return mapping of normalized text -> L2-normalized 768-dim numpy vector.

    Returns None if embeddings are unavailable (missing key or API error on uncached texts).
    """
    keys = []
    seen = set()
    for t in texts:
        k = _normalize_key(t)
        if k and k not in seen:
            seen.add(k)
            keys.append(k)

    if not keys:
        return {}

    vectors: dict[str, np.ndarray] = {}

    try:
        cached_rows = (
            db.query(EmbeddingCache)
            .filter(
                EmbeddingCache.text_key.in_(keys),
                EmbeddingCache.model == settings.GEMINI_EMBEDDING_MODEL,
            )
            .all()
        )
        for row in cached_rows:
            if row.embedding:
                vectors[row.text_key] = np.asarray(row.embedding, dtype=np.float32)
    except Exception as exc:
        logger.warning("Embedding cache read failed: %s", exc)
        return None

    missing = [k for k in keys if k not in vectors]
    if not missing:
        return vectors

    if not settings.GEMINI_API_KEY:
        # If we already have all vectors cached, use them; otherwise degrade gracefully.
        return vectors if len(vectors) == len(keys) else None

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.GEMINI_API_KEY)

        def _embed_batch():
            return client.models.embed_content(
                model=settings.GEMINI_EMBEDDING_MODEL,
                contents=missing,
                config=types.EmbedContentConfig(
                    output_dimensionality=settings.GEMINI_EMBEDDING_DIM
                ),
            )

        res = _executor.submit(_embed_batch).result(
            timeout=max(3.0, float(settings.LLM_TIMEOUT_SECONDS) + 1.5)
        )
        embeddings_list = getattr(res, "embeddings", None) or []
        if len(embeddings_list) != len(missing):
            return None

        for key, emb in zip(missing, embeddings_list):
            vals = _l2_normalize(list(emb.values))
            vectors[key] = np.asarray(vals, dtype=np.float32)
            db.merge(
                EmbeddingCache(
                    text_key=key,
                    model=settings.GEMINI_EMBEDDING_MODEL,
                    embedding=vals,
                )
            )
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning("gemini-embedding-2 call failed, degrading cleanly: %s", exc)
        return None

    return vectors
