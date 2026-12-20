import re
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user
from app.config import settings
from app.database import get_db
from app.models import Product, SearchLog, Shop, User
from app.schemas import (
    DemoAccountOut,
    LoginRequest,
    LoginResponse,
    PublicStatsOut,
    SignupRequest,
    UserOut,
)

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


def _normalize_phone(raw_phone: str) -> str:
    digits = re.sub(r"\D", "", raw_phone or "")
    if len(digits) == 10:
        return f"91{digits}"
    return digits or raw_phone.strip()


@router.get("/demo-accounts", response_model=list[DemoAccountOut])
def get_demo_accounts(db: Session = Depends(get_db)):
    accounts: list[DemoAccountOut] = []

    cust_user = db.query(User).filter(User.phone.in_(_phone_candidates(settings.DEMO_CUSTOMER_PHONE))).first()
    if not cust_user:
        cust_user = db.query(User).filter(User.role == "customer").order_by(User.created_at.asc()).first()
    if cust_user:
        accounts.append(
            DemoAccountOut(
                role="customer",
                label="Try as Customer",
                phone=cust_user.phone,
                name=cust_user.name,
            )
        )

    vendor_user = db.query(User).filter(User.phone.in_(_phone_candidates(settings.DEMO_VENDOR_PHONE))).first()
    if not vendor_user:
        vendor_user = db.query(User).filter(User.role == "vendor").order_by(User.created_at.asc()).first()
    if vendor_user:
        shop = db.query(Shop).filter(Shop.vendor_id == vendor_user.id).first()
        accounts.append(
            DemoAccountOut(
                role="vendor",
                label="Try as Vendor",
                phone=vendor_user.phone,
                name=vendor_user.name,
                shop_name=shop.name if shop else None,
            )
        )

    admin_user = db.query(User).filter(User.phone.in_(_phone_candidates(settings.DEMO_ADMIN_PHONE))).first()
    if not admin_user:
        admin_user = db.query(User).filter(User.role == "admin").order_by(User.created_at.asc()).first()
    if admin_user:
        accounts.append(
            DemoAccountOut(
                role="admin",
                label="Try as Admin",
                phone=admin_user.phone,
                name=admin_user.name,
            )
        )

    return accounts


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


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    if payload.otp != settings.DEMO_OTP:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid OTP. Use demo OTP {settings.DEMO_OTP}.",
        )

    candidates = _phone_candidates(payload.phone)
    user = db.query(User).filter(User.phone.in_(candidates)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No registered account found for this phone number. Please sign up first.",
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


@router.post("/signup", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    if payload.otp != settings.DEMO_OTP:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid OTP. Use demo OTP {settings.DEMO_OTP}.",
        )

    phone = _normalize_phone(payload.phone)
    existing = db.query(User).filter(User.phone.in_(_phone_candidates(phone))).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this phone number already exists. Please log in instead.",
        )

    user = User(
        name=payload.name.strip(),
        phone=phone,
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": user.id, "role": user.role, "shop_id": None})
    user_out = UserOut(
        id=user.id,
        name=user.name,
        phone=user.phone,
        role=user.role,
        shop_id=None,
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
