library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

entity captura is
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

        direccion_lectura   : in unsigned(16 downto 0);
        dato_lectura        : out std_logic_vector(7 downto 0);
        cambio_imagen_lista_clk : out std_logic;
        adquiriendo : out std_logic := '0';
        cambio_fin_lectura  : in std_logic;

        reloj_listo : out std_logic;

        busy  : out std_logic;
        done  : out std_logic;
        error : out std_logic
    );
end entity;

architecture rtl of captura is

    constant FRECUENCIA_CLK : integer := 125000000;

    type estado_control_t is (
        ESPERAR_START,
        ESPERAR_CONFIGURACION,
        ESPERAR_LECTURA
    );

    signal estado_control : estado_control_t := ESPERAR_START;

    signal muestra_meta, muestra, anterior : std_logic_vector(10 downto 0) := (others => '0');
    signal pclk_previo : std_logic := '0';
    attribute ASYNC_REG : string;
    attribute ASYNC_REG of muestra_meta, muestra : signal is "TRUE";
    type estado_imagen_t is (LIBRE, ESPERAR_VSYNC, LEER_CUADRO, PUBLICADA);
    signal estado_imagen : estado_imagen_t := LIBRE;
    signal bytes_linea : natural range 0 to 640 := 0;
    signal lineas : natural range 0 to 240 := 0;
    signal siguiente : unsigned(16 downto 0) := (others => '0');
    signal linea_abierta, cuadro_malo : std_logic := '0';

    signal inicio_configuracion : std_logic := '0';
    signal fin_configuracion    : std_logic;
    signal error_configuracion  : std_logic;

    signal configurada      : std_logic := '0';

    signal start_clk      : std_logic;
    signal start_anterior : std_logic := '0';

    signal cambio_captura          : std_logic := '0';
    signal cambio_captura_anterior : std_logic := '0';
    signal orden_captura_pclk      : std_logic := '0';

    signal escribir  : std_logic;
    signal direccion : unsigned(16 downto 0);
    signal dato      : std_logic_vector(7 downto 0);

    signal captura_ocupada         : std_logic;
    signal imagen_lista            : std_logic;
    signal cambio_imagen_lista     : std_logic;

    signal fin_lectura_anterior : std_logic := '0';

