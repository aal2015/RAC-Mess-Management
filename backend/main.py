from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.routes import auth, admin, health, users, maintainer, location, admin_routes, routes, tracking, meal_item
from models.user import User
from models.location import Location
from models.meal_item import MealItem
from models.meal_booking import MealBooking
from models.battalion import Battalion

app = FastAPI(
    title="RAC Mess Management API",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(users.router)
app.include_router(maintainer.router)
app.include_router(location.router)
app.include_router(admin_routes.router)
app.include_router(routes.router)
app.include_router(tracking.router)
app.include_router(meal_item.router)