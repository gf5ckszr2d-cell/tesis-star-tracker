# Tesis: Star Tracker en FPGA

## Alcance y estado actual

La tesis desarrolla una arquitectura FPGA integrada para determinar la actitud a partir de una escena estelar sintética. La plataforma de trabajo y de ensayo es **Arty Z7-10 con cámara OV7670**, con RTL en VHDL y simulación en Vivado/XSim. Los desarrollos para Nexys A7-100T se conservan como antecedentes.

La arquitectura captura una imagen QVGA de 320 × 240 píxeles, la almacena en BRAM y calcula los centroides. Después identifica las fuentes mediante pares geométricos de una memoria de referencia y estima la actitud con TRIAD. El sistema transmite la imagen, los resultados y los tiempos por UART.

## Patrón estelar y banco óptico

El banco utiliza un **patrón sintético fijo de 48 fuentes**, generado mediante una distribución pseudoaleatoria reproducible con semilla 530. La ROM de estrellas y la ROM de pares corresponden a este patrón de referencia. La cámara y el monitor permanecen fijos; el generador cambia digitalmente la orientación de la escena.

El modelo concentrado usa una distancia aproximada de 190 mm y focales de 548,4 y 555,5 píxeles. Para una imagen de 320 píxeles, la primera corresponde a un campo horizontal modelado de aproximadamente **32,5°**, calculado como 2 arctan(320 / (2 × 548,4)). Este valor es una estimación del banco y queda pendiente de caracterización óptica independiente.

[Generador del patrón](Star_Tracker_FPGA/Star_Tracker_Oficial/Generadores/Generador_cielo_G5/patron_sintetico.html)

## Evidencia experimental

Dos lotes físicos emparejados de 100 orientaciones obtuvieron 79 y 84 actitudes válidas antes y después de ajustar la tolerancia de pares y la validación de TRIAD, respectivamente. En el segundo lote el error angular RMS fue de aproximadamente 0,850° entre las 84 actitudes válidas, frente a la referencia nominal del generador. La latencia de centroides, identificación y TRIAD tuvo una media de 4,215 ms y un máximo observado de 4,689 ms; estas cifras excluyen adquisición y UART. Los resultados son experimentales y no una cota garantizada.

El candidato cerró timing a 125 MHz con setup +0,011 ns y hold +0,031 ns. Los indicadores, el diseño de experimentos y los protocolos de aceptación en laboratorio se reúnen en [Ensayos G5](Documentacion/Ensayos_G5/README.md); los criterios y la matriz factorial propuesta están pendientes de confirmación.

Proyecto integrado de Vivado: [Tesis_definitiva.xpr](Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.xpr). Los proyectos restantes registran desarrollos anteriores.
| Carpeta | Contenido |
|---|---|
| [Star_Tracker_FPGA](Star_Tracker_FPGA/README.md) | hardware, generadores y pruebas auxiliares |
| [Hito_1](Star_Tracker_FPGA/Hito_1/ORIGEN.md) | captura historica Nexys QQVGA, STY1 y bitstreams preservados |
| [Star_Tracker_Oficial](Star_Tracker_FPGA/Star_Tracker_Oficial/README.md) | flujo parametrizado hasta cuaternion |
| [Inventor](Inventor/) | modelos editables de camara y soporte |
| [Documentacion](Documentacion/README.md) | manuscrito, planos, informes, fuentes y reservas |
| [Metodo de trabajo](Documentacion/Tecnica/METODOLOGIA.md) | pasos, datos, ecuaciones y criterios de validacion |

Los proyectos históricos y sus pruebas se conservan como antecedentes.