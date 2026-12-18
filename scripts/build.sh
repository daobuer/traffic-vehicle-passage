#!/bin/bash
set -Eeuo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "${PROJECT_ROOT}"

pnpm install --prefer-frozen-lockfile --prefer-offline --reporter=append-only

# 纯静态应用只需要执行 Vite 生产构建。
exec pnpm vite build
