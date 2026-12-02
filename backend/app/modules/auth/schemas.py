from typing import Annotated

from pydantic import AfterValidator, EmailStr, Field

from app.core.schemas import RequestModel, ResponseModel

Password = Annotated[str, Field(min_length=8, max_length=128)]


def _normalize_email(value: str) -> str:
    return value.strip().lower()


Email = Annotated[EmailStr, Field(max_length=254), AfterValidator(_normalize_email)]


class RegisterIn(RequestModel):
    email: Email
    password: Password
    full_name: str = Field(min_length=1, max_length=120)


class LoginIn(RequestModel):
    email: Email
    # En el login no se aplica la longitud mínima: una contraseña corta simplemente no coincide.
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordIn(RequestModel):
    email: Email


class ResetPasswordIn(RequestModel):
    token: str = Field(min_length=10, max_length=200)
    password: Password


class ChangePasswordIn(RequestModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: Password


class MessageOut(ResponseModel):
    message: str
