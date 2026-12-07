set carpeta [file normalize [lindex $argv 0]]
set salida [file normalize [lindex $argv 1]]
file mkdir $salida

if {[info exists ::env(APPDATA)]} {
    set placas [file join $::env(APPDATA) Xilinx Vivado 2025.2 xhub board_store xilinx_board_store]
    if {[file isdirectory $placas]} {set_param board.repoPaths [list $placas]}
}

open_project [file join $carpeta Tesis_definitiva.xpr]
if {[get_files -quiet observador_adquisicion.vhd] eq ""} {
    add_files -norecurse [file join $carpeta Tesis_definitiva.srcs sources_1 new observador_adquisicion.vhd]
}
update_compile_order -fileset sources_1
set bd [get_files design_1.bd]
if {![can_resolve_reference top_star_tracker]} {error "Vivado no encuentra la entidad top_star_tracker"}
open_bd_design $bd
if {[get_bd_cells -quiet disparo_pc_o_boton] eq ""} {
    file copy -force $bd [file join $salida design_1_antes_disparo.bd]
    set ps [get_bd_cells processing_system7_0]
    set_property -dict [list CONFIG.PCW_GPIO_EMIO_GPIO_ENABLE {1} CONFIG.PCW_GPIO_EMIO_GPIO_IO {1} CONFIG.PCW_GPIO_EMIO_GPIO_WIDTH {1}] $ps
    set inicio [get_bd_pins top_star_tracker_0/start]
    disconnect_bd_net [get_bd_nets -of_objects $inicio] $inicio
    set o [create_bd_cell -type ip -vlnv xilinx.com:ip:util_vector_logic:2.0 disparo_pc_o_boton]
    set_property -dict [list CONFIG.C_SIZE {1} CONFIG.C_OPERATION {or}] $o
    connect_bd_net [get_bd_ports start] [get_bd_pins disparo_pc_o_boton/Op1]
    connect_bd_net [get_bd_pins processing_system7_0/GPIO_O] [get_bd_pins disparo_pc_o_boton/Op2]
    connect_bd_net [get_bd_pins disparo_pc_o_boton/Res] $inicio
    if {[get_property CONFIG.CONST_VAL [get_bd_cells xlconstant_1]] != 0} {error "xlconstant_1 debe ser cero"}
    connect_bd_net [get_bd_pins xlconstant_1/dout] [get_bd_pins processing_system7_0/GPIO_I]
}
if {[get_bd_cells -quiet observador_adquisicion_0] eq ""} {
    set ps [get_bd_cells processing_system7_0]
    set entrada_gpio [get_bd_pins processing_system7_0/GPIO_I]
    set entrada_or [get_bd_pins disparo_pc_o_boton/Op2]
    disconnect_bd_net [get_bd_nets -of_objects $entrada_gpio] $entrada_gpio
    disconnect_bd_net [get_bd_nets -of_objects $entrada_or] $entrada_or
    set_property CONFIG.PCW_GPIO_EMIO_GPIO_WIDTH {5} $ps
    set pulso [create_bd_cell -type ip -vlnv xilinx.com:ip:xlslice:1.0 pulso_disparo]
    set_property -dict [list CONFIG.DIN_WIDTH {5} CONFIG.DIN_FROM {0} CONFIG.DIN_TO {0}] $pulso
    connect_bd_net [get_bd_pins processing_system7_0/GPIO_O] [get_bd_pins pulso_disparo/Din]
    connect_bd_net [get_bd_pins pulso_disparo/Dout] $entrada_or
    set observador [create_bd_cell -type module -reference observador_adquisicion observador_adquisicion_0]
    foreach {origen destino} {
        processing_system7_0/FCLK_CLK0 clk
        rst_ps7_0_100M/peripheral_reset reset
        disparo_pc_o_boton/Res start
        top_star_tracker_0/busy configurando
        top_star_tracker_0/done configurada
        top_star_tracker_0/error error_configuracion
        top_star_tracker_0/reloj_listo reloj_listo
    } {
        connect_bd_net [get_bd_pins $origen] [get_bd_pins observador_adquisicion_0/$destino]
    }
    connect_bd_net [get_bd_pins observador_adquisicion_0/diagnostico] [get_bd_pins processing_system7_0/GPIO_I]
}
set_property CONFIG.PCW_GPIO_EMIO_GPIO_WIDTH {5} [get_bd_cells processing_system7_0]
validate_bd_design
save_bd_design
generate_target all $bd
set envoltorio [file join $carpeta Tesis_definitiva.gen sources_1 bd design_1 hdl design_1_wrapper.vhd]
if {![file isfile $envoltorio]} {error "No se generó el envoltorio design_1_wrapper.vhd"}
if {[get_files -quiet design_1_wrapper.vhd] eq ""} {add_files -norecurse $envoltorio}
set_property top design_1_wrapper [get_filesets sources_1]
report_ip_status -file [file join $salida estado_ip.rpt]
update_compile_order -fileset sources_1

