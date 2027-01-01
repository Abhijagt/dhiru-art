from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=180)
    phone: Optional[str] = Field(default=None, max_length=30)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    phone: Optional[str] = None
    role: str
    avatar_url: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProgressUpdateRequest(BaseModel):
    artwork_id: Optional[int] = None
    tutorial_id: Optional[int] = None
    completed_cells: Optional[list[str]] = None
    notes: Optional[str] = None
    progress_percent: Optional[int] = Field(default=None, ge=0, le=100)


class ArtistProfileOut(BaseModel):
    artist_name: str
    profile_photo_url: Optional[str] = None
    bio: Optional[str] = None
    experience_years: int
    specializations: Optional[str] = None
    portfolio_description: Optional[str] = None
    instagram_handle: str
    instagram_url: str
    contact_number: str
    email: Optional[str] = None
    pricing_config: dict[str, Any]
    stats: Optional[dict[str, Any]] = None
