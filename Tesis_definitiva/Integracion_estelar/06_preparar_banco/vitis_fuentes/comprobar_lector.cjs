const assert = require('node:assert/strict');
const { readPhotos } = require('../../leer_uart.cjs');

function trama(firma, longitud) {
  const paquete = Buffer.alloc(longitud);
  paquete.write(firma);
  return paquete;
}

function cerrar(paquete) {
  const inicio = paquete.toString('ascii', 0, 4) === 'STY1' ? 12 : 0;
  paquete[paquete.length - 1] = paquete.subarray(inicio, -1)
    .reduce((suma, byte) => (suma + byte) & 255, 0);
  return paquete;
}

const foto = trama('STY1', 76813);
foto.writeUInt16LE(320, 4);
foto.writeUInt16LE(240, 6);
foto.writeUInt32LE(76800, 8);
foto.fill(72, 12, foto.length - 1);

const centroides = trama('STC1', 9 + 16 * 64);
centroides[4] = 64;
centroides.writeUInt32LE(256 * 5 + 128, 8);
centroides.writeUInt32LE(256 * 10, 12);
centroides.writeUInt32LE(12, 16);
centroides.writeUInt32LE(200, 20);

const identificacion = trama('STM1', 26);
identificacion[4] = 8;
identificacion.writeUInt32LE(17, 5);
for (let indice = 0; indice < 8; ++indice) {
  identificacion[9 + 2 * indice] = indice;
  identificacion[10 + 2 * indice] = indice + 41;
}

const actitud = trama('STQ2', 27);
actitud[4] = 1;
actitud[5] = 8;
actitud.writeUInt32LE(17, 6);
actitud.writeInt32LE(32768, 10);
actitud.writeInt32LE(-1024, 14);

const conjunto = Buffer.concat([foto, centroides, identificacion, actitud].map(cerrar));
assert.equal(conjunto.length, 77899);
const [resultado] = readPhotos(conjunto);
assert.equal(resultado.ancho, 320);
assert.equal(resultado.alto, 240);
assert.equal(resultado.centroides.length, 64);
assert.equal(resultado.coincidencias.length, 8);
assert.deepEqual(resultado.coincidencias[0], { indice: 0, id: 41, x: 5.5, y: 10 });
assert.deepEqual(resultado.actitud.cuaternion, [1, -0.03125, 0, 0]);
assert.equal(resultado.foto, 17);
assert.throws(() => readPhotos(conjunto.subarray(0, -1)), /STQ2 incompleta/);

const alterado = Buffer.from(conjunto);
alterado[76813] ^= 1;
assert.throws(() => readPhotos(alterado), /Cabecera UART inválida/);
const errorChecksum = Buffer.from(conjunto);
errorChecksum[40] ^= 1;
assert.throws(() => readPhotos(errorChecksum), /Checksum STY1 incorrecto/);

actitud.writeUInt32LE(18, 6);
assert.throws(() => readPhotos(Buffer.concat([conjunto.subarray(0, -27), cerrar(actitud)])),
  /Número de foto inconsistente/);
actitud.writeUInt32LE(17, 6);
actitud[4] = 0;
actitud[5] = 0;
actitud.fill(0, 10, 26);
const [lectura] = readPhotos(Buffer.concat([conjunto.subarray(0, -27), cerrar(actitud)]));
assert.equal(lectura.actitud.valida, false);
assert.equal(lectura.actitud.cuaternion, null);
console.log('PASS_DECODIFICADOR_UART STY1 STC1 STM1 STQ2 77899 bytes; truncado, cabecera, checksum, foto y actitud inválida comprobados.');
