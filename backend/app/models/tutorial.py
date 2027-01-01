from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Tutorial(Base):
    __tablename__ = "tutorials"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    slug = Column(String(220), unique=True, index=True, nullable=False)
    description = Column(Text, nullable=False)
    category_id = Column(Integer, ForeignKey("artwork_categories.id", ondelete="SET NULL"), nullable=True)
    difficulty = Column(String(40), default="Beginner", nullable=False)
    video_url = Column(String(500), nullable=True)
    thumbnail_url = Column(String(500), nullable=True)
    is_published = Column(Boolean, default=True, nullable=False)
    grid_based = Column(Boolean, default=True, nullable=False)
    artwork_id = Column(Integer, ForeignKey("artworks.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    category = relationship("ArtworkCategory", back_populates="tutorials")
    artwork = relationship("Artwork", back_populates="tutorials")
    steps = relationship("TutorialStep", back_populates="tutorial", order_by="TutorialStep.step_number", cascade="all, delete-orphan")


class TutorialStep(Base):
    __tablename__ = "tutorial_steps"

    id = Column(Integer, primary_key=True, index=True)
    tutorial_id = Column(Integer, ForeignKey("tutorials.id", ondelete="CASCADE"), nullable=False, index=True)
    step_number = Column(Integer, nullable=False)
    title = Column(String(180), nullable=False)
    instruction = Column(Text, nullable=False)
    image_url = Column(String(500), nullable=True)

    tutorial = relationship("Tutorial", back_populates="steps")
