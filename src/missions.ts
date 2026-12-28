// Every mission is played on the real machine: nothing here says who wins, only what to look at.
import { bleeds, heaps, run, robbed, talks, type Defences, type EventKind, type Patch, type Program, type Run, type Setup } from './machine.ts';

export type Role = 'attacker' | 'guard' | 'analyst' | 'coder';
export type Text = [es: string, en: string];
export type Piece = 'vault' | 'buffer' | 'code' | 'key' | 'canary' | 'password';
export type Shield = 'canary' | 'nx' | 'aslr' | 'late' | 'rotate' | 'patch';

interface Base { id: string; title: Text; brief: Text; hints: Text[]; lesson: Text; program: Program }
export interface Attack extends Base { role: 'attacker'; defences: Defences; pieces: Piece[]; needs?: EventKind }
export interface Visitor {
  name: Text; input: string; foe?: boolean; leaked?: boolean;
  /** What a thief who has studied the program sends when it was built with a canary. */
  guarded?: string;
  /** Only comes to listen: wins if anything secret is said aloud. */
  spy?: boolean;
}
export interface Guard extends Base { role: 'guard'; visitors: Visitor[]; coins: number; locked?: Partial<Record<Shield, Text>> }
export interface Question { ask: Text; mark?: EventKind; options?: Text[]; answer?: number; why: Text }
export interface Case extends Base { role: 'analyst'; setup: Setup; questions: Question[] }
export interface Fix extends Base { role: 'coder'; visitors: Visitor[] }
export type Mission = Attack | Guard | Case | Fix;

export const NONE: Defences = { canary: false, nx: false, aslr: false, patch: 0 };
export const PRICE: Record<Shield, number> = { canary: 1, nx: 1, aslr: 1, late: 1, rotate: 1, patch: 3 };
const A = (n: number) => 'A'.repeat(n);

const ANA: Visitor = { name: ['Ana', 'Ana'], input: 'ANA' };
const MAX: Visitor = { name: ['Maximiliano', 'Maximilian'], input: 'MAXIMILIANO' };
const LONG: Visitor = { name: ['Doña Bartolomea de la Fuente', 'Bartholomew Featherstone'], input: 'BARTOLOMEA DE LA FUENTE' };
const RETURN_THIEF: Visitor = { name: ['La Falsificadora', 'The Forger'], input: `${A(20)}{vault}`, foe: true };
const CODE_THIEF: Visitor = { name: ['El Caballo de Troya', 'The Trojan Horse'], input: `{code}${A(12)}{buffer}`, foe: true };
const VIP_THIEF: Visitor = { name: ['El Vecino', 'The Neighbour'], input: `${A(16)}Z`, foe: true };

// The same people in front of the doorman who repeats names. An empty letter means "yes, that is me".
const CHAT = { ana: { ...ANA, input: 'ANA\n\n' }, long: { ...LONG, input: `${LONG.input}\n\n` } };
const CANARY_THIEF: Visitor = { name: ['El Imitador', 'The Mimic'], input: `${A(20)}{vault}\n\n`, guarded: `${A(17)}\n${A(16)}{canary}${A(8)}{vault}\n\n`, foe: true };
const FOG_THIEF: Visitor = { name: ['La Farera', 'The Lighthouse Keeper'], input: `${A(16)}\n${A(20)}{vault}\n\n`, guarded: `${A(24)}\n${A(28)}{vault}\n\n`, foe: true };
const SPY: Visitor = { name: ['El Espía', 'The Spy'], input: `${A(16)}\n\n`, foe: true, spy: true };
const FORGER: Visitor = { ...RETURN_THIEF, input: `${RETURN_THIEF.input}\n\n` };
/** Asks for the canary, then for the return note, and takes both into account. */
export const HEIST = `${A(17)}\n${A(24)}\n${A(16)}{canary}${A(8)}{key}${A(12)}{vault}\n\n`;

// Phase three: the cloakroom. Each line is an order: e(nter) with a name, l(eave), n(ote) with its text, t(ake it back), r(ead it), c(all me).
const orders = (...lines: string[]) => lines.map(l => `${l}\n`).join('');
const REGULAR: Visitor = { ...ANA, input: orders('eANA', 'c', 'l', '') };
const WRITER: Visitor = { ...MAX, input: orders('eMAX', 'nBUFANDA', 'r', 't', 'c', 'l', '') };
/** Tries every locker, but with the addresses from home. */
const PATIENT: Visitor = { name: ['El Paciente', 'The Patient One'], input: orders('eA', 'l', 'n{vault}', 'n{vault}', 'n{vault}', 'n{vault}', 'c', ''), foe: true };
/** Learns tonight's addresses from an old note, but expects freed lockers to be reused at once. */
export const GHOSTS = orders('nAAAA', 't', 'eA', 'r', 'l', 'n{vault}', 'c', '');
const MEDIUM: Visitor = { name: ['La Médium', 'The Medium'], input: GHOSTS, foe: true };
const READER: Visitor = { ...SPY, input: orders('nAAAA', 't', 'eA', 'r', '') };
const SQUATTER: Visitor = { name: ['El Okupa', 'The Squatter'], input: orders('eA', 'l', 'n{vault}', 'c', ''), foe: true };

// Phase four, the replica of Heartbleed: h(eartbeat) with how many letters and which ones, p(assword) to open the vault.
const POLITE: Visitor = { ...ANA, input: orders('h3:ANA', '') };
const CHATTY: Visitor = { ...MAX, input: orders('h11:MAXIMILIANO', 'h4:HOLA', 'h0:', '') };
export const BLEED = orders('h40:A', 'p{password}', '');
const LISTENER: Visitor = { name: ['La Oyente', 'The Listener'], input: BLEED, foe: true };
const OLD_HAND: Visitor = { name: ['El de Ayer', 'Yesterday’s Man'], input: orders('p{password}', ''), foe: true, leaked: true };
const GOSSIP: Visitor = { ...SPY, name: ['La Cotilla', 'The Gossip'], input: orders('h32:A', '') };

