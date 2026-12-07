<#
.SYNOPSIS
  Aplica as migrations 0013 e 0014 (tema do cardapio, horario e layouts por segmento).

.DESCRIPTION
  Pede a connection string do banco (digitacao oculta), mostra o destino e so altera
  apos voce digitar APLICAR. A connection string vive apenas neste processo: nao e
  gravada em arquivo, historico ou log.

  Use a conexao de um usuario com permissao de ALTER TABLE (ex.: postgres no
  SQL do projeto Supabase HOMOLOG). O usuario de runtime do app pode nao ter.

.PARAMETER Verificar
  Somente lista quais colunas ja existem. Nao altera nada.

.EXAMPLE
  .\scripts\aplicar-migrations-tema.ps1 -Verificar
  .\scripts\aplicar-migrations-tema.ps1
#>
param(
  [switch]$Verificar
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js nao encontrado no PATH.' -ForegroundColor Red
  exit 1
}
if (-not (Test-Path (Join-Path $raiz 'node_modules\pg'))) {
  Write-Host 'Dependencias ausentes. Rodando npm install...'
  npm install
}

Write-Host ''
Write-Host 'AMANTEIGADOS LIVIA - MIGRATIONS 0013 + 0014 (tema do cardapio)' -ForegroundColor Cyan
Write-Host 'Confirme que a connection string e do ambiente HOMOLOG antes de continuar.'
Write-Host ''

$segura = Read-Host 'Connection string do banco (oculta)' -AsSecureString
$ponteiro = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
try {
  $env:MIGRACAO_DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ponteiro)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ponteiro)
}

if ([string]::IsNullOrWhiteSpace($env:MIGRACAO_DATABASE_URL)) {
  Write-Host 'Nada informado. Encerrando.' -ForegroundColor Yellow
  exit 1
}

try {
  $argumentos = @('.\scripts\aplicar-migrations-tema.mjs')
  if ($Verificar) { $argumentos += '--verificar' }
  & node @argumentos
  $codigo = $LASTEXITCODE
} finally {
  Remove-Item Env:\MIGRACAO_DATABASE_URL -ErrorAction SilentlyContinue
}

Write-Host ''
if ($codigo -ne 0) {
  Write-Host "Encerrou com codigo $codigo" -ForegroundColor Red
} else {
  Write-Host 'Concluido.' -ForegroundColor Green
}
exit $codigo
