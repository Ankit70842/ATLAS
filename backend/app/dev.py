"""Local Uvicorn entry point. No environment files or production settings are loaded."""

import argparse
import os
from collections.abc import Sequence

import uvicorn


def parse_port(value: str) -> int:
    try:
        port = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(
            "port must be an integer from 1 to 65535"
        ) from exc
    if not 1 <= port <= 65535:
        raise argparse.ArgumentTypeError("port must be an integer from 1 to 65535")
    return port


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the ATLAS development API")
    parser.add_argument(
        "--port", type=parse_port, default=os.environ.get("ATLAS_BACKEND_PORT", "8001")
    )
    parser.add_argument(
        "--no-reload", action="store_true", help="Disable file watching"
    )
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    os.environ["ATLAS_LOCAL_DEVELOPMENT"] = "true"
    uvicorn.run(
        "app.main:app", host="127.0.0.1", port=args.port, reload=not args.no_reload
    )


if __name__ == "__main__":
    main()
