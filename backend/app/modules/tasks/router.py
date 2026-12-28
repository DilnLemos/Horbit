import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status
from pydantic import AfterValidator

from app.core.db import DbSession
from app.core.schemas import no_nul
from app.modules.auth.deps import CurrentUser
from app.modules.tasks import service
from app.modules.tasks.models import TaskStatus
from app.modules.tasks.rules import get_owned_task
from app.modules.tasks.schemas import TaskCreate, TaskList, TaskMove, TaskOut, TaskUpdate

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("")
def list_tasks(
    user: CurrentUser,
    db: DbSession,
    company_id: uuid.UUID | None = None,
    status_filter: Annotated[list[TaskStatus] | None, Query(alias="status")] = None,
    q: Annotated[str | None, Query(max_length=200), AfterValidator(no_nul)] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
) -> TaskList:
    items, total = service.list_tasks(
        db,
        user,
        company_id=company_id,
        statuses=list(status_filter or []),
        q=q.strip() if q else None,
        limit=limit,
        offset=offset,
    )
    return TaskList(items=items, total=total)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_task(data: TaskCreate, user: CurrentUser, db: DbSession) -> TaskOut:
    return service.create_task(db, user, data)


@router.get("/{task_id}")
def get_task(task_id: uuid.UUID, user: CurrentUser, db: DbSession) -> TaskOut:
    return service.serialize(db, get_owned_task(db, user, task_id))


@router.patch("/{task_id}")
def update_task(task_id: uuid.UUID, data: TaskUpdate, user: CurrentUser, db: DbSession) -> TaskOut:
    return service.update_task(db, user, task_id, data)


@router.post("/{task_id}/move", status_code=status.HTTP_204_NO_CONTENT)
def move_task(task_id: uuid.UUID, data: TaskMove, user: CurrentUser, db: DbSession) -> None:
    service.move_task(db, user, task_id, data)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    service.delete_task(db, user, task_id)
