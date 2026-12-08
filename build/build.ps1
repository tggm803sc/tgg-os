# TGG Development Bridge — Local Build Script
# Runs build and verification steps using only local, free tools.
# Usage: pwsh -File build/build.ps1

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$bridgeRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$bridgeRoot = Resolve-Path (Join-Path $bridgeRoot '..')

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "   TGG Development Bridge — Local Build      " -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan

# Step 1: Verify environment
Write-Host "[1/5] Verifying environment..." -ForegroundColor Yellow
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { Write-Error 'Node.js is required'; exit 1 }
Write-Host "  Node.js: $($node.Source)" -ForegroundColor Green
Write-Host "  npm: $(npm --version)" -ForegroundColor Green

# Step 2: Verify bridge files exist
Write-Host "[2/5] Verifying bridge file structure..." -ForegroundColor Yellow
$required = @(
  'AGENTS.md',
  'PROJECT_MEMORY.md',
  'TASKS.md',
  'task-runner/runner.mjs',
  'task-runner/approved-ops.json',
  'task-runner/audit-log.jsonl',
  'build/test.mjs'
)
foreach ($f in $required) {
  $p = Join-Path $bridgeRoot $f
  if (!(Test-Path $p)) { Write-Error "Missing required file: $f"; exit 1 }
  Write-Host "  OK: $f" -ForegroundColor Green
}

# Step 3: Check GitHub auth
Write-Host "[3/5] Checking GitHub authentication..." -ForegroundColor Yellow
$ghStatus = gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Warning 'GitHub CLI not authenticated. Run: gh auth login'
} else {
  Write-Host "  GitHub CLI authenticated" -ForegroundColor Green
}

# Step 4: Validate task runner approved ops
Write-Host "[4/5] Validating task-runner approved ops..." -ForegroundColor Yellow
$opsPath = Join-Path $bridgeRoot 'task-runner\approved-ops.json'
$ops = Get-Content $opsPath -Raw | ConvertFrom-Json
Write-Host "  Approved operations: $($ops.operations.Count)" -ForegroundColor Green

# Step 5: Run tests
Write-Host "[5/5] Running tests..." -ForegroundColor Yellow
$testResult = node (Join-Path $bridgeRoot 'build\test.mjs') 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Error 'Tests failed'
  exit 1
}
Write-Host $testResult -ForegroundColor Green

Write-Host "==============================================" -ForegroundColor Green
Write-Host "   Build complete — all checks passed        " -ForegroundColor Green
Write-Host "==============================================" -ForegroundColor Green
