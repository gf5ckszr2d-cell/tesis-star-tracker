import base64
from datetime import datetime
from functools import lru_cache
from io import BytesIO
import json
from math import asin, atan, atan2, degrees, hypot, isfinite
from pathlib import Path
import re

from PIL import Image


CARPETA = Path(__file__).resolve().parent
CAPTURAS = CARPETA.parents[3] / "output"
FECHA_CAPTURA = re.compile(r"_(\d{8}_\d{6})$")
NOMBRE_POR_TOMA = re.compile(r"foto_\d+|primera|segunda|tercera")


def nombres_de_captura():
    if not CAPTURAS.is_dir():
        return
    for carpeta in CAPTURAS.iterdir():
        fecha = FECHA_CAPTURA.search(carpeta.name)
        if not fecha or not carpeta.is_dir():
            continue
        for resultado in carpeta.glob("*.json"):
            if resultado.stem == "resultado":
                foto = carpeta / "foto.png"
            elif NOMBRE_POR_TOMA.fullmatch(resultado.stem):
                foto = resultado.with_suffix(".png")
            else:
                continue
            try:
                orden = foto.stat().st_mtime_ns, resultado.stat().st_mtime_ns
            except FileNotFoundError:
                continue
            yield fecha[1], orden, foto, resultado


def orientacion(resultado):
    q = resultado.get("cuaternion")
    if resultado.get("valida") is not True or not isinstance(q, list) or len(q) != 4:
        return None
    if not all(type(valor) in (float, int) and isfinite(valor) for valor in q):
        return None
    norma = hypot(*q)
    if not norma:
        return None
    w, x, y, z = [q[0] / norma, *(-valor / norma for valor in q[1:])]
    return {
        "cuaternion": q,
        "x": degrees(asin(max(-1, min(1, 2 * (y * z + w * x))))),
        "y": degrees(atan2(2 * (x * z - w * y), 1 - 2 * (x * x + y * y))),
        "z": degrees(atan2(2 * (x * y - w * z), 1 - 2 * (x * x + z * z))),
    }


def ultima_captura():
    for fecha, orden, foto, archivo in sorted(nombres_de_captura(), reverse=True):
        try:
            resultado = json.loads(archivo.read_text(encoding="utf-8-sig"))
            imagen = foto.read_bytes()
            fecha = datetime.strptime(fecha, "%Y%m%d_%H%M%S").isoformat()
        except (OSError, ValueError):
            continue
        if not isinstance(resultado, dict) or not imagen.startswith(b"\x89PNG\r\n\x1a\n"):
            continue
        return {
            "id": f"{foto}:{orden[0]}:{orden[1]}",
            "fecha": fecha,
            "guardada_ms": orden[0] // 1_000_000,
            "ruta_foto": str(foto),
            "ruta_resultado": str(archivo),
            "imagen": base64.b64encode(imagen).decode("ascii"),
            "foto": resultado.get("foto"),
            "centroides": resultado.get("centroides"),
            "coincidencias": resultado.get("coincidencias"),
            "desborde": resultado.get("desborde", False),
            "actitud": orientacion(resultado),
        }
    return None


