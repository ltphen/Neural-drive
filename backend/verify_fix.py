
import asyncio
import os
import sys
from uuid import UUID

# Add backend directory to python path
sys.path.append(os.getcwd())

from app.infrastructure.database.connection import create_worker_session_maker
from app.infrastructure.database.repositories import DocumentRepository
from app.domain.entities.document import DocumentStatus

async def verify_get_all():
    session_maker = create_worker_session_maker()
    async with session_maker() as session:
        repo = DocumentRepository(session)
        
        print("Testing get_all with no filters...")
        try:
            docs = await repo.get_all(limit=5)
            print(f"Success. Found {len(docs)} documents.")
        except Exception as e:
            print(f"Error: {e}")
            import traceback
            traceback.print_exc()

        print("\nTesting get_all with status filter...")
        try:
            docs = await repo.get_all(status=DocumentStatus.COMPLETED, limit=5)
            print(f"Success. Found {len(docs)} completed documents.")
        except Exception as e:
            print(f"Error: {e}")
            traceback.print_exc()

        print("\nTesting get_all with folder filter (random UUID)...")
        try:
            from uuid import uuid4
            docs = await repo.get_all(folder_id=uuid4(), limit=5)
            print(f"Success. Found {len(docs)} documents (expected 0).")
        except Exception as e:
            print(f"Error: {e}")
            traceback.print_exc()
            
    await session_maker.kw['bind'].dispose()

if __name__ == "__main__":
    asyncio.run(verify_get_all())
