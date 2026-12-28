// All the words of the interface, always [Spanish, English].
import type { EventKind, SlotKind } from './machine.ts';
import type { Role, Shield, Text } from './missions.ts';

export type Lens = 'story' | 'attacker' | 'analyst' | 'coder';
export const LENSES: Record<Lens, { name: Text; sprite: string }> = {
  story: { name: ['Juego', 'Game'], sprite: 'canary' },
  attacker: { name: ['Atacante', 'Attacker'], sprite: 'run1' },
  analyst: { name: ['Analista', 'Analyst'], sprite: 'shield' },
  coder: { name: ['Informático', 'Developer'], sprite: 'robot' },
};
export const ROLES: Record<Role, { name: Text; what: Text; lens: Lens; sprite: string }> = {
  attacker: { name: ['Ataque', 'Attack'], what: ['Escribe la carta que abre la caja.', 'Write the letter that opens the vault.'], lens: 'attacker', sprite: 'run1' },
  guard: { name: ['Defensa', 'Defence'], what: ['Elige qué proteger con pocas monedas.', 'Choose what to protect with few coins.'], lens: 'story', sprite: 'canary' },
  analyst: { name: ['Análisis', 'Analysis'], what: ['Reconstruye qué pasó anoche.', 'Work out what happened last night.'], lens: 'analyst', sprite: 'shield' },
  coder: { name: ['Código', 'Code'], what: ['Encuentra el arreglo que aguanta.', 'Find the fix that holds.'], lens: 'coder', sprite: 'robot' },
};

