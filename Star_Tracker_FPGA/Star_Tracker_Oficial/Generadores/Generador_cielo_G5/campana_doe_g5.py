"""Campaña factorial G5 con una solicitud por ID y resultados por versión."""

import csv
from datetime import datetime
import hashlib
from itertools import product
import json
import math
import shutil
import socket
from time import monotonic, sleep
from urllib.error import HTTPError

from operar_banco import CARPETA, CARGADOR, REPOSITORIO, EscenaCambiada, cargar_arty, tomar_foto, verificar_disparo
from tomar_lote_g5 import consultar


MATRIZ = REPOSITORIO / "Documentacion/Ensayos_G5/DoE_02/matriz_provisional.csv"
AXES = ("pitch", "yaw", "roll")
POSES = list(product((-15, 0, 15), (-24, 0, 24), (0, 90, 180, 270)))
STAGES = ("centroides", "identificacion", "triad")
N = 216
CONDICIONES_DIRIGIDAS = frozenset(("C08", "C10", "C28", "C29", "C34"))
PATTERN = "g5-concentrado-48-s530-d24-v4"
OPTICS = {"distanceMm": 190, "focalX": 548.4, "focalY": 555.5}
SHIFT = {"x": -6.6, "y": 8.6}
LIMITS = {"rmse_deg": 1.0, "validez_pct": 90.0, "max_procesamiento_ms": 5.0}


def plan(path=MATRIZ):
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = list(csv.DictReader(source))
    if len(rows) != N:
        raise ValueError("La matriz debe contener 216 filas.")
    result = []
    for index, row in enumerate(rows):
        pose = tuple(int(row[axis]) for axis in AXES)
        round_no, order = divmod(index, len(POSES))
        run = f"R{index + 1:03}"
        if (pose not in POSES or row["corrida"] != run or int(row["ronda"]) != round_no + 1
                or int(row["replica"]) != round_no + 1 or int(row["orden"]) != order + 1
                or row["condicion"] != f"C{POSES.index(pose) + 1:02}" or row["semilla"] != "261126"):
            raise ValueError(f"Fila inconsistente en la matriz DoE: {run}.")
        result.append(dict(corrida=run, condicion=row["condicion"], ronda=round_no + 1,
                           replica=round_no + 1, orden=order + 1, semilla=261126,
                           pose=dict(zip(AXES, pose))))
    for start in range(0, N, len(POSES)):
        if len({row["condicion"] for row in result[start:start + len(POSES)]}) != len(POSES):
            raise ValueError("Cada ronda debe contener una vez cada pose.")
    return result


def confirmar_escena(pose, guias=False):
    order = consultar("/api/pose", {**pose, "guias": guias})["id"]
    deadline = monotonic() + 12
    while monotonic() < deadline:
        try:
            scene = consultar("/api/escena")
        except HTTPError as error:
            if error.code != 404:
                raise
            scene = {}
        if scene.get("orden") == order and scene.get("pose") == pose and scene.get("guias") is guias:
            if scene.get("patternId") != PATTERN or scene.get("optics") != OPTICS:
                raise EscenaCambiada("Abre el patrón concentrado G5 con la geometría de la campaña.")
            if scene.get("desplazamiento_mm") != SHIFT:
                raise EscenaCambiada("En Desplazar patrón, pulsa 0 para restaurar el centrado de la campaña.")
            sleep(0.6)
            fields = ("pose", "optics", "desplazamiento_mm", "patternId", "guias", "version", "orden")
            return {key: scene[key] for key in fields}
        sleep(0.25)
    raise EscenaCambiada(f"El navegador no confirmó {pose}. Abre el banco con A y deja el patrón visible.")


