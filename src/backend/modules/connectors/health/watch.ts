/**
 * Surveillance des agendas, des outils et des messageries reliés (D-1023, D-1399) : au choix, connexion par connexion. L'application ouverte, chaque connexion
 * surveillée est relue de temps en temps ; un changement donne un avis dans « Rappels ». Rien n'est appliqué, ni ici ni là-bas.
 */
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { LIVE_PROJECT } from '../trashed';
import { baseOf } from './handlers';
import { lookAt } from './look';
import { stoppedByRefusal, type CheckRow } from './store';

const FIRST_LOOK_MS = 30_000;
const TICK_MS = 5 * 60_000;
/** Temps entre deux lectures d'une même connexion. */
export const LOOK_EVERY_MS = 30 * 60_000;

/** Relit une fois les connexions surveillées qui l'attendent (`all` : toutes, sauf un mot de passe refusé) ; rend celles qui ont été lues. */
export async function lookOnce(s: WorkspaceSession, ctx: ModuleContext, all = false): Promise<string[]> {
  const base = baseOf(ctx);
  const looked: string[] = [];
  if (!base || s.isClosed) return looked;
  const before = new Date(Date.parse(s.clockNow()) - LOOK_EVERY_MS).toISOString();
  const due = s.db.all<CheckRow>(`SELECT * FROM connector_checks WHERE watch = 1 AND ${LIVE_PROJECT} AND (? OR looked_at IS NULL OR looked_at <= ?) ORDER BY looked_at`, all ? 1 : 0, before).filter((r) => !stoppedByRefusal(r));
  for (const r of due) {
    if (s.isClosed) return looked;
    if (await lookAt(s, base, ctx, r)) looked.push(r.target_id);
  }
  return looked;
}

class Watch {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  /** À l'ouverture, tout est relu : l'outil a pu changer application fermée. */
  private first = true;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly ctx: ModuleContext,
  ) {
    this.plan(FIRST_LOOK_MS);
  }

  private plan(ms: number): void {
    this.timer = setTimeout(() => void this.tick(), ms);
    this.timer.unref?.();
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const all = this.first;
      this.first = false;
      await lookOnce(this.s, this.ctx, all);
    } catch (e) {
      if (!this.s.isClosed) console.error('[connectors] surveillance', e instanceof Error ? e.message : e);
    } finally {
      this.running = false;
    }
    if (this.timer && !this.s.isClosed) this.plan(TICK_MS);
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

/** Démarre avec l'Espace de travail, s'arrête à sa fermeture. */
export const startWatch = (s: WorkspaceSession, ctx: ModuleContext): void => void s.service('connectors.watch', () => new Watch(s, ctx));
