library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
package matematica_actitud_pkg is
  subtype punto_fijo_t is signed(31 downto 0);
  type vector3_t is array(0 to 2) of punto_fijo_t;
  type vector4_t is array(0 to 3) of punto_fijo_t;
  type matriz3_t is array(0 to 8) of punto_fijo_t;
  function multiplicar(a,b: punto_fijo_t) return punto_fijo_t;
  function producto_cruzado(a,b: vector3_t) return vector3_t;
  function desempaquetar_rayo(a: std_logic_vector(47 downto 0)) return vector3_t;
  function ampliar_a_vector4(a: vector3_t) return vector4_t;
  function componentes_xyz(a: vector4_t) return vector3_t;
end package;
package body matematica_actitud_pkg is
  function multiplicar(a,b: punto_fijo_t) return punto_fijo_t is

    begin
    return resize(shift_right(resize(a,18)*resize(b,18),15),32);
  end;
  function producto_cruzado(a,b: vector3_t) return vector3_t is
    begin
    return (multiplicar(a(1),b(2))-multiplicar(a(2),b(1)),multiplicar(a(2),b(0))-multiplicar(a(0),b(2)),multiplicar(a(0),b(1))-multiplicar(a(1),b(0)));
  end;
  function desempaquetar_rayo(a: std_logic_vector(47 downto 0)) return vector3_t is
    begin
    return (resize(signed(a(47 downto 32)),32),resize(signed(a(31 downto 16)),32),resize(signed(a(15 downto 0)),32));
  end;
  function ampliar_a_vector4(a: vector3_t) return vector4_t is
    begin
    return (a(0),a(1),a(2),to_signed(0,32));
  end;
  function componentes_xyz(a: vector4_t) return vector3_t is
    begin
    return (a(0),a(1),a(2));
  end;
end package body;
