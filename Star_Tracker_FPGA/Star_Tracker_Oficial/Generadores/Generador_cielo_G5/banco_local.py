"""Puente local del banco G5 para el bitstream Tesis_definitiva (Arty Z7-10)."""

import argparse
import base64
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import struct
import sys
from threading import Lock, Thread
from time import monotonic, time
from urllib.request import urlopen


HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[3] / 'tesis definitiva prueba Bitis' / 'pc'))
from serial_windows import Serial, ports

ANGLE_LIMITS = dict(yaw=(-42.50, 42.50), pitch=(-24.43, 24.43), roll=(0, 360))
ESTADOS_CAPTURA = ('preparando', 'esperando_btn1', 'disparando', 'esperando_imagen', 'recibiendo')
ESTADO_ARM = re.compile(rb'ARM STG5 READY errores=(\d+) descartados=(\d+)( disparo=1)?(?: diag=(\d+))?\r\n')


def valid_pose(value):
    return isinstance(value, dict) and bool(value) and all(
        axis in ANGLE_LIMITS and type(angle) in (int, float) and
        ANGLE_LIMITS[axis][0] <= angle <= ANGLE_LIMITS[axis][1] for axis, angle in value.items())


class Stream:
    def __init__(self, uart, timeout=40):
        self.uart = uart
        self.end = monotonic() + timeout
        self.buffer = bytearray()

    def more(self, stage):
        if monotonic() >= self.end:
            raise TimeoutError(f'Espera agotada en {stage}.')
        self.buffer.extend(self.uart.read())

    def read(self, count, stage):
        while len(self.buffer) < count:
            self.more(stage)
        result = self.buffer[:count]
        del self.buffer[:count]
        return result

    def confirmar_disparo(self):
        limite_captura = self.end
        self.end = min(limite_captura, monotonic() + 2)
        try:
            while (fin := self.buffer.find(b'\n')) < 0 or not self.buffer[:fin].strip():
                if fin >= 0:
                    del self.buffer[:fin + 1]
                else:
                    self.more('la confirmación del disparo por USB')
            respuesta = self.read(fin + 1, 'la confirmación del disparo por USB').strip()
            if respuesta == b'ARM STG5 DISPARO OCUPADO':
                raise ValueError('El ARM sigue ocupado con el disparo anterior.')
            if respuesta != b'ARM STG5 DISPARO OK':
                raise ValueError('El ARM devolvió una confirmación de disparo inválida.')
        finally:
            self.end = limite_captura

    def synchronize(self, por_usb):
        while (offset := self.buffer.find(b'STY1')) < 0:
            del self.buffer[:-3]
            origen = 'El ARM aceptó el disparo, pero la FPGA no entregó imagen' if por_usb else 'Verifica BTN1, la cámara y el programa cargado'
            self.more(f'STY1. {origen}')
        del self.buffer[:offset]


