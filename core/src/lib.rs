//! A small RV32IM computer that remembers where every byte came from.
//!
//! Each byte in memory and in the registers carries an "origin": 0 if the program made it, or
//! `n + 1` if it came from byte `n` of the visitor's input. That is what paints the attack red.
//!
//! Going back in time is just running again: the machine is deterministic and a whole run takes
//! far less than a frame, so there is no undo log to get wrong.

mod wasm;

pub const PAGE: u32 = 0x1000;
pub const STACK_SIZE: u32 = 0x1000;
/// Room left above the first frame, as a real process has its arguments and environment there.
pub const HEADROOM: u32 = 96;

pub mod flag {
    pub const STORE_TAINTED: u32 = 1 << 8;
    pub const EXEC_TAINTED: u32 = 1 << 9;
    pub const JUMP_TAINTED: u32 = 1 << 10;
    pub const OUTPUT: u32 = 1 << 11;
    pub const INPUT: u32 = 1 << 12;
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Outcome {
    Running = 0,
    Exit = 1,
    Vault = 2,
    CanaryAlarm = 3,
    /// The processor was sent to an address that holds no code at all.
    BadJump = 4,
    /// The address exists, but that page is not allowed to run.
    NoExec = 5,
    BadAccess = 6,
    IllegalInstruction = 7,
    TooLong = 8,
}

/// One executed instruction. `meta` holds the size of the store in its low byte, plus `flag` bits.
#[derive(Clone, Copy, Default, PartialEq, Debug)]
#[repr(C)]
pub struct Step {
    pub pc: u32,
    pub meta: u32,
    pub addr: u32,
    pub value: u32,
}

type Origin = [u16; 4];
const CLEAN: Origin = [0; 4];

fn any(o: Origin) -> u16 {
    o.into_iter().find(|&x| x != 0).unwrap_or(0)
}

#[derive(Clone, Default)]
pub struct Region {
    pub base: u32,
    pub exec: bool,
    pub write: bool,
    pub bytes: Vec<u8>,
    pub origin: Vec<u16>,
}

impl Region {
    fn new(base: u32, bytes: Vec<u8>, write: bool, exec: bool) -> Self {
        let origin = vec![0; bytes.len()];
        Region { base, exec, write, bytes, origin }
    }
    fn at(&self, addr: u32, size: u32) -> Option<usize> {
        let off = addr.checked_sub(self.base)? as usize;
        (off + size as usize <= self.bytes.len()).then_some(off)
    }
}

#[derive(Clone, Default)]
pub struct Config {
    pub text: Vec<u8>,
    pub data: Vec<u8>,
    pub input: Vec<u8>,
    pub base: u32,
    pub stack_top: u32,
    pub nx: bool,
    /// Where in `data` the stack guard lives, and the value it takes in this run.
    pub guard_at: u32,
    pub guard: u32,
}

pub struct Machine {
    config: Config,
    pub regs: [u32; 32],
    pub origins: [Origin; 32],
    pub pc: u32,
    pub regions: [Region; 3],
    pub read: usize,
    pub trace: Vec<Step>,
    pub outcome: Outcome,
}

impl Machine {
    pub fn new(config: Config) -> Self {
        let mut data = config.data.clone();
        data.resize(PAGE as usize, 0);
        let at = config.guard_at as usize;
        if at + 4 <= data.len() {
            data[at..at + 4].copy_from_slice(&config.guard.to_le_bytes());
        }
        let mut text = config.text.clone();
        text.resize(PAGE as usize, 0);
        let mut regs = [0; 32];
        regs[2] = config.stack_top - HEADROOM;
        let open = !config.nx;
        Machine {
            regs,
            origins: [CLEAN; 32],
            pc: config.base,
            regions: [
                Region::new(config.base, text, false, true),
                Region::new(config.base + PAGE, data, true, open),
                Region::new(config.stack_top - STACK_SIZE, vec![0; STACK_SIZE as usize], true, open),
            ],
            read: 0,
            trace: Vec::new(),
            outcome: Outcome::Running,
            config,
        }
    }

    /// Leaves the machine exactly as it was after `steps` instructions.
    pub fn seek(&mut self, steps: usize) {
        if steps < self.trace.len() {
            *self = Machine::new(std::mem::take(&mut self.config));
        }
        while self.trace.len() < steps && self.outcome == Outcome::Running {
            self.step();
        }
    }

    pub fn run(&mut self, limit: usize) {
        self.seek(limit);
        if self.outcome == Outcome::Running {
            self.outcome = Outcome::TooLong;
        }
    }

