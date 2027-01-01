# Runs the project's Wrangler with a portable Node 22 (>= 22.19), because
# Wrangler's local dev and local D1 need it and the system Node may be older.
# The portable Node lives in %TEMP%\vk-node22; the system Node is not changed.
# Usage: powershell -File scripts/wrangler-local.ps1 <wrangler args...>
# Use it for LOCAL commands only (dev, d1 ... --local).

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$nodeDir = Join-Path $env:TEMP 'vk-node22'
$node = Join-Path $nodeDir 'node.exe'
$minimum = [version]'22.19.0'

function Get-NodeVersion([string]$path) {
  if (-not (Test-Path $path)) { return $null }
  try {
    $raw = (& $path --version) 2>$null
    return [version]($raw.Trim().TrimStart('v'))
  } catch { return $null }
}

$current = Get-NodeVersion $node
if ($null -eq $current -or $current -lt $minimum) {
  $base = 'https://nodejs.org/dist/latest-v22.x'
  Write-Host "Downloading portable Node 22 from $base ..."
  $sums = (Invoke-WebRequest -UseBasicParsing "$base/SHASUMS256.txt").Content
  $line = ($sums -split "`n") | Where-Object { $_ -match 'node-v[\d.]+-win-x64\.zip\s*$' } | Select-Object -First 1
  if (-not $line) { throw 'Could not find the win-x64 zip in SHASUMS256.txt' }
  $parts = $line.Trim() -split '\s+'
  $expected = $parts[0].ToLowerInvariant()
  $zipName = $parts[1]

  $zip = Join-Path $env:TEMP $zipName
  Invoke-WebRequest -UseBasicParsing "$base/$zipName" -OutFile $zip
  $actual = (Get-FileHash -Algorithm SHA256 $zip).Hash.ToLowerInvariant()
  if ($actual -ne $expected) {
    Remove-Item $zip -Force
    throw "SHA-256 mismatch for $zipName (expected $expected, got $actual)"
  }

  $extract = Join-Path $env:TEMP 'vk-node22-extract'
  if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $extract -Force
  $inner = Get-ChildItem $extract -Directory | Select-Object -First 1
  if (Test-Path $nodeDir) { Remove-Item $nodeDir -Recurse -Force }
  Move-Item $inner.FullName $nodeDir
  Remove-Item $extract -Recurse -Force
  Remove-Item $zip -Force

  $current = Get-NodeVersion $node
  if ($null -eq $current -or $current -lt $minimum) { throw "Portable Node is $current, need $minimum or newer" }
}

Write-Host "Using Node v$current ($node)"

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$wrangler = Join-Path $root 'node_modules\wrangler\bin\wrangler.js'
if (-not (Test-Path $wrangler)) { throw "Wrangler not found at $wrangler (run npm install)" }

# VK_PERSIST (optional): a separate folder for local test data, e.g. while `npm run dev` holds the default one.
$extra = @()
if ($env:VK_PERSIST -and ($args[0] -eq 'dev' -or $args -contains '--local')) { $extra = @('--persist-to', $env:VK_PERSIST) }
Push-Location $root
try {
  $ErrorActionPreference = 'Continue'
  & $node $wrangler @args @extra
  $code = $LASTEXITCODE
} finally {
  Pop-Location
}
exit $code
