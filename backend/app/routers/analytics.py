from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Artwork, ArtworkCategory, Payment, PortraitOrder, Review, User
from ..utils.security import require_artist_or_admin

router = APIRouter(prefix="/api/admin", tags=["Analytics"])


@router.get("/analytics")
def get_admin_analytics(
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    total_artworks = db.query(func.count(Artwork.id)).scalar() or 0
    total_views = db.query(func.coalesce(func.sum(Artwork.views_count), 0)).scalar() or 0
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_orders = db.query(func.count(PortraitOrder.id)).scalar() or 0
    pending_orders = (
        db.query(func.count(PortraitOrder.id))
        .filter(PortraitOrder.status.notin_(["Completed", "Shipped", "Delivered", "Cancelled"]))
        .scalar() or 0
    )
    completed_orders = (
        db.query(func.count(PortraitOrder.id))
        .filter(PortraitOrder.status.in_(["Completed", "Shipped", "Delivered"]))
        .scalar() or 0
    )
    approved_reviews = db.query(func.count(Review.id)).filter(Review.status == "approved").scalar() or 0

    completed_payments = db.query(Payment).filter(Payment.status == "completed").all()
    total_revenue = sum(p.amount for p in completed_payments)

    monthly_map: dict[str, float] = defaultdict(float)
    for p in completed_payments:
        label = p.created_at.strftime("%b %y") if p.created_at else "Current"
        monthly_map[label] += p.amount
    monthly_revenue = [{"month": k, "revenue": v} for k, v in monthly_map.items()]

    categories = db.query(ArtworkCategory).all()
    popular_categories = []
    for cat in categories:
        arts = db.query(Artwork).filter(Artwork.category_id == cat.id).all()
        popular_categories.append({
            "name": cat.name,
            "artworks_count": len(arts),
            "views": sum(a.views_count for a in arts),
        })
    popular_categories.sort(key=lambda x: x["views"], reverse=True)

    top_artworks = [
        {"id": a.id, "title": a.title, "views_count": a.views_count, "likes_count": a.likes_count}
        for a in db.query(Artwork).order_by(desc(Artwork.views_count), desc(Artwork.likes_count)).limit(5).all()
    ]

    recent_activity = []
    for o in db.query(PortraitOrder).order_by(desc(PortraitOrder.created_at)).limit(4).all():
        recent_activity.append({
            "type": "Portrait Order",
            "detail": f"{o.order_code} by {o.customer_name} ({o.status})",
            "created_at": o.created_at,
        })
    for u in db.query(User).order_by(desc(User.created_at)).limit(3).all():
        recent_activity.append({
            "type": "User Registration",
            "detail": f"{u.full_name} ({u.role})",
            "created_at": u.created_at,
        })
    recent_activity.sort(key=lambda x: x["created_at"], reverse=True)

    return {
        "total_artworks": total_artworks,
        "total_views": int(total_views),
        "total_users": total_users,
        "total_orders": total_orders,
        "pending_orders": pending_orders,
        "completed_orders": completed_orders,
        "total_revenue": float(total_revenue),
        "approved_reviews": approved_reviews,
        "monthly_revenue": monthly_revenue,
        "popular_categories": popular_categories,
        "top_artworks": top_artworks,
        "recent_activity": recent_activity[:6],
    }
