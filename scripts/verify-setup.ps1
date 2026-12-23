# CampusDrive — Local Pre-Submission & Live Health Verification Script
# Usage: powershell -ExecutionPolicy Bypass -File .\scripts\verify-setup.ps1

Write-Host "=== CampusDrive Setup Verification ===" -ForegroundColor Cyan

if (Test-Path ".env") {
  Write-Host "[OK] .env file found." -ForegroundColor Green
  $envContent = Get-Content ".env" -Raw
  if ($envContent -match "service_role") {
    Write-Host "[CRITICAL] Possible service_role key detected in .env! Remove it immediately." -ForegroundColor Red
  } else {
    Write-Host "[OK] No service_role keyword detected in frontend .env." -ForegroundColor Green
  }
  if ($envContent -match "VITE_SUPABASE_URL=(https://[^\s]+)") {
    $url = $Matches[1].TrimEnd('/')
    if ($url -notmatch "YOUR_PROJECT_REF") {
      $healthUrl = "$url/functions/v1/health"
      Write-Host "Probing live health endpoint: $healthUrl" -ForegroundColor Yellow
      try {
        $resp = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 10
        Write-Host "[OK] Health response:" -ForegroundColor Green
        $resp | ConvertTo-Json -Depth 4
      } catch {
        Write-Host "[WARN] Health endpoint unreachable yet: $($_.Exception.Message)" -ForegroundColor Yellow
      }
    } else {
      Write-Host "[PENDING] Replace YOUR_PROJECT_REF in .env with your real Supabase project URL." -ForegroundColor Yellow
    }
  }
} else {
  Write-Host "[PENDING] .env not created yet. Run: Copy-Item .env.example .env" -ForegroundColor Yellow
}

Write-Host "`nRunning unit tests..." -ForegroundColor Cyan
npm test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`nRunning production build..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== Local Verification Complete ===" -ForegroundColor Green
