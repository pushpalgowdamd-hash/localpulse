from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers.shops import get_nearby_shops
from app.schemas import SearchResponse
from app.services.gemini_service import GeminiUnavailableError, transcribe_audio_query

router = APIRouter(tags=["search"])


@router.post("/search/voice")
async def voice_search_transcribe(file: UploadFile = File(...)):
    """Translate spoken audio in any Indian language + English via Sarvam AI saaras:v4."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Audio file is empty.")
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio file exceeds 10 MB limit.")
    try:
        return transcribe_audio_query(
            audio_bytes=audio_bytes,
            mime_type=file.content_type or "audio/webm",
        )
    except GeminiUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/search", response_model=SearchResponse)
def semantic_search(
    response: Response,
    q: str = Query(..., min_length=1, max_length=200),
    lat: float = Query(default=13.2793),
    lng: float = Query(default=77.6257),
    radius_km: float = Query(default=5.0, ge=0.1, le=200.0),
    category: str | None = Query(default=None),
    offers_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    shops = get_nearby_shops(
        response=response,
        lat=lat,
        lng=lng,
        radius_km=radius_km,
        auto_expand=True,
        q=q,
        category=category,
        offers_only=offers_only,
        db=db,
    )
    ai_source = response.headers.get("X-Search-Source", "gemini-3.5-flash-lite")
    canonical_query = response.headers.get("X-Canonical-Query") or q.strip()
    total_items = sum(len(s.matched_products) for s in shops)
    return SearchResponse(
        query=q.strip(),
        canonical_query=canonical_query,
        ai_source=ai_source,
        search_source=ai_source,
        results_count=total_items,
        shops=shops,
    )
