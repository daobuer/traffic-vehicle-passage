#!/bin/bash
set -Eeuo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "${PROJECT_ROOT}"

export DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-5000}"

# 开发环境只启动 Vite 自带的静态开发服务。
exec pnpm vite --host 0.0.0.0 --port "${DEPLOY_RUN_PORT}"
