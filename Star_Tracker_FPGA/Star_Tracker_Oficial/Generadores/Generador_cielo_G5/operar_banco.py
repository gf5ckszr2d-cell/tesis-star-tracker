import argparse
import base64
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
from time import monotonic, sleep
from urllib.request import Request, urlopen

from banco_local import Serial, Stream, consultar_arm, ports, receive
from imagen_y8 import png_y8


CARPETA = Path(__file__).resolve().parent
REPOSITORIO = CARPETA.parents[3]
HTTP_PORT = int(os.environ.get("BANCO_G5_HTTP", "8766"))
URL = f"http://127.0.0.1:{HTTP_PORT}"
CARGADOR = REPOSITORIO / "Tesis_definitiva/Integracion_estelar/06_preparar_banco/vitis_fuentes/cargar_disparo_pc.tcl"
BITSTREAM_G5 = REPOSITORIO / "output/g5_anclaje_interior/tesis_definitiva.bit"
METADATOS_G5 = REPOSITORIO / "Documentacion/Ensayos_G5/DoE_02/Resultado_final/metadatos.json"


def verificar_version_final(bitstream):
    if bitstream.resolve() != BITSTREAM_G5.resolve():
        return
    datos = json.loads(METADATOS_G5.read_text(encoding="utf-8-sig"))
    firmware = CARGADOR.parent.parent / "disparo_pc/entrega/receptor_tesis_banco.elf"
    for archivo, clave in [(bitstream, "sha256"), (CARGADOR, "cargador_sha256"),
                           (firmware, "firmware_sha256")]:
        huella = hashlib.sha256(archivo.read_bytes()).hexdigest()
        if huella != datos[clave]:
            raise RuntimeError(f"El archivo no coincide con la campaña final: {archivo.name}")


def seleccionar_puerto(explicito=None):
    if explicito:
        return explicito
    encontrados = sorted({dato["port"] for dato in ports()})
    if len(encontrados) == 1:
        return encontrados[0]
    if not encontrados:
        raise RuntimeError("No se detectó un puerto COM. Conecta la Arty y vuelve a pulsar C.")
    print("Puertos COM detectados: " + ", ".join(encontrados))
    elegido = input("Puerto de la Arty, o Enter para cancelar la carga: ").strip().upper()
    if elegido not in encontrados:
        raise RuntimeError("Carga cancelada. Pulsa C cuando identifiques el puerto de la Arty.")
    return elegido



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
        [sys.executable, "-B", str(CARPETA / "banco_local.py"), "--puerto-http", str(HTTP_PORT)],
        cwd=CARPETA,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    limite = monotonic() + 5
    while servidor.poll() is None and monotonic() < limite:
        if banco_listo():
            return
        sleep(0.3)
    raise RuntimeError(f"El Banco G5 no respondió en el puerto {HTTP_PORT}.")


