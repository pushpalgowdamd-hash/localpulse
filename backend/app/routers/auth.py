from fastapi import APIRouter, Depends, HTTPException, status
import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user
from app.config import settings
from app.database import get_db
from app.models import Product, SearchLog, Shop, User
from app.schemas import LoginResponse, PublicStatsOut, SupabaseExchangeRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


def _verify_supabase_token(access_token: str) -> dict:
    """Verify a Supabase Auth access token live against Supabase GoTrue."""
    supabase_url = (settings.SUPABASE_URL or "").strip().rstrip("/")
    api_key = (
        (settings.SUPABASE_ANON_KEY or "").strip()
        or (settings.SUPABASE_SERVICE_ROLE_KEY or "").strip()
    )
    if not supabase_url or not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Supabase Auth verification is not configured on the backend. "
                "Set SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) in environment."
            ),
        )

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(
                f"{supabase_url}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "apikey": api_key,
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not reach Supabase Auth: {exc}",
        ) from exc

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Supabase session. Please sign in again.",
        )

    return resp.json()


def _serialize_user(user: User, db: Session) -> tuple[UserOut, str | None]:
    shop_id = None
    if user.role == "vendor":
        shop = db.query(Shop).filter(Shop.vendor_id == user.id).first()
        shop_id = shop.id if shop else None
    out = UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        phone=user.phone,
        avatar_url=user.avatar_url,
        role=user.role,
        shop_id=shop_id,
    )
    return out, shop_id


@router.get("/public-stats", response_model=PublicStatsOut)
def get_public_stats(db: Session = Depends(get_db)):
    total_shops = db.query(Shop).count()
    verified_shops = db.query(Shop).filter(Shop.is_verified.is_(True)).count()
    total_products = db.query(Product).count()
    total_searches = db.query(SearchLog).count()
    return PublicStatsOut(
        total_shops=total_shops,
        verified_shops=verified_shops,
        total_products=total_products,
        total_searches=total_searches,
    )


@router.post("/supabase-exchange", response_model=LoginResponse)
def supabase_exchange(payload: SupabaseExchangeRequest, db: Session = Depends(get_db)):
    """Verify Supabase Auth token, sync user into PostgreSQL `users`, and issue backend JWT.

    Security notes:
      - Existing users ALWAYS keep their authoritative DB `role` (so an admin promoted in
        PostgreSQL signs in via regular Google/Email login and receives `role='admin'`).
      - New self-registered users can ONLY receive `'customer'` or `'vendor'`, NEVER `'admin'`.
    """
    supa_user = _verify_supabase_token(payload.access_token)
    supabase_uid = str(supa_user.get("id") or "").strip()
    email = (supa_user.get("email") or "").strip().lower() or None
    meta = supa_user.get("user_metadata") or {}
    avatar_url = (meta.get("avatar_url") or meta.get("picture") or "").strip() or None
    display_name = (
        (payload.name or "").strip()
        or (meta.get("full_name") or "").strip()
        or (meta.get("name") or "").strip()
        or (email.split("@")[0].replace(".", " ").title() if email else "LocalPulse User")
    )[:120]

    if not supabase_uid and not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Supabase account is missing a verified user ID and email.",
        )

    user = None
    if supabase_uid:
        user = db.query(User).filter(User.supabase_uid == supabase_uid).first()
    if not user and email:
        user = db.query(User).filter(func.lower(User.email) == email).first()

    if user:
        # Preserve authoritative DB role (never downgrade admin or overwrite existing role)
        if supabase_uid and not user.supabase_uid:
            user.supabase_uid = supabase_uid
        if email and not user.email:
            user.email = email
        if avatar_url:
            user.avatar_url = avatar_url
        if display_name and (not user.name or user.name == "LocalPulse User"):
            user.name = display_name
        db.commit()
        db.refresh(user)
    else:
        safe_role = "vendor" if payload.requested_role == "vendor" else "customer"
        user = User(
            name=display_name,
            email=email,
            phone=None,
            avatar_url=avatar_url,
            supabase_uid=supabase_uid or None,
            role=safe_role,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    user_out, shop_id = _serialize_user(user, db)
    token = create_access_token({"sub": user.id, "role": user.role, "shop_id": shop_id})
    return LoginResponse(access_token=token, user=user_out)


@router.get("/me", response_model=UserOut)
def get_me(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_out, _ = _serialize_user(user, db)
    return user_out
