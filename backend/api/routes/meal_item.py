from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from api.deps import get_current_user
from core.database import get_db
from models.user import User
from models.meal_item import MealItem

from schemas.meal_item import (
    CreateMealItemRequest,
    UpdateMealItemRequest,
    MealItemResponse,
)

router = APIRouter(
    prefix="/meal-items",
    tags=["Meal Items"],
)


def check_admin(current_user: User):
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only admins can manage meal items",
        )


# READ MEAL ITEMS FOR A SPECIFIC DATE
@router.get("", response_model=list[MealItemResponse])
def get_meal_items(
    served_date: date,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(MealItem)
        .filter(
            MealItem.battalion == current_user.battalion,
            MealItem.served_date == served_date,
        )
        .order_by(
            MealItem.meal_type.asc(),
            MealItem.item.asc(),
        )
        .all()
    )


# READ ONE MEAL ITEM
@router.get("/{meal_item_id}", response_model=MealItemResponse)
def get_meal_item(
    meal_item_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    meal_item = (
        db.query(MealItem)
        .filter(
            MealItem.id == meal_item_id,
            MealItem.battalion == current_user.battalion,
        )
        .first()
    )

    if not meal_item:
        raise HTTPException(
            status_code=404,
            detail="Meal item not found",
        )

    return meal_item


# CREATE MEAL ITEM
@router.post("", response_model=MealItemResponse, status_code=201)
def create_meal_item(
    request: CreateMealItemRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_admin(current_user)

    item = request.item.strip()

    if not item:
        raise HTTPException(
            status_code=400,
            detail="Meal item cannot be empty",
        )

    meal_item = MealItem(
        item=item,
        battalion=current_user.battalion,
        served_date=request.served_date,
        meal_type=request.meal_type,
    )

    db.add(meal_item)

    try:
        db.commit()
        db.refresh(meal_item)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This meal item already exists for this date and meal type",
        )

    return meal_item


# UPDATE MEAL ITEM
@router.patch("/{meal_item_id}", response_model=MealItemResponse)
def update_meal_item(
    meal_item_id: UUID,
    request: UpdateMealItemRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_admin(current_user)

    meal_item = (
        db.query(MealItem)
        .filter(
            MealItem.id == meal_item_id,
            MealItem.battalion == current_user.battalion,
        )
        .first()
    )

    if not meal_item:
        raise HTTPException(
            status_code=404,
            detail="Meal item not found",
        )

    updates = request.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No fields provided for update",
        )

    if "item" in updates:
        if updates["item"] is None or not updates["item"].strip():
            raise HTTPException(
                status_code=400,
                detail="Meal item cannot be empty",
            )

        updates["item"] = updates["item"].strip()

    if any(value is None for value in updates.values()):
        raise HTTPException(
            status_code=400,
            detail="Fields cannot be null",
        )

    for field, value in updates.items():
        setattr(meal_item, field, value)

    try:
        db.commit()
        db.refresh(meal_item)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This meal item already exists for this date and meal type",
        )

    return meal_item


# DELETE MEAL ITEM
@router.delete("/{meal_item_id}")
def delete_meal_item(
    meal_item_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_admin(current_user)

    meal_item = (
        db.query(MealItem)
        .filter(
            MealItem.id == meal_item_id,
            MealItem.battalion == current_user.battalion,
        )
        .first()
    )

    if not meal_item:
        raise HTTPException(
            status_code=404,
            detail="Meal item not found",
        )

    db.delete(meal_item)
    db.commit()

    return {
        "message": "Meal item deleted successfully"
    }
