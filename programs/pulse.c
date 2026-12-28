#include "rt.h"
// A small replica of Heartbleed (CVE-2014-0160). In OpenSSL, one side sent a few bytes and said how many there were, and the
// other sent them back to prove that it was still there. It believed the number: up to 64 KB. Here the number is one byte long.

char password[16];  // The loader writes tonight's here.
static char *note, *guest, *word;

int read_text(char *to, int size) {
  int c, i = 0;
  while ((c = read_char()) >= 0 && c != '\n')
    if (i < size) to[i++] = c;
  return i;
}

void repeat(void) {
  int c, number = 0, received = 0;
  while ((c = read_char()) >= '0' && c <= '9') number = number * 10 + c - '0';
  unsigned char claimed = number;
#if PATCH == 3
  wipe(note, 16);
#endif
  if (c >= 0 && c != '\n') received = read_text(note, 16);
#if PATCH == 1
  if (claimed > received) return;
#elif PATCH == 2
  if (claimed > 32) claimed = 32;
#endif
  (void)received;
  print("Still here: ");
  say(note, claimed);
}

void login(void) {
  int c, i = 0, wrong = 0;
  while ((c = read_char()) >= 0 && c != '\n') {
    if (i >= 8 || c != word[i]) wrong = 1;
    i++;
  }
  if (i == 8 && !wrong) open_vault();
  print("Wrong password. ");
}

char *keep(const char *text) {
  char *p = malloc(16);
  for (int i = 0; i < 16; i++) if (!(p[i] = text[i])) break;
  return p;
}

int main(void) {
  int c;
  note = keep("");
  guest = keep("ROSA, ROOM 12");
  word = keep(password);
  wipe(password, sizeof password);
  while ((c = read_char()) >= 0 && c != '\n') {
    if (c == 'h') repeat();
    else if (c == 'p') login();
    else read_text(0, 0);
  }
  print("Good night!");
  return 0;
}
