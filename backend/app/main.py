"""Application entry point: uvicorn app.main:app"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth.router import router as auth_router
from app.cart.router import router as cart_router
from app.catalogue.router import router as catalogue_router
from app.config import get_settings
from app.errors import AppError, app_error_handler
from app.genie.router import router as genie_router
from app.orders.router import router as orders_router
from app.profile.router import router as profile_router
from app.speech.router import router as speech_router

app = FastAPI(title="Twiggy Commerce API", version="0.1.0")
app.add_exception_handler(AppError, app_error_handler)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
for router in (auth_router, profile_router, catalogue_router, cart_router, orders_router, genie_router, speech_router):
    app.include_router(router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}
