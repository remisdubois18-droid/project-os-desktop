/**
 * Module backend « retention » — responsable : chantier outils-rgpd (audit du 21/12/2026, FDP-09 ; D-469). Migrations : `retention.NNNN_nom`,
 * tables propres au poste. Méthodes d'API : `retention.*` (contrat : src/core/contracts/api/retention.ts).
 *
 * Le module n'en importe aucun autre : l'effacement, la copie de sécurité et les fiches de personnes viennent des ports de la session
 * (`TRASH_PORT`, `BACKUP_PORT`, `PEOPLE_FICHES_PORT`). Annonces à l'ouverture de l'espace, passage au plus toutes les heures tant que
 * l'application est ouverte ; aucune tâche planifiée du système.
 */
import type { RetentionApi } from '../../../core/contracts/api/retention';
import { RETENTION_HOLDS_PORT, type RetentionHolds } from '../../../core/retention/port';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { retentionMigrations } from './migrations';
import { OldData } from './old-data';
import { exportRegister } from './register';
import { RetentionService } from './service';
import { StationMarks } from './station-mark';

const FIRST_PASS_MS = 3 * 60_000;
const PASS_MS = 60 * 60_000;

const ticks = new WeakMap<object, () => Promise<'idle' | 'erased' | 'blocked'>>();

/** Passage du minuteur pour une application (les essais l'appellent directement, horloge injectée). */
export const runRetentionTick = (app: object): Promise<'idle' | 'erased' | 'blocked'> => ticks.get(app)?.() ?? Promise.resolve('idle');

function createRetentionHandlers(ctx: ModuleContext): Handlers<keyof RetentionApi & string> {
  const marks = new StationMarks(ctx.app.opts.settingsDir);
  const of = (s: WorkspaceSession) => s.service('retention', () => new RetentionService(s, marks));
  const svc = () => of(ctx.requireSession());
  const months = () => ctx.app.settings.get().oldDataMonths ?? {};
  const old = () => ctx.requireSession().service('retention.old', (s) => new OldData(s, months, ctx.app.call.bind(ctx.app)));

  ticks.set(ctx.app, async () => {
    const s = ctx.app.currentSession;
    return s && !s.isClosed ? of(s).pass() : 'idle';
  });
  const tick = () =>
    void runRetentionTick(ctx.app).catch((e: unknown) => {
      if (ctx.app.currentSession && !ctx.app.currentSession.isClosed) console.error('[retention] passage du jour', e instanceof Error ? e.message : e);
    });
  if (ctx.app.opts.desktop) setInterval(tick, PASS_MS).unref();

  const opened = new WeakSet<WorkspaceSession>();
  ctx.app.onWorkspaceChanged(() => {
    const s = ctx.app.currentSession;
    // L'annonce d'un changement de nom passe aussi par ici : une seule fois par ouverture.
    if (!s || opened.has(s)) return;
    opened.add(s);
    try {
      of(s).opened();
    } catch (e) {
      // Une annonce impossible n'empêche jamais d'ouvrir l'espace ; rien n'est effacé sans elle.
      console.error('[retention] annonces à l’ouverture', e instanceof Error ? e.message : e);
    }
    if (ctx.app.opts.desktop) setTimeout(tick, FIRST_PASS_MS).unref();
  });

  return {
    'retention.state': () => svc().state(),
    'retention.preview': (p) => svc().preview(p.years, p.mode),
    'retention.setRule': (p) => svc().setRule(p.years, p.mode, p.fingerprint),
    'retention.clearRule': () => svc().clearRule(),
    'retention.hold': (p) => svc().hold(p.projectId, p.reason),
    'retention.release': (p) => svc().release(p.projectId),
    'retention.reminderShown': () => svc().reminderShown(),
    'retention.eraseNow': (p) => svc().eraseNow(p.projectId, p.confirmName),
    'retention.reportSeen': () => svc().reportSeen(),
    'retention.oldData': () => old().state(),
    'retention.setOldData': (p) => {
      ctx.app.settings.update((draft) => {
        const { [p.kind]: _was, ...others } = draft.oldDataMonths ?? {};
        draft.oldDataMonths = p.months === null ? others : { ...others, [p.kind]: p.months };
      });
      return old().state();
    },
    'retention.oldDataList': (p) => old().list(p.kind),
    'retention.eraseOldData': (p) => old().erase(p.kind, p.ids),
    'retention.exportRegister': (p) => exportRegister(ctx, p),
  };
}

export const retentionModule: BackendModule = {
  id: 'retention',
  migrations: retentionMigrations,
  createHandlers: createRetentionHandlers,
  onRestored: (settingsDir, space) => new StationMarks(settingsDir).set(space.id, space.directory, null),
  onSessionOpen(session) {
    session.service<RetentionHolds>(RETENTION_HOLDS_PORT, (s) => ({ reason: (id) => s.db.get<{ reason: string }>('SELECT reason FROM retention_holds WHERE project_id = ?', id)?.reason ?? null }));
  },
  replication: { stationTables: ['retention_rule', 'retention_announcements', 'retention_holds', 'retention_reports'] },
};
