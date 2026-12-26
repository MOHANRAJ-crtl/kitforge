import re
from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import FileResponse

from main import app

dist = Path(__file__).resolve().parents[1] / "dist"


@app.get("/{path:path}", include_in_schema=False)
def storefront(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404, headers={"Cache-Control":"no-store"})

    file = (dist / path).resolve()
    if not file.is_relative_to(dist):
        raise HTTPException(status_code=404, headers={"Cache-Control":"no-store"})
    if file.is_file():
        cache = "public, max-age=31536000, immutable" if re.fullmatch(r"assets/.+-[A-Za-z0-9_-]{8,}\.(js|css|woff2)", path) else "no-cache"
        return FileResponse(file, headers={"Cache-Control": cache})
    if Path(path).suffix:
        raise HTTPException(status_code=404, headers={"Cache-Control":"no-store"})
    return FileResponse(dist / "index.html", headers={"Cache-Control":"no-cache"})
