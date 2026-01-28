"""Automation API routes."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.dependencies import AutomationRepoDep
from app.domain.entities.automation import TriggerType, ActionType
from app.application.services.automation_service import AutomationService

router = APIRouter()


class TriggerConfig(BaseModel):
    """Trigger configuration."""
    type: str
    config: dict = {}


class ActionConfig(BaseModel):
    """Action configuration."""
    type: str
    config: dict = {}


class AutomationCreate(BaseModel):
    """Request model for creating automation."""
    name: str
    description: Optional[str] = None
    trigger: TriggerConfig
    actions: list[ActionConfig]
    folder_scope: Optional[str] = None
    flow_definition: Optional[dict] = None


class AutomationUpdate(BaseModel):
    """Request model for updating automation."""
    name: Optional[str] = None
    description: Optional[str] = None
    trigger_config: Optional[dict] = None
    actions: Optional[list[ActionConfig]] = None
    flow_definition: Optional[dict] = None


class AutomationResponse(BaseModel):
    """Automation response model."""
    id: str
    name: str
    description: Optional[str]
    status: str
    trigger_type: str
    trigger_config: dict
    actions: list[dict]
    folder_scope: Optional[str]
    flow_definition: Optional[dict] = None
    run_count: int
    last_run_at: Optional[str]
    created_at: str
    updated_at: str


class AutomationRunResponse(BaseModel):
    """Automation run response model."""
    id: str
    automation_id: str
    status: str
    trigger_data: dict
    results: list[dict]
    error_message: Optional[str]
    started_at: str
    completed_at: Optional[str]
    duration_seconds: Optional[float]


class TriggerRequest(BaseModel):
    """Request model for manual trigger."""
    data: dict = {}


@router.post("/", response_model=AutomationResponse)
async def create_automation(
    request: AutomationCreate,
    automation_repo: AutomationRepoDep,
):
    """Create a new automation workflow."""
    automation_service = AutomationService(automation_repo)

    try:
        trigger_type = TriggerType(request.trigger.type)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid trigger type: {request.trigger.type}",
        )

    actions = []
    for action in request.actions:
        try:
            ActionType(action.type)  # Validate
            actions.append({"type": action.type, "config": action.config})
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid action type: {action.type}",
            )

    folder_uuid = UUID(request.folder_scope) if request.folder_scope else None

    automation = await automation_service.create_automation(
        name=request.name,
        description=request.description,
        trigger_type=trigger_type,
        trigger_config=request.trigger.config,
        actions=actions,
        folder_scope=folder_uuid,
        flow_definition=request.flow_definition,
    )

    return AutomationResponse(
        id=str(automation.id),
        name=automation.name,
        description=automation.description,
        status=automation.status.value,
        trigger_type=automation.trigger.type.value,
        trigger_config=automation.trigger.config,
        actions=[
            {"type": a.type.value, "config": a.config}
            for a in automation.actions
        ],
        folder_scope=str(automation.folder_scope) if automation.folder_scope else None,
        flow_definition=automation.flow_definition,
        run_count=automation.run_count,
        last_run_at=automation.last_run_at.isoformat() if automation.last_run_at else None,
        created_at=automation.created_at.isoformat(),
        updated_at=automation.updated_at.isoformat(),
    )


@router.get("/{automation_id}", response_model=AutomationResponse)
async def get_automation(
    automation_id: str,
    automation_repo: AutomationRepoDep,
):
    """Get an automation by ID."""
    automation_service = AutomationService(automation_repo)
    automation = await automation_service.get_automation(UUID(automation_id))

    if not automation:
        raise HTTPException(status_code=404, detail="Automation not found")

    return AutomationResponse(
        id=str(automation.id),
        name=automation.name,
        description=automation.description,
        status=automation.status.value,
        trigger_type=automation.trigger.type.value,
        trigger_config=automation.trigger.config,
        actions=[
            {"type": a.type.value, "config": a.config}
            for a in automation.actions
        ],
        folder_scope=str(automation.folder_scope) if automation.folder_scope else None,
        flow_definition=automation.flow_definition,
        run_count=automation.run_count,
        last_run_at=automation.last_run_at.isoformat() if automation.last_run_at else None,
        created_at=automation.created_at.isoformat(),
        updated_at=automation.updated_at.isoformat(),
    )


@router.get("/", response_model=list[AutomationResponse])
async def list_automations(
    automation_repo: AutomationRepoDep,
    status: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
):
    """List all automations."""
    automation_service = AutomationService(automation_repo)
    automations = await automation_service.list_automations(
        status=status,
        limit=limit,
        offset=offset,
    )

    return [
        AutomationResponse(
            id=str(a.id),
            name=a.name,
            description=a.description,
            status=a.status.value,
            trigger_type=a.trigger.type.value,
            trigger_config=a.trigger.config,
            actions=[
                {"type": act.type.value, "config": act.config}
                for act in a.actions
            ],
            folder_scope=str(a.folder_scope) if a.folder_scope else None,
            flow_definition=a.flow_definition,
            run_count=a.run_count,
            last_run_at=a.last_run_at.isoformat() if a.last_run_at else None,
            created_at=a.created_at.isoformat(),
            updated_at=a.updated_at.isoformat(),
        )
        for a in automations
    ]


@router.patch("/{automation_id}", response_model=AutomationResponse)
async def update_automation(
    automation_id: str,
    request: AutomationUpdate,
    automation_repo: AutomationRepoDep,
):
    """Update an automation."""
    automation_service = AutomationService(automation_repo)

    actions = None
    if request.actions:
        actions = [{"type": a.type, "config": a.config} for a in request.actions]

    automation = await automation_service.update_automation(
        automation_id=UUID(automation_id),
        name=request.name,
        description=request.description,
        trigger_config=request.trigger_config,
        actions=actions,
        flow_definition=request.flow_definition,
    )

    if not automation:
        raise HTTPException(status_code=404, detail="Automation not found")

    return AutomationResponse(
        id=str(automation.id),
        name=automation.name,
        description=automation.description,
        status=automation.status.value,
        trigger_type=automation.trigger.type.value,
        trigger_config=automation.trigger.config,
        actions=[
            {"type": a.type.value, "config": a.config}
            for a in automation.actions
        ],
        folder_scope=str(automation.folder_scope) if automation.folder_scope else None,
        flow_definition=automation.flow_definition,
        run_count=automation.run_count,
        last_run_at=automation.last_run_at.isoformat() if automation.last_run_at else None,
        created_at=automation.created_at.isoformat(),
        updated_at=automation.updated_at.isoformat(),
    )


@router.delete("/{automation_id}")
async def delete_automation(
    automation_id: str,
    automation_repo: AutomationRepoDep,
):
    """Delete an automation."""
    automation_service = AutomationService(automation_repo)
    deleted = await automation_service.delete_automation(UUID(automation_id))

    if not deleted:
        raise HTTPException(status_code=404, detail="Automation not found")

    return {"status": "deleted", "id": automation_id}


@router.post("/{automation_id}/pause", response_model=AutomationResponse)
async def pause_automation(
    automation_id: str,
    automation_repo: AutomationRepoDep,
):
    """Pause an automation."""
    automation_service = AutomationService(automation_repo)
    automation = await automation_service.pause_automation(UUID(automation_id))

    if not automation:
        raise HTTPException(status_code=404, detail="Automation not found")

    return AutomationResponse(
        id=str(automation.id),
        name=automation.name,
        description=automation.description,
        status=automation.status.value,
        trigger_type=automation.trigger.type.value,
        trigger_config=automation.trigger.config,
        actions=[
            {"type": a.type.value, "config": a.config}
            for a in automation.actions
        ],
        folder_scope=str(automation.folder_scope) if automation.folder_scope else None,
        flow_definition=automation.flow_definition,
        run_count=automation.run_count,
        last_run_at=automation.last_run_at.isoformat() if automation.last_run_at else None,
        created_at=automation.created_at.isoformat(),
        updated_at=automation.updated_at.isoformat(),
    )


@router.post("/{automation_id}/resume", response_model=AutomationResponse)
async def resume_automation(
    automation_id: str,
    automation_repo: AutomationRepoDep,
):
    """Resume a paused automation."""
    automation_service = AutomationService(automation_repo)
    automation = await automation_service.resume_automation(UUID(automation_id))

    if not automation:
        raise HTTPException(status_code=404, detail="Automation not found")

    return AutomationResponse(
        id=str(automation.id),
        name=automation.name,
        description=automation.description,
        status=automation.status.value,
        trigger_type=automation.trigger.type.value,
        trigger_config=automation.trigger.config,
        actions=[
            {"type": a.type.value, "config": a.config}
            for a in automation.actions
        ],
        folder_scope=str(automation.folder_scope) if automation.folder_scope else None,
        flow_definition=automation.flow_definition,
        run_count=automation.run_count,
        last_run_at=automation.last_run_at.isoformat() if automation.last_run_at else None,
        created_at=automation.created_at.isoformat(),
        updated_at=automation.updated_at.isoformat(),
    )


@router.post("/{automation_id}/trigger", response_model=AutomationRunResponse)
async def trigger_automation(
    automation_id: str,
    request: TriggerRequest,
    automation_repo: AutomationRepoDep,
):
    """Manually trigger an automation."""
    automation_service = AutomationService(automation_repo)

    try:
        run = await automation_service.trigger_automation(
            automation_id=UUID(automation_id),
            trigger_data=request.data,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    return AutomationRunResponse(
        id=str(run.id),
        automation_id=str(run.automation_id),
        status=run.status.value,
        trigger_data=run.trigger_data,
        results=run.results,
        error_message=run.error_message,
        started_at=run.started_at.isoformat(),
        completed_at=run.completed_at.isoformat() if run.completed_at else None,
        duration_seconds=run.duration_seconds,
    )


@router.get("/{automation_id}/runs", response_model=list[AutomationRunResponse])
async def get_automation_runs(
    automation_id: str,
    automation_repo: AutomationRepoDep,
    limit: int = 50,
):
    """Get run history for an automation."""
    automation_service = AutomationService(automation_repo)
    runs = await automation_service.get_automation_runs(
        automation_id=UUID(automation_id),
        limit=limit,
    )

    return [
        AutomationRunResponse(
            id=str(run.id),
            automation_id=str(run.automation_id),
            status=run.status.value,
            trigger_data=run.trigger_data,
            results=run.results,
            error_message=run.error_message,
            started_at=run.started_at.isoformat(),
            completed_at=run.completed_at.isoformat() if run.completed_at else None,
            duration_seconds=run.duration_seconds,
        )
        for run in runs
    ]


@router.get("/meta/trigger-types")
async def get_trigger_types():
    """Get available trigger types."""
    return [
        {"value": t.value, "label": t.value.replace("_", " ").title()}
        for t in TriggerType
    ]


@router.get("/meta/action-types")
async def get_action_types():
    """Get available action types."""
    return [
        {"value": t.value, "label": t.value.replace("_", " ").title()}
        for t in ActionType
    ]
