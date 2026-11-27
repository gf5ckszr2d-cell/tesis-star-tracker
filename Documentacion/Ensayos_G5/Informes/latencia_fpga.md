# Latencia por captura en la Arty

La rama de latencia conserva el commit del Hito 2 (`dedf076`) como base. La consola imprime los ciclos y milisegundos de cada etapa y guarda los mismos valores en `resultado.json`.

A 125 MHz, cada ciclo mide 8 ns. El contador registra cuatro intervalos consecutivos desde el inicio de adquisición hasta que TRIAD entrega su resultado. La suma incluye la adquisición, los centroides, la identificación y TRIAD. La espera del primer VSYNC, la configuración SCCB y la transmisión UART quedan fuera de esa suma. Si la cámara rechaza un cuadro y vuelve a adquirirlo sin salir de la fase de adquisición, ese tiempo forma parte de captura.

Las primeras tres tramas UART conservan su formato. La última pasa de STQ2 a STQ3 y conserva los primeros 26 bytes de datos, salvo el identificador de versión. Agrega cuatro enteros de 32 bits en orden de captura, centroides, identificación y TRIAD, de menor a mayor byte. El último byte es la suma módulo 256 de los 42 anteriores. El receptor admite ambas versiones y calcula la suma con los valores recibidos.

## Candidato para el segundo lote G5

El lote base Lote_G5_100_20261126_180315.jsonl contiene 100 fotos físicas, con 79 actitudes válidas. XSim repitió únicamente las 21 inválidas con sus centroides guardados. Aumentar 25 % la tolerancia de cuerdas recuperó las fotos 57, 59, 66, 122 y 126. En la foto 83, TRIAD calculó una actitud con 0,34° de error, pero un residuo cuadrático de 93 019 superó el límite de 65 536. La variante combinada aceptó seis de las 21 tomas con el umbral de TRIAD en 95 000.

Se precalculó en la tabla de pares el aumento como valor + floor(valor / 4). Para el ensayo físico, tomar_lote_g5.py --repetir conserva los mismos giros y registra cada resultado junto a su foto de referencia.

En la repetición física Lote_G5_100_20261126_183816_142016.jsonl se verificaron 100 imágenes y la igualdad de las 100 poses en orden. Se pasó de 79 a 84 actitudes válidas, con cinco recuperaciones (57, 59, 66, 122 y 126 según la numeración base) y ninguna regresión de validez. En las 79 poses válidas en ambas versiones el error angular medio fue 0,78930° y 0,78941°, respectivamente. La pose base 83 siguió inválida con ocho asociaciones en la captura nueva. El diseño candidato cerró timing con setup +0,011 ns y hold +0,031 ns.
