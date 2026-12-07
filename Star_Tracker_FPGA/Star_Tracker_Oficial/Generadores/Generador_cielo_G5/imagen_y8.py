"""Codifica la luminancia QVGA recibida por STY1 como PNG sin pérdida."""
import struct
import zlib


def png_y8(ancho, alto, pixeles):
    if (ancho, alto) != (320, 240) or len(pixeles) != ancho * alto:
        raise ValueError("El cuadro de luminancia no tiene las dimensiones QVGA esperadas.")

    def bloque(tipo, contenido):
        crc = zlib.crc32(tipo + contenido)
        return struct.pack(">I", len(contenido)) + tipo + contenido + struct.pack(">I", crc)

    filas = b"".join(b"\x00" + pixeles[i:i + ancho] for i in range(0, len(pixeles), ancho))
    cabecera = struct.pack(">IIBBBBB", ancho, alto, 8, 0, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + bloque(b"IHDR", cabecera)
              + bloque(b"IDAT", zlib.compress(filas)) + bloque(b"IEND", b""))
