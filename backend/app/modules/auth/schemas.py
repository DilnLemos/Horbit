from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BeforeValidator, EmailStr, Field, model_validator
from pydantic_core import PydanticCustomError

from app.core.schemas import RequestModel, ResponseModel
from app.modules.auth.legal import TERMS_REQUIRED_MESSAGE


def password_policy_issues(value: str) -> list[str]:
    """Qué le falta a una contraseña nueva (las mismas reglas que el formulario del frontend)."""
    checks = (
        ("una mayúscula", any(c.isupper() for c in value)),
        ("una minúscula", any(c.islower() for c in value)),
        ("un número", any(c.isdecimal() for c in value)),
        ("un símbolo", any(not c.isalnum() and not c.isspace() for c in value)),
    )
    return [label for label, ok in checks if not ok]


def _check_password_policy(value: str) -> str:
    missing = password_policy_issues(value)
    if missing:
        joined = missing[0] if len(missing) == 1 else ", ".join(missing[:-1]) + " y " + missing[-1]
        raise ValueError(f"La contraseña debe incluir {joined}.")
    return value


# Solo para contraseñas NUEVAS; login y confirmaciones no la usan (cuentas con claves antiguas).
Password = Annotated[
    str, Field(min_length=8, max_length=128), AfterValidator(_check_password_policy)
]


def _normalize_email(value: str) -> str:
    return value.strip().lower()


Email = Annotated[EmailStr, Field(max_length=254), AfterValidator(_normalize_email)]


def _require_acceptance(value: Any) -> Any:
    if value is not True:
        raise PydanticCustomError("terms_not_accepted", TERMS_REQUIRED_MESSAGE)
    return value


# Autorización expresa (Ley 1581/2012): solo vale `true`; ausente, `false` u otro valor → 422.
AcceptTerms = Annotated[Literal[True], BeforeValidator(_require_acceptance)]


class RegisterIn(RequestModel):
    email: Email
    password: Password
    full_name: str = Field(min_length=1, max_length=120)
    accept_terms: AcceptTerms

    @model_validator(mode="before")
    @classmethod
    def _missing_acceptance(cls, data: Any) -> Any:
        # Sin esto, omitir el campo daría el genérico «Este campo es obligatorio».
        if isinstance(data, dict) and "accept_terms" not in data:
            return {**data, "accept_terms": None}
        return data


class LoginIn(RequestModel):
    email: Email
    # En el login no se aplica la longitud mínima: una contraseña corta simplemente no coincide.
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordIn(RequestModel):
    email: Email


class ResetPasswordIn(RequestModel):
    token: str = Field(min_length=10, max_length=200)
    password: Password


class VerifyEmailIn(RequestModel):
    token: str = Field(min_length=10, max_length=200)


class ChangePasswordIn(RequestModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: Password


class MessageOut(ResponseModel):
    message: str
