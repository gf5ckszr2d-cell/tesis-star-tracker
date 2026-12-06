set base [file dirname [file dirname [file normalize [info script]]]]
set revision [file join $base disparo_pc]
set bit [file join $revision hardware tesis_definitiva.bit]
if {$argc == 1} {
    set bit [file normalize [lindex $argv 0]]
}
set elf [file join $revision entrega receptor_tesis_banco.elf]
set inicio [file join $revision entrega ps7_init.tcl]
foreach archivo [list $bit $elf $inicio] {
    if {![file isfile $archivo]} {error "Falta $archivo"}
}
connect -url tcp:127.0.0.1:3121
set cadena [jtag targets]
if {[regexp -all -nocase {xc7z010} $cadena] != 1 ||
    [regexp -all -nocase {Digilent Arty Z7} $cadena] != 1} {
    error "Se esperaba una sola Digilent Arty Z7-10 en JTAG"
}
targets -set -filter {name =~ "APU"}
rst -system
after 1000
targets -set -filter {name =~ "ARM*#0"}
source $inicio
ps7_init
fpga -file $bit
ps7_post_config
dow $elf
con
puts "PASS_CARGA_DISPARO_PC"
disconnect
exit 0
