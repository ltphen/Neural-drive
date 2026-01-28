"""Abstract interface for file storage."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import BinaryIO, Optional, Union


@dataclass
class StorageInfo:
    """Information about stored file."""
    path: str
    size: int
    content_type: Optional[str] = None
    checksum: Optional[str] = None


class StoragePort(ABC):
    """Abstract interface for file storage."""

    @abstractmethod
    async def save(
        self,
        file_id: str,
        content: Union[bytes, BinaryIO],
        content_type: Optional[str] = None,
    ) -> StorageInfo:
        """Save a file to storage.

        Args:
            file_id: Unique identifier for the file
            content: File content as bytes or file-like object
            content_type: MIME type of the file

        Returns:
            StorageInfo with path and metadata
        """
        pass

    @abstractmethod
    async def retrieve(self, file_id: str) -> bytes:
        """Retrieve a file from storage.

        Args:
            file_id: Unique identifier for the file

        Returns:
            File content as bytes

        Raises:
            FileNotFoundError: If file doesn't exist
        """
        pass

    @abstractmethod
    async def retrieve_stream(self, file_id: str) -> BinaryIO:
        """Retrieve a file as a stream.

        Args:
            file_id: Unique identifier for the file

        Returns:
            File-like object for reading

        Raises:
            FileNotFoundError: If file doesn't exist
        """
        pass

    @abstractmethod
    async def delete(self, file_id: str) -> bool:
        """Delete a file from storage.

        Args:
            file_id: Unique identifier for the file

        Returns:
            True if deleted, False if not found
        """
        pass

    @abstractmethod
    async def exists(self, file_id: str) -> bool:
        """Check if a file exists.

        Args:
            file_id: Unique identifier for the file

        Returns:
            True if exists, False otherwise
        """
        pass

    @abstractmethod
    async def get_info(self, file_id: str) -> Optional[StorageInfo]:
        """Get information about a stored file.

        Args:
            file_id: Unique identifier for the file

        Returns:
            StorageInfo if exists, None otherwise
        """
        pass

    @abstractmethod
    async def get_url(self, file_id: str, expires_in: int = 3600) -> Optional[str]:
        """Get a URL to access the file.

        For local storage, returns a file path.
        For S3, returns a pre-signed URL.

        Args:
            file_id: Unique identifier for the file
            expires_in: URL expiration time in seconds (for S3)

        Returns:
            URL or path to access the file, None if not found
        """
        pass
