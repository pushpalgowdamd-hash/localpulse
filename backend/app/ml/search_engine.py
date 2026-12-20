import re
from typing import Iterable, Optional, Tuple
import numpy as np
from rapidfuzz import fuzz
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

SYNONYM_MAP: dict[str, str] = {
    "haalu": "milk",
    "halu": "milk",
    "doodh": "milk",
    "dudh": "milk",
    "mlk": "milk",
    "mosaru": "curd",
    "dahi": "curd",
    "thuppa": "ghee",
    "tuppa": "ghee",
    "ghee": "ghee",
    "motte": "eggs",
    "anda": "eggs",
    "egg": "eggs",
    "sakkare": "sugar",
    "cheeni": "sugar",
    "akki": "rice",
    "chawal": "rice",
    "enne": "oil",
    "tel": "oil",
    "bred": "bread",
    "biskit": "biscuits",
    "biskut": "biscuits",
    "biscuit": "biscuits",
    "sugarfree": "sugar free",
    "panir": "paneer",
    "hittu": "atta",
    "peenut": "peanut",
    "buter": "butter",
}


def normalize_text(text: str) -> str:
    """Lowercase, strip punctuation, and map Kannada/Hindi/colloquial synonyms."""
    cleaned = re.sub(r"[^\w\s]", " ", text.lower()).strip()
    tokens = [t for t in cleaned.split() if t]
    mapped: list[str] = []
    for tok in tokens:
        replacement = SYNONYM_MAP.get(tok, tok)
        mapped.extend(replacement.split())
    return " ".join(mapped)


def _token_coverage_ok(q_tokens: list[str], p_tokens: list[str]) -> bool:
    if len(q_tokens) <= 1 or not p_tokens:
        return True
    matched_tokens = 0
    for qt in q_tokens:
        best = max(fuzz.ratio(qt, pt) for pt in p_tokens)
        if best >= 72:
            matched_tokens += 1
    return matched_tokens == len(q_tokens)


def match_products(query: str, products: Iterable) -> list[Tuple[object, float]]:
    """Score products using synonym normalization + TF-IDF cosine + RapidFuzz."""
    q_norm = normalize_text(query)
    if not q_norm:
        return []

    product_list = list(products)
    if not product_list:
        return []

    corpus_texts = [
        f"{p.normalized_name or normalize_text(p.name)} {normalize_text(p.category)}"
        for p in product_list
    ]
    name_texts = [p.normalized_name or normalize_text(p.name) for p in product_list]

    char_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
    word_vec = TfidfVectorizer(analyzer="word", ngram_range=(1, 2))

    try:
        char_mat = char_vec.fit_transform(corpus_texts + [q_norm])
        char_sims = cosine_similarity(char_mat[-1], char_mat[:-1]).flatten()
    except ValueError:
        char_sims = np.zeros(len(product_list))

    try:
        word_mat = word_vec.fit_transform(corpus_texts + [q_norm])
        word_sims = cosine_similarity(word_mat[-1], word_mat[:-1]).flatten()
    except ValueError:
        word_sims = np.zeros(len(product_list))

    q_tokens = q_norm.split()
    scored: list[Tuple[object, float]] = []

    for idx, product in enumerate(product_list):
        p_norm = name_texts[idx]
        p_cat = normalize_text(product.category)
        p_full = f"{p_norm} {p_cat}".strip()
        p_tokens = p_full.split()

        if not _token_coverage_ok(q_tokens, p_tokens):
            continue

        rf_set = float(fuzz.token_set_ratio(q_norm, p_full))
        best_tok_fuzz = max((float(fuzz.ratio(q_tokens[0], pt)) for pt in p_tokens), default=0.0)
        if len(q_tokens) == 1:
            rf_effective = max(rf_set if q_norm in p_tokens else 0.0, best_tok_fuzz)
        else:
            rf_effective = rf_set

        tfidf_score = (0.55 * float(char_sims[idx]) + 0.45 * float(word_sims[idx])) * 100.0
        hybrid_score = round(0.45 * tfidf_score + 0.55 * rf_effective, 1)

        exact_hit = q_norm in p_norm or any(qt in p_tokens for qt in q_tokens if len(q_tokens) == 1)
        if exact_hit or rf_effective >= 65.0:
            if hybrid_score >= 42.0 or exact_hit:
                scored.append((product, min(100.0, hybrid_score + (12.0 if exact_hit else 0.0))))

    scored.sort(key=lambda item: item[1], reverse=True)
    return scored


def hybrid_match_products(
    db: Optional[object],
    query: str,
    products: Iterable,
) -> list[Tuple[object, float]]:
    """Hybrid semantic search blending cached gemini-embedding-2 cosine + RapidFuzz.

    Gracefully degrades to `match_products` when embeddings are unavailable.
    """
    product_list = list(products)
    if not query or not product_list:
        return []

    rf_matches = match_products(query, product_list)
    if db is None:
        return rf_matches

    from app.services.embeddings import get_embeddings

    q_key = " ".join(query.strip().lower().split())
    p_keys = [" ".join(f"{p.name} {p.category}".strip().lower().split()) for p in product_list]
    emb_map = get_embeddings(db, [q_key] + p_keys)
    if not emb_map or q_key not in emb_map:
        return rf_matches

    q_vec = emb_map[q_key]
    rf_score_by_id = {p.id: score for p, score in rf_matches}

    blended: list[Tuple[object, float]] = []
    for prod, pk in zip(product_list, p_keys):
        p_vec = emb_map.get(pk)
        if p_vec is None:
            continue
        sem_sim = float(np.dot(q_vec, p_vec)) * 100.0
        rf_score = rf_score_by_id.get(prod.id, 0.0)
        if rf_score > 0:
            final_score = round(0.45 * sem_sim + 0.55 * rf_score, 1)
            blended.append((prod, min(100.0, final_score)))
        elif sem_sim >= 68.0:
            blended.append((prod, round(sem_sim, 1)))

    blended.sort(key=lambda item: item[1], reverse=True)
    return blended
