from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Artwork, GridSetting, User
from ..schemas.artwork import GridGenerateRequest, GridSettingsPayload
from ..services.grid_service import generate_printable_grid_png
from ..services.image_service import resolve_local_upload_path
from ..utils.security import get_current_user, get_optional_user

router = APIRouter(prefix="/api/grid", tags=["Grid Learning System"])


@router.get("/settings/{artwork_id}")
def get_grid_settings(
    artwork_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")

    setting = None
    if current_user:
        setting = db.query(GridSetting).filter(
            GridSetting.artwork_id == artwork_id, GridSetting.user_id == current_user.id
        ).first()
    if not setting:
        setting = db.query(GridSetting).filter(
            GridSetting.artwork_id == artwork_id, GridSetting.user_id == None
        ).first()

    if not setting:
        return {
            "artwork_id": artwork_id,
            "rows": 8,
            "cols": 8,
            "line_thickness": 1.5,
            "opacity": 0.75,
            "grid_color": "#a83c32",
            "show_grid": True,
            "show_labels": True,
            "paper_size": "A4",
            "highlighted_cells": [],
        }

    return {
        "artwork_id": artwork_id,
        "rows": setting.rows,
        "cols": setting.cols,
        "line_thickness": setting.line_thickness,
        "opacity": setting.opacity,
        "grid_color": setting.grid_color,
        "show_grid": setting.show_grid,
        "show_labels": setting.show_labels,
        "paper_size": setting.paper_size,
        "highlighted_cells": setting.highlighted_cells or [],
    }


@router.put("/settings/{artwork_id}")
def save_grid_settings(
    artwork_id: int,
    payload: GridSettingsPayload,
    as_default: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    art = db.query(Artwork).filter(Artwork.id == artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")

    is_artist_default = as_default and current_user.role in ("artist", "admin")
    target_user_id = None if is_artist_default else current_user.id

    if is_artist_default:
        if payload.grid_enabled is not None:
            art.grid_enabled = payload.grid_enabled
        if payload.downloadable_reference is not None:
            art.downloadable_reference = payload.downloadable_reference

    setting = db.query(GridSetting).filter(
        GridSetting.artwork_id == artwork_id,
        GridSetting.user_id == target_user_id,
    ).first()

    if not setting:
        setting = GridSetting(artwork_id=artwork_id, user_id=target_user_id)
        db.add(setting)

    setting.rows = payload.rows
    setting.cols = payload.cols
    setting.line_thickness = payload.line_thickness
    setting.opacity = payload.opacity
    setting.grid_color = payload.grid_color
    setting.show_grid = payload.show_grid
    setting.show_labels = payload.show_labels
    setting.paper_size = payload.paper_size
    setting.highlighted_cells = payload.highlighted_cells

    db.commit()
    return {"message": "Grid settings saved", "is_default": is_artist_default}


@router.post("/generate")
def generate_printable_grid(payload: GridGenerateRequest, db: Session = Depends(get_db)):
    art = db.query(Artwork).filter(Artwork.id == payload.artwork_id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Artwork not found")
    if not art.grid_enabled or not art.downloadable_reference:
        raise HTTPException(status_code=403, detail="Grid download is disabled for this artwork")

    image_path = resolve_local_upload_path(art.image_url)
    png_bytes = generate_printable_grid_png(
        image_path=image_path,
        rows=payload.rows,
        cols=payload.cols,
        line_thickness=payload.line_thickness,
        opacity=payload.opacity,
        grid_color=payload.grid_color,
        show_grid=payload.show_grid,
        show_labels=payload.show_labels,
        paper_size=payload.paper_size,
        highlighted_cells=payload.highlighted_cells,
        artwork_title=art.title,
    )
    filename = f"dhiru-art-{payload.paper_size}-{payload.rows}x{payload.cols}.png"
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
