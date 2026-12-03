"""Response envelope shared with the front-end api.js: {ok, data, meta} / {ok:false, error, meta}."""
from datetime import datetime, timezone

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ApiError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, field: str | None = None):
        self.code, self.message, self.status, self.field = code, message, status, field


def _meta(source: str = "remote", is_sample: bool = False) -> dict:
    return {"source": source, "isSample": is_sample, "generatedAt": datetime.now(timezone.utc).isoformat()}


def ok(data, *, is_sample: bool = False, source: str = "remote", status: int = 200) -> JSONResponse:
    return JSONResponse({"ok": True, "data": data, "meta": _meta(source, is_sample)}, status_code=status)


def _err(code: str, message: str, status: int, field: str | None = None) -> JSONResponse:
    err = {"code": code, "message": message}
    if field:
        err["field"] = field
    return JSONResponse({"ok": False, "error": err, "meta": _meta()}, status_code=status)


def install_handlers(app) -> None:
    @app.exception_handler(ApiError)
    async def _api(_: Request, e: ApiError):
        return _err(e.code, e.message, e.status, e.field)

    @app.exception_handler(RequestValidationError)
    async def _val(_: Request, e: RequestValidationError):
        first = e.errors()[0]
        field = ".".join(str(p) for p in first["loc"] if p not in ("body", "query"))
        return _err("VALIDATION", first["msg"], 422, field or None)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, e: StarletteHTTPException):
        code = {401: "AUTH", 403: "AUTH", 404: "NOT_FOUND"}.get(e.status_code, "SERVER")
        return _err(code, str(e.detail), e.status_code)

    @app.exception_handler(Exception)
    async def _any(_: Request, e: Exception):
        return _err("SERVER", "Internal server error", 500)
