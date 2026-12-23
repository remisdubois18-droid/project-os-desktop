import type { ElectronApplication } from '@playwright/test';

/** Gèle tout programme des dossiers partagés, présent ou à venir, jusqu'à `retour`. */
export function serveurMuet(app: ElectronApplication) {
  const geles = new Set<number>();
  const gele = async () => {
    const pids = await app.evaluate(({ app: a }) => a.getAppMetrics().filter((m) => m.name === 'Dossiers partagés' || m.serviceName === 'Dossiers partagés').map((m) => m.pid)).catch(() => []);
    for (const pid of pids) {
      if (geles.has(pid)) continue;
      process.kill(pid, 'SIGSTOP');
      geles.add(pid);
    }
  };
  let muet = true;
  const veille = (async () => {
    while (muet) {
      await gele();
      await new Promise((done) => setTimeout(done, 20));
    }
  })();
  return {
    geles,
    retour: async () => {
      muet = false;
      await veille;
      for (const pid of geles) {
        try {
          process.kill(pid, 'SIGCONT');
        } catch {
          /* fini */
        }
      }
    },
  };
}
