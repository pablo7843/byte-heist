// The tiny "operating system" shared by every program: three system calls and the stack guard.
#include "rt.h"

static int sys(int number, int arg) {
  register int a0 __asm__("a0") = arg;
  register int a7 __asm__("a7") = number;
  __asm__ volatile("ecall" : "+r"(a0) : "r"(a7) : "memory");
  return a0;
}

int read_char(void) { return sys(63, 0); }
void print(const char *s) { while (*s) sys(64, *s++); }

// The loader writes a random value here before the program starts.
unsigned __stack_chk_guard __attribute__((section(".data"))) = 0xC0DEC0DE;
void __stack_chk_fail(void) { sys(1001, 0); }

#ifdef KEY
// This vault has a lock of its own. Nothing in the program calls either function.
static volatile int unlocked __attribute__((section(".data"))) = 0;
__attribute__((used)) void turn_key(void) { unlocked = 1; }
__attribute__((used)) void open_vault(void) { if (unlocked) sys(1000, 0); }
#else
__attribute__((used)) void open_vault(void) { sys(1000, 0); }
#endif

#ifdef HEAP
// A heap with a single size, like one bin of a real allocator: four lockers of 16 bytes.
// A free locker keeps in its first word the address of the next free one.
struct locker { struct locker *next; int rest[3]; };
static struct locker heap[4] __attribute__((section(".data"))) = {{0}};
static struct locker *freed __attribute__((section(".data"))) = 0;
static int used __attribute__((section(".data"))) = 0;
// The loader can switch this on: freed lockers go to the back of the queue instead of being reused at once.
static volatile int quarantine __attribute__((section(".data"))) = 0;

void *malloc(unsigned size) {
  if (size > sizeof(struct locker)) return 0;
  if (used < 4 && (quarantine || !freed)) return &heap[used++];
  struct locker *p = freed;
  if (p) freed = p->next;
  return p;
}
void free(void *gone) {
  struct locker *p = gone, **at = &freed;
  if (quarantine) while (*at) at = &(*at)->next;
  p->next = *at;
  *at = p;
}
void say(const char *s, int length) { while (length-- > 0) sys(64, *s++); }
void wipe(void *p, int size) { volatile char *c = p; while (size-- > 0) *c++ = 0; }
#endif

int main(void);
__attribute__((naked, section(".start"))) void _start(void) {
  __asm__("call main\n li a7, 93\n ecall");
}
