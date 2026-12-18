#!/bin/bash
set -Eeuo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "${PROJECT_ROOT}"

export DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-5000}"

# 部署环境同样只使用 Vite Preview 提供 dist 中的静态文件。
exec pnpm vite preview --host 0.0.0.0 --port "${DEPLOY_RUN_PORT}"
