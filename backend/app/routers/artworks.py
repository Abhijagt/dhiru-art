import math
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Artwork, ArtworkCategory, Favourite, GridSetting, Tutorial, User
from ..services.image_service import save_validated_image
from ..utils.security import get_current_user, get_optional_user, require_artist_or_admin, slugify

router = APIRouter(prefix="/api/artworks", tags=["Artworks"])


def _serialize_artwork(art: Artwork, user_fav: Optional[Favourite] = None) -> dict:
    return {
        "id": art.id,
        "title": art.title,
        "slug": art.slug,
        "description": art.description,
        "category_id": art.category_id,
        "category_name": art.category.name if art.category else None,
        "category_slug": art.category.slug if art.category else None,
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
        "is_liked": bool(user_fav and user_fav.liked),
        "is_favourited": bool(user_fav and user_fav.favourited),
    }


@router.get("")
def list_artworks(
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    difficulty: Optional[str] = Query(None),
    featured: Optional[bool] = Query(None),
    sort: str = Query("newest"),
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=100),
    include_unpublished: bool = Query(False),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = db.query(Artwork)
    if not (include_unpublished and current_user and current_user.role in ("artist", "admin")):
        q = q.filter(Artwork.is_published == True)

    if search:
        term = f"%{search.strip()}%"
        q = q.filter(or_(Artwork.title.ilike(term), Artwork.description.ilike(term)))

    if category:
        cat = db.query(ArtworkCategory).filter(ArtworkCategory.slug == category).first()
        if cat:
            q = q.filter(Artwork.category_id == cat.id)
        else:
            q = q.filter(Artwork.category_id == -1)

    if difficulty:
        q = q.filter(Artwork.difficulty == difficulty)

    if featured is not None:
        q = q.filter(Artwork.is_featured == featured)

    if sort == "most_liked":
        q = q.order_by(desc(Artwork.likes_count), desc(Artwork.created_at))
    elif sort == "most_viewed":
        q = q.order_by(desc(Artwork.views_count), desc(Artwork.created_at))
    elif sort == "recently_updated":
        q = q.order_by(desc(Artwork.updated_at), desc(Artwork.id))
    elif sort == "title":
        q = q.order_by(asc(Artwork.title))
    else:
        q = q.order_by(desc(Artwork.created_at), desc(Artwork.id))

    total = q.count()
    items = q.offset((page - 1) * limit).limit(limit).all()

    fav_map: dict[int, Favourite] = {}
    if current_user and items:
        art_ids = [a.id for a in items]
        favs = db.query(Favourite).filter(Favourite.user_id == current_user.id, Favourite.artwork_id.in_(art_ids)).all()
        fav_map = {f.artwork_id: f for f in favs}

    return {
        "items": [_serialize_artwork(a, fav_map.get(a.id)) for a in items],
        "total": total,
        "page": page,
        "limit": limit,
        "pages": max(1, math.ceil(total / limit)),
    }