def registrar_captura(port, scene, directory):
    path = tomar_foto(port, escena_esperada=scene)
    if path is None:
        raise RuntimeError("El banco no guardó la captura.")
    result = json.loads((path / "resultado.json").read_text(encoding="utf-8"))
    if result["escena"] != scene:
        raise EscenaCambiada("La referencia guardada difiere de la orden.")
    shutil.copytree(path, directory)
    valid = result["valida"] is True
    timing = result.get("latencia") or {}
    cycles = [timing.get(stage, {}).get("ciclos") for stage in STAGES]
    return dict(id=path.name, imagen=f"{directory.name}/foto.png",
                resultado=f"{directory.name}/resultado.json", foto=result["foto"], valida=valid,
                latencia=timing, latencia_ms=sum(cycles) / 125000 if all(
                    type(value) is int and value >= 0 for value in cycles) else None,
                error_angular=(result.get("comparacion") or {}).get("error_angular"),
                centroides=result["centroides"], coincidencias=result["coincidencias"],
                incidencia=None if valid else "Actitud rechazada por la FPGA")


def resumen(rows, previstas=N, criterios=LIMITS):
    valid = sum(row["valida"] for row in rows)
    errors = [row["error_angular"] for row in rows
              if row["valida"] and row.get("error_angular") is not None]
    timings = [row["latencia_ms"] for row in rows if row.get("latencia_ms") is not None]
    complete = len(rows) == previstas
    metrics = {
        "rmse_deg": (math.sqrt(sum(e * e for e in errors) / len(errors)) if errors else None, len(errors)),
        "validez_pct": (100 * valid / len(rows) if rows else None, len(rows)),
        "max_procesamiento_ms": (max(timings) if timings else None, len(timings)),
    }
    results = {}
    for name, (value, count) in metrics.items():
        limit = criterios[name]
        coverage = (name != "rmse_deg" or count == valid) and (
            name != "max_procesamiento_ms" or count == sum(bool(row.get("id")) for row in rows))
        if not complete or value is None or not coverage:
            verdict = "sin dictamen"
        else:
            passed = value >= limit if name == "validez_pct" else value <= limit
            verdict = "cumple" if passed else "no cumple"
        results[name] = dict(valor=value, evaluables=count, criterio=limit, dictamen=verdict)
    return dict(completa=complete, previstas=previstas, solicitudes=len(rows), validas=valid,
                invalidas=len(rows) - valid, sin_foto=sum(not row.get("id") for row in rows),
                sin_medicion_latencia=len(rows) - len(timings), media_procesamiento_ms=(
                    sum(timings) / len(timings) if timings else None), indicadores=results)


