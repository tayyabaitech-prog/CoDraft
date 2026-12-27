from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.config import settings


def test_login_returns_a_working_token(client):
    response = client.post(
        "/api/auth/login", json={"email": " Alice@Demo.com ", "password": "demo1234"}
    )
    assert response.status_code == 200
    token = response.json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["email"] == "alice@demo.com"
    assert "password_hash" not in me.json()


@pytest.mark.parametrize(
    ("email", "password"),
    [
        ("alice@demo.com", "wrong"),
        ("nobody@demo.com", "demo1234"),
        ("alice@demo.com", "x" * 100),  # longer than bcrypt accepts
    ],
)
def test_bad_logins_get_the_same_answer(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_login"


def signed(secret: str, expires_in: timedelta, subject: str) -> str:
    payload = {"sub": subject, "exp": datetime.now(UTC) + expires_in}
    return jwt.encode(payload, secret, algorithm="HS256")


def test_missing_expired_and_forged_tokens_are_rejected(client, users):
    alice_id = str(users["alice"].id)
    tokens = [
        "garbage",
        signed(settings.jwt_secret, timedelta(hours=-1), alice_id),
        signed("a-different-secret-that-is-long-enough", timedelta(hours=1), alice_id),
        signed(settings.jwt_secret, timedelta(hours=1), "not-a-uuid"),
    ]
    responses = [client.get("/api/documents")]
    responses += [
        client.get("/api/documents", headers={"Authorization": f"Bearer {token}"})
        for token in tokens
    ]
    assert [response.status_code for response in responses] == [401] * 5
    assert responses[0].json()["error"]["code"] == "not_authenticated"


def test_malformed_login_gets_a_readable_message(client):
    response = client.post("/api/auth/login", json={"email": "alice@demo.com"})
    assert response.status_code == 422
    assert response.json() == {
        "error": {"code": "validation_error", "message": "The password is required."}
    }


def test_text_that_is_not_valid_unicode_is_rejected(client):
    response = client.post(
        "/api/auth/login",
        content=rb'{"email": "alice@demo.com", "password": "\ud800"}',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
