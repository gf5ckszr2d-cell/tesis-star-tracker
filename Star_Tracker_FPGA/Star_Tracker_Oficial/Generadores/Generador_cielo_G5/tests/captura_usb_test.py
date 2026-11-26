import base64
from pathlib import Path
import runpy
import struct
import unittest
from collections import deque
from unittest.mock import patch

banco = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'banco_local.py'))
Bench = banco['Bench']
ARM = b'\r\nARM STG5 READY errores=2 descartados=1 disparo=1 diag=23\r\n'
ACEPTADO = b'\r\nARM STG5 DISPARO OK\r\n'


def cerrar(trama):
    return trama + bytes([sum(trama) % 256])


def tramas(negra=False):
    imagen = b'STY1' + struct.pack('<HHI', 320, 240, 76800) + bytes(76801)
    punto = b'' if negra else struct.pack('<IIII', 256*10 + 128, 256*20, 3, 621)
    centroides = cerrar(b'STC1' + bytes([not negra, not negra, 0, 0]) + punto)
    identificacion = cerrar(b'STM1' + bytes(1) + struct.pack('<I', 7) + b'\xff'*16)
    actitud = cerrar(b'STQ2' + bytes(2) + struct.pack('<I', 7) + bytes(16))
    return imagen + centroides + identificacion + actitud


class Puerto:
    def __init__(self, captura, respuesta=ACEPTADO, manual=False, estado=ARM):
        self.captura = captura
        self.respuesta = respuesta
        self.estado = estado
        self.enviado = []
        self.cola = deque([b''])
        if manual:
            self.agregar(captura)

    def agregar(self, datos):
        self.cola.extend(datos[i:i+137] for i in range(0, len(datos), 137))

    def write(self, datos):
        self.enviado.append(datos)
        if datos == b'c':
            self.agregar(self.respuesta + self.captura)
        if datos == b's':
            self.agregar(self.estado)

    def read(self, limite=None):
        return self.cola.popleft() if self.cola else b''


class PruebasCaptura(unittest.TestCase):
    def test_repeticion_del_final_con_textura(self):
        comparar = banco['filas_finales_repetidas']
        imagen = bytes(range(256)) * 300
        parcial = bytes(1600) + imagen[1600:]
        self.assertEqual(comparar(imagen, parcial, 320), 235)
        self.assertEqual(comparar(bytes(76800), bytes(76800), 320), 0)
        self.assertEqual(comparar(None, parcial, 320), 0)
        self.assertEqual(comparar(imagen, imagen[::-1], 320), 0)

    def ejecutar(self, puerto, modo='usb'):
        b = Bench()
        b.uart = puerto
        b.data['arm'] = dict(confirmado=True, disparo_usb=True)
        b.acquire(1, None, modo)
        return b

    def test_un_disparo_y_una_foto_con_diagnostico(self):
        puerto = Puerto(tramas())
        b = self.ejecutar(puerto)
        self.assertEqual(puerto.enviado, [b'c', b's'])
        self.assertEqual(b.data['estado'], 'recibida')
        self.assertTrue(b.result['disparo_confirmado'])
        self.assertEqual(b.result['foto'], 7)
        self.assertTrue(b.result['desborde'])
        self.assertEqual(b.data['arm']['errores'], 2)
        self.assertEqual(b.data['arm']['descartados'], 1)
        self.assertEqual(b.data['arm']['adquisicion'],
                         dict(start=True, sccb_activo=True, sccb_ok=True,
                              sccb_error=False, xclk_listo=True))
        self.assertEqual(b.result['lista_centroides'],
                         [dict(indice=0, x=10.5, y=20, area=3, intensidad=621)])

    def test_manual_y_foto_negra_valida(self):
        puerto = Puerto(tramas(negra=True), manual=True)
        b = self.ejecutar(puerto, 'manual')
        self.assertEqual(puerto.enviado, [b's'])
        self.assertEqual(b.data['estado'], 'recibida')
        self.assertIsNone(b.result['cuaternion'])
        self.assertEqual(b.result['centroides'], 0)
        self.assertEqual(base64.b64decode(b.result['imagen']), bytes(76800))

    def test_arm_ocupado(self):
        puerto = Puerto(b'', b'\r\nARM STG5 DISPARO OCUPADO\r\n')
        b = self.ejecutar(puerto)
        self.assertEqual(b.data['estado'], 'error')
        self.assertIn('ocupado', b.data['detalle'])
        self.assertFalse(b.data['disparo_confirmado'])

    def test_disparo_confirmado_pero_error_checksum(self):
        corrupta = bytearray(tramas())
        corrupta[12] = 1
        b = self.ejecutar(Puerto(corrupta))
        self.assertEqual(b.data['estado'], 'error')
        self.assertTrue(b.data['disparo_confirmado'])
        self.assertIn('STY1 incorrecta', b.data['detalle'])
        self.assertIsNone(b.result)

    def test_firmwares_anteriores_conservan_btn1(self):
        b = Bench()
        b.uart = Puerto(b'')
        b.data['arm'] = dict(confirmado=True, disparo_usb=False)
        with self.assertRaisesRegex(ValueError, 'no confirmó el disparo'):
            b.start(modo='usb')
        self.assertEqual(b.uart.enviado, [])

    def test_timeout_por_etapa(self):
        espacio = Bench.acquire.__globals__
        for respuesta, esperado in [(b'', 'confirmación del disparo'), (ACEPTADO, 'STY1')]:
            with self.subTest(esperado=esperado):
                reloj = iter(x / 2 for x in range(200))
                with patch.dict(espacio, monotonic=lambda: next(reloj)):
                    b = self.ejecutar(Puerto(b'', respuesta))
                self.assertEqual(b.data['estado'], 'error')
                self.assertIn(esperado, b.data['detalle'])


if __name__ == '__main__':
    unittest.main()
