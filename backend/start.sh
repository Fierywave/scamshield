#!/bin/bash

python -m app.worker &
WORKER_PID=$!

uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" &
API_PID=$!

wait -n "$WORKER_PID" "$API_PID"