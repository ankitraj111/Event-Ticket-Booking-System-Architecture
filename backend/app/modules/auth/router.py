from fastapi import APIRouter, Depends, status

from app.modules.auth.dependencies import get_auth_service, get_current_user
from app.modules.auth.domain import AuthenticatedUser
from app.modules.auth.schemas import (
    AuthenticatedUserResponse,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    UserResponse,
)
from app.modules.auth.service import AuthService

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    payload: RegisterRequest,
    service: AuthService = Depends(get_auth_service),  # noqa: B008
) -> UserResponse:
    """Register a new standard user account."""
    user = service.register(
        name=payload.name,
        email=str(payload.email),
        password=payload.password,
    )
    return UserResponse.from_domain(user)


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    service: AuthService = Depends(get_auth_service),  # noqa: B008
) -> LoginResponse:
    """Authenticate with email and password to receive a JWT access token."""
    result = service.login(
        email=str(payload.email),
        password=payload.password,
    )
    return LoginResponse(
        access_token=result.access_token,
        user=UserResponse.from_domain(result.user),
    )


@router.get("/me", response_model=AuthenticatedUserResponse)
def me(
    current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
) -> AuthenticatedUserResponse:
    """Return the authenticated caller's token identity."""
    return AuthenticatedUserResponse.from_domain(current_user)
