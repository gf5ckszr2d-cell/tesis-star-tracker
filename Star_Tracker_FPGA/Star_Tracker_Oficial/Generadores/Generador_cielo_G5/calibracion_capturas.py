import base64
import csv
from datetime import datetime
from functools import lru_cache
from io import BytesIO, StringIO
import json
from math import asin, atan, atan2, degrees, hypot, isfinite, acos, cos, sin, radians
from pathlib import Path
import re

from imagen_y8 import png_y8


CARPETA = Path(__file__).resolve().parent
CAPTURAS = CARPETA.parents[3] / "output"
FECHA_CAPTURA = re.compile(r"_(\d{8}_\d{6})(?:_\d{6})?$")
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


def lectura_pc(resultado, contexto):
    escena = contexto.get("escena") or {}
    pose = escena.get("pose")
    actitud = orientacion(resultado)
    comparacion = None
    if pose and actitud:
        a, b, c = (radians(v) / 2 for v in (-pose["yaw"], pose["pitch"], -pose["roll"]))
        ca, cb, cc = map(cos, (a, b, c))
        sa, sb, sc = map(sin, (a, b, c))
        esperado = (cc * cb * ca - sc * sb * sa, cc * sb * ca - sc * cb * sa,
                    cc * cb * sa + sc * sb * ca, cc * sb * sa + sc * cb * ca)
        q = actitud["cuaternion"]
        producto = sum(u * v * signo for u, v, signo in zip(esperado, q, (1, -1, -1, -1)))
        comparacion = {
            "error_ejes": {eje: abs((actitud[eje] - pose[clave] + 180) % 360 - 180)
                           for eje, clave in (("x", "pitch"), ("y", "yaw"), ("z", "roll"))},
            "error_angular": degrees(2 * acos(min(1, abs(producto) / hypot(*q)))),
        }
    resultado.update(muestreo=contexto.get("activo") is True, escena=escena, actitud=actitud,
                     comparacion=comparacion, fecha=datetime.now().isoformat())
    pixeles = base64.b64decode(resultado["imagen"], validate=True)
    imagen = png_y8(resultado["ancho"], resultado["alto"], pixeles)
    return {**resultado, "imagen": base64.b64encode(imagen).decode("ascii"),
            "id": resultado["fecha"]}


ID_MUESTRA = re.compile(r"Captura_G5_\d{8}_\d{6}(?:_\d{6})?")


def archivar_muestra(id_muestra):
    if not isinstance(id_muestra, str) or not ID_MUESTRA.fullmatch(id_muestra):
        raise ValueError("Identificador de captura inválido.")
    origen = CAPTURAS / id_muestra
    if origen.is_symlink() or not (origen / "resultado.json").is_file() or not (origen / "foto.png").is_file():
        raise ValueError("La captura ya no está disponible.")
    papelera = CAPTURAS / "Muestreo_eliminado"
    papelera.mkdir(exist_ok=True)
    destino = papelera / id_muestra
    if papelera.is_symlink() or papelera.resolve().parent != CAPTURAS.resolve() or destino.exists():
        raise ValueError("No se pudo archivar la captura.")
    origen.rename(destino)


def muestras_guardadas():
    muestras = []
    for _, _, foto, archivo in sorted(nombres_de_captura(), reverse=True):
        try:
            resultado = json.loads(archivo.read_text(encoding="utf-8-sig"))
            if ID_MUESTRA.fullmatch(foto.parent.name) and archivo.name == "resultado.json":
                muestras.append({**resultado, "id": foto.parent.name,
                                 "fecha": resultado.get("fecha") or datetime.fromtimestamp(foto.stat().st_mtime).isoformat(),
                                 "archivo": foto.parent.name + "/" + foto.name})
        except (OSError, ValueError):
            continue
    return muestras


def csv_muestras():
    salida = StringIO()
    tabla = csv.writer(salida)
    etapas = ("captura", "centroides", "identificacion", "triad", "total")
    tabla.writerow(["fecha", "foto", "patron", "actitud_valida", "centroides", "coincidencias",
                    "ref_x", "ref_y", "ref_z", "est_x", "est_y", "est_z",
                    "error_x", "error_y", "error_z", "error_angular_grados",
                    "q_w", "q_x", "q_y", "q_z",
                    *(f"{etapa}_{unidad}" for etapa in etapas for unidad in ("ms", "ciclos"))])
    for muestra in muestras_guardadas():
        escena = muestra.get("escena") or {}
        pose = escena.get("pose") or {}
        actitud = muestra.get("actitud") or {}
        comparacion = muestra.get("comparacion") or {}
        errores = comparacion.get("error_ejes") or {}
        latencia = muestra.get("latencia") or {}
        tabla.writerow([muestra["fecha"], muestra["archivo"], escena.get("patternId"),
                        muestra.get("valida"), muestra.get("centroides"), muestra.get("coincidencias"),
                        *(pose.get(eje) for eje in ("pitch", "yaw", "roll")),
                        *(actitud.get(eje) for eje in "xyz"),
                        *(errores.get(eje) for eje in "xyz"), comparacion.get("error_angular"),
                        *(muestra.get("cuaternion") or [None] * 4),
                        *(latencia.get(etapa, {}).get(unidad) for etapa in etapas for unidad in ("ms", "ciclos"))])
    return salida.getvalue()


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
            "latencia": resultado.get("latencia"),
            "escena": resultado.get("escena"),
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
    try:
        from PIL import Image
    except ImportError:
        return {"motivo": "Instala Pillow si necesitas medir automáticamente la cruz y el recuadro."}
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


def datos_del_panel(escena, orden, lectura=None):
    captura = lectura or ultima_captura()
    referencia = None
    if captura:
        try:
            escena = captura.get("escena") or (escena if lectura is None else None) or {}
            pose = escena.get("pose")
            if pose and (captura.get("escena") or captura.get("guardada_ms", 0) >= escena["referencia_desde_ms"]):
                referencia = {"pose": pose}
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
