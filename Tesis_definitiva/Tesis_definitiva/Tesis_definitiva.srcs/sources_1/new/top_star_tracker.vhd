library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

entity top_star_tracker is
    port (
        clk   : in std_logic;
        reset : in std_logic;
        start : in std_logic;

        SCL : out std_logic;
        SDA : inout std_logic;

        cam_reset : out std_logic;
        xclk      : out std_logic;
        pclk      : in std_logic;

        vsync : in std_logic;
        href  : in std_logic;
        datos : in std_logic_vector(7 downto 0);

        tx : out std_logic;

        reloj_listo : out std_logic;

        busy  : out std_logic;
        done  : out std_logic;
        error : out std_logic
    );
end entity;

architecture rtl of top_star_tracker is
    use work.matematica_actitud_pkg.all;
    constant UMBRAL : natural := 45;
    type estados is (
        ESPERAR_RESULTADO, IDENTIFICAR, RESOLVER_ACTITUD, ENVIAR_IMAGEN,
        ENVIAR_CENTROIDES, ENVIAR_COINCIDENCIAS, ENVIAR_ACTITUD
    );
    signal estado : estados := ESPERAR_RESULTADO;
    signal resultado_listo, liberar_imagen : std_logic;
    signal direccion_lectura : unsigned(16 downto 0);
    signal dato_lectura : std_logic_vector(7 downto 0);
    signal cantidad : integer range 0 to 64;
    signal x, y, area : unsigned(16 downto 0);
    signal intensidad : unsigned(24 downto 0);
    signal overflow : std_logic;
    signal enviar_foto : std_logic := '0';
    signal fin_foto, inicio_lista, fin_lista : std_logic;
    signal inicio_uart_foto, inicio_uart_lista, inicio_uart : std_logic;
    signal dato_uart_foto, dato_uart_lista, dato_uart : std_logic_vector(7 downto 0);
    signal uart_busy, uart_done : std_logic;
    signal indice_det, indice_uart : integer range 0 to 63;
    signal indice_id : unsigned(7 downto 0);
    signal estrella_valida, comenzar_foto, lista_id : std_logic;
    signal fin_id, exito_id, coincidencia_valida : std_logic;
    signal cantidad_id, total_coincidencias : unsigned(3 downto 0) := (others => '0');
    signal id_catalogo : unsigned(8 downto 0);
    signal indice_observado : unsigned(7 downto 0);
    signal rayo_observado : std_logic_vector(47 downto 0);
    signal foto : unsigned(31 downto 0) := (others => '0');
    signal inicio_coincidencias, fin_uart_coincidencias, inicio_uart_coincidencias : std_logic;
    signal dato_uart_coincidencias : std_logic_vector(7 downto 0);
    signal q : vector4_t;
    signal fin_actitud, actitud_valida : std_logic;
    signal inicio_actitud_uart, fin_actitud_uart, inicio_uart_actitud : std_logic;
    signal dato_uart_actitud : std_logic_vector(7 downto 0);
    signal adquiriendo, iniciar_deteccion : std_logic;
    signal ciclos : unsigned(31 downto 0) := (others => '0');
    signal marca_captura, marca_deteccion, marca_id, marca_triad : unsigned(31 downto 0);
    signal duracion_captura, duracion_deteccion, duracion_id, duracion_triad : unsigned(31 downto 0);
    signal adquisicion_previa : std_logic := '0';
