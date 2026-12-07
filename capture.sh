#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory outside the project}"

/usr/bin/time -p test -f "$PROJECT_DIR/index.html"
/usr/bin/time -p node "$PROJECT_DIR/capture-runner.cjs"
