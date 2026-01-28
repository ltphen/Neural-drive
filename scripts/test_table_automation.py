import asyncio
import uuid
from datetime import datetime
from app.domain.entities.automation import TriggerType, ActionType
from app.application.services.automation_service import AutomationService
from app.application.services.ai_table_service import AITableService
from app.infrastructure.database.repositories import AutomationRepository, AITableRepository, DocumentRepository, ChunkRepository
from app.infrastructure.database.connection import create_worker_session_maker

# Mock LLM and Embedding
class MockLLM:
    async def generate(self, *args, **kwargs): return "mock"
class MockEmbedding:
    async def embed(self, *args, **kwargs): return [0.1] * 1536

async def test_automation_flow():
    session_maker = create_worker_session_maker()
    async with session_maker() as session:
        # Repos
        auto_repo = AutomationRepository(session)
        table_repo = AITableRepository(session)
        doc_repo = DocumentRepository(session)
        chunk_repo = ChunkRepository(session)
        
        # Services
        auto_service = AutomationService(auto_repo)
        table_service = AITableService(table_repo, doc_repo, chunk_repo, MockLLM(), auto_service)
        
        # 1. Create Table
        table = await table_service.create_table(
            name=f"Test Table {uuid.uuid4()}",
            columns=[{"name": "Name", "data_type": "text"}]
        )
        print(f"Created table: {table.id}")
        
        # 2. Create Automation
        automation = await auto_service.create_automation(
            name="Test Row Added Automation",
            trigger_type=TriggerType.TABLE_ROW_ADDED,
            trigger_config={"table_id": str(table.id)},
            actions=[{
                "type": ActionType.SEND_NOTIFICATION,
                "config": {"message": "Row Added!"}
            }]
        )
        print(f"Created automation: {automation.id}")
        
        # 3. Add Row
        row = await table_service.add_row(
            table_id=table.id,
            data={"Name": "Test Entry"},
            source="test_script"
        )
        print(f"Added row: {row.id}")
        
        # 4. Verify Automation Run
        runs = await auto_service.get_automation_runs(automation.id)
        if runs:
            print(f"Verified automation run: {runs[0].id} - Status: {runs[0].status}")
            print(f"Trigger data: {runs[0].trigger_data}")
        else:
            print("FAILED: No automation run found")

if __name__ == "__main__":
    asyncio.run(test_automation_flow())
