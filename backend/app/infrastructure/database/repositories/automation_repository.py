"""Automation repository for database operations."""
from typing import Optional
from uuid import UUID

from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.automation import (
    Automation,
    AutomationAction,
    AutomationRun,
    AutomationStatus,
    AutomationTrigger,
    ActionType,
    RunStatus,
    TriggerType,
)
from app.infrastructure.database.models import AutomationModel, AutomationRunModel


class AutomationRepository:
    """Repository for automation CRUD operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, automation: Automation) -> Automation:
        """Create a new automation."""
        db_automation = AutomationModel(
            id=automation.id,
            name=automation.name,
            description=automation.description,
            status=automation.status,
            trigger_type=automation.trigger.type,
            trigger_config=automation.trigger.config,
            actions=[
                {"type": a.type.value, "config": a.config}
                for a in automation.actions
            ],
            folder_scope=automation.folder_scope,
            flow_definition=automation.flow_definition,
            extra_data=automation.metadata,
        )
        self.session.add(db_automation)
        await self.session.flush()
        return self._to_entity(db_automation)

    async def get_by_id(self, automation_id: UUID) -> Optional[Automation]:
        """Get an automation by ID."""
        result = await self.session.execute(
            select(AutomationModel).where(AutomationModel.id == automation_id)
        )
        db_automation = result.scalar_one_or_none()
        return self._to_entity(db_automation) if db_automation else None

    async def get_all(
        self,
        status: Optional[AutomationStatus] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Automation]:
        """Get all automations with optional status filter."""
        query = select(AutomationModel)
        if status:
            query = query.where(AutomationModel.status == status)

        query = query.order_by(AutomationModel.created_at.desc())
        query = query.limit(limit).offset(offset)

        result = await self.session.execute(query)
        return [self._to_entity(a) for a in result.scalars().all()]

    async def get_by_trigger(
        self,
        trigger_type: TriggerType,
        folder_id: Optional[UUID] = None,
    ) -> list[Automation]:
        """Get active automations by trigger type."""
        query = (
            select(AutomationModel)
            .where(AutomationModel.trigger_type == trigger_type)
            .where(AutomationModel.status == AutomationStatus.ACTIVE)
        )

        if folder_id:
            query = query.where(
                (AutomationModel.folder_scope.is_(None))
                | (AutomationModel.folder_scope == folder_id)
            )

        result = await self.session.execute(query)
        return [self._to_entity(a) for a in result.scalars().all()]

    async def update(self, automation: Automation) -> Automation:
        """Update an automation."""
        await self.session.execute(
            update(AutomationModel)
            .where(AutomationModel.id == automation.id)
            .values(
                name=automation.name,
                description=automation.description,
                status=automation.status,
                trigger_type=automation.trigger.type,
                trigger_config=automation.trigger.config,
                actions=[
                    {"type": a.type.value, "config": a.config}
                    for a in automation.actions
                ],
                folder_scope=automation.folder_scope,
                flow_definition=automation.flow_definition,
                extra_data=automation.metadata,
                last_run_at=automation.last_run_at,
                run_count=automation.run_count,
            )
        )
        await self.session.flush()
        return automation

    async def delete(self, automation_id: UUID) -> bool:
        """Delete an automation."""
        result = await self.session.execute(
            delete(AutomationModel).where(AutomationModel.id == automation_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def create_run(self, run: AutomationRun) -> AutomationRun:
        """Create an automation run record."""
        db_run = AutomationRunModel(
            id=run.id,
            automation_id=run.automation_id,
            status=run.status,
            trigger_data=run.trigger_data,
            started_at=run.started_at,
        )
        self.session.add(db_run)
        await self.session.flush()
        return self._run_to_entity(db_run)

    async def update_run(self, run: AutomationRun) -> AutomationRun:
        """Update an automation run."""
        await self.session.execute(
            update(AutomationRunModel)
            .where(AutomationRunModel.id == run.id)
            .values(
                status=run.status,
                results=run.results,
                error_message=run.error_message,
                completed_at=run.completed_at,
                duration_seconds=run.duration_seconds,
            )
        )
        await self.session.flush()
        return run

    async def get_runs(
        self,
        automation_id: UUID,
        limit: int = 50,
    ) -> list[AutomationRun]:
        """Get runs for an automation."""
        result = await self.session.execute(
            select(AutomationRunModel)
            .where(AutomationRunModel.automation_id == automation_id)
            .order_by(AutomationRunModel.started_at.desc())
            .limit(limit)
        )
        return [self._run_to_entity(r) for r in result.scalars().all()]

    def _to_entity(self, model: AutomationModel) -> Automation:
        """Convert database model to domain entity."""
        trigger = AutomationTrigger(
            type=model.trigger_type,
            config=model.trigger_config or {},
        )
        actions = [
            AutomationAction(
                type=ActionType(a["type"]),
                config=a.get("config", {}),
            )
            for a in (model.actions or [])
        ]

        return Automation(
            id=model.id,
            name=model.name,
            description=model.description,
            trigger=trigger,
            actions=actions,
            status=model.status,
            folder_scope=model.folder_scope,
            flow_definition=model.flow_definition,
            metadata=model.extra_data or {},
            created_at=model.created_at,
            updated_at=model.updated_at,
            last_run_at=model.last_run_at,
            run_count=model.run_count,
        )

    def _run_to_entity(self, model: AutomationRunModel) -> AutomationRun:
        """Convert run model to entity."""
        return AutomationRun(
            id=model.id,
            automation_id=model.automation_id,
            status=model.status,
            trigger_data=model.trigger_data or {},
            results=model.results or [],
            error_message=model.error_message,
            started_at=model.started_at,
            completed_at=model.completed_at,
            duration_seconds=model.duration_seconds,
        )