def verificar_servidor_jtag():
    direccion = ("127.0.0.1", 3121)
    try:
        with socket.create_connection(direccion, timeout=0.3):
            return
    except OSError:
        pass
    servidor = shutil.which("hw_server.bat") or Path(
        "C:/AMDDesignTools/2025.2/Vivado/bin/hw_server.bat")
    if not Path(servidor).is_file():
        raise RuntimeError("Inicia el servidor JTAG de Vivado en 127.0.0.1:3121.")
    subprocess.Popen([str(servidor), "-stcp:127.0.0.1:3121", "-p0", "-I180"],
                     cwd=REPOSITORIO, creationflags=subprocess.CREATE_NO_WINDOW,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    limite = monotonic() + 8
    while monotonic() < limite:
        try:
            with socket.create_connection(direccion, timeout=0.3):
                return
        except OSError:
            sleep(0.2)
    raise RuntimeError("El servidor JTAG local no respondió en el puerto 3121.")


def cargar_arty(hito=False, bitstream=BITSTREAM_G5):
    xsdb = shutil.which("xsdb.bat")
    if not xsdb:
        instalacion = Path("C:/AMDDesignTools/2025.2/Vitis/bin/xsdb.bat")
        if not instalacion.is_file():
            raise RuntimeError("No se encontró XSDB de Vitis 2025.2.")
        xsdb = str(instalacion)
    argumentos = [xsdb, str(CARGADOR)]
    if not hito:
        if not bitstream.is_file():
            raise RuntimeError(f"No se encontró el bitstream G5: {bitstream}")
        verificar_version_final(bitstream)
        argumentos.append(str(bitstream))
    verificar_servidor_jtag()
    subprocess.run(argumentos, cwd=REPOSITORIO, check=True)


def verificar_disparo(puerto):
    limite = monotonic() + 8
    while monotonic() < limite:
        with Serial(puerto, 115200) as uart:
            if consultar_arm(uart).get("disparo_usb"):
                return
        sleep(0.3)
    raise RuntimeError(f"La Arty no confirmó disparo USB en {puerto}.")


def guardar_foto(resultado):
    ancho, alto = resultado["ancho"], resultado["alto"]
    pixeles = base64.b64decode(resultado.pop("imagen"), validate=True)
    imagen = png_y8(ancho, alto, pixeles)
    nombre = "Captura_G5_" + datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    salida = REPOSITORIO / "output" / nombre
    salida.mkdir(parents=True)
    (salida / "foto.png").write_bytes(imagen)
    temporal = salida / "resultado.tmp"
    temporal.write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")
    temporal.replace(salida / "resultado.json")
    return salida


def tomar_foto(puerto, escena_esperada=None):
    iniciar_banco()
    with Serial(puerto, 115200) as uart:
        if not consultar_arm(uart).get("disparo_usb"):
            raise RuntimeError("La Arty no respondió. Usa C para cargarla si acabas de encenderla.")
        with urlopen(URL + "/api/muestreo", timeout=3) as respuesta:
            contexto = json.load(respuesta)
        if escena_esperada is not None:
            escena = contexto.get("escena", {})
            if any(escena.get(k) != v for k, v in escena_esperada.items()):
                raise EscenaCambiada("El patrón cambió antes del disparo. Revisa la ventana del G5.")
        flujo = Stream(uart)
        uart.write(b"c")
        flujo.confirmar_disparo()
        resultado = receive(uart, stream=flujo, por_usb=True)
    peticion = Request(URL + "/api/lectura-pc",
                       data=json.dumps(dict(resultado=resultado, contexto=contexto)).encode(),
                       headers={"Content-Type": "application/json"})
    with urlopen(peticion, timeout=5) as respuesta:
        salida = json.load(respuesta).get("ruta")
    actitud = "válida" if resultado["valida"] else "inválida"
    print(f"Foto {resultado['foto']} · {resultado['coincidencias']} coincidencias · actitud {actitud}")
    if resultado.get("latencia"):
        for etapa, medida in resultado["latencia"].items():
            print(f"{etapa}: {medida['ms']:.6f} ms ({medida['ciclos']} ciclos)")
    print(salida or "Captura disponible en el navegador · muestreo desactivado")
    return Path(salida) if salida else None


class EscenaCambiada(RuntimeError):
    pass


def main():
    opciones = argparse.ArgumentParser(description="Lanzador del banco óptico G5.")
    opciones.add_argument("--puerto", help="Puerto COM de la Arty. Si hay uno solo, se detecta.")
    opciones.add_argument("--bitstream", type=Path, help="Ruta alternativa al bitstream G5.")
    modo = opciones.add_mutually_exclusive_group()
    modo.add_argument("--menu", action="store_true", help="Abre solo el menú, sin cargar la Arty.")
    modo.add_argument("--solo-pantalla", action="store_true", help="Abre el patrón sin cargar la Arty.")
    modo.add_argument("--doe", action="store_true", help="Ejecuta la campaña factorial G5.")
    modo.add_argument("--dirigida", action="store_true", help="Ejecuta la tanda de 30 tomas.")
    modo.add_argument("--piloto", type=Path, help="Ejecuta el plan de 100 poses aleatorias en JSONL.")
    args = opciones.parse_args()
    iniciar_banco()
    bitstream = (args.bitstream or BITSTREAM_G5).resolve()
    puerto = args.puerto
    if args.doe or args.dirigida or args.piloto:
        from campana_doe_g5 import ejecutar
        return ejecutar(seleccionar_puerto(puerto), bitstream, dirigida=args.dirigida, piloto=args.piloto)

    def cargar_desde_menu():
        nonlocal puerto
        puerto = seleccionar_puerto(puerto)
        cargar_arty(bitstream=bitstream)
        verificar_disparo(puerto)
        print(f"Arty lista para tomar fotos en {puerto}.")

    print(f"Banco G5 · {URL}/patron_sintetico.html")
    if not args.menu:
        os.startfile(URL + "/patron_sintetico.html")
        if args.solo_pantalla:
            return
        try:
            cargar_desde_menu()
        except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as error:
            print(f"Carga inicial pendiente: {error}")

    while True:
        opcion = input("\nEnter: tomar foto · C: cargar Arty · A: abrir patrón · D: DoE de 216 · T: tanda de 30 · S: salir\n> ").strip().lower()
        try:
            if opcion == "s":
                return
            if opcion == "a":
                os.startfile(URL + "/patron_sintetico.html")
            elif opcion == "c":
                cargar_desde_menu()
            elif opcion in ("d", "t"):
                from campana_doe_g5 import ejecutar
                ejecutar(seleccionar_puerto(puerto), bitstream, dirigida=opcion == "t")
            elif opcion == "":
                tomar_foto(seleccionar_puerto(puerto))
        except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as error:
            print(f"Error del banco: {error}")


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
    except (EOFError, KeyboardInterrupt):
        pass
