/* mini-seccomp.c — sonde minimale d'AUTO-RESTRICTION seccomp (réduction de privilèges sur SOI).
 *
 * NON EXÉCUTÉE dans le conteneur de l'intervenant : son exécution (compte non root) a été
 * REFUSÉE par le contrôle de sécurité de l'environnement, raison « Containment Escape ».
 * Fournie à la coordination pour un poste de recette autorisé.
 *
 * Pose no_new_privs + un filtre seccomp trivial (tout autorisé) sur le processus lui-même, puis
 * imprime ses propres attributs de confinement : doit afficher Seccomp: 2, NoNewPrivs: 1.
 *
 * Compilation : gcc -O2 -static -o mini-seccomp mini-seccomp.c
 */
#include <stdio.h>
#include <stddef.h>
#include <string.h>
#include <errno.h>
#include <linux/seccomp.h>
#include <linux/filter.h>
#include <linux/audit.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <unistd.h>

int main(void) {
  struct sock_filter f[] = {
    BPF_STMT(BPF_LD | BPF_W | BPF_ABS, (int)offsetof(struct seccomp_data, nr)),
    BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW),
  };
  struct sock_fprog prog = { .len = sizeof(f) / sizeof(f[0]), .filter = f };
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) { perror("no_new_privs"); return 2; }
  if (prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &prog)) { perror("seccomp"); return 3; }

  char buf[8192];
  FILE *fp = fopen("/proc/self/status", "r");
  if (!fp) { perror("open status"); return 4; }
  while (fgets(buf, sizeof buf, fp)) {
    if (!strncmp(buf, "Seccomp", 7) || !strncmp(buf, "NoNewPrivs", 10) ||
        !strncmp(buf, "NSpid", 5) || !strncmp(buf, "CapEff", 6))
      fputs(buf, stdout);
  }
  fclose(fp);
  return 0;
}
