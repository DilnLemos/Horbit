from fastapi import APIRouter, Request, status

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.feedback import service
from app.modules.feedback.schemas import FeedbackIn

router = APIRouter(prefix="/feedback", tags=["feedback"])


# `def` a propósito: el SMTP bloquea y FastAPI lo ejecuta en otro hilo.
@router.post("", status_code=status.HTTP_204_NO_CONTENT)
def send_feedback(data: FeedbackIn, request: Request, user: CurrentUser, db: DbSession) -> None:
    service.send(db, user, data, request.headers.get("user-agent"))
