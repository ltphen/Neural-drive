"""Local filesystem storage adapter."""
import hashlib
import os
from io import BytesIO
from pathlib import Path
from typing import BinaryIO, Optional, Union

import aiofiles
import aiofiles.os

from app.domain.ports.storage_port import StoragePort, StorageInfo


class LocalStorageAdapter(StoragePort):
    """Local filesystem storage adapter."""

    def __init__(self, base_path: str = "./storage"):
        self.base_path = Path(base_path)
        self.base_path.mkdir(parents=True, exist_ok=True)

    def _get_file_path(self, file_id: str) -> Path:
        """Get the full file path for a file ID."""
        # Use first 2 chars of ID for subdirectory to avoid too many files in one dir
        subdir = file_id[:2] if len(file_id) >= 2 else "00"
        return self.base_path / subdir / file_id

    async def save(
        self,
        file_id: str,
        content: Union[bytes, BinaryIO],
        content_type: Optional[str] = None,
    ) -> StorageInfo:
        """Save a file to local storage."""
        file_path = self._get_file_path(file_id)

        # Ensure directory exists
        await aiofiles.os.makedirs(file_path.parent, exist_ok=True)

        # Get content as bytes
        if isinstance(content, bytes):
            data = content
        else:
            data = content.read()

        # Calculate checksum
        checksum = hashlib.sha256(data).hexdigest()

        # Write file
        async with aiofiles.open(file_path, "wb") as f:
            await f.write(data)

        return StorageInfo(
            path=str(file_path),
            size=len(data),
            content_type=content_type,
            checksum=checksum,
        )

    async def retrieve(self, file_id: str) -> bytes:
        """Retrieve a file from local storage."""
        file_path = self._get_file_path(file_id)

        if not file_path.exists():
            raise FileNotFoundError(f"File not found: {file_id}")

        async with aiofiles.open(file_path, "rb") as f:
            return await f.read()

    async def retrieve_stream(self, file_id: str) -> BinaryIO:
        """Retrieve a file as a stream."""
        file_path = self._get_file_path(file_id)

        if not file_path.exists():
            raise FileNotFoundError(f"File not found: {file_id}")

        # For local storage, we return a BytesIO wrapper
        # For large files, you'd want to use a proper streaming approach
        async with aiofiles.open(file_path, "rb") as f:
            content = await f.read()

        return BytesIO(content)

    async def delete(self, file_id: str) -> bool:
        """Delete a file from local storage."""
        file_path = self._get_file_path(file_id)

        if not file_path.exists():
            return False

        await aiofiles.os.remove(file_path)

        # Try to clean up empty parent directory
        try:
            if file_path.parent != self.base_path:
                file_path.parent.rmdir()
        except OSError:
            pass  # Directory not empty

        return True

    async def exists(self, file_id: str) -> bool:
        """Check if a file exists."""
        file_path = self._get_file_path(file_id)
        return file_path.exists()

    async def get_info(self, file_id: str) -> Optional[StorageInfo]:
        """Get information about a stored file."""
        file_path = self._get_file_path(file_id)

        if not file_path.exists():
            return None

        stat = file_path.stat()
        return StorageInfo(
            path=str(file_path),
            size=stat.st_size,
            content_type=None,
            checksum=None,
        )

    async def get_url(self, file_id: str, expires_in: int = 3600) -> Optional[str]:
        """Get a URL/path to access the file."""
        file_path = self._get_file_path(file_id)

        if not file_path.exists():
            return None

        return str(file_path.absolute())
