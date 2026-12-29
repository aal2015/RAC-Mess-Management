from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


MealType = Literal["lunch", "dinner"]


class CreateMealItemRequest(BaseModel):
    item: str = Field(min_length=1)
    served_date: date
    meal_type: MealType


class UpdateMealItemRequest(BaseModel):
    item: str | None = None
    served_date: date | None = None
    meal_type: MealType | None = None


class MealItemResponse(BaseModel):
    id: UUID
    item: str
    battalion: str
    served_date: date
    meal_type: MealType
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
