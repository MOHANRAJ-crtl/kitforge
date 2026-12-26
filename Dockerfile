FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/constraints.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/*.py ./backend/
COPY --from=frontend /app/dist ./dist
CMD ["sh", "-c", "export KITFORGE_ENABLE_LIVE_PAYMENTS=0; exec python -m uvicorn --app-dir backend serve:app --host 0.0.0.0 --port ${PORT:-10000}"]
