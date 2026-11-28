# Presentación de resultados · Star Tracker FPGA

Presentación científica interactiva de 19 escenas sobre el avance de tesis en Arty Z7-10. Abre [index.html](index.html) en Chrome o Edge. Se puede abrir también desde una copia de la carpeta sin conexión.

## Exposición

- Flechas, Page Up / Page Down, barra inferior o gestos horizontales para navegar. Los presentadores que emiten esas teclas siguen el mismo recorrido.
- `I` abre el índice, `S` muestra las notas de la diapositiva y `F` alterna pantalla completa. `Esc` cierra el cuadro de diálogo o sale de pantalla completa.
- La URL conserva el identificador de cada diapositiva, como `#/resultados` o `#/generador`.
- El enlace **PDF** abre el modo de impresión. Desde el navegador, usa **Imprimir → Guardar como PDF**, en horizontal y con gráficos de fondo. La salida impresa toma la vista inicial de cada escena y muestra los fragmentos.
- En un equipo con pantalla estrecha, la vista normal apila el contenido. El modo de exposición mantiene el lienzo panorámico.

## Fuentes y actualización

La exposición presenta el ensayo físico de 100 poses, el DoE-02 provisional de 216 peticiones, los criterios de los tres LAP y el reporte temporal de Vivado.

| Evidencia | Ubicación de origen |
|---|---|
| Diseño experimental, KPI, LAP y registros del ensayo | [Documentacion/Ensayos_G5](https://github.com/gf5ckszr2d-cell/tesis-star-tracker/tree/b8a361d/Documentacion/Ensayos_G5) |
| RTL integrado y paquetes de catálogo | `Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.srcs/sources_1/` |
| Recursos de la revisión mejorada | `Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.runs/impl_1/design_1_wrapper_utilization_placed.rpt` · utilización del diseño colocado |
| Timing posruteo | `output/g5_mejora_lote100/timing.rpt` |
| Repetición de cinco imágenes en XSim | `output/xsim_repetibilidad_g5/resumen.json` y `repetir.log` |
| Imagen, asociaciones, cuaternión y geometría del ejemplo | `output/Captura_G5_20261126_183826_322452/foto.png` y `resultado.json` |
| Generador concentrado y geometría | `Star_Tracker_FPGA/Star_Tracker_Oficial/Generadores/Generador_cielo_G5/` |

Con los archivos originales disponibles, ejecuta `python Presentacion_resultados/scripts/actualizar_datos.py` desde la raíz del repositorio con Python 3.10+ y Pillow. El script comprueba los contadores y las escalas del RTL, conserva la huella SHA-256 del registro, calcula las métricas y copia la LUT de 512 entradas usada en la demostración interactiva.

Los cuatro archivos de `vendor/g5/` conservan los algoritmos del repositorio. La vista del generador usa la geometría registrada de 190 mm, con focales de 548,4 px y 555,5 px. La diapositiva de geometría reproduce los cálculos de centrado, escala y normalización Q15 sobre los centroides de la toma 01.

## Videos

1. Copia cada clip autorizado a `videos/`. Usa un nombre sencillo como `adquisicion.mp4`, con video H.264/AAC para reproducción amplia.
2. En `videos/clips.js`, escribe la ruta relativa con comillas dobles, por ejemplo `src: "videos/adquisicion.mp4"`. Cuatro capítulos se abren sobre «Toma de prueba» y el video del transportador se abre sobre «Patrón del entorno G5». Si la ruta está vacía, se muestra «Video por incorporar».
3. En `notes`, añade anotaciones con segundos de inicio, como `[{ at: 8.5, text: "Cuadro Y8 completo recibido" }]`. El reproductor muestra la última marca alcanzada y ofrece los controles nativos.
4. Prueba el archivo localmente y actualiza `main`. El empaquetador solo incluye los clips declarados en ese manifiesto.

## GitHub Pages

El [workflow](../.github/workflows/presentacion-resultados.yml) se ejecuta cuando cambia la presentación en `main`. Genera un artefacto mediante una lista explícita de archivos. Publica HTML, estilos, scripts de visualización, datos derivados, imagen de ejemplo, dependencias locales y clips declarados. La documentación de trabajo, los registros originales, los reportes y proyectos Vivado quedan fuera del artefacto.

Para habilitar el sitio en una copia nueva, abre **Settings → Pages → Build and deployment → Source → GitHub Actions**. Ejecuta **Actions → Publicar presentación Star Tracker → Run workflow** en `main` y comprueba el enlace del entorno `github-pages`. En **Settings → Pages**, activa **Enforce HTTPS** si la opción está disponible. [Configuración de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

El archivo de entrada funciona tanto en la raíz de un sitio como bajo `/tesis-star-tracker/`. Las dependencias incluidas son Reveal.js, KaTeX, D3, Inter y JetBrains Mono.

El [storyboard](Storyboard.md) registra la secuencia y las decisiones visuales.
