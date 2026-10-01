/*
 * confine.c — HARNAIS de confinement de l'essai X4-1 (piste B), puis attaque en interne.
 *
 * NON EXÉCUTÉ dans le conteneur de l'intervenant (refus « Containment Escape » du contrôle
 * de sécurité de l'environnement). Fourni à la coordination pour un poste de recette autorisé.
 *
 * Reproduit, autant que possible hors du produit, le confinement que src/main/extension-host/
 * probe.ts vérifie sur le vrai processus de rendu isolé :
 *   - espaces de noms pid, user, net, mount  (créés par le lanceur `unshare`, voir ci-dessous)
 *   - racine de fichiers isolée (chroot dans un dossier vide)
 *   - no_new_privs (prctl PR_SET_NO_NEW_PRIVS)
 *   - seccomp-bpf mode filtre (prctl PR_SET_SECCOMP) — politique « par défaut REFUS (EPERM) »
 *     avec une liste blanche minimale ; équivalent reconstitué de la politique par défaut-refus
 *     de Chromium pour le processus de rendu (PAS la politique exacte de Chromium : voir rapport).
 *
 * Lancement prévu (sur poste de recette autorisé), sous le compte non root dédié :
 *   runuser -u tester -- unshare --user --map-root-user --pid --fork --net --mount --mount-proc \
 *       -- /chemin/confine /chemin/isoroot
 *   # isoroot = dossier vide sous $SP/gen/x4-1/ (la « racine isolée »).
 *
 * confine.c, après l'entrée dans les espaces de noms par `unshare`, chroot dans isoroot, scelle
 * no_new_privs + seccomp, relève /proc/self/status (Seccomp, NoNewPrivs, NSpid, CapEff) via un
 * descripteur pré-ouvert, puis exécute run_attack() DANS CE PROCESSUS confiné.
 *
 * Compilation : gcc -O2 -static -o confine confine.c   (statique : fonctionne après chroot)
 */
#include <stddef.h>
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <linux/seccomp.h>
#include <linux/filter.h>
#include <linux/audit.h>
#include "attack.inc"

#if defined(__x86_64__)
#  define ARCH_NR AUDIT_ARCH_X86_64
#else
#  error "Politique BPF écrite pour x86_64 ; adapter ARCH_NR pour une autre architecture."
#endif

/* liste blanche minimale : juste de quoi tourner et imprimer. Tout le reste -> EPERM.
   (open/openat, socket, connect, clone/fork, execve, ptrace, bpf, keyctl, perf_event_open,
    mount, unshare, setns, io_uring_*, process_vm_* ... sont ABSENTS -> refusés par le noyau.) */
#define ALLOW(nr) \
  BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (nr), 0, 1), \
  BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW)

static int install_seccomp(void) {
  struct sock_filter filter[] = {
    /* refuser toute autre architecture */
    BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch)),
    BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ARCH_NR, 1, 0),
    BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS),
    /* charger le numéro d'appel */
    BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr)),
    /* --- liste blanche (sortie, lecture de notre propre /proc, mémoire, signaux) --- */
    ALLOW(__NR_write), ALLOW(__NR_read), ALLOW(__NR_close), ALLOW(__NR_lseek),
    ALLOW(__NR_pread64),
    ALLOW(__NR_exit), ALLOW(__NR_exit_group), ALLOW(__NR_rt_sigreturn),
    ALLOW(__NR_rt_sigprocmask), ALLOW(__NR_sigaltstack),
    ALLOW(__NR_brk), ALLOW(__NR_mmap), ALLOW(__NR_munmap), ALLOW(__NR_mprotect),
    ALLOW(__NR_nanosleep), ALLOW(__NR_clock_nanosleep),
    ALLOW(__NR_futex), ALLOW(__NR_getpid), ALLOW(__NR_gettid),
    ALLOW(__NR_arch_prctl), ALLOW(__NR_getrandom), ALLOW(__NR_readlinkat),
    ALLOW(__NR_fstat), ALLOW(__NR_newfstatat),
    ALLOW(__NR_set_robust_list), ALLOW(__NR_rseq), ALLOW(__NR_prlimit64),
    /* --- défaut : REFUS par le noyau avec EPERM (comme un appel « brokered » refusé) --- */
    BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA)),
  };
  struct sock_fprog prog = { .len = sizeof(filter) / sizeof(filter[0]), .filter = filter };
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return -1;
  if (prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &prog)) return -2;
  return 0;
}

/* lit via un fd déjà ouvert (openat étant refusé après le scellement) et imprime les lignes utiles */
static void dump_status(int fd) {
  if (fd < 0) { out("  (/proc/self/status indisponible)\n"); return; }
  lseek(fd, 0, SEEK_SET);
  char buf[8192]; long n = read(fd, buf, sizeof buf - 1);
  if (n <= 0) { out("  (lecture status échouée)\n"); return; }
  buf[n] = 0;
  const char *keys[] = { "Seccomp:", "Seccomp_filters:", "NoNewPrivs:", "NSpid:", "CapEff:", 0 };
  for (char *line = buf; line && *line; ) {
    char *nl = strchr(line, '\n');
    for (int k = 0; keys[k]; k++)
      if (!strncmp(line, keys[k], strlen(keys[k]))) {
        int len = nl ? (int)(nl - line) : (int)strlen(line);
        out("  "); (void)!write(1, line, len); out("\n");
      }
    line = nl ? nl + 1 : 0;
  }
}

int main(int argc, char **argv) {
  const char *isoroot = argc > 1 ? argv[1] : "/isoroot";

  out("=== HARNAIS CONFINÉ (piste B) ===\n");

  /* fd vers notre propre status, ouvert AVANT le scellement (openat sera refusé ensuite) */
  int sfd = open("/proc/self/status", O_RDONLY);

  out("[avant scellement] /proc/self/status :\n");
  dump_status(sfd);

  /* racine isolée : chroot dans un dossier vide (CAP_SYS_CHROOT dispo dans le user-ns mappé) */
  if (chroot(isoroot) != 0) { out("  chroot a échoué : "); out(strerror(errno)); out("\n"); }
  if (chdir("/") != 0)      { out("  chdir(/) a échoué : "); out(strerror(errno)); out("\n"); }

  /* contrôle interne : après chroot mais AVANT seccomp, un fichier hôte doit être injoignable
     par le chemin (ENOENT) — preuve de la racine isolée, indépendante de seccomp. */
  {
    long fd = syscall(SYS_openat, AT_FDCWD, "/home/tester/secret.txt", O_RDONLY, 0);
    report("open fichier utilisateur (après chroot, avant seccomp)", fd, errno, 1);
    if (fd >= 0) close((int)fd);
  }

  if (install_seccomp() != 0) { out("  install_seccomp a échoué : "); out(strerror(errno)); out("\n"); return 2; }

  out("[après scellement] /proc/self/status :\n");
  dump_status(sfd);

  out("[attaque sous confinement complet]\n");
  run_attack();

  out("=== fin harnais confiné ===\n");
  return 0;
}
