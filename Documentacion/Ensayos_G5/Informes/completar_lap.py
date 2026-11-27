import argparse
import json
from math import sqrt
from pathlib import Path
from statistics import mean, stdev

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


CARPETA = Path(__file__).resolve().parent
LOTE_PILOTO = CARPETA.parent / "Lote_G5_100_20261126_183816_142016.jsonl"
RELOJ_KHZ = 125_000


def numero(valor, decimales=3):
    return f"{valor:.{decimales}f}".replace(".", ",")


def leer_registro(ruta):
    with ruta.open(encoding="utf-8-sig") as archivo:
        filas = [json.loads(linea) for linea in archivo if linea.strip()]
    if not filas:
        raise ValueError("El registro está vacío.")
    if any(not fila.get("n") and "error" not in fila for fila in filas):
        raise ValueError("El registro contiene filas sin resultado ni incidencia.")
    return filas


def documento(titulo, requisito, lote, n, piloto):
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin = sec.bottom_margin = Cm(2.3)
    sec.left_margin = sec.right_margin = Cm(2.5)
    for nombre, tam in (("Normal", 11), ("Title", 19), ("Heading 1", 12)):
        estilo = doc.styles[nombre]
        estilo.font.name, estilo.font.size = "Arial", Pt(tam)
        estilo.font.color.rgb = RGBColor(0, 0, 0)
        propiedades = estilo.element.get_or_add_pPr()
        borde = propiedades.find(qn("w:pBdr"))
        if borde is not None:
            propiedades.remove(borde)
    doc.styles["Normal"].paragraph_format.space_after = Pt(6)
    doc.styles["Normal"].paragraph_format.line_spacing = 1.12
    doc.styles["Heading 1"].paragraph_format.space_before = Pt(11)
    doc.styles["Heading 1"].paragraph_format.space_after = Pt(4)
    titulo_p = doc.add_paragraph(titulo, "Title")
    bordes = OxmlElement("w:pBdr")
    for lado in ("top", "left", "bottom", "right", "between", "bar"):
        borde = OxmlElement(f"w:{lado}")
        borde.set(qn("w:val"), "nil")
        bordes.append(borde)
    titulo_p._p.get_or_add_pPr().append(bordes)
    doc.add_paragraph("Protocolo de aceptación en laboratorio")
    doc.add_paragraph(f"Banco óptico G5 · Star Tracker FPGA · {requisito}")
    tipo = "Piloto físico del 26 de noviembre de 2026" if piloto else "Lote registrado por el banco"
    doc.add_paragraph(f"{tipo} · {n} registros\nArchivo de datos: {lote.name}")
    return doc


def seccion(doc, titulo, texto):
    doc.add_heading(titulo, level=1)
    doc.add_paragraph(texto)


def campo(doc, etiqueta, valor):
    parrafo = doc.add_paragraph()
    parrafo.add_run(f"{etiqueta}: ").bold = True
    parrafo.add_run(valor)


def preparar(doc, objetivo, documentos, condiciones, procedimiento, criterio):
    seccion(doc, "Objetivo y especificación de rendimiento", objetivo)
    seccion(doc, "1 Revisión de documentación previa", documentos)
    seccion(doc, "2 Condiciones previas al ensayo", condiciones)
    seccion(doc, "3 Criterios técnicos y funcionales", procedimiento)
    seccion(doc, "4 Criterios de aceptación", criterio)
    doc.add_heading("5 Documentación de resultados", level=1)


def cerrar(doc, cumple, piloto):
    seccion(doc, "6 Participación y roles",
            "El responsable del ensayo ejecuta el banco y conserva los archivos. El revisor comprueba el criterio y los resultados.")
    doc.add_heading("7 Acta de evaluación LAP", level=1)
    estado = "Cumple" if cumple else "No cumple"
    alcance = "en el piloto frente al criterio propuesto" if piloto else "en los registros disponibles frente al criterio indicado"
    campo(doc, "Resultado", f"{estado} {alcance}.")
    doc.add_paragraph("Responsable: ___________________   Revisor: ___________________\nFecha de revisión: _______________   Observaciones: _______________")
    seccion(doc, "8 Verificación y validación",
            "El LAP verifica el criterio en el banco óptico G5 bajo las condiciones registradas.")


