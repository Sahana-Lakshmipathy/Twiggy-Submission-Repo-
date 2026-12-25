#!/bin/bash
# Lambda runs this once per instance; the web adapter then passes each request on to uvicorn.
exec python -m uvicorn app.main:app --port "$AWS_LWA_PORT"
