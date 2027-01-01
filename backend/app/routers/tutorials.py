import json
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Tutorial, TutorialStep, User
from ..services.image_service import save_validated_image
from ..utils.security import get_optional_user, require_artist_or_admin, slugify

router = APIRouter(prefix="/api/tutorials", tags=["Tutorials"])


def _serialize_tutorial(t: Tutorial) -> dict:
    return {
        "id": t.id,
        "title": t.title,
        "slug": t.slug,
        "description": t.description,
        "category_id": t.category_id,
        "category_name": t.category.name if t.category else None,
        "category_slug": t.category.slug if t.category else None,
        "difficulty": t.difficulty,
        "video_url": t.video_url,
        "thumbnail_url": t.thumbnail_url,
        "is_published": t.is_published,
        "grid_based": t.grid_based,
        "artwork_id": t.artwork_id,
        "created_at": t.created_at,
        "steps": [
            {
                "id": s.id,
                "step_number": s.step_number,
                "title": s.title,
                "instruction": s.instruction,
                "image_url": s.image_url,
            }
            for s in (t.steps or [])
        ],
    }


@router.get("")
def list_tutorials(
    include_unpublished: bool = Query(False),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = db.query(Tutorial)
    if not (include_unpublished and current_user and current_user.role in ("artist", "admin")):
        q = q.filter(Tutorial.is_published == True)
    items = q.order_by(desc(Tutorial.created_at)).all()
    return {"items": [_serialize_tutorial(t) for t in items]}


@router.get("/{tutorial_id}")
def get_tutorial(
    tutorial_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    t = db.query(Tutorial).filter(Tutorial.id == tutorial_id).first()
    if not t or (not t.is_published and not (current_user and current_user.role in ("artist", "admin"))):
        raise HTTPException(status_code=404, detail="Tutorial not found")
    return _serialize_tutorial(t)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_tutorial(
    title: str = Form(...),
    description: str = Form(...),
    category_id: Optional[int] = Form(None),
    difficulty: str = Form("Beginner"),
    video_url: Optional[str] = Form(None),
    artwork_id: Optional[int] = Form(None),
    is_published: bool = Form(True),
    grid_based: bool = Form(True),
    steps_json: Optional[str] = Form(None),
    thumbnail: Optional[UploadFile] = File(None),
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    thumb_url = await save_validated_image(thumbnail, "tutorials") if (thumbnail and thumbnail.filename) else None
    base_slug = slugify(title)
    unique_slug = base_slug if not db.query(Tutorial).filter(Tutorial.slug == base_slug).first() else f"{base_slug}-{uuid.uuid4().hex[:6]}"

    tut = Tutorial(
        title=title.strip(),
        slug=unique_slug,
        description=description.strip(),
        category_id=category_id,
        difficulty=difficulty,
        video_url=video_url.strip() if video_url else None,
        thumbnail_url=thumb_url,
        is_published=is_published,
        grid_based=grid_based,
        artwork_id=artwork_id,
    )
    db.add(tut)
    db.flush()

    if steps_json:
        try:
            steps = json.loads(steps_json)
            for idx, st in enumerate(steps):
                db.add(TutorialStep(
                    tutorial_id=tut.id,
                    step_number=int(st.get("step_number", idx + 1)),
                    title=str(st.get("title", f"Step {idx + 1}")),
                    instruction=str(st.get("instruction", "")),
                    image_url=st.get("image_url"),
                ))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid steps_json payload") from exc

    db.commit()
    db.refresh(tut)
    return _serialize_tutorial(tut)


@router.put("/{tutorial_id}")
async def update_tutorial(
    tutorial_id: int,
    title: str = Form(...),
    description: str = Form(...),
    category_id: Optional[int] = Form(None),
    difficulty: str = Form("Beginner"),
    video_url: Optional[str] = Form(None),
    artwork_id: Optional[int] = Form(None),
    is_published: bool = Form(True),
    grid_based: bool = Form(True),
    steps_json: Optional[str] = Form(None),
    thumbnail: Optional[UploadFile] = File(None),
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    tut = db.query(Tutorial).filter(Tutorial.id == tutorial_id).first()
    if not tut:
        raise HTTPException(status_code=404, detail="Tutorial not found")

    tut.title = title.strip()
    tut.description = description.strip()
    tut.category_id = category_id
    tut.difficulty = difficulty
    tut.video_url = video_url.strip() if video_url else None
    tut.artwork_id = artwork_id
    tut.is_published = is_published
    tut.grid_based = grid_based

    if thumbnail and thumbnail.filename:
        tut.thumbnail_url = await save_validated_image(thumbnail, "tutorials")

    if steps_json is not None:
        db.query(TutorialStep).filter(TutorialStep.tutorial_id == tut.id).delete()
        try:
            steps = json.loads(steps_json) if steps_json else []
            for idx, st in enumerate(steps):
                db.add(TutorialStep(
                    tutorial_id=tut.id,
                    step_number=int(st.get("step_number", idx + 1)),
                    title=str(st.get("title", f"Step {idx + 1}")),
                    instruction=str(st.get("instruction", "")),
                    image_url=st.get("image_url"),
                ))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid steps_json payload") from exc

    db.commit()
    db.refresh(tut)
    return _serialize_tutorial(tut)


@router.delete("/{tutorial_id}")
def delete_tutorial(
    tutorial_id: int,
    _: User = Depends(require_artist_or_admin),
    db: Session = Depends(get_db),
):
    tut = db.query(Tutorial).filter(Tutorial.id == tutorial_id).first()
    if not tut:
        raise HTTPException(status_code=404, detail="Tutorial not found")
    db.delete(tut)
    db.commit()
    return {"message": "Tutorial deleted"}
