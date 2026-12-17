import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import psycopg
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ml.search_engine import normalize_text

load_dotenv(BACKEND_DIR / ".env")

CHAPPARAKALLU_SHOPS = [
    {
        "name": "Haryana Jalebi Centre",
        "owner_name": "Ranganath",
        "vendor_phone": "919800000001",
        "category": "Sweet Shop",
        "address": "Chapparakallu Main Road, Devanahalli, Karnataka 562110",
        "whatsapp_number": "919800000001",
        "latitude": 13.2796,
        "longitude": 77.6259,
        "open_hours": "07:00 AM - 09:30 PM",
        "reliability_score": 92.4,
        "is_verified": True,
        "products": [
            {"name": "Hot Jalebi 250g", "category": "Sweets", "mrp": 90, "stock_status": "IN_STOCK", "ttl_hours": 6, "mins_ago": 15},
            {"name": "Kaju Katli 250g", "category": "Sweets", "mrp": 250, "offer_price": 235, "is_festival_special": True, "stock_status": "IN_STOCK", "ttl_hours": 12, "mins_ago": 35},
            {"name": "Mysore Pak 250g", "category": "Sweets", "mrp": 160, "stock_status": "LOW_STOCK", "ttl_hours": 6, "mins_ago": 45},
        ],
    },
    {
        "name": "Murthy Vegetable Shop",
        "owner_name": "Manjunath",
        "vendor_phone": "919800000002",
        "category": "Vegetables",
        "address": "Chapparakallu Circle, Devanahalli, Karnataka 562110",
        "whatsapp_number": "919800000002",
        "latitude": 13.2791,
        "longitude": 77.6252,
        "open_hours": "06:30 AM - 09:00 PM",
        "reliability_score": 90.8,
        "is_verified": True,
        "products": [
            {"name": "Fresh Tomato 1kg", "category": "Vegetables", "mrp": 36, "stock_status": "IN_STOCK", "ttl_hours": 6, "mins_ago": 20},
            {"name": "Onion 1kg", "category": "Vegetables", "mrp": 42, "stock_status": "IN_STOCK", "ttl_hours": 12, "mins_ago": 30},
            {"name": "Coriander Bunch", "category": "Vegetables", "mrp": 15, "stock_status": "LOW_STOCK", "ttl_hours": 6, "mins_ago": 50},
        ],
    },
    {
        "name": "Nandeshpura Fancy Store",
        "owner_name": "Bhavya",
        "vendor_phone": "919800000003",
        "category": "Fancy & General",
        "address": "Chapparakallu Cross, Devanahalli, Karnataka 562110",
        "whatsapp_number": "919800000003",
        "latitude": 13.2788,
        "longitude": 77.6263,
        "open_hours": "09:00 AM - 09:00 PM",
        "reliability_score": 89.5,
        "is_verified": True,
        "products": [
            {"name": "Daily Hair Accessories Set", "category": "Fancy & General", "mrp": 85, "stock_status": "IN_STOCK", "ttl_hours": 48, "mins_ago": 90},
            {"name": "Bangles Pack", "category": "Fancy & General", "mrp": 120, "offer_price": 110, "stock_status": "IN_STOCK", "ttl_hours": 48, "mins_ago": 120},
            {"name": "Notebook & Pen Combo", "category": "Fancy & General", "mrp": 65, "stock_status": "IN_STOCK", "ttl_hours": 48, "mins_ago": 60},
        ],
    },
    {
        "name": "RR Chats",
        "owner_name": "Rakesh",
        "vendor_phone": "919800000004",
        "category": "Chats & Snacks",
        "address": "Near Bus Stop, Chapparakallu, Devanahalli, Karnataka 562110",
        "whatsapp_number": "919800000004",
        "latitude": 13.2799,
        "longitude": 77.6249,
        "open_hours": "03:30 PM - 10:00 PM",
        "reliability_score": 91.2,
        "is_verified": True,
        "products": [
            {"name": "Masala Puri", "category": "Chats & Snacks", "mrp": 45, "stock_status": "IN_STOCK", "ttl_hours": 4, "mins_ago": 10},
            {"name": "Pani Puri Plate", "category": "Chats & Snacks", "mrp": 40, "stock_status": "IN_STOCK", "ttl_hours": 4, "mins_ago": 12},
            {"name": "Samosa (2 pcs)", "category": "Chats & Snacks", "mrp": 30, "stock_status": "LOW_STOCK", "ttl_hours": 4, "mins_ago": 25},
        ],
    },
    {
        "name": "Shree Guna Store",
        "owner_name": "Shivkumar",
        "vendor_phone": "919800000005",
        "category": "Kirana",
        "address": "Chapparakallu Market Lane, Devanahalli, Karnataka 562110",
        "whatsapp_number": "919800000005",
        "latitude": 13.2785,
        "longitude": 77.6255,
        "open_hours": "06:30 AM - 09:30 PM",
        "reliability_score": 94.1,
        "is_verified": True,
        "products": [
            {"name": "Nandini Toned Milk 500ml", "category": "Dairy", "mrp": 24, "stock_status": "IN_STOCK", "ttl_hours": 6, "mins_ago": 18},
            {"name": "Nandini Curd 500g", "category": "Dairy", "mrp": 28, "stock_status": "IN_STOCK", "ttl_hours": 6, "mins_ago": 22},
            {"name": "Aashirvaad Atta 5kg", "category": "Kirana", "mrp": 265, "offer_price": 249, "stock_status": "IN_STOCK", "ttl_hours": 48, "mins_ago": 140},
            {"name": "Farm Fresh Eggs (6 pcs)", "category": "Kirana", "mrp": 48, "stock_status": "IN_STOCK", "ttl_hours": 12, "mins_ago": 40},
        ],
    },
    {
        "name": "Manjunath Bakery",
        "owner_name": "Manjunath",
        "vendor_phone": "919800000006",
        "category": "Bakery",
        "address": "Chapparakallu Main Road, Devanahalli, Karnataka 562110",
        "whatsapp_number": "919800000006",
        "latitude": 13.2802,
        "longitude": 77.6261,
        "open_hours": "07:00 AM - 09:30 PM",
        "reliability_score": 88.9,
        "is_verified": True,
        "products": [
            {"name": "Milk Bread 400g", "category": "Bakery", "mrp": 42, "stock_status": "IN_STOCK", "ttl_hours": 6, "mins_ago": 28},
            {"name": "Veg Puff", "category": "Bakery", "mrp": 25, "stock_status": "IN_STOCK", "ttl_hours": 4, "mins_ago": 14},
            {"name": "Honey Cake Slice", "category": "Bakery", "mrp": 30, "stock_status": "IN_STOCK", "ttl_hours": 6, "mins_ago": 35},
        ],
    },
]

