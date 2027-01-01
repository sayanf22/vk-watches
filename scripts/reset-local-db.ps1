# Deletes the LOCAL D1 test data (.wrangler/state/v3/d1 only) and re-applies
# the migrations of both databases locally. Never touches the remote databases.

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$wrapper = Join-Path $PSScriptRoot 'wrangler-local.ps1'
$state = if ($env:VK_PERSIST) { $env:VK_PERSIST } else { '.wrangler\state' }
if (-not [IO.Path]::IsPathRooted($state)) { $state = Join-Path $root $state }
$d1 = Join-Path $state 'v3\d1'

if (Test-Path $d1) {
  Write-Host "Removing local D1 data in $d1"
  Remove-Item $d1 -Recurse -Force
}

foreach ($db in 'vk-watches-db', 'vk-watches-media') {
  & powershell -NoProfile -ExecutionPolicy Bypass -File $wrapper d1 migrations apply $db --local
  if ($LASTEXITCODE -ne 0) { Write-Host "Migrations failed for $db"; exit $LASTEXITCODE }
}
Write-Host 'Local databases are ready.'
exit 0
