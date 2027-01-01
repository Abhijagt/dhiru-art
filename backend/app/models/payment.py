from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("portrait_orders.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    amount = Column(Float, nullable=False)
    currency = Column(String(10), default="INR", nullable=False)
    gateway = Column(String(40), default="razorpay_sandbox", nullable=False)
    razorpay_order_id = Column(String(120), nullable=True, index=True)
    razorpay_payment_id = Column(String(120), nullable=True)
    razorpay_signature = Column(String(255), nullable=True)
    transaction_id = Column(String(120), unique=True, nullable=True)
    status = Column(String(30), default="pending", nullable=False)  # pending, completed, failed, refunded
    receipt_number = Column(String(60), unique=True, nullable=True)
    is_sandbox = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    order = relationship("PortraitOrder", back_populates="payments")
    user = relationship("User", back_populates="payments")
