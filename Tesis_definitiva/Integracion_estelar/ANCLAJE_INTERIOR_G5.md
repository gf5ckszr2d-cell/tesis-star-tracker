# Anclaje interior para el Banco G5

En el DoE físico original, C08, C10, C28, C29 y C34 devolvieron cero coincidencias en las seis rondas. La comparación en XSim reprodujo las 30 actitudes inválidas y los tres controles desde sus imágenes Y8. La simulación del identificador y TRIAD reprodujo las 216 corridas al usar los centroides físicos como entradas.

El RTL prioriza el par más separado entre los centroides con un margen de 12 píxeles respecto al borde de la imagen QVGA. Si no hay un par interior, conserva el criterio de máxima separación. Los centroides de borde siguen disponibles para extender una hipótesis. El catálogo, la tolerancia de las cuerdas y el umbral de TRIAD conservan los valores usados en el DoE físico.

Con los 216 conjuntos de centroides, el candidato dio 216 soluciones válidas, 0,772° RMSE nominal y 4,497 ms de procesamiento máximo estimado a 125 MHz. En una imagen física de cada una de las cinco poses, XSim completó la cadena con siete coincidencias y entre 4,002 y 4,312 ms de procesamiento. Estos resultados corresponden a simulación con entradas registradas.

Construcción con Vivado 2025.2 desde una copia del directorio del proyecto:

```powershell
vivado -mode batch -source Tesis_definitiva/Integracion_estelar/construir_banco.tcl -tclargs <proyecto-copiado> <salida>
```

El informe final de timing debe cerrar setup y hold. El lanzador en modo **T** usa el bitstream candidato y conserva los 30 ID en el orden del DoE original. Consulta [el uso del Banco G5](../../Star_Tracker_FPGA/Star_Tracker_Oficial/Generadores/Generador_cielo_G5/DOE_216.md).
