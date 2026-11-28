# Presentación de resultados · Star Tracker FPGA

Presentación científica estática de 18 escenas sobre el avance de tesis en Arty Z7-10. Abre [index.html](index.html) en Chrome o Edge. Se puede abrir también desde una copia de la carpeta sin conexión.

## Exposición

- Flechas, Page Up / Page Down, barra inferior o gestos horizontales para navegar. Los presentadores que emiten esas teclas siguen el mismo recorrido.
- `I` abre el índice, `S` muestra las notas de la diapositiva y `F` alterna pantalla completa. `Esc` cierra el cuadro de diálogo o sale de pantalla completa.
- La URL conserva el identificador de cada diapositiva, como `#/resultados` o `#/generador`.
- El enlace **PDF** abre el modo de impresión. Desde el navegador, usa **Imprimir → Guardar como PDF**, en horizontal y con gráficos de fondo. La salida impresa toma la vista inicial de cada escena y muestra los fragmentos.
- En un equipo con pantalla estrecha, la vista normal apila el contenido. El modo de exposición mantiene el lienzo panorámico.

## Fuentes y actualización

El comparativo físico de dos versiones en 100 poses emparejadas es la evidencia experimental ejecutada. El factorial de 180 peticiones queda como propuesta. Los tres LAP siguen la estructura del ejemplo FAT y sus criterios de éxito se mantienen como propuestos. El reporte temporal de Vivado, las 25 repeticiones XSim y las adquisiciones ópticas se identifican por separado.

| Evidencia | Ubicación de origen |
|---|---|
| Diseño de experimentos, KPI, LAP y registros de ambos lotes | [Documentacion/Ensayos_G5](https://github.com/gf5ckszr2d-cell/tesis-star-tracker/tree/b8a361d/Documentacion/Ensayos_G5) |
| RTL integrado y paquetes de catálogo | `Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.srcs/sources_1/` |
| Recursos de la revisión mejorada | `Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.runs/impl_1/design_1_wrapper_utilization_placed.rpt` · utilización del diseño colocado |
| Margen antes y después de optimización física | `output/g5_mejora_lote100/timing_antes_posruteo.rpt` y `timing.rpt` |
| Repetición de cinco imágenes en XSim | `output/xsim_repetibilidad_g5/resumen.json` y `repetir.log` |
| Imagen, asociaciones, cuaternión y geometría del ejemplo | `output/Captura_G5_20261126_183826_322452/foto.png` y `resultado.json` |
| Generador concentrado y geometría | `Star_Tracker_FPGA/Star_Tracker_Oficial/Generadores/Generador_cielo_G5/` |

Con los archivos originales disponibles, ejecuta desde la raíz del repositorio `python Presentacion_resultados/scripts/actualizar_datos.py` con Python 3.10+ y Pillow. El script comprueba el emparejamiento y los contadores. Calcula el RMSE a partir de los errores angulares registrados y deriva estadísticas de los ciclos STQ3 a 125 MHz. Actualiza el subconjunto público de datos y la imagen de ejemplo. Conserva las huellas SHA-256 de los JSONL. Si cambia el candidato, revisa en el script la selección de archivos y en `slides/contenido.js` las afirmaciones y versiones que los acompañan.

Los cuatro archivos de `vendor/g5/` son copias de los algoritmos del repositorio. La interfaz del generador aplica las mismas proyecciones, corrección del centro, raster y muestreo de la versión del piloto. La distancia nominal de 250 mm y la geometría de 190 mm registrada por el modelo se representan por separado.

## Videos

1. Copia cada clip autorizado a `videos/`. Usa un nombre sencillo como `adquisicion.mp4`, con video H.264/AAC para reproducción amplia.
2. En `videos/clips.js`, escribe la ruta relativa con comillas dobles, por ejemplo `src: "videos/adquisicion.mp4"`. Una cadena vacía mantiene el capítulo pendiente. Conserva las cuatro entradas.
3. En `notes`, añade anotaciones con segundos de inicio, como `[{ at: 8.5, text: "Cuadro Y8 completo recibido" }]`. El reproductor muestra la última marca alcanzada y ofrece los controles nativos.
4. Prueba el archivo localmente y actualiza `main`. El empaquetador solo incluye los clips declarados en ese manifiesto.

## GitHub Pages

El [workflow](../.github/workflows/presentacion-resultados.yml) se ejecuta cuando cambia la presentación en `main`. Genera un artefacto mediante una lista explícita de archivos. Publica HTML, estilos, scripts de visualización, datos derivados, imagen de ejemplo, dependencias locales y clips declarados. La documentación de trabajo, los registros originales, los reportes y proyectos Vivado quedan fuera del artefacto.

Para habilitar el sitio en una copia nueva, abre **Settings → Pages → Build and deployment → Source → GitHub Actions**. Ejecuta **Actions → Publicar presentación Star Tracker → Run workflow** en `main` y comprueba el enlace del entorno `github-pages`. En **Settings → Pages**, activa **Enforce HTTPS** si la opción está disponible. [Configuración de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

El archivo de entrada funciona tanto en la raíz de un sitio como bajo `/tesis-star-tracker/`. Las dependencias incluidas son Reveal.js, KaTeX, D3, Inter y JetBrains Mono.

El [storyboard](Storyboard.md) registra la secuencia y las decisiones visuales.
