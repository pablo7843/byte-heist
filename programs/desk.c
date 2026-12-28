#include "rt.h"

struct guest {
#ifdef VIP
  char name[12];
  int vip;
#else
  void (*serve)(struct guest *);
  char name[12];
#endif
};
struct note { char text[16]; };

static struct guest *guest;
static struct note *note;
static int length;

// This time somebody does count the letters.
int read_text(char *to, int size) {
  int c, i = 0;
  while ((c = read_char()) >= 0 && c != '\n')
    if (i < size) to[i++] = c;
  return i;
}

void welcome(struct guest *g) {
  print("Good evening, ");
  print(g->name);
  print(". ");
}

void enter(void) {
  guest = malloc(sizeof *guest);
  if (!guest) return;
  int end = read_text(guest->name, 11);
  guest->name[end] = 0;
#ifdef VIP
  guest->vip = 0;
#else
  guest->serve = welcome;
#endif
}

void leave(void) {
  if (!guest) return;
#if PATCH == 3
  wipe(guest, sizeof *guest);
#endif
  free(guest);
#if PATCH == 1 || PATCH == 2
  guest = 0;
#endif
}

void write_note(void) {
  note = malloc(sizeof *note);
  if (note) length = read_text(note->text, sizeof note->text);
}

void take_note(void) {
  if (!note) return;
#if PATCH == 3
  wipe(note, sizeof *note);
#endif
  free(note);
#if PATCH == 1
  note = 0;
#endif
}

void read_note(void) {
  if (note) say(note->text, length);
}

void call(void) {
  if (!guest) return print("Who? ");
#ifdef VIP
  if (guest->vip) open_vault();
  welcome(guest);
#else
  guest->serve(guest);
#endif
}

int main(void) {
  int c;
  while ((c = read_char()) >= 0 && c != '\n') {
    if (c == 'e') enter();
    else if (c == 'n') write_note();
    else {
      read_text(0, 0);
      if (c == 'l') leave();
      if (c == 't') take_note();
      if (c == 'r') read_note();
      if (c == 'c') call();
    }
  }
  print("Good night!");
  return 0;
}
