
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from main import app
from api.routes import admin as admin_routes

BATTALION = "Alpha"
OTHER_BATTALION = "Bravo"

ADMIN_ID = UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")
USER_ID = UUID("11111111-1111-1111-1111-111111111111")
DRIVER_ID = UUID("88888888-8888-8888-8888-888888888888")
MEAL_ITEM_ID = UUID("77777777-7777-7777-7777-777777777777")

NOW = datetime.now(timezone.utc)
SERVED_DATE = date(2026, 12, 29)


# --------------------------------------------------
# Fixtures and helpers
# --------------------------------------------------

@pytest.fixture
def db():
    return MagicMock()


@pytest.fixture
def admin():
    return SimpleNamespace(
        id=ADMIN_ID,
        username="admin",
        battalion=BATTALION,
        role="admin",
    )


@pytest.fixture
def test_user():
    return SimpleNamespace(
        id=USER_ID,
        username="testuser",
        battalion=BATTALION,
        role="user",
    )


@pytest.fixture
def driver():
    return SimpleNamespace(
        id=DRIVER_ID,
        username="driver",
        battalion=BATTALION,
        role="driver",
    )


@pytest.fixture
def client(db, admin):
    app.dependency_overrides[admin_routes.get_db] = lambda: db
    app.dependency_overrides[admin_routes.get_current_admin] = lambda: admin
    app.dependency_overrides[admin_routes.get_current_user] = lambda: admin

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


@pytest.fixture
def meal_item():
    return SimpleNamespace(
        id=MEAL_ITEM_ID,
        item="Rice",
        battalion=BATTALION,
        served_date=SERVED_DATE,
        created_at=NOW,
        updated_at=NOW,
    )


def make_query(first=None, all_=None):
    query = MagicMock()
    query.filter.return_value = query
    query.order_by.return_value = query
    query.first.return_value = first
    query.all.return_value = all_ if all_ is not None else []
    return query


def set_queries(db, *queries):
    db.query.side_effect = list(queries)


def set_refresh_defaults(db):
    def refresh(obj):
        if getattr(obj, "id", None) is None:
            obj.id = MEAL_ITEM_ID

        if hasattr(obj, "created_at") and obj.created_at is None:
            obj.created_at = NOW

        if hasattr(obj, "updated_at") and obj.updated_at is None:
            obj.updated_at = NOW

    db.refresh.side_effect = refresh


# --------------------------------------------------
# GET /admin/meal-items
# --------------------------------------------------

def test_get_meal_items_success(client, db, meal_item):
    set_queries(db, make_query(all_=[meal_item]))

    response = client.get("/admin/meal-items")

    assert response.status_code == 200

    data = response.json()
    assert len(data) == 1
    assert data[0]["item"] == "Rice"
    assert data[0]["battalion"] == BATTALION
    assert data[0]["served_date"] == str(SERVED_DATE)

    db.query.assert_called_once()


