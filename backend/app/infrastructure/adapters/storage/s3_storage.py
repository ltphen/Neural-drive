"""S3/MinIO storage adapter."""
import hashlib
from io import BytesIO
from typing import BinaryIO, Optional, Union

from app.domain.ports.storage_port import StoragePort, StorageInfo


class S3StorageAdapter(StoragePort):
    """S3/MinIO storage adapter.

    This is a placeholder implementation. For production use,
    you would use aioboto3 or similar async S3 client.
    """

    def __init__(
        self,
        bucket: Optional[str],
        region: Optional[str] = None,
        access_key: Optional[str] = None,
        secret_key: Optional[str] = None,
        endpoint_url: Optional[str] = None,
    ):
        self.bucket = bucket
        self.region = region
        self.access_key = access_key
        self.secret_key = secret_key
        self.endpoint_url = endpoint_url
        self._client = None

    async def _get_client(self):
        """Get or create the S3 client."""
        if self._client is None:
            import aioboto3

            session = aioboto3.Session()
            self._client = await session.client(
                "s3",
                region_name=self.region,
                aws_access_key_id=self.access_key,
                aws_secret_access_key=self.secret_key,
                endpoint_url=self.endpoint_url,
            ).__aenter__()

        return self._client

    def _get_key(self, file_id: str) -> str:
        """Get the S3 key for a file ID."""
        # Use prefix for organization
        prefix = file_id[:2] if len(file_id) >= 2 else "00"
        return f"{prefix}/{file_id}"

    async def save(
        self,
        file_id: str,
        content: Union[bytes, BinaryIO],
        content_type: Optional[str] = None,
    ) -> StorageInfo:
        """Save a file to S3."""
        client = await self._get_client()
        key = self._get_key(file_id)

        # Get content as bytes
        if isinstance(content, bytes):
            data = content
        else:
            data = content.read()

        checksum = hashlib.sha256(data).hexdigest()

        extra_args = {}
        if content_type:
            extra_args["ContentType"] = content_type

        await client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=data,
            **extra_args,
        )

        return StorageInfo(
            path=f"s3://{self.bucket}/{key}",
            size=len(data),
            content_type=content_type,
            checksum=checksum,
        )

    async def retrieve(self, file_id: str) -> bytes:
        """Retrieve a file from S3."""
        client = await self._get_client()
        key = self._get_key(file_id)

        try:
            response = await client.get_object(Bucket=self.bucket, Key=key)
            return await response["Body"].read()
        except client.exceptions.NoSuchKey:
            raise FileNotFoundError(f"File not found: {file_id}")

    async def retrieve_stream(self, file_id: str) -> BinaryIO:
        """Retrieve a file as a stream."""
        content = await self.retrieve(file_id)
        return BytesIO(content)

    async def delete(self, file_id: str) -> bool:
        """Delete a file from S3."""
        client = await self._get_client()
        key = self._get_key(file_id)

        try:
            await client.delete_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False

    async def exists(self, file_id: str) -> bool:
        """Check if a file exists in S3."""
        client = await self._get_client()
        key = self._get_key(file_id)

        try:
            await client.head_object(Bucket=self.bucket, Key=key)
            return True
        except client.exceptions.ClientError:
            return False

    async def get_info(self, file_id: str) -> Optional[StorageInfo]:
        """Get information about a stored file."""
        client = await self._get_client()
        key = self._get_key(file_id)

        try:
            response = await client.head_object(Bucket=self.bucket, Key=key)
            return StorageInfo(
                path=f"s3://{self.bucket}/{key}",
                size=response["ContentLength"],
                content_type=response.get("ContentType"),
                checksum=None,
            )
        except client.exceptions.ClientError:
            return None

    async def get_url(self, file_id: str, expires_in: int = 3600) -> Optional[str]:
        """Get a presigned URL to access the file."""
        client = await self._get_client()
        key = self._get_key(file_id)

        try:
            url = await client.generate_presigned_url(
                "get_object",
                Params={"Bucket": self.bucket, "Key": key},
                ExpiresIn=expires_in,
            )
            return url
        except Exception:
            return None
