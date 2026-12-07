library ieee;
use ieee.std_logic_1164.all;

entity observador_adquisicion is
    port (
        clk, reset, start : in std_logic;
        configurando, configurada, error_configuracion, reloj_listo : in std_logic;
        diagnostico : out std_logic_vector(4 downto 0)
    );
end entity;

architecture rtl of observador_adquisicion is
    signal start_clk, start_anterior : std_logic := '0';
    signal inicio_visto, actividad_vista, fin_visto, error_visto : std_logic := '0';
begin
    sincronizar_disparo : entity work.sincronizador_cdc
        port map (
            clk_destino => clk, reset => reset,
            dato_entrada => start, dato_salida => start_clk
        );

    process (clk)
    begin
        if rising_edge(clk) then
            start_anterior <= start_clk;
            if reset = '1' then
                start_anterior <= '0';
                inicio_visto <= '0';
                actividad_vista <= '0';
                fin_visto <= '0';
                error_visto <= '0';
            elsif start_clk = '1' and start_anterior = '0' then
                inicio_visto <= '1';
                actividad_vista <= configurando;
                fin_visto <= configurada;
                error_visto <= error_configuracion;
            else
                actividad_vista <= actividad_vista or configurando;
                fin_visto <= fin_visto or configurada;
                error_visto <= error_visto or error_configuracion;
            end if;
        end if;
    end process;

    diagnostico <= reloj_listo & error_visto & fin_visto & actividad_vista & inicio_visto;
end architecture;