def test_get_meal_items_by_date(client, db, meal_item):
    set_queries(db, make_query(all_=[meal_item]))

    response = client.get(
        f"/admin/meal-items?served_date={SERVED_DATE}"
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["served_date"] == str(SERVED_DATE)


def test_get_meal_items_empty(client, db):
    set_queries(db, make_query(all_=[]))

    response = client.get("/admin/meal-items")

    assert response.status_code == 200
    assert response.json() == []


def test_driver_can_get_meal_items(
    client, db, driver, meal_item
):
    app.dependency_overrides[
        admin_routes.get_current_user
    ] = lambda: driver

    set_queries(db, make_query(all_=[meal_item]))

    response = client.get("/admin/meal-items")

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["item"] == "Rice"


def test_user_can_get_meal_items(
    client, db, test_user, meal_item
):
    app.dependency_overrides[
        admin_routes.get_current_user
    ] = lambda: test_user

    set_queries(db, make_query(all_=[meal_item]))

    response = client.get("/admin/meal-items")

    assert response.status_code == 200
    assert len(response.json()) == 1


# --------------------------------------------------
# GET /admin/meal-items/{meal_item_id}
# --------------------------------------------------

def test_get_meal_item_success(client, db, meal_item):
    set_queries(db, make_query(first=meal_item))

    response = client.get(
        f"/admin/meal-items/{MEAL_ITEM_ID}"
    )

    assert response.status_code == 200

    data = response.json()
    assert data["id"] == str(MEAL_ITEM_ID)
    assert data["item"] == "Rice"
    assert data["battalion"] == BATTALION


def test_get_meal_item_not_found(client, db):
    set_queries(db, make_query(first=None))

    response = client.get(
        f"/admin/meal-items/{MEAL_ITEM_ID}"
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Meal item not found"


# --------------------------------------------------
# POST /admin/meal-items
# --------------------------------------------------

def test_create_meal_item_success(client, db):
    set_refresh_defaults(db)

    response = client.post(
        "/admin/meal-items",
        json={
            "item": "  Rice  ",
            "served_date": str(SERVED_DATE),
        },
    )

    assert response.status_code == 201

    data = response.json()
    assert data["item"] == "Rice"
    assert data["battalion"] == BATTALION
    assert data["served_date"] == str(SERVED_DATE)
    assert data["id"] is not None

    db.add.assert_called_once()
    db.commit.assert_called_once()
    db.refresh.assert_called_once()


def test_create_meal_item_duplicate(client, db):
    db.commit.side_effect = IntegrityError(
        "INSERT",
        {},
        Exception("Unique constraint violation"),
    )

    response = client.post(
        "/admin/meal-items",
        json={
            "item": "Rice",
            "served_date": str(SERVED_DATE),
        },
    )

    assert response.status_code == 409
    assert response.json()["detail"] == (
        "This meal item already exists for this date"
    )

    db.add.assert_called_once()
    db.rollback.assert_called_once()


def test_create_meal_item_admin_without_battalion(
    client, db, admin
):
    admin.battalion = None

    response = client.post(
        "/admin/meal-items",
        json={
            "item": "Rice",
            "served_date": str(SERVED_DATE),
        },
    )

    assert response.status_code == 400
    db.add.assert_not_called()


def test_user_cannot_create_meal_item(
    client, db, test_user
):
    app.dependency_overrides[
        admin_routes.get_current_admin
    ] = lambda: test_user

    response = client.post(
        "/admin/meal-items",
        json={
            "item": "Rice",
            "served_date": str(SERVED_DATE),
        },
    )

    assert response.status_code == 403
    db.add.assert_not_called()


# --------------------------------------------------
# PATCH /admin/meal-items/{meal_item_id}
# --------------------------------------------------

def test_update_meal_item_success(client, db, meal_item):
    set_queries(db, make_query(first=meal_item))
    set_refresh_defaults(db)

    response = client.patch(
        f"/admin/meal-items/{MEAL_ITEM_ID}",
        json={"item": "Chicken Curry"},
    )

    assert response.status_code == 200
    assert response.json()["item"] == "Chicken Curry"

    db.commit.assert_called_once()
    db.refresh.assert_called_once()


def test_update_meal_item_date(client, db, meal_item):
    set_queries(db, make_query(first=meal_item))
    set_refresh_defaults(db)

    response = client.patch(
        f"/admin/meal-items/{MEAL_ITEM_ID}",
        json={"served_date": "2026-12-30"},
    )

    assert response.status_code == 200
    assert response.json()["served_date"] == "2026-12-30"

    db.commit.assert_called_once()


def test_update_meal_item_not_found(client, db):
    set_queries(db, make_query(first=None))

    response = client.patch(
        f"/admin/meal-items/{MEAL_ITEM_ID}",
        json={"item": "Chicken Curry"},
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Meal item not found"

    db.commit.assert_not_called()


def test_update_meal_item_empty_request(
    client, db, meal_item
):
    set_queries(db, make_query(first=meal_item))

    response = client.patch(
        f"/admin/meal-items/{MEAL_ITEM_ID}",
        json={},
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "No fields provided for update"

    db.commit.assert_not_called()


def test_update_meal_item_duplicate(client, db, meal_item):
    set_queries(db, make_query(first=meal_item))

    db.commit.side_effect = IntegrityError(
        "UPDATE",
        {},
        Exception("Unique constraint violation"),
    )

    response = client.patch(
        f"/admin/meal-items/{MEAL_ITEM_ID}",
        json={"item": "Chicken"},
    )

    assert response.status_code == 409
    assert response.json()["detail"] == (
        "This meal item already exists for this date"
    )

    db.rollback.assert_called_once()


def test_user_cannot_update_meal_item(
    client, db, test_user
):
    app.dependency_overrides[
        admin_routes.get_current_admin
    ] = lambda: test_user

    response = client.patch(
        f"/admin/meal-items/{MEAL_ITEM_ID}",
        json={"item": "Chicken"},
    )

    assert response.status_code == 403
    db.commit.assert_not_called()


# --------------------------------------------------
# DELETE /admin/meal-items/{meal_item_id}
# --------------------------------------------------

def test_delete_meal_item_success(client, db, meal_item):
    set_queries(db, make_query(first=meal_item))

    response = client.delete(
        f"/admin/meal-items/{MEAL_ITEM_ID}"
    )

    assert response.status_code == 200
    assert response.json()["message"] == (
        "Meal item deleted successfully"
    )

    db.delete.assert_called_once_with(meal_item)
    db.commit.assert_called_once()


def test_delete_meal_item_not_found(client, db):
    set_queries(db, make_query(first=None))

    response = client.delete(
        f"/admin/meal-items/{MEAL_ITEM_ID}"
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Meal item not found"

    db.delete.assert_not_called()
    db.commit.assert_not_called()


def test_user_cannot_delete_meal_item(
    client, db, test_user
):
    app.dependency_overrides[
        admin_routes.get_current_admin
    ] = lambda: test_user

    response = client.delete(
        f"/admin/meal-items/{MEAL_ITEM_ID}"
    )

    assert response.status_code == 403
    db.delete.assert_not_called()
    db.commit.assert_not_called()