/** The same instant, told by four people. {n} is the letter, {a} an address, {s} the secret that got out. */
export const VOICE: Record<EventKind, Record<Lens, Text>> = {
  start: {
    story: ['El portero abre el turno. La torre es su memoria.', 'The doorman starts his shift. The tower is his memory.'],
    attacker: ['Todavía no han leído nada mío. Miro la torre y cuento huecos.', 'They have read nothing of mine yet. I look at the tower and count gaps.'],
    analyst: ['Proceso iniciado. Sin entrada externa todavía.', 'Process started. No outside input yet.'],
    coder: ['_start llama a main(), y main() a greet().', '_start calls main(), and main() calls greet().'],
  },
  enter: {
    story: ['El portero prepara un hueco de 16 letras y empieza a leer la carta.', 'The doorman prepares a 16-letter gap and starts reading the letter.'],
    attacker: ['Aquí empieza mi hueco. Lo que escriba sube piso a piso.', 'My gap starts here. Whatever I write climbs floor by floor.'],
    analyst: ['El programa empieza a leer datos que controla alguien de fuera.', 'The program starts reading data controlled by an outsider.'],
    coder: ['greet() reserva char name[16] en la pila y llama a read_name().', 'greet() reserves char name[16] on the stack and calls read_name().'],
  },
  write: {
    story: ['Apunta la letra {n}.', 'He writes down letter {n}.'],
    attacker: ['Letra {n} dentro.', 'Letter {n} is in.'],
    analyst: ['Byte {n} de la entrada, copiado en {a}.', 'Input byte {n} copied to {a}.'],
    coder: ['name[i++] = c; con el byte {n}.', 'name[i++] = c; with byte {n}.'],
  },
  overflow: {
    story: ['¡La letra {n} no cabe! El portero la apunta en el piso de arriba.', 'Letter {n} does not fit! The doorman writes it on the floor above.'],
    attacker: ['Byte {n}: ya estoy fuera del hueco. Nadie me ha parado.', 'Byte {n}: I am out of the gap. Nobody stopped me.'],
    analyst: ['ALERTA: escritura fuera del búfer en {a}. Esto ya es un incidente.', 'ALERT: write outside the buffer at {a}. This is already an incident.'],
    coder: ['i vale 16 o más y nadie lo comprueba. Este es el fallo.', 'i is 16 or more and nobody checks. This is the bug.'],
  },
  vip: {
    story: ['La letra {n} cae en la casilla VIP. Ya no dice «no».', 'Letter {n} lands in the VIP box. It no longer says “no”.'],
    attacker: ['Ahora soy VIP. No he tocado ninguna alarma.', 'I am a VIP now, and I touched no alarm.'],
    analyst: ['La variable vip cambia por un dato externo. Ninguna defensa vigila esto.', 'The vip variable changed because of outside data. No defence watches this.'],
    coder: ['v.vip está pegada a v.name: se escribe sin querer.', 'v.vip sits right next to v.name: it gets written by accident.'],
  },
  canary: {
    story: ['¡Ha pisado al canario! Todavía nadie se ha dado cuenta.', 'It stepped on the canary! Nobody has noticed yet.'],
    attacker: ['He pisado el canario. Si no recupera su valor, cantará.', 'I stepped on the canary. Unless it gets its value back, it will sing.'],
    analyst: ['Canario alterado. Si sigue así cuando la función termine, saltará la alarma.', 'Canary altered. If it stays that way when the function ends, the alarm will go off.'],
    coder: ['Se ha sobrescrito la copia de __stack_chk_guard.', 'The copy of __stack_chk_guard was overwritten.'],
  },
  saved: {
    story: ['Pisa el marco: el portero ya no sabrá bien dónde estaba.', 'It steps on the frame: the doorman will not quite know where he was.'],
    attacker: ['Relleno. Lo que busco está justo encima.', 'Filler. What I want is right above.'],
    analyst: ['Registros guardados dañados: el fallo ya no es inofensivo.', 'Saved registers damaged: this bug is no longer harmless.'],
    coder: ['s0 y s1 guardan valores de main(). Se restaurarán mal.', 's0 and s1 hold values for main(). They will be restored wrong.'],
  },
  return: {
    story: ['¡Está cambiando la nota de vuelta!', 'It is changing the return note!'],
    attacker: ['La dirección de retorno. Desde aquí mando yo.', 'The return address. From here on, I am in charge.'],
    analyst: ['CRÍTICO: la dirección de retorno depende de la entrada.', 'CRITICAL: the return address now depends on the input.'],
    coder: ['Se pisa ra guardado. El próximo ret leerá este valor.', 'The saved ra is overwritten. The next ret will read this value.'],
  },
  greet: {
    story: ['Termina de leer y saluda. Aún parece un día normal.', 'He finishes reading and says hello. It still looks like a normal day.'],
    attacker: ['Saluda como si nada. Ahora, a esperar a que vuelva.', 'He says hello as if nothing happened. Now I wait for him to return.'],
    analyst: ['El programa responde con normalidad: desde fuera no se nota nada.', 'The program answers normally: nothing shows from the outside.'],
    coder: ['read_name() ha vuelto. greet() imprime el saludo.', 'read_name() has returned. greet() prints the greeting.'],
  },
  hijack: {
    story: ['Lee la nota falsa y se va adonde dice.', 'He reads the fake note and goes where it says.'],
    attacker: ['¡Ha saltado a {a}! Lo he elegido yo.', 'He jumped to {a}! I chose that.'],
    analyst: ['CRÍTICO: flujo de ejecución secuestrado hacia {a}.', 'CRITICAL: execution flow hijacked towards {a}.'],
    coder: ['ret salta a {a}, un valor que venía en la entrada.', 'ret jumps to {a}, a value that came in the input.'],
  },
  inject: {
    story: ['¡Está obedeciendo las órdenes escondidas en el nombre!', 'He is obeying the orders hidden in the name!'],
    attacker: ['Mi código se está ejecutando dentro de su programa.', 'My code is running inside their program.'],
    analyst: ['CRÍTICO: se ejecutan instrucciones que llegaron como datos.', 'CRITICAL: instructions that arrived as data are running.'],
    coder: ['pc está en la pila. Esos bytes nunca fueron código nuestro.', 'pc is on the stack. Those bytes were never our code.'],
  },
  ask: {
    story: ['Pide otra carta, por si se ha equivocado.', 'He asks for another letter, in case he got it wrong.'],
    attacker: ['Otra oportunidad. Escribo encima, y lo que ya sé no cambia.', 'Another chance. I write over it, and what I know stays true.'],
    analyst: ['El programa lee otra entrada en el mismo búfer, sin reiniciarse.', 'The program reads more input into the same buffer, without restarting.'],
    coder: ['while (read_name(name)): vuelve a leer sobre name[].', 'while (read_name(name)): it reads over name[] again.'],
  },
  waiting: {
    story: ['El portero espera tu carta.', 'The doorman is waiting for your letter.'],
    attacker: ['Espera mi respuesta. Tengo todo el tiempo del mundo.', 'He waits for my answer. I have all the time in the world.'],
    analyst: ['Proceso a la espera de entrada. Los secretos de esta noche siguen valiendo.', 'Process waiting for input. Tonight’s secrets are still valid.'],
    coder: ['read_char() se bloquea hasta que llegue algo.', 'read_char() blocks until something arrives.'],
  },
  echo: {
    story: ['Repite el nombre en voz alta, letra a letra, hasta encontrar un cero.', 'He repeats the name aloud, letter by letter, until he finds a zero.'],
    attacker: ['Ahora lee él. A ver dónde se para.', 'Now he reads. Let us see where he stops.'],
    analyst: ['El programa devuelve la entrada. Hay que mirar si sale algo más.', 'The program sends the input back. Check whether anything else comes out.'],
    coder: ['print(name) avanza hasta el primer byte a cero.', 'print(name) moves on until the first zero byte.'],
  },
  leak: {
    story: ['¡Sigue leyendo fuera del nombre! Se le escapa esto: {s}.', 'He keeps reading past the name! This gets out: {s}.'],
    attacker: ['Me lo está contando él: {s}. Apuntado.', 'He is telling me himself: {s}. Noted.'],
    analyst: ['ALERTA: sale memoria interna del programa ({s}), leída en {a}.', 'ALERT: internal program memory gets out ({s}), read at {a}.'],
    coder: ['name[] no acaba en cero, así que print() sigue y lee: {s}.', 'name[] has no closing zero, so print() carries on and reads: {s}.'],
  },
  forged: {
    story: ['Pisa al canario, pero lo deja exactamente igual que estaba.', 'It steps on the canary, but leaves it exactly as it was.'],
    attacker: ['Le devuelvo su valor al canario. No va a cantar.', 'I give the canary its value back. It will not sing.'],
    analyst: ['El canario se sobrescribe con su propio valor: alguien lo conocía.', 'The canary is overwritten with its own value: somebody knew it.'],
    coder: ['La comparación con __stack_chk_guard va a salir bien.', 'The comparison with __stack_chk_guard is going to pass.'],
  },
  key: {
    story: ['Gira la llave de la caja sin saber quién se lo ha pedido.', 'He turns the vault key without knowing who asked for it.'],
    attacker: ['Primer recado: la llave. El código es suyo; el orden, mío.', 'First errand: the key. The code is theirs; the order is mine.'],
    analyst: ['CRÍTICO: se ejecuta un trozo de turn_key() que nadie había llamado.', 'CRITICAL: a piece of turn_key() runs, and nobody had called it.'],
    coder: ['Entra en turn_key() por la mitad: se salta el prólogo.', 'It enters turn_key() halfway: the prologue is skipped.'],
  },
  chain: {
    story: ['Termina el recado y encuentra otra nota falsa en la torre.', 'He finishes the errand and finds another fake note in the tower.'],
    attacker: ['Y su propio ret me lleva al siguiente: {a}.', 'And their own ret takes me to the next one: {a}.'],
    analyst: ['CRÍTICO: saltos encadenados con datos de la pila (ROP), ahora a {a}.', 'CRITICAL: jumps chained from stack data (ROP), now to {a}.'],
    coder: ['Otro ret que lee ra de la pila: salta a {a}.', 'Another ret that reads ra from the stack: it jumps to {a}.'],
  },
  exit: {
    story: ['Cliente atendido. ¡El siguiente!', 'Customer served. Next!'],
    attacker: ['Me han atendido como a uno más. No he conseguido nada.', 'They served me like anyone else. I got nothing.'],
    analyst: ['El proceso termina bien. Sin acceso a la caja.', 'The process ends cleanly. No access to the vault.'],
    coder: ['main() devuelve 0.', 'main() returns 0.'],
  },
  vault: {
    story: ['¡La caja está abierta!', 'The vault is open!'],
    attacker: ['Caja abierta. Ha sido un placer.', 'Vault open. A pleasure doing business.'],
    analyst: ['INCIDENTE CONFIRMADO: la caja se abrió sin permiso.', 'INCIDENT CONFIRMED: the vault was opened without permission.'],
    coder: ['La llamada al sistema 1000 abre la caja, y nadie tenía permiso.', 'System call 1000 opens the vault, and nobody had permission.'],
  },
  alarm: {
    story: ['¡El canario ha cantado! El portero cierra antes de leer la nota.', 'The canary sang! The doorman shuts down before reading the note.'],
    attacker: ['Me ha delatado el canario. Ni siquiera han leído mi nota.', 'The canary gave me away. They did not even read my note.'],
    analyst: ['Ataque bloqueado por el canario. El servicio se ha caído.', 'Attack blocked by the canary. The service went down.'],
    coder: ['El canario no coincide: __stack_chk_fail() para el programa.', 'The canary does not match: __stack_chk_fail() stops the program.'],
  },
  badjump: {
    story: ['La nota lleva a un sitio que no existe. El portero se cae.', 'The note leads to a place that does not exist. The doorman falls.'],
    attacker: ['Ahí no había nada. La dirección no era buena.', 'There was nothing there. Wrong address.'],
    analyst: ['Caída por salto a una dirección inválida. Conviene investigarla.', 'Crash from a jump to an invalid address. Worth investigating.'],
    coder: ['Violación de segmento: pc apunta fuera del programa.', 'Segmentation fault: pc points outside the program.'],
  },
  noexec: {
    story: ['El candado no le deja obedecer órdenes escritas en la torre.', 'The padlock will not let him obey orders written in the tower.'],
    attacker: ['He llegado a mi código, pero no me dejan ejecutarlo.', 'I reached my code, but they will not let me run it.'],
    analyst: ['Ataque bloqueado por NX: intento de ejecutar datos.', 'Attack blocked by NX: attempt to run data.'],
    coder: ['La página de la pila no tiene permiso de ejecución.', 'The stack page has no execute permission.'],
  },
  badaccess: {
    story: ['La carta es tan larga que se sale de la torre.', 'The letter is so long that it runs off the tower.'],
    attacker: ['Me he pasado: he roto el programa antes de controlarlo.', 'Too much: I broke the program before controlling it.'],
    analyst: ['Caída por escribir fuera de la memoria. Parece una prueba de un atacante.', 'Crash from writing outside memory. It looks like an attacker probing.'],
    coder: ['Violación de segmento al escribir más allá de la pila.', 'Segmentation fault writing past the stack.'],
  },
  illegal: {
    story: ['Las órdenes no tienen sentido. El portero se bloquea.', 'The orders make no sense. The doorman freezes.'],
    attacker: ['Ha intentado ejecutar algo que no es una instrucción.', 'He tried to run something that is not an instruction.'],
    analyst: ['Caída por instrucción ilegal: se ejecutaron datos.', 'Crash from an illegal instruction: data was run.'],
    coder: ['El procesador no reconoce esa instrucción.', 'The processor does not recognise that instruction.'],
  },
  toolong: {
    story: ['El portero da vueltas sin parar. Lo paramos.', 'The doorman goes round in circles. We stop him.'],
    attacker: ['Lo he dejado colgado.', 'I left him hanging.'],
    analyst: ['El proceso no termina: denegación de servicio.', 'The process never ends: denial of service.'],
    coder: ['Bucle infinito: la máquina corta la ejecución.', 'Endless loop: the machine cuts it short.'],
  },
};
/** Sixteen letters exactly: what falls outside is the zero that closes the text. */
export const ZERO: Record<Lens, Text> = {
  story: ['Caben las 16 letras, pero el punto final cae en el piso de arriba.', 'All 16 letters fit, but the full stop lands on the floor above.'],
  attacker: ['Solo se ha salido un cero. Es poco, pero demuestra que no cuentan.', 'Only a zero got out. Not much, but it proves they do not count.'],
  analyst: ['Aviso: un byte a cero fuera del búfer, en {a}. Sin efecto visible.', 'Warning: one zero byte outside the buffer, at {a}. No visible effect.'],
  coder: ['name[16] = 0; falta sitio para el cero final (CWE-193).', 'name[16] = 0; there is no room for the final zero (CWE-193).'],
};

