/**
 * Planificateur de la sauvegarde du point (lot L6-c du chantier O, §G de K ; même gabarit que le planificateur
 * d'exécutions du chantier N, `extensions/scheduler.ts`). Pendant que l'application est ouverte, vérifie les échéances
 * toutes les `HOSTING_BACKUP_TICK_MS`. **Jamais de tâche planifiée du système** (ni `schtasks`, ni service, ni
 * minuteur systemd : la planification est interne au produit) ; aucune exécution quand l'application est fermée,
 * aucun rattrapage des échéances manquées — une échéance dépassée reste affichée « en retard » et est honorée au
 * premier passage où l'espace du point est ouvert et le point arrêté. L'application n'est tenue que faiblement : un
 * planificateur d'une application disparue s'arrête de lui-même.
 */
import type { BackendApp } from '../../app/backend-app';
import { hostingBackupTick } from './service';

/** Période de vérification des échéances (le rythme des sauvegardes est `HOSTING_BACKUP_EVERY_MS`). */
export const HOSTING_BACKUP_TICK_MS = 5 * 60 * 1000;

const timers = new WeakMap<object, NodeJS.Timeout>();

/** Échéances vérifiées une fois (le planificateur l'appelle ; les essais appellent `hostingBackupTick` directement). */
export async function runHostingBackupTick(app: BackendApp) {
  return hostingBackupTick(app);
}

/** Démarre le planificateur d'une application (une fois ; `replace` : redémarre avec une autre période, essais). */
export function attachHostingBackupScheduler(app: BackendApp, periodMs: number = HOSTING_BACKUP_TICK_MS, opts: { replace?: boolean } = {}): void {
  if (timers.has(app)) {
    if (!opts.replace) return;
    clearInterval(timers.get(app));
  }
  const ref = new WeakRef(app);
  const timer: NodeJS.Timeout = setInterval(() => {
    const current = ref.deref();
    if (!current) {
      clearInterval(timer);
      return;
    }
    void runHostingBackupTick(current).catch((e: unknown) => {
      if (current.currentSession && !current.currentSession.isClosed) console.error('[hosting] sauvegarde planifiée', e);
    });
  }, periodMs);
  timer.unref?.();
  timers.set(app, timer);
}
