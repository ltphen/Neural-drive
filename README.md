# NeuralDrive

AI-native workspace with vector-indexed storage, context-aware document generation, and agentic workflows.

## Features

- **Knowledge Graph**: Upload and process documents (PDF, DOCX, CSV, etc.) with automatic chunking and vector indexing
- **Semantic Search**: Search across all documents using natural language with pgvector
- **Document Factory**: AI-powered document generation with RAG context from your knowledge base
- **Automations**: Event-driven workflows and scheduled agents for automated tasks

## Quick Start

### Using Docker (Recommended)

1. Clone the repository and copy the environment file:
```bash
cp .env.example .env
```

2. Add your API keys to `.env`:
```
OPENAI_API_KEY=your-key-here
# or
ANTHROPIC_API_KEY=your-key-here
```

3. Start all services:
```bash
docker-compose up --build
```

4. Access the application:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

### Local Development

#### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows

# Install dependencies
pip install -r requirements.txt

# Start PostgreSQL and Redis (via Docker or locally)
docker-compose up postgres redis -d

# Run database migrations
alembic upgrade head

# Start the server
uvicorn app.main:app --reload
```

#### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

#### Celery Worker (for background tasks)

```bash
cd backend
celery -A app.worker.celery_app worker --loglevel=info
```

## Architecture

```
DMS/
├── backend/                 # FastAPI backend
│   ├── app/
│   │   ├── domain/         # Core business logic
│   │   │   ├── entities/   # Domain models
│   │   │   ├── ports/      # Abstract interfaces
│   │   │   └── events/     # Domain events
│   │   ├── infrastructure/ # External implementations
│   │   │   ├── adapters/   # LLM, embedding, storage adapters
│   │   │   ├── database/   # SQLAlchemy models & repos
│   │   │   └── parsers/    # Document parsers
│   │   ├── application/    # Use cases & services
│   │   ├── api/            # FastAPI routes
│   │   └── worker/         # Celery tasks
│   └── alembic/            # Database migrations
│
├── frontend/               # Next.js frontend
│   └── src/
│       ├── app/           # App router pages
│       ├── components/    # React components
│       ├── lib/           # API client & utilities
│       └── hooks/         # Custom React hooks
│
└── docker-compose.yml     # Docker orchestration
```

## API Endpoints

### Documents
- `POST /api/v1/documents/upload` - Upload a document
- `GET /api/v1/documents/` - List documents
- `GET /api/v1/documents/{id}` - Get document details
- `DELETE /api/v1/documents/{id}` - Delete a document
- `POST /api/v1/documents/{id}/reprocess` - Reprocess a document

### Folders
- `POST /api/v1/folders/` - Create a folder
- `GET /api/v1/folders/` - List folders
- `GET /api/v1/folders/tree/all` - Get folder tree
- `GET /api/v1/folders/{id}` - Get folder details
- `DELETE /api/v1/folders/{id}` - Delete a folder

### Search
- `GET /api/v1/search/?q=query` - Semantic search
- `GET /api/v1/search/hybrid?q=query` - Hybrid search
- `GET /api/v1/search/context?q=query` - Get context for RAG

### Generation
- `POST /api/v1/generation/generate` - Generate content with RAG
- `POST /api/v1/generation/generate/stream` - Stream generated content
- `POST /api/v1/generation/summarize` - Summarize a document
- `POST /api/v1/generation/ask` - Answer a question

### Automations
- `POST /api/v1/automations/` - Create automation
- `GET /api/v1/automations/` - List automations
- `POST /api/v1/automations/{id}/trigger` - Trigger automation
- `POST /api/v1/automations/{id}/pause` - Pause automation
- `POST /api/v1/automations/{id}/resume` - Resume automation

## Configuration

### LLM Providers

NeuralDrive supports multiple LLM providers via an adapter pattern:

- **OpenAI**: GPT-4, GPT-3.5-turbo
- **Anthropic**: Claude 3 Opus, Sonnet, Haiku
- **Ollama**: Local models (Llama 2, Mistral, etc.)

Set `DEFAULT_LLM_PROVIDER` in your `.env` file.

### Embedding Providers

- **OpenAI**: text-embedding-3-small, text-embedding-3-large
- **Local**: sentence-transformers (all-MiniLM-L6-v2)

Set `DEFAULT_EMBEDDING_PROVIDER` in your `.env` file.

## Tech Stack

### Backend
- FastAPI - Web framework
- SQLAlchemy - ORM
- PostgreSQL + pgvector - Database with vector search
- Celery + Redis - Background tasks
- Alembic - Database migrations

### Frontend
- Next.js 14 - React framework
- TanStack Query - Data fetching
- Tiptap - Rich text editor
- Tailwind CSS - Styling
- Zustand - State management

## License

MIT
