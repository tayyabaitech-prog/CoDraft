import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

logger = logging.getLogger("codraft")

HTTP_ERRORS = {
    400: ("bad_request", "We couldn't read that request."),
    404: ("not_found", "We couldn't find what you were looking for."),
    405: ("method_not_allowed", "That action isn't supported here."),
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


def handle_api_error(_request: Request, error: ApiError) -> JSONResponse:
    return error_response(error.status, error.code, error.message)


def handle_http_error(_request: Request, error: HTTPException) -> JSONResponse:
    code, message = HTTP_ERRORS.get(
        error.status_code, ("request_failed", "That request could not be completed.")
    )
    return error_response(error.status_code, code, message)


def handle_validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    first = error.errors()[0]
    if first["loc"][0] == "path":
        return error_response(404, *HTTP_ERRORS[404])
    return error_response(422, "validation_error", describe_validation_error(first))


def describe_validation_error(error: dict) -> str:
    if error["type"] == "value_error":
        return str(error["ctx"]["error"])
    fields = [part for part in error["loc"][1:] if isinstance(part, str)]
    if not fields:
        return "The request is not valid."
    field = fields[-1].replace("_", " ")
    if error["type"] == "missing":
        return f"The {field} is required."
    return f"The {field} is not valid."


def handle_unexpected_error(request: Request, error: Exception) -> JSONResponse:
    logger.error("Unhandled error on %s %s", request.method, request.url.path, exc_info=error)
    return error_response(500, "server_error", "Something went wrong on our side. Please try again.")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, handle_api_error)
    app.add_exception_handler(HTTPException, handle_http_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(Exception, handle_unexpected_error)
