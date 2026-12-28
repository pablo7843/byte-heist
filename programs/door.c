#include "rt.h"

struct visitor {
  char name[16];
#ifdef VIP
  int vip;
#endif
};

void read_name(char *name) {
  int c, i = 0;
  while ((c = read_char()) >= 0 && c != '\n') {
#if PATCH == 1
    if (i >= 15) continue;
#elif PATCH == 2
    if (i >= 63) continue;
#endif
    name[i++] = c;
  }
  name[i] = 0;
#if PATCH == 3
  if (i > 15) print("Too long! ");
#endif
}

void greet(void) {
  struct visitor v;
#ifdef VIP
  v.vip = 0;
#endif
  read_name(v.name);
  print("Hello, ");
  print(v.name);
#ifdef VIP
  if (v.vip) open_vault();
#endif
}

int main(void) {
  greet();
  print(". Next!");
  return 0;
}
