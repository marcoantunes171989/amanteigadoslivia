<#
.SYNOPSIS
  Cadastra a loja de teste "Brasa Burger" (segmento hamburgueria) para validar o layout.

.DESCRIPTION
  Pede a connection string (digitacao oculta), mostra o destino e so grava apos voce
  digitar CADASTRAR. A string vive so neste processo. Idempotente e em transacao.
  Pre-requisito: migrations 0013 a 0016 aplicadas (scripts\aplicar-migrations-tema.ps1).
  Use a conexao do role do app (a mesma que o admin usa para gravar em app.*).
  Rode primeiro no HOMOLOG.

.EXAMPLE
  .\scripts\cadastrar-loja-hamburgueria.ps1
#>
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
Write-Host 'BRASA BURGER - loja de teste (hamburgueria)' -ForegroundColor Cyan
Write-Host 'Confirme que a connection string e do ambiente HOMOLOG antes de continuar.'
Write-Host ''

$segura = Read-Host 'Connection string do banco (oculta)' -AsSecureString
$ponteiro = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
try {
  $env:CADASTRO_DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ponteiro)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ponteiro)
}

if ([string]::IsNullOrWhiteSpace($env:CADASTRO_DATABASE_URL)) {
  Write-Host 'Nada informado. Encerrando.' -ForegroundColor Yellow
  exit 1
}

try {
  & node .\scripts\cadastrar-loja-hamburgueria.mjs
  $codigo = $LASTEXITCODE
} finally {
  Remove-Item Env:\CADASTRO_DATABASE_URL -ErrorAction SilentlyContinue
}

Write-Host ''
if ($codigo -ne 0) { Write-Host "Encerrou com codigo $codigo" -ForegroundColor Red } else { Write-Host 'Concluido.' -ForegroundColor Green }
exit $codigo
