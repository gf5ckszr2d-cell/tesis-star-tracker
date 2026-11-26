library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.matematica_actitud_pkg.all;
use work.catalogo_estelar_g5_pkg.all;

entity calcular_actitud_triad is
port(clk,reset,nueva_foto,coincidencia_valida:in std_logic;
rayo_observado:in std_logic_vector(47 downto 0);
indice_catalogo:in unsigned(8 downto 0);
start,identificacion_valida:in std_logic;
cuaternion:out vector4_t;
busy,fin,valido:out std_logic);
end;
architecture rtl of calcular_actitud_triad is
  type estados is (REPOSO,LEER_PAREJA,MULTIPLICAR_COMPONENTES,RESTAR_PRODUCTOS,ELEVAR_CRUZADO,SUMAR_CUADRADOS_PAREJA,ELEGIR_PAREJA,INICIAR_NORMALIZACION,ESPERAR_NORMALIZACION,MULTIPLICAR_CELDA,GUARDAR_CELDA,CALCULAR_TRAZA,CALCULAR_CANDIDATAS,ELEGIR_COMPONENTE,ARMAR_CUATERNION,PROYECTAR_RAYO,SUMAR_PROYECCION,RESTAR_RAYOS,ELEVAR_RESIDUOS,SUMAR_RESIDUOS,VALIDAR_RESIDUO,ENTREGAR_RESULTADO);
  type lista_vectores_t is array(0 to 7) of vector3_t;
  signal rayos_observados,rayos_referencia:lista_vectores_t:=(others=>(others=>(others=>'0')));
  signal total_rayos:natural range 0 to 8:=0;
  signal indice_a,indice_b,mejor_indice_a,mejor_indice_b:natural range 0 to 7:=0;
  signal mayor_separacion:unsigned(63 downto 0):=(others=>'0');
  signal estado:estados:=REPOSO;
  signal inicio_normalizacion,fin_normalizacion,normalizacion_valida:std_logic:='0';
  signal vector_a_normalizar,vector_normalizado,cuaternion_sin_normalizar,cuaternion_registro:vector4_t:=(others=>(others=>'0'));
  signal fase:natural range 0 to 4:=0;
  signal base_observada_1,base_observada_2,base_observada_3,base_referencia_1,base_referencia_2,base_referencia_3:vector3_t:=(others=>(others=>'0'));
  signal matriz_rotacion:matriz3_t:=(others=>(others=>'0'));
  signal indice_residuo:natural range 0 to 7:=0;
  signal valido_registro:std_logic:='0';
  signal producto_cruzado_registro,rayo_proyectado,diferencia_rayo:vector3_t:=(others=>(others=>'0'));
  type cuadrados_vector_t is array(0 to 2) of unsigned(35 downto 0);
  signal cuadrados_par,cuadrados_error:cuadrados_vector_t:=(others=>(others=>'0'));
  signal suma_cuadrados_par,suma_cuadrados_error:unsigned(63 downto 0):=(others=>'0');
  signal productos_x,productos_y,productos_z:vector3_t:=(others=>(others=>'0'));
  signal producto_celda_1,producto_celda_2,producto_celda_3:punto_fijo_t:=(others=>'0');
  signal fila_celda,columna_celda:natural range 0 to 2:=0;
  signal indice_celda:natural range 0 to 8:=0;
  signal vector_a,vector_b,productos_cruzados_a,productos_cruzados_b:vector3_t:=(others=>(others=>'0'));
  signal normalizar_cruzado:boolean:=false;
  signal traza_registro:punto_fijo_t:=(others=>'0');
  signal componentes_candidatas:vector4_t:=(others=>(others=>'0'));
  signal componente_mayor:natural range 0 to 3:=0;
  attribute DONT_TOUCH:string;
  attribute DONT_TOUCH of vector_a_normalizar:signal is "TRUE";
  attribute DONT_TOUCH of vector_a:signal is "TRUE";
  attribute DONT_TOUCH of vector_b:signal is "TRUE";
  attribute DONT_TOUCH of productos_cruzados_a:signal is "TRUE";
  attribute DONT_TOUCH of productos_cruzados_b:signal is "TRUE";
  attribute DONT_TOUCH of traza_registro:signal is "TRUE";
  attribute DONT_TOUCH of componentes_candidatas:signal is "TRUE";
  begin
  cuaternion<=cuaternion_registro;
  valido<=valido_registro;
  busy<='0' when estado=REPOSO else
  '1';
  normalizar:entity work.normalizar_vector4 port map(clk,reset,inicio_normalizacion,vector_a_normalizar,vector_normalizado,fin_normalizacion,normalizacion_valida);
  process(clk)
    variable cruzado,proyeccion:vector3_t;
    variable norma_cuadrada,residual:unsigned(63 downto 0);
    variable diferencia:punto_fijo_t;
    variable traza,parte_w,parte_x,parte_y,parte_z:punto_fijo_t;
    begin
    if rising_edge(clk) then
      fin<='0';
      inicio_normalizacion<='0';
      if reset='1' then
        estado<=REPOSO;
        total_rayos<=0;
        valido_registro<='0';
        cuaternion_registro<=(others=>(others=>'0'));
      elsif nueva_foto='1' then
        total_rayos<=0;
        valido_registro<='0';
        estado<=REPOSO;
        cuaternion_registro<=(others=>(others=>'0'));
      else
        if coincidencia_valida='1' and total_rayos<8 and estado=REPOSO then
          assert to_integer(indice_catalogo)<TOTAL_ESTRELLAS_G5 report "Indice de catalogo fuera de rango" severity failure;
          rayos_observados(total_rayos)<=desempaquetar_rayo(rayo_observado);
          rayos_referencia(total_rayos)<=desempaquetar_rayo(CATALOGO_ESTRELLAS_G5(to_integer(indice_catalogo)));
          total_rayos<=total_rayos+1;
        end if;
        case estado is
          when REPOSO=>
            if start='1' then
              valido_registro<='0';
              cuaternion_registro<=(others=>(others=>'0'));
              if identificacion_valida='0' or total_rayos<5 then
                estado<=ENTREGAR_RESULTADO;
              else
                indice_a<=0;
                indice_b<=1;
                mejor_indice_a<=0;
                mejor_indice_b<=1;
                mayor_separacion<=(others=>'0');
                estado<=LEER_PAREJA;
              end if;
            end if;
          when LEER_PAREJA=>
            vector_a<=rayos_observados(indice_a);
            vector_b<=rayos_observados(indice_b);
            normalizar_cruzado<=false;
            estado<=MULTIPLICAR_COMPONENTES;
          when MULTIPLICAR_COMPONENTES=>
            productos_cruzados_a<=(multiplicar(vector_a(1),vector_b(2)),multiplicar(vector_a(2),vector_b(0)),multiplicar(vector_a(0),vector_b(1)));
            productos_cruzados_b<=(multiplicar(vector_a(2),vector_b(1)),multiplicar(vector_a(0),vector_b(2)),multiplicar(vector_a(1),vector_b(0)));
            estado<=RESTAR_PRODUCTOS;
          when RESTAR_PRODUCTOS=>
            for k in 0 to 2 loop
              cruzado(k):=productos_cruzados_a(k)-productos_cruzados_b(k);
            end loop;
            if normalizar_cruzado then
              vector_a_normalizar<=ampliar_a_vector4(cruzado);
              inicio_normalizacion<='1';
              estado<=ESPERAR_NORMALIZACION;
            else
              producto_cruzado_registro<=cruzado;
              estado<=ELEVAR_CRUZADO;
            end if;
          when ELEVAR_CRUZADO=>
            for k in 0 to 2 loop
              cuadrados_par(k)<=unsigned(resize(producto_cruzado_registro(k),18)*resize(producto_cruzado_registro(k),18));
            end loop;
            estado<=SUMAR_CUADRADOS_PAREJA;
          when SUMAR_CUADRADOS_PAREJA=>
            suma_cuadrados_par<=resize(cuadrados_par(0),64)+resize(cuadrados_par(1),64)+resize(cuadrados_par(2),64);
            estado<=ELEGIR_PAREJA;
          when ELEGIR_PAREJA=>
            if suma_cuadrados_par>mayor_separacion then
              mayor_separacion<=suma_cuadrados_par;
              mejor_indice_a<=indice_a;
              mejor_indice_b<=indice_b;
            end if;
            if indice_b+1<total_rayos then
              indice_b<=indice_b+1;
              estado<=LEER_PAREJA;
            elsif indice_a+2<total_rayos then
              indice_a<=indice_a+1;
              indice_b<=indice_a+2;
              estado<=LEER_PAREJA;
            else
              fase<=0;
              estado<=INICIAR_NORMALIZACION;
            end if;
          when INICIAR_NORMALIZACION=>

            if mayor_separacion<1000000 then
              estado<=ENTREGAR_RESULTADO;
            else
              if fase=2 or fase=3 then
                if fase=2 then
                  vector_a<=rayos_observados(mejor_indice_a);
                  vector_b<=rayos_observados(mejor_indice_b);
                else
                  vector_a<=rayos_referencia(mejor_indice_a);
                  vector_b<=rayos_referencia(mejor_indice_b);
                end if;
                normalizar_cruzado<=true;
                estado<=MULTIPLICAR_COMPONENTES;
              else
                case fase is
                  when 0=>vector_a_normalizar<=ampliar_a_vector4(rayos_observados(mejor_indice_a));
                  when 1=>vector_a_normalizar<=ampliar_a_vector4(rayos_referencia(mejor_indice_a));
                  when others=>vector_a_normalizar<=cuaternion_sin_normalizar;
              end case;
              inicio_normalizacion<='1';
              estado<=ESPERAR_NORMALIZACION;
            end if;
          end if;
          when ESPERAR_NORMALIZACION=>
            if fin_normalizacion='1' then
              if normalizacion_valida='0' then
                estado<=ENTREGAR_RESULTADO;
              else
                case fase is
                  when 0=>base_observada_1<=componentes_xyz(vector_normalizado);
                  when 1=>base_referencia_1<=componentes_xyz(vector_normalizado);
                  when 2=>base_observada_2<=componentes_xyz(vector_normalizado);
                  when 3=>base_referencia_2<=componentes_xyz(vector_normalizado);
                  base_observada_3<=producto_cruzado(base_observada_1,base_observada_2);
                  base_referencia_3<=producto_cruzado(base_referencia_1,componentes_xyz(vector_normalizado));
                  when others=>
                    if vector_normalizado(0)<0 then
                      cuaternion_registro(0)<=-vector_normalizado(0);
                      for k in 1 to 3 loop
                        cuaternion_registro(k)<=vector_normalizado(k);
                      end loop;
                    else
                      cuaternion_registro(0)<=vector_normalizado(0);
                      for k in 1 to 3 loop
                        cuaternion_registro(k)<=-vector_normalizado(k);
                      end loop;
                    end if;
                end case;
                if fase=3 then
                  fila_celda<=0;
                  columna_celda<=0;
                  indice_celda<=0;
                  estado<=MULTIPLICAR_CELDA;
                elsif fase=4 then
                  indice_residuo<=0;
                  valido_registro<='1';
                  estado<=PROYECTAR_RAYO;
                else
                  fase<=fase+1;
                  estado<=INICIAR_NORMALIZACION;
                end if;
              end if;
            end if;
          when MULTIPLICAR_CELDA=>
            producto_celda_1<=multiplicar(base_observada_1(fila_celda),base_referencia_1(columna_celda));
            producto_celda_2<=multiplicar(base_observada_2(fila_celda),base_referencia_2(columna_celda));
            producto_celda_3<=multiplicar(base_observada_3(fila_celda),base_referencia_3(columna_celda));
            estado<=GUARDAR_CELDA;
          when GUARDAR_CELDA=>
            matriz_rotacion(indice_celda)<=producto_celda_1+producto_celda_2+producto_celda_3;
            if indice_celda=8 then
              estado<=CALCULAR_TRAZA;
            else
              indice_celda<=indice_celda+1;
              if columna_celda=2 then
                columna_celda<=0;
                fila_celda<=fila_celda+1;
              else
                columna_celda<=columna_celda+1;
              end if;
              estado<=MULTIPLICAR_CELDA;
            end if;
          when CALCULAR_TRAZA=>
            traza_registro<=matriz_rotacion(0)+matriz_rotacion(4)+matriz_rotacion(8);
            estado<=CALCULAR_CANDIDATAS;
          when CALCULAR_CANDIDATAS=>
            componentes_candidatas(0)<=to_signed(32768,32)+traza_registro;
            componentes_candidatas(1)<=to_signed(32768,32)+shift_left(matriz_rotacion(0),1)-traza_registro;
            componentes_candidatas(2)<=to_signed(32768,32)+shift_left(matriz_rotacion(4),1)-traza_registro;
            componentes_candidatas(3)<=to_signed(32768,32)+shift_left(matriz_rotacion(8),1)-traza_registro;
            estado<=ELEGIR_COMPONENTE;
          when ELEGIR_COMPONENTE=>
            if componentes_candidatas(0)>=componentes_candidatas(1) and componentes_candidatas(0)>=componentes_candidatas(2) and componentes_candidatas(0)>=componentes_candidatas(3) then
              componente_mayor<=0;
            elsif componentes_candidatas(1)>=componentes_candidatas(2) and componentes_candidatas(1)>=componentes_candidatas(3) then
              componente_mayor<=1;
            elsif componentes_candidatas(2)>=componentes_candidatas(3) then
              componente_mayor<=2;
            else
              componente_mayor<=3;
            end if;
            estado<=ARMAR_CUATERNION;
          when ARMAR_CUATERNION=>
            if componente_mayor=0 then
              cuaternion_sin_normalizar<=(componentes_candidatas(0),matriz_rotacion(7)-matriz_rotacion(5),matriz_rotacion(2)-matriz_rotacion(6),matriz_rotacion(3)-matriz_rotacion(1));
            elsif componente_mayor=1 then
              cuaternion_sin_normalizar<=(matriz_rotacion(7)-matriz_rotacion(5),componentes_candidatas(1),matriz_rotacion(1)+matriz_rotacion(3),matriz_rotacion(2)+matriz_rotacion(6));
            elsif componente_mayor=2 then
              cuaternion_sin_normalizar<=(matriz_rotacion(2)-matriz_rotacion(6),matriz_rotacion(1)+matriz_rotacion(3),componentes_candidatas(2),matriz_rotacion(5)+matriz_rotacion(7));
            else
              cuaternion_sin_normalizar<=(matriz_rotacion(3)-matriz_rotacion(1),matriz_rotacion(2)+matriz_rotacion(6),matriz_rotacion(5)+matriz_rotacion(7),componentes_candidatas(3));
            end if;
            fase<=4;
            estado<=INICIAR_NORMALIZACION;
          when PROYECTAR_RAYO=>
            for fila in 0 to 2 loop
              productos_x(fila)<=multiplicar(matriz_rotacion(fila*3),rayos_referencia(indice_residuo)(0));
              productos_y(fila)<=multiplicar(matriz_rotacion(fila*3+1),rayos_referencia(indice_residuo)(1));
              productos_z(fila)<=multiplicar(matriz_rotacion(fila*3+2),rayos_referencia(indice_residuo)(2));
            end loop;
            estado<=SUMAR_PROYECCION;
          when SUMAR_PROYECCION=>
            for fila in 0 to 2 loop
              rayo_proyectado(fila)<=productos_x(fila)+productos_y(fila)+productos_z(fila);
            end loop;
            estado<=RESTAR_RAYOS;
          when RESTAR_RAYOS=>
            for fila in 0 to 2 loop
              diferencia_rayo(fila)<=rayo_proyectado(fila)-rayos_observados(indice_residuo)(fila);
            end loop;
            estado<=ELEVAR_RESIDUOS;
          when ELEVAR_RESIDUOS=>
            for fila in 0 to 2 loop
              cuadrados_error(fila)<=unsigned(resize(diferencia_rayo(fila),18)*resize(diferencia_rayo(fila),18));
            end loop;
            estado<=SUMAR_RESIDUOS;
          when SUMAR_RESIDUOS=>
            suma_cuadrados_error<=resize(cuadrados_error(0),64)+resize(cuadrados_error(1),64)+resize(cuadrados_error(2),64);
            estado<=VALIDAR_RESIDUO;
          when VALIDAR_RESIDUO=>

            if suma_cuadrados_error>65536 then
              valido_registro<='0';
            end if;
            if indice_residuo+1<total_rayos then
              indice_residuo<=indice_residuo+1;
              estado<=PROYECTAR_RAYO;
            else
              estado<=ENTREGAR_RESULTADO;
            end if;
          when ENTREGAR_RESULTADO=>
            if valido_registro='0' then
              cuaternion_registro<=(others=>(others=>'0'));
            end if;
            fin<='1';
            estado<=REPOSO;
        end case;
      end if;
    end if;
  end process;
end;
