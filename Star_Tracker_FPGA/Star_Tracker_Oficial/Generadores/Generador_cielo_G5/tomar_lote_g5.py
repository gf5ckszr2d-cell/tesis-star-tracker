import argparse
import io
import json
import random
from contextlib import redirect_stdout
from datetime import datetime
from pathlib import Path
from time import monotonic, sleep
from urllib.request import Request, urlopen

from operar_banco import REPOSITORIO, URL, tomar_foto


def consultar(ruta, datos=None):
    cuerpo = None if datos is None else json.dumps(datos).encode()
    peticion = Request(URL + ruta, data=cuerpo, headers={"Content-Type": "application/json"})
    with urlopen(peticion, timeout=5) as respuesta:
        return json.load(respuesta)


def fijar_pose(pose):
    orden = consultar("/api/pose", {**pose, "guias": False})["id"]
    limite = monotonic() + 12
    while monotonic() < limite:
        escena = consultar("/api/escena")
        if escena.get("orden") == orden and escena.get("pose") == pose and escena.get("guias") is False:
            sleep(0.6)
            return
        sleep(0.25)
    raise RuntimeError(f"El navegador no confirmó la pose {pose}.")


def disparar(puerto):
    consola = io.StringIO()
    with redirect_stdout(consola):
        tomar_foto(puerto)
    carpeta = Path(consola.getvalue().strip().splitlines()[-1])
    resultado = json.loads((carpeta / "resultado.json").read_text(encoding="utf-8"))
    return carpeta.name, resultado


def main():
    parser = argparse.ArgumentParser(description="Captura poses aleatorias con el Banco Óptico G5.")
    parser.add_argument("--cantidad", type=int, default=100)
    parser.add_argument("--puerto", default="COM3")
    parser.add_argument("--semilla", type=int)
    parser.add_argument("--repetir", type=Path, help="Registro JSONL con las poses que se repetirán en su orden original.")
    args = parser.parse_args()
    if args.cantidad < 1:
        parser.error("--cantidad debe ser positiva")

    referencias = []
    if args.repetir:
        with args.repetir.open(encoding="utf-8-sig") as original:
            referencias = [fila for linea in original if (fila := json.loads(linea)).get("n")]
        if not referencias or any(not fila.get("pose") for fila in referencias):
            parser.error("El registro debe contener fotos con poses guardadas.")
        args.cantidad = len(referencias)

    consultar("/api/estado")
    semilla = args.semilla if args.semilla is not None else random.SystemRandom().getrandbits(32)
    azar = random.Random(semilla)
    salida = REPOSITORIO / "output" / f"Lote_G5_{args.cantidad}_{datetime.now():%Y%m%d_%H%M%S_%f}.jsonl"
    guardadas = validas = fallos = 0
    recuperadas, regresiones = [], []
    print(f"Semilla {semilla} · Registro {salida}", flush=True)
    with salida.open("x", encoding="utf-8") as archivo:
        for intento in range(1, args.cantidad + 11):
            referencia = referencias[guardadas] if referencias else None
            pose = referencia["pose"] if referencia else {
                "pitch": round(azar.uniform(-15, 15), 2),
                "yaw": round(azar.uniform(-24, 24), 2),
                "roll": round(azar.uniform(0, 360), 2),
            }
            try:
                fijar_pose(pose)
                carpeta, resultado = disparar(args.puerto)
                if resultado.get("escena", {}).get("pose") != pose:
                    raise RuntimeError("La foto guardada tiene una referencia distinta de la pose solicitada.")
                guardadas += 1
                validas += int(resultado["valida"])
                fallos = 0
                fila = {
                    "n": guardadas, "id": carpeta, "foto": resultado["foto"], "pose": pose,
                    "valida": resultado["valida"], "centroides": resultado["centroides"],
                    "coincidencias": resultado["coincidencias"], "latencia": resultado.get("latencia"),
                    "error_angular": (resultado.get("comparacion") or {}).get("error_angular"),
                }
                if referencia:
                    fila["base"] = {k: referencia.get(k) for k in
                                    ("foto", "id", "valida", "coincidencias", "error_angular", "latencia")}
                    if resultado["valida"] and not referencia["valida"]:
                        recuperadas.append(referencia["foto"])
                    elif referencia["valida"] and not resultado["valida"]:
                        regresiones.append(referencia["foto"])
            except (OSError, ValueError, RuntimeError) as error:
                fallos += 1
                fila = {"pose": pose, "error": str(error)}
                print(f"Intento {intento}: {error}", flush=True)
            archivo.write(json.dumps(dict(fila, intento=intento, semilla=semilla)) + "\n")
            archivo.flush()
            if "n" in fila and (guardadas % 10 == 0 or guardadas == args.cantidad):
                print(f"{guardadas}/{args.cantidad} fotos · {validas} actitudes válidas", flush=True)
            if guardadas == args.cantidad or fallos >= 3:
                break
    print(f"Guardadas {guardadas}/{args.cantidad} · válidas {validas}\n{salida}", flush=True)
    if referencias:
        print(f"Fotos base recuperadas: {recuperadas}\nFotos base que pasaron a inválidas: {regresiones}", flush=True)
    return int(guardadas != args.cantidad)


if __name__ == "__main__":
    raise SystemExit(main())
