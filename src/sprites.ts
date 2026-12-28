// One palette and the sprites, shared with my portfolio. Each letter is a colour; a dot is see-through.
export const PAL: Record<string, string> = {
  k: '#050a07', d: '#0d1f15', e: '#16432a', G: '#1f7a44', n: '#2bff6a', L: '#b6ffc4',
  H: '#2f6b4d', h: '#1b4432', J: '#26364a', j: '#18222f',
  a: '#d8a657', A: '#f0c674', b: '#7a4a22', B: '#472a14', y: '#ffe66d',
  r: '#ff4057', R: '#8f1d2f', c: '#66ccff', C: '#1f5f8f', p: '#a074ff', P: '#4a2f86',
  w: '#f4fff2', s: '#a5b5ab', S: '#5b6c62', m: '#e0a878', x: 'currentColor',
};


export const S: Record<string, string[]> = {
  run1: [
    '.....kkkkk....', '....kHHHHHkk..', '...kHHHHhhhk..', '...kHHhkkkkk..', '...kHHhknknk..', '...kHHhkkkkk..', '...kHHHhkkk...', '.kkkHHHHHk....', 'kaaakHHHHHk...', 'kaAakHHhHHHkk.', 'kaaakHHHhhHmk.', '.kkkkHHHHkkk..', '....kJJJJk....', '...kJJJJJJk...', '..kJJk.kJJJk..', '.kwwk...kJwwk.', '.kkk.....kkk..'],
  run2: [
    '.....kkkkk....', '....kHHHHHkk..', '...kHHHHhhhk..', '...kHHhkkkkk..', '...kHHhknknk..', '...kHHhkkkkk..', '...kHHHhkkk...', '.kkkHHHHHk....', 'kaaakHHHHHk...', 'kaAakHHHhHk...', 'kaaakHHhhmk...', '.kkkkHHHHkk...', '....kJJJJk....', '....kJJJJk....', '....kJJJJk....', '....kJkwwk....', '....kwwkk.....'],
  robot: ['.......kk.......', '.......yy.......', '..kkkkkkkkkkkk..', '.kppppppppppppk.', 'kppkkkkkkkkkkppk', 'kppkkkkkkkkkkppk', 'kppkknnkknnkkppk', 'kppkknnkknnkkppk', 'kppkkkkkkkkkkppk', 'kppkkknnnnkkkppk', 'kppkkkkkkkkkkppk', '.kppppppppppppk.', '..kkkkkkkkkkkk..', '...kPPPPPPPPk...'],
  skull: ['..xxxxxxx..', '.xxxxxxxxx.', 'xxxxxxxxxxx', 'xx..xxx..xx', 'xx..xxx..xx', 'xxxxx.xxxxx', '.xxxx.xxxx.', '..xxxxxxx..', '..x.x.x.x..', '..x.x.x.x..'],
  lock: ['...xxxxx...', '..xx...xx..', '..x.....x..', '..x.....x..', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxx.xxxxx', 'xxxxx.xxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx'],
  shield: ['.....x.....', '..xxxxxxx..', 'xxxxxxxxxxx', 'xxxxxxxx.xx', 'xxxxxxx.xxx', 'xx.xxx.xxxx', 'xxx.x.xxxxx', '.xxx.xxxxx.', '.xxxxxxxxx.', '..xxxxxxx..', '...xxxxx...', '.....x.....'],
  canary: ['..kkkk......', '.kyyyyk.....', 'kykyyyyk....', 'akyyyyyyk...', '.kyyyyyyykk.', '.kyyyaayyyyk', '.kyyyyaayyk.', '..kyyyyyyk..', '...kkkkkk...', '....a..a....'],
  canary2: ['..kkkk......', '.kyyyyk..k..', 'kykyyyyk.yk.', 'akyyyyykyyyk', '.kyyyyyyyyk.', '.kyyyyyyyk..', '.kyyyyyyk...', '..kyyyyyyk..', '...kkkkkk...', '....a..a....'],
  fog: ['....xxxx....', '..xxxxxxx...', '.xxxxxxxxxx.', 'xxxxxxxxxxxx', '............', '.xxxxxxxx.xx', '............', 'xx.xxxxxxxx.'],
  tick: ['.......xx', '......xx.', 'xx...xx..', '.xx.xx...', '..xxx....', '...x.....'],
  guest: ['...kkkkkk...', '..kbbbbbbk..', '.kbbbbbbbbk.', '.kbmmmmmmbk.', '.kmmkmmkmmk.', '.kmmmmmmmmk.', '..kmmRRmmk..', '...kkkkkk...', '..kccccccck.', '.kcccccccck.', '.kckcccckck.', '.kmkcccckmk.', '..kkccccckk.', '...kJJJJk...', '...kJkkJk...', '...kJk.kJk..', '..kkkk.kkkk.'],
};
