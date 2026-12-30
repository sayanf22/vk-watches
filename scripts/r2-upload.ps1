# Puts the four R2 values from .env.r2 on the live vk-watches Worker as secrets.
# A browser window opens: sign in as vkwatches8@gmail.com and click Allow.
# Wrangler reads the file itself, so the keys are never printed. Logs out afterwards.
# Usage (from web/): powershell -ExecutionPolicy Bypass -File scripts/r2-upload.ps1
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$file = Join-Path $root '.env.r2'
$owner = 'vkwatches8@gmail.com'

if (-not (Test-Path $file)) { Write-Host '.env.r2 not found' -ForegroundColor Red; exit 1 }
foreach ($k in 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET') {
  if (-not (Select-String -Path $file -Pattern "^$k=\S" -Quiet)) {
    Write-Host "$k is empty in .env.r2" -ForegroundColor Red; exit 1
  }
}

function Invoke-Wrangler {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'wrangler-local.ps1') @args
}

Invoke-Wrangler login
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Sign-in did not finish. Click Allow in the browser within 2 minutes and run this again.' -ForegroundColor Red
  exit 1
}
$code = 1
try {
  $who = Invoke-Wrangler whoami | Out-String
  if ($who -notlike "*$owner*") {
    # Uploading to another account would create a new Worker there, so stop.
    Write-Host "Signed in to a different account. Sign in as $owner and run this again." -ForegroundColor Red
  } else {
    Invoke-Wrangler secret bulk $file
    $code = $LASTEXITCODE
    if ($code -eq 0) { Write-Host 'R2 keys are on the live site. Tell Kiro "done".' -ForegroundColor Green }
  }
} finally {
  Invoke-Wrangler logout
}
exit $code
