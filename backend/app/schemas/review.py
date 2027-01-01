from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class ReviewModerateRequest(BaseModel):
    status: str = Field(..., pattern="^(pending|approved|rejected)$")
    is_featured: Optional[bool] = None


class ReviewOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    order_id: Optional[int] = None
    customer_name: str
    rating: int
    comment: str
    completed_photo_url: Optional[str] = None
    status: str
    is_featured: bool
    created_at: datetime

    model_config = {"from_attributes": True}
