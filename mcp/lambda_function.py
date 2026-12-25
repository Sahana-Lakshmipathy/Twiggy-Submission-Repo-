"""AWS Lambda entry point behind API Gateway (HTTP or REST API). Handler: lambda_function.lambda_handler"""

import asyncio
import logging
import os

from mangum import Mangum

from twiggy.server import make_app

logging.disable(logging.WARNING)   # errors only
asyncio.set_event_loop(asyncio.new_event_loop())   # Mangum expects one; newer Pythons do not create it


def lambda_handler(event, context):
    # BASE_PATH is needed only for an HTTP API with a named stage.
    base_path = os.environ.get("BASE_PATH", "").rstrip("/")
    domain = event.get("requestContext", {}).get("domainName", "localhost")
    # The SDK's session manager runs once per app, so each invocation gets its own light app.
    # Tools and catalogue are loaded once per container.
    app = make_app(f"https://{domain}{base_path}")
    return Mangum(app, lifespan="on", api_gateway_base_path=base_path or "/")(event, context)
