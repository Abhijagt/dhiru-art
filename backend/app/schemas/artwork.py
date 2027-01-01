from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None

    model_config = {"from_attributes": True}


class GridSettingsPayload(BaseModel):
    rows: int = Field(default=8, ge=1, le=26)
    cols: int = Field(default=8, ge=1, le=30)
    line_thickness: float = Field(default=1.5, ge=0.5, le=8.0)
    opacity: float = Field(default=0.75, ge=0.05, le=1.0)
    grid_color: str = Field(default="#a83c32", max_length=30)
    show_grid: bool = True
    show_labels: bool = True
    paper_size: str = Field(default="A4", pattern="^(A0|A1|A2|A3|A4)$")
    highlighted_cells: list[str] = Field(default_factory=list)
    grid_enabled: Optional[bool] = None
    downloadable_reference: Optional[bool] = None


class GridGenerateRequest(GridSettingsPayload):
    artwork_id: int


class ArtworkOut(BaseModel):
    id: int
    title: str
    slug: str
    description: str
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    image_url: str
    extra_images: list[str] = Field(default_factory=list)
    difficulty: str
    estimated_time: str
    creation_date: datetime
    grid_enabled: bool
    downloadable_reference: bool
    is_featured: bool
    is_published: bool
    views_count: int
    likes_count: int
    is_liked: bool = False
    is_favourited: bool = False