@router.get("/{artwork_id}")
def get_artwork(
    artwork_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art or (not art.is_published and not (current_user and current_user.role in ("artist", "admin"))):
        raise HTTPException(status_code=404, detail="Artwork not found")

    art.views_count = (art.views_count or 0) + 1
    db.commit()
    db.refresh(art)

    user_fav = None
    if current_user:
        user_fav = db.query(Favourite).filter(Favourite.user_id == current_user.id, Favourite.artwork_id == art.id).first()

    related_rows = (
        db.query(Artwork)
        .filter(Artwork.is_published == True, Artwork.id != art.id, Artwork.category_id == art.category_id)
        .order_by(desc(Artwork.likes_count))
        .limit(3)
        .all()
    )
    tut = db.query(Tutorial).filter(Tutorial.artwork_id == art.id, Tutorial.is_published == True).first()

    data = _serialize_artwork(art, user_fav)
    data["related"] = [_serialize_artwork(r) for r in related_rows]
    data["tutorial"] = {"id": tut.id, "title": tut.title} if tut else None
    return data


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_artwork(
    title: str = Form(...),
    category_id: int = Form(...),
    description: str = Form(...),
    difficulty: str = Form("Intermediate"),
    estimated_time: str = Form("8 hours"),
    is_published: bool = Form(True),
    is_featured: bool = Form(False),
    grid_enabled: bool = Form(True),
    image: UploadFile = File(...),
    extra_images: list[UploadFile] = File(default=[]),
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    main_url = await save_validated_image(image, "artworks")
    extra_urls = []
    for extra in extra_images:
        if extra and extra.filename:
            extra_urls.append(await save_validated_image(extra, "artworks"))

    base_slug = slugify(title)
    unique_slug = base_slug
    if db.query(Artwork).filter(Artwork.slug == unique_slug).first():
        unique_slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"

    art = Artwork(
        title=title.strip(),
        slug=unique_slug,
        description=description.strip(),
        category_id=category_id,
        image_url=main_url,
        extra_images=extra_urls,
        difficulty=difficulty,
        estimated_time=estimated_time,
        is_published=is_published,
        is_featured=is_featured,
        grid_enabled=grid_enabled,
    )
    db.add(art)
    db.flush()
    db.add(GridSetting(artwork_id=art.id, user_id=None))
    db.commit()
    db.refresh(art)
    return _serialize_artwork(art)


@router.put("/{artwork_id}")
async def update_artwork(
    artwork_id: int,
    title: str = Form(...),
    category_id: int = Form(...),
    description: str = Form(...),
    difficulty: str = Form("Intermediate"),
    estimated_time: str = Form("8 hours"),
    is_published: bool = Form(True),
    is_featured: bool = Form(False),
    grid_enabled: bool = Form(True),
    image: Optional[UploadFile] = File(None),
    extra_images: list[UploadFile] = File(default=[]),
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")

    art.title = title.strip()
    art.category_id = category_id
    art.description = description.strip()
    art.difficulty = difficulty
    art.estimated_time = estimated_time
    art.is_published = is_published
    art.is_featured = is_featured
    art.grid_enabled = grid_enabled

    if image and image.filename:
        art.image_url = await save_validated_image(image, "artworks")
    if extra_images:
        new_extras = list(art.extra_images or [])
        for extra in extra_images:
            if extra and extra.filename:
                new_extras.append(await save_validated_image(extra, "artworks"))
        art.extra_images = new_extras

    db.commit()
    db.refresh(art)
    return _serialize_artwork(art)


@router.delete("/{artwork_id}")
def delete_artwork(
    artwork_id: int,
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")
    db.delete(art)
    db.commit()
    return {"message": "Artwork deleted"}


@router.post("/{artwork_id}/like")
def toggle_like(
    artwork_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")

    fav = db.query(Favourite).filter(Favourite.user_id == current_user.id, Favourite.artwork_id == artwork_id).first()
    if not fav:
        fav = Favourite(user_id=current_user.id, artwork_id=artwork_id, liked=True, favourited=False)
        db.add(fav)
        art.likes_count = (art.likes_count or 0) + 1
    else:
        fav.liked = not fav.liked
        art.likes_count = max(0, (art.likes_count or 0) + (1 if fav.liked else -1))

    db.commit()
    return {"liked": fav.liked, "likes_count": art.likes_count}


@router.post("/{artwork_id}/favourite")
def toggle_favourite(
    artwork_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")

    fav = db.query(Favourite).filter(Favourite.user_id == current_user.id, Favourite.artwork_id == artwork_id).first()
    if not fav:
        fav = Favourite(user_id=current_user.id, artwork_id=artwork_id, liked=False, favourited=True)
        db.add(fav)
    else:
        fav.favourited = not fav.favourited

    db.commit()
    return {"favourited": fav.favourited}
