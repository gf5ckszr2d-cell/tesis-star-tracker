"""Derive the presentation payload from read-only thesis evidence."""

import hashlib
import json
import math
import re
import shutil
import statistics as stats
from pathlib import Path

from PIL import Image

SITE = Path(__file__).resolve().parents[1]
REPO = SITE.parent
LOGS = REPO / "Documentacion/Ensayos_G5/Datos"
RUNS = REPO / "Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.runs"
RTL = REPO / "Tesis_definitiva/Tesis_definitiva/Tesis_definitiva.srcs/sources_1/new"
OUTPUT = REPO / "output"
STAGES = ("centroides", "identificacion", "triad")
FREQ = 125_000
CANDIDATE = LOGS / "Lote_G5_100_20261126_183816_142016.jsonl"


def jsonl(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines() if line]


def distribution(values):
    return dict(n=len(values), mean=stats.mean(values), sd=stats.stdev(values),
                min=min(values), max=max(values))


def public_rows(rows):
    sanitized = []
    for row in rows:
        counts = [row["latencia"][stage]["ciclos"] for stage in STAGES]
        capture = row["latencia"]["captura"]["ciclos"]
        assert sum(counts) + capture == row["latencia"]["total"]["ciclos"]
        sanitized.append(dict(n=row["n"], foto=row["foto"], pose=row["pose"],
                              valida=row["valida"], imagen=bool(row["foto"]),
                              centroides=row["centroides"], coincidencias=row["coincidencias"],
                              error=row["error_angular"] if row["valida"] else None,
                              stages=counts, captura=capture, ms=sum(counts) / FREQ))
    return sanitized


def summarize(rows):
    angular = [r["error"] for r in rows if r["valida"]]
    return dict(n=len(rows), images=sum(r["imagen"] for r in rows), valid=len(angular),
                rmse=math.sqrt(stats.mean(e * e for e in angular)), maxError=max(angular),
                proc=distribution([r["ms"] for r in rows]),
                capture=distribution([r["captura"] / FREQ for r in rows]),
                stages=[distribution([r["stages"][j] / FREQ for r in rows]) for j in range(3)],
                validStages=[distribution([r["stages"][j] / FREQ for r in rows if r["valida"]]) for j in range(3)],
                capturePeriods={i: sum(round(r["captura"] / 16_660_001) == i for r in rows)
                                for i in range(1, 9)},
                invalidNoMatch=sum(not r["valida"] and r["coincidencias"] == 0 for r in rows))


def utilization():
    report = (RUNS / "impl_1/design_1_wrapper_utilization_placed.rpt").read_text()
    resources = ("Slice LUTs", "Slice Registers", "Block RAM Tile", "DSPs")
    result = []
    for title in resources:
        row = re.search(r"^\| " + title + r"\s*\|\s*([.\d]+)\s*\|\s*\d+\s*\|\s*\d+\s*\|\s*(\d+)\s*\|\s*([.\d]+)", report, re.M)
        result.append([float(x) for x in row.groups()])
    timing = (OUTPUT / "g5_mejora_lote100/timing.rpt").read_text()
    setup, hold = [float(x) for x in re.findall(r"Worst Slack\s+([.\-\d]+)ns", timing)[:2]]
    assert timing == (RUNS / "impl_1/design_1_wrapper_timing_summary_postroute_physopted.rpt").read_text() or (
        re.search(r"^\s+" + str(setup) + r"\s+0\.000\s+0\s+36844\s+" + str(hold),
                  (RUNS / "impl_1/design_1_wrapper_timing_summary_postroute_physopted.rpt").read_text(), re.M)
    )
    return dict(resources=result, setup=setup, hold=hold)


def example(first):
    take = OUTPUT / first["id"]
    raw = json.loads((take / "resultado.json").read_text(encoding="utf-8-sig"))
    assert raw["escena"]["pose"] == first["pose"] and raw["comparacion"]["error_angular"] == first["error_angular"]
    fields = ("lista_centroides", "asociaciones", "cuaternion", "escena", "comparacion")
    data = {key: raw[key] for key in fields}
    point = next(p for p in data["lista_centroides"] if p["indice"] == 8)
    x, y = round(point["x"]), round(point["y"])
    box = (x - 8, y - 8, x + 9, y + 9)
    with Image.open(take / "foto.png") as image:
        assert image.size == (320, 240)
        data["crop"] = dict(x=box[0], y=box[1], side=17,
                            luma=list(image.convert("L").crop(box).tobytes()))
    shutil.copyfile(take / "foto.png", SITE / "assets/captura-piloto.png")
    rom = (RTL / "catalogo_estelar_g5_pkg.vhd").read_text()
    packed = re.findall(r'\d+\s*=>\s*x"([0-9A-F]{12})"', rom)
    data["catalog"] = [[int.from_bytes(bytes.fromhex(r[i:i+4]), "big", signed=True) / 32768
                        for i in (0, 4, 8)] for r in packed]
    assert len(data["catalog"]) == 48
    return data


def reconstruction(optics):
    rom = (RTL / "catalogo_estelar_g5_pkg.vhd").read_text()
    names = ("CENTRO_X_Q8", "CENTRO_Y_Q8", "ESCALA_X", "ESCALA_Y")
    cx, cy, sx, sy = [int(re.search(rf"CONFIG_{name}\s*:\s*integer\s*:=\s*(\d+)", rom)[1])
                      for name in names]
    assert [sx, sy] == [round((1 << 23) / optics[key]) for key in ("focalX", "focalY")]
    normalization = (RTL / "normalizacion_rayos_g5_pkg.vhd").read_text()
    lut = re.findall(r"(\d+)\s*=>\s*to_unsigned\((\d+),\s*16\)", normalization)
    assert [int(index) for index, _ in lut] == list(range(512))
    return dict(centerQ8=[cx, cy], scale=[sx, sy], lut=[int(value) for _, value in lut])


def main():
    raw_candidate = jsonl(CANDIDATE)
    after = public_rows(raw_candidate)
    repeat = json.loads((OUTPUT / "xsim_repetibilidad_g5/resumen.json").read_text())
    keys = ("foto", "repeticiones", "ciclos_centroides_id_triad", "total_ms",
            "desviacion_muestral_ciclos", "mismos_ciclos_fpga", "mismo_resultado_fpga")
    for row in repeat:
        real = next(r for r in after if r["foto"] == row["foto"])
        assert real["stages"] == row["ciclos_centroides_id_triad"]
    sample = example(raw_candidate[0])
    data = dict(after=after, pilot=summarize(after),
                repeat=[{k: r[k] for k in keys} for r in repeat], fpga=utilization(),
                example=sample, reconstruction=reconstruction(sample["escena"]["optics"]),
                sourceHashes={CANDIDATE.name: hashlib.sha256(CANDIDATE.read_bytes()).hexdigest()})
    (SITE / "data/ensayos.js").write_text("window.ensayos = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(json.dumps(data["pilot"], indent=2))


if __name__ == "__main__":
    main()