def receive(uart, progress=lambda _: None, stream=None, por_usb=False):
    stream = stream if stream is not None else Stream(uart)
    stream.synchronize(por_usb)
    progress('STY1')
    header = stream.read(12, 'STY1')
    if struct.unpack_from('<HHI', header, 4) != (320, 240, 76800):
        raise ValueError('STY1 no corresponde a una imagen QVGA de este banco.')
    image = stream.read(76801, 'STY1')
    if sum(image[:-1]) & 255 != image[-1]:
        raise ValueError('Suma de verificación STY1 incorrecta.')

    def packet(tag, header_size, size):
        progress(tag)
        start = stream.read(header_size, tag)
        if start[:4] != tag.encode() and (tag != 'STQ2' or start[:4] != b'STQ3'):
            raise ValueError(f'Se esperaba {tag}, se recibió {bytes(start[:4])!r}.')
        full = start + stream.read(size(start) - header_size, tag)
        if sum(full[:-1]) & 255 != full[-1]:
            raise ValueError(f'Suma de verificación {tag} incorrecta.')
        return full

    def centroid_size(start):
        if start[4] > 64:
            raise ValueError('Cantidad de centroides fuera de rango en STC1.')
        return 9 + 16 * start[4]

    centroids = packet('STC1', 8, centroid_size)
    matches = packet('STM1', 4, lambda _: 26)
    attitude = packet('STQ2', 4, lambda inicio: 43 if inicio[:4] == b'STQ3' else 27)
    latencia = None
    if attitude[:4] == b'STQ3':
        etapas = dict(zip(('captura', 'centroides', 'identificacion', 'triad'),
                          struct.unpack_from('<4I', attitude, 26)))
        etapas['total'] = sum(etapas.values())
        latencia = {nombre: dict(ciclos=ciclos, ms=ciclos / 125000)
                    for nombre, ciclos in etapas.items()}
    photo = struct.unpack_from('<I', attitude, 6)[0]
    if photo != struct.unpack_from('<I', matches, 5)[0]:
        raise ValueError('STM1 y STQ2 pertenecen a fotos distintas.')
    if attitude[4] > 1 or matches[4] > 8 or attitude[5] != matches[4]:
        raise ValueError('Validez o número de coincidencias incoherente en STQ2.')
    q = [value / 32768 for value in struct.unpack_from('<4i', attitude, 10)] if attitude[4] else None
    if q is not None and not 0.95 <= sum(value * value for value in q) <= 1.05:
        raise ValueError('Cuaternión válido fuera de norma en STQ2.')
    puntos = [
        dict(indice=i, x=x / 256, y=y / 256, area=area, intensidad=intensidad)
        for i, (x, y, area, intensidad) in enumerate(struct.iter_unpack('<IIII', centroids[8:-1]))
    ]
    pares = [dict(indice_centroide=matches[9 + 2*i], id_catalogo=matches[10 + 2*i])
             for i in range(matches[4])]
    return dict(foto=photo, ancho=320, alto=240, imagen=base64.b64encode(image[:-1]).decode(),
                centroides=centroids[4], desborde=bool(centroids[5]), coincidencias=matches[4],
                lista_centroides=puntos, asociaciones=pares, valida=bool(attitude[4]), cuaternion=q, latencia=latencia)


def consultar_arm(uart):
    uart.write(b's')
    limite = monotonic() + 1.2
    respuesta = bytearray()
    while monotonic() < limite:
        respuesta.extend(uart.read(256))
        if estado := ESTADO_ARM.search(respuesta):
            datos = dict(confirmado=True, errores=int(estado[1]), descartados=int(estado[2]),
                         disparo_usb=bool(estado[3]))
            if estado[4] is not None:
                bits = int(estado[4])
                datos['adquisicion'] = dict(start=bool(bits & 1), sccb_activo=bool(bits & 2),
                    sccb_ok=bool(bits & 4), sccb_error=bool(bits & 8), xclk_listo=bool(bits & 16))
            return datos
        del respuesta[:-160]
    return dict(confirmado=False, disparo_usb=False)


def filas_finales_repetidas(anterior, actual, ancho):
    if anterior is None or len(anterior) != len(actual):
        return 0
    filas = 0
    texturadas = 0
    for inicio in range(len(actual) - ancho, -1, -ancho):
        fila = actual[inicio:inicio + ancho]
        if fila != anterior[inicio:inicio + ancho]:
            break
        filas += 1
        if len(set(fila)) >= 16:
            texturadas += 1
    return filas if texturadas >= 16 else 0


