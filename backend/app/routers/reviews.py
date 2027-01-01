from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Review, User
from ..schemas.review import ReviewModerateRequest, ReviewOut
from ..services.image_service import save_validated_image
from ..utils.security import get_current_user, get_optional_user, require_artist_or_admin

router = APIRouter(tags=["Reviews"])


@router.get("/api/reviews")
def list_reviews(
    limit: int = Query(20, ge=1, le=100),
    include_all: bool = Query(False),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = db.query(Review)
    if not (include_all and current_user and current_user.role in ("artist", "admin")):
        q = q.filter(Review.status == "approved")
    items = q.order_by(desc(Review.is_featured), desc(Review.created_at)).limit(limit).all()
    return {"items": [ReviewOut.model_validate(r) for r in items]}


@router.post("/api/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
async def submit_review(
    rating: int = Form(..., ge=1, le=5),
    comment: str = Form(...),
    order_id: Optional[int] = Form(None),
    completed_photo: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    photo_url = await save_validated_image(completed_photo, "reviews") if (completed_photo and completed_photo.filename) else None
    rev = Review(
        user_id=current_user.id,
        order_id=order_id,
        customer_name=current_user.full_name,
        rating=rating,
        comment=comment.strip(),
        completed_photo_url=photo_url,
        status="pending",
    )
    db.add(rev)
    db.commit()
    db.refresh(rev)
    return ReviewOut.model_validate(rev)


@router.put("/api/admin/reviews/{review_id}/approve", response_model=ReviewOut)
def moderate_review(
    review_id: int,
    payload: ReviewModerateRequest,
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    rev = db.query(Review).filter(Review.id == review_id).first()
    if not rev:
        raise HTTPException(status_code=404, detail="Review not found")
    rev.status = payload.status
    if payload.is_featured is not None:
        rev.is_featured = payload.is_featured
    db.commit()
    db.refresh(rev)
    return ReviewOut.model_validate(rev)
