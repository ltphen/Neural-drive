"""Folder domain entity."""
from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional
from uuid import UUID, uuid4


@dataclass
class Folder:
    """Folder domain entity for organizing documents."""

    name: str
    parent_id: Optional[UUID] = None
    id: UUID = field(default_factory=uuid4)
    description: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None
    is_smart_folder: bool = False
    smart_query: Optional[str] = None  # For smart folders with auto-filter
    metadata: dict = field(default_factory=dict)
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)

    def update(
        self,
        name: Optional[str] = None,
        description: Optional[str] = None,
        parent_id: Optional[UUID] = None,
        icon: Optional[str] = None,
        color: Optional[str] = None,
    ) -> None:
        """Update folder properties."""
        if name is not None:
            self.name = name
        if description is not None:
            self.description = description
        if parent_id is not None:
            self.parent_id = parent_id
        if icon is not None:
            self.icon = icon
        if color is not None:
            self.color = color
        self.updated_at = datetime.utcnow()

    def get_path(self, ancestors: list["Folder"]) -> str:
        """Get full path of folder given ancestors."""
        if not ancestors:
            return f"/{self.name}"
        path_parts = [f.name for f in ancestors] + [self.name]
        return "/" + "/".join(path_parts)
