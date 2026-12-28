use super::*;

const TOP: u32 = 0x8000;

fn r(f7: u32, rs2: u32, rs1: u32, f3: u32, rd: u32) -> u32 { f7 << 25 | rs2 << 20 | rs1 << 15 | f3 << 12 | rd << 7 | 0x33 }
fn i(imm: i32, rs1: u32, f3: u32, rd: u32, op: u32) -> u32 { (imm as u32) << 20 | rs1 << 15 | f3 << 12 | rd << 7 | op }
fn s(imm: i32, rs2: u32, rs1: u32, f3: u32) -> u32 { (imm as u32 >> 5 & 127) << 25 | rs2 << 20 | rs1 << 15 | f3 << 12 | (imm as u32 & 31) << 7 | 0x23 }
fn b(imm: i32, rs2: u32, rs1: u32, f3: u32) -> u32 {
    let m = imm as u32;
    (m >> 12 & 1) << 31 | (m >> 5 & 63) << 25 | rs2 << 20 | rs1 << 15 | f3 << 12 | (m >> 1 & 15) << 8 | (m >> 11 & 1) << 7 | 0x63
}

fn machine(code: &[u32], input: &[u8], nx: bool) -> Machine {
    Machine::new(Config {
        text: code.iter().flat_map(|w| w.to_le_bytes()).collect(),
        input: input.to_vec(), base: 0x1000, stack_top: TOP, nx, guard_at: PAGE, ..Config::default()
    })
}

fn alu(ins: u32, a: u32, bb: u32) -> u32 {
    let mut m = machine(&[ins], &[], true);
    (m.regs[1], m.regs[2]) = (a, bb);
    m.step();
    assert_eq!(m.outcome, Outcome::Running);
    m.regs[3]
}

#[test]
fn arithmetic_follows_the_manual() {
    const MIN: u32 = 0x8000_0000;
    for (f7, f3, a, bb, want) in [
        (0, 0, u32::MAX, 2, 1), (0x20, 0, 1, 2, u32::MAX), (0, 1, 1, 33, 2),
        (0, 2, u32::MAX, 0, 1), (0, 3, u32::MAX, 0, 0), (0, 4, 6, 3, 5),
        (0, 5, MIN, 31, 1), (0x20, 5, MIN, 31, u32::MAX), (0, 6, 6, 3, 7), (0, 7, 6, 3, 2),
        (1, 0, 0x10001, 0x10001, 0x20001), (1, 1, u32::MAX, u32::MAX, 0), (1, 2, u32::MAX, u32::MAX, u32::MAX),
        (1, 3, u32::MAX, u32::MAX, u32::MAX - 1),
        // Dividing by zero and the one overflow have fixed answers in RISC-V: they never trap.
        (1, 4, 7, 0, u32::MAX), (1, 4, MIN, u32::MAX, MIN), (1, 5, 7, 0, u32::MAX), (1, 6, 7, 0, 7),
        (1, 6, MIN, u32::MAX, 0), (1, 7, 7, 0, 7), (1, 4, -7i32 as u32, 2, -3i32 as u32), (1, 6, -7i32 as u32, 2, -1i32 as u32),
    ] {
        assert_eq!(alu(r(f7, 2, 1, f3, 3), a, bb), want, "f7={f7} f3={f3} a={a:#x} b={bb:#x}");
    }
    for (imm, f3, a, want) in [
        (-1, 0, 0, u32::MAX), (-1, 2, 0, 0), (-1, 3, 0, 1), (-1, 4, 0, u32::MAX), (3, 1, 1, 8),
        (0x400 | 31, 5, MIN, u32::MAX), (31, 5, MIN, 1), (-1, 7, 5, 5), (-2, 6, 1, u32::MAX),
    ] {
        assert_eq!(alu(i(imm, 1, f3, 3, 0x13), a, 0), want, "imm={imm} f3={f3}");
    }
}

