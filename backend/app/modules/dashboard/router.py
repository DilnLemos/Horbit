from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.dashboard import service
from app.modules.dashboard.schemas import DashboardOut

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("")
def dashboard(
    user: CurrentUser,
    db: DbSession,
    from_date: Annotated[date | None, Query(alias="from")] = None,
    to_date: Annotated[date | None, Query(alias="to")] = None,
) -> DashboardOut:
    return service.build_dashboard(db, user, from_date, to_date)
