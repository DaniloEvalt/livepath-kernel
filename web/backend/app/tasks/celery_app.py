from celery import Celery

from app.config import settings

celery = Celery(
    "livepatch",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
)

celery.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_routes={
        "build_tasks.*": {"queue": "builds"},
        "monitor_tasks.*": {"queue": "default"},
    },
    task_default_queue="default",
    worker_prefetch_multiplier=1,
    task_track_started=True,
    task_acks_late=True,
    worker_max_tasks_per_child=50,
)

import app.tasks.build_tasks  # noqa
import app.tasks.monitor_tasks  # noqa
