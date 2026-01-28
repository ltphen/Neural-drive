"""Event dispatcher for domain events."""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Callable, Dict, List, Optional, Type, Union
from uuid import UUID, uuid4
import asyncio
import logging

logger = logging.getLogger(__name__)


@dataclass
class DomainEvent:
    """Base class for domain events."""
    id: UUID = field(default_factory=uuid4)
    timestamp: datetime = field(default_factory=datetime.utcnow)


@dataclass
class DocumentUploadedEvent(DomainEvent):
    """Event fired when a document is uploaded."""
    document_id: UUID = field(default_factory=uuid4)
    folder_id: Optional[UUID] = None
    filename: str = ""
    mime_type: str = ""


@dataclass
class DocumentProcessedEvent(DomainEvent):
    """Event fired when document processing completes."""
    document_id: UUID = field(default_factory=uuid4)
    chunk_count: int = 0
    success: bool = True
    error_message: Optional[str] = None


@dataclass
class FolderChangedEvent(DomainEvent):
    """Event fired when folder contents change."""
    folder_id: UUID = field(default_factory=uuid4)
    change_type: str = "modified"  # "created", "modified", "deleted"


@dataclass
class DocumentDeletedEvent(DomainEvent):
    """Event fired when a document is deleted."""
    document_id: UUID = field(default_factory=uuid4)
    folder_id: Optional[UUID] = None


class EventHandler(ABC):
    """Base class for event handlers."""

    @abstractmethod
    async def handle(self, event: DomainEvent) -> None:
        """Handle the event."""
        pass


class EventDispatcher:
    """Dispatcher for domain events."""

    def __init__(self):
        self._handlers: Dict[Type[DomainEvent], List[Callable]] = {}
        self._async_handlers: Dict[Type[DomainEvent], List[Callable]] = {}

    def register(
        self,
        event_type: Type[DomainEvent],
        handler: Union[Callable, EventHandler],
    ) -> None:
        """Register a handler for an event type.

        Args:
            event_type: Type of event to handle
            handler: Callable or EventHandler instance
        """
        if event_type not in self._handlers:
            self._handlers[event_type] = []

        if isinstance(handler, EventHandler):
            self._handlers[event_type].append(handler.handle)
        else:
            self._handlers[event_type].append(handler)

    def unregister(
        self,
        event_type: Type[DomainEvent],
        handler: Union[Callable, EventHandler],
    ) -> None:
        """Unregister a handler.

        Args:
            event_type: Type of event
            handler: Handler to remove
        """
        if event_type in self._handlers:
            handler_func = handler.handle if isinstance(handler, EventHandler) else handler
            if handler_func in self._handlers[event_type]:
                self._handlers[event_type].remove(handler_func)

    async def dispatch(self, event: DomainEvent) -> None:
        """Dispatch an event to all registered handlers.

        Args:
            event: Event to dispatch
        """
        event_type = type(event)
        handlers = self._handlers.get(event_type, [])

        logger.debug(f"Dispatching {event_type.__name__} to {len(handlers)} handlers")

        for handler in handlers:
            try:
                if asyncio.iscoroutinefunction(handler):
                    await handler(event)
                else:
                    handler(event)
            except Exception as e:
                logger.error(f"Error in event handler for {event_type.__name__}: {e}")

    async def dispatch_all(self, events: List[DomainEvent]) -> None:
        """Dispatch multiple events.

        Args:
            events: List of events to dispatch
        """
        for event in events:
            await self.dispatch(event)


# Global event dispatcher instance
event_dispatcher = EventDispatcher()


def get_event_dispatcher() -> EventDispatcher:
    """Get the global event dispatcher."""
    return event_dispatcher