export const SLOTS: Record<SlotKind, { tag: Text; what: Text }> = {
  name: { tag: ['NOMBRE', 'NAME'], what: ['El hueco para tu nombre: 16 letras en total.', 'The gap for your name: 16 letters in total.'] },
  vip: { tag: ['VIP', 'VIP'], what: ['0 significa «no es VIP». Cualquier otra cosa, que sí.', '0 means “not a VIP”. Anything else means yes.'] },
  canary: { tag: ['CANARIO', 'CANARY'], what: ['Un valor secreto. Si cambia, alguien ha pasado por encima.', 'A secret value. If it changes, someone has stepped over it.'] },
  saved: { tag: ['MARCO', 'FRAME'], what: ['Datos que la función guarda para devolverlos al acabar.', 'Values the function keeps so it can give them back at the end.'] },
  return: { tag: ['VUELTA', 'RETURN'], what: ['La nota que dice adónde volver al terminar.', 'The note that says where to go back when finished.'] },
  other: { tag: ['MAIN', 'MAIN'], what: ['Memoria de la función que llamó a esta.', 'Memory of the function that called this one.'] },
};

export const SHIELDS: Record<Shield, { name: Text; real: string; what: Text; sprite: string }> = {
  canary: { name: ['Canario', 'Canary'], real: 'stack canary', what: ['Avisa si alguien pasa por encima camino de la nota.', 'Warns if someone steps over it on the way to the note.'], sprite: 'canary' },
  nx: { name: ['Candado', 'Padlock'], real: 'NX', what: ['Lo escrito en la torre no se puede ejecutar.', 'What is written in the tower cannot be run.'], sprite: 'lock' },
  aslr: { name: ['Niebla', 'Fog'], real: 'ASLR', what: ['Cada noche, las direcciones cambian de sitio.', 'Every night, the addresses move.'], sprite: 'fog' },
  patch: { name: ['Arreglar el código', 'Fix the code'], real: 'i < 15', what: ['El programador cuenta las letras antes de escribir.', 'The programmer counts the letters before writing.'], sprite: 'tick' },
};

