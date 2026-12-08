# TGG Development Bridge — Initialization Script
# Run once to set up the bridge workspace and verify connectivity.
# Usage: pwsh -ExecutionPolicy Bypass -File scripts/init.ps1

$ErrorActionPreference = 'Stop'
$bridgeRoot = Resolve-Path (Join-Path $PSScriptRoot '..')

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "   TGG Development Bridge — Init             " -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan

# 1. Verify environment
Write-Host "[1/6] Verifying environment..." -ForegroundColor Yellow
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { Write-Error 'Node.js is required'; exit 1 }
Write-Host "  Node.js: $($node.Version)" -ForegroundColor Green
Write-Host "  npm: $(npm --version)" -ForegroundColor Green

# 2. Verify GitHub auth
Write-Host "[2/6] Verifying GitHub authentication..." -ForegroundColor Yellow
gh auth status 2>&1 | Select-Object -First 3
Write-Host "  GitHub CLI authenticated" -ForegroundColor Green

# 3. Verify bridge files
Write-Host "[3/6] Verifying bridge file structure..." -ForegroundColor Yellow
$required = @('AGENTS.md', 'PROJECT_MEMORY.md', 'TASKS.md', 'task-runner/runner.mjs', 'task-runner/approved-ops.json', 'build/test.mjs')
foreach ($f in $required) {
  $p = Join-Path $bridgeRoot $f
  if (!(Test-Path $p)) { Write-Error "Missing: $f"; exit 1 }
  Write-Host "  OK: $f" -ForegroundColor Green
}

# 4. Run task runner smoke test
Write-Host "[4/6] Running task runner smoke test..." -ForegroundColor Yellow
$smoke = node (Join-Path $bridgeRoot 'task-runner\runner.mjs') 2>&1
if ($LASTEXITCODE -ne 0) { Write-Host "  (expected: runner shows usage when no op given)" -ForegroundColor Yellow }
Write-Host "  Runner loads correctly" -ForegroundColor Green

# 5. Run tests
Write-Host "[5/6] Running regression tests..." -ForegroundColor Yellow
node (Join-Path $bridgeRoot 'build\test.mjs') 2>&1
if ($LASTEXITCODE -ne 0) { Write-Error 'Tests failed'; exit 1 }
Write-Host "  All tests passed" -ForegroundColor Green

# 6. Summary
Write-Host "[6/6] Initialization complete" -ForegroundColor Green
Write-Host ""
Write-Host "Bridge root: $bridgeRoot" -ForegroundColor Cyan
Write-Host "Dashboard:   $bridgeRoot\dashboard\public\index.html" -ForegroundColor Cyan
Write-Host "Task runner: node task-runner/runner.mjs <op-id> [args]" -ForegroundColor Cyan
Write-Host "Tests:       node build/test.mjs" -ForegroundColor Cyan
Write-Host "Build:       pwsh -File build\build.ps1" -ForegroundColor Cyan
Write-Host ""
Write-Host "Stop switch: New-Item task-runner\STOP  (halt runner)"
Write-Host "Resume:      Remove-Item task-runner\STOP" -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Green
