library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

entity dividir_sin_signo is
generic (
BITS_NUMERADOR   : positive := 40;
BITS_DENOMINADOR : positive := 24;
BITS_COCIENTE    : positive := 18
);
port (
clk : in std_logic;
reset : in std_logic;

start       : in std_logic;
numerador   : in unsigned(BITS_NUMERADOR - 1 downto 0);
denominador : in unsigned(BITS_DENOMINADOR - 1 downto 0);

cociente : out unsigned(BITS_COCIENTE - 1 downto 0);
busy     : out std_logic;
fin     : out std_logic
);
end entity;

architecture rtl of dividir_sin_signo is

  signal numerador_registro : unsigned(BITS_NUMERADOR - 1 downto 0) := (others => '0');
  signal denominador_registro : unsigned(BITS_DENOMINADOR downto 0) := (others => '0');
  signal resto_registro : unsigned(BITS_DENOMINADOR downto 0) := (others => '0');
  signal cociente_parcial : unsigned(BITS_NUMERADOR - 1 downto 0) := (others => '0');
  signal cociente_registro : unsigned(BITS_COCIENTE - 1 downto 0) := (others => '0');

  signal bit_actual : integer range 0 to BITS_NUMERADOR - 1 := 0;
  signal busy_registro : std_logic := '0';
  signal fin_registro : std_logic := '0';

  begin

  cociente <= cociente_registro;
  busy <= busy_registro;
  fin <= fin_registro;

  process(clk)
    variable resto_desplazado : unsigned(BITS_DENOMINADOR downto 0);
    variable siguiente_cociente : unsigned(BITS_NUMERADOR - 1 downto 0);
    begin
    if rising_edge(clk) then
      fin_registro <= '0';

      if reset = '1' then
        numerador_registro <= (others => '0');
        denominador_registro <= (others => '0');
        resto_registro <= (others => '0');
        cociente_parcial <= (others => '0');
        cociente_registro <= (others => '0');
        bit_actual <= 0;
        busy_registro <= '0';
      elsif start = '1' and busy_registro = '0' then
        if denominador = 0 then
          cociente_registro <= (others => '0');
          busy_registro <= '0';
          fin_registro <= '1';
        else
          numerador_registro <= numerador;
          denominador_registro <= resize(denominador, denominador_registro'length);
          resto_registro <= (others => '0');
          cociente_parcial <= (others => '0');
          bit_actual <= BITS_NUMERADOR - 1;
          busy_registro <= '1';
        end if;
      elsif busy_registro = '1' then
        resto_desplazado := shift_left(resto_registro, 1);
        resto_desplazado(0) := numerador_registro(bit_actual);
        siguiente_cociente := cociente_parcial;

        if resto_desplazado >= denominador_registro then
          resto_desplazado := resto_desplazado - denominador_registro;
          siguiente_cociente(bit_actual) := '1';
        end if;

        resto_registro <= resto_desplazado;
        cociente_parcial <= siguiente_cociente;

        if bit_actual = 0 then
          cociente_registro <= resize(siguiente_cociente, cociente_registro'length);
          busy_registro <= '0';
          fin_registro <= '1';
        else
          bit_actual <= bit_actual - 1;
        end if;
      end if;
    end if;
  end process;

end architecture;
