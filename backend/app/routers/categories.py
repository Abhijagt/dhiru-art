from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ArtworkCategory
from ..schemas.artwork import CategoryOut

router = APIRouter(prefix="/api/categories", tags=["Categories"])


@router.get("", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.query(ArtworkCategory).order_by(ArtworkCategory.display_order, ArtworkCategory.name).all()