def guardar_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def huella(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def plan_piloto(path):
    source = [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines()]
    if len(source) != 100:
        raise ValueError("El piloto requiere un plan de 100 poses.")
    rows = []
    for index, row in enumerate(source, 1):
        pose = row["pose"]
        if (row["n"] != index or set(pose) != set(AXES) or
                not (-15 <= pose["pitch"] <= 15 and -24 <= pose["yaw"] <= 24 and
                     0 <= pose["roll"] < 360)):
            raise ValueError(f"Pose {index} fuera del plan del piloto.")
        rows.append(dict(corrida=f"P{index:03}", n=index, semilla=row["semilla"], pose=pose))
    if len({tuple(row["pose"][axis] for axis in AXES) for row in rows}) != 100:
        raise ValueError("El piloto requiere 100 poses distintas.")
    return rows


def ejecutar(port, bitstream, dirigida=False, piloto=None):
    # El puerto auxiliar se libera automáticamente al cerrar la campaña.
    with socket.socket() as lock:
        lock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            lock.bind(("127.0.0.1", 8767))
        except OSError as error:
            raise RuntimeError("Ya hay una campaña G5 activa o el puerto local 8767 está ocupado.") from error
        return capturar(port, bitstream, dirigida, piloto)


def capturar(port, bitstream, dirigida=False, piloto=None):
    rows = plan_piloto(piloto) if piloto else plan()
    if dirigida:
        rows = [row for row in rows if row["condicion"] in CONDICIONES_DIRIGIDAS]
    previstas = len(rows)
    alcance = "piloto_aleatorio" if piloto else ("verificacion_dirigida" if dirigida else "factorial_completo")
    criterios = {**LIMITS, "validez_pct": 100.0} if dirigida else LIMITS
    bitstream_hash = huella(bitstream)
    first_scene = confirmar_escena(rows[0]["pose"])
    snapshot = consultar("/api/muestreo")["escena"]
    if any(snapshot.get(key) != value for key, value in first_scene.items()):
        raise EscenaCambiada("El servidor G5 no confirmó el contexto. Reinicia el banco con el lanzador actualizado.")
    protocol_fields = ("patternId", "version", "optics", "desplazamiento_mm")
    protocol = {key: first_scene[key] for key in protocol_fields}
    cargar_arty(bitstream=bitstream)
    verificar_disparo(port)
    if huella(bitstream) != bitstream_hash:
        raise RuntimeError("El archivo de configuración cambió durante la carga.")
    prefijo = "Piloto" if piloto else "DoE"
    output = REPOSITORIO / "output" / f"{prefijo}_G5_{previstas}_{datetime.now():%Y%m%d_%H%M%S_%f}"
    output.mkdir(parents=True)
    if piloto:
        plan_file = output / "plan.jsonl"
        shutil.copyfile(piloto, plan_file)
        plan_metadata = dict(plan_sha256=huella(plan_file))
    elif dirigida:
        ids = {row["corrida"] for row in rows}
        with MATRIZ.open(encoding="utf-8-sig", newline="") as source, (
                output / "matriz.csv").open("w", encoding="utf-8", newline="") as target:
            original = csv.DictReader(source)
            selected = csv.DictWriter(target, fieldnames=original.fieldnames)
            selected.writeheader()
            selected.writerows(row for row in original if row["corrida"] in ids)
    else:
        shutil.copyfile(MATRIZ, output / "matriz.csv")
    if not piloto:
        plan_metadata = dict(matriz_sha256=huella(output / "matriz.csv"))
    guardar_json(output / "metadatos.json", dict(
        bitstream=str(bitstream), sha256=bitstream_hash, puerto=port, reloj_hz=125_000_000,
        creado=datetime.now().astimezone().isoformat(), criterios=criterios, escena=protocol,
        alcance=alcance,
        **plan_metadata,
        cargador_sha256=huella(CARGADOR),
        firmware_sha256=huella(CARGADOR.parent.parent / "disparo_pc/entrega/receptor_tesis_banco.elf"),
        generador_sha256={path.name: huella(path) for path in sorted(CARPETA.iterdir())
                          if path.suffix in (".js", ".html", ".css")},
    ))
    print(f"Campaña de {previstas} solicitudes\n{output}", flush=True)
    recorded = []
    interruption = None
    try:
        with (output / "corridas.jsonl").open("x", encoding="utf-8") as journal:
            for row in rows:
                scene = confirmar_escena(row["pose"])
                if any(scene[key] != expected for key, expected in protocol.items()):
                    raise EscenaCambiada("El generador cambió durante la campaña.")
                request = dict(row, fecha=datetime.now().astimezone().isoformat(), escena=scene)
                try:
                    result = registrar_captura(port, scene, output / row["corrida"])
                except EscenaCambiada:
                    raise
                except KeyboardInterrupt:
                    result = dict(valida=False, incidencia="Solicitud interrumpida por el operador")
                    interruption = result["incidencia"]
                except (OSError, RuntimeError, ValueError) as error:
                    result = dict(valida=False, incidencia=str(error))
                recorded.append({**request, **result})
                journal.write(json.dumps(recorded[-1], ensure_ascii=False, allow_nan=False) + "\n")
                journal.flush()
                if result.get("incidencia") or len(recorded) % 12 == 0:
                    print(f"{len(recorded)}/{previstas} {row['corrida']} {result.get('incidencia') or ''}", flush=True)
                if interruption:
                    break
    except (OSError, ValueError, EscenaCambiada, KeyboardInterrupt) as error:
        interruption = str(error) or "Campaña interrumpida por el operador."
    report = resumen(recorded, previstas, criterios)
    guardar_json(output / "resumen.json", {**report, "alcance": alcance, "interrupcion": interruption})
    if interruption:
        print(interruption, flush=True)
    for name, metric in report["indicadores"].items():
        value = metric["valor"]
        display = f"{value:.4f}" if value is not None else "sin datos"
        print(f"{name} = {display} · {metric['evaluables']} evaluables · {metric['dictamen']}")
    print(output / "resumen.json")
    return int(not report["completa"])
