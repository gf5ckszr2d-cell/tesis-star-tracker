library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.catalogo_estelar_g5_pkg.all;
use work.pares_estelares_g5_pkg.all;
use work.normalizacion_rayos_g5_pkg.all;

entity identificar_estrellas is
generic(CENTRO_X_Q8:integer:=CONFIG_CENTRO_X_Q8;
CENTRO_Y_Q8:integer:=CONFIG_CENTRO_Y_Q8;
ESCALA_X:integer:=CONFIG_ESCALA_X;
ESCALA_Y:integer:=CONFIG_ESCALA_Y);
port (
clk, reset : in std_logic;
lista_disponible : in std_logic;
desborde_lista : in std_logic;
total_centroides : in unsigned(7 downto 0);
indice_lectura : out unsigned(7 downto 0);
centroide_valido : in std_logic;
x_c : in unsigned(17 downto 0);
y_c : in unsigned(17 downto 0);
intensidad_c : in unsigned(24 downto 0);
busy, fin, identificacion_valida : out std_logic;
total_identificadas : out unsigned(3 downto 0);
coincidencia_valida : out std_logic;
indice_centroide : out unsigned(7 downto 0);
indice_catalogo : out unsigned(8 downto 0);
rayo_observado : out std_logic_vector(47 downto 0) := (others=>'0')
);
end entity;

