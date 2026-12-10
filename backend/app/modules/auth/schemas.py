from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.modules.auth.domain import AuthenticatedUser, User, UserRole


class RegisterRequest(BaseModel):
    """Payload for creating a new USER account."""

    name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def validate_name_non_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Name cannot be blank")
        return stripped

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        has_letter = any(ch.isalpha() for ch in value)
        has_digit = any(ch.isdigit() for ch in value)
        if not (has_letter and has_digit):
            raise ValueError("Password must include at least one letter and one digit")
        return value


class LoginRequest(BaseModel):
    """Payload for exchanging credentials for a JWT."""

    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    """Public user profile returned by the API (never exposes password hash)."""

    id: UUID
    name: str
    email: str
    role: UserRole
    created_at: datetime

    @classmethod
    def from_domain(cls, user: User) -> "UserResponse":
        return cls(
            id=user.id,
            name=user.name,
            email=user.email,
            role=user.role,
            created_at=user.created_at,
        )


class LoginResponse(BaseModel):
    """Response containing a signed JWT access token and user profile."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserResponse


class AuthenticatedUserResponse(BaseModel):
    """Caller identity extracted from the validated access token."""

    id: UUID
    email: str
    role: UserRole

    @classmethod
    def from_domain(cls, user: AuthenticatedUser) -> "AuthenticatedUserResponse":
        return cls(id=user.id, email=user.email, role=user.role)
