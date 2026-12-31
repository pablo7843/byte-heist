# Byte Heist

**Un robo dentro de un ordenador, letra a letra.** Un juego 2D en pixel art sobre fallos de memoria reales, en la pila y en el heap: roba el programa, defiéndelo, investígalo o arréglalo.

**[Juega en el navegador](https://pablo7843.github.io/byte-heist/)** · [English](README.md)

![La misión del caballo de Troya desde el punto de vista del informático](docs/trojan.jpg)

Un portero apunta los nombres de las visitas sin contar las letras. La torre es su memoria: cada piso son cuatro bytes de la pila. Lo que ha escrito la visita se pinta de rojo y, cuando el rojo llega a la nota de vuelta, el portero trabaja para otro.

**Nada está guionizado.** Debajo del juego hay un procesador RISC-V, escrito en Rust, que ejecuta un programa en C compilado con Clang. Las misiones no saben quién gana: ejecutan el ataque y miran.

## Cuatro bandos

| Bando | Qué haces |
| --- | --- |
| **Ataque** (13 misiones) | Escribir la carta que abre la caja: cambiar una variable vecina, secuestrar la dirección de retorno, inyectar código, filtrar el canario, filtrar una dirección, encadenar trozos del programa (ROP), usar memoria ya liberada, hacer que un servidor lea en voz alta sus secretos |
| **Defensa** (6) | Gastar pocas monedas en un canario, memoria no ejecutable (NX), direcciones aleatorias (ASLR), una cuarentena para la memoria liberada, una contraseña nueva o en arreglar el fallo, sin perder clientes |
| **Análisis** (5) | Rebobinar una grabación, encontrar el instante exacto en que se torció y distinguir una caída de un ataque |
| **Código** (4) | Tres arreglos que compilan. Solo uno aguanta |

También hay un laboratorio sin reglas.

## Saltarse todas las defensas a la vez

![El gran golpe: canario, NX y ASLR encendidos, y la caja abierta](docs/heist.jpg)

Un segundo portero repite tu nombre en voz alta y nunca cierra el texto con un cero. Si el nombre llena el hueco, sigue leyendo lo que hay detrás:

1. 17 letras tapan el primer cero del canario, y lee en voz alta el canario.
2. 24 letras llegan hasta la dirección de retorno, y también la lee. Con una sola dirección real se calculan todas las demás.
3. La última carta deja el canario como estaba, salta al final de `turn_key()` y, desde ahí, a la caja. No se inyecta código.

El canario, NX y ASLR siguen encendidos y hacen su trabajo. Las direcciones del atacante se calculan solo con los bytes que ha dicho el programa, y cambian cada noche.

## Una llave que nadie tiró

![Dos fantasmas: el portero abre una taquilla con una llave vieja](docs/ghosts.jpg)

El tercer portero sí cuenta las letras. Lleva un guardarropa, que es el heap del programa: cuatro taquillas que se prestan y se devuelven. Cuando te vas, vacía tu taquilla pero se queda con la llave, un puntero colgante. Si allí se guarda otra cosa, se fiará de ella como si aún fuera tu ficha.

- Con la llave vieja de una nota, lee en voz alta una dirección interna del programa.
- Con la llave vieja de una ficha, llama al número que haya puesto una nota.

Ninguna letra se escribe fuera de su sitio, así que el canario no tiene nada que vigilar. Liberar dos veces también corrompe la lista de taquillas libres, y eso tampoco está guionizado.

## Un Heartbleed en pequeño

![¿Sigues ahí?: el portero sigue leyendo en las taquillas de al lado](docs/bleed.jpg)

El cuarto programa copia un fallo real: Heartbleed, [CVE-2014-0160](https://nvd.nist.gov/vuln/detail/CVE-2014-0160). Para probar que sigue despierto, el portero repite lo que le digas. Tú le dices cuántas letras hay y él se lo cree: pídele `40:A` y leerá tu letra, la ficha de otra clienta y la contraseña de la caja.

- No se escribe nada ni se salta a ningún sitio, así que el canario, NX y ASLR ni se enteran.
- El arreglo bueno hace lo mismo que [el de OpenSSL](https://github.com/openssl/openssl/commit/96db9023b881d7cd9f379b0c154650d6c108e9a3): si el mensaje dice traer más de lo que ha llegado, se descarta en silencio.
- Con el parche no basta. Una contraseña que se filtró ayer sigue abriendo la caja hasta que alguien la cambia.

Es una réplica del error, no del protocolo: no hay TLS, el tamaño ocupa un byte en vez de dos y los secretos están justo al lado del mensaje. En un servidor real había que preguntar muchas veces y ver qué salía.

## Cuatro puntos de vista

El mismo instante se puede ver como un **juego**, como un **atacante** (desplazamientos, direcciones, registros), como un **analista** (alertas, CWE, un informe que se puede copiar) o como un **informático** (la línea de C y el ensamblador que se está ejecutando). Se puede cambiar en cualquier momento, y avanzar o retroceder de instrucción en instrucción.

## Qué es real y qué no

- Real: instrucciones RV32IM, la pila y el protector de pila tal como los genera Clang, permisos por página y código independiente de la posición que ASLR mueve de sitio.
- Simplificado: un solo proceso, páginas de 4 KB para todo, cuatro llamadas al sistema propias y sin libc. ASLR es más débil que en un sistema real. Las noches con un salto de línea dentro de un secreto se vuelven a sortear y, con el portero que habla, también las que llevan un cero en medio: un ataque real tendría que reintentarlo alguna vez. Un RISC-V de 32 bits se lee mejor que x86-64, pero allí cambian los desplazamientos y las instrucciones.
- El heap es un gestor pequeño, con un solo tamaño de bloque, sin comprobaciones de metadatos y con una cuarentena que se puede encender. Está en la misma página que las variables globales, así que ASLR lo mueve junto con el programa: en un sistema real se mueven por separado. Los gestores reales tienen más tamaños y más comprobaciones.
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
| `programs/` | Los cuatro programas vulnerables en C y sus 44 versiones |
| `core/` | El procesador, en Rust compilado a WebAssembly (sin dependencias) |
| `src/machine.ts` | Ejecuta un programa y encuentra los momentos que importan |
| `src/missions.ts` | Las veintiocho misiones |
| `src/scene.ts` | La torre y el guardarropa, en un canvas |
| `src/lenses.ts` | Los cuatro puntos de vista |

Volver atrás en el tiempo es ejecutar otra vez desde el principio: la máquina es determinista y una ejecución tarda menos que un fotograma.

## Hoja de ruta

1. ~~Desbordamiento de pila, tres defensas y cuatro puntos de vista~~
2. ~~Saltarse las defensas: filtrar una dirección y encadenar trozos del programa (ROP)~~
3. ~~Heap: usar memoria que ya se había liberado~~
4. ~~Una réplica en pequeño de una vulnerabilidad real y conocida (Heartbleed)~~

Licencia MIT. La fuente `PC Sec Head` usa la [SIL Open Font License](src/fonts/pcsec-head-OFL.txt).

## Autor

Hecho por **Pablo Climent**, desarrollador full-stack especializado en ciberseguridad. Más proyectos en [mi portfolio](https://pcliment.is-a.dev/es/) · [LinkedIn](https://www.linkedin.com/in/pabloclimentsanfelix) · [GitHub](https://github.com/pablo7843)