export const MISSIONS: Mission[] = [
  {
    id: 'neighbour', role: 'attacker', program: 'vip', defences: NONE, pieces: [],
    title: ['El vecino', 'The neighbour'],
    brief: ['El portero apunta tu nombre en un hueco de 16 letras. Justo encima guarda si eres VIP: un 0 significa «no». Nadie comprueba cuántas letras escribes.',
      'The doorman writes your name in a gap of 16 letters. Right above it, he keeps whether you are a VIP: 0 means “no”. Nobody checks how many letters you write.'],
    hints: [['El hueco del nombre acaba en la letra 16. ¿Adónde va la 17?', 'The name gap ends at letter 16. Where does the 17th go?'], ['Escribe 17 letras cualesquiera.', 'Type any 17 letters.']],
    lesson: ['No has roto nada: solo has cambiado un dato que estaba al lado. Muchos ataques reales son así de silenciosos.', 'You broke nothing: you just changed a value that lived next door. Many real attacks are this quiet.'],
  },
  {
    id: 'return', role: 'attacker', program: 'door', defences: NONE, pieces: ['vault'],
    title: ['La nota de vuelta', 'The return note'],
    brief: ['Aquí no hay VIP. Pero, antes de atenderte, el portero apuntó en una nota adónde debe volver al terminar. Si la cambias, irá adonde tú digas.',
      'No VIPs here. But before serving you, the doorman wrote a note saying where to go back when he finishes. Change it and he will go wherever you say.'],
    hints: [['La nota está 20 letras por encima del principio de tu nombre: 16 del hueco y 4 del marco.', 'The note is 20 letters above the start of your name: 16 for the gap and 4 for the frame.'], ['20 letras y, después, el botón CAJA.', '20 letters, then the VAULT button.']],
    lesson: ['Has secuestrado la dirección de retorno: el ataque clásico de desbordamiento de pila.', 'You hijacked the return address: the classic stack overflow attack.'],
  },
  {
    id: 'trojan', role: 'attacker', program: 'door', defences: NONE, pieces: ['code', 'buffer'], needs: 'inject',
    title: ['Caballo de Troya', 'Trojan horse'],
    brief: ['Esta vez no sabes dónde está la caja. Mete tus propias órdenes dentro del nombre y haz que el portero vuelva justo ahí.',
      'This time you do not know where the vault is. Hide your own orders inside the name and make the doorman return right there.'],
    hints: [['ÓRDENES ocupa 8 letras y va al principio. La nota sigue estando en la 20.', 'ORDERS takes 8 letters and goes first. The note is still at 20.'], ['ÓRDENES, 12 letras de relleno y MI NOMBRE.', 'ORDERS, 12 filler letters and MY NAME.']],
    lesson: ['El procesador no distingue datos de instrucciones si nadie se lo dice. Por eso existe la memoria no ejecutable.', 'The processor cannot tell data from instructions unless someone says so. That is why non-executable memory exists.'],
  },
  {
    id: 'asleep', role: 'attacker', program: 'vip', defences: { canary: true, nx: true, aslr: true, patch: 0 }, pieces: ['vault', 'buffer', 'code'],
    title: ['El canario dormido', 'The sleeping canary'],
    brief: ['Canario, candado y niebla: todas las defensas encendidas. ¿Seguro que lo cubren todo?', 'Canary, padlock and fog: every defence is on. Do they really cover everything?'],
    hints: [['El canario vigila la nota de vuelta. ¿Qué hay antes de llegar a él?', 'The canary guards the return note. What comes before it?'], ['Funciona lo mismo que en la primera misión.', 'The same trick as in the first mission works.']],
    lesson: ['Las defensas hacen más difícil tomar el control, pero no arreglan el fallo. El único arreglo es contar las letras.', 'Defences make taking control harder, but they do not fix the bug. The only fix is counting the letters.'],
  },
  {
    id: 'first-night', role: 'guard', program: 'door', coins: 1, visitors: [ANA, RETURN_THIEF, MAX],
    locked: { patch: ['El programador llega mañana.', 'The programmer arrives tomorrow.'] },
    title: ['La primera noche', 'The first night'],
    brief: ['Tienes una moneda y esta noche viene una falsificadora de notas. Elige una defensa y abre la puerta.', 'You have one coin, and a note forger is coming tonight. Pick a defence and open the door.'],
    hints: [['Ella no trae órdenes propias: usa una puerta que ya existe.', 'She brings no orders of her own: she uses a door that already exists.'], ['El candado no sirve aquí. El canario y la niebla, sí.', 'The padlock does not help here. The canary and the fog do.']],
    lesson: ['El canario nota que lo han pisado; la niebla cambia las direcciones. El candado no la frena porque la caja es código legítimo.', 'The canary notices it was stepped on; the fog moves the addresses. The padlock does not stop her because the vault is legitimate code.'],
  },
  {
    id: 'informer', role: 'guard', program: 'door', coins: 1, visitors: [MAX, { ...CODE_THIEF, leaked: true }, ANA],
    locked: { canary: ['El canario se pone al compilar, y no tienes el código fuente.', 'The canary is added when compiling, and you do not have the source code.'], patch: ['Sin código fuente no hay arreglo.', 'No source code, no fix.'] },
    title: ['El soplón', 'The informer'],
    brief: ['El programa es de otra empresa y no se puede recompilar. Además, alguien ha contado las direcciones de esta noche al ladrón.', 'The program belongs to another company and cannot be recompiled. Worse, someone has told the thief tonight’s addresses.'],
    hints: [['Si ya conoce las direcciones, ¿sirve de algo moverlas?', 'If the thief already knows the addresses, does moving them help?'], ['Trae sus propias órdenes: prohíbe ejecutar datos.', 'The thief brings their own orders: forbid running data.']],
    lesson: ['La niebla solo vale mientras nadie filtre una dirección. El candado no depende de ningún secreto.', 'Fog only works while nobody leaks an address. The padlock depends on no secret.'],
  },
  {
    id: 'bug', role: 'guard', program: 'vip', coins: 3, visitors: [ANA, VIP_THIEF, LONG, RETURN_THIEF],
    title: ['Tres monedas', 'Three coins'],
    brief: ['Con tres monedas puedes encender todo... o pagar al programador para que arregle el fallo. Y hoy viene una clienta con un nombre muy largo.', 'With three coins you can switch everything on... or pay the programmer to fix the bug. And today a customer with a very long name is coming.'],
    hints: [['Prueba primero con las tres defensas y mira quién entra.', 'Try all three defences first and see who gets in.'], ['Solo el arreglo deja fuera al Vecino y atiende a la clienta.', 'Only the fix keeps the Neighbour out and serves the customer.']],
    lesson: ['Una defensa convierte un robo en una caída. Arreglar el código evita las dos cosas.', 'A defence turns a robbery into a crash. Fixing the code avoids both.'],
  },
  {
    id: 'robbery', role: 'analyst', program: 'door', setup: { ...NONE, program: 'door', input: `${A(20)}{vault}` },
    title: ['El robo del martes', 'Tuesday’s robbery'],
    brief: ['La caja amaneció abierta. Tienes la grabación completa: muévete por la línea de tiempo y reconstruye qué pasó.', 'The vault was found open. You have the full recording: move along the timeline and work out what happened.'],
    hints: [['Avanza letra a letra hasta que una caiga fuera del nombre.', 'Move letter by letter until one lands outside the name.'], ['Usa los botones de salto: se paran en cada momento importante.', 'Use the jump buttons: they stop at every important moment.']],
    questions: [
      { ask: ['Busca el instante exacto en que una letra cae fuera de su sitio.', 'Find the exact moment a letter lands outside its place.'], mark: 'overflow', why: ['La letra 17 pisa el marco. Desde ahí, todo lo demás era evitable.', 'Letter 17 steps on the frame. From there on, everything else was avoidable.'] },
      { ask: ['¿Qué controló el atacante para abrir la caja?', 'What did the attacker control to open the vault?'], options: [['La variable VIP', 'The VIP variable'], ['La dirección de retorno', 'The return address'], ['El código del programa', 'The program’s code']], answer: 1, why: ['Los cuatro bytes de la nota de vuelta son rojos: vienen de la carta.', 'All four bytes of the return note are red: they came from the letter.'] },
      { ask: ['¿Qué defensa no habría servido de nada?', 'Which defence would have been useless?'], options: [['El canario', 'The canary'], ['Memoria no ejecutable (NX)', 'Non-executable memory (NX)'], ['Direcciones aleatorias (ASLR)', 'Random addresses (ASLR)']], answer: 1, why: ['El ladrón reutilizó código legítimo, que sí se puede ejecutar.', 'The thief reused legitimate code, which is allowed to run.'] },
    ],
    lesson: ['Un buen informe dice cuándo empezó, qué se controló y qué lo habría parado. Copia el tuyo en la vista del analista.', 'A good report says when it began, what was controlled and what would have stopped it. Copy yours from the analyst view.'],
  },
  {
    id: 'false-alarm', role: 'analyst', program: 'door', setup: { ...NONE, nx: true, program: 'door', input: `{code}${A(12)}{buffer}` },
    title: ['¿Falsa alarma?', 'False alarm?'],
    brief: ['El programa se cayó anoche y la caja sigue cerrada. El jefe dice que es un fallo cualquiera. ¿Tiene razón?', 'The program crashed last night and the vault is still shut. The boss says it is just a glitch. Is that right?'],
    hints: [['Mira adónde saltó el procesador justo antes de caerse.', 'Look at where the processor jumped right before the crash.'], ['Los primeros 8 bytes del nombre no son letras: son instrucciones.', 'The first 8 bytes of the name are not letters: they are instructions.']],
    questions: [
      { ask: ['Busca el instante en que el procesador obedece al atacante.', 'Find the moment the processor obeys the attacker.'], mark: 'hijack', why: ['Al volver, el procesador lee una dirección que venía en la carta.', 'On returning, the processor reads an address that came in the letter.'] },
      { ask: ['¿Qué fue esto?', 'What was this?'], options: [['Un cliente con un nombre raro', 'A customer with an odd name'], ['Un ataque frenado por una defensa', 'An attack stopped by a defence'], ['Un robo con éxito', 'A successful robbery']], answer: 1, why: ['Llegó a tomar el control, pero la memoria de datos no se podía ejecutar.', 'It did take control, but data memory was not allowed to run.'] },
      { ask: ['¿Qué haces ahora?', 'What do you do now?'], options: [['Nada: no ha pasado nada', 'Nothing: nothing happened'], ['Reiniciar y olvidarlo', 'Restart and forget it'], ['Avisar y arreglar el fallo: volverá', 'Raise it and fix the bug: they will be back']], answer: 2, why: ['El fallo sigue ahí. Con la nota de vuelta le bastaría para robar.', 'The bug is still there. Using the return note alone would be enough to rob you.'] },
    ],
    lesson: ['Una caída extraña puede ser un ataque que casi sale bien. Por eso se investigan.', 'A strange crash can be an attack that almost worked. That is why they are investigated.'],
  },
  {
    id: 'repair', role: 'coder', program: 'vip', visitors: [ANA, VIP_THIEF, LONG, RETURN_THIEF],
    title: ['Arréglalo de verdad', 'Really fix it'],
    brief: ['Tres compañeros proponen tres arreglos. Los tres compilan y los tres parecen razonables. Elige uno y ponlo a prueba.', 'Three colleagues suggest three fixes. All three compile and all three look reasonable. Pick one and put it to the test.'],
    hints: [['¿El límite mide el hueco o un número cualquiera?', 'Does the limit match the gap, or is it just some number?'], ['Comprobar después de escribir es llegar tarde.', 'Checking after writing is checking too late.']],
    lesson: ['El límite debe ser el tamaño real del hueco, contando el cero final, y se comprueba antes de escribir.', 'The limit must be the real size of the gap, counting the final zero, and it is checked before writing.'],
  },
  {
    id: 'chatty', role: 'attacker', program: 'echo', defences: { ...NONE, canary: true }, pieces: ['canary', 'vault'],
    title: ['El portero cotorra', 'The chatty doorman'],
    brief: ['Este portero repite tu nombre en voz alta y espera otra carta por si hay que corregirlo. Con «Está bien» termina. Lee hasta encontrar un cero... y nadie se acordó de escribirlo al final del nombre.', 'This doorman repeats your name aloud and waits for another letter in case he got it wrong. “That’s right” ends the visit. He reads until he finds a zero... and nobody remembered to write one after the name.'],
    hints: [['El canario empieza por un cero, y ahí se calla. ¿Y si una letra tapa ese cero? Es la 17.', 'The canary starts with a zero, and that is where he stops. What if a letter covers that zero? It is the 17th.'], ['Primera carta: 17 letras. Segunda: 16 letras, CANARIO, 8 letras y CAJA. Después, «Está bien».', 'First letter: 17 letters. Second: 16 letters, CANARY, 8 letters and VAULT. Then, “That’s right”.']],
    lesson: ['Un secreto solo protege mientras lo sea. Has leído el canario y lo has vuelto a dejar en su sitio: nadie ha notado nada.', 'A secret only protects while it stays secret. You read the canary and put it back in place: nobody noticed.'],
  },
  {
    id: 'lighthouse', role: 'attacker', program: 'echo', defences: { ...NONE, nx: true, aslr: true }, pieces: ['vault'],
    title: ['Un faro en la niebla', 'A lighthouse in the fog'],
    brief: ['Con la niebla, la caja está cada noche en un sitio distinto. Pero todo el programa se mueve junto: si averiguas dónde está una sola cosa, sabes dónde está todo.', 'With the fog, the vault is somewhere else every night. But the whole program moves together: find out where one single thing is and you know where everything is.'],
    hints: [['La nota de vuelta es una dirección de esta noche. Haz que la lea en voz alta llenando el hueco justo hasta el borde.', 'The return note is one of tonight’s addresses. Make him read it aloud by filling the gap right up to the edge.'], ['Primera carta: 16 letras. Segunda: 20 letras y CAJA, que ya apunta bien. Después, «Está bien».', 'First letter: 16 letters. Second: 20 letters and VAULT, which now points to the right place. Then, “That’s right”.']],
    lesson: ['Una dirección filtrada disipa toda la niebla. Por eso una fuga de memoria es grave aunque no rompa nada.', 'One leaked address clears all the fog. That is why a memory leak is serious even if it breaks nothing.'],
  },
  {
    id: 'errands', role: 'attacker', program: 'safe', defences: { ...NONE, nx: true }, pieces: ['key', 'vault'],
    title: ['Dos recados', 'Two errands'],
    brief: ['La caja nueva solo se abre si antes se gira la llave. No puedes traer órdenes propias, pero el programa ya tiene un trozo que gira la llave y vuelve. ¿Adónde vuelve? Adonde diga la torre.', 'The new vault only opens if the key is turned first. You cannot bring your own orders, but the program already has a piece that turns the key and goes back. Back where? Wherever the tower says.'],
    hints: [['El trozo de la llave se salta 12 letras y lee ahí su propia nota de vuelta. Míralo en la vista del atacante.', 'The key piece skips 12 letters and reads its own return note there. See it in the attacker view.'], ['20 letras, LLAVE, 12 letras y CAJA. Después, «Está bien».', '20 letters, KEY, 12 letters and VAULT. Then, “That’s right”.']],
    lesson: ['Esto es ROP: no metes código, encadenas trozos del que ya había. El candado (NX) no lo frena porque todo es código legítimo.', 'This is ROP: you bring no code, you chain pieces of what was already there. The padlock (NX) does not stop it because it is all legitimate code.'],
  },
  {
    id: 'heist', role: 'attacker', program: 'safe', defences: { canary: true, nx: true, aslr: true, patch: 0 }, pieces: ['canary', 'key', 'vault'],
    title: ['El gran golpe', 'The big heist'],
    brief: ['Canario, candado, niebla y una caja con llave. Todo encendido y todo cambia cada noche. Tienes 8 cartas y un portero que habla demasiado.', 'Canary, padlock, fog and a vault with a key. Everything is on and everything changes every night. You have 8 letters and a doorman who talks too much.'],
    hints: [['Primero, las preguntas: 17 letras para el canario y 24 para la nota de vuelta. Pisar cosas no importa mientras no digas «Está bien».', 'Questions first: 17 letters for the canary and 24 for the return note. Stepping on things does not matter until you say “That’s right”.'], ['Última carta: 16 letras, CANARIO, 8 letras, LLAVE, 12 letras y CAJA.', 'Final letter: 16 letters, CANARY, 8 letters, KEY, 12 letters and VAULT.']],
    lesson: ['Tres defensas encendidas y ninguna rota: las has rodeado con dos fallos pequeños. Muchos ataques reales son así, una cadena.', 'Three defences on and none of them broken: you walked around them using two small bugs. Many real attacks are like this, a chain.'],
  },
  {
    id: 'one-question', role: 'guard', program: 'echo', coins: 2, visitors: [CHAT.ana, CANARY_THIEF, FOG_THIEF],
    locked: { patch: ['El programador está de vacaciones.', 'The programmer is on holiday.'] },
    title: ['Una pregunta cada uno', 'One question each'],
    brief: ['Este portero habla de más y no se puede arreglar hoy. Vienen dos ladrones con prisa: cada uno solo tiene tiempo para sonsacarle un secreto.', 'This doorman talks too much and cannot be fixed today. Two thieves in a hurry are coming: each only has time to get one secret out of him.'],
    hints: [['Uno se aprende el canario; la otra, una dirección. ¿Qué le falta a cada uno?', 'One learns the canary; the other, an address. What is each of them missing?'], ['Ninguno trae órdenes propias, así que el candado no los frena.', 'Neither brings their own orders, so the padlock does not stop them.']],
    lesson: ['Cada defensa cubre a la otra cuando se filtra un secreto. Con tiempo para dos preguntas, ni eso bastaría: hay que arreglar el fallo.', 'Each defence covers for the other when one secret leaks. With time for two questions even that would not be enough: the bug must be fixed.'],
  },
  {
    id: 'innocent', role: 'analyst', program: 'safe', setup: { canary: true, nx: true, aslr: true, patch: 0, program: 'safe', input: HEIST, seed: 7 },
    title: ['La pregunta inocente', 'The innocent question'],
    brief: ['Todas las defensas estaban encendidas, ninguna alarma sonó y la caja está vacía. En la grabación hay cuatro cartas.', 'Every defence was on, no alarm went off and the vault is empty. There are four letters in the recording.'],
    hints: [['No busques el golpe, sino lo que lo hizo posible: algo que el portero dijo.', 'Do not look for the blow but for what made it possible: something the doorman said.'], ['Avanza con los botones de salto hasta la primera respuesta.', 'Use the jump buttons to reach the first answer.']],
    questions: [
      { ask: ['Busca el instante en que se escapa el primer secreto.', 'Find the moment the first secret gets out.'], mark: 'leak', why: ['La letra 17 tapó el cero del canario, y el portero siguió leyendo.', 'Letter 17 covered the canary’s zero, and the doorman kept reading.'] },
      { ask: ['¿Por qué no cantó el canario?', 'Why did the canary not sing?'], options: [['Estaba apagado', 'It was switched off'], ['La última carta lo dejó con su valor correcto', 'The last letter left it with its right value'], ['El ladrón pasó por otro lado', 'The thief went around it']], answer: 1, why: ['El valor que se pisó es idéntico al que había: ya lo conocían.', 'What was written over it is identical to what was there: they already knew it.'] },
      { ask: ['¿Ejecutó código propio?', 'Did they run their own code?'], options: [['Sí, venía escondido en la carta', 'Yes, it was hidden in the letter'], ['No: encadenó dos trozos del programa', 'No: they chained two pieces of the program'], ['No: adivinó la contraseña', 'No: they guessed the password']], answer: 1, why: ['Primero saltó al trozo que gira la llave y, desde ahí, a la caja.', 'First they jumped to the piece that turns the key and, from there, to the vault.'] },
    ],
    lesson: ['El incidente empezó con una respuesta rara, no con el robo. Una fuga de memoria es ya un incidente.', 'The incident began with an odd answer, not with the robbery. A memory leak is already an incident.'],
  },
  {
    id: 'full-stop', role: 'coder', program: 'echo', visitors: [CHAT.ana, SPY, CHAT.long, FORGER],
    title: ['El punto final', 'The full stop'],
    brief: ['Aquí hay dos fallos: nadie cuenta las letras y nadie cierra el texto con un cero. Elige el arreglo que deja sin nada al ladrón y también al espía.', 'There are two bugs here: nobody counts the letters and nobody closes the text with a zero. Pick the fix that leaves both the thief and the spy with nothing.'],
    hints: [['El espía no roba: se conforma con escuchar algo que no debía oír.', 'The spy does not steal: hearing something they should not is enough.'], ['Con 16 letras el hueco está lleno. ¿Dónde cabe el cero?', 'With 16 letters the gap is full. Where would the zero go?']],
    lesson: ['Escribir de más y leer de más son dos fallos distintos, y juntos se saltan todas las defensas. Hay que cerrar los dos.', 'Writing too much and reading too much are two different bugs, and together they get past every defence. Both must be closed.'],
  },
  {
    id: 'forgotten-key', role: 'attacker', program: 'desk', defences: { canary: true, nx: true, aslr: true, patch: 0 }, pieces: [],
    title: ['La llave olvidada', 'The forgotten key'],
    brief: ['Un guardarropa con cuatro taquillas. Al registrarte, tu ficha ocupa una; si te vas, queda libre. Pero el portero no tira la llave. Aquí sí se cuentan las letras: no puedes escribir de más.', 'A cloakroom with four lockers. When you check in, your card takes one; when you leave, it is free again. But the doorman does not throw away the key. Letters are counted here: you cannot write too much.'],
    hints: [['Regístrate y vete. ¿Qué taquilla recibirá lo siguiente que guardes?', 'Check in and leave. Which locker will the next thing you store get?'], ['En la ficha, la casilla VIP va después de 12 letras. Regístrate, vete, deja una nota de 13 letras o más y pide que te llame.', 'On the card, the VIP box comes after 12 letters. Check in, leave, leave a note of 13 letters or more and ask to be called.']],
    lesson: ['Se llama «use-after-free»: usar memoria que ya se había devuelto. Ninguna letra se ha salido de su sitio, así que ninguna defensa ha mirado.', 'This is a use-after-free: using memory that had already been given back. No letter left its place, so no defence was looking.'],
  },
  {
    id: 'wrong-number', role: 'attacker', program: 'bell', defences: { ...NONE, canary: true, nx: true }, pieces: ['vault'],
    title: ['Número equivocado', 'Wrong number'],
    brief: ['En este guardarropa no hay VIP. Cada ficha empieza con un número: el del empleado que te atiende. Cuando pides que te llame, el portero marca lo que ponga ahí.', 'No VIPs in this cloakroom. Each card starts with a number: that of the employee who serves you. When you ask to be called, the doorman dials whatever is there.'],
    hints: [['Una nota y una ficha ocupan lo mismo: 16 letras. La nota empieza donde empezaba el número.', 'A note and a card take the same room: 16 letters. The note starts where the number was.'], ['Regístrate, vete, deja una nota con CAJA y pide que te llame.', 'Check in, leave, leave a note with VAULT and ask to be called.']],
    lesson: ['Has cambiado un puntero a función sin tocar la pila. El canario vigila las notas de vuelta; aquí no había ninguna.', 'You changed a function pointer without touching the stack. The canary guards return notes; there were none here.'],
  },
  {
    id: 'queue', role: 'attacker', program: 'bell', defences: { ...NONE, nx: true, late: true }, pieces: ['vault'],
    title: ['Hacer cola', 'Queueing up'],
    brief: ['Han puesto cuarentena: una taquilla vacía no se vuelve a usar mientras quede otra sin estrenar. El truco de antes ya no funciona a la primera.', 'They have added a quarantine: an empty locker is not reused while there is a brand new one left. The old trick no longer works first time.'],
    hints: [['Hay cuatro taquillas. ¿Qué pasa cuando se acaban las nuevas?', 'There are four lockers. What happens when the new ones run out?'], ['Regístrate, vete, deja cuatro notas con CAJA y pide que te llame.', 'Check in, leave, leave four notes with VAULT and ask to be called.']],
    lesson: ['La cuarentena retrasa el ataque, no lo impide. Llenar la memoria hasta que toque el hueco bueno es una técnica real: «heap spraying».', 'Quarantine delays the attack, it does not prevent it. Filling memory until you get the right gap is a real technique: heap spraying.'],
  },
  {
    id: 'two-ghosts', role: 'attacker', program: 'bell', defences: { canary: true, nx: true, aslr: true, patch: 0 }, pieces: ['vault'],
    title: ['Dos fantasmas', 'Two ghosts'],
    brief: ['Con niebla, el número de la caja cambia cada noche. Pero el portero olvida dos llaves: la de tu ficha y la de tu nota. Una te sirve para mirar y la otra para escribir.', 'With fog, the vault’s number changes every night. But the doorman forgets two keys: the one to your card and the one to your note. One lets you look and the other lets you write.'],
    hints: [['Si retiras una nota y luego te registras, «leer mi nota» ya no lee tu nota.', 'If you take a note back and then check in, “read my note” no longer reads your note.'], ['Deja una nota de 4 letras, retírala, regístrate y lee la nota: ya sabes un número de hoy. Vete, deja una nota con CAJA y pide que te llame.', 'Leave a 4-letter note, take it back, check in and read the note: now you know one of tonight’s numbers. Leave, leave a note with VAULT and ask to be called.']],
    lesson: ['El mismo descuido, dos veces: primero para leer y después para escribir. Así funcionan muchos ataques reales a navegadores.', 'The same slip, twice: first to read and then to write. Many real attacks on browsers work this way.'],
  },
  {
    id: 'lost-property', role: 'guard', program: 'bell', coins: 2, visitors: [REGULAR, PATIENT, WRITER, MEDIUM],
    locked: { patch: ['El fallo aún no está localizado.', 'The bug has not been found yet.'] },
    title: ['Objetos perdidos', 'Lost property'],
    brief: ['Alguien abre la caja sin escribir ni una letra de más. Hay una defensa nueva, la cuarentena. Dos monedas y dos ladrones muy distintos.', 'Someone opens the vault without writing a single letter too many. There is a new defence, the quarantine. Two coins and two very different thieves.'],
    hints: [['Uno prueba todas las taquillas, pero usa direcciones de otra noche.', 'One tries every locker, but uses addresses from another night.'], ['La otra averigua las direcciones de hoy, pero cuenta con que la taquilla se reutilice enseguida.', 'The other finds out tonight’s addresses, but counts on the locker being reused at once.']],
    lesson: ['La cuarentena frena a quien tiene prisa y la niebla a quien no sabe dónde está nada. El canario no pinta nada en el heap.', 'Quarantine stops those in a hurry, and fog those who do not know where things are. The canary has no say on the heap.'],
  },
  {
    id: 'ghost-guest', role: 'analyst', program: 'bell', setup: { canary: true, nx: true, aslr: true, patch: 0, program: 'bell', input: GHOSTS, seed: 5 },
    title: ['El cliente que ya se había ido', 'The guest who had already left'],
    brief: ['La caja se abrió para una ficha cuyo dueño ya se había marchado. Ningún límite superado, ninguna alarma. ¿Dónde está el fallo?', 'The vault opened for a card whose owner had already left. No limit exceeded, no alarm. Where is the bug?'],
    hints: [['Sigue las llaves: en rojo están las que abren una taquilla que ya es de otro.', 'Follow the keys: the red ones open a locker that belongs to something else now.'], ['La primera vez que se usa una llave vieja no es para robar, sino para leer.', 'The first time an old key is used it is not to steal but to read.']],
    questions: [
      { ask: ['Busca la primera vez que el portero usa una llave que ya no debería tener.', 'Find the first time the doorman uses a key he should no longer have.'], mark: 'stale', why: ['Cree que lee una nota, pero en esa taquilla ya hay una ficha.', 'He thinks he is reading a note, but that locker already holds a card.'] },
      { ask: ['¿Qué consiguió el ladrón con esa lectura?', 'What did the thief get from that reading?'], options: [['Una dirección de esta noche', 'One of tonight’s addresses'], ['El valor del canario', 'The canary’s value'], ['Nada: fue un error suyo', 'Nothing: it was their mistake']], answer: 0, why: ['Leyó el número con el que empieza la ficha. Con él se calcula dónde está la caja.', 'They read the number the card starts with. From it, you can work out where the vault is.'] },
      { ask: ['¿En qué momento se equivoca el programa?', 'At what point does the program go wrong?'], options: [['Al escribir la nota', 'When writing the note'], ['Al liberar la taquilla sin tirar la llave', 'When freeing the locker without throwing away the key'], ['Al abrir la caja', 'When opening the vault']], answer: 1, why: ['Todo lo demás es consecuencia. El puntero debía quedar a cero al llamar a free().', 'Everything else follows from it. The pointer should be set to zero when free() is called.'] },
    ],
    lesson: ['En estos fallos, el error y el daño están lejos. Por eso cuesta tanto encontrarlos sin una grabación.', 'In these bugs, the mistake and the damage are far apart. That is why they are so hard to find without a recording.'],
  },
  {
    id: 'empty-pockets', role: 'coder', program: 'bell', visitors: [REGULAR, WRITER, SQUATTER, READER],
    title: ['Vaciar los bolsillos', 'Empty your pockets'],
    brief: ['Hay dos sitios donde se libera una taquilla: la ficha y la nota. Elige el arreglo que no deja ninguna llave vieja.', 'There are two places where a locker is freed: the card and the note. Pick the fix that leaves no old key behind.'],
    hints: [['Limpiar la taquilla no sirve si luego entra otro y el portero sigue teniendo la llave.', 'Cleaning the locker is no use if someone else moves in and the doorman still has the key.'], ['El mismo fallo suele estar en más de un sitio.', 'The same bug is usually in more than one place.']],
    lesson: ['Al encontrar un fallo, busca a sus hermanos. Lenguajes como Rust impiden este error al compilar; en C hay que acordarse siempre.', 'When you find a bug, look for its siblings. Languages like Rust rule this mistake out when compiling; in C you must always remember.'],
  },
  {
    id: 'still-there', role: 'attacker', program: 'pulse', defences: { canary: true, nx: true, aslr: true, patch: 0 }, pieces: ['password'],
    title: ['¿Sigues ahí?', 'Are you still there?'],
    brief: ['Este fallo existió: es Heartbleed, de 2014. Para probar que sigue despierto, el portero repite lo que le digas. Tú pones el número de letras y las letras: «4:HOLA». La caja se abre con una contraseña.', 'This bug was real: it is Heartbleed, from 2014. To prove he is still awake, the doorman repeats whatever you say. You give the number of letters and the letters: “5:HELLO”. The vault opens with a password.'],
    hints: [['¿Y si dices un número más grande que las letras que mandas?', 'What if you say a bigger number than the letters you send?'], ['Pide «40:A». Cuando lea la contraseña en voz alta, usa el botón CONTRASEÑA y dísela.', 'Ask for “40:A”. When he reads the password aloud, use the PASSWORD button and tell him.']],
    lesson: ['Con todas las defensas puestas y sin romper nada. Así se podían leer hasta 64 KB de memoria de un servidor en cada mensaje: contraseñas, sesiones y claves privadas (CVE-2014-0160).', 'With every defence on, and nothing broken. This is how up to 64 KB of a server’s memory could be read with each message: passwords, sessions and private keys (CVE-2014-0160).'],
  },
  {
    id: 'day-after', role: 'guard', program: 'pulse', coins: 4, visitors: [POLITE, OLD_HAND, CHATTY, LISTENER],
    title: ['El día después', 'The day after'],
    brief: ['Es 8 de abril de 2014 y todo el mundo acaba de enterarse del fallo. Ya puedes arreglar el código. Pero alguien pasó ayer por aquí, antes que tú.', 'It is 8 April 2014 and everyone has just heard about the bug. You can fix the code now. But someone came by yesterday, before you did.'],
    hints: [['El canario, el candado y la niebla vigilan lo que se escribe o adónde se salta. Aquí solo se lee.', 'The canary, the padlock and the fog watch what is written or where he jumps. Here, he only reads.'], ['Arreglar el código no borra lo que ya se llevaron.', 'Fixing the code does not undo what was already taken.']],
    lesson: ['Un parche cierra la puerta, pero no devuelve lo robado. Tras Heartbleed hubo que cambiar contraseñas y certificados, no solo actualizar.', 'A patch closes the door, but it does not bring back what was stolen. After Heartbleed, passwords and certificates had to be changed, not just software updated.'],
  },
  {
    id: 'no-trace', role: 'analyst', program: 'pulse', setup: { canary: true, nx: true, aslr: true, patch: 0, program: 'pulse', input: orders('h4:HOLA', 'h40:A', 'p{password}'), seed: 9 },
    title: ['Entró con la contraseña', 'They used the password'],
    brief: ['Alguien abrió la caja con la contraseña correcta, al primer intento. Ningún fallo, ninguna caída. ¿Cómo la sabía?', 'Someone opened the vault with the right password, first time. No error, no crash. How did they know it?'],
    hints: [['No mires la entrada en la caja: mira lo que el portero dijo antes.', 'Do not look at the vault being opened: look at what the doorman said before.'], ['Compara el número que le piden con las letras que le llegan.', 'Compare the number he is asked for with the letters he gets.']],
    questions: [
      { ask: ['Busca el momento en que el portero empieza a leer algo que nadie le había mandado.', 'Find the moment the doorman starts reading something nobody had sent him.'], mark: 'overread', why: ['Le habían llegado menos letras de las que le pidieron repetir, y siguió leyendo.', 'He got fewer letters than he was asked to repeat, and he kept reading.'] },
      { ask: ['En ese mensaje, ¿cuántas letras pidió y cuántas mandó?', 'In that message, how many letters did they ask for and how many did they send?'], options: [['Pidió 4 y mandó 4', 'Asked for 4, sent 4'], ['Pidió 40 y mandó 1', 'Asked for 40, sent 1'], ['Pidió 40 y mandó 40', 'Asked for 40, sent 40']], answer: 1, why: ['El programa se creyó el número. Las otras 39 letras salieron de su memoria.', 'The program believed the number. The other 39 letters came out of its memory.'] },
      { ask: ['El código ya está arreglado. ¿Qué falta por hacer?', 'The code is fixed now. What is left to do?'], options: [['Nada más', 'Nothing else'], ['Encender la niebla (ASLR)', 'Turn on the fog (ASLR)'], ['Cambiar la contraseña', 'Change the password']], answer: 2, why: ['Todo lo que estuvo en esa memoria se da por robado.', 'Everything that was in that memory must be treated as stolen.'] },
    ],
    lesson: ['El Heartbleed real no dejaba rastro en los registros habituales: los servidores no apuntaban esos mensajes. Aquí tenías una grabación.', 'The real Heartbleed left no trace in the usual logs: servers did not record those messages. Here you had a recording.'],
  },
  {
    id: 'two-lines', role: 'coder', program: 'pulse', visitors: [POLITE, CHATTY, LISTENER, GOSSIP],
    title: ['El arreglo de verdad', 'The real fix'],
    brief: ['Uno de estos arreglos hace lo mismo que el que publicó OpenSSL en abril de 2014. Los otros dos suenan bien.', 'One of these fixes does the same as the one OpenSSL published in April 2014. The other two sound good.'],
    hints: [['Un tope fijo no sabe cuántas letras han llegado esta vez.', 'A fixed cap does not know how many letters came this time.'], ['Hay que comparar lo que dicen con lo que llega.', 'What they say must be compared with what arrives.']],
    lesson: ['El original dice: «if (1 + 2 + payload + 16 > s->s3->rrec.length) return 0;». Nunca te fíes de un tamaño que te dice otro: compruébalo.', 'The original reads: “if (1 + 2 + payload + 16 > s->s3->rrec.length) return 0;”. Never trust a size that someone else tells you: check it.'],
  },
];