def detectar_linea(imagen, desde, hasta, cobertura_minima, franja=None):
    ancho, alto = imagen.size
    medio = (ancho - 1) / 2
    pixeles = imagen.load()
    inicio, fin = franja or (ancho // 7, ancho - ancho // 7)
    columnas = range(inicio, fin)
    puntos = [(x - medio, y) for x in columnas for y in range(desde, hasta)
              if pixeles[x, y] >= 32]
    if not puntos:
        return None

    mejor = 0
    for paso in range(-20, 21):
        pendiente = paso / 125
        votos = [0] * alto
        for x, y in puntos:
            intercepto = round(y - pendiente * x)
            if desde <= intercepto < hasta:
                votos[intercepto] += 1
        for y in range(max(1, desde), min(alto - 1, hasta)):
            peso = votos[y - 1] + votos[y] + votos[y + 1]
            if peso > mejor:
                mejor = peso
                candidata = pendiente, y
    if not mejor:
        return None

    pendiente, posicion = candidata
    muestras = []
    for x in columnas:
        esperado = round(posicion + pendiente * (x - medio))
        vecinos = [(y, max(0, pixeles[x, y] - 24))
                   for y in range(max(0, esperado - 3), min(alto, esperado + 4))]
        pesos = sum(peso for _, peso in vecinos)
        if vecinos and max(peso for _, peso in vecinos) >= 8:
            muestras.append((x - medio, sum(y * peso for y, peso in vecinos) / pesos))
    if len(muestras) < len(columnas) * cobertura_minima:
        return None
    promedio_x = sum(x for x, _ in muestras) / len(muestras)
    promedio_y = sum(y for _, y in muestras) / len(muestras)
    pendiente = sum((x - promedio_x) * (y - promedio_y) for x, y in muestras) / sum(
        (x - promedio_x)**2 for x, _ in muestras
    )
    return pendiente, promedio_y - pendiente * promedio_x


@lru_cache(maxsize=8)
def medir_guias(datos_png):
    with Image.open(BytesIO(datos_png)) as entrada:
        imagen = entrada.convert("L")
    if imagen.size != (320, 240):
        return {"motivo": "La foto debe tener 320 × 240 píxeles."}
    ancho, alto = imagen.size
    vertical = imagen.transpose(Image.Transpose.TRANSPOSE)
    horizontal_central = detectar_linea(imagen, 45, 195, 0.43)
    vertical_central = detectar_linea(vertical, 60, 260, 0.43)
    if horizontal_central is None or vertical_central is None:
        return {"motivo": "Activa la cruz y el recuadro para calibrar."}

    cx, cy = (ancho - 1) / 2, (alto - 1) / 2
    h, y = horizontal_central
    v, x = vertical_central
    dy = (y - cy + h * (x - cx)) / (1 - h * v)
    dx = x - cx + v * dy
    giro = degrees((atan(h) - atan(v)) / 2)
    resultado = {"x": dx, "y": dy, "inclinacion_grados": giro, "centrado": False}
    limites = [
        detectar_linea(vertical, 0, 66, 0.58),
        detectar_linea(vertical, ancho - 66, ancho, 0.58),
        detectar_linea(imagen, 0, 50, 0.58),
        detectar_linea(imagen, alto - 50, alto, 0.58),
    ]
    if any(limite is None for limite in limites):
        resultado["bordes_completos"] = False
        return resultado
    izquierda, derecha, arriba, abajo = [limite[1] for limite in limites]
    if not izquierda < cx + dx < derecha or not arriba < cy + dy < abajo:
        return {"motivo": "Pon la cruz dentro del recuadro para calibrar."}

    escala_x = (derecha - izquierda) / ancho
    escala_y = (abajo - arriba) / alto
    escala = (escala_x + escala_y) / 2
    resultado.update(bordes_completos=True, escala_pct=100 * (escala - 1))
    resultado["centrado"] = (max(abs(dx), abs(dy)) <= 2 and abs(giro) <= 1.5 and
                             max(abs(escala_x - 1), abs(escala_y - 1)) <= 0.04)
    return resultado


def datos_del_panel(escena, orden):
    captura = ultima_captura()
    referencia = None
    if captura:
        try:
            escena = escena or {}
            pose = escena.get("pose")
            if pose and captura["guardada_ms"] >= escena["referencia_desde_ms"]:
                patron = escena.get("patternId", "")
                referencia = {"pose": pose, "rom_pendiente": patron.startswith("g5-concentrado-")}
            if pose and (abs(pose["yaw"]) > 0.05 or abs(pose["pitch"]) > 0.05 or
                         min(abs(pose["roll"]), abs(pose["roll"] - 360)) > 0.05):
                captura["encuadre"] = {"motivo": "Pon el patrón a 0° para calibrar."}
            else:
                datos = dict(medir_guias(base64.b64decode(captura["imagen"], validate=True)))
                optica = escena.get("optics")
                if optica and "x" in datos:
                    distancia = optica["distanceMm"]
                    focal_x, focal_y = optica["focalX"], optica["focalY"]
                    datos["correccion_grados"] = {
                        "x": degrees(atan(datos["x"] / focal_x)),
                        "y": degrees(atan(datos["y"] / focal_y)),
                    }
                    escala = 1 + datos.get("escala_pct", 0) / 100
                    if datos["bordes_completos"] and escala > 0:
                        datos["profundidad_mm"] = distancia * (1 - 1 / escala)
                captura["encuadre"] = datos
        except (OSError, ValueError, KeyError, TypeError):
            captura["encuadre"] = {"motivo": "No se pudo medir la cruz y el recuadro."}
    return {"captura": captura, "referencia": referencia, "orden_escena": orden}
