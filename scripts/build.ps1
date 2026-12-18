$ErrorActionPreference = "Stop"

# 定位项目目录并安装 pnpm 依赖。
$workspace = if ($env:COZE_WORKSPACE_PATH) { $env:COZE_WORKSPACE_PATH } else { (Get-Location).Path }
& "$PSScriptRoot/ensure-deps.ps1"
Set-Location $workspace

# 只构建纯静态前端产物。
& pnpm vite build
exit $LASTEXITCODE
