param(
    [Parameter(Mandatory)]
    [string]$Puerto,
    [Parameter(Mandatory)]
    [string]$Archivo
)

$ErrorActionPreference = 'Stop'
$destino = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Archivo)
if (Test-Path -LiteralPath $destino) {
    throw "El archivo ya existe: $destino"
}

$serial = [System.IO.Ports.SerialPort]::new($Puerto, 115200, 'None', 8, 'One')
$serial.ReadTimeout = 500
$serial.ReadBufferSize = 131072
$datos = [System.IO.MemoryStream]::new()
$reloj = [System.Diagnostics.Stopwatch]::new()

function Leer-Trama([string]$Firma, [int]$LongitudCabecera, [int]$LongitudTotal) {
    $cabecera = Leer-Bytes $LongitudCabecera
    if ([Text.Encoding]::ASCII.GetString($cabecera, 0, 4) -ne $Firma) {
        throw "Se esperaba la firma $Firma."
    }
    switch ($Firma) {
        'STY1' {
            if ([BitConverter]::ToUInt16($cabecera, 4) -ne 320 -or
                [BitConverter]::ToUInt16($cabecera, 6) -ne 240 -or
                [BitConverter]::ToUInt32($cabecera, 8) -ne 76800) {
                throw 'Dimensiones o carga QVGA inesperadas.'
            }
        }
        'STC1' {
            if ($cabecera[4] -gt 64) { throw 'Cantidad STC1 fuera de rango.' }
            $LongitudTotal = 9 + 16 * $cabecera[4]
        }
    }
    $datos.Write($cabecera, 0, $cabecera.Length)
    $resto = Leer-Bytes ($LongitudTotal - $LongitudCabecera)
    $datos.Write($resto, 0, $resto.Length)
}

function Leer-Bytes([int]$Cantidad) {
    $bloque = [byte[]]::new($Cantidad)
    $posicion = 0
    while ($posicion -lt $Cantidad) {
        if ($reloj.Elapsed.TotalSeconds -ge 40) { throw 'Se agotó el tiempo de recepción UART.' }
        try {
            $posicion += $serial.Read($bloque, $posicion, $Cantidad - $posicion)
        } catch {
            if ($_.Exception.GetBaseException() -isnot [System.TimeoutException]) { throw }
        }
    }
    return ,$bloque
}

try {
    $serial.Open()
    $serial.DiscardInBuffer()
    Write-Host 'UART listo. Pulsa BTN1 una vez.'
    $reloj.Start()
    Leer-Trama STY1 12 76813
    Leer-Trama STC1 8 0
    Leer-Trama STM1 4 26
    Leer-Trama STQ2 4 27

    $flujo = [System.IO.File]::Open($destino, 'CreateNew', 'Write')
    try {
        $datos.WriteTo($flujo)
    } finally {
        $flujo.Dispose()
    }
} finally {
    $serial.Dispose()
    $datos.Dispose()
}

$lector = Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) 'leer_uart.cjs'
node $lector $destino
if ($LASTEXITCODE -ne 0) { throw "La captura guardada no pasó la validación: $destino" }
