from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# ---------- Users ----------
class UserBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=5, max_length=32)
    upi_id: str | None = None


class UserCreate(UserBase):
    pass


class UserUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    upi_id: str | None = None


class UserOut(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    created_at: datetime


# ---------- Expenses ----------
class ShareInput(BaseModel):
    user_id: int
    # Optional explicit amount; if omitted the expense is split equally.
    amount: float | None = None


class ExpenseCreate(BaseModel):
    description: str = Field(min_length=1, max_length=255)
    amount: float = Field(gt=0)
    payer_id: int
    participant_ids: list[int] = Field(default_factory=list)
    # Optional custom split; overrides participant_ids equal split when provided.
    shares: list[ShareInput] | None = None
    notes: str | None = None


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    share_id: int
    amount: float
    method: str
    upi_ref: str | None
    proof_url: str | None
    status: str
    created_at: datetime


class ShareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    user_name: str
    amount: float
    settled: bool
    payments: list[PaymentOut] = []


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    description: str
    amount: float
    payer_id: int
    payer_name: str
    invoice_url: str | None
    notes: str | None
    created_at: datetime
    shares: list[ShareOut]


# ---------- Payments ----------
class PaymentCreate(BaseModel):
    share_id: int
    amount: float | None = None  # defaults to full share amount
    method: str = "upi"
    upi_ref: str | None = None


# ---------- Invitations ----------
class InvitationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=5, max_length=32)
    upi_id: str | None = None


class InvitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    status: str
    created_at: datetime
    accept_url: str
    whatsapp_url: str


# ---------- Balances ----------
class BalanceEntry(BaseModel):
    user_id: int
    user_name: str
    # Positive: this person owes YOU. Negative: YOU owe them.
    net: float


class UserBalance(BaseModel):
    user_id: int
    user_name: str
    total_paid: float          # amount fronted as payer
    total_share: float         # their portion across all expenses
    you_are_owed: float        # unsettled money owed TO this user
    you_owe: float             # unsettled money this user owes others
    net: float                 # you_are_owed - you_owe
    breakdown: list[BalanceEntry]


# ---------- Messaging ----------
class MessagePreview(BaseModel):
    to_name: str
    to_phone: str
    body: str
    whatsapp_url: str
    sent: bool
