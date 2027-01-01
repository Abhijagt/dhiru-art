import json
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ArtistProfile, Artwork, Favourite, GridSetting, Review, User, UserProgress
from ..schemas.user import ArtistProfileOut, ProgressUpdateRequest, UserOut, UserUpdateRequest
from ..services.image_service import save_validated_image
from ..utils.security import get_current_user, require_artist_or_admin

router = APIRouter(tags=["Users & Artist Profile"])


@router.get("/api/artist/profile", response_model=ArtistProfileOut)
def get_artist_profile(db: Session = Depends(get_db)):
    profile = db.query(ArtistProfile).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Artist profile not initialized")

    total_artworks = db.query(func.count(Artwork.id)).filter(Artwork.is_published == True).scalar() or 0
    total_views = db.query(func.coalesce(func.sum(Artwork.views_count), 0)).scalar() or 0
    total_likes = db.query(func.coalesce(func.sum(Artwork.likes_count), 0)).scalar() or 0
    avg_rating = db.query(func.avg(Review.rating)).filter(Review.status == "approved").scalar()

    return ArtistProfileOut(
        artist_name=profile.artist_name,
        profile_photo_url=profile.profile_photo_url,
        bio=profile.bio,
        experience_years=profile.experience_years,
        specializations=profile.specializations,
        portfolio_description=profile.portfolio_description,
        instagram_handle=profile.instagram_handle,
        instagram_url=profile.instagram_url,
        contact_number=profile.contact_number,
        email=profile.email,
        pricing_config=profile.pricing_config or {},
        stats={
            "total_artworks": total_artworks,
            "total_views": int(total_views),
            "total_likes": int(total_likes),
            "average_rating": round(float(avg_rating), 1) if avg_rating else 5.0,
        },
    )


@router.put("/api/admin/profile")
async def update_artist_profile(
    artist_name: str = Form(...),
    experience_years: int = Form(6),
    contact_number: str = Form("9881736179"),
    email: Optional[str] = Form(None),
    instagram_handle: str = Form("@dhiru_art_03"),
    instagram_url: str = Form("https://instagram.com/dhiru_art_03"),
    specializations: Optional[str] = Form(None),
    bio: Optional[str] = Form(None),
    portfolio_description: Optional[str] = Form(None),
    pricing_config_json: Optional[str] = Form(None),
    profile_photo: Optional[UploadFile] = File(None),
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    profile = db.query(ArtistProfile).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Artist profile not found")

    profile.artist_name = artist_name.strip()
    profile.experience_years = max(0, experience_years)
    profile.contact_number = contact_number.strip()
    profile.email = email.strip() if email else profile.email
    profile.instagram_handle = instagram_handle.strip()
    profile.instagram_url = instagram_url.strip()
    profile.specializations = specializations
    profile.bio = bio
    profile.portfolio_description = portfolio_description

    if pricing_config_json:
        try:
            profile.pricing_config = json.loads(pricing_config_json)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail="Invalid pricing configuration JSON") from exc

    if profile_photo and profile_photo.filename:
        profile.profile_photo_url = await save_validated_image(profile_photo, "profile")

    db.commit()
    db.refresh(profile)
    return {"message": "Artist profile updated", "profile_photo_url": profile.profile_photo_url}


@router.get("/api/users/me", response_model=UserOut)
def get_user_profile(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.put("/api/users/me", response_model=UserOut)
def update_user_profile(
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()
    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.get("/api/users/me/favourites")
def get_my_favourites(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    favs = (
        db.query(Favourite, Artwork)
        .join(Artwork, Favourite.artwork_id == Artwork.id)
        .filter(Favourite.user_id == current_user.id, Favourite.favourited == True)
        .all()
    )
    results = []
    for fav, art in favs:
        results.append({
            "id": art.id,
            "title": art.title,
            "slug": art.slug,
            "description": art.description,
            "category_id": art.category_id,
            "category_name": art.category.name if art.category else None,
            "image_url": art.image_url,
            "extra_images": art.extra_images or [],
            "difficulty": art.difficulty,
            "estimated_time": art.estimated_time,
            "creation_date": art.creation_date,
            "grid_enabled": art.grid_enabled,
            "downloadable_reference": art.downloadable_reference,
            "is_featured": art.is_featured,
            "is_published": art.is_published,
            "views_count": art.views_count,
            "likes_count": art.likes_count,
            "is_liked": fav.liked,
            "is_favourited": fav.favourited,
        })
    return results


@router.get("/api/users/me/grid-settings")
def get_my_saved_grids(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(GridSetting, Artwork.title)
        .join(Artwork, GridSetting.artwork_id == Artwork.id)
        .filter(GridSetting.user_id == current_user.id)
        .order_by(GridSetting.updated_at.desc())
        .all()
    )
    return [
        {
            "artwork_id": gs.artwork_id,
            "artwork_title": title,
            "rows": gs.rows,
            "cols": gs.cols,
            "line_thickness": gs.line_thickness,
            "opacity": gs.opacity,
            "grid_color": gs.grid_color,
            "paper_size": gs.paper_size,
            "highlighted_cells": gs.highlighted_cells or [],
            "updated_at": gs.updated_at,
        }
        for gs, title in rows
    ]


@router.get("/api/users/me/progress")
def get_my_progress(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(UserProgress).filter(UserProgress.user_id == current_user.id).all()
    return [
        {
            "id": p.id,
            "artwork_id": p.artwork_id,
            "tutorial_id": p.tutorial_id,
            "completed_cells": p.completed_cells or [],
            "notes": p.notes,
            "progress_percent": p.progress_percent,
            "updated_at": p.updated_at,
        }
        for p in items
    ]


@router.put("/api/users/me/progress")
def upsert_my_progress(
    payload: ProgressUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(UserProgress).filter(UserProgress.user_id == current_user.id)
    if payload.artwork_id is not None:
        q = q.filter(UserProgress.artwork_id == payload.artwork_id)
    if payload.tutorial_id is not None:
        q = q.filter(UserProgress.tutorial_id == payload.tutorial_id)
    rec = q.first()

    if not rec:
        rec = UserProgress(
            user_id=current_user.id,
            artwork_id=payload.artwork_id,
            tutorial_id=payload.tutorial_id,
        )
        db.add(rec)

    if payload.completed_cells is not None:
        rec.completed_cells = payload.completed_cells
    if payload.notes is not None:
        rec.notes = payload.notes
    if payload.progress_percent is not None:
        rec.progress_percent = payload.progress_percent

    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "progress_percent": rec.progress_percent}
