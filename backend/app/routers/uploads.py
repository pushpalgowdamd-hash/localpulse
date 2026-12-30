import re
import uuid
from fastapi import APIRouter, File, HTTPException, UploadFile, status
import httpx

from app.config import settings
from app.schemas import PhotoUploadResponse

router = APIRouter(prefix="/uploads", tags=["uploads"])

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_BYTES = 5 * 1024 * 1024  # 5 MB


@router.post("/shop-photo", response_model=PhotoUploadResponse)
async def upload_shop_photo(file: UploadFile = File(...)):
    content_type = (file.content_type or "").lower().strip()
    if content_type == "image/jpg":
        content_type = "image/jpeg"
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPEG, PNG, and WebP images are supported.",
        )

    try:
        data = await file.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not read uploaded image: {exc}",
        ) from exc

    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(data) > MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image must be 5 MB or smaller.",
        )

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "", (file.filename or "shop").rsplit(".", 1)[0])[:32] or "shop"
    ext = ALLOWED_TYPES[content_type]
    object_name = f"storefronts/{safe_stem}-{uuid.uuid4().hex[:10]}{ext}"

    supabase_url = (settings.SUPABASE_URL or "").strip().rstrip("/")
    service_key = (settings.SUPABASE_SERVICE_ROLE_KEY or "").strip()
    bucket = (settings.SUPABASE_STORAGE_BUCKET or "shop-photos").strip()

    if not supabase_url or not service_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Supabase Storage is not configured yet. Set SUPABASE_URL, "
                "SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET in backend/.env "
                "and create the public bucket in Supabase Storage."
            ),
        )

    upload_url = f"{supabase_url}/storage/v1/object/{bucket}/{object_name}"
    headers = {
        "Authorization": f"Bearer {service_key}",
        "apikey": service_key,
        "Content-Type": content_type,
        "x-upsert": "true",
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(upload_url, headers=headers, content=data)
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Photo upload to Supabase Storage timed out. Please try a smaller image or retry.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not connect to Supabase Storage: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Unexpected photo upload error: {exc}",
        ) from exc

    if resp.status_code not in (200, 201):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Supabase Storage upload failed ({resp.status_code}): {resp.text[:200]}",
        )

    public_url = f"{supabase_url}/storage/v1/object/public/{bucket}/{object_name}"
    return PhotoUploadResponse(
        url=public_url,
        storage=f"supabase:{bucket}",
        filename=object_name,
    )
