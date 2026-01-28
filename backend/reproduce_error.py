
import asyncio
import os
import sys
from uuid import UUID

sys.path.append(os.getcwd())

from app.infrastructure.database.connection import create_worker_session_maker
from app.infrastructure.database.repositories import (
    AITableRepository,
    DocumentRepository,
    ChunkRepository,
)
from app.application.services.ai_table_service import AITableService
from app.dependencies import get_llm_adapter

async def reproduce_error():
    session_maker = create_worker_session_maker()
    async with session_maker() as session:
        table_repo = AITableRepository(session)
        doc_repo = DocumentRepository(session)
        chunk_repo = ChunkRepository(session)
        llm = get_llm_adapter()
        
        service = AITableService(table_repo, doc_repo, chunk_repo, llm)
        
        folder_id = UUID("02ca0265-99c5-4268-9e23-260693e962a7")
        print(f"Creating table scoped to folder {folder_id}...")
        
        table = await service.create_table(
            name="Scoped Test Table", 
            columns=[{"name": "Summary", "extraction_prompt": "Summarize"}],
            folder_scope=folder_id
        )
        print(f"Created table {table.id}")
            
        print("Calling process_documents with empty list (auto-fetch)...")
        try:
            result = await service.process_documents(table.id, [])
            print(f"Success! Result: {result}")
        except Exception as e:
            print(f"CAUGHT EXCEPTION: {e}")
            import traceback
            traceback.print_exc()

    await session_maker.kw['bind'].dispose()

if __name__ == "__main__":
    asyncio.run(reproduce_error())
