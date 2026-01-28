"""Folder API routes."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.dependencies import FolderRepoDep, DocumentRepoDep
from app.domain.entities.folder import Folder

router = APIRouter()


class FolderCreate(BaseModel):
    """Request model for creating a folder."""
    name: str
    parent_id: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None


class FolderUpdate(BaseModel):
    """Request model for updating a folder."""
    name: Optional[str] = None
    description: Optional[str] = None
    parent_id: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None


class FolderResponse(BaseModel):
    """Folder response model."""
    id: str
    name: str
    parent_id: Optional[str]
    description: Optional[str]
    icon: Optional[str]
    color: Optional[str]
    is_smart_folder: bool
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class FolderWithContents(FolderResponse):
    """Folder with its contents."""
    children: list["FolderResponse"]
    document_count: int


class FolderTreeNode(BaseModel):
    """Folder tree node for navigation."""
    id: str
    name: str
    icon: Optional[str]
    color: Optional[str]
    children: list["FolderTreeNode"]


class BreadcrumbItem(BaseModel):
    """Breadcrumb item."""
    id: str
    name: str


@router.post("/", response_model=FolderResponse)
async def create_folder(
    data: FolderCreate,
    folder_repo: FolderRepoDep,
):
    """Create a new folder."""
    parent_uuid = UUID(data.parent_id) if data.parent_id else None

    # Validate parent exists
    if parent_uuid:
        parent = await folder_repo.get_by_id(parent_uuid)
        if not parent:
            raise HTTPException(status_code=404, detail="Parent folder not found")

    folder = Folder(
        name=data.name,
        parent_id=parent_uuid,
        description=data.description,
        icon=data.icon,
        color=data.color,
    )

    folder = await folder_repo.create(folder)

    return FolderResponse(
        id=str(folder.id),
        name=folder.name,
        parent_id=str(folder.parent_id) if folder.parent_id else None,
        description=folder.description,
        icon=folder.icon,
        color=folder.color,
        is_smart_folder=folder.is_smart_folder,
        created_at=folder.created_at.isoformat(),
        updated_at=folder.updated_at.isoformat(),
    )


@router.get("/{folder_id}", response_model=FolderWithContents)
async def get_folder(
    folder_id: str,
    folder_repo: FolderRepoDep,
    document_repo: DocumentRepoDep,
):
    """Get a folder by ID with its contents."""
    folder = await folder_repo.get_by_id(UUID(folder_id))
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    children = await folder_repo.get_children(folder.id)
    doc_count = await document_repo.count_by_folder(folder.id)

    return FolderWithContents(
        id=str(folder.id),
        name=folder.name,
        parent_id=str(folder.parent_id) if folder.parent_id else None,
        description=folder.description,
        icon=folder.icon,
        color=folder.color,
        is_smart_folder=folder.is_smart_folder,
        created_at=folder.created_at.isoformat(),
        updated_at=folder.updated_at.isoformat(),
        children=[
            FolderResponse(
                id=str(c.id),
                name=c.name,
                parent_id=str(c.parent_id) if c.parent_id else None,
                description=c.description,
                icon=c.icon,
                color=c.color,
                is_smart_folder=c.is_smart_folder,
                created_at=c.created_at.isoformat(),
                updated_at=c.updated_at.isoformat(),
            )
            for c in children
        ],
        document_count=doc_count,
    )


@router.get("/", response_model=list[FolderResponse])
async def list_folders(
    folder_repo: FolderRepoDep,
    parent_id: Optional[str] = None,
):
    """List folders at a specific level."""
    parent_uuid = UUID(parent_id) if parent_id else None
    folders = await folder_repo.get_children(parent_uuid)

    return [
        FolderResponse(
            id=str(f.id),
            name=f.name,
            parent_id=str(f.parent_id) if f.parent_id else None,
            description=f.description,
            icon=f.icon,
            color=f.color,
            is_smart_folder=f.is_smart_folder,
            created_at=f.created_at.isoformat(),
            updated_at=f.updated_at.isoformat(),
        )
        for f in folders
    ]


@router.get("/tree/all", response_model=list[FolderTreeNode])
async def get_folder_tree(folder_repo: FolderRepoDep):
    """Get the full folder tree for navigation."""
    all_folders = await folder_repo.get_all()

    # Build tree structure
    folder_map = {f.id: f for f in all_folders}
    children_map: dict[Optional[UUID], list[Folder]] = {}

    for folder in all_folders:
        parent_id = folder.parent_id
        if parent_id not in children_map:
            children_map[parent_id] = []
        children_map[parent_id].append(folder)

    def build_tree(parent_id: Optional[UUID]) -> list[FolderTreeNode]:
        children = children_map.get(parent_id, [])
        return [
            FolderTreeNode(
                id=str(c.id),
                name=c.name,
                icon=c.icon,
                color=c.color,
                children=build_tree(c.id),
            )
            for c in sorted(children, key=lambda x: x.name)
        ]

    return build_tree(None)


@router.get("/{folder_id}/breadcrumb", response_model=list[BreadcrumbItem])
async def get_breadcrumb(
    folder_id: str,
    folder_repo: FolderRepoDep,
):
    """Get breadcrumb path to a folder."""
    folder = await folder_repo.get_by_id(UUID(folder_id))
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    ancestors = await folder_repo.get_ancestors(folder.id)

    breadcrumb = [
        BreadcrumbItem(id=str(a.id), name=a.name)
        for a in ancestors
    ]
    breadcrumb.append(BreadcrumbItem(id=str(folder.id), name=folder.name))

    return breadcrumb


@router.patch("/{folder_id}", response_model=FolderResponse)
async def update_folder(
    folder_id: str,
    data: FolderUpdate,
    folder_repo: FolderRepoDep,
):
    """Update a folder."""
    folder = await folder_repo.get_by_id(UUID(folder_id))
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    parent_uuid = UUID(data.parent_id) if data.parent_id else folder.parent_id

    folder.update(
        name=data.name,
        description=data.description,
        parent_id=parent_uuid,
        icon=data.icon,
        color=data.color,
    )

    folder = await folder_repo.update(folder)

    return FolderResponse(
        id=str(folder.id),
        name=folder.name,
        parent_id=str(folder.parent_id) if folder.parent_id else None,
        description=folder.description,
        icon=folder.icon,
        color=folder.color,
        is_smart_folder=folder.is_smart_folder,
        created_at=folder.created_at.isoformat(),
        updated_at=folder.updated_at.isoformat(),
    )


@router.delete("/{folder_id}")
async def delete_folder(
    folder_id: str,
    folder_repo: FolderRepoDep,
):
    """Delete a folder."""
    deleted = await folder_repo.delete(UUID(folder_id))
    if not deleted:
        raise HTTPException(status_code=404, detail="Folder not found")

    return {"status": "deleted", "id": folder_id}


@router.post("/{folder_id}/move")
async def move_folder(
    folder_id: str,
    folder_repo: FolderRepoDep,
    new_parent_id: Optional[str] = None,
):
    """Move a folder to a new parent."""
    folder_uuid = UUID(folder_id)
    new_parent_uuid = UUID(new_parent_id) if new_parent_id else None

    success = await folder_repo.move(folder_uuid, new_parent_uuid)
    if not success:
        raise HTTPException(
            status_code=400,
            detail="Cannot move folder (not found or would create circular reference)",
        )

    return {"status": "moved", "id": folder_id, "new_parent_id": new_parent_id}
