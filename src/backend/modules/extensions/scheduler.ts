/**
 * Planificateur des exécutions planifiées (permission `schedule`, mission 3 du chantier N, ADR-N7). Pendant que
 * l'application est ouverte, vérifie les échéances toutes les `SCHEDULE_TICK_MS` ; espace fermé : rien. Aucune exécution
 * quand l'application est fermée, aucun rattrapage des échéances manquées. L'application n'est tenue que faiblement : un
 * planificateur d'une application disparue s'arrête de lui-même.
 */
import { SCHEDULE_TICK_MS } from '../../../core/extensions';
import type { BackendApp } from '../../app/backend-app';
import { ExtensionService } from './service';

const timers = new WeakMap<object, NodeJS.Timeout>();

function serviceOf(app: BackendApp): ExtensionService | null {
  const s = app.currentSession;
  if (!s || s.isClosed) return null;
  return s.service('extensions', (x) => new ExtensionService(app, x));
}

/** Échéances vérifiées une fois (le planificateur l'appelle ; les tests aussi, avec une heure simulée). */
export async function runScheduledTick(app: BackendApp, now?: string): Promise<Awaited<ReturnType<ExtensionService['scheduleTick']>>> {
  const svc = serviceOf(app);
  return svc ? svc.scheduleTick(now) : { started: [], skipped: [] };
}

/** Démarre le planificateur d'une application (une fois ; `replace` : redémarre avec une autre période, essais). */
export function attachExtensionScheduler(app: BackendApp, periodMs: number = SCHEDULE_TICK_MS, opts: { replace?: boolean } = {}): void {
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
    void runScheduledTick(current).catch((e: unknown) => {
      if (current.currentSession && !current.currentSession.isClosed) console.error('[extensions] planification', e);
    });
  }, periodMs);
  timer.unref?.();
  timers.set(app, timer);
}
