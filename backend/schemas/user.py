from uuid import UUID
from pydantic import BaseModel, field_validator
from typing import Literal
import re

class CreateUserRequest(BaseModel):
    username: str
    password: str
    name: str
    phone: str | None = None
    role: str
    location_id: UUID | None = None
    bus: str | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return value

        value = value.strip()

        if not re.fullmatch(r"[6-9]\d{9}", value):
            raise ValueError(
                "Phone number must be a valid 10-digit Indian mobile number"
            )

        return value

class UpdateUserRequest(BaseModel):
    username: str | None = None
    password: str | None = None
    name: str | None = None
    phone: str | None = None
    role: Literal["user", "driver"] | None = None
    location_id: UUID | None = None
    bus: str | None = None
    is_active: bool | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return value

        value = value.strip()

        if not re.fullmatch(r"[6-9]\d{9}", value):
            raise ValueError(
                "Phone number must be a valid 10-digit Indian mobile number"
            )

        return value
        
class UserResponse(BaseModel):
    id: UUID

    username: str
    name: str
    phone: str | None

    role: str

    location_id: UUID | None

    battalion: str | None
    bus: str | None

    is_active: bool

    model_config = {"from_attributes": True}

class UserLocationResponse(BaseModel):
    id: UUID
    latitude: float
    longitude: float
    road_name: str | None


class UserRouteResponse(BaseModel):
    id: UUID
    route_number: int
    name: str


class UserWithLocationResponse(BaseModel):
    id: UUID
    username: str
    name: str
    phone: str | None
    role: str
    battalion: str | None
    bus: str | None
    is_active: bool
    location: UserLocationResponse | None
    route: UserRouteResponse | None