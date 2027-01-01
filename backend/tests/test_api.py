import io
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app.config import settings  # noqa: E402
from app.database import Base  # noqa: E402


def _make_test_png_bytes(width: int = 320, height: int = 400, color=(200, 180, 150)) -> bytes:
    img = Image.new("RGB", (width, height), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_tables_seeded(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # Verify all 13 database tables are registered
    expected_tables = {
        "users",
        "artist_profiles",
        "artworks",
        "artwork_categories",
        "grid_settings",
        "tutorials",
        "tutorial_steps",
        "portrait_orders",
        "order_status_history",
        "payments",
        "reviews",
        "favourites",
        "user_progress",
    }
    assert expected_tables.issubset(set(Base.metadata.tables.keys()))

    # Verify Swagger docs available
    docs = client.get("/docs")
    assert docs.status_code == 200


def test_auth_rbac_and_profile(client: TestClient):
    # Register a fresh customer
    email = "testuser_phase8@dhiruart.com"
    reg = client.post(
        "/api/auth/register",
        json={"full_name": "Test Learner", "email": email, "phone": "9998887776", "password": "Password123"},
    )
    if reg.status_code == 400:
        reg = client.post("/api/auth/login", json={"email": email, "password": "Password123"})
    assert reg.status_code in (200, 201)
    cust_token = reg.json()["access_token"]

    # Customer cannot access admin endpoints
    denied = client.get("/api/admin/analytics", headers=_auth_header(cust_token))
    assert denied.status_code == 403

    # Artist login works
    artist_login = client.post(
        "/api/auth/login",
        json={"email": settings.SEED_ARTIST_EMAIL, "password": settings.SEED_ARTIST_PASSWORD},
    )
    assert artist_login.status_code == 200
    artist_token = artist_login.json()["access_token"]
    assert artist_login.json()["user"]["role"] == "artist"

    me = client.get("/api/auth/me", headers=_auth_header(artist_token))
    assert me.status_code == 200
    assert me.json()["email"] == settings.SEED_ARTIST_EMAIL


def test_artwork_upload_filter_like_and_security(client: TestClient):
    artist_token = client.post(
        "/api/auth/login",
        json={"email": settings.SEED_ARTIST_EMAIL, "password": settings.SEED_ARTIST_PASSWORD},
    ).json()["access_token"]

    cust_token = client.post(
        "/api/auth/login",
        json={"email": "customer@dhiruart.com", "password": "Customer@2026"},
    ).json()["access_token"]

    cats = client.get("/api/categories").json()
    assert len(cats) == 7

    # Reject non-image malicious upload
    bad_upload = client.post(
        "/api/artworks",
        headers=_auth_header(artist_token),
        data={"title": "Bad", "category_id": str(cats[0]["id"]), "description": "Invalid file"},
        files={"image": ("script.txt", b"not an image", "text/plain")},
    )
    assert bad_upload.status_code == 400

    # Valid artwork upload
    png_bytes = _make_test_png_bytes()
    created = client.post(
        "/api/artworks",
        headers=_auth_header(artist_token),
        data={
            "title": "Pytest Charcoal Study",
            "category_id": str(cats[0]["id"]),
            "description": "Created during automated verification.",
            "difficulty": "Intermediate",
            "estimated_time": "5 hours",
            "is_published": "true",
            "is_featured": "false",
            "grid_enabled": "true",
        },
        files={"image": ("study.png", png_bytes, "image/png")},
    )
    assert created.status_code == 201
    art_id = created.json()["id"]

    # Search & pagination
    listed = client.get("/api/artworks?search=Pytest").json()
    assert any(a["id"] == art_id for a in listed["items"])

    # Detail increments views
    detail = client.get(f"/api/artworks/{art_id}").json()
    assert detail["views_count"] >= 1

    # Like & Favourite toggle
    like_res = client.post(f"/api/artworks/{art_id}/like", headers=_auth_header(cust_token)).json()
    assert like_res["liked"] is True
    fav_res = client.post(f"/api/artworks/{art_id}/favourite", headers=_auth_header(cust_token)).json()
    assert fav_res["favourited"] is True

    # Delete test artwork cleanly
    deleted = client.delete(f"/api/artworks/{art_id}", headers=_auth_header(artist_token))
    assert deleted.status_code == 200


def test_grid_settings_and_printable_iso_generation(client: TestClient):
    cust_token = client.post(
        "/api/auth/login",
        json={"email": "customer@dhiruart.com", "password": "Customer@2026"},
    ).json()["access_token"]

    arts = client.get("/api/artworks?limit=1").json()["items"]
    art_id = arts[0]["id"]

    save_res = client.put(
        f"/api/grid/settings/{art_id}",
        headers=_auth_header(cust_token),
        json={
            "rows": 10,
            "cols": 10,
            "line_thickness": 2.0,
            "opacity": 0.8,
            "grid_color": "#1f5a8a",
            "show_grid": True,
            "show_labels": True,
            "paper_size": "A3",
            "highlighted_cells": ["A1", "B2"],
        },
    )
    assert save_res.status_code == 200

    fetched = client.get(f"/api/grid/settings/{art_id}", headers=_auth_header(cust_token)).json()
    assert fetched["rows"] == 10
    assert fetched["paper_size"] == "A3"
    assert "B2" in fetched["highlighted_cells"]

    # Generate printable ISO A3 PNG via Pillow
    gen_res = client.post(
        "/api/grid/generate",
        json={
            "artwork_id": art_id,
            "rows": 8,
            "cols": 8,
            "line_thickness": 1.5,
            "opacity": 0.75,
            "grid_color": "#a83c32",
            "show_grid": True,
            "show_labels": True,
            "paper_size": "A3",
            "highlighted_cells": ["C3"],
        },
    )
    assert gen_res.status_code == 200
    assert gen_res.headers["content-type"] == "image/png"
    img = Image.open(io.BytesIO(gen_res.content))
    # Verify A3 portrait proportion (297 / 420 ~= 0.707)
    ratio = img.width / img.height
    assert 0.68 <= ratio <= 0.73


def test_booking_payment_tracking_reviews_and_analytics(client: TestClient):
    cust_token = client.post(
        "/api/auth/login",
        json={"email": "customer@dhiruart.com", "password": "Customer@2026"},
    ).json()["access_token"]
    artist_token = client.post(
        "/api/auth/login",
        json={"email": settings.SEED_ARTIST_EMAIL, "password": settings.SEED_ARTIST_PASSWORD},
    ).json()["access_token"]

    # Estimate
    est = client.get("/api/orders/estimate?portrait_type=couple&num_people=2&paper_size=A3").json()
    assert est["estimated_price"] > 0

    # Create Portrait Order
    order_res = client.post(
        "/api/orders",
        headers=_auth_header(cust_token),
        data={
            "customer_name": "Aarav Sharma",
            "email": "customer@dhiruart.com",
            "phone": "9876543210",
            "portrait_type": "couple",
            "num_people": "2",
            "paper_size": "A3",
            "drawing_style": "Realistic Graphite Pencil",
            "special_instructions": "Soft vignette background",
        },
        files={"reference_image": ("couple_ref.png", _make_test_png_bytes(), "image/png")},
    )
    assert order_res.status_code == 201
    order_id = order_res.json()["id"]
    assert order_res.json()["status"] == "Order Submitted"

    # Admin updates status to Approved
    upd = client.put(
        f"/api/admin/orders/{order_id}/status",
        headers=_auth_header(artist_token),
        json={"status": "Approved", "final_price": 3500, "artist_notes": "Great photo clarity!"},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "Approved"
    assert len(upd.json()["history"]) >= 2

    # Payment create + sandbox verify
    pay_order = client.post(
        "/api/payments/create-order",
        headers=_auth_header(cust_token),
        json={"order_id": order_id},
    ).json()
    assert pay_order["sandbox_mode"] is True

    verified = client.post(
        "/api/payments/verify",
        headers=_auth_header(cust_token),
        json={
            "order_id": order_id,
            "razorpay_order_id": pay_order["razorpay_order_id"],
            "razorpay_payment_id": "pay_sandbox_test123",
            "razorpay_signature": "sandbox_verified",
        },
    )
    assert verified.status_code == 200
    assert verified.json()["status"] == "completed"
    assert verified.json()["receipt_number"].startswith("RCPT-")

    # Submit Review & Approve
    rev = client.post(
        "/api/reviews",
        headers=_auth_header(cust_token),
        data={"rating": "5", "comment": "Fantastic portrait detailing!", "order_id": str(order_id)},
    )
    assert rev.status_code == 201
    rev_id = rev.json()["id"]

    mod = client.put(
        f"/api/admin/reviews/{rev_id}/approve",
        headers=_auth_header(artist_token),
        json={"status": "approved", "is_featured": True},
    )
    assert mod.status_code == 200
    assert mod.json()["status"] == "approved"

    # Analytics reflects revenue & orders
    analytics = client.get("/api/admin/analytics", headers=_auth_header(artist_token)).json()
    assert analytics["total_revenue"] >= 3500
    assert analytics["total_orders"] >= 1


def test_tutorials_progress_and_artist_admin_controls(client: TestClient):
    cust_token = client.post(
        "/api/auth/login",
        json={"email": "customer@dhiruart.com", "password": "Customer@2026"},
    ).json()["access_token"]
    artist_token = client.post(
        "/api/auth/login",
        json={"email": settings.SEED_ARTIST_EMAIL, "password": settings.SEED_ARTIST_PASSWORD},
    ).json()["access_token"]

    cats = client.get("/api/categories").json()
    # Create tutorial with steps (without thumbnail to verify optional upload works)
    tut_res = client.post(
        "/api/tutorials",
        headers=_auth_header(artist_token),
        data={
            "title": "Pytest Shading Lesson",
            "description": "Learn crosshatching.",
            "category_id": str(cats[0]["id"]),
            "difficulty": "Beginner",
            "is_published": "true",
            "grid_based": "true",
            "steps_json": json.dumps([{"step_number": 1, "title": "Base Layer", "instruction": "Use 2H pencil."}]),
        },
    )
    assert tut_res.status_code == 201
    tut_id = tut_res.json()["id"]
    assert len(tut_res.json()["steps"]) == 1

    # Update tutorial
    upd_tut = client.put(
        f"/api/tutorials/{tut_id}",
        headers=_auth_header(artist_token),
        data={
            "title": "Pytest Shading Lesson Updated",
            "description": "Updated instructions.",
            "difficulty": "Intermediate",
            "is_published": "true",
            "grid_based": "false",
            "steps_json": json.dumps([{"step_number": 1, "title": "Layer 1", "instruction": "Use HB."}]),
        },
    )
    assert upd_tut.status_code == 200
    assert upd_tut.json()["title"] == "Pytest Shading Lesson Updated"

    # Customer progress tracking
    prog = client.put(
        "/api/users/me/progress",
        headers=_auth_header(cust_token),
        json={"tutorial_id": tut_id, "progress_percent": 100, "notes": "Completed"},
    )
    assert prog.status_code == 200
    assert prog.json()["progress_percent"] == 100

    # Delete test tutorial
    del_tut = client.delete(f"/api/tutorials/{tut_id}", headers=_auth_header(artist_token))
    assert del_tut.status_code == 200

    # User profile update & favourites list & payment history
    u_upd = client.put(
        "/api/users/me",
        headers=_auth_header(cust_token),
        json={"full_name": "Aarav Sharma", "phone": "9876543210"},
    )
    assert u_upd.status_code == 200
    assert isinstance(client.get("/api/users/me/favourites", headers=_auth_header(cust_token)).json(), list)
    assert isinstance(client.get("/api/users/me/grid-settings", headers=_auth_header(cust_token)).json(), list)
    assert isinstance(client.get("/api/payments/history", headers=_auth_header(cust_token)).json(), list)

