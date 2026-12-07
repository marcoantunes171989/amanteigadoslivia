# fix-encoding-run.ps1
# Orquestrador do microgate de correcao (13 campos). Nao contem senha.
# Ordem: validar ambiente -> node --check -> DPAPI em memoria -> node -> limpar -> devolver exit code.
# Uso: powershell -NoProfile -File .\fix-encoding-run.ps1   (sem -ExecutionPolicy Bypass)

$ErrorActionPreference = 'Stop'

$ProjectRoot    = 'C:\AmanteigadosLivia\dev'
$ExpectedBranch = 'dev/backend-admin-local'
$ExpectedHead   = '8794ffe329234770e96d9a8f49c95f9dd2549627'
$ExpectedSha    = '47AAAC1F2F129742021E50CE92EEAAEB3D8CCA03C30C90124E82667683325805'
$ScriptRel      = '.\scratchpad\fix-encoding-13.mjs'
$ScriptFull     = Join-Path $ProjectRoot 'scratchpad\fix-encoding-13.mjs'
$DpapiPath      = Join-Path $env:LOCALAPPDATA 'AmanteigadosLivia\dev\db-password.dpapi'

function Stop-Blocked([string]$Reason, [int]$Code) {
    Write-Output 'STATUS: BLOCKED'
    Write-Output "REASON: $Reason"
    exit $Code
}

# 1. Projeto
if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) { Stop-Blocked 'raiz do projeto ausente' 2 }
Set-Location -LiteralPath $ProjectRoot

# 2-4. Branch, HEAD, hash de styles.css
$branch = (& git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne $ExpectedBranch) { Stop-Blocked "branch inesperada: $branch" 2 }

$head = (& git rev-parse HEAD).Trim()
if ($head -ne $ExpectedHead) { Stop-Blocked "HEAD inesperado: $head" 2 }

$stylesSha = (Get-FileHash -LiteralPath (Join-Path $ProjectRoot 'styles.css') -Algorithm SHA256).Hash
if ($stylesSha -ne $ExpectedSha) { Stop-Blocked 'hash de styles.css divergente' 2 }

# 5. Senha por variavel legada proibida
if (Test-Path env:PGPASSWORD) { Stop-Blocked 'PGPASSWORD presente no ambiente' 2 }

# 6. Script presente
if (-not (Test-Path -LiteralPath $ScriptFull -PathType Leaf)) { Stop-Blocked 'fix-encoding-13.mjs ausente' 2 }

# 7. Sintaxe ANTES de qualquer decriptacao
& node --check $ScriptFull
if ($LASTEXITCODE -ne 0) { Stop-Blocked 'node --check falhou (credencial nao decriptada)' 2 }

# 8. Arquivo DPAPI presente
if (-not (Test-Path -LiteralPath $DpapiPath -PathType Leaf)) { Stop-Blocked 'arquivo DPAPI ausente' 2 }

# 9-14. Decriptacao em memoria, execucao, limpeza
$code      = 3
$secure    = $null
$bstr      = [IntPtr]::Zero
$protected = $null

try {
    # ConvertTo-SecureString sem -Key usa DPAPI CurrentUser
    $protected = (Get-Content -LiteralPath $DpapiPath -Raw).Trim()
    $secure    = ConvertTo-SecureString -String $protected
    $bstr      = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $env:DATABASE_PASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)

    & node $ScriptRel
    $code = $LASTEXITCODE
}
catch {
    # Mensagem generica: nao expor conteudo de erro que possa conter credencial
    Write-Output 'STATUS: BLOCKED'
    Write-Output 'REASON: falha ao preparar credencial (detalhes omitidos)'
    $code = 3
}
finally {
    if (Test-Path env:DATABASE_PASSWORD) { Remove-Item env:DATABASE_PASSWORD -ErrorAction SilentlyContinue }
    if ($bstr -ne [IntPtr]::Zero) { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    if ($null -ne $secure) { $secure.Dispose() }
    $protected = $null
    $secure    = $null
    $bstr      = [IntPtr]::Zero
}

# 16. Mesmo exit code do node
exit $code
