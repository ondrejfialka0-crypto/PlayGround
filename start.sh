#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
STATIC_DIR="$PROJECT_DIR"
WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
PORT="${PORT:-3000}"

/usr/bin/time -p test -f "$STATIC_DIR/index.html"
/usr/bin/time -p mkdir -p "$WEB_DIR"
/usr/bin/time -p python3 -c 'import json, os, sys, tempfile; destination=os.path.join(sys.argv[1], "deployment-output.json"); value={"project":sys.argv[2], "directory":sys.argv[3]}; fd, temporary=tempfile.mkstemp(prefix=".deployment-output-", dir=sys.argv[1]); os.close(fd); open(temporary, "w", encoding="utf-8").write(json.dumps(value)); os.replace(temporary, destination)' "$WEB_DIR" "$PROJECT_DIR" "$STATIC_DIR"

cd "$PROJECT_DIR"
exec /usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$STATIC_DIR"