class Bench:
    def __init__(self):
        self.uart = None
        self.mutex = Lock()
        self.data = dict(estado='desconectada', puerto=None, arm=None, detalle=None,
                         captura=0, trama=None, modo=None, disparo_confirmado=None)
        self.result = None
        self.imagen_anterior = None
        self.scene = None
        self.command = None
        self.lectura_pc = None

    def status(self):
        detected = ports()
        state = dict(self.data, puertos=detected, orden_escena=self.command)
        if self.scene:
            state.update(escena_orden_aplicada=self.scene.get('orden'),
                         escena_publicada_ms=self.scene['publicada_ms'])
        if state['puerto'] and not any(entry['port'] == state['puerto'] for entry in detected):
            state.update(estado='desconectada', detalle='Windows dejó de enumerar el puerto.')
        return state

    def disconnect(self):
        if self.uart:
            self.uart.close()
        self.uart = None
        self.imagen_anterior = None
        self.result = None
        self.data.update(estado='desconectada', puerto=None, arm=None, detalle=None,
                         trama=None, modo=None, disparo_confirmado=None)

    def connect(self, port):
        if not isinstance(port, str) or not re.fullmatch(r'COM[1-9][0-9]*', port):
            raise ValueError('Selecciona el puerto COM de la Arty.')
        if port not in (entry['port'] for entry in ports()):
            raise ValueError(f'{port} no está enumerado en Windows.')
        self.disconnect()
        try:
            self.uart = Serial(port, 115200)
            ready = consultar_arm(self.uart)
        except OSError as error:
            self.disconnect()
            self.data['detalle'] = f'{port}: {error}'
            raise
        detail = None if ready['confirmado'] else 'Puerto abierto. El ARM no confirmó el comando s. Se puede intentar recibir con BTN1.'
        self.data.update(estado='conectada', puerto=port, arm=ready, detalle=detail)

    def start(self, reference=None, modo='manual'):
        if not self.uart:
            raise ValueError('Abre primero el puerto de la Arty.')
        if modo not in ('manual', 'usb'):
            raise ValueError('Elige disparo USB o BTN1.')
        if modo == 'usb' and not (self.data['arm'] or {}).get('disparo_usb'):
            raise ValueError('El firmware conectado no confirmó el disparo por USB. Puedes usar BTN1.')
        if reference is None and self.scene:
            reference = self.scene.get('pose')
        if reference is not None and (not valid_pose(reference) or reference.keys() != ANGLE_LIMITS.keys()):
            raise ValueError('La referencia de la captura requiere los tres ángulos válidos.')
        capture = self.data['captura'] + 1
        self.result = None
        self.data.update(estado='preparando', captura=capture, trama=None, detalle=None,
                         modo=modo, disparo_confirmado=None)
        Thread(target=self.acquire, args=(capture, reference, modo), daemon=True).start()

    def acquire(self, capture, reference, modo='manual'):
        try:
            end = monotonic() + 2
            while self.uart.read():
                if monotonic() > end:
                    raise TimeoutError('El puerto sigue recibiendo datos de una captura previa.')
            por_usb = modo == 'usb'
            stream = Stream(self.uart)
            if por_usb:
                self.data.update(estado='disparando', disparo_confirmado=False)
                self.uart.write(b'c')
                stream.confirmar_disparo()
                self.data.update(estado='esperando_imagen', disparo_confirmado=True)
            else:
                self.data.update(estado='esperando_btn1')
            resultado = receive(self.uart, self.receiving, stream, por_usb)
            self.actualizar_diagnostico_arm()
            imagen = base64.b64decode(resultado['imagen'])
            filas = filas_finales_repetidas(self.imagen_anterior, imagen, resultado['ancho'])
            self.imagen_anterior = imagen
            if filas:
                raise ValueError(f"Captura posiblemente retenida. Las últimas {filas} filas repiten la textura de la foto anterior.")
            self.result = dict(resultado, captura=capture, pose_referencia=reference, modo=modo,
                               disparo_confirmado=self.data['disparo_confirmado'])
            self.data.update(estado='recibida', trama='STQ2')
        except (OSError, ValueError) as error:
            self.actualizar_diagnostico_arm()
            self.data.update(estado='error', detalle=str(error))

    def actualizar_diagnostico_arm(self):
        if (self.data['arm'] or {}).get('confirmado'):
            try:
                estado = consultar_arm(self.uart)
            except OSError:
                return
            if estado['confirmado']:
                self.data['arm'] = estado

    def receiving(self, tag):
        self.data.update(estado='recibiendo', trama=tag)

    def set_pose(self, value):
        if self.data['estado'] in ESTADOS_CAPTURA:
            raise ValueError('Espera a que termine la captura para mover el patrón.')
        value = value.copy()
        guides = value.pop('guias', None)
        if guides is not None and type(guides) is not bool:
            raise ValueError('guias debe ser un booleano.')
        if not valid_pose(value):
            raise ValueError('Usa yaw, pitch o roll con valores dentro del rango del generador.')
        unapplied = self.command and (not self.scene or self.scene.get('orden') != self.command['id'])
        pending = self.command['pose'] if unapplied else {}
        if guides is None and unapplied:
            guides = self.command.get('guias')
        self.command = dict(id=1 if self.command is None else self.command['id'] + 1,
                            pose={**pending, **value}, guias=guides)
        return self.command