architecture rtl of identificar_estrellas is
  constant MAX_OBSERVADAS : natural := 8;
  constant MIN_COINCIDENCIAS : natural := CONFIG_MIN_COINCIDENCIAS;
  constant SIN_ID : integer := -1;
  type estados is (
  REPOSO, PEDIR_CENTROIDE, ESPERAR_CENTROIDE, GUARDAR_CENTROIDE, LEER_INTENSIDAD, COMPARAR_INTENSIDAD, INSERTAR_ESTRELLA, SIGUIENTE_CENTROIDE,
  CENTRAR_COORDENADAS, ESCALAR_COORDENADAS, ELEVAR_AL_CUADRADO, SUMAR_CUADRADOS,
  CALCULAR_INDICE_RADIO, LEER_NORMALIZACION,
  APLICAR_NORMALIZACION, REDONDEAR_RAYO, GUARDAR_RAYO,
  LEER_RAYOS_DEL_PAR, RESTAR_RAYOS, ELEVAR_DIFERENCIAS, CALCULAR_CUERDA, INICIAR_BUSQUEDA_INTERVALO, LEER_LIMITE_INTERVALO,
  COMPARAR_LIMITE_INTERVALO, GUARDAR_PAR_OBSERVADO,
  BUSCAR_PARES_DEL_ANCLA, LEER_PAR_CATALOGO, CALCULAR_ERROR_ANCLA, VALIDAR_PAR_ANCLA,
  INICIAR_HIPOTESIS, ELEGIR_ESTRELLA,
  REVISAR_CANDIDATO, LEER_RAYOS_CANDIDATO, RESTAR_RAYOS_CANDIDATO, ELEVAR_DIFERENCIAS_CANDIDATO, CALCULAR_CUERDA_CANDIDATO, CALCULAR_ERROR_CANDIDATO, LEER_TOLERANCIA, VALIDAR_CANDIDATO,
  EVALUAR_HIPOTESIS, SIGUIENTE_PAR_CATALOGO,
  ENTREGAR_COINCIDENCIAS, ENTREGAR_RESULTADO
  );
  type estrella_t is record
  x : unsigned(17 downto 0);
  y : unsigned(17 downto 0);
  intensidad : unsigned(24 downto 0);
  indice_original : unsigned(7 downto 0);
  end record;
  constant ESTRELLA_VACIA : estrella_t := (
  x => (others => '0'), y => (others => '0'),
  intensidad => (others => '0'), indice_original => (others => '0'));
  type lista_estrellas_t is array (0 to MAX_OBSERVADAS - 1) of estrella_t;
  type lista_rayos_t is array (0 to MAX_OBSERVADAS - 1) of std_logic_vector(47 downto 0);
  type pares_observados_t is array (0 to 63) of std_logic_vector(31 downto 0);
  type lista_ids_t is array (0 to MAX_OBSERVADAS - 1) of integer range -1 to TOTAL_ESTRELLAS_G5 - 1;

  function cuerda_q24(a, b : std_logic_vector(47 downto 0)) return unsigned is
    variable dx,dy,dz : signed(16 downto 0);
    variable distancia : unsigned(35 downto 0);
    begin

    dx:=resize(signed(a(47 downto 32)),17)-resize(signed(b(47 downto 32)),17);
    dy:=resize(signed(a(31 downto 16)),17)-resize(signed(b(31 downto 16)),17);
    dz:=resize(signed(a(15 downto 0)),17)-resize(signed(b(15 downto 0)),17);
    distancia:=resize(unsigned(dx*dx),36)+resize(unsigned(dy*dy),36)+resize(unsigned(dz*dz),36);
    return resize(shift_right(distancia,6),24);
  end function;

  function diferencia_absoluta(a, b : unsigned(23 downto 0)) return unsigned is
    begin
    if a >= b then
      return a - b;
    end if;
    return b - a;
  end function;

  function interior(s : estrella_t) return boolean is
  begin
    return s.x >= 12 * 256 and s.x < 308 * 256 and
           s.y >= 12 * 256 and s.y < 228 * 256;
  end function;
  signal ancla_interior : boolean := false;
  signal estado : estados := REPOSO;
  signal lista_disponible_anterior : std_logic := '0';
  signal indice_lectura_registro : unsigned(7 downto 0) := (others => '0');
  signal fin_registro, identificacion_valida_registro, coincidencia_valida_registro : std_logic := '0';
  signal indice_centroide_registro : unsigned(7 downto 0) := (others => '0');
  signal indice_catalogo_registro : unsigned(8 downto 0) := (others => '0');
  signal total_identificadas_registro : unsigned(3 downto 0) := (others => '0');
  signal estrellas : lista_estrellas_t := (others => ESTRELLA_VACIA);
  signal estrella_pendiente : estrella_t := ESTRELLA_VACIA;
  signal indice_orden : integer range 0 to MAX_OBSERVADAS - 1 := 0;
  signal intensidad_orden : unsigned(24 downto 0) := (others => '0');
  signal rayos : lista_rayos_t := (others => (others => '0'));
  signal pares_observados : pares_observados_t;
  signal direccion_par_observado : unsigned(5 downto 0) := (others => '0');
  signal par_observado_leido : std_logic_vector(31 downto 0) := (others => '0');
  signal ids_actuales, mejores_ids : lista_ids_t := (others => SIN_ID);
  signal total_entrada : integer range 0 to 64 := 0;
  signal total_seleccionadas : integer range 0 to MAX_OBSERVADAS := 0;
  signal indice_carga : integer range 0 to 64 := 0;
  signal indice_preparacion : integer range 0 to MAX_OBSERVADAS := 0;
  signal diferencia_x, diferencia_y : integer range -131072 to 131072 := 0;
  signal x_escalada, y_escalada : integer range -16384 to 16384 := 0;
  signal x_cuadrada, y_cuadrada : integer range 0 to 268435456 := 0;
  signal radio_cuadrado : integer range 0 to 536870912 := 0;
  signal indice_radio : integer range 0 to 511 := 0;
  signal factor_normalizacion : integer range 0 to 32767 := 0;
  signal producto_x, producto_y : integer := 0;
  signal x_normalizada, y_normalizada : integer range -32768 to 32767 := 0;
  signal indice_par_a, indice_par_b : integer range 0 to MAX_OBSERVADAS - 1 := 0;
  signal rayo_par_a, rayo_par_b : std_logic_vector(47 downto 0) := (others => '0');
  signal cuerda_par : unsigned(23 downto 0) := (others => '0');
  signal intervalo_inferior, intervalo_superior, intervalo_medio : integer range 0 to 128 := 0;
  signal paso_intervalo : integer range 0 to 8 := 0;
  signal limite_intervalo : unsigned(23 downto 0) := (others => '0');
  signal indice_ancla_a, indice_ancla_b : integer range 0 to MAX_OBSERVADAS - 1 := 0;
  signal cuerda_ancla : unsigned(23 downto 0) := (others => '0');
  signal intervalo_ancla : integer range 0 to 128 := 0;
  signal direccion_par, fin_pares : integer range 0 to TOTAL_PARES_G5 := 0;
  signal palabra_par : std_logic_vector(47 downto 0) := (others => '0');
  signal diferencia_par : unsigned(23 downto 0) := (others => '0');
  signal catalogo_a, catalogo_b : integer range 0 to TOTAL_ESTRELLAS_G5 - 1 := 0;
  signal orientacion : integer range 0 to 1 := 0;
  signal indice_hipotesis : integer range 0 to MAX_OBSERVADAS := 0;
  signal indice_candidato : integer range 0 to TOTAL_ESTRELLAS_G5 := 0;
  signal indice_comparacion : integer range 0 to MAX_OBSERVADAS := 0;
  signal error_candidato, menor_error_candidato, error_actual, menor_error : integer := 0;
  signal mejor_id_candidato : integer range -1 to TOTAL_ESTRELLAS_G5 - 1 := SIN_ID;
  signal total_actual, mejor_total : integer range 0 to MAX_OBSERVADAS := 0;
  signal rayo_catalogo_asignado, rayo_catalogo_candidato : std_logic_vector(47 downto 0) := (others => '0');
  signal cuerda_catalogo, diferencia_candidato : unsigned(23 downto 0) := (others => '0');
  signal indice_salida : integer range 0 to MAX_OBSERVADAS := 0;
  signal diferencia_cuerda_x,diferencia_cuerda_y,diferencia_cuerda_z:signed(16 downto 0):=(others=>'0');
  signal cuadrado_cuerda_x,cuadrado_cuerda_y,cuadrado_cuerda_z:unsigned(33 downto 0):=(others=>'0');
  signal intervalo_candidato:integer range 0 to 128:=0;
  signal tolerancia_candidato:unsigned(23 downto 0):=(others=>'0');
  attribute DONT_TOUCH:string;
  attribute DONT_TOUCH of diferencia_cuerda_x:signal is "TRUE";
  attribute DONT_TOUCH of diferencia_cuerda_y:signal is "TRUE";
  attribute DONT_TOUCH of diferencia_cuerda_z:signal is "TRUE";
  attribute DONT_TOUCH of cuadrado_cuerda_x:signal is "TRUE";
  attribute DONT_TOUCH of cuadrado_cuerda_y:signal is "TRUE";
  attribute DONT_TOUCH of cuadrado_cuerda_z:signal is "TRUE";
  attribute DONT_TOUCH of intervalo_candidato:signal is "TRUE";
  attribute DONT_TOUCH of tolerancia_candidato:signal is "TRUE";
  attribute ram_style : string;
  attribute ram_style of pares_observados : signal is "distributed";
  begin
  assert TOTAL_ESTRELLAS_G5 <= 512 report "Catalogo excede direccion de 9 bits" severity failure;
  indice_lectura <= indice_lectura_registro;
  busy <= '0' when estado = REPOSO else
  '1';
  fin <= fin_registro;
  identificacion_valida <= identificacion_valida_registro and lista_disponible;
  total_identificadas <= total_identificadas_registro when lista_disponible = '1' else
  (others => '0');
  coincidencia_valida <= coincidencia_valida_registro;
  indice_centroide <= indice_centroide_registro;
  indice_catalogo <= indice_catalogo_registro;

  process(clk)
    begin
    if rising_edge(clk) then
      if estado = GUARDAR_PAR_OBSERVADO then
        pares_observados(indice_par_a * 8 + indice_par_b) <= std_logic_vector(to_unsigned(intervalo_inferior, 8)) &
        std_logic_vector(cuerda_par);
      end if;
      par_observado_leido <= pares_observados(to_integer(direccion_par_observado));
    end if;
  end process;

  process(clk)
    variable candidato_usado : boolean;
    variable cuerda_leida : unsigned(23 downto 0);
    variable a, b : integer;
    variable par_interior : boolean;
    begin
    if rising_edge(clk) then
      fin_registro <= '0';
      coincidencia_valida_registro <= '0';
      lista_disponible_anterior <= lista_disponible;
      if reset = '1' then
        estado <= REPOSO;
        lista_disponible_anterior <= '0';
        indice_lectura_registro <= (others => '0');
        identificacion_valida_registro <= '0';
        total_identificadas_registro <= (others => '0');
        total_seleccionadas <= 0;
      elsif lista_disponible = '0' and estado /= REPOSO then
        estado <= REPOSO;
        identificacion_valida_registro <= '0';
        total_identificadas_registro <= (others => '0');
      else
        case estado is
          when REPOSO =>
            if lista_disponible = '1' and lista_disponible_anterior = '0' then
              identificacion_valida_registro <= '0';
              total_identificadas_registro <= (others => '0');
              total_seleccionadas <= 0;
              total_entrada <= to_integer(total_centroides);
              indice_carga <= 0;
              mejor_total <= 0;
              menor_error <= integer'high;
              mejores_ids <= (others => SIN_ID);
              cuerda_ancla <= (others => '0');
              ancla_interior <= false;
              intervalo_ancla <= 0;
              indice_ancla_a <= 0;
              indice_ancla_b <= 1;
              if desborde_lista = '1' or total_centroides = 0 then
                estado <= ENTREGAR_RESULTADO;
              else
                estado <= PEDIR_CENTROIDE;
              end if;
            end if;

          when PEDIR_CENTROIDE =>
            indice_lectura_registro <= to_unsigned(indice_carga, 8);
            estado <= ESPERAR_CENTROIDE;
          when ESPERAR_CENTROIDE =>
            estado <= GUARDAR_CENTROIDE;
          when GUARDAR_CENTROIDE =>
            if centroide_valido = '0' then
              estado <= SIGUIENTE_CENTROIDE;
            else
              estrella_pendiente <= (x_c, y_c, intensidad_c, to_unsigned(indice_carga, 8));
              indice_orden <= 0;
              if total_seleccionadas = 0 then
                estado <= INSERTAR_ESTRELLA;
              else
                estado <= LEER_INTENSIDAD;
              end if;
            end if;

          when LEER_INTENSIDAD =>
            intensidad_orden <= estrellas(indice_orden).intensidad;
            estado <= COMPARAR_INTENSIDAD;

          when COMPARAR_INTENSIDAD =>
            if estrella_pendiente.intensidad > intensidad_orden then
              estado <= INSERTAR_ESTRELLA;
            elsif indice_orden = MAX_OBSERVADAS - 1 then
              estado <= SIGUIENTE_CENTROIDE;
            else
              indice_orden <= indice_orden + 1;
              if indice_orden + 1 = total_seleccionadas then
                estado <= INSERTAR_ESTRELLA;
              else
                estado <= LEER_INTENSIDAD;
              end if;
            end if;

          when INSERTAR_ESTRELLA =>
            if indice_orden = 0 then
              estrellas(0) <= estrella_pendiente;
            end if;
            for indice in 1 to MAX_OBSERVADAS - 1 loop
              if indice = indice_orden then
                estrellas(indice) <= estrella_pendiente;
              elsif indice > indice_orden then
                estrellas(indice) <= estrellas(indice - 1);
              end if;
            end loop;
            if total_seleccionadas < MAX_OBSERVADAS then
              total_seleccionadas <= total_seleccionadas + 1;
            end if;
            estado <= SIGUIENTE_CENTROIDE;

          when SIGUIENTE_CENTROIDE =>
            if indice_carga + 1 < total_entrada then
              indice_carga <= indice_carga + 1;
              estado <= PEDIR_CENTROIDE;
            elsif total_seleccionadas < MIN_COINCIDENCIAS then
              estado <= ENTREGAR_RESULTADO;
            else
              indice_preparacion <= 0;
              estado <= CENTRAR_COORDENADAS;
            end if;

          when CENTRAR_COORDENADAS =>
            diferencia_x <= to_integer(estrellas(indice_preparacion).x) - CENTRO_X_Q8;
            diferencia_y <= to_integer(estrellas(indice_preparacion).y) - CENTRO_Y_Q8;
            estado <= ESCALAR_COORDENADAS;
          when ESCALAR_COORDENADAS =>

            x_escalada <= to_integer(shift_right(to_signed(diferencia_x * ESCALA_X + 32768, 32), 16));
            y_escalada <= to_integer(shift_right(to_signed(diferencia_y * ESCALA_Y + 32768, 32), 16));
            estado <= ELEVAR_AL_CUADRADO;
          when ELEVAR_AL_CUADRADO =>
            x_cuadrada <= x_escalada * x_escalada;
            y_cuadrada <= y_escalada * y_escalada;
            estado <= SUMAR_CUADRADOS;
          when SUMAR_CUADRADOS =>
            radio_cuadrado <= x_cuadrada + y_cuadrada;
            estado <= CALCULAR_INDICE_RADIO;
          when CALCULAR_INDICE_RADIO =>
            if radio_cuadrado / 262144 > 511 then
              identificacion_valida_registro<='0';
              total_identificadas_registro<=(others=>'0');
              estado<=ENTREGAR_RESULTADO;
            else
              indice_radio <= radio_cuadrado / 262144;
              estado <= LEER_NORMALIZACION;
            end if;
          when LEER_NORMALIZACION =>
            factor_normalizacion <= to_integer(INVERSA_RAIZ_G5(indice_radio));
            estado <= APLICAR_NORMALIZACION;
          when APLICAR_NORMALIZACION =>
            producto_x <= x_escalada * factor_normalizacion;
            producto_y <= y_escalada * factor_normalizacion;
            estado <= REDONDEAR_RAYO;
          when REDONDEAR_RAYO =>
            x_normalizada <= to_integer(shift_right(to_signed(producto_x + 16384, 32), 15));
            y_normalizada <= to_integer(shift_right(to_signed(producto_y + 16384, 32), 15));
            estado <= GUARDAR_RAYO;
          when GUARDAR_RAYO =>
            rayos(indice_preparacion) <= std_logic_vector(to_signed(x_normalizada, 16)) &
            std_logic_vector(to_signed(y_normalizada, 16)) &
            std_logic_vector(to_signed(factor_normalizacion, 16));
            if indice_preparacion + 1 < total_seleccionadas then
              indice_preparacion <= indice_preparacion + 1;
            else
              indice_par_a <= 0;
              indice_par_b <= 1;
            end if;
            if indice_preparacion + 1 < total_seleccionadas then
              estado <= CENTRAR_COORDENADAS;
            else
              estado <= LEER_RAYOS_DEL_PAR;
            end if;
          when LEER_RAYOS_DEL_PAR =>
            rayo_par_a <= rayos(indice_par_a);
            rayo_par_b <= rayos(indice_par_b);
            estado <= RESTAR_RAYOS;
          when RESTAR_RAYOS =>
            diferencia_cuerda_x<=resize(signed(rayo_par_a(47 downto 32)),17)-resize(signed(rayo_par_b(47 downto 32)),17);
            diferencia_cuerda_y<=resize(signed(rayo_par_a(31 downto 16)),17)-resize(signed(rayo_par_b(31 downto 16)),17);
            diferencia_cuerda_z<=resize(signed(rayo_par_a(15 downto 0)),17)-resize(signed(rayo_par_b(15 downto 0)),17);
            estado<=ELEVAR_DIFERENCIAS;
          when ELEVAR_DIFERENCIAS=>
            cuadrado_cuerda_x<=unsigned(diferencia_cuerda_x*diferencia_cuerda_x);
            cuadrado_cuerda_y<=unsigned(diferencia_cuerda_y*diferencia_cuerda_y);
            cuadrado_cuerda_z<=unsigned(diferencia_cuerda_z*diferencia_cuerda_z);
            estado<=CALCULAR_CUERDA;
          when CALCULAR_CUERDA=>
            cuerda_par<=resize(shift_right(resize(cuadrado_cuerda_x,36)+resize(cuadrado_cuerda_y,36)+resize(cuadrado_cuerda_z,36),6),24);
            estado <= INICIAR_BUSQUEDA_INTERVALO;
          when INICIAR_BUSQUEDA_INTERVALO =>
            intervalo_inferior <= 0;
            intervalo_superior <= 128;
            paso_intervalo <= 0;
            estado <= LEER_LIMITE_INTERVALO;
          when LEER_LIMITE_INTERVALO =>
            if intervalo_inferior < intervalo_superior then
              intervalo_medio <= (intervalo_inferior + intervalo_superior) / 2;
              limite_intervalo <= LIMITE_CUERDA_G5((intervalo_inferior + intervalo_superior) / 2);
            end if;
            estado <= COMPARAR_LIMITE_INTERVALO;
          when COMPARAR_LIMITE_INTERVALO =>
            if intervalo_inferior < intervalo_superior then
              if cuerda_par >= limite_intervalo then
                intervalo_inferior <= intervalo_medio + 1;
              else
                intervalo_superior <= intervalo_medio;
              end if;
            end if;
            if paso_intervalo = 7 then
              estado <= GUARDAR_PAR_OBSERVADO;
            else
              paso_intervalo <= paso_intervalo + 1;
              estado <= LEER_LIMITE_INTERVALO;
            end if;
          when GUARDAR_PAR_OBSERVADO =>
            par_interior := interior(estrellas(indice_par_a)) and interior(estrellas(indice_par_b));
            if (par_interior and not ancla_interior) or
               (par_interior = ancla_interior and cuerda_par > cuerda_ancla) then
              ancla_interior <= par_interior;
              cuerda_ancla <= cuerda_par;
              intervalo_ancla <= intervalo_inferior;
              indice_ancla_a <= indice_par_a;
              indice_ancla_b <= indice_par_b;
            end if;
            if indice_par_b + 1 < total_seleccionadas then
              indice_par_b <= indice_par_b + 1;
              estado <= LEER_RAYOS_DEL_PAR;
            elsif indice_par_a + 2 < total_seleccionadas then
              indice_par_a <= indice_par_a + 1;
              indice_par_b <= indice_par_a + 2;
              estado <= LEER_RAYOS_DEL_PAR;
            else
              estado <= BUSCAR_PARES_DEL_ANCLA;
            end if;

          when BUSCAR_PARES_DEL_ANCLA =>
            if intervalo_ancla > 0 then
              direccion_par <= INICIO_INTERVALO_G5(intervalo_ancla - 1);
            else
              direccion_par <= 0;
            end if;
            if intervalo_ancla + 2 <= 129 then
              fin_pares <= INICIO_INTERVALO_G5(intervalo_ancla + 2);
            else
              fin_pares <= TOTAL_PARES_G5;
            end if;
            estado <= LEER_PAR_CATALOGO;
          when LEER_PAR_CATALOGO =>
            if direccion_par >= fin_pares then
              indice_salida <= 0;
              if mejor_total >= MIN_COINCIDENCIAS then
                identificacion_valida_registro <= '1';
                total_identificadas_registro <= to_unsigned(mejor_total, 4);
              end if;
              estado <= ENTREGAR_COINCIDENCIAS;
            else
              palabra_par <= ROM_PARES_G5(direccion_par);
              estado <= CALCULAR_ERROR_ANCLA;
            end if;
          when CALCULAR_ERROR_ANCLA =>
            cuerda_leida := unsigned(palabra_par(23 downto 0));
            diferencia_par <= diferencia_absoluta(cuerda_leida, cuerda_ancla);
            estado <= VALIDAR_PAR_ANCLA;
          when VALIDAR_PAR_ANCLA =>
            a := to_integer(unsigned(palabra_par(47 downto 36)));
            b := to_integer(unsigned(palabra_par(35 downto 24)));
            if a < TOTAL_ESTRELLAS_G5 and b < TOTAL_ESTRELLAS_G5 and
            diferencia_par <= TOLERANCIA_CUERDA_G5(intervalo_ancla) then
            catalogo_a <= a;
            catalogo_b <= b;
            orientacion <= 0;
            estado <= INICIAR_HIPOTESIS;
          else
            estado <= SIGUIENTE_PAR_CATALOGO;
          end if;
          when INICIAR_HIPOTESIS =>
            ids_actuales <= (others => SIN_ID);
            if orientacion = 0 then
              ids_actuales(indice_ancla_a) <= catalogo_a;
              ids_actuales(indice_ancla_b) <= catalogo_b;
            else
              ids_actuales(indice_ancla_a) <= catalogo_b;
              ids_actuales(indice_ancla_b) <= catalogo_a;
            end if;
            total_actual <= 2;
            error_actual <= to_integer(diferencia_par);
            indice_hipotesis <= 0;
            estado <= ELEGIR_ESTRELLA;
          when ELEGIR_ESTRELLA =>
            if indice_hipotesis >= total_seleccionadas then
              estado <= EVALUAR_HIPOTESIS;
            elsif indice_hipotesis = indice_ancla_a or indice_hipotesis = indice_ancla_b then
              indice_hipotesis <= indice_hipotesis + 1;
            else
              indice_candidato <= 0;
              mejor_id_candidato <= SIN_ID;
              menor_error_candidato <= integer'high;
              estado <= REVISAR_CANDIDATO;
            end if;
          when REVISAR_CANDIDATO =>
            if indice_candidato >= TOTAL_ESTRELLAS_G5 then
              if mejor_id_candidato /= SIN_ID then
                ids_actuales(indice_hipotesis) <= mejor_id_candidato;
                total_actual <= total_actual + 1;
                error_actual <= error_actual + menor_error_candidato;
              end if;
              indice_hipotesis <= indice_hipotesis + 1;
              estado <= ELEGIR_ESTRELLA;
            else
              candidato_usado := false;
              for indice in 0 to MAX_OBSERVADAS - 1 loop
                if ids_actuales(indice) = indice_candidato then
                  candidato_usado := true;
                end if;
              end loop;
              if candidato_usado then
                indice_candidato <= indice_candidato + 1;
              else
                indice_comparacion <= 0;
                error_candidato <= 0;
                estado <= LEER_RAYOS_CANDIDATO;
              end if;
            end if;
          when LEER_RAYOS_CANDIDATO =>
            if indice_comparacion >= total_seleccionadas then
              if error_candidato < menor_error_candidato then
                menor_error_candidato <= error_candidato;
                mejor_id_candidato <= indice_candidato;
              end if;
              indice_candidato <= indice_candidato + 1;
              estado <= REVISAR_CANDIDATO;
            elsif ids_actuales(indice_comparacion) = SIN_ID then
              indice_comparacion <= indice_comparacion + 1;
            else
              rayo_catalogo_asignado <= CATALOGO_ESTRELLAS_G5(ids_actuales(indice_comparacion));
              rayo_catalogo_candidato <= CATALOGO_ESTRELLAS_G5(indice_candidato);
              if indice_comparacion < indice_hipotesis then
                direccion_par_observado <= to_unsigned(indice_comparacion, 3) & to_unsigned(indice_hipotesis, 3);
              else
                direccion_par_observado <= to_unsigned(indice_hipotesis, 3) & to_unsigned(indice_comparacion, 3);
              end if;
              estado <= RESTAR_RAYOS_CANDIDATO;
            end if;
          when RESTAR_RAYOS_CANDIDATO =>
            diferencia_cuerda_x<=resize(signed(rayo_catalogo_asignado(47 downto 32)),17)-resize(signed(rayo_catalogo_candidato(47 downto 32)),17);
            diferencia_cuerda_y<=resize(signed(rayo_catalogo_asignado(31 downto 16)),17)-resize(signed(rayo_catalogo_candidato(31 downto 16)),17);
            diferencia_cuerda_z<=resize(signed(rayo_catalogo_asignado(15 downto 0)),17)-resize(signed(rayo_catalogo_candidato(15 downto 0)),17);
            estado<=ELEVAR_DIFERENCIAS_CANDIDATO;
          when ELEVAR_DIFERENCIAS_CANDIDATO=>
            cuadrado_cuerda_x<=unsigned(diferencia_cuerda_x*diferencia_cuerda_x);
            cuadrado_cuerda_y<=unsigned(diferencia_cuerda_y*diferencia_cuerda_y);
            cuadrado_cuerda_z<=unsigned(diferencia_cuerda_z*diferencia_cuerda_z);
            estado<=CALCULAR_CUERDA_CANDIDATO;
          when CALCULAR_CUERDA_CANDIDATO=>
            cuerda_catalogo<=resize(shift_right(resize(cuadrado_cuerda_x,36)+resize(cuadrado_cuerda_y,36)+resize(cuadrado_cuerda_z,36),6),24);
            estado <= CALCULAR_ERROR_CANDIDATO;
          when CALCULAR_ERROR_CANDIDATO =>
            diferencia_candidato <= diferencia_absoluta(cuerda_catalogo,
            unsigned(par_observado_leido(23 downto 0)));
            intervalo_candidato<=to_integer(unsigned(par_observado_leido(31 downto 24)));
            estado<=LEER_TOLERANCIA;
          when LEER_TOLERANCIA=>
            tolerancia_candidato<=TOLERANCIA_CUERDA_G5(intervalo_candidato);
            estado <= VALIDAR_CANDIDATO;
          when VALIDAR_CANDIDATO =>
            if diferencia_candidato > tolerancia_candidato then
              indice_candidato <= indice_candidato + 1;
              estado <= REVISAR_CANDIDATO;
            else
              error_candidato <= error_candidato + to_integer(diferencia_candidato);
              indice_comparacion <= indice_comparacion + 1;
              estado <= LEER_RAYOS_CANDIDATO;
            end if;
          when EVALUAR_HIPOTESIS =>
            if total_actual > mejor_total or
            (total_actual = mejor_total and error_actual < menor_error) then
            mejor_total <= total_actual;
            menor_error <= error_actual;
            mejores_ids <= ids_actuales;
          end if;

          if orientacion = 0 then
            orientacion <= 1;
            estado <= INICIAR_HIPOTESIS;
          else
            estado <= SIGUIENTE_PAR_CATALOGO;
          end if;
          when SIGUIENTE_PAR_CATALOGO =>
            direccion_par <= direccion_par + 1;
            estado <= LEER_PAR_CATALOGO;
          when ENTREGAR_COINCIDENCIAS =>
            if indice_salida >= total_seleccionadas then
              estado <= ENTREGAR_RESULTADO;
            else
              if identificacion_valida_registro = '1' and mejores_ids(indice_salida) /= SIN_ID then
                coincidencia_valida_registro <= '1';
                indice_centroide_registro <= estrellas(indice_salida).indice_original;
                indice_catalogo_registro <= to_unsigned(mejores_ids(indice_salida), 9);
                rayo_observado <= rayos(indice_salida);
              end if;
              indice_salida <= indice_salida + 1;
            end if;
          when ENTREGAR_RESULTADO =>
            fin_registro <= '1';
            estado <= REPOSO;
        end case;
      end if;
    end if;
  end process;
end architecture;
