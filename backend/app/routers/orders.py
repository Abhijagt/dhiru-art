import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ArtistProfile, OrderStatusHistory, Payment, PortraitOrder, User
from ..schemas.order import ORDER_STATUS_CHOICES, OrderStatusUpdateRequest
from ..services.image_service import save_validated_image
from ..utils.security import get_current_user, require_artist_or_admin

router = APIRouter(tags=["Portrait Orders"])


def _compute_portrait_estimate(
    db: Session,
    portrait_type: str,
    num_people: int,
    paper_size: str,
    drawing_style: str = "",
) -> tuple[float, str]:
    profile = db.query(ArtistProfile).first()
    cfg = (profile.pricing_config if profile else {}) or {}
    base_prices = cfg.get("base_prices", {"single": 1499, "couple": 2499, "group": 3499})
    extra_person_fee = float(cfg.get("extra_person_fee", 700))
    multipliers = cfg.get("paper_multipliers", {"A4": 1.0, "A3": 1.35, "A2": 1.8, "A1": 2.4, "A0": 3.1})

    ptype = portrait_type.lower()
    base = float(base_prices.get(ptype, 1499))
    included_people = 1 if ptype == "single" else (2 if ptype == "couple" else 3)
    extra_people = max(0, num_people - included_people)
    mult = float(multipliers.get(paper_size.upper(), 1.0))

    style_addon = 250.0 if "charcoal" in drawing_style.lower() or "hybrid" in drawing_style.lower() else 0.0
    total = round((base + extra_people * extra_person_fee + style_addon) * mult)
    breakdown = f"Base ({ptype}): ₹{int(base)} + Extra faces ({extra_people}): ₹{int(extra_people * extra_person_fee)} × {paper_size} ({mult}x)"
    return float(total), breakdown


def _serialize_order(o: PortraitOrder) -> dict:
    completed_payment = next((p for p in (o.payments or []) if p.status == "completed"), None)
    return {
        "id": o.id,
        "order_code": o.order_code,
        "user_id": o.user_id,
        "customer_name": o.customer_name,
        "email": o.email,
        "phone": o.phone,
        "portrait_type": o.portrait_type,
        "num_people": o.num_people,
        "paper_size": o.paper_size,
        "drawing_style": o.drawing_style,
        "reference_image_url": o.reference_image_url,
        "special_instructions": o.special_instructions,
        "preferred_delivery_date": o.preferred_delivery_date,
        "delivery_address": o.delivery_address,
        "estimated_price": o.estimated_price,
        "final_price": o.final_price,
        "status": o.status,
        "artist_notes": o.artist_notes,
        "payment_status": "completed" if completed_payment else "unpaid",
        "created_at": o.created_at,
        "updated_at": o.updated_at,
        "history": [
            {
                "id": h.id,
                "status": h.status,
                "note": h.note,
                "created_at": h.created_at,
            }
            for h in (o.history or [])
        ],
    }


@router.get("/api/orders/estimate")
def estimate_order_price(
    portrait_type: str = Query("single"),
    num_people: int = Query(1, ge=1, le=20),
    paper_size: str = Query("A3"),
    drawing_style: str = Query("Realistic Graphite Pencil"),
    db: Session = Depends(get_db),
):
    price, breakdown = _compute_portrait_estimate(db, portrait_type, num_people, paper_size, drawing_style)
    return {"estimated_price": price, "currency": "INR", "breakdown": breakdown}


@router.post("/api/orders", status_code=status.HTTP_201_CREATED)
async def create_order(
    customer_name: str = Form(...),
    email: str = Form(...),
    phone: str = Form(...),
    portrait_type: str = Form(...),
    num_people: int = Form(1),
    paper_size: str = Form("A3"),
    drawing_style: str = Form("Realistic Graphite Pencil"),
    special_instructions: Optional[str] = Form(None),
    preferred_delivery_date: Optional[str] = Form(None),
    delivery_address: Optional[str] = Form(None),
    reference_image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if portrait_type not in ("single", "couple", "group"):
        raise HTTPException(status_code=400, detail="Portrait type must be single, couple, or group")

    ref_url = await save_validated_image(reference_image, "references")
    estimated_price, _ = _compute_portrait_estimate(db, portrait_type, num_people, paper_size, drawing_style)
    order_code = f"DA-{uuid.uuid4().hex[:6].upper()}"

    order = PortraitOrder(
        order_code=order_code,
        user_id=current_user.id,
        customer_name=customer_name.strip(),
        email=email.strip(),
        phone=phone.strip(),
        portrait_type=portrait_type,
        num_people=max(1, num_people),
        paper_size=paper_size.upper(),
        drawing_style=drawing_style.strip(),
        reference_image_url=ref_url,
        special_instructions=special_instructions,
        preferred_delivery_date=preferred_delivery_date,
        delivery_address=delivery_address,
        estimated_price=estimated_price,
        final_price=estimated_price,
        status="Order Submitted",
    )
    db.add(order)
    db.flush()

    db.add(OrderStatusHistory(
        order_id=order.id,
        status="Order Submitted",
        note="Booking received and queued for artist review.",
        changed_by_user_id=current_user.id,
    ))
    db.commit()
    db.refresh(order)
    return _serialize_order(order)


@router.get("/api/orders/my-orders")
def get_my_orders(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    orders = (
        db.query(PortraitOrder)
        .filter(PortraitOrder.user_id == current_user.id)
        .order_by(desc(PortraitOrder.created_at))
        .all()
    )
    return [_serialize_order(o) for o in orders]


@router.get("/api/orders/{order_id}")
def get_order_detail(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.query(PortraitOrder).filter(PortraitOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.user_id != current_user.id and current_user.role not in ("artist", "admin"):
        raise HTTPException(status_code=403, detail="Not authorized to view this order")
    return _serialize_order(order)


@router.get("/api/admin/orders")
def list_all_orders_admin(
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    orders = db.query(PortraitOrder).order_by(desc(PortraitOrder.created_at)).all()
    return [_serialize_order(o) for o in orders]


@router.put("/api/admin/orders/{order_id}/status")
def update_order_status_admin(
    order_id: int,
    payload: OrderStatusUpdateRequest,
    admin_user: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    if payload.status not in ORDER_STATUS_CHOICES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Allowed: {ORDER_STATUS_CHOICES}")

    order = db.query(PortraitOrder).filter(PortraitOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order.status = payload.status
    if payload.final_price is not None:
        order.final_price = payload.final_price
    if payload.artist_notes is not None:
        order.artist_notes = payload.artist_notes

    db.add(OrderStatusHistory(
        order_id=order.id,
        status=payload.status,
        note=payload.artist_notes or f"Status updated to {payload.status}",
        changed_by_user_id=admin_user.id,
    ))
    db.commit()
    db.refresh(order)
    return _serialize_order(order)
