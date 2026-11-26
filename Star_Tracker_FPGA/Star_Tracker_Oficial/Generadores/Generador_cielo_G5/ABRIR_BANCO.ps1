param([switch]$Estado, [switch]$SinAbrir)

$ErrorActionPreference = 'Stop'
$archivoBanco = Join-Path $PSScriptRoot 'banco_local.py'
$pythonBanco = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
$argumentosBanco = @('-B', $archivoBanco)
if ($Estado) { $argumentosBanco += '--estado' }
elseif (-not $SinAbrir) { $argumentosBanco += '--abrir' }

if (Test-Path -LiteralPath $pythonBanco) {
    & $pythonBanco @argumentosBanco
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3 @argumentosBanco
} else {
    & python @argumentosBanco
}
exit $LASTEXITCODE
