import re
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user
from app.database import get_db
from app.models import Shop, User
from app.schemas import LoginRequest, LoginResponse, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])


def _phone_candidates(raw_phone: str) -> list[str]:
    digits = re.sub(r"\D", "", raw_phone or "")
    candidates = {raw_phone.strip(), digits}
    if digits:
        candidates.add(f"+{digits}")
        if len(digits) == 10:
            candidates.add(f"91{digits}")
            candidates.add(f"+91{digits}")
        elif digits.startswith("91") and len(digits) == 12:
            candidates.add(digits[2:])
    return [c for c in candidates if c]


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    if payload.otp != "123456":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid OTP. Use demo OTP 123456.",
        )

    candidates = _phone_candidates(payload.phone)
    user = db.query(User).filter(User.phone.in_(candidates)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No registered account found for this phone number.",
        )

    if payload.role and user.role != payload.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is registered as '{user.role}', not '{payload.role}'.",
        )

    shop = None
    if user.role == "vendor":
        shop = db.query(Shop).filter(Shop.vendor_id == user.id).first()

    shop_id = shop.id if shop else None
    token = create_access_token({"sub": user.id, "role": user.role, "shop_id": shop_id})
    user_out = UserOut(
        id=user.id,
        name=user.name,
        phone=user.phone,
        role=user.role,
        shop_id=shop_id,
    )
    return LoginResponse(access_token=token, user=user_out)


@router.get("/me", response_model=UserOut)
def get_me(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shop_id = None
    if user.role == "vendor":
        shop = db.query(Shop).filter(Shop.vendor_id == user.id).first()
        shop_id = shop.id if shop else None

    return UserOut(
        id=user.id,
        name=user.name,
        phone=user.phone,
        role=user.role,
        shop_id=shop_id,
    )
