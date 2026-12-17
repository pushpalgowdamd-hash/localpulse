# Machine Learning & Analytics Specification

All ML/NLP logic lives cleanly in `backend/app/ml/` and is invoked directly by FastAPI endpoints.

## 1. Multilingual & Fuzzy Product Search (`search_engine.py`)
- Lowercase, strip punctuation, apply local **Synonym Dictionary**:
  - `haalu`, `halu`, `doodh` -> `milk`
  - `mosaru`, `dahi` -> `curd`
  - `thuppa`, `ghee` -> `ghee`
  - `motte`, `anda` -> `eggs`
  - `sakkare`, `cheeni` -> `sugar`
  - `akki`, `chawal` -> `rice`
  - `enne`, `tel` -> `oil`
- Hybrid score: **TF-IDF + Cosine Similarity** (char n-grams `(2,4)` + word tokens) + **RapidFuzz** `token_set_ratio` (threshold >= 65).

## 2. Unmet Demand Clustering (`demand_clustering.py`)
- Fetch `search_logs` within `radius_km` where `results_count = 0` over the last 30 days.
- Vectorize `query_normalized` using `TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 4))`.
- Run **DBSCAN** (`metric='cosine'`, `eps=0.45`, `min_samples=2`).
- Return top 5 clusters with `cluster_label`, `search_count`, and `sample_queries`.

## 3. Dynamic Vendor Reliability Score (`reliability.py`)
- **Bayesian Smoothed Accuracy ($A$):** $A = (10 \times 0.85 + \text{accurate}) / (10 + \text{accurate} + \text{mismatches})$
- **Freshness Decay Factor ($F$):** Average $e^{-0.35 \cdot (\Delta t_i / \text{ttl}_i)}$ across active products.
- **Final Score (0–100):** $\text{round}((0.65 \cdot A + 0.35 \cdot F) \times 100, 1)$

## 4. Local Demand Trend Detection (`trends.py`)
- Compare search volume in the last 7 days vs. the preceding 7 days per normalized term and compute `trend_pct`.
