# Ensayos en laboratorio del Star Tracker

Esta carpeta reúne los documentos y datos para consultar los KPI, el diseño de experimentos y los protocolos de aceptación del banco óptico G5.

Los PDF de Referencias son los materiales entregados para el DoE y el protocolo FAT. Para la tesis se denomina LAP (protocolo de aceptación en laboratorio) y se adapta la estructura del ejemplo FAT, con objetivo, documentación, condiciones previas, criterios técnicos, aceptación, resultados y acta.

Informes contiene el DoE, la tabla de KPI y un LAP editable para cada indicador. Los límites de éxito son propuestos y están pendientes de confirmación. La matriz factorial de 180 tomas es una propuesta y no fue ejecutada.

Datos conserva los registros de los dos lotes físicos emparejados de 100 poses. El primero usa la versión anterior y obtuvo 79 actitudes válidas. El segundo usa el candidato mejorado y obtuvo 84. La diferencia angular es respecto a la referencia nominal del generador G5. La latencia posterior a la captura excluye adquisición y UART. Los JSONL contienen los datos agregados; las imágenes originales y los archivos individuales permanecen en el equipo de ensayo.

El tiempo de 100 ms mencionado en una consulta experta es un presupuesto preliminar desde la solicitud con cámara configurada hasta salida estable. El criterio propuesto de 5 ms para procesamiento usa una frontera distinta. Ninguno debe presentarse como requisito aprobado sin confirmación.