STATIC = {name: mime for mime, names in (
    ('text/html', ('patron_sintetico.html',)), ('text/css', ('synthetic_pattern.css',)),
    ('text/javascript', ('synthetic_pattern.js', 'central_pattern.js', 'patron_rotacion.js', 'patron_concentrado.js',
                         'patron_rotacion_ui.js', 'capturas_guardadas_ui.js')),
) for name in names}


class Handler(BaseHTTPRequestHandler):
    bench = Bench()

    def log_message(self, *_):
        pass

    def send(self, body, mime, status=200):
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def reply(self, data, status=200):
        self.send(json.dumps(data, ensure_ascii=False).encode(), 'application/json; charset=utf-8', status)

    def is_local(self):
        return self.headers.get('Host') == f'127.0.0.1:{self.server.server_port}'

    def do_GET(self):
        if not self.is_local():
            return self.reply(dict(error='Dirección local incorrecta.'), 403)
        if self.path == '/api/estado':
            return self.reply(self.bench.status())
        if self.path == '/api/muestreo':
            escena = self.bench.scene or {}
            return self.reply(dict(activo=True, escena={
                key: escena[key] for key in ('pose', 'optics', 'patternId', 'guias', 'orden',
                                             'version', 'desplazamiento_mm') if key in escena
            }))
        if self.path == '/api/muestras':
            from calibracion_capturas import muestras_guardadas
            campos = ('id', 'foto', 'fecha', 'valida', 'centroides', 'coincidencias', 'latencia')
            return self.reply([{campo: muestra.get(campo) for campo in campos}
                               for muestra in muestras_guardadas()])
        if self.path == '/api/muestras.csv':
            from calibracion_capturas import csv_muestras
            return self.send(csv_muestras().encode('utf-8-sig'), 'text/csv; charset=utf-8')
        if self.path == '/api/capturas-guardadas':
            if str(HERE) not in sys.path:
                sys.path.insert(0, str(HERE))
            from calibracion_capturas import datos_del_panel
            return self.reply(datos_del_panel(self.bench.scene, self.bench.command, self.bench.lectura_pc))
        if self.path == '/api/resultado' and self.bench.result:
            return self.reply(self.bench.result)
        if self.path == '/api/escena' and self.bench.scene:
            return self.reply({key: value for key, value in self.bench.scene.items() if not key.endswith('_png')})
        if self.path in ('/api/vista-prevista.png', '/api/patron.png') and self.bench.scene:
            key = 'vista_png' if self.path == '/api/vista-prevista.png' else 'patron_png'
            return self.send(base64.b64decode(self.bench.scene[key]), 'image/png')
        if self.path == '/api/captura.pgm' and self.bench.result:
            return self.send(b'P5\n320 240\n255\n' + base64.b64decode(self.bench.result['imagen']), 'image/x-portable-graymap')
        name = 'patron_sintetico.html' if self.path == '/' else self.path.lstrip('/')
        if name in STATIC:
            return self.send((HERE / name).read_bytes(), STATIC[name] + '; charset=utf-8')
        return self.reply(dict(error='Todavía no hay datos disponibles.'), 404)

    def do_POST(self):
        origin = self.headers.get('Origin')
        if not self.is_local() or origin not in (None, f'http://127.0.0.1:{self.server.server_port}'):
            return self.reply(dict(error='Solo se acepta el dashboard local.'), 403)
        if self.headers.get_content_type() != 'application/json':
            return self.reply(dict(error='Se requiere JSON.'), 415)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= (600000 if self.path in ('/api/escena', '/api/lectura-pc') else 1024):
                raise ValueError('Tamaño de petición inválido.')
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError('Se esperaba un objeto JSON.')
            if self.path == '/api/muestras/eliminar':
                from calibracion_capturas import archivar_muestra
                with self.bench.mutex:
                    archivar_muestra(body.get('id'))
                    if (self.bench.lectura_pc or {}).get('id_muestra') == body.get('id'):
                        self.bench.lectura_pc = None
                return self.reply(dict(ok=True))
            if self.path == '/api/lectura-pc':
                from calibracion_capturas import lectura_pc
                from operar_banco import guardar_foto
                resultado = body['resultado']
                lectura = lectura_pc(resultado, {**body['contexto'], 'activo': True})
                with self.bench.mutex:
                    ruta = guardar_foto(resultado)
                    lectura['id_muestra'] = ruta.name
                    self.bench.lectura_pc = lectura
                return self.reply(dict(ruta=str(ruta)))
            if self.path == '/api/escena':
                for key in ('vista_png', 'patron_png'):
                    if not isinstance(body.get(key), str) or not base64.b64decode(body[key], validate=True).startswith(b'\x89PNG\r\n\x1a\n'):
                        raise ValueError('Se esperaba una imagen PNG.')
                ahora = round(time() * 1000)
                anterior = self.bench.scene or {}
                misma_referencia = all(body.get(clave) == anterior.get(clave)
                                       for clave in ('pose', 'vista_png', 'optics'))
                desde = anterior.get('referencia_desde_ms', ahora) if misma_referencia else ahora
                self.bench.scene = dict(body, publicada_ms=ahora, referencia_desde_ms=desde)
                return self.reply(dict(ok=True))
            if not self.bench.mutex.acquire(blocking=False):
                return self.reply(dict(error='Operación en curso.'), 409)
            try:
                active = self.bench.data['estado'] in ESTADOS_CAPTURA
                if active:
                    return self.reply(dict(error='Ya hay una captura en curso.'), 409)
                if self.path == '/api/conectar':
                    self.bench.connect(body.get('puerto'))
                elif self.path == '/api/desconectar':
                    self.bench.disconnect()
                elif self.path == '/api/estimar':
                    self.bench.start(body.get('pose_referencia'), body.get('modo', 'manual'))
                elif self.path == '/api/pose':
                    return self.reply(self.bench.set_pose(body))
                else:
                    return self.reply(dict(error='Operación desconocida.'), 404)
                return self.reply(self.bench.status())
            finally:
                self.bench.mutex.release()
        except (ValueError, OSError, TypeError) as error:
            return self.reply(dict(error=str(error)), 400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--puerto-http', type=int, default=8765)
    parser.add_argument('--estado', action='store_true', help='Muestra solo el estado JSON.')
    parser.add_argument('--abrir', action='store_true', help='Abre el dashboard local.')
    args = parser.parse_args()
    url = f'http://127.0.0.1:{args.puerto_http}'
    if args.estado:
        try:
            with urlopen(url + '/api/estado', timeout=1) as response:
                print(response.read().decode())
        except OSError:
            print(json.dumps(dict(estado='servidor_apagado', puertos=ports())))
        return
    with ThreadingHTTPServer(('127.0.0.1', args.puerto_http), Handler) as server:
        print(f'Laboratorio Star Tracker: {url}', flush=True)
        if args.abrir:
            import webbrowser
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            if Handler.bench.data['estado'] not in ESTADOS_CAPTURA:
                Handler.bench.disconnect()


if __name__ == '__main__':
    main()
