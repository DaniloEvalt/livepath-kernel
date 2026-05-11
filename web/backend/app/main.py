from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.routers import agent, builds, cves, dashboard, fleet, patches
from app.tasks.celery_app import celery  # noqa


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(
    title="Livepatch Manager",
    description="API for managing cumulative kernel livepatches, CVEs, builds, and fleet deployment.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(cves.router, prefix="/api/v1")
app.include_router(patches.router, prefix="/api/v1")
app.include_router(builds.router, prefix="/api/v1")
app.include_router(fleet.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(agent.router, prefix="/api/v1")


@app.get("/")
async def root():
    return {"status": "ok", "service": "livepatch-manager", "version": "2.0.0"}


@app.websocket("/ws/builds/{build_id}")
async def websocket_builds(websocket: WebSocket, build_id: str):
    await websocket.accept()
    await websocket.close(code=1000)
