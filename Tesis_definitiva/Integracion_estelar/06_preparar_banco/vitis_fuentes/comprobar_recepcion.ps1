$ErrorActionPreference = 'Stop'
$lib = Join-Path $PSScriptRoot 'recibir_foto.ps1'
$tokens = $null
$errores = $null
$codigo = [System.Management.Automation.Language.Parser]::ParseFile(
    (Resolve-Path $lib).Path, [ref]$tokens, [ref]$errores)
if ($errores.Count) { throw "El receptor no pasa el análisis sintáctico: $errores" }
foreach ($funcion in $codigo.FindAll({param($n)
    $n -is [System.Management.Automation.Language.FunctionDefinitionAst]
}, $false)) {
    . ([scriptblock]::Create($funcion.Extent.Text))
}
$entrada = [byte[]]::new(77899)
[Text.Encoding]::ASCII.GetBytes('STY1').CopyTo($entrada, 0)
[BitConverter]::GetBytes([uint16]320).CopyTo($entrada, 4)
[BitConverter]::GetBytes([uint16]240).CopyTo($entrada, 6)
[BitConverter]::GetBytes([uint32]76800).CopyTo($entrada, 8)
[Text.Encoding]::ASCII.GetBytes('STC1').CopyTo($entrada, 76813)
$entrada[76817] = 64
[Text.Encoding]::ASCII.GetBytes('STM1').CopyTo($entrada, 77846)
[Text.Encoding]::ASCII.GetBytes('STQ2').CopyTo($entrada, 77872)
$serial = [pscustomobject]@{ Entrada=$entrada; Posicion=0; Llamadas=0 }
$serial | Add-Member -MemberType ScriptMethod -Name Read -Value {
    param([byte[]]$buffer, [int]$offset, [int]$count)
    $this.Llamadas++
    if ($this.Llamadas -eq 3) { throw [System.TimeoutException]::new() }
    $real = [Math]::Min($count, 347)
    [Array]::Copy($this.Entrada, $this.Posicion, $buffer, $offset, $real)
    $this.Posicion += $real
    return $real
}
$datos = [IO.MemoryStream]::new()
$reloj = [Diagnostics.Stopwatch]::StartNew()
Leer-Trama STY1 12 76813
Leer-Trama STC1 8 0
Leer-Trama STM1 4 26
Leer-Trama STQ2 4 27
if ($datos.Length -ne $entrada.Length -or $serial.Posicion -ne $entrada.Length) {
    throw "Longitud incorrecta al recibir la foto sintética: $($datos.Length)"
}
if ([Convert]::ToBase64String($datos.ToArray()) -cne [Convert]::ToBase64String($entrada)) {
    throw 'La secuencia recibida difiere de la fuente.'
}
$datos.Dispose()
'PASS_RECEPCION_SIMULADA 77899 bytes en lecturas parciales y con espera intermedia recuperada'
