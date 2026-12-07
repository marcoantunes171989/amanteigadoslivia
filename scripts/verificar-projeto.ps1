<#
.SYNOPSIS
  Roda o build (checagem de sintaxe) e os testes do projeto.

.DESCRIPTION
  Nao conecta em banco nem publica nada. Mostra o resumo e lista os testes que falharam.
  Observacao: 8 testes antigos (header/footer publico, carrinho e login do admin) ja
  falhavam antes das mudancas de cardapio/horario; compare o numero com esse valor.

.EXAMPLE
  .\scripts\verificar-projeto.ps1
#>
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host ''
Write-Host '== Build (node --check) ==' -ForegroundColor Cyan
npm run build --silent
$build = $LASTEXITCODE
if ($build -eq 0) { Write-Host 'Build OK' -ForegroundColor Green } else { Write-Host "Build falhou (codigo $build)" -ForegroundColor Red }

Write-Host ''
Write-Host '== Testes ==' -ForegroundColor Cyan
$cruz = [string][char]0x2716
$saida = npm test 2>&1 | Out-String
$resumo = $saida -split "`r?`n" | Where-Object { $_ -match '^\S{1,3} (tests|pass|fail) \d' }
$falhas = $saida -split "`r?`n" | Where-Object { $_.StartsWith($cruz) } | Sort-Object -Unique
$resumo | ForEach-Object { Write-Host $_ }
if ($falhas) {
  Write-Host ''
  Write-Host 'Testes com falha:' -ForegroundColor Yellow
  $falhas | ForEach-Object { Write-Host "  $_" }
}
