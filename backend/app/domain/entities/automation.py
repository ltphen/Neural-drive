"""Automation domain entity for workflows and agents."""
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID, uuid4


class TriggerType(str, Enum):
    """Types of automation triggers."""
    FILE_UPLOADED = "file_uploaded"
    FILE_PROCESSED = "file_processed"
    FOLDER_CHANGED = "folder_changed"
    SCHEDULED = "scheduled"
    MANUAL = "manual"
    WEBHOOK = "webhook"
    TABLE_ROW_ADDED = "table_row_added"


class ActionType(str, Enum):
    """Types of automation actions."""
    GENERATE_SUMMARY = "generate_summary"
    ORGANIZE_FILES = "organize_files"
    GENERATE_DOCUMENT = "generate_document"
    SEND_NOTIFICATION = "send_notification"
    RUN_CUSTOM_AGENT = "run_custom_agent"
    # Visual flow builder action types
    ACTION_GENERATE_SUMMARY = "action_generate_summary"
    ACTION_ORGANIZE_FILES = "action_organize_files"
    ACTION_GENERATE_DOCUMENT = "action_generate_document"
    ACTION_SEND_NOTIFICATION = "action_send_notification"
    ACTION_RUN_AGENT = "action_run_agent"
    # Control flow types
    CONDITION = "condition"
    DELAY = "delay"
    LOOP = "loop"
    TRANSFORM = "transform"
    # MCP tool type
    MCP_TOOL = "mcp_tool"
    # Extraction actions
    EXTRACT_FIELDS = "extract_fields"
    CLASSIFY_DOCUMENT = "classify_document"
    # New processing actions
    RUN_PYTHON = "run_python"
    HTTP_REQUEST = "http_request"
    # New control flow
    PARALLEL = "parallel"
    MAP_REDUCE = "map_reduce"
    FILTER = "filter"


class AutomationStatus(str, Enum):
    """Automation enabled status."""
    ACTIVE = "active"
    PAUSED = "paused"
    DISABLED = "disabled"


class RunStatus(str, Enum):
    """Automation run status."""
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


@dataclass
class AutomationTrigger:
    """Trigger configuration for an automation."""
    type: TriggerType
    config: dict = field(default_factory=dict)
    # For scheduled: {"cron": "0 9 * * *"} or {"interval_minutes": 60}
    # For file_uploaded: {"folder_id": "...", "file_types": ["pdf", "docx"]}


@dataclass
class AutomationAction:
    """Action configuration for an automation."""
    type: ActionType
    config: dict = field(default_factory=dict)
    # For generate_summary: {"max_length": 500, "output_folder_id": "..."}
    # For organize_files: {"rules": [...]}


@dataclass
class Automation:
    """Automation workflow definition."""

    name: str
    trigger: AutomationTrigger
    actions: list[AutomationAction]
    id: UUID = field(default_factory=uuid4)
    description: Optional[str] = None
    status: AutomationStatus = AutomationStatus.ACTIVE
    folder_scope: Optional[UUID] = None  # Limit to specific folder
    metadata: dict = field(default_factory=dict)
    flow_definition: Optional[dict] = None  # Visual flow builder state
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    last_run_at: Optional[datetime] = None
    run_count: int = 0

    def is_active(self) -> bool:
        """Check if automation is active."""
        return self.status == AutomationStatus.ACTIVE

    def increment_run(self) -> None:
        """Record a new run."""
        self.run_count += 1
        self.last_run_at = datetime.utcnow()

    def pause(self) -> None:
        """Pause the automation."""
        self.status = AutomationStatus.PAUSED
        self.updated_at = datetime.utcnow()

    def resume(self) -> None:
        """Resume the automation."""
        self.status = AutomationStatus.ACTIVE
        self.updated_at = datetime.utcnow()


@dataclass
class AutomationRun:
    """Record of an automation execution."""

    automation_id: UUID
    id: UUID = field(default_factory=uuid4)
    status: RunStatus = RunStatus.PENDING
    trigger_data: dict = field(default_factory=dict)
    results: list[dict] = field(default_factory=list)
    error_message: Optional[str] = None
    started_at: datetime = field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
    duration_seconds: Optional[float] = None

    def start(self) -> None:
        """Mark run as started."""
        self.status = RunStatus.RUNNING
        self.started_at = datetime.utcnow()

    def complete(self, results: list[dict]) -> None:
        """Mark run as completed."""
        self.status = RunStatus.COMPLETED
        self.results = results
        self.completed_at = datetime.utcnow()
        self.duration_seconds = (self.completed_at - self.started_at).total_seconds()

    def fail(self, error: str) -> None:
        """Mark run as failed."""
        self.status = RunStatus.FAILED
        self.error_message = error
        self.completed_at = datetime.utcnow()
        self.duration_seconds = (self.completed_at - self.started_at).total_seconds()
