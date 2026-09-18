$ErrorActionPreference = "Stop"

$tailscaleIp = (& tailscale ip -4 | Select-Object -First 1).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($tailscaleIp)) {
  throw "无法取得这台电脑的 Tailscale IPv4 地址。请先确认 Tailscale 已安装并处于连接状态。"
}

$env:HOST = $tailscaleIp
Write-Host "NightG 小网页只监听 Tailscale 地址 $tailscaleIp"
node src/server.mjs
