# Local laptop setup (Windows PowerShell). Run once after cloning/pulling.
# If PowerShell blocks scripts:  powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

node --version
npm --version

# Exact versions from package-lock.json. Do not use `npm install`
# for setup: it can change the lockfile.
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Download the Chrome build Remotion renders with (once).
npx remotion browser ensure
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Blank-scan prerequisites (check only, install manually if missing):
#   Python 3 + Pillow:  py -m pip install pillow
#   ffmpeg on PATH:     winget install Gyan.FFmpeg
python --version
ffmpeg -version | Select-Object -First 1

Write-Host "Setup done. Next: npm run still:local"
