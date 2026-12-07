$ErrorActionPreference = 'Stop'
try {
  $Host.UI.RawUI.WindowTitle = 'AMANTEIGADOS LIVIA - RECUPERAR ACESSOS HML'
} catch {
  # title is best-effort
}
Set-Location 'C:\AmanteigadosLivia\dev'
Clear-Host
Write-Host 'AMANTEIGADOS LIVIA - RECUPERAR ACESSOS HML'
Write-Host 'Este script NAO pede senha PostgreSQL e NAO conecta no banco.'
Write-Host ''
& node .\scripts\gerar-reset-admin-hml.mjs
$code = $LASTEXITCODE
Write-Host ''
if ($code -ne 0) {
  Write-Host "Script encerrou com codigo $code"
}
Write-Host 'A janela permanece aberta. Pode minimizar depois de concluir.'
Read-Host 'Enter para encerrar'
