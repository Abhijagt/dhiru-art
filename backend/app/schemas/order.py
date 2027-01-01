from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


ORDER_STATUS_CHOICES = [
    "Order Submitted",
    "Awaiting Artist Approval",
    "Approved",
    "Payment Pending",
    "Payment Completed",
    "Drawing in Progress",
    "Quality Checking",
    "Completed",
    "Shipped",
    "Delivered",
    "Cancelled",
]


class OrderStatusUpdateRequest(BaseModel):
    status: str
    final_price: Optional[float] = Field(default=None, ge=0)
    artist_notes: Optional[str] = None


class PaymentCreateOrderRequest(BaseModel):
    order_id: int


class PaymentVerifyRequest(BaseModel):
    order_id: int
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class OrderStatusHistoryOut(BaseModel):
    id: int
    status: str
    note: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}