def documento_doe(lote, n, validas, rmse, tiempos):
    doc = documento("Diseño de experimentos del Star Tracker", "RF-01, RF-05, RF-06 y RF-07", lote, n, True)
    doc.paragraphs[1].text = "Plan de experimentación y antecedente del ensayo piloto"
    seccion(doc, "1 Definición del objetivo",
            "Evaluar cómo cambia el desempeño del Star Tracker con la orientación de la escena estelar que presenta el monitor.")
    doc.add_heading("2 Identificación de factores y niveles", level=1)
    doc.add_paragraph("Las respuestas son el error angular, la tasa de actitudes válidas y el tiempo de procesamiento.")
    tabla = doc.add_table(rows=0, cols=3)
    tabla.style = "Table Grid"
    for valores in (("Factor", "Giro de la escena", "Niveles propuestos"),
                    ("A", "X (pitch)", "−15°, 0°, +15°"),
                    ("B", "Y (yaw)", "−24°, 0°, +24°"),
                    ("C", "Z (roll)", "0°, 90°, 180°, 270°")):
        for celda, texto in zip(tabla.add_row().cells, valores):
            celda.text = texto
    seccion(doc, "3 Selección del tipo de diseño experimental",
            "Diseño factorial completo de 3 × 3 × 4, con 36 combinaciones. Se proponen cinco réplicas físicas por combinación, para 180 peticiones.")
    seccion(doc, "4 Planificación del experimento",
            "Preparar cinco rondas. En cada una se ensayan las 36 combinaciones en orden aleatorio. Guardar el orden elegido e identificar cada corrida por ronda y pose.")
    seccion(doc, "5 Ejecución del experimento",
            "Mantener fijos el montaje, la configuración de cámara, el patrón y la versión del código. Confirmar la pose en el generador, disparar una vez y guardar la respuesta. "
            "El registro conserva los giros, las coincidencias, la validez, el error angular y los ciclos. Anotar también las peticiones fallidas.")
    doc.add_page_break()
    seccion(doc, "6 Análisis de datos",
            "Calcular el RMSE angular de las salidas válidas, el porcentaje de actitudes válidas sobre las peticiones y el mínimo, máximo, promedio y desviación muestral de la latencia. "
            "Resumir cada respuesta por pose y en el conjunto del ensayo.")
    seccion(doc, "7 Interpretación de resultados",
            f"El lote piloto registró {validas} actitudes válidas de {n}, un RMSE de {numero(rmse)}° y un máximo de {numero(max(tiempos))} ms de procesamiento. "
            "La matriz factorial está pendiente de ejecución.")
    seccion(doc, "8 Determinación de la condición de trabajo",
            "Revisar las combinaciones que presenten más fallos o mayor error. El estudio caracteriza el desempeño del prototipo con la orientación como factor de ensayo.")
    seccion(doc, "9 Validación del experimento",
            "Acordar niveles, número de réplicas y valores de éxito antes de ejecutar la matriz. Evaluar el lote resultante con los LAP 01, 02 y 03.")
    seccion(doc, "10 Documentación y comunicación",
            "Conservar la lista de corridas, el JSONL del banco, las imágenes y los tres protocolos completados. Registrar cualquier incidencia y el dictamen por KPI.")
    return doc


