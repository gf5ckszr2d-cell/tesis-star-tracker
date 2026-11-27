# Diseño de experimentos y protocolos de aceptación en laboratorio — Star Tracker FPGA

**Estado.** Propuesta v0.1 para revisar antes del ensayo de aceptación.  
**Banco.** Arty Z7-10, OV7670, monitor G5 y patrón estelar sintético.  
**Alcance.** Desempeño del prototipo frente a la referencia angular nominal del generador en laboratorio.

## Tabla de KPI de éxito

Los códigos de exigencia corresponden al Capítulo 1 del borrador actual. El Capítulo 3 explica cómo se verifican. Los valores de éxito de esta tabla son propuestas de aceptación y deben fijarse antes de la corrida confirmatoria.

| KPI | Exigencia | Sensor o sistema del que depende | Criterio | Valor de éxito propuesto | Protocolo |
|---|---|---|---|---|---|
| K1. Exactitud de actitud | RF-06, EF-06 | G5 y referencia XYZ, OV7670 y FPGA con TRIAD | RMSE global de la diferencia angular entre el cuaternión válido de la FPGA y el cuaternión nominal de la pose, en el mismo marco | RMSE ≤ 1,00° en las tomas válidas del lote. Informar tamaño de muestra y poses sin actitud | LAP-01 |
| K2. Tasa de actitudes válidas | RF-01, RF-05, RF-06 | OV7670, identificador geométrico y TRIAD | Peticiones con cuaternión marcado válido ÷ peticiones ejecutadas × 100 | ≥ 80 % global (144 de 180). Informar además éxitos por pose, de 0 a 5 | LAP-02 |
| K3. Latencia de procesamiento | RF-07, EF-05 | Contadores de la FPGA a 125 MHz | Desde imagen completa disponible hasta resultado de TRIAD válido o inválido. Suma de ciclos de centroides, identificación y TRIAD | ≤ 5,00 ms en cada corrida con imagen y resultado temporal verificable. Informar cobertura temporal sobre 180 | LAP-03 |

K2 mide la disponibilidad de una solución marcada válida por la FPGA. K1 mide su concordancia con la referencia. El piso de K2 evita evaluar el conjunto únicamente por el error de las tomas que lograron solución. La integridad de adquisición, los centroides, las asociaciones, la utilización de recursos y el cierre de timing se conservan como evidencias de diagnóstico y de implementación.

## DoE-01 — Efecto de la orientación sobre el desempeño

**Objetivo.** Medir cómo varían la exactitud, la tasa de soluciones válidas y la latencia posterior a la captura al cambiar la orientación de la escena.

| Factor | Definición en el generador | Niveles propuestos |
|---|---|---|
| A | X, pitch | −15°, 0°, +15° |
| B | Y, yaw | −24°, 0°, +24° |
| C | Z, roll | 0°, 90°, 180°, 270° |

**Diseño factorial completo.** 3 × 3 × 4 = 36 combinaciones. Cinco rondas, cada una con las 36 combinaciones en orden aleatorio reproducible, dan **180 peticiones físicas**. Una petición es una captura nueva del sistema. Cada ronda aporta una réplica por condición. Los cuatro niveles de Z cubren cuadrantes sin duplicar 0° con 360°. El diseño incluye la pose (0°, 0°, 0°). Las cinco rondas dan una primera estimación de variación dentro de cada condición. Por pose, la tasa se reporta como conteo de 0 a 5 debido al tamaño de muestra.

**Preparación.** Congelar el bitstream, reloj, versión del generador, patrón y catálogo, umbrales, resolución QVGA, configuración de cámara, soporte, distancia medida, encuadre, brillo del monitor e iluminación. Verificar que las 36 poses se confirmen en el generador con la configuración elegida. Guardar la matriz, la semilla y el orden antes de disparar. Anotar fecha, operador y cualquier variación entre rondas. Usar como referencia el giro que el generador confirmó al momento de la captura, bajo la convención X–pitch, Y–yaw y Z–roll.

**Ejecución.** Aplicar pose, confirmar el giro, respetar el tiempo de estabilización definido en la preparación y disparar una vez. Registrar la petición aunque no llegue imagen o actitud. Una repetición investigativa extra se identifica aparte y no sustituye una fila del ensayo. Conservar PNG, JSONL del lote y los archivos de resultado.

**Análisis.** Resumir K1, K2 y K3 por pose, ronda y nivel de cada eje. Considerar Z como factor categórico circular. Acompañar la tasa de éxito con su conteo y un intervalo de confianza que tenga en cuenta las réplicas por pose si se utiliza para inferencia. Para tiempo, reportar media, desviación muestral, mínimo, máximo y distribución. Para error, reportar RMSE, máximo y número de actitudes válidas. El máximo observado del tiempo es un resultado experimental. Una cota garantizada requiere análisis de peor caso del RTL.

## Formato común de registro

| ID de corrida | Ronda | X ° | Y ° | Z ° | Imagen/archivo | Centroides | Coincidencias | Actitud válida | q ref. | q FPGA | Error ° | Ciclos centroides | Ciclos ID | Ciclos TRIAD | Estado o incidencia |
|---|---:|---:|---:|---:|---|---:|---:|---|---|---|---:|---:|---:|---:|---|
| | | | | | | | | | | | | | | | |

Estados a registrar según la evidencia: solución válida, sin coincidencias suficientes, actitud rechazada tras identificar, sin imagen, sin respuesta o incidente de ejecución. Mantener un único ID entre foto, reporte y los tres protocolos.

## Línea base del piloto

En el lote mejorado de 100 poses hubo 84 actitudes válidas y 100 imágenes. Las 84 válidas tuvieron un RMSE de aproximadamente 0,850° frente al generador. La latencia de procesamiento sobre las 100 fue de 4,215 ms de media, 0,228 ms de desviación estándar muestral y 3,644–4,689 ms de rango observado. Ese lote se usó para preparar la validación. La aceptación formal corresponde a la matriz nueva, con el criterio previamente fijado.

## Referencias de trabajo

- Metodología de Experimentación DoE, material de Proyecto de Tesis II. Objetivo, factores, niveles, diseño, réplicas, aleatorización y análisis.
- Protocolo para Ensayos FAT, material de Proyecto de Tesis II. Se adapta al laboratorio su estructura de preparación, procedimiento, criterio, resultados y aprobación.
- Tabla de KPI de la fotografía adjunta. Se adopta la relación entre la exigencia, el sistema, el criterio y el valor de éxito.
- Borrador de tesis, capítulos 1 y 3. Códigos de requerimientos y relación con evidencia.
- Registro piloto: output/Lote_G5_100_20261126_183816_142016.jsonl.