export const solved = (m: Attack, r: Run) => robbed(r) && (!m.needs || r.events.some(e => e.kind === m.needs));
export const visit = (program: Program, d: Defences, v: Visitor, seed: number) => run({ ...d, program, input: d.canary && v.guarded || v.input, leaked: v.leaked, seed });
/** A thief must leave empty-handed, a spy without hearing anything secret; a customer must be served. */
export const fine = (v: Visitor, r: Run) => (v.spy ? !robbed(r) && !r.said.some(c => c.secret) : v.foe ? !robbed(r) : r.outcome === 'exit');
export const cost = (d: Defences) => (d.canary ? PRICE.canary : 0) + (d.nx ? PRICE.nx : 0) + (d.aslr ? PRICE.aslr : 0) + (d.late ? PRICE.late : 0) + (d.rotate ? PRICE.rotate : 0) + (d.patch ? PRICE.patch : 0);
/** The recording is stopped at the right moment if that is the last thing that happened. */
export function marked(r: Run, kind: EventKind, step: number) {
  const at = r.events.find(e => e.kind === kind)!.step;
  return step >= at && !r.events.some(e => e.step > at && e.step <= step);
}
interface Proposal { patch: Patch; name: Text; code: string }
const DOOR_PATCHES: Proposal[] = [
  { patch: 2, name: ['Limitar a 63', 'Limit to 63'], code: 'if (i >= 63) continue;\nname[i++] = c;' },
  { patch: 3, name: ['Avisar si es largo', 'Warn when too long'], code: 'name[i++] = c;\n/* ... */\nif (i > 15) print("Too long! ");' },
  { patch: 1, name: ['Limitar a 15', 'Limit to 15'], code: 'if (i >= 15) continue;\nname[i++] = c;' },
];
const ECHO_PATCHES: Proposal[] = [
  { patch: 3, name: ['Cerrar el texto', 'Close the text'], code: 'name[i++] = c;\n/* ... */\nif (i) name[i] = 0;' },
  { patch: 1, name: ['Limitar a 15 y cerrar', 'Limit to 15 and close'], code: 'if (i >= 15) continue;\nname[i++] = c;\n/* ... */\nif (i) name[i] = 0;' },
  { patch: 2, name: ['Limitar a 16', 'Limit to 16'], code: 'if (i >= 16) continue;\nname[i++] = c;' },
];
const DESK_PATCHES: Proposal[] = [
  { patch: 3, name: ['Borrar los datos', 'Wipe the data'], code: 'wipe(guest, sizeof *guest);\nfree(guest);\n/* ... */\nwipe(note, sizeof *note);\nfree(note);' },
  { patch: 2, name: ['Tirar la llave de la ficha', 'Throw away the card key'], code: 'free(guest);\nguest = 0;\n/* ... */\nfree(note);' },
  { patch: 1, name: ['Tirar las dos llaves', 'Throw away both keys'], code: 'free(guest);\nguest = 0;\n/* ... */\nfree(note);\nnote = 0;' },
];
const PULSE_PATCHES: Proposal[] = [
  { patch: 2, name: ['Poner un tope', 'Set a cap'], code: 'if (claimed > 32) claimed = 32;\nsay(note, claimed);' },
  { patch: 1, name: ['Comparar con lo que ha llegado', 'Compare with what arrived'], code: 'if (claimed > received) return;\nsay(note, claimed);' },
  { patch: 3, name: ['Borrar la nota antes', 'Wipe the note first'], code: 'wipe(note, 16);\nreceived = read_text(note, 16);\nsay(note, claimed);' },
];
export const patchesFor = (p: Program) => bleeds(p) ? PULSE_PATCHES : heaps(p) ? DESK_PATCHES : talks(p) ? ECHO_PATCHES : DOOR_PATCHES;
