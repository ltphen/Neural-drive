"""Celery application configuration."""
from celery import Celery

from app.config import settings

celery_app = Celery(
    "neuraldrive",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=[
        "app.worker.tasks.ingestion_tasks",
        "app.worker.tasks.embedding_tasks",
        "app.worker.tasks.automation_tasks",
    ],
)

# Celery configuration
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=600,  # 10 minutes
    task_soft_time_limit=540,  # 9 minutes
    worker_prefetch_multiplier=1,
    worker_concurrency=4,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    # Beat schedule for periodic tasks
    beat_schedule={
        "process-pending-documents": {
            "task": "app.worker.tasks.ingestion_tasks.process_pending_documents",
            "schedule": 60.0,  # Every minute
        },
        "run-scheduled-automations": {
            "task": "app.worker.tasks.automation_tasks.run_scheduled_automations",
            "schedule": 60.0,  # Every minute
        },
    },
)


def get_celery_app() -> Celery:
    """Get the Celery application instance."""
    return celery_app