#[test]
fn branches_go_both_ways() {
    for (f3, a, bb, taken) in [(0, 1, 1, true), (1, 1, 1, false), (4, u32::MAX, 0, true), (5, u32::MAX, 0, false), (6, u32::MAX, 0, false), (7, u32::MAX, 0, true)] {
        for jump in [-16, 2048] {
            let mut m = machine(&[0, 0, 0, 0, b(jump, 2, 1, f3)], &[], true);
            m.pc = 0x1010;
            (m.regs[1], m.regs[2]) = (a, bb);
            m.step();
            assert_eq!(m.pc, if taken { 0x1010u32.wrapping_add(jump as u32) } else { 0x1014 }, "f3={f3} jump={jump}");
        }
    }
}

#[test]
fn memory_keeps_bytes_signs_and_origins() {
    let mut m = machine(&[s(-4, 5, 2, 2), i(-3, 2, 0, 6, 3), i(-3, 2, 4, 7, 3), i(-4, 2, 1, 8, 3), i(-4, 2, 2, 9, 3)], &[], true);
    m.regs[5] = 0x7f01_8240;
    m.origins[5] = [0, 9, 0, 0];
    for _ in 0..5 { m.step(); }
    assert_eq!((m.regs[6], m.regs[7], m.regs[8], m.regs[9]), (0xffff_ff82, 0x82, 0xffff_8240, 0x7f01_8240));
    assert_eq!(m.origins[7], [9, 0, 0, 0]);
    assert_eq!(m.origins[9], [0, 9, 0, 0]);
    assert_eq!(m.trace[0], Step { pc: 0x1000, meta: 4 | flag::STORE_TAINTED, addr: m.regs[2] - 4, value: 0x7f01_8240 });
}

/// Reads two bytes, joins them and jumps there.
const HIJACK: [u32; 9] = [0x03f0_0893, 0x73, 0x0005_0293, 0x73, 0x0085_1513, 0x0055_6533, 0x0005_0067, 0, 0];

#[test]
fn the_input_is_followed_until_it_takes_control() {
    let mut m = machine(&HIJACK, &[0x20, 0x10], true);
    m.run(100);
    assert_eq!(m.outcome, Outcome::IllegalInstruction); // it lands on the empty word it asked for
    assert_eq!(m.trace[6].meta & flag::JUMP_TAINTED, flag::JUMP_TAINTED);
    assert_eq!(m.trace[7].pc, 0x1020);
}

#[test]
fn each_wrong_jump_has_its_own_ending() {
    let to = |target: u32, nx| { let mut m = machine(&[0x0000_8067], &[], nx); m.regs[1] = target; m.run(9); m.outcome };
    assert_eq!(to(0x4141_4140, true), Outcome::BadJump);
    assert_eq!(to(0x1002, true), Outcome::BadJump);
    assert_eq!(to(TOP - 64, true), Outcome::NoExec);
    assert_eq!(to(TOP - 64, false), Outcome::IllegalInstruction);
}

#[test]
fn code_cannot_be_written_and_the_edges_are_closed() {
    let store = |addr: u32| { let mut m = machine(&[s(0, 5, 1, 2)], &[], true); m.regs[1] = addr; m.step(); m.outcome };
    assert_eq!(store(0x1000), Outcome::BadAccess);
    assert_eq!(store(TOP - 4), Outcome::Running);
    assert_eq!(store(TOP - 3), Outcome::BadAccess);
    assert_eq!(store(u32::MAX), Outcome::BadAccess);
}

#[test]
fn going_back_and_forward_gives_the_same_machine() {
    let mut m = machine(&HIJACK, &[0x20, 0x10], true);
    m.run(100);
    let end = (m.regs, m.pc, m.origins, m.trace.clone(), m.outcome);
    m.seek(3);
    assert_eq!((m.trace.len(), m.read, m.outcome), (3, 1, Outcome::Running));
    m.seek(end.3.len());
    assert_eq!((m.regs, m.pc, m.origins, m.trace, m.outcome), end);
}

#[test]
fn a_loop_without_end_is_stopped() {
    let mut m = machine(&[0x6f], &[], true);
    m.run(500);
    assert_eq!((m.outcome, m.trace.len()), (Outcome::TooLong, 500));
}
