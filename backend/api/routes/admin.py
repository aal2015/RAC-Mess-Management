from datetime import date
from uuid import UUID
import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from api.deps import get_current_admin
from core.database import get_db
from models.meal_booking import MealBooking
from core.security import hash_password
from models.user import User
from schemas.user import CreateUserRequest, UserResponse, UpdateUserRequest
from models.meal_item import MealItem
from schemas.meal_item import (
    CreateMealItemRequest,
    MealItemResponse,
)
from schemas.meal_booking import (
    CreateMealBookingsRequest,
    MealBookingResponse,
    CancelUserBookingRequest
)
from models.location import Location, MessLocation
from schemas.location import (
    CreateLocationRequest,
    LocationResponse,
    UpdateLocationRequest,
    CreateMessLocationRequest,
    MessLocationResponse,
    AssignLocationRequest,
)
from models.route_location import RouteLocation
from models.route import Route
from schemas.route import (
    RouteLocationResponse,
    UpdateRouteLocationRequest,
    AddRouteLocationRequest,
)
from models.route_location import RouteLocation
from models.route import Route
from models.location import MessLocation
from schemas.route import AddRouteMessLocationRequest


router = APIRouter(
    prefix="/admin",
    tags=["Admin"]
)

@router.post(
    "/users",
    response_model=UserResponse
)
def create_user(
    request: CreateUserRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    if request.role not in ["user", "driver"]:
        raise HTTPException(
            status_code=400,
            detail="Role must be user or driver"
        )

    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion"
        )

    exists = (
        db.query(User)
        .filter(User.username == request.username)
        .first()
    )

    if exists:
        raise HTTPException(
            status_code=409,
            detail="Username already exists"
        )

    user = User(
        username=request.username,
        password_hash=hash_password(request.password),
        name=request.name,
        phone=request.phone,
        role=request.role,
        location_id=request.location_id,

        # Inferred from the authenticated admin
        battalion=admin.battalion,

        bus=request.bus,
        is_active=True
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user

@router.get(
    "/users/{user_id}",
    response_model=UserResponse
)

def get_user(
    user_id: UUID,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion"
        )

    user = (
        db.query(User)
        .filter(
            User.id == user_id,
            User.battalion == admin.battalion
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return user

@router.patch(
    "/users/{user_id}",
    response_model=UserResponse
)
def update_user(
    user_id: UUID,
    request: UpdateUserRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion"
        )

    user = (
        db.query(User)
        .filter(
            User.id == user_id,
            User.battalion == admin.battalion
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    updates = request.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No fields provided for update"
        )

    # Required fields cannot be null
    for field in ["username", "name", "password", "role", "is_active"]:
        if field in updates and updates[field] is None:
            raise HTTPException(
                status_code=400,
                detail=f"{field} cannot be null"
            )

    # Username validation and uniqueness
    if "username" in updates:
        updates["username"] = updates["username"].strip()

        if not updates["username"]:
            raise HTTPException(
                status_code=400,
                detail="Username cannot be empty"
            )

        exists = (
            db.query(User)
            .filter(
                User.username == updates["username"],
                User.id != user_id
            )
            .first()
        )

        if exists:
            raise HTTPException(
                status_code=409,
                detail="Username already exists"
            )

    # Name validation
    if "name" in updates:
        updates["name"] = updates["name"].strip()

        if not updates["name"]:
            raise HTTPException(
                status_code=400,
                detail="Name cannot be empty"
            )

    # Phone number handling
    if "phone" in updates and updates["phone"] is not None:
        updates["phone"] = updates["phone"].strip()

        if not re.fullmatch(r"[6-9]\d{9}", updates["phone"]):
            raise HTTPException(
                status_code=400,
                detail="Phone number must be a valid 10-digit Indian mobile number"
            )

    # Password hashing
    if "password" in updates:
        if not updates["password"]:
            raise HTTPException(
                status_code=400,
                detail="Password cannot be empty"
            )

        updates["password_hash"] = hash_password(
            updates.pop("password")
        )

    # Apply updates, including phone
    for field, value in updates.items():
        setattr(user, field, value)

    db.commit()
    db.refresh(user)

    return user

@router.post(
    "/meal-items",
    response_model=MealItemResponse,
    status_code=201,
)
def create_meal_item(
    request: CreateMealItemRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    item_name = request.item.strip()

    if not item_name:
        raise HTTPException(
            status_code=400,
            detail="Meal item cannot be empty",
        )

    exists = (
        db.query(MealItem)
        .filter(
            MealItem.item == item_name,
            MealItem.battalion == admin.battalion,
            MealItem.served_date == request.served_date,
        )
        .first()
    )

    if exists:
        raise HTTPException(
            status_code=409,
            detail="Meal item already exists for this date",
        )

    meal_item = MealItem(
        item=item_name,
        battalion=admin.battalion,
        served_date=request.served_date,
    )

    db.add(meal_item)
    db.commit()
    db.refresh(meal_item)

    return meal_item

@router.post(
    "/bookings",
    response_model=list[MealBookingResponse],
)
def create_meal_bookings(
    request: CreateMealBookingsRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    booking_user = (
        db.query(User)
        .filter(User.username == request.username)
        .first()
    )

    if not booking_user:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    if not booking_user.is_active:
        raise HTTPException(
            status_code=400,
            detail="User is inactive",
        )

    if not request.dates:
        raise HTTPException(
            status_code=400,
            detail="At least one date is required",
        )

    if not request.lunch and not request.dinner:
        raise HTTPException(
            status_code=400,
            detail="At least one meal must be selected",
        )

    dates = list(set(request.dates))
    today = date.today()

    if any(booking_date < today for booking_date in dates):
        raise HTTPException(
            status_code=400,
            detail="Cannot create bookings for past dates",
        )

    existing = (
        db.query(MealBooking)
        .filter(
            MealBooking.user_id == booking_user.id,
            MealBooking.book_date.in_(dates),
        )
        .all()
    )

    if existing:
        existing_dates = [
            booking.book_date.isoformat()
            for booking in existing
        ]

        raise HTTPException(
            status_code=409,
            detail={
                "message": "Booking already exists for one or more dates",
                "dates": existing_dates,
            },
        )

    bookings = []

    for booking_date in dates:
        booking = MealBooking(
            user_id=booking_user.id,
            book_date=booking_date,
            lunch=request.lunch,
            dinner=request.dinner,
        )

        db.add(booking)
        bookings.append(booking)

    db.commit()

    for booking in bookings:
        db.refresh(booking)

    return bookings

@router.delete("/bookings")
def cancel_user_booking(
    request: CancelUserBookingRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    booking_user = (
        db.query(User)
        .filter(User.username == request.username)
        .first()
    )

    if not booking_user:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    if booking_user.battalion != admin.battalion:
        raise HTTPException(
            status_code=403,
            detail="You can only access users in your battalion",
        )

    booking = (
        db.query(MealBooking)
        .filter(
            MealBooking.user_id == booking_user.id,
            MealBooking.book_date == request.book_date,
        )
        .first()
    )

    if not booking:
        raise HTTPException(
            status_code=404,
            detail="Booking not found",
        )

    db.delete(booking)
    db.commit()

    return {
        "message": "Booking cancelled successfully",
        "username": request.username,
        "book_date": request.book_date,
    }

@router.post("/locations", response_model=LocationResponse)
def create_location(
    request: CreateLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    location = Location(
        battalion=admin.battalion,
        latitude=request.latitude,
        longitude=request.longitude,
        road_name=request.road_name,
    )

    db.add(location)
    db.commit()
    db.refresh(location)

    return location

@router.put("/assign-location/{username}")
def assign_user_location(
    username: str,
    request: AssignLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    user = (
        db.query(User)
        .filter(
            User.username == username,
            User.battalion == admin.battalion,
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found in your battalion",
        )

    location = (
        db.query(Location)
        .filter(
            Location.id == request.location_id,
            Location.battalion == admin.battalion,
        )
        .first()
    )

    if not location:
        raise HTTPException(
            status_code=404,
            detail="Location not found in your battalion",
        )

    if user.location_id == location.id:
        return {
            "message": "User is already assigned to this location",
            "username": user.username,
            "location_id": str(location.id),
        }

    try:
        user.location_id = location.id
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to assign location to user",
        )

    return {
        "message": "Location assigned successfully",
        "username": user.username,
        "location_id": str(location.id),
    }

@router.patch(
    "/locations/{username}",
    response_model=LocationResponse,
)
def update_user_location(
    username: str,
    request: UpdateLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    user = (
        db.query(User)
        .filter(
            User.username == username,
            User.battalion == admin.battalion,
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found in your battalion",
        )

    if not user.location_id:
        raise HTTPException(
            status_code=404,
            detail="User does not have a location",
        )

    location = db.get(Location, user.location_id)

    if not location:
        user.location_id = None
        db.commit()
        raise HTTPException(
            status_code=404,
            detail="Location not found",
        )

    if location.battalion != admin.battalion:
        raise HTTPException(
            status_code=403,
            detail="Location does not belong to your battalion",
        )

    if request.latitude is not None:
        location.latitude = request.latitude

    if request.longitude is not None:
        location.longitude = request.longitude

    if request.road_name is not None:
        location.road_name = request.road_name

    db.commit()
    db.refresh(location)

    return location

@router.patch(
    "/locations/{username}/assign",
    response_model=LocationResponse,
)
def assign_user_location(
    username: str,
    request: AssignLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    user = (
        db.query(User)
        .filter(
            User.username == username,
            User.battalion == admin.battalion,
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found in your battalion",
        )

    location = db.query(Location).filter(
        Location.id == request.location_id,
        Location.battalion == admin.battalion,
    ).first()

    if not location:
        raise HTTPException(
            status_code=404,
            detail="Location not found in your battalion",
        )

    user.location_id = location.id
    db.commit()
    db.refresh(location)

    return location


@router.delete("/locations/{username}")
def delete_user_location(
    username: str,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    user = (
        db.query(User)
        .filter(
            User.username == username,
            User.battalion == admin.battalion,
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found in your battalion",
        )

    if not user.location_id:
        raise HTTPException(
            status_code=404,
            detail="User does not have a location",
        )

    # Only remove this user's assignment.
    # Keep the shared Location record intact.
    user.location_id = None

    db.commit()

    return {
        "message": "User location unassigned successfully",
        "username": user.username,
    }


@router.post(
    "/{route_number}/locations",
    response_model=RouteLocationResponse,
)
def link_route_location(
    route_number: int,
    request: AddRouteLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    route = (
        db.query(Route)
        .filter(
            Route.route_number == route_number,
            Route.battalion == admin.battalion,
        )
        .first()
    )

    if not route:
        raise HTTPException(
            status_code=404,
            detail="Route not found in your battalion",
        )

    location = (
        db.query(Location)
        .filter(
            Location.id == request.location_id,
            Location.battalion == admin.battalion,
        )
        .first()
    )

    if not location:
        raise HTTPException(
            status_code=404,
        detail="Location not found in your battalion",
    )

    existing = (
        db.query(RouteLocation)
        .filter(
            RouteLocation.route_id == route.id,
            RouteLocation.location_id == request.location_id,
        )
        .first()
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Location is already assigned to this route",
        )

    if request.stop_order is not None:
        existing_order = (
            db.query(RouteLocation)
            .filter(
                RouteLocation.route_id == route.id,
                RouteLocation.stop_order == request.stop_order,
            )
            .first()
        )

        if existing_order:
            raise HTTPException(
                status_code=409,
                detail="Stop order already exists for this route",
            )

    route_location = RouteLocation(
        route_id=route.id,
        location_id=request.location_id,
        stop_order=request.stop_order,
    )

    db.add(route_location)
    db.commit()
    db.refresh(route_location)

    return route_location


# update stop order
@router.patch(
    "/{route_number}/locations/{location_id}",
    response_model=RouteLocationResponse,
)
def update_route_location(
    route_number: int,
    location_id: UUID,
    request: UpdateRouteLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    route = (
        db.query(Route)
        .filter(
            Route.route_number == route_number,
            Route.battalion == admin.battalion,
        )
        .first()
    )

    if not route:
        raise HTTPException(
            status_code=404,
            detail="Route not found in your battalion",
        )

    route_location = (
        db.query(RouteLocation)
        .filter(
            RouteLocation.route_id == route.id,
            RouteLocation.location_id == location_id,
        )
        .first()
    )

    if not route_location:
        raise HTTPException(
            status_code=404,
            detail="Location is not assigned to this route",
        )

    if request.stop_order is not None:
        existing_order = (
            db.query(RouteLocation)
            .filter(
                RouteLocation.route_id == route.id,
                RouteLocation.stop_order == request.stop_order,
                RouteLocation.location_id != location_id,
            )
            .first()
        )

        if existing_order:
            raise HTTPException(
                status_code=409,
                detail="Stop order already exists for this route",
            )

    route_location.stop_order = request.stop_order

    db.commit()
    db.refresh(route_location)

    return route_location

@router.delete(
    "/{route_number}/locations/{location_id}",
)
def delete_route_location(
    route_number: int,
    location_id: UUID,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    route = (
        db.query(Route)
        .filter(
            Route.route_number == route_number,
            Route.battalion == admin.battalion,
        )
        .first()
    )

    if not route:
        raise HTTPException(
            status_code=404,
            detail="Route not found in your battalion",
        )

    route_location = (
        db.query(RouteLocation)
        .filter(
            RouteLocation.route_id == route.id,
            RouteLocation.location_id == location_id,
        )
        .first()
    )

    if not route_location:
        raise HTTPException(
            status_code=404,
            detail="Location is not assigned to this route",
        )

    db.delete(route_location)
    db.commit()

    return {
        "message": "Location removed from route successfully",
    }

@router.delete("/delete-locations/{location_id}")
def delete_location(
    location_id: UUID,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    location = (
        db.query(Location)
        .filter(
            Location.id == location_id,
            Location.battalion == admin.battalion,
        )
        .first()
    )

    if not location:
        raise HTTPException(
            status_code=404,
            detail="Location not found in your battalion",
        )

    try:
        # Remove the reference from every user assigned to this location.
        db.query(User).filter(
            User.location_id == location.id,
            User.battalion == admin.battalion,
        ).update(
            {User.location_id: None},
            synchronize_session=False,
        )

        # Delete the location, not the users.
        db.delete(location)
        db.commit()

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to delete location",
        )

    return {
        "message": "Location deleted successfully",
        "location_id": str(location_id),
    }


@router.post(
    "/mess-locations",
    response_model=MessLocationResponse,
    status_code=201,
)
def create_mess_location(
    request: CreateMessLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    mess_location = MessLocation(
        name=request.name,
        battalion=admin.battalion,
        latitude=request.latitude,
        longitude=request.longitude,
        landmark=request.landmark,
    )

    db.add(mess_location)
    db.commit()
    db.refresh(mess_location)

    return mess_location

@router.post("/routes/{route_id}/mess-locations", status_code=201)
def assign_mess_location_to_route(
    route_id: UUID,
    request: AddRouteMessLocationRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not admin.battalion:
        raise HTTPException(
            status_code=400,
            detail="Admin is not assigned to a battalion",
        )

    route = (
        db.query(Route)
        .filter(
            Route.id == route_id,
            Route.battalion == admin.battalion,
        )
        .first()
    )

    if not route:
        raise HTTPException(
            status_code=404,
            detail="Route not found in your battalion",
        )

    mess_location = (
        db.query(MessLocation)
        .filter(
            MessLocation.id == request.mess_location_id,
            MessLocation.battalion == admin.battalion,
        )
        .first()
    )

    if not mess_location:
        raise HTTPException(
            status_code=404,
            detail="Mess location not found in your battalion",
        )

    existing = (
        db.query(RouteLocation)
        .filter(
            RouteLocation.route_id == route.id,
            RouteLocation.mess_location_id == mess_location.id,
        )
        .first()
    )

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Mess location is already assigned to this route",
        )

    if request.stop_order is not None:
        order_exists = (
            db.query(RouteLocation)
            .filter(
                RouteLocation.route_id == route.id,
                RouteLocation.stop_order == request.stop_order,
            )
            .first()
        )

        if order_exists:
            raise HTTPException(
                status_code=409,
                detail="This stop order is already used by the route",
            )

    assignment = RouteLocation(
        route_id=route.id,
        mess_location_id=mess_location.id,
        location_id=None,
        stop_order=request.stop_order,
    )

    db.add(assignment)
    db.commit()
    db.refresh(assignment)

    return {
        "id": assignment.id,
        "route_id": assignment.route_id,
        "mess_location_id": assignment.mess_location_id,
        "stop_order": assignment.stop_order,
    }