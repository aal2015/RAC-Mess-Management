# schemas/meal_item.py

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CreateMealItemRequest(BaseModel):
    item: str = Field(min_length=1)
    served_date: date


class UpdateMealItemRequest(BaseModel):
    item: str | None = Field(default=None, min_length=1)
    served_date: date | None = None


class MealItemResponse(BaseModel):
    id: UUID
    item: str
    battalion: str
    served_date: date
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)