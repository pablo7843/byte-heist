// Turns RV32IM machine words into the assembly people read. Only what the programs and attacks here use.
const R = 'zero ra sp gp tp t0 t1 t2 s0 s1 a0 a1 a2 a3 a4 a5 a6 a7 s2 s3 s4 s5 s6 s7 s8 s9 s10 s11 t3 t4 t5 t6'.split(' ');
export const REGISTERS = R;

export function disasm(w: number, pc: number): string {
  const rd = R[(w >> 7) & 31], a = R[(w >> 15) & 31], b = R[(w >> 20) & 31], f3 = (w >> 12) & 7, f7 = w >>> 25, i = w >> 20;
  const to = (offset: number) => '0x' + ((pc + offset) >>> 0).toString(16);
  switch (w & 127) {
    case 0x37: return `lui ${rd}, 0x${(w >>> 12).toString(16)}`;
    case 0x17: return `auipc ${rd}, 0x${(w >>> 12).toString(16)}`;
    case 0x6f: { const t = to(((w >> 31) << 20) | (w & 0xff000) | (((w >> 20) & 1) << 11) | (((w >> 21) & 0x3ff) << 1)); return rd === 'zero' ? `j ${t}` : `jal ${t}`; }
    case 0x67: return f3 ? '???' : w === 0x8067 ? 'ret' : rd === 'ra' ? `jalr ${i}(${a})` : `jr ${i}(${a})`;
    case 0x63: { const n = ['beq', 'bne', '', '', 'blt', 'bge', 'bltu', 'bgeu'][f3]; return n ? `${n} ${a}, ${b}, ${to(((w >> 31) << 12) | (((w >> 7) & 1) << 11) | (((w >> 25) & 63) << 5) | (((w >> 8) & 15) << 1))}` : '???'; }
    case 0x03: { const n = ['lb', 'lh', 'lw', '', 'lbu', 'lhu'][f3]; return n ? `${n} ${rd}, ${i}(${a})` : '???'; }
    case 0x23: { const n = ['sb', 'sh', 'sw'][f3]; return n ? `${n} ${b}, ${((w >> 25) << 5) | ((w >> 7) & 31)}(${a})` : '???'; }
    case 0x13:
      if (!f3) return a === 'zero' ? `li ${rd}, ${i}` : i ? `addi ${rd}, ${a}, ${i}` : `mv ${rd}, ${a}`;
      if (f3 === 1 || f3 === 5) return (f3 === 1 ? f7 : f7 & ~32) ? '???' : `${f3 === 1 ? 'slli' : f7 ? 'srai' : 'srli'} ${rd}, ${a}, ${i & 31}`;
      return `${['', '', 'slti', 'sltiu', 'xori', '', 'ori', 'andi'][f3]} ${rd}, ${a}, ${i}`;
    case 0x33: {
      const n = f7 === 0 ? 'add sll slt sltu xor srl or and'.split(' ')[f3] : f7 === 1 ? 'mul mulh mulhsu mulhu div divu rem remu'.split(' ')[f3] : f7 === 32 ? ({ 0: 'sub', 5: 'sra' } as Record<number, string>)[f3] : '';
      return n ? `${n} ${rd}, ${a}, ${b}` : '???';
    }
    case 0x73: return w === 0x73 ? 'ecall' : '???';
    case 0x0f: return 'fence';
  }
  return '???';
}
