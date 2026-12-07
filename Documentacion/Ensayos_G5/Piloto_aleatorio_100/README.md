# Piloto G5 de 100 poses aleatorias

Piloto físico del 6 de diciembre de 2026 con la Arty Z7-10, la OV7670 y el bitstream definitivo de anclaje interior. Se ejecutó una solicitud por cada una de las 100 poses aleatorias, en el orden del plan con semilla **2764573266**. Los rangos usados fueron pitch de −15° a +15°, yaw de −24° a +24° y roll de 0° a 359,99°.

| Indicador | Resultado |
|---|---:|
| Actitudes válidas | 99/100 (99 %) |
| Error angular nominal | 0,840° RMSE entre las 99 válidas, máximo 1,385° |
| Procesamiento post-BRAM | 4,179 ms de media, máximo 4,559 ms |

Las 100 solicitudes devolvieron imagen y tiempos. En [P052](P052/foto.png), con pitch −13,30°, yaw −1,28° y roll 49,12°, se detectaron nueve centroides y se obtuvieron cero coincidencias. La FPGA registró la actitud como inválida.

Este piloto complementa el [DoE final de 216 solicitudes](../DoE_02/Resultado_final/README.md). Cada carpeta `P001` a `P100` contiene la imagen original de 320 × 240 y la respuesta completa de la FPGA.

[Resumen](resumen.json) · [Registro de tomas](corridas.jsonl) · [Plan de poses](plan.jsonl) · [Metadatos del ensayo](metadatos.json)
