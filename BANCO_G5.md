# Banco óptico G5 en Windows

Clona la rama principal, conecta la Arty Z7-10 por USB y abre **BANCO_G5.cmd** en la raíz. El lanzador abre el patrón en el navegador, comprueba el bitstream y los archivos de carga de la campaña final, programa la Arty por JTAG y verifica la respuesta por USB. El archivo incorporado es el de las **216 de 216 respuestas marcadas válidas** en el DOE físico.

La laptop necesita Python 3, XSDB de Vitis, el servidor JTAG de Vivado y el controlador USB Digilent. Se usan las herramientas de la instalación 2025.2 por defecto o las que estén en PATH. La carga es volátil; el lanzador no programa la memoria flash.

Si hay un único puerto COM visible, el programa lo toma automáticamente. Si hay varios, indica el de la Arty cuando se solicite o inicia con `BANCO_G5.cmd --puerto COM5` (sustituye COM5 por el tuyo). Coloca la ventana del patrón a pantalla completa en el Samsung G5. Pulsa **Enter** en la consola para tomar una foto. **C** permite reintentar la carga si conectas la placa después. **A** abre de nuevo el patrón.

Para ver el patrón sin programar nada: `BANCO_G5.cmd --solo-pantalla`. Para entrar al menú sin iniciar la carga: `BANCO_G5.cmd --menu`.

Bitstream: `output/g5_anclaje_interior/tesis_definitiva.bit`. La huella del archivo y la del firmware receptor están en `Documentacion/Ensayos_G5/DoE_02/Resultado_final/metadatos.json`.

Pillow se usa únicamente para la medición automática de las guías de calibración. La captura y exportación PNG funcionan con Python estándar.
