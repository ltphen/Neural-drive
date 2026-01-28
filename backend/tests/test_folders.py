"""Folder API tests."""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_create_folder(client: AsyncClient, test_folder_data):
    """Test folder creation."""
    response = await client.post("/api/v1/folders/", json=test_folder_data)
    assert response.status_code == 200

    data = response.json()
    assert data["name"] == test_folder_data["name"]
    assert data["description"] == test_folder_data["description"]
    assert "id" in data


@pytest.mark.asyncio
async def test_get_folder(client: AsyncClient, test_folder_data):
    """Test getting a folder by ID."""
    # Create folder first
    create_response = await client.post("/api/v1/folders/", json=test_folder_data)
    folder_id = create_response.json()["id"]

    # Get folder
    response = await client.get(f"/api/v1/folders/{folder_id}")
    assert response.status_code == 200

    data = response.json()
    assert data["id"] == folder_id
    assert data["name"] == test_folder_data["name"]


@pytest.mark.asyncio
async def test_get_nonexistent_folder(client: AsyncClient):
    """Test getting a nonexistent folder returns 404."""
    response = await client.get("/api/v1/folders/00000000-0000-0000-0000-000000000000")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_list_folders(client: AsyncClient, test_folder_data):
    """Test listing folders."""
    # Create a few folders
    for i in range(3):
        folder_data = {**test_folder_data, "name": f"{test_folder_data['name']}-{i}"}
        await client.post("/api/v1/folders/", json=folder_data)

    # List folders
    response = await client.get("/api/v1/folders/")
    assert response.status_code == 200

    data = response.json()
    assert "items" in data
    assert len(data["items"]) >= 3


@pytest.mark.asyncio
async def test_create_subfolder(client: AsyncClient, test_folder_data):
    """Test creating a subfolder."""
    # Create parent folder
    parent_response = await client.post("/api/v1/folders/", json=test_folder_data)
    parent_id = parent_response.json()["id"]

    # Create subfolder
    subfolder_data = {
        "name": "Subfolder",
        "description": "A subfolder",
        "parent_id": parent_id,
    }
    response = await client.post("/api/v1/folders/", json=subfolder_data)
    assert response.status_code == 200

    data = response.json()
    assert data["parent_id"] == parent_id


@pytest.mark.asyncio
async def test_update_folder(client: AsyncClient, test_folder_data):
    """Test updating a folder."""
    # Create folder first
    create_response = await client.post("/api/v1/folders/", json=test_folder_data)
    folder_id = create_response.json()["id"]

    # Update folder
    update_data = {"name": "Updated Folder Name"}
    response = await client.patch(f"/api/v1/folders/{folder_id}", json=update_data)
    assert response.status_code == 200

    data = response.json()
    assert data["name"] == "Updated Folder Name"


@pytest.mark.asyncio
async def test_delete_folder(client: AsyncClient, test_folder_data):
    """Test deleting a folder."""
    # Create folder first
    create_response = await client.post("/api/v1/folders/", json=test_folder_data)
    folder_id = create_response.json()["id"]

    # Delete folder
    response = await client.delete(f"/api/v1/folders/{folder_id}")
    assert response.status_code == 200

    # Verify it's deleted
    get_response = await client.get(f"/api/v1/folders/{folder_id}")
    assert get_response.status_code == 404


@pytest.mark.asyncio
async def test_get_folder_tree(client: AsyncClient, test_folder_data):
    """Test getting folder tree."""
    # Create parent folder
    parent_response = await client.post("/api/v1/folders/", json=test_folder_data)
    parent_id = parent_response.json()["id"]

    # Create subfolder
    subfolder_data = {
        "name": "Subfolder",
        "description": "A subfolder",
        "parent_id": parent_id,
    }
    await client.post("/api/v1/folders/", json=subfolder_data)

    # Get folder tree
    response = await client.get("/api/v1/folders/tree/all")
    assert response.status_code == 200

    data = response.json()
    assert isinstance(data, list)
