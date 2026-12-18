$ErrorActionPreference = "Stop"

# 读取沙箱工作目录；本地运行时回退到当前目录。
$workspace = if ($env:COZE_WORKSPACE_PATH) { $env:COZE_WORKSPACE_PATH } else { (Get-Location).Path }
$port = if ($env:DEPLOY_RUN_PORT) { $env:DEPLOY_RUN_PORT } else { "5000" }
Set-Location $workspace

# 仅启动 Vite 开发服务，不启动任何业务后端。
& pnpm vite --host 0.0.0.0 --port $port
exit $LASTEXITCODE
