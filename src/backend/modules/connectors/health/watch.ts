/**
 * Surveillance des agendas et des outils reliés (D-1023) : au choix, connexion par connexion. L'application ouverte, chaque connexion
 * surveillée est relue de temps en temps ; un changement donne un avis dans « Rappels ». Rien n'est appliqué, ni ici ni là-bas.
 */
import { agendaMarks } from '../../../../core/connectors/health';
import { errorMessages } from '../../../../core/contracts/errors';
import { isVaultLockedError } from '../../../app/secrets';
import { checksumOf } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { LIVE_PROJECT } from '../trashed';
import { appliedSha, baseOf, connectionMarks, noteAnalysis, vaultLocked } from './handlers';
import { noteFailure, noteLook, noteLookedAt, noteOk, type CheckRow } from './store';

const FIRST_LOOK_MS = 30_000;
const TICK_MS = 5 * 60_000;
/** Temps entre deux lectures d'une même connexion. */
export const LOOK_EVERY_MS = 30 * 60_000;

/** Relit une fois les connexions surveillées qui l'attendent ; rend celles qui ont été lues. */
export async function lookOnce(s: WorkspaceSession, ctx: ModuleContext): Promise<string[]> {
  const base = baseOf(ctx);
  const looked: string[] = [];
  if (!base || s.isClosed) return looked;
  const before = new Date(Date.parse(s.clockNow()) - LOOK_EVERY_MS).toISOString();
  const due = s.db.all<CheckRow>(`SELECT * FROM connector_checks WHERE watch = 1 AND ${LIVE_PROJECT} AND (looked_at IS NULL OR looked_at <= ?) ORDER BY looked_at`, before);
  // Coffre verrouillé : rien n'est demandé à la personne, la lecture attend.
  if (due.length === 0 || vaultLocked(ctx.secrets)) return looked;
  for (const r of due) {
    if (s.isClosed) return looked;
    const { family, target_id: id } = r;
    try {
      if (r.project_id && s.projects.get(r.project_id).status !== 'active') continue;
      if (family === 'agenda') {
        // Mise à jour en cours, ou faite pendant la lecture : ce relevé mêlerait l'avant et l'après.
        const lastRun = () => s.db.get<{ id: string }>('SELECT id FROM connector_agenda_runs WHERE connection_id = ? ORDER BY at DESC, rowid DESC LIMIT 1', id)?.id;
        const run = lastRun();
        if (base['connectors.agendaProgress']({ id })) continue;
        if (s.db.get('SELECT 1 FROM connector_agenda_connections WHERE id = ? AND (archived_at IS NOT NULL OR owner_id <> ?)', id, s.actor.id)) continue;
        const { rows } = await base['connectors.agendaAnalyse']({ id });
        if (s.isClosed) return looked;
        if (base['connectors.agendaProgress']({ id }) || lastRun() !== run) continue;
        noteOk(s, family, id);
        noteLook(s, family, id, agendaMarks(rows, checksumOf), true);
      } else {
        if (s.db.get('SELECT 1 FROM connector_connections WHERE id = ? AND archived_at IS NOT NULL', id)) continue;
        const a = await base['connectors.analyse']({ id });
        if (s.isClosed) return looked;
        if (noteAnalysis(s, a)) noteLook(s, family, id, connectionMarks(s, id, a.file.sha256), false, appliedSha(s, id) === null ? 'now' : 'earlier');
        else noteLookedAt(s, family, id);
      }
      looked.push(id);
    } catch (e) {
      if (s.isClosed) return looked;
      if (isVaultLockedError(e)) continue;
      noteFailure(s, family, id, errorMessages(e).join(' '));
      noteLookedAt(s, family, id);
    }
  }
  return looked;
}

class Watch {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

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
      await lookOnce(this.s, this.ctx);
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