    fn find(&self, addr: u32, size: u32) -> Option<(usize, usize)> {
        self.regions.iter().enumerate().find_map(|(i, r)| Some((i, r.at(addr, size)?)))
    }

    fn load(&self, addr: u32, size: u32) -> Option<(u32, Origin)> {
        let (r, off) = self.find(addr, size)?;
        let (mut value, mut origin) = (0, CLEAN);
        for i in 0..size as usize {
            value |= (self.regions[r].bytes[off + i] as u32) << (8 * i);
            origin[i] = self.regions[r].origin[off + i];
        }
        Some((value, origin))
    }

    fn store(&mut self, addr: u32, size: u32, value: u32, origin: Origin) -> Option<()> {
        let (r, off) = self.find(addr, size)?;
        let region = &mut self.regions[r];
        if !region.write {
            return None;
        }
        for i in 0..size as usize {
            region.bytes[off + i] = (value >> (8 * i)) as u8;
            region.origin[off + i] = origin[i];
        }
        Some(())
    }

    fn fetch(&self) -> Result<(u32, Origin), Outcome> {
        if !self.pc.is_multiple_of(4) {
            return Err(Outcome::BadJump);
        }
        let (r, _) = self.find(self.pc, 4).ok_or(Outcome::BadJump)?;
        if !self.regions[r].exec {
            return Err(Outcome::NoExec);
        }
        self.load(self.pc, 4).ok_or(Outcome::BadJump)
    }

    fn set(&mut self, rd: usize, value: u32, origin: Origin) {
        if rd != 0 {
            self.regs[rd] = value;
            self.origins[rd] = origin;
        }
    }

    pub fn step(&mut self) {
        if self.outcome != Outcome::Running {
            return;
        }
        let mut step = Step { pc: self.pc, ..Step::default() };
        let result = self.fetch().and_then(|(ins, origin)| {
            if any(origin) != 0 {
                step.meta |= flag::EXEC_TAINTED;
            }
            self.execute(ins, &mut step)
        });
        if let Err(outcome) = result {
            self.outcome = outcome;
        }
        self.trace.push(step);
    }

