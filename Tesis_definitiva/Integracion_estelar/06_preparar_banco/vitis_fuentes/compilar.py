from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import zipfile
import vitis

carpeta = Path(__file__).resolve().parent.parent
alias = Path("T:/")
if not alias.exists():
    subprocess.run(["subst", "T:", str(carpeta)], check=True)
if not alias.samefile(carpeta):
    raise RuntimeError("T: ya está asignado a otra carpeta.")

herramientas = Path("C:/AMDDesignTools/2025.2/Vitis/gnu/aarch32/nt/gcc-arm-none-eabi/bin")
os.environ["PATH"] = str(herramientas) + os.pathsep + os.environ["PATH"]
nombre_plataforma = "plataforma_tesis"
nombre_aplicacion = "receptor_tesis_banco"
dominio = "standalone_ps7_cortexa9_0"
revision = alias / "disparo_pc"
salida = revision / "entrega"
salida.mkdir(parents=True, exist_ok=True)
espacio = revision / "vitis"
espacio.mkdir(exist_ok=True)
xsa = revision / "hardware/tesis_definitiva.xsa"

with zipfile.ZipFile(xsa) as paquete:
    hwh = paquete.read("design_1.hwh")
    for firma in (b'NAME="PCW_UART0_UART0_IO" VALUE="MIO 14 .. 15"',
                  b'NAME="PCW_UART1_UART1_IO" VALUE="EMIO"',
                  b'NAME="PCW_GPIO_EMIO_GPIO_ENABLE" VALUE="1"',
                  b'NAME="PCW_GPIO_EMIO_GPIO_WIDTH" VALUE="5"'):
        if firma not in hwh:
            raise RuntimeError("El XSA no tiene las conexiones UART y GPIO esperadas.")
    bits = [nombre for nombre in paquete.namelist() if nombre.endswith(".bit")]
    bit = xsa.parent / "tesis_definitiva.bit"
    if len(bits) != 1 or paquete.read(bits[0]) != bit.read_bytes():
        raise RuntimeError("El BIT exportado y el BIT del XSA difieren.")
    (salida / "ps7_init.tcl").write_bytes(paquete.read("ps7_init.tcl"))

cliente = vitis.create_client()
try:
    cliente.set_workspace(path=str(espacio))
    directorio_plataforma = espacio / nombre_plataforma
    if (directorio_plataforma / "vitis-comp.json").is_file():
        plataforma = cliente.get_component(name=nombre_plataforma)
        anterior = directorio_plataforma / "hw" / xsa.name
        if not anterior.is_file() or anterior.read_bytes() != xsa.read_bytes():
            plataforma.update_hw(hw_design=str(xsa))
    else:
        plataforma = cliente.create_platform_component(
            name=nombre_plataforma, hw_design=str(xsa), os="standalone",
            cpu="ps7_cortexa9_0", domain_name=dominio
        )
    plataforma.build()
    xpfm = directorio_plataforma / "export" / nombre_plataforma / f"{nombre_plataforma}.xpfm"
    if not xpfm.is_file():
        raise RuntimeError("Vitis no generó la plataforma XPFM.")
    print(f"PASS_PLATAFORMA_TESIS {xpfm}", flush=True)

    directorio_app = espacio / nombre_aplicacion
    if (directorio_app / "vitis-comp.json").is_file():
        aplicacion = cliente.get_component(name=nombre_aplicacion)
    else:
        aplicacion = cliente.create_app_component(
            name=nombre_aplicacion, platform=str(xpfm), domain=dominio, template="empty_application"
        )
    fuente = alias / "vitis_fuentes/main.c"
    shutil.copy2(fuente, directorio_app / "src/main.c")
    elf = directorio_app / "build" / f"{nombre_aplicacion}.elf"
    elf.unlink(missing_ok=True)
    aplicacion.build()
    if not elf.is_file():
        raise RuntimeError("Vitis no generó el ejecutable ELF.")
    destino = salida / elf.name
    shutil.copy2(elf, destino)
    archivos = [xsa, bit, destino, fuente, salida / "ps7_init.tcl"]
    huellas = {archivo.relative_to(alias).as_posix(): hashlib.sha256(archivo.read_bytes()).hexdigest()
               for archivo in archivos}
    (salida / "sha256.json").write_text(json.dumps(huellas, indent=2) + "\n", encoding="utf-8")
    print(f"PASS_VITIS_DISPARO_PC {destino}", flush=True)
finally:
    vitis.dispose()
