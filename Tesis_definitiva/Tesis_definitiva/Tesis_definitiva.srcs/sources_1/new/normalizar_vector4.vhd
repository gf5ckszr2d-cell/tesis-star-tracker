library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.matematica_actitud_pkg.all;

entity normalizar_vector4 is
port(clk,reset,start: in std_logic;
vector_entrada: in vector4_t;
vector_salida: out vector4_t;
fin,valido: out std_logic);
end;
architecture rtl of normalizar_vector4 is
  type estados is (REPOSO,CALCULAR_CUADRADOS,SUMAR_CUADRADOS,PROBAR_BIT_RAIZ,ELEVAR_RAIZ,ELEGIR_BIT_RAIZ,INICIAR_DIVISION,ESPERAR_DIVISION,ENTREGAR_RESULTADO);
  signal estado:estados:=REPOSO;
  signal entrada_registro,salida_registro:vector4_t:=(others=>(others=>'0'));
  signal suma_cuadrados:unsigned(63 downto 0):=(others=>'0');
  signal raiz,valor_bit:unsigned(19 downto 0):=(others=>'0');
  signal raiz_de_prueba:unsigned(19 downto 0):=(others=>'0');
  signal cuadrado_de_prueba:unsigned(39 downto 0):=(others=>'0');
  type cuadrados_t is array(0 to 3) of unsigned(39 downto 0);
  signal cuadrados:cuadrados_t:=(others=>(others=>'0'));
  signal indice:natural range 0 to 3:=0;
  signal inicio_division,fin_division:std_logic:='0';
  signal numerador:unsigned(35 downto 0):=(others=>'0');
  signal cociente:unsigned(17 downto 0);
  attribute DONT_TOUCH:string;
  attribute DONT_TOUCH of entrada_registro:signal is "TRUE";
  begin
  vector_salida<=salida_registro;
  dividir:entity work.dividir_sin_signo
  generic map(BITS_NUMERADOR=>36,BITS_DENOMINADOR=>20,BITS_COCIENTE=>18)
  port map(clk=>clk,reset=>reset,start=>inicio_division,numerador=>numerador,
  denominador=>raiz,cociente=>cociente,busy=>open,fin=>fin_division);
  process(clk)
    variable q:punto_fijo_t;
    begin
    if rising_edge(clk) then
      fin<='0';
      inicio_division<='0';
      if reset='1' then
        estado<=REPOSO;
        valido<='0';
        salida_registro<=(others=>(others=>'0'));
      else
        case estado is
          when REPOSO=>
            if start='1' then
              entrada_registro<=vector_entrada;
              valido<='0';
              estado<=CALCULAR_CUADRADOS;
            end if;
          when CALCULAR_CUADRADOS=>
            for k in 0 to 3 loop
              assert entrada_registro(k)>=-262144 and entrada_registro(k)<=262143 report "Normalizador fuera de rango" severity failure;
              cuadrados(k)<=unsigned(resize(entrada_registro(k),20)*resize(entrada_registro(k),20));
            end loop;
            suma_cuadrados<=(others=>'0');
            indice<=0;
            estado<=SUMAR_CUADRADOS;
          when SUMAR_CUADRADOS=>
            suma_cuadrados<=suma_cuadrados+resize(cuadrados(indice),64);
            if indice=3 then
              raiz<=(others=>'0');
              valor_bit<=x"80000";
              estado<=PROBAR_BIT_RAIZ;
            else
              indice<=indice+1;
            end if;
          when PROBAR_BIT_RAIZ=>raiz_de_prueba<=raiz or valor_bit;
          estado<=ELEVAR_RAIZ;
          when ELEVAR_RAIZ=>cuadrado_de_prueba<=raiz_de_prueba*raiz_de_prueba;
          estado<=ELEGIR_BIT_RAIZ;
          when ELEGIR_BIT_RAIZ=>
            if cuadrado_de_prueba<=suma_cuadrados then
              raiz<=raiz_de_prueba;
            end if;
            valor_bit<=shift_right(valor_bit,1);
            if valor_bit=1 then
              indice<=0;
              estado<=INICIAR_DIVISION;
            else
              estado<=PROBAR_BIT_RAIZ;
            end if;
          when INICIAR_DIVISION=>
            if raiz<16 then
              salida_registro<=(others=>(others=>'0'));
              valido<='0';
              estado<=ENTREGAR_RESULTADO;
            else
              numerador<=shift_left(resize(unsigned(abs(entrada_registro(indice))),numerador'length),15);
              inicio_division<='1';
              estado<=ESPERAR_DIVISION;
            end if;
          when ESPERAR_DIVISION=>
            if fin_division='1' then
              q:=signed(resize(cociente,q'length));
              if q>32768 then
                q:=to_signed(32768,32);
              end if;
              if entrada_registro(indice)<0 then
                q:=-q;
              end if;
              salida_registro(indice)<=q;
              if indice=3 then
                valido<='1';
                estado<=ENTREGAR_RESULTADO;
              else
                indice<=indice+1;
                estado<=INICIAR_DIVISION;
              end if;
            end if;
          when ENTREGAR_RESULTADO=>fin<='1';
          estado<=REPOSO;
      end case;
    end if;
  end if;
end process;
end;