begin
    process(clk)
    begin
        if rising_edge(clk) then
            if reset = '1' then
                ciclos <= (others => '0');
                adquisicion_previa <= '0';
            else
                ciclos <= ciclos + 1;
                adquisicion_previa <= adquiriendo;
                if adquiriendo = '1' and adquisicion_previa = '0' then
                    marca_captura <= ciclos;
                end if;
                if iniciar_deteccion = '1' then
                    duracion_captura <= ciclos - marca_captura;
                    marca_deteccion <= ciclos;
                end if;
                if comenzar_foto = '1' then
                    duracion_deteccion <= ciclos - marca_deteccion;
                    marca_id <= ciclos;
                end if;
                if estado = IDENTIFICAR and fin_id = '1' then
                    duracion_id <= ciclos - marca_id;
                    marca_triad <= ciclos;
                end if;
                if estado = RESOLVER_ACTITUD and fin_actitud = '1' then
                    duracion_triad <= ciclos - marca_triad;
                end if;
            end if;
        end if;
    end process;

    comenzar_foto <= '1' when estado = ESPERAR_RESULTADO and resultado_listo = '1' else '0';
    lista_id <= '1' when estado = IDENTIFICAR else '0';
    indice_det <= to_integer(indice_id(5 downto 0)) when estado = IDENTIFICAR else indice_uart;

    inicio_lista <= '1' when estado = ENVIAR_IMAGEN and fin_foto = '1' else '0';
    inicio_coincidencias <= '1' when estado = ENVIAR_CENTROIDES and fin_lista = '1' else '0';
    inicio_actitud_uart <= '1' when estado = ENVIAR_COINCIDENCIAS and fin_uart_coincidencias = '1' else '0';
    liberar_imagen <= '1' when estado = ENVIAR_ACTITUD and fin_actitud_uart = '1' else '0';

    with estado select inicio_uart <=
        inicio_uart_foto when ENVIAR_IMAGEN,
        inicio_uart_lista when ENVIAR_CENTROIDES,
        inicio_uart_coincidencias when ENVIAR_COINCIDENCIAS,
        inicio_uart_actitud when ENVIAR_ACTITUD,
        '0' when others;
    with estado select dato_uart <=
        dato_uart_foto when ENVIAR_IMAGEN,
        dato_uart_lista when ENVIAR_CENTROIDES,
        dato_uart_coincidencias when ENVIAR_COINCIDENCIAS,
        dato_uart_actitud when ENVIAR_ACTITUD,
        (others => '0') when others;

    process(clk)
    begin
        if rising_edge(clk) then
            if reset = '1' then
                estado <= ESPERAR_RESULTADO;
                enviar_foto <= '0';
                foto <= (others => '0');
                total_coincidencias <= (others => '0');
            else
                case estado is
                    when ESPERAR_RESULTADO =>
                        if comenzar_foto = '1' then
                            foto <= foto + 1;
                            estado <= IDENTIFICAR;
                        end if;
                    when IDENTIFICAR =>
                        if fin_id = '1' then
                            total_coincidencias <= cantidad_id;
                            estado <= RESOLVER_ACTITUD;
                        end if;
                    when RESOLVER_ACTITUD =>
                        if fin_actitud = '1' then
                            enviar_foto <= not enviar_foto;
                            estado <= ENVIAR_IMAGEN;
                        end if;
                    when ENVIAR_IMAGEN =>
                        if fin_foto = '1' then
                            estado <= ENVIAR_CENTROIDES;
                        end if;
                    when ENVIAR_CENTROIDES =>
                        if fin_lista = '1' then
                            estado <= ENVIAR_COINCIDENCIAS;
                        end if;
                    when ENVIAR_COINCIDENCIAS =>
                        if fin_uart_coincidencias = '1' then
                            estado <= ENVIAR_ACTITUD;
                        end if;
                    when ENVIAR_ACTITUD =>
                        if fin_actitud_uart = '1' then
                            estado <= ESPERAR_RESULTADO;
                        end if;
                end case;
            end if;
        end if;
    end process;

    u_identificador : entity work.identificar_estrellas
        port map (
            clk => clk, reset => reset, lista_disponible => lista_id,
            desborde_lista => overflow, total_centroides => to_unsigned(cantidad, 8),
            indice_lectura => indice_id, centroide_valido => estrella_valida,
            x_c => resize(x, 18), y_c => resize(y, 18),
            intensidad_c => intensidad, busy => open, fin => fin_id,
            identificacion_valida => exito_id, total_identificadas => cantidad_id,
            coincidencia_valida => coincidencia_valida, indice_centroide => indice_observado,
            indice_catalogo => id_catalogo, rayo_observado => rayo_observado
        );

    coincidencias_uart : entity work.enviar_coincidencias_uart
        port map (
            clk => clk, reset => reset, nueva_foto => comenzar_foto,
            coincidencia_valida => coincidencia_valida, iniciar => inicio_coincidencias,
            indice => indice_observado, id => resize(id_catalogo + 1, 8), foto => foto,
            uart_busy => uart_busy, uart_done => uart_done,
            uart_start => inicio_uart_coincidencias, uart_dato => dato_uart_coincidencias,
            fin => fin_uart_coincidencias
        );

    u_actitud : entity work.calcular_actitud_triad
        port map (
            clk => clk, reset => reset, nueva_foto => comenzar_foto,
            coincidencia_valida => coincidencia_valida, rayo_observado => rayo_observado,
            indice_catalogo => id_catalogo, start => fin_id,
            identificacion_valida => exito_id, cuaternion => q, busy => open,
            fin => fin_actitud, valido => actitud_valida
        );

    actitud_uart : entity work.enviar_actitud_uart
        generic map (INCLUIR_LATENCIA => true)
        port map (
            clk => clk, reset => reset, iniciar => inicio_actitud_uart,
            valido => actitud_valida, cantidad => total_coincidencias, foto => foto, q => q,
            latencia => std_logic_vector(duracion_triad & duracion_id & duracion_deteccion & duracion_captura),
            uart_busy => uart_busy, uart_done => uart_done, uart_start => inicio_uart_actitud,
            uart_dato => dato_uart_actitud, fin => fin_actitud_uart
        );

    sistema : entity work.top_captura_centroide
        generic map (UMBRAL => UMBRAL)
        port map (
            clk => clk, reset => reset, start => start, scl => scl, sda => sda,
            cam_reset => cam_reset, xclk => xclk, pclk => pclk, vsync => vsync,
            href => href, datos => datos, reloj_listo => reloj_listo,
            busy => busy, done => done, error => error,
            direccion_externa => direccion_lectura, dato_externo => dato_lectura,
            indice_estrella => indice_det, x_estrella => x, y_estrella => y,
            area_estrella => area, intensidad_estrella => intensidad,
            estrella_valida => estrella_valida, resultado_listo => resultado_listo,
            overflow => overflow, cantidad => cantidad, liberar_imagen => liberar_imagen,
            adquiriendo => adquiriendo, iniciar_deteccion => iniciar_deteccion
        );

    foto_uart : entity work.enviar_imagen_uart
        port map (
            clk => clk, reset => reset, cambio_imagen_lista => enviar_foto,
            direccion_lectura => direccion_lectura, dato_lectura => dato_lectura,
            uart_busy => uart_busy, uart_done => uart_done,
            uart_start => inicio_uart_foto, uart_dato => dato_uart_foto,
            envio_ocupado => open, envio_terminado => fin_foto, cambio_fin_envio => open
        );

    lista_uart : entity work.enviar_centroides_uart
        generic map (UMBRAL => UMBRAL)
        port map (
            clk => clk, reset => reset, start => inicio_lista,
            overflow => overflow, cantidad => cantidad, indice_estrella => indice_uart,
            x_estrella => x, y_estrella => y, area_estrella => area,
            intensidad_estrella => intensidad, uart_busy => uart_busy,
            uart_done => uart_done, uart_start => inicio_uart_lista,
            uart_dato => dato_uart_lista, fin => fin_lista
        );

    salida_uart : entity work.uart_tx
        generic map (FRECUENCIA_CLK => 125000000, BAUD_RATE => 921600)
        port map (
            clk => clk, reset => reset, tx_start => inicio_uart, tx_data => dato_uart,
            tx_line => tx, busy => uart_busy, done => uart_done
        );
end architecture;
