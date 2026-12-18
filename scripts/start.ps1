$ErrorActionPreference = "Stop"

# 读取静态预览端口并进入项目目录。
$workspace = if ($env:COZE_WORKSPACE_PATH) { $env:COZE_WORKSPACE_PATH } else { (Get-Location).Path }
$port = if ($env:DEPLOY_RUN_PORT) { $env:DEPLOY_RUN_PORT } else { "5000" }
Set-Location $workspace

# 使用 Vite Preview 托管 dist，不包含 Express 或其他业务服务端。
& pnpm vite preview --host 0.0.0.0 --port $port
exit $LASTEXITCODE
