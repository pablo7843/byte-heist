# Canario

**Un robo dentro de un ordenador, letra a letra.** Un juego 2D en pixel art sobre un desbordamiento de pila real: roba el programa, defiéndelo, investígalo o arréglalo.

[English](README.md)

![La misión del caballo de Troya desde el punto de vista del informático](docs/trojan.jpg)

Un portero apunta los nombres de las visitas sin contar las letras. La torre es su memoria: cada piso son cuatro bytes de la pila. Lo que ha escrito la visita se pinta de rojo y, cuando el rojo llega a la nota de vuelta, el portero trabaja para otro.

**Nada está guionizado.** Debajo del juego hay un procesador RISC-V, escrito en Rust, que ejecuta un programa en C compilado con Clang. Las misiones no saben quién gana: ejecutan el ataque y miran.

## Cuatro bandos

| Bando | Qué haces |
| --- | --- |
| **Ataque** (8 misiones) | Escribir la carta que abre la caja: cambiar una variable vecina, secuestrar la dirección de retorno, inyectar código, filtrar el canario, filtrar una dirección, encadenar trozos del programa (ROP) |
| **Defensa** (4) | Gastar pocas monedas en un canario, memoria no ejecutable (NX), direcciones aleatorias (ASLR) o en arreglar el fallo, sin perder clientes |
| **Análisis** (3) | Rebobinar una grabación, encontrar el instante exacto en que se torció y distinguir una caída de un ataque |
| **Código** (2) | Tres arreglos que compilan. Solo uno aguanta |

También hay un laboratorio sin reglas.

## Saltarse todas las defensas a la vez

![El gran golpe: canario, NX y ASLR encendidos, y la caja abierta](docs/heist.jpg)

Un segundo portero repite tu nombre en voz alta y nunca cierra el texto con un cero. Si el nombre llena el hueco, sigue leyendo lo que hay detrás:

1. 17 letras tapan el primer cero del canario, y lee en voz alta el canario.
2. 24 letras llegan hasta la dirección de retorno, y también la lee. Con una sola dirección real se calculan todas las demás.
3. La última carta deja el canario como estaba, salta al final de `turn_key()` y, desde ahí, a la caja. No se inyecta código.

El canario, NX y ASLR siguen encendidos y hacen su trabajo. Las direcciones del atacante se calculan solo con los bytes que ha dicho el programa, y cambian cada noche.

## Cuatro puntos de vista

El mismo instante se puede ver como un **juego**, como un **atacante** (desplazamientos, direcciones, registros), como un **analista** (alertas, CWE, un informe que se puede copiar) o como un **informático** (la línea de C y el ensamblador que se está ejecutando). Se puede cambiar en cualquier momento, y avanzar o retroceder de instrucción en instrucción.

## Qué es real y qué no

- Real: instrucciones RV32IM, la pila y el protector de pila tal como los genera Clang, permisos por página y código independiente de la posición que ASLR mueve de sitio.
- Simplificado: un solo proceso, páginas de 4 KB para todo, cuatro llamadas al sistema propias y sin libc. ASLR es más débil que en un sistema real. Las noches con un salto de línea dentro de un secreto se vuelven a sortear y, con el portero que habla, también las que llevan un cero en medio: un ataque real tendría que reintentarlo alguna vez. Un RISC-V de 32 bits se lee mejor que x86-64, pero allí cambian los desplazamientos y las instrucciones.
- Seguir los bytes rojos es una aproximación: los desplazamientos de bits y las comparaciones marcan todo el resultado, y no se siguen las decisiones tomadas a causa de la entrada.

Todo ocurre dentro de la página. No hay servidor ni se envía nada a ninguna parte.

## Cómo ejecutarlo

Node 22.18 o posterior:

```sh
npm install
npm run dev
```

El núcleo y los programas ya compilados están en el repositorio. Para volver a compilarlos:

```sh
npm run core                                  # Rust con el destino wasm32-unknown-unknown
pip install -r programs/requirements.txt
python programs/build.py                      # Clang, mediante el paquete ziglang
```

## Pruebas

```sh
npm test                 # ataques contra cada defensa, y que cada misión tiene la solución que enseña
cd core && cargo test    # el procesador
```

## Cómo está hecho

| | |
| --- | --- |
| `programs/` | Los dos programas vulnerables en C y sus 32 versiones |
| `core/` | El procesador, en Rust compilado a WebAssembly (sin dependencias) |
| `src/machine.ts` | Ejecuta un programa y encuentra los momentos que importan |
| `src/missions.ts` | Las diecisiete misiones |
| `src/scene.ts` | La torre, en un canvas |
| `src/lenses.ts` | Los cuatro puntos de vista |

Volver atrás en el tiempo es ejecutar otra vez desde el principio: la máquina es determinista y una ejecución tarda menos que un fotograma.

## Hoja de ruta

1. ~~Desbordamiento de pila, tres defensas y cuatro puntos de vista~~
2. ~~Saltarse las defensas: filtrar una dirección y encadenar trozos del programa (ROP)~~
3. Heap: usar memoria que ya se había liberado
4. Una réplica en pequeño de una vulnerabilidad real y conocida

Licencia MIT. La fuente `PC Sec Head` usa la [SIL Open Font License](src/fonts/pcsec-head-OFL.txt).
