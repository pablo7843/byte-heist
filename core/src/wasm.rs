//! The door to JavaScript: plain functions and pointers, no binding generator needed.
use crate::{Config, Machine, Outcome};
use std::cell::RefCell;

#[derive(Default)]
struct Session {
    inbox: Vec<u8>,
    machine: Option<Machine>,
    view: Vec<u32>,
}

thread_local!(static SESSION: RefCell<Session> = RefCell::default());

/// Reserves space for `text`, `data` and `input`, one after the other.
#[unsafe(no_mangle)]
pub extern "C" fn inbox(len: usize) -> *mut u8 {
    SESSION.with_borrow_mut(|s| {
        s.inbox = vec![0; len];
        s.inbox.as_mut_ptr()
    })
}

/// Starts a program and runs it to the end. Returns the number of steps, or 0 if the sizes do not fit.
#[unsafe(no_mangle)]
pub extern "C" fn boot(text: usize, data: usize, base: u32, stack_top: u32, nx: u32, guard_at: u32, guard: u32, limit: usize) -> usize {
    SESSION.with_borrow_mut(|s| {
        let page = crate::PAGE as usize;
        if text > page || data > page || text + data > s.inbox.len() || !base.is_multiple_of(4) || stack_top < crate::STACK_SIZE {
            return 0;
        }
        let (code, rest) = s.inbox.split_at(text);
        let (vars, input) = rest.split_at(data);
        let mut machine = Machine::new(Config {
            text: code.to_vec(), data: vars.to_vec(), input: input.to_vec(),
            base, stack_top, nx: nx != 0, guard_at, guard,
        });
        machine.run(limit);
        s.machine.insert(machine).trace.len()
    })
}

fn with<T: Default>(f: impl FnOnce(&mut Machine, &mut Vec<u32>) -> T) -> T {
    SESSION.with_borrow_mut(|s| match &mut s.machine {
        Some(m) => f(m, &mut s.view),
        None => T::default(),
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn outcome() -> u32 {
    with(|m, _| m.outcome as u32)
}

/// Four words per step: pc, meta, addr, value.
#[unsafe(no_mangle)]
pub extern "C" fn trace() -> usize {
    with(|m, _| m.trace.as_ptr() as usize)
}

/// Moves to a step and returns 33 values (registers and pc) followed by the origin of each register.
#[unsafe(no_mangle)]
pub extern "C" fn seek(step: usize) -> usize {
    with(|m, view| {
        m.seek(step);
        view.clear();
        view.extend(m.regs);
        view.push(m.pc);
        view.extend(m.origins.iter().map(|o| o.iter().copied().find(|&x| x != 0).unwrap_or(0) as u32));
        view.as_ptr() as usize
    })
}

/// Bytes and origins of the stack as it is now.
#[unsafe(no_mangle)]
pub extern "C" fn stack_bytes() -> usize {
    with(|m, _| m.regions[2].bytes.as_ptr() as usize)
}

#[unsafe(no_mangle)]
pub extern "C" fn stack_origins() -> usize {
    with(|m, _| m.regions[2].origin.as_ptr() as usize)
}

/// The same for the page of global variables, where the heap lives.
#[unsafe(no_mangle)]
pub extern "C" fn data_bytes() -> usize {
    with(|m, _| m.regions[1].bytes.as_ptr() as usize)
}

#[unsafe(no_mangle)]
pub extern "C" fn data_origins() -> usize {
    with(|m, _| m.regions[1].origin.as_ptr() as usize)
}

const _: () = assert!(Outcome::TooLong as u32 == 8 && size_of::<crate::Step>() == 16);
