from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import UPLOAD_DIR, settings
from .database import init_db
from .routers import balances, expenses, invitations, messages, payments, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.include_router(users.router)
app.include_router(expenses.router)
app.include_router(payments.router)
app.include_router(invitations.router)
app.include_router(balances.router)
app.include_router(messages.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.app_name, "whatsapp_provider": settings.whatsapp_provider}
