# Resultado final del DoE G5

Campaña física del 6 de diciembre de 2026 con la Arty Z7-10, una OV7670 fija y el patrón concentrado del monitor G5. Se ejecutaron 36 poses en seis rondas, con 216 solicitudes y una toma por ID. La matriz usó pitch −15°, 0° y +15°, yaw −24°, 0° y +24°, y roll 0°, 90°, 180° y 270°. Las 216 solicitudes devolvieron una imagen y una actitud válida al primer disparo.

| Medida | Resultado observado | Criterio |
|---|---:|---:|
| Actitudes válidas | 216/216 (100 %) | ≥ 90 % |
| Error angular frente a la referencia nominal | 0,839° RMSE | ≤ 1,00° |
| Latencia de procesamiento post-BRAM | 4,181 ms de media, 4,503 ms de máximo | ≤ 5,00 ms de máximo observado |

El máximo error angular fue de 1,308° en la corrida R130, cuarta ronda, con pitch de +15° y yaw y roll de 0°. El criterio de exactitud se aplica al RMSE de las 216 tomas.

La adquisición de imagen duró entre 133,28 y 133,30 ms. La latencia post-BRAM suma centroides, identificación y TRIAD a 125 MHz. El bitstream corresponde al diseño de [anclaje interior](../../../../Tesis_definitiva/Integracion_estelar/ANCLAJE_INTERIOR_G5.md), con SHA-256 `d1ee696aaa698d1e4bdace825e4df4852ae2823ecac127f8d475dd7c88da98af`.

[Resumen de la campaña](resumen.json) · [Registro de las 216 corridas](corridas.jsonl) · [Matriz ejecutada](matriz.csv) · [Metadatos](metadatos.json)
