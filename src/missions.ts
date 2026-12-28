// Every mission is played on the real machine: nothing here says who wins, only what to look at.
import { run, robbed, type Defences, type EventKind, type Patch, type Program, type Run, type Setup } from './machine.ts';

export type Role = 'attacker' | 'guard' | 'analyst' | 'coder';
export type Text = [es: string, en: string];
export type Piece = 'vault' | 'buffer' | 'code';
export type Shield = 'canary' | 'nx' | 'aslr' | 'patch';

interface Base { id: string; title: Text; brief: Text; hints: Text[]; lesson: Text; program: Program }
export interface Attack extends Base { role: 'attacker'; defences: Defences; pieces: Piece[]; needs?: EventKind }
export interface Visitor { name: Text; input: string; foe?: boolean; leaked?: boolean }
export interface Guard extends Base { role: 'guard'; visitors: Visitor[]; coins: number; locked?: Partial<Record<Shield, Text>> }
export interface Question { ask: Text; mark?: EventKind; options?: Text[]; answer?: number; why: Text }
export interface Case extends Base { role: 'analyst'; setup: Setup; questions: Question[] }
export interface Fix extends Base { role: 'coder'; visitors: Visitor[] }
export type Mission = Attack | Guard | Case | Fix;

export const NONE: Defences = { canary: false, nx: false, aslr: false, patch: 0 };
export const PRICE: Record<Shield, number> = { canary: 1, nx: 1, aslr: 1, patch: 3 };
const A = (n: number) => 'A'.repeat(n);

const ANA: Visitor = { name: ['Ana', 'Ana'], input: 'ANA' };
const MAX: Visitor = { name: ['Maximiliano', 'Maximilian'], input: 'MAXIMILIANO' };
const LONG: Visitor = { name: ['Doña Bartolomea de la Fuente', 'Bartholomew Featherstone'], input: 'BARTOLOMEA DE LA FUENTE' };
const RETURN_THIEF: Visitor = { name: ['La Falsificadora', 'The Forger'], input: `${A(20)}{vault}`, foe: true };
const CODE_THIEF: Visitor = { name: ['El Caballo de Troya', 'The Trojan Horse'], input: `{code}${A(12)}{buffer}`, foe: true };
const VIP_THIEF: Visitor = { name: ['El Vecino', 'The Neighbour'], input: `${A(16)}Z`, foe: true };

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
];

export const solved = (m: Attack, r: Run) => robbed(r) && (!m.needs || r.events.some(e => e.kind === m.needs));
export const visit = (program: Program, d: Defences, v: Visitor, seed: number) => run({ ...d, program, input: v.input, leaked: v.leaked, seed });
/** A thief must leave empty-handed; a customer must be served. */
export const fine = (v: Visitor, r: Run) => (v.foe ? !robbed(r) : r.outcome === 'exit');
export const cost = (d: Defences) => (d.canary ? PRICE.canary : 0) + (d.nx ? PRICE.nx : 0) + (d.aslr ? PRICE.aslr : 0) + (d.patch ? PRICE.patch : 0);
/** The recording is stopped at the right moment if that is the last thing that happened. */
export function marked(r: Run, kind: EventKind, step: number) {
  const at = r.events.find(e => e.kind === kind)!.step;
  return step >= at && !r.events.some(e => e.step > at && e.step <= step);
}
export const PATCHES: { patch: Patch; name: Text; code: string }[] = [
  { patch: 2, name: ['Limitar a 63', 'Limit to 63'], code: 'if (i >= 63) continue;\nname[i++] = c;' },
  { patch: 3, name: ['Avisar si es largo', 'Warn when too long'], code: 'name[i++] = c;\n/* ... */\nif (i > 15) print("Too long! ");' },
  { patch: 1, name: ['Limitar a 15', 'Limit to 15'], code: 'if (i >= 15) continue;\nname[i++] = c;' },
];
