.PHONY: dev prod test install

install:
	uv sync

dev:
	uv sync
	uv run uvicorn app.main:app --reload --port 3000

prod:
	uv sync
	uv run uvicorn app.main:app --port 3000

test:
	uv sync
	uv run pytest