begin

    cam_reset <= '1';

    done  <= fin_configuracion;
    error <= error_configuracion;

    generador_reloj : entity work.ov7670_xclk_gen
        port map (
            clk    => clk,
            rst    => reset,
            xclk   => xclk,
            locked => reloj_listo
        );

    configurar_camara : entity work.i2c_configuracion
        generic map (
            CLK_FREQ_HZ => FRECUENCIA_CLK
        )
        port map (
            clk   => clk,
            rst   => reset,
            start => inicio_configuracion,

            SCL => SCL,
            SDA => SDA,

            busy        => busy,
            done        => fin_configuracion,
            error       => error_configuracion,
            paso_actual => open
        );

    process(clk)
    begin
        if rising_edge(clk) then
            inicio_configuracion <= '0';
            start_anterior <= start_clk;
            fin_lectura_anterior <= cambio_fin_lectura;

            if reset = '1' then
                estado_control <= ESPERAR_START;
                configurada <= '0';
                inicio_configuracion <= '0';
                start_anterior <= '0';
                fin_lectura_anterior <= '0';
                cambio_captura <= '0';
            else
                case estado_control is
                    when ESPERAR_START =>
                        if start_clk = '1' and start_anterior = '0' then
                            if configurada = '0' then
                                inicio_configuracion <= '1';
                                estado_control <= ESPERAR_CONFIGURACION;
                            else
                                cambio_captura <= not cambio_captura;
                                estado_control <= ESPERAR_LECTURA;
                            end if;
                        end if;
                    when ESPERAR_CONFIGURACION =>
                        if error_configuracion = '1' then
                            estado_control <= ESPERAR_START;
                        elsif fin_configuracion = '1' then
                            configurada <= '1';
                            cambio_captura <= not cambio_captura;
                            estado_control <= ESPERAR_LECTURA;
                        end if;
                    when ESPERAR_LECTURA =>
                        if cambio_fin_lectura /= fin_lectura_anterior then
                            estado_control <= ESPERAR_START;
                        end if;
                end case;
            end if;
        end if;
    end process;

    sincronizar_start : entity work.sincronizador_cdc
        port map (
            clk_destino  => clk,
            reset        => reset,
            dato_entrada => start,
            dato_salida  => start_clk
        );

    cambio_imagen_lista_clk <= cambio_imagen_lista;
    adquiriendo <= captura_ocupada;
    captura_ocupada <= '1' when estado_imagen = LEER_CUADRO else '0';
    imagen_lista <= '1' when estado_imagen = PUBLICADA else '0';
    orden_captura_pclk <= cambio_captura xor cambio_captura_anterior;

    process(clk)
    begin
        if rising_edge(clk) then
            muestra_meta <= pclk & vsync & href & datos;
            muestra <= muestra_meta;
            anterior <= muestra;
            pclk_previo <= anterior(10);
            escribir <= '0';
            if reset = '1' then
                estado_imagen <= LIBRE;
                cambio_captura_anterior <= '0';
                cambio_imagen_lista <= '0';
                bytes_linea <= 0;
                lineas <= 0;
                linea_abierta <= '0';
                cuadro_malo <= '0';
                siguiente <= (others => '0');
            elsif estado_imagen = LIBRE then
                if orden_captura_pclk = '1' then
                    cambio_captura_anterior <= cambio_captura;
                    estado_imagen <= ESPERAR_VSYNC;
                end if;
            elsif estado_imagen = PUBLICADA then
                if cambio_fin_lectura /= fin_lectura_anterior then
                    estado_imagen <= LIBRE;
                end if;
            elsif anterior(10) = '1' and pclk_previo = '0' then
                if anterior(9) = '1' then
                    if estado_imagen = LEER_CUADRO and cuadro_malo = '0' and siguiente = 76800 and
                       ((lineas = 240 and linea_abierta = '0') or
                        (lineas = 239 and linea_abierta = '1' and bytes_linea = 640)) then
                        cambio_imagen_lista <= not cambio_imagen_lista;
                        estado_imagen <= PUBLICADA;
                    else
                        estado_imagen <= LEER_CUADRO;
                    end if;
                    bytes_linea <= 0;
                    lineas <= 0;
                    siguiente <= (others => '0');
                    linea_abierta <= '0';
                    cuadro_malo <= '0';
                elsif estado_imagen = LEER_CUADRO then
                    if anterior(8) = '1' then
                        linea_abierta <= '1';
                        if bytes_linea < 640 and lineas < 240 then
                            if bytes_linea mod 2 = 0 and siguiente < 76800 then
                                direccion <= siguiente;
                                dato <= anterior(7 downto 0);
                                escribir <= '1';
                                siguiente <= siguiente + 1;
                            end if;
                            bytes_linea <= bytes_linea + 1;
                        else
                            cuadro_malo <= '1';
                        end if;
                    elsif linea_abierta = '1' then
                        if bytes_linea /= 640 then
                            cuadro_malo <= '1';
                        end if;
                        if lineas < 240 then
                            lineas <= lineas + 1;
                        end if;
                        linea_abierta <= '0';
                        bytes_linea <= 0;
                    end if;
                end if;
            end if;
        end if;
    end process;

    memoria_imagen : entity work.bram_imagen
        generic map (
            BITS_DIRECCION => 17,
            BITS_DATO      => 8,
            TOTAL_PIXELES  => 76800
        )
        port map (
            clk_escritura       => clk,
            habilitar_escritura => escribir,
            direccion_escritura => direccion,
            dato_escritura      => dato,

            clk_lectura       => clk,
            direccion_lectura => direccion_lectura,
            dato_lectura      => dato_lectura
        );

end architecture;
