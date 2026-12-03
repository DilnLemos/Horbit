from fastapi import APIRouter, Response, status

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser, clear_session_cookie
from app.modules.users import service
from app.modules.users.export import build_export_zip, export_filename
from app.modules.users.schemas import DeleteAccountIn, UserOut, UserUpdate, user_out

router = APIRouter(prefix="/me", tags=["users"])


@router.patch("")
def update_me(data: UserUpdate, user: CurrentUser, db: DbSession) -> UserOut:
    return user_out(service.update_profile(db, user, data))


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(data: DeleteAccountIn, response: Response, user: CurrentUser, db: DbSession) -> None:
    service.delete_account(db, user, data)
    clear_session_cookie(response)


@router.get("/export", response_class=Response)
def export_me(user: CurrentUser, db: DbSession) -> Response:
    return Response(
        content=build_export_zip(db, user),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{export_filename(user)}"'},
    )
