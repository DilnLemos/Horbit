from typing import Annotated, Literal

from pydantic import Field

from app.core.schemas import RequestModel

# Segundo tramo de la ruta de la app: nunca la URL, que lleva filtros e identificadores.
Section = Literal[
    "dashboard", "activities", "calendar", "companies", "reports", "settings", "admin"
]


class FeedbackIn(RequestModel):
    kind: Literal["bug", "suggestion"]
    message: Annotated[str, Field(min_length=1, max_length=2000)]
    section: Section