set sintesis [get_runs synth_1]
set implementacion [get_runs impl_1]
config_ip_cache -disable_cache
set sintesis_bloque [get_runs -quiet design_1_top_star_tracker_0_0_synth_1]
if {[llength $sintesis_bloque] != 1} {error "Falta la síntesis del bloque de captura"}
reset_run $sintesis_bloque
launch_runs $sintesis_bloque -jobs 8
wait_on_run $sintesis_bloque
if {![string match "*Complete*" [get_property STATUS $sintesis_bloque]]} {error "Falló la síntesis del bloque de captura"}
set_property STEPS.POST_ROUTE_PHYS_OPT_DESIGN.IS_ENABLED true $implementacion
set_property STEPS.POST_ROUTE_PHYS_OPT_DESIGN.ARGS.DIRECTIVE AggressiveExplore $implementacion
reset_run $sintesis
launch_runs $sintesis -jobs 8
wait_on_run $sintesis
if {![string match "*Complete*" [get_property STATUS $sintesis]]} {
    error "Síntesis incompleta: [get_property STATUS $sintesis]"
}
launch_runs $implementacion -to_step {phys_opt_design (Post-Route)} -jobs 8
wait_on_run $implementacion
if {![string match "*Complete*" [get_property STATUS $implementacion]]} {
    error "Implementación incompleta: [get_property STATUS $implementacion]"
}

set dir_corrida [get_property DIRECTORY $implementacion]
set informe_ruteado [file join $dir_corrida design_1_wrapper_timing_summary_routed.rpt]
if {[file isfile $informe_ruteado]} {
    file copy -force $informe_ruteado [file join $salida timing_antes_posruteo.rpt]
}

open_run $implementacion
report_timing_summary -report_unconstrained -file [file join $salida timing.rpt]
report_route_status -file [file join $salida rutas.rpt]
report_drc -file [file join $salida drc.rpt]
set setup [get_property SLACK [lindex [get_timing_paths -delay_type max -max_paths 1] 0]]
set hold [get_property SLACK [lindex [get_timing_paths -delay_type min -max_paths 1] 0]]
puts "BANCO_TIMING setup=$setup hold=$hold"
if {$setup < 0 || $hold < 0} {error "Margen negativo. Revisar timing.rpt."}
close_design

launch_runs $implementacion -to_step write_bitstream -jobs 4
wait_on_run $implementacion
if {![string match "*write_bitstream Complete*" [get_property STATUS $implementacion]]} {
    error "Bitstream incompleto: [get_property STATUS $implementacion]"
}
file copy -force [file join $dir_corrida design_1_wrapper.bit] [file join $salida tesis_definitiva.bit]
open_run $implementacion
write_hw_platform -fixed -include_bit -force -file [file join $salida tesis_definitiva.xsa]
close_project
puts "PASS_BIT_XSA_TESIS_DEFINITIVA"
