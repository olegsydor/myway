"""Routes used only by the disposable smoke Compose override."""

from fastapi.responses import JSONResponse

from app.main import app


@app.get("/__smoke/unhandled", include_in_schema=False)
def unhandled():
    raise RuntimeError("Synthetic smoke exception")


@app.get("/__smoke/cookies", include_in_schema=False)
def cookies():
    response = JSONResponse({"ok": True})
    response.set_cookie("smoke_one", "one")
    response.set_cookie("smoke_two", "two")
    return response
