#include "rt.h"

int read_name(char *name) {
  int c, i = 0;
  while ((c = read_char()) >= 0 && c != '\n') {
#if PATCH == 1
    if (i >= 15) continue;
#elif PATCH == 2
    if (i >= 16) continue;
#endif
    name[i++] = c;
  }
#if PATCH == 1 || PATCH == 3
  if (i) name[i] = 0;
#endif
  return i;
}

void repeat(const char *name) {
  print("Did you say ");
  print(name);
  print("? ");
}

void greet(void) {
  char name[16] = {0};
  while (read_name(name)) repeat(name);
  print("Welcome!");
}

int main(void) {
  greet();
  print(" Next!");
  return 0;
}
