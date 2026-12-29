from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    UUID as SQLAlchemyUUID,
    Date,
    DateTime,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base


class MealItem(Base):
    __tablename__ = "meal_items"

    id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )

    item: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    battalion: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    served_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    meal_type: Mapped[str] = mapped_column(
        String,
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint(
            "item",
            "battalion",
            "served_date",
            "meal_type",
            name="uq_meal_items_item_battalion_date_type",
        ),
    )