export const UI = {
  tagline: ['Un robo dentro de un ordenador, letra a letra.', 'A robbery inside a computer, one letter at a time.'],
  intro: ['Un portero apunta nombres sin contar las letras. Róbale, defiéndelo, investígalo o arréglalo. Debajo hay un procesador de verdad que ejecuta C compilado: nada está guionizado.',
    'A doorman writes down names without counting the letters. Rob him, defend him, investigate him or fix him. Underneath, a real processor runs compiled C: nothing is scripted.'],
  safe: ['Todo ocurre dentro de esta página, en un ordenador simulado.', 'Everything happens inside this page, on a simulated computer.'],
  missions: ['Misiones', 'Missions'], lab: ['Laboratorio', 'Lab'], done: ['Resuelta', 'Solved'],
  labBrief: ['Sin reglas. Cambia la carta, el programa y las defensas, y mira qué pasa.', 'No rules. Change the letter, the program and the defences, and see what happens.'],
  start: ['Empezar', 'Start'], next: ['Siguiente misión', 'Next mission'], again: ['Otra vez', 'Again'], hint: ['Dame una pista', 'Give me a hint'],
  letter: ['Tu carta', 'Your letter'], send: ['Entregar la carta', 'Deliver the letter'], clear: ['Borrar', 'Clear'], filler: ['4 letras', '4 letters'],
  bytes: ['bytes', 'bytes'], raw: ['Admite \\x41 para escribir un byte suelto.', 'Use \\x41 to write a single raw byte.'],
  coins: ['Monedas', 'Coins'], open: ['Abrir la puerta', 'Open the door'], tooDear: ['No te llegan las monedas.', 'You do not have enough coins.'],
  tonight: ['Esta noche vienen', 'Coming tonight'], served: ['Atendido', 'Served'], robbed: ['Ha robado', 'Robbed you'], stopped: ['Frenado', 'Stopped'], harmless: ['Atendido, sin premio', 'Served, empty-handed'], crashed: ['Cliente perdido: el programa se cayó', 'Customer lost: the program crashed'],
  accident: ['Ha abierto la caja sin querer', 'Opened the vault by accident'],
  waiting: ['Esperando', 'Waiting'], watch: ['Ver', 'Watch'], informed: ['conoce las direcciones', 'knows the addresses'],
  customer: ['cliente', 'customer'], thief: ['ladrón', 'thief'],
  compile: ['Poner a prueba', 'Put to the test'], mark: ['Fue justo aquí', 'It was right here'], notYet: ['Todavía no ha pasado.', 'It has not happened yet.'], tooLate: ['Ya había pasado antes.', 'It had already happened.'], wrong: ['No es eso. Mira la grabación otra vez.', 'Not that. Look at the recording again.'],
  won: ['¡Misión cumplida!', 'Mission accomplished!'], lost: ['No ha salido bien', 'That did not work'], tryAgain: ['Mira la grabación, cambia algo y vuelve a probar.', 'Watch the recording, change something and try again.'],
  otherWay: ['La caja se ha abierto, pero no con tus propias órdenes.', 'The vault opened, but not with your own orders.'],
  play: ['Reproducir', 'Play'], pause: ['Pausa', 'Pause'], back: ['Momento anterior', 'Previous moment'], fwd: ['Momento siguiente', 'Next moment'], stepBack: ['Una instrucción atrás', 'One instruction back'], stepFwd: ['Una instrucción adelante', 'One instruction forward'],
  time: ['Línea de tiempo', 'Timeline'], instruction: ['instrucción', 'instruction'], of: ['de', 'of'],
  chatProg: ['Cotorra', 'Chatty'], safeProg: ['Cotorra y llave', 'Chatty, with key'],
  agree: ['Está bien', 'That’s right'], talk: ['La conversación', 'The conversation'], newNight: ['Otra noche', 'Another night'], reuse: ['Reutilizar', 'Reuse'], empty: ['Está bien', 'That’s right'], hears: ['Escuchando...', 'Listening...'], nothing: ['No dice nada más.', 'He says nothing else.'],
  nightOver: ['La próxima carta empieza otra noche, con otros secretos.', 'The next letter starts another night, with other secrets.'], letterOf: ['Carta', 'Letter'], secretKey: ['Amarillo: se le ha escapado.', 'Yellow: it slipped out.'], unknown: ['por averiguar', 'still unknown'], guess: ['sin confirmar', 'unconfirmed'], keyAt: ['la llave', 'the key'], canaryIs: ['el canario', 'the canary'], piece: ['El trozo de la llave', 'The key piece'], spied: ['Se ha llevado un secreto', 'Took a secret away'], spy: ['espía', 'spy'],
  program: ['Programa', 'Program'], doorProg: ['Sin VIP', 'No VIP'], vipProg: ['Con VIP', 'With VIP'], defences: ['Defensas', 'Defences'], leaked: ['El ladrón conoce las direcciones de hoy', 'The thief knows today’s addresses'],
  floors: ['Qué hay en cada piso', 'What is on each floor'], redKey: ['Rojo: lo ha escrito la carta.', 'Red: written by the letter.'],
  map: ['Mapa de la carta', 'Map of the letter'], targets: ['Direcciones que conoces', 'Addresses you know'], registers: ['Registros', 'Registers'], memory: ['La pila, de abajo arriba', 'The stack, bottom to top'], vaultFn: ['la caja', 'the vault'], bufferAt: ['tu nombre', 'your name'], stale: ['Con la niebla, son las de otra noche.', 'With the fog, they are from another night.'],
  log: ['Registro de alertas', 'Alert log'], none: ['Sin alertas hasta ahora.', 'No alerts so far.'], copy: ['Copiar informe', 'Copy report'], copied: ['Copiado', 'Copied'], copyFail: ['El navegador no ha dejado copiar.', 'The browser did not allow copying.'],
  sourceCode: ['Código en C', 'C source'], assembly: ['Lo que ejecuta el procesador', 'What the processor runs'], notOurs: ['Estos bytes venían en la carta', 'These bytes came in the letter'], nowhere: ['Aquí no hay código.', 'There is no code here.'],
  said: ['El portero dice', 'The doorman says'], pickFloor: ['Pulsa un piso para saber qué guarda.', 'Click a floor to see what it holds.'], view: ['Punto de vista', 'Point of view'],
  tower: ['La torre: la pila del programa. Pulsa un piso.', 'The tower: the program’s stack. Click a floor.'],
  demo: ['Una carta demasiado larga cambia la nota de vuelta y abre la caja.', 'A letter that is too long changes the return note and opens the vault.'],
  broken: ['No se ha podido arrancar el procesador. Prueba con un navegador actualizado.', 'The processor could not start. Try an up-to-date browser.'],
} satisfies Record<string, Text>;

export const REPORT = {
  title: ['Informe de incidente', 'Incident report'], verdict: ['Veredicto', 'Verdict'], input: ['Entrada recibida (hex)', 'Input received (hex)'], defences: ['Defensas activas', 'Active defences'], none: ['ninguna', 'none'], timeline: ['Cronología', 'Timeline'], class: ['Clasificación', 'Classification'], advice: ['Recomendación', 'Recommendation'],
  fixLeak: ['Cerrar siempre el texto con un cero, dentro del límite. Lo que ha salido ya no es secreto: hay que reiniciar el proceso para cambiarlo.', 'Always close the text with a zero, within the limit. What got out is no longer secret: restart the process to change it.'],
  fix: ['Comprobar el tamaño antes de escribir en name[]. Las defensas ayudan, pero no sustituyen al arreglo.', 'Check the size before writing to name[]. Defences help, but they do not replace the fix.'],
  ok: ['Nada que corregir en esta ejecución.', 'Nothing to correct in this run.'],
  simulated: ['Ejecución en el ordenador simulado de Canario.', 'Run on Canario’s simulated computer.'],
} satisfies Record<string, Text>;