ADMIN_ACCOUNT = {
    "name": "Portal Moderator",
    "phone": "919999999999",
}


def deterministic_uuid(key: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"localpulse.chapparakallu.{key}"))


def run_migration_and_seed():
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if not db_url or not db_url.startswith("postgresql"):
        raise RuntimeError(
            "DATABASE_URL must be set to a valid Supabase PostgreSQL URI in backend/.env"
        )

    schema_sql = (ROOT_DIR / "docs" / "SCHEMA.sql").read_text(encoding="utf-8")
    now = datetime.now(timezone.utc)

    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            # 1. Execute schema migration (PostGIS + all tables)
            cur.execute(schema_sql)

            # 2. Remove any non-surveyed placeholder shops
            surveyed_names = [s["name"] for s in CHAPPARAKALLU_SHOPS]
            cur.execute(
                "DELETE FROM shops WHERE NOT (name = ANY(%s));",
                (surveyed_names,),
            )

            # 3. Upsert Admin user (idempotent, updates phone cleanly)
            admin_id = deterministic_uuid("user.admin")
            cur.execute(
                """
                INSERT INTO users (id, name, phone, role)
                VALUES (%s, %s, %s, 'admin')
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name,
                    phone = EXCLUDED.phone,
                    role = 'admin'
                """,
                (admin_id, ADMIN_ACCOUNT["name"], ADMIN_ACCOUNT["phone"]),
            )

            # 4. Idempotent upsert for the 6 surveyed Chapparakallu vendors, shops & products
            for shop_data in CHAPPARAKALLU_SHOPS:
                vendor_id = deterministic_uuid(f"vendor.{shop_data['name']}")
                cur.execute(
                    """
                    INSERT INTO users (id, name, phone, role)
                    VALUES (%s, %s, %s, 'vendor')
                    ON CONFLICT (id) DO UPDATE SET
                        name = EXCLUDED.name,
                        phone = EXCLUDED.phone,
                        role = 'vendor'
                    """,
                    (vendor_id, shop_data["owner_name"], shop_data["vendor_phone"]),
                )

                shop_id = deterministic_uuid(f"shop.{shop_data['name']}")
                cur.execute(
                    """
                    INSERT INTO shops (
                        id, vendor_id, name, owner_name, category, address,
                        whatsapp_number, latitude, longitude, open_hours,
                        reliability_score, profile_views, is_verified
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 0, %s)
                    ON CONFLICT (name) DO UPDATE SET
                        vendor_id = EXCLUDED.vendor_id,
                        owner_name = EXCLUDED.owner_name,
                        category = EXCLUDED.category,
                        address = EXCLUDED.address,
                        whatsapp_number = EXCLUDED.whatsapp_number,
                        latitude = EXCLUDED.latitude,
                        longitude = EXCLUDED.longitude,
                        open_hours = EXCLUDED.open_hours,
                        is_verified = EXCLUDED.is_verified
                    RETURNING id
                    """,
                    (
                        shop_id,
                        vendor_id,
                        shop_data["name"],
                        shop_data["owner_name"],
                        shop_data["category"],
                        shop_data["address"],
                        shop_data["whatsapp_number"],
                        shop_data["latitude"],
                        shop_data["longitude"],
                        shop_data["open_hours"],
                        shop_data["reliability_score"],
                        shop_data["is_verified"],
                    ),
                )
                actual_shop_id = cur.fetchone()[0]

                prod_names = [p["name"] for p in shop_data["products"]]
                cur.execute(
                    "DELETE FROM products WHERE shop_id = %s AND NOT (name = ANY(%s));",
                    (actual_shop_id, prod_names),
                )

                for prod in shop_data["products"]:
                    prod_id = deterministic_uuid(f"prod.{shop_data['name']}.{prod['name']}")
                    updated_at = now - timedelta(minutes=prod.get("mins_ago", 20))
                    cur.execute(
                        """
                        INSERT INTO products (
                            id, shop_id, name, normalized_name, category,
                            mrp, offer_price, is_festival_special,
                            stock_status, ttl_hours, last_updated_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (shop_id, name) DO NOTHING
                        """,
                        (
                            prod_id,
                            actual_shop_id,
                            prod["name"],
                            normalize_text(prod["name"]),
                            prod["category"],
                            prod["mrp"],
                            prod.get("offer_price"),
                            prod.get("is_festival_special", False),
                            prod["stock_status"],
                            prod.get("ttl_hours", 24),
                            updated_at,
                        ),
                    )

            # Remove obsolete old vendor user rows if any remain unlinked
            cur.execute(
                """
                DELETE FROM users
                WHERE role = 'vendor'
                  AND id NOT IN (SELECT DISTINCT vendor_id FROM shops WHERE vendor_id IS NOT NULL);
                """
            )

            cur.execute("SELECT COUNT(*) FROM users WHERE role = 'vendor';")
            vendor_count = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM users WHERE role = 'admin';")
            admin_count = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM shops;")
            shop_count = cur.fetchone()[0]

        conn.commit()

    print(
        f"Supabase RBAC seed complete: vendors={vendor_count}, admins={admin_count}, shops={shop_count}"
    )


if __name__ == "__main__":
    run_migration_and_seed()
