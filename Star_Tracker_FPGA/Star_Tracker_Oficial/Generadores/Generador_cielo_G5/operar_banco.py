import argparse
import base64
from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from time import monotonic, sleep
from urllib.request import urlopen

from PIL import Image

from banco_local import Serial, Stream, consultar_arm, receive


CARPETA = Path(__file__).resolve().parent
REPOSITORIO = CARPETA.parents[3]
URL = "http://127.0.0.1:8766"
CARGADOR = REPOSITORIO / "Tesis_definitiva/Integracion_estelar/06_preparar_banco/vitis_fuentes/cargar_disparo_pc.tcl"


def banco_listo():
    try:
        with urlopen(URL + "/api/capturas-guardadas", timeout=2) as respuesta:
            return "captura" in json.load(respuesta)
    except (OSError, ValueError):
        return False


def iniciar_banco():
    if banco_listo():
        return
    servidor = subprocess.Popen(
        [sys.executable, "-B", str(CARPETA / "banco_local.py"), "--puerto-http", "8766"],
        cwd=CARPETA,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    limite = monotonic() + 5
    while servidor.poll() is None and monotonic() < limite:
        if banco_listo():
            return
        sleep(0.3)
    raise RuntimeError("El Banco G5 no respondió en el puerto 8766.")


def cargar_arty():
    xsdb = shutil.which("xsdb.bat")
    if not xsdb:
        instalacion = Path("C:/AMDDesignTools/2025.2/Vitis/bin/xsdb.bat")
        if not instalacion.is_file():
            raise RuntimeError("No se encontró XSDB de Vitis 2025.2.")
        xsdb = str(instalacion)
    subprocess.run([xsdb, str(CARGADOR)], cwd=REPOSITORIO, check=True)


def guardar_foto(resultado):
    nombre = "Captura_G5_" + datetime.now().strftime("%Y%m%d_%H%M%S")
    salida = REPOSITORIO / "output" / nombre
    salida.mkdir(parents=True)
    pixeles = base64.b64decode(resultado.pop("imagen"), validate=True)
    Image.frombytes("L", (resultado["ancho"], resultado["alto"]), pixeles).save(salida / "foto.png")
    temporal = salida / "resultado.tmp"
    temporal.write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")
    temporal.replace(salida / "resultado.json")
    return salida


def tomar_foto(puerto):
    with Serial(puerto, 115200) as uart:
        if not consultar_arm(uart).get("disparo_usb"):
            raise RuntimeError("La Arty no respondió. Usa C para cargarla si acabas de encenderla.")
        flujo = Stream(uart)
        uart.write(b"c")
        flujo.confirmar_disparo()
        resultado = receive(uart, stream=flujo, por_usb=True)
    salida = guardar_foto(resultado)
    actitud = "válida" if resultado["valida"] else "inválida"
    print(f"Foto {resultado['foto']} · {resultado['coincidencias']} coincidencias · actitud {actitud}")
    print(salida)


def main():
    opciones = argparse.ArgumentParser(description="Inicio y disparo UART del Banco Óptico G5.")
    opciones.add_argument("--puerto", default="COM3")
    puerto = opciones.parse_args().puerto
    iniciar_banco()
    print(f"Banco G5 · {puerto}\n{URL}/patron_sintetico.html")
    while True:
        opcion = input("\nEnter: tomar foto en 5 s · C: cargar Arty · A: abrir banco · S: salir\n> ").strip().lower()
        try:
            if opcion == "s":
                return
            if opcion == "a":
                os.startfile(URL + "/patron_sintetico.html")
            elif opcion == "c":
                cargar_arty()
            elif opcion == "":
                print("Vuelve al patrón a pantalla completa. La foto se dispara en 5 segundos.", flush=True)
                sleep(5)
                tomar_foto(puerto)
        except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as error:
            print(f"Error del banco: {error}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError) as error:
        sys.exit(str(error))
    except (EOFError, KeyboardInterrupt):
        pass
