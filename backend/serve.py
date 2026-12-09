from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import FileResponse

from main import app

dist = Path(__file__).resolve().parents[1] / "dist"


@app.get("/{path:path}", include_in_schema=False)
def storefront(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404)

    file = (dist / path).resolve()
    if not file.is_relative_to(dist):
        raise HTTPException(status_code=404)
    if file.is_file():
        return FileResponse(file)
    if Path(path).suffix:
        raise HTTPException(status_code=404)
    return FileResponse(dist / "index.html")
