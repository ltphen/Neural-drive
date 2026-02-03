# NeuralDrive — AI Agent Context

This file provides context for AI coding agents (Cursor, Copilot, Windsurf, Claude Code, etc.) working on the NeuralDrive codebase.

## Project Overview

NeuralDrive is an AI-native document workspace built with **FastAPI** (Python 3.11) on the backend and **Next.js 14** (TypeScript) on the frontend. It provides vector-indexed document storage, semantic search via pgvector, conversational AI (Copilot), visual workflow automation, MCP tool integration, knowledge hubs, and AI-powered data extraction tables.

## Architecture

**Backend: Hexagonal Architecture (Ports & Adapters)**

The backend follows a strict layered architecture. Dependencies flow inward — outer layers depend on inner layers, never the reverse.

```
API Routes (app/api/v1/)
    ↓ calls
Services (app/application/services/)
    ↓ uses
Domain Entities (app/domain/entities/)     ← pure dataclasses, no framework deps
Domain Ports (app/domain/ports/)           ← abstract interfaces (ABC)
    ↑ implemented by
Adapters (app/infrastructure/adapters/)    ← concrete implementations
Repositories (app/infrastructure/database/repositories/)
Models (app/infrastructure/database/models.py)
```

**Frontend: Next.js App Router**

```
Pages (src/app/)           ← route-level components, 'use client'
Components (src/components/) ← feature and UI components
Stores (src/stores/)       ← Zustand state management
API Client (src/lib/api/)  ← fetch-based API modules
Types (src/types/)         ← shared TypeScript interfaces
```

## Key Conventions

### Backend (Python)

**Entities** — Pure Python `@dataclass` classes in `app/domain/entities/`. No ORM or framework dependencies. Include `id: UUID`, `created_at`, `updated_at` fields. Business logic lives as methods on entities.

**Ports** — Abstract base classes (`ABC`) in `app/domain/ports/`. Define interfaces for LLM, embedding, storage, and web search providers. Every external dependency has a port.

**Adapters** — Concrete implementations of ports in `app/infrastructure/adapters/`. Each provider (OpenAI, Anthropic, Ollama, S3, local storage, Tavily) is a separate adapter class.

**Repositories** — Data access layer in `app/infrastructure/database/repositories/`. Use async SQLAlchemy sessions. Convert between SQLAlchemy models and domain entities via `_to_entity()` helper methods. No business logic in repositories.

**Services** — Business logic orchestration in `app/application/services/`. Accept repositories and adapters via constructor injection. All methods are async. Return domain entities.

**API Routes** — FastAPI routers in `app/api/v1/`. Use `Annotated[..., Depends(...)]` for dependency injection. Request/response models are Pydantic `BaseModel` subclasses. Translate service exceptions to `HTTPException`.

**Dependency Injection** — Defined in `app/dependencies.py`. Uses `@lru_cache` for singleton adapters and FastAPI `Depends()` for per-request dependencies. Type aliases like `DocumentRepoDep`, `LLMDep`, `StorageDep` are used in route signatures.

**Background Tasks** — Celery tasks in `app/worker/tasks/`. Task functions are sync wrappers that create async event loops. Use `max_retries=3` and exponential backoff.

**Configuration** — Pydantic `BaseSettings` in `app/config.py`. All config comes from environment variables / `.env` file. Access via `settings = get_settings()`.

**Database Migrations** — Alembic in `backend/alembic/`. Async engine with `postgresql+asyncpg://` driver. Auto-imports models from `app.infrastructure.database.models`.

### Frontend (TypeScript/React)

**Pages** — Next.js App Router in `src/app/`. All interactive pages use `'use client'` directive. URL params accessed via `useSearchParams()`.

**Components** — Feature components in `src/components/{feature}/`. UI primitives in `src/components/ui/`. UI components use `forwardRef` pattern with CVA (class-variance-authority) for variants. Styling via Tailwind CSS with `cn()` utility (clsx + tailwind-merge).

**State Management** — Zustand stores in `src/stores/`. Use `produce()` from Immer for immutable updates. Stores export a `use{Name}Store` hook.

**API Client** — Fetch-based modules in `src/lib/api/`. Main client in `client.ts` exports namespaced objects (`documentsApi`, `foldersApi`, `searchApi`, etc.). Custom `ApiError` class for error handling. SSE streaming for chat and generation responses.

**Data Fetching** — TanStack React Query for server state. API calls go through the `lib/api/` client, not raw `fetch`.

### Naming Conventions

