$ErrorActionPreference = 'Stop'
$secureKey = Read-Host 'Enter your open.bigmodel.cn API Key (hidden; used only for this process)' -AsSecureString
$keyPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
  $env:M2_BIGMODEL_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPtr)
  node (Join-Path $PSScriptRoot 'memory-m2-glm-canary.mjs')
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Remove-Item Env:\M2_BIGMODEL_API_KEY -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPtr)
}