    fn execute(&mut self, ins: u32, step: &mut Step) -> Result<(), Outcome> {
        const ILLEGAL: Outcome = Outcome::IllegalInstruction;
        let rd = (ins >> 7 & 31) as usize;
        let rs1 = (ins >> 15 & 31) as usize;
        let rs2 = (ins >> 20 & 31) as usize;
        let f3 = ins >> 12 & 7;
        let f7 = ins >> 25;
        let (a, b) = (self.regs[rs1], self.regs[rs2]);
        let (oa, ob) = (self.origins[rs1], self.origins[rs2]);
        let imm_i = (ins as i32 >> 20) as u32;
        let mut next = self.pc.wrapping_add(4);

        match ins & 0x7f {
            0x37 => self.set(rd, ins & 0xffff_f000, CLEAN),
            0x17 => self.set(rd, self.pc.wrapping_add(ins & 0xffff_f000), CLEAN),
            0x6f => {
                let imm = ((ins as i32 >> 31) as u32) << 20 | (ins & 0xf_f000) | (ins >> 20 & 1) << 11 | (ins >> 21 & 0x3ff) << 1;
                self.set(rd, next, CLEAN);
                next = self.pc.wrapping_add(imm);
            }
            0x67 if f3 == 0 => {
                if any(oa) != 0 {
                    step.meta |= flag::JUMP_TAINTED;
                }
                self.set(rd, next, CLEAN);
                next = a.wrapping_add(imm_i) & !1;
                step.value = next;
            }
            0x63 => {
                let imm = ((ins as i32 >> 31) as u32) << 12 | (ins >> 7 & 1) << 11 | (ins >> 25 & 0x3f) << 5 | (ins >> 8 & 15) << 1;
                let taken = match f3 {
                    0 => a == b,
                    1 => a != b,
                    4 => (a as i32) < b as i32,
                    5 => a as i32 >= b as i32,
                    6 => a < b,
                    7 => a >= b,
                    _ => return Err(ILLEGAL),
                };
                if taken {
                    next = self.pc.wrapping_add(imm);
                }
            }
            0x03 => {
                let size = match f3 { 0 | 4 => 1, 1 | 5 => 2, 2 => 4, _ => return Err(ILLEGAL) };
                step.addr = a.wrapping_add(imm_i);
                let (raw, mut origin) = self.load(step.addr, size).ok_or(Outcome::BadAccess)?;
                let value = match f3 { 0 => raw as i8 as u32, 1 => raw as i16 as u32, _ => raw };
                // A sign-extended byte is still that byte.
                for i in size as usize..4 {
                    origin[i] = if f3 < 2 { origin[size as usize - 1] } else { 0 };
                }
                self.set(rd, value, origin);
            }
            0x23 => {
                let size = match f3 { 0 => 1, 1 => 2, 2 => 4, _ => return Err(ILLEGAL) };
                let imm = (ins as i32 >> 25 << 5) as u32 | rd as u32;
                step.addr = a.wrapping_add(imm);
                step.value = if size == 4 { b } else { b & ((1 << (8 * size)) - 1) };
                step.meta |= size;
                if ob[..size as usize].iter().any(|&o| o != 0) {
                    step.meta |= flag::STORE_TAINTED;
                }
                self.store(step.addr, size, b, ob).ok_or(Outcome::BadAccess)?;
            }
            0x13 => {
                let sh = imm_i & 31;
                let value = match f3 {
                    0 => a.wrapping_add(imm_i),
                    1 if f7 == 0 => a << sh,
                    2 => ((a as i32) < imm_i as i32) as u32,
                    3 => (a < imm_i) as u32,
                    4 => a ^ imm_i,
                    5 if f7 == 0 => a >> sh,
                    5 if f7 == 0x20 => (a as i32 >> sh) as u32,
                    6 => a | imm_i,
                    7 => a & imm_i,
                    _ => return Err(ILLEGAL),
                };
                self.set(rd, value, mix(f3, oa, CLEAN));
            }
            0x33 => {
                let value = match (f7, f3) {
                    (0, 0) => a.wrapping_add(b),
                    (0x20, 0) => a.wrapping_sub(b),
                    (0, 1) => a << (b & 31),
                    (0, 2) => ((a as i32) < b as i32) as u32,
                    (0, 3) => (a < b) as u32,
                    (0, 4) => a ^ b,
                    (0, 5) => a >> (b & 31),
                    (0x20, 5) => (a as i32 >> (b & 31)) as u32,
                    (0, 6) => a | b,
                    (0, 7) => a & b,
                    (1, 0) => a.wrapping_mul(b),
                    (1, 1) => ((a as i32 as i64 * b as i32 as i64) >> 32) as u32,
                    (1, 2) => ((a as i32 as i64).wrapping_mul(b as i64) >> 32) as u32,
                    (1, 3) => ((a as u64 * b as u64) >> 32) as u32,
                    (1, 4) => if b == 0 { u32::MAX } else { (a as i32).wrapping_div(b as i32) as u32 },
                    (1, 5) => a.checked_div(b).unwrap_or(u32::MAX),
                    (1, 6) => if b == 0 { a } else { (a as i32).wrapping_rem(b as i32) as u32 },
                    (1, 7) => a.checked_rem(b).unwrap_or(a),
                    _ => return Err(ILLEGAL),
                };
                let origin = if f7 == 1 { [any(oa).max(any(ob)); 4] } else { mix(f3, oa, ob) };
                self.set(rd, value, origin);
            }
            0x0f => {} // fence: one core, nothing to order
            0x73 if ins == 0x73 => self.syscall(step)?,
            _ => return Err(ILLEGAL),
        }
        self.pc = next;
        Ok(())
    }

    fn syscall(&mut self, step: &mut Step) -> Result<(), Outcome> {
        match self.regs[17] {
            63 => {
                step.meta |= flag::INPUT;
                step.addr = self.read as u32;
                match self.config.input.get(self.read) {
                    Some(&byte) => {
                        self.read += 1;
                        let origin = self.read.min(u16::MAX as usize) as u16;
                        self.set(10, byte as u32, [origin, 0, 0, 0]);
                    }
                    None => self.set(10, u32::MAX, CLEAN),
                }
                step.value = self.regs[10];
            }
            64 => {
                step.meta |= flag::OUTPUT;
                step.value = self.regs[10] & 0xff;
            }
            93 => return Err(Outcome::Exit),
            1000 => return Err(Outcome::Vault),
            1001 => return Err(Outcome::CanaryAlarm),
            _ => return Err(Outcome::IllegalInstruction),
        }
        Ok(())
    }
}

/// Origins after an operation. Adding, copying and bitwise work keep each byte in its place;
/// shifts and comparisons move bits around, so the whole result counts as coming from the input.
fn mix(f3: u32, a: Origin, b: Origin) -> Origin {
    if matches!(f3, 0 | 4 | 6 | 7) {
        std::array::from_fn(|i| if a[i] != 0 { a[i] } else { b[i] })
    } else {
        let one = any(a);
        [if one != 0 { one } else { any(b) }; 4]
    }
}

#[cfg(test)]
mod tests;
