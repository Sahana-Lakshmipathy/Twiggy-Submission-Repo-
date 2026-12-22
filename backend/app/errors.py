"""One error type for every business rule, rendered as {"error": {"code", "message", ...}}."""

from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Extra keyword arguments are added to the error body for the client to act on."""

    def __init__(self, status: int, code: str, message: str, **details):
        super().__init__(message)
        self.status, self.code, self.message, self.details = status, code, message, details


def not_found(what: str) -> AppError:
    return AppError(404, "not_found", f"{what} not found")


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    headers = {"WWW-Authenticate": "Bearer"} if exc.status == 401 else None
    body = {"code": exc.code, "message": exc.message, **exc.details}
    return JSONResponse({"error": body}, status_code=exc.status, headers=headers)
