from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class TutorialStepOut(BaseModel):
    id: int
    step_number: int
    title: str
    instruction: str
    image_url: Optional[str] = None

    model_config = {"from_attributes": True}


class TutorialOut(BaseModel):
    id: int
    title: str
    slug: str
    description: str
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    category_slug: Optional[str] = None
    difficulty: str
    video_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    is_published: bool
    grid_based: bool
    artwork_id: Optional[int] = None
    created_at: datetime
    steps: list[TutorialStepOut] = []
