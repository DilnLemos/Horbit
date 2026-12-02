from fastapi import APIRouter

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.users import service
from app.modules.users.schemas import UserOut, UserUpdate, user_out

router = APIRouter(prefix="/me", tags=["users"])


@router.patch("")
def update_me(data: UserUpdate, user: CurrentUser, db: DbSession) -> UserOut:
    return user_out(service.update_profile(db, user, data))
