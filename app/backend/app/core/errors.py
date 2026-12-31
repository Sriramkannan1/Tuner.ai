from __future__ import annotations

from typing import Any, Optional
from fastapi import HTTPException


class TunerError(HTTPException):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        recovery: Optional[str] = None,
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        detail = {
            "code": code,
            "message": message,
            "recovery": recovery,
            "details": details or {},
        }
        super().__init__(status_code=status_code, detail=detail)
