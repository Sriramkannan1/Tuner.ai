$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

Write-Host "=== Tuner.ai Workspace Setup ===" -ForegroundColor Cyan

# 1. Python virtual environment + backend dependencies
$VenvDir = Join-Path $RootDir ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[1/4] Creating Python virtual environment at .venv..." -ForegroundColor Yellow
    python -m venv $VenvDir
} else {
    Write-Host "[1/4] Using existing Python virtual environment at .venv" -ForegroundColor Green
}

Write-Host "[2/4] Installing backend & desktop dependencies..." -ForegroundColor Yellow
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r (Join-Path $RootDir "app\backend\requirements.txt")

# 2. Frontend dependencies + production build (served by FastAPI / PyWebView)
$FrontendDir = Join-Path $RootDir "app\frontend"
if (Test-Path (Join-Path $FrontendDir "package.json")) {
    Write-Host "[3/4] Installing & building app/frontend..." -ForegroundColor Yellow
    Push-Location $FrontendDir
    try {
        if (Test-Path "package-lock.json") {
            npm ci
        } else {
            npm install
        }
        npm run build
    } finally {
        Pop-Location
    }
}

# 3. Website dependencies + dist build (for Netlify)
$WebsiteDir = Join-Path $RootDir "website"
if (Test-Path (Join-Path $WebsiteDir "package.json")) {
    Write-Host "[4/4] Installing & building website/..." -ForegroundColor Yellow
    Push-Location $WebsiteDir
    try {
        if (Test-Path "package-lock.json") {
            npm ci
        } else {
            npm install
        }
        npm run build
    } finally {
        Pop-Location
    }
}

Write-Host ""
Write-Host "Setup complete!" -ForegroundColor Green
Write-Host "Launch Tuner.ai Desktop:  .\.venv\Scripts\python.exe app\desktop\launcher.py" -ForegroundColor Cyan
Write-Host "Update later:             git pull; .\setup.ps1" -ForegroundColor Cyan
