from sqlalchemy import Column, Integer, String, Text
from sqlalchemy.orm import relationship
from ..database import Base


class ArtworkCategory(Base):
    __tablename__ = "artwork_categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    slug = Column(String(100), unique=True, index=True, nullable=False)
    description = Column(Text, nullable=True)
    display_order = Column(Integer, default=0, nullable=False)

    artworks = relationship("Artwork", back_populates="category")
    tutorials = relationship("Tutorial", back_populates="category")