def generar(lote, salida):
    filas = leer_registro(lote)
    fotos = [fila for fila in filas if fila.get("n")]
    validas = [fila for fila in fotos if fila.get("valida") is True]
    errores = [fila["error_angular"] for fila in validas if fila.get("error_angular") is not None]
    tiempos = [
        sum(fila["latencia"][etapa]["ciclos"] for etapa in ("centroides", "identificacion", "triad")) / RELOJ_KHZ
        for fila in fotos if fila.get("latencia")
    ]
    if not errores or not tiempos:
        raise ValueError("El lote requiere al menos una actitud con error angular y una medición de ciclos.")
    n, piloto = len(filas), lote.resolve() == LOTE_PILOTO.resolve()
    rmse = sqrt(mean(e * e for e in errores))
    tasa = 100 * len(validas) / n

    d1 = documento("Protocolo LAP 01 para validar la exactitud angular", "RF-06 y EF-06", lote, n, piloto)
    preparar(d1, "Verificar el error de la actitud estimada frente a la orientación nominal del banco G5.",
             "Consultar el DoE, la referencia de giro del generador y el registro del lote.",
             "Verificar la alineación del banco, la pose inicial y la convención de los cuaterniones. Registrar la versión del bitstream y del patrón.",
             "Confirmar X, Y y Z, disparar y guardar el cuaternión válido. El campo error_angular registra la diferencia angular respecto al generador. "
             "Tomar los errores de las salidas válidas y calcular la raíz del promedio de sus cuadrados (RMSE).",
             "RMSE angular ≤ 1,00° en las actitudes evaluables. Valor propuesto. Indicar cuántas peticiones quedaron sin error medido.")
    campo(d1, "Tomas con error angular", f"{len(errores)} de {n}")
    campo(d1, "Tomas sin error angular", str(n - len(errores)))
    campo(d1, "RMSE", f"{numero(rmse)}°")
    campo(d1, "Error mínimo y máximo", f"{numero(min(errores))}° y {numero(max(errores))}°")
    cerrar(d1, rmse <= 1 and len(errores) == len(validas), piloto)

    d2 = documento("Protocolo LAP 02 para validar la tasa de actitudes válidas", "RF-01, RF-05 y RF-06", lote, n, piloto)
    preparar(d2, "Verificar qué proporción de peticiones devuelve una actitud marcada válida por la FPGA.",
             "Consultar la matriz del DoE, la versión del catálogo y la definición de la bandera de validez.",
             "Comprobar que la cámara y el disparo responden. Preparar el registro del banco y fijar el tiempo de espera para peticiones sin respuesta.",
             "Disparar una vez por corrida. Registrar imagen, coincidencias y bandera de validez. Calcular 100 × actitudes válidas ÷ peticiones registradas. "
             "Las peticiones sin imagen, sin respuesta o con actitud inválida se cuentan en el total.",
             "Al menos 80 % de las peticiones registradas entrega una actitud válida. Valor propuesto.")
    campo(d2, "Imágenes recibidas", f"{len(fotos)} de {n}")
    campo(d2, "Actitudes válidas", f"{len(validas)} de {n} ({numero(tasa, 1)} %)")
    invalidas = [fila for fila in fotos if fila.get("valida") is not True]
    sin_coincidencias = sum(fila.get("coincidencias") == 0 for fila in invalidas)
    con_coincidencias = sum((fila.get("coincidencias") or 0) > 0 for fila in invalidas)
    campo(d2, "Actitudes inválidas", f"{len(invalidas)} ({sin_coincidencias} sin coincidencias y {con_coincidencias} con coincidencias)")
    campo(d2, "Peticiones sin imagen o resultado guardado", str(n - len(fotos)))
    cerrar(d2, tasa >= 80, piloto)

    d3 = documento("Protocolo LAP 03 para validar el tiempo de procesamiento", "RF-07 y EF-05", lote, n, piloto)
    preparar(d3, "Verificar el tiempo entre la disponibilidad de la imagen en BRAM y el resultado de actitud, válido o inválido. Se excluyen adquisición y UART.",
             "Consultar el informe temporal de Vivado, la definición de los contadores y el registro del lote.",
             "Confirmar que la FPGA opera a 125 MHz y que el banco registra los ciclos de centroides, identificación y TRIAD.",
             "Guardar los tres contadores por corrida. Sumar los ciclos y dividir por 125 000 para obtener milisegundos. Registrar los casos sin datos y resumir las mediciones.",
             "Tiempo de procesamiento ≤ 5,00 ms en cada toma evaluable. Valor propuesto.")
    campo(d3, "Tomas con medición de ciclos", f"{len(tiempos)} de {n}")
    campo(d3, "Tiempo mínimo y máximo", f"{numero(min(tiempos))} ms y {numero(max(tiempos))} ms")
    campo(d3, "Promedio", f"{numero(mean(tiempos))} ms")
    campo(d3, "Desviación estándar muestral", f"{numero(stdev(tiempos))} ms" if len(tiempos) > 1 else "No calculable con una toma")
    cerrar(d3, max(tiempos) <= 5 and len(tiempos) == len(fotos), piloto)

    salida.mkdir(parents=True, exist_ok=True)
    archivos = [
        (d1, salida / "LAP_01_Exactitud.docx"),
        (d2, salida / "LAP_02_Actitud_valida.docx"),
        (d3, salida / "LAP_03_Latencia.docx"),
    ]
    if piloto:
        archivos.append((documento_doe(lote, n, len(validas), rmse, tiempos), salida / "DoE_01_Star_Tracker.docx"))
    if any(ruta.exists() for _, ruta in archivos):
        raise FileExistsError("Usa otra carpeta de salida para conservar los informes existentes.")
    for doc, ruta in archivos:
        doc.save(ruta)
        print(ruta)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Completa los tres LAP a partir del registro JSONL del Banco G5.")
    parser.add_argument("--lote", type=Path, default=LOTE_PILOTO)
    parser.add_argument("--salida", type=Path, default=CARPETA)
    args = parser.parse_args()
    generar(args.lote, args.salida)