| Context | Convention | Example |
|---------|-----------|---------|
| Python files | `snake_case` | `auth_service.py` |
| Python classes | `PascalCase` + suffix | `AuthService`, `UserRepository`, `OpenAIAdapter`, `LLMPort` |
| Python functions | `snake_case` | `create_user()`, `get_by_email()` |
| Python private | `_` prefix | `_to_entity()`, `_update_stats()` |
| Python constants | `UPPER_SNAKE` | `MAX_ITERATIONS` |
| React components | `PascalCase` files & exports | `ContextSelector.tsx` |
| React hooks/utils | `camelCase` files | `useFlowValidation.ts` |
| TypeScript types | `PascalCase` | `ButtonProps`, `MCPServer` |
| Store files | `camelCase` + `Store` suffix | `copilotStore.ts` |
| API modules | `camelCase` | `knowledgeHubs.ts` |

### Error Handling

**Backend:** Services raise `ValueError` or domain-specific exceptions. Routes catch exceptions and raise `HTTPException` with appropriate status codes. Pattern:

```python
# Service
if not entity:
    raise ValueError("Entity not found")

# Route
try:
    result = await service.do_thing(...)
except ValueError as e:
    raise HTTPException(status_code=400, detail=str(e))
```

**Frontend:** `ApiError` class wraps HTTP errors with status code. Components use try/catch around API calls and display errors via toast notifications.

## Adding a New Feature

### Backend

1. **Entity** — Create a `@dataclass` in `app/domain/entities/`
2. **SQLAlchemy Model** — Add to `app/infrastructure/database/models.py`
3. **Repository** — Create in `app/infrastructure/database/repositories/` with `_to_entity()` conversion
4. **Service** — Create in `app/application/services/` with repository/adapter injection
5. **API Routes** — Create router in `app/api/v1/`, register in `app/main.py`
6. **Dependencies** — Add DI wiring in `app/dependencies.py`
7. **Migration** — Run `alembic revision --autogenerate -m "description"`
8. **Celery Tasks** (if needed) — Add to `app/worker/tasks/`

### Frontend

1. **Types** — Add interfaces in `src/types/`
2. **API Client** — Add module in `src/lib/api/` or extend `client.ts`
3. **Store** (if needed) — Create Zustand store in `src/stores/`
4. **Components** — Create directory in `src/components/{feature}/`
5. **Page** — Create route in `src/app/{feature}/page.tsx`
6. **Navigation** — Add sidebar entry in `src/components/shared/Sidebar.tsx`

## Common Commands

```bash
# Backend
cd backend
uvicorn app.main:app --reload                              # Dev server (port 8000)
alembic upgrade head                                        # Run migrations
alembic revision --autogenerate -m "description"            # Create migration
celery -A app.worker.celery_app worker --loglevel=info      # Celery worker
celery -A app.worker.celery_app beat --loglevel=info        # Celery beat scheduler
pytest                                                      # Run tests
ruff check .                                                # Lint
ruff format .                                               # Format

# Frontend
cd frontend
npm run dev                                                 # Dev server (port 3000)
npm run build                                               # Production build
npm run lint                                                # ESLint

# Docker
docker-compose up --build                                   # All services
docker-compose up postgres redis -d                         # Just DB + cache
```

## Key Files

| File | Purpose |
|------|---------|
| `backend/app/main.py` | FastAPI app factory, router registration, lifespan |
| `backend/app/config.py` | All settings (Pydantic BaseSettings) |
| `backend/app/dependencies.py` | Dependency injection wiring |
| `backend/app/domain/ports/llm_port.py` | LLM provider interface |
| `backend/app/application/services/agent_service.py` | Unified agent executor with tool use |
| `backend/app/application/services/tool_registry.py` | Central tool registry (builtin + MCP) |
| `frontend/src/lib/api/client.ts` | Main API client (all endpoint groups) |
| `frontend/src/stores/copilotStore.ts` | Copilot conversation state |
| `frontend/src/stores/flowStore.ts` | Workflow builder state |
| `frontend/src/components/shared/Sidebar.tsx` | App navigation |
| `docker-compose.yml` | Full service orchestration |
| `.env.example` | All environment variables |

## Testing

**Backend:** pytest with pytest-asyncio. Tests use `AsyncClient` (httpx) with FastAPI dependency overrides. Database fixtures create/drop tables per test. Run with `cd backend && pytest`.

**Frontend:** No test framework currently configured.

## Docker Services

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| postgres | pgvector/pgvector:pg16 | 5432 | Database + vector search |
| redis | redis:7-alpine | 6379 | Celery broker + cache |
| backend | Custom (Python 3.11) | 8000 | FastAPI API server |
| celery-worker | Same as backend | — | Background task processing |
| celery-beat | Same as backend | — | Scheduled task execution |
| frontend | Custom (Node 20) | 3000 | Next.js web app |
