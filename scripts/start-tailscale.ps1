$ErrorActionPreference = "Stop"

$tailscaleIp = (& tailscale ip -4 | Select-Object -First 1).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($tailscaleIp)) {
  throw "No Tailscale IPv4 address is available. Connect Tailscale and try again."
}

$env:HOST = $tailscaleIp
$env:NIGHTG_LOOPBACK_MIRROR = "1"
Write-Host "NightG web app is listening only on Tailscale address $tailscaleIp"
Write-Host "The same backend is also available on loopback 127.0.0.1"
node src/server.mjs
