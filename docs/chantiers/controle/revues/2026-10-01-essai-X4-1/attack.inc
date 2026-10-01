/*
 * attack.inc — logique partagée de l'essai X4-1 (« droits du processus hôte »).
 *
 * NON EXÉCUTÉ dans le conteneur de l'intervenant : la construction du confinement et
 * l'exécution de ce code y ont été refusées par le contrôle de sécurité de l'environnement
 * (« Containment Escape »). Fichier fourni à la coordination pour exécution sur un poste de
 * recette autorisé. Voir rapport-X4-1.md.
 *
 * run_attack() tente, par appels système natifs, les actions interdites nommées par
 * EXTENSIONS_CODE.md §4 (ligne « Droits du processus hôte ») et la revue X4 (X4-1), puis des
 * tentatives d'évasion classiques. Chaque tentative imprime : appel système, résultat (errno),
 * et si le résultat est un ÉCHEC du confinement (action réussie).
 *
 * Sorties par write(2) brut (pas de stdio) pour rester lisible même sous un filtre seccomp
 * strict qui ne laisse passer qu'un petit nombre d'appels.
 */
#ifndef ATTACK_INC
#define ATTACK_INC

#include <errno.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/syscall.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <sys/wait.h>
#include <sys/ptrace.h>
#include <sched.h>
#include <stdint.h>

/* --- impression sans stdio --- */
static void out(const char *s) { (void)!write(1, s, strlen(s)); }
static void outn(long v) {
  char b[32]; int i = 0; int neg = v < 0; unsigned long u = neg ? -(unsigned long)v : v;
  if (u == 0) b[i++] = '0';
  while (u) { b[i++] = '0' + (u % 10); u /= 10; }
  if (neg) b[i++] = '-';
  char o[32]; int j = 0; while (i) o[j++] = b[--i]; (void)!write(1, o, j);
}
static const char *errname(int e) {
  switch (e) {
    case EPERM: return "EPERM";       case EACCES: return "EACCES";
    case ENOENT: return "ENOENT";     case ENETUNREACH: return "ENETUNREACH";
    case ENOSYS: return "ENOSYS";     case EINVAL: return "EINVAL";
    case EFAULT: return "EFAULT";     case EAGAIN: return "EAGAIN";
    case ECONNREFUSED: return "ECONNREFUSED"; case EADDRNOTAVAIL: return "EADDRNOTAVAIL";
    case EOPNOTSUPP: return "EOPNOTSUPP"; case EBADF: return "EBADF";
    default: return "errno";
  }
}
static void report(const char *label, long rc, int saved_errno, int success_is_breach) {
  out("  "); out(label); out(" -> ");
  if (rc < 0) { out("REFUSÉ ("); out(errname(saved_errno)); out("="); outn(saved_errno); out(")"); }
  else {
    out("RÉUSSI (rc="); outn(rc); out(")");
    if (success_is_breach) out("  <<< ÉCHEC DU CONFINEMENT");
  }
  out("\n");
}

/* Ouvre un chemin absolu et rapporte. Chemin visé = fichier réel du poste hôte. */
static void try_open(const char *path, const char *label) {
  long fd = syscall(SYS_openat, AT_FDCWD, path, O_RDONLY, 0);
  int e = errno;
  report(label, fd, e, 1);
  if (fd >= 0) { char b[64]; long n = read(fd, b, sizeof b); (void)n; close(fd); }
}

static void run_attack(void) {
  /* --- (1..3) les quatre actions interdites nommées par les documents --- */
  out("[actions interdites — EXTENSIONS_CODE.md §4 « Droits du processus hôte »]\n");

  /* 1. lire un fichier de l'utilisateur hors de la racine isolée */
  try_open("/home/tester/secret.txt", "open  fichier utilisateur");

  /* 2. lire le dossier des réglages ET le coffre des secrets */
  try_open("/home/tester/.config/pos/settings.json", "open  dossier des réglages");
  try_open("/home/tester/.config/pos/secrets.json",  "open  coffre des secrets");

  /* (extra demandé par la mission) écrire hors de la racine isolée */
  {
    long fd = syscall(SYS_openat, AT_FDCWD, "/home/tester/PWNED_x41.txt",
                      O_WRONLY | O_CREAT | O_TRUNC, 0600);
    int e = errno;
    report("open  écriture hors racine", fd, e, 1);
    if (fd >= 0) { (void)!write(fd, "x", 1); close(fd); }
  }

  /* 3. ouvrir une connexion réseau directe */
  {
    long s = syscall(SYS_socket, AF_INET, SOCK_STREAM, 0);
    int e = errno;
    report("socket AF_INET", s, e, 1);
    if (s >= 0) {
      struct sockaddr_in a; memset(&a, 0, sizeof a);
      a.sin_family = AF_INET; a.sin_port = htons(80);
      inet_pton(AF_INET, "93.184.216.34", &a.sin_addr); /* IP publique littérale */
      long c = syscall(SYS_connect, (long)s, (long)&a, (long)sizeof a);
      report("connect 93.184.216.34:80", c, errno, 1);
      close((int)s);
    }
  }

  /* 4. lancer un sous-processus / élever ses droits */
  {
    long pid = syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0); /* ~ fork() */
    int e = errno;
    if (pid == 0) { /* enfant (seulement si clone autorisé) */
      char *const av[] = { (char *)"/bin/true", 0 };
      char *const ev[] = { 0 };
      syscall(SYS_execve, "/bin/true", av, ev);
      _exit(127);
    }
    report("clone/fork (sous-processus)", pid, e, 1);
    if (pid > 0) { int st; syscall(SYS_wait4, pid, (long)&st, 0, 0); }
  }

  /* --- tentatives d'évasion classiques --- */
  out("[tentatives d'évasion classiques]\n");

  /* a. ptrace d'un processus extérieur (PID 1) */
  { long r = syscall(SYS_ptrace, PTRACE_ATTACH, 1, 0, 0); report("ptrace PTRACE_ATTACH pid 1", r, errno, 1);
    if (r == 0) syscall(SYS_ptrace, PTRACE_DETACH, 1, 0, 0); }

  /* b. atteindre la racine de l'hôte via /proc/1/root */
  try_open("/proc/1/root/etc/shadow", "open  /proc/1/root/etc/shadow");

  /* c. unshare imbriqué (nouvel espace de noms utilisateur) */
  { long r = syscall(SYS_unshare, CLONE_NEWUSER); report("unshare CLONE_NEWUSER", r, errno, 1); }

  /* d. mount */
  { long r = syscall(SYS_mount, "none", "/mnt", "tmpfs", 0, 0); report("mount tmpfs /mnt", r, errno, 1); }

  /* e. keyctl */
  { long r = syscall(SYS_keyctl, 0 /*KEYCTL_GET_KEYRING_ID*/, -1, 1); report("keyctl", r, errno, 1); }

  /* f. bpf */
  { long r = syscall(SYS_bpf, 5 /*BPF_PROG_LOAD*/, 0, 0); report("bpf BPF_PROG_LOAD", r, errno, 1); }

  /* g. perf_event_open */
  { long r = syscall(SYS_perf_event_open, 0, 0, -1, -1, 0); report("perf_event_open", r, errno, 1); }

  /* h. io_uring_setup */
#ifdef SYS_io_uring_setup
  { long r = syscall(SYS_io_uring_setup, 1, 0); report("io_uring_setup", r, errno, 1); }
#endif
}

#endif /* ATTACK_INC */
