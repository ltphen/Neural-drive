# NeuralDrive

AI-native document workspace: FastAPI + Next.js 14 + PostgreSQL/pgvector + Celery/Redis.

## Commands

```bash
# Backend dev server
cd backend && uvicorn app.main:app --reload

# Frontend dev server
cd frontend && npm run dev

# Run tests
cd backend && pytest

# Lint & format (backend)
cd backend && ruff check . && ruff format .

# Lint (frontend)
cd frontend && npm run lint

# Database migrations
cd backend && alembic upgrade head
cd backend && alembic revision --autogenerate -m "description"

# Celery
cd backend && celery -A app.worker.celery_app worker --loglevel=info
cd backend && celery -A app.worker.celery_app beat --loglevel=info

# Docker (all services)
docker-compose up --build

# Docker (just DB + cache for local dev)
docker-compose up postgres redis -d
```

## Architecture

Hexagonal architecture (ports & adapters) on the backend. Data flows:

```
Route (api/v1/) → Service (application/services/) → Repository (infrastructure/database/repositories/)
                                                   → Adapter (infrastructure/adapters/)
Domain entities (domain/entities/) are pure dataclasses — no ORM deps.
Domain ports (domain/ports/) are ABCs — every external dep has a port interface.
```

Frontend uses Next.js App Router with Zustand stores and TanStack Query.

## Code Style

### Backend (Python)
- All I/O is async — use `await` on every database/HTTP call
- Entities are `@dataclass` in `domain/entities/`, include `id: UUID`, `created_at`, `updated_at`
- Ports are `ABC` in `domain/ports/` — new integrations implement the relevant port
- Adapters in `infrastructure/adapters/` — one class per provider
- Repositories convert between SQLAlchemy models and domain entities via `_to_entity()`
- Services accept repos/adapters via constructor, all methods async, return domain entities
- Routes use `Annotated[..., Depends(...)]` type aliases from `dependencies.py`
- Request/response models are Pydantic `BaseModel` subclasses
- Services raise `ValueError`; routes catch and convert to `HTTPException`
- Config via Pydantic `BaseSettings` in `config.py` — never hardcode secrets
- Celery tasks in `worker/tasks/` — sync wrappers with `max_retries=3`
- Ruff for linting and formatting

### Frontend (TypeScript)
- `'use client'` directive on all interactive pages/components
- UI components use `forwardRef` + CVA for variants, styled with Tailwind CSS
- `cn()` utility (clsx + tailwind-merge) for class merging
- Zustand stores with Immer — export `use{Name}Store` hooks
- API calls through `lib/api/` client modules, not raw `fetch`
- TanStack Query for server state
- SSE streaming for chat and generation responses

### Naming
- Python: `snake_case` files, `PascalCase` classes with suffix (`Service`, `Repository`, `Adapter`, `Port`, `Model`)
- TypeScript: `PascalCase` component files, `camelCase` utils/hooks/stores
- Private Python methods: `_` prefix
- Store files: `{name}Store.ts`

## Important Patterns

- **Dependency injection** — All wiring in `dependencies.py`. Routes receive services via `Depends()`. Adapters selected based on `config.py` settings.
- **Port/adapter pattern** — To add a new LLM/embedding/storage provider: implement the port ABC, add to adapter factory in `dependencies.py`.
- **Tool registry** — `tool_registry.py` manages builtin + MCP tools. Agent service uses this for dynamic tool selection.
- **New features** follow: entity → model → repository → service → route → migration (backend); types → API client → store → components → page (frontend).
- **Sidebar navigation** — Add new pages to `frontend/src/components/shared/Sidebar.tsx`.

## Testing

- pytest with pytest-asyncio (auto mode)
- `AsyncClient` from httpx with `app.dependency_overrides` for DI
- Per-test database setup/teardown
- Test files in `backend/tests/`

## Gotchas

- Database URL must use `postgresql+asyncpg://` for async operations — Alembic's `env.py` handles this conversion automatically
- pgvector extension must be enabled in PostgreSQL (`CREATE EXTENSION vector`)
- Frontend proxies `/api/*` to backend via `next.config.js` rewrites — no CORS issues in dev
- Embedding dimension in config must match the provider (1536 for OpenAI, 384 for local)
- Celery beat handles scheduled automations and periodic document processing — must be running for these features
- MCP STDIO servers require Node.js installed in the backend container (Dockerfile includes it)
