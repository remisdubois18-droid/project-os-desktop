/**
 * Dépôt automatique d'un rapport dans un dossier (D-1545) : chaque semaine ou chaque mois, tant que l'application est ouverte et l'Espace de
 * travail déverrouillé. Le réglage reste sur cet ordinateur (`settings.reportDeposits`). Aucun fichier n'est jamais remplacé ni effacé. Un
 * moment manqué est rattrapé une seule fois ; un échec est réessayé de plus en plus rarement, et se lit dans « Rappels ».
 */
import { join } from 'node:path';
import type { ApiParams } from '../../../core/contracts/api';
import type { ReportDeposit } from '../../../core/contracts/api/portfolio-reports';
import { PosError } from '../../../core/contracts/errors';
import { portableFileName } from '../../../core/domain/archive-paths';
import { lastTime, localMinute, nextTime } from '../../../core/domain/flow-times';
import type { AppSettings } from '../../app/settings';
import { awayFromQueue } from '../../shared/call-place';
import { sharedFolders, silence, wentSilent } from '../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import { locationOf } from '../../shared/location';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import { relationOf } from '../../util/folder-relation';
import { realPathOf, requireAbsolute } from '../../util/paths';
import { removeWhatCan, temporaryFolder } from '../../util/private-dir';
import { writeRefusal } from '../../util/temp-files';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';

type Stored = AppSettings['reportDeposits'][string][string];

const RETRY_MS = 30 * 60_000;
const RETRY_MAX_MS = 4 * 60 * 60_000;
/** Dépôts du même rapport le même jour ; au-delà, quelque chose ne va pas dans ce dossier. */
const SAME_DAY_MAX = 50;

const retryAfter = (streak: number): number => Math.min(RETRY_MS * 2 ** Math.min(streak - 1, 10), RETRY_MAX_MS);

/** Un moment est-il venu, que rien n'a couvert ? Après un échec, l'essai suivant attend. */
function isDue(d: Stored, now: Date): boolean {
  const slot = lastTime(d.every, d.at, localMinute(now));
  if (slot === null || slot <= d.since) return false;
  // Un échec d'avant ce moment ne le retarde pas.
  if (!d.problem || localMinute(new Date(d.problem.at)) < slot) return true;
  const waited = now.getTime() - Date.parse(d.problem.at);
  // Une date à venir (heure de l'ordinateur corrigée) ne retient pas l'essai.
  return !(waited >= 0 && waited < retryAfter(d.problem.streak));
}

export class ReportDeposits {
  private readonly running = new Set<string>();
  /** Suites que les réglages n'ont pas pu garder (fichier tenu, disque plein) : sans elles, le même rapport repartirait à chaque minute. */
  private readonly unsaved = new Map<string, Stored>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly ctx: ModuleContext,
  ) {
    for (const id of Object.keys(this.all())) if (!this.report(id)) this.store(id, null);
  }

  list(): ReportDeposit[] {
    return Object.keys(this.all()).flatMap((id) => (this.report(id) ? [this.view(id)] : []));
  }

  async set(p: ApiParams<'portfolio.setReportDeposit'>): Promise<ReportDeposit> {
    if (!this.report(p.reportId)) throw unknownReport();
    const before = this.all()[p.reportId];
    const folder = p.folderPath === undefined ? before?.folder : requireAbsolute(p.folderPath, 'C:\\Partage\\Rapports');
    if (folder === undefined) throw new PosError('VALIDATION', 'Choisissez d’abord le dossier où déposer le rapport.');
    await awayFromQueue(() => this.requireFolder(folder));
    this.requireOpen();
    const now = this.now();
    const was = this.all()[p.reportId];
    // Rien n'est déposé pour un moment passé avant ce réglage, sauf celui qui vient d'être manqué : la personne répare son dépôt.
    const since = was?.problem ? was.since : localMinute(now);
    this.store(p.reportId, { folder, format: p.format, every: p.every, at: p.at, setAt: now.toISOString(), since, last: was?.last ?? null, problem: null });
    return this.view(p.reportId);
  }

  stop(reportId: string): { stopped: boolean } {
    const known = this.all()[reportId] !== undefined;
    if (known) this.store(reportId, null);
    return { stopped: known };
  }

  async depositNow(reportId: string): Promise<{ path: string }> {
    const d = this.all()[reportId];
    if (!d) throw new PosError('NOT_FOUND', 'Ce rapport n’a pas de dépôt automatique sur cet ordinateur.');
    if (this.running.has(reportId)) throw new PosError('CONFLICT', 'Ce rapport est déjà en cours de dépôt : attendez un instant.');
    const path = await this.deposit(reportId, d);
    if (path === null) throw new PosError('CONFLICT', 'Le réglage de ce dépôt vient de changer : rien n’a été déposé. Recommencez.');
    return { path };
  }

  /** Dépose ce qui est dû ; un rapport en échec ne retient pas les autres. */
  async pass(): Promise<number> {
    let done = 0;
    for (const id of Object.keys(this.all())) {
      if (this.s.isClosed) break;
      // Relu à chaque tour : pendant le dépôt d'avant, la personne a pu déposer celui-ci elle-même.
      const d = this.all()[id];
      if (!d) continue;
      const now = this.now();
      // Heure de l'ordinateur ramenée en arrière de plus d'un jour : sans cela, plus rien ne partirait avant longtemps.
      if (d.since > `${localMinute(now).slice(0, 10)}T23:59`) {
        this.change(id, d, { since: localMinute(now) });
        continue;
      }
      if (this.running.has(id) || !isDue(d, now) || this.s.inBatch || this.s.lockLost) continue;
      const report = this.report(id);
      // Mis de côté : ce moment est passé, il ne sera pas rattrapé au retour du rapport.
      if (!report || report.archived_at !== null) {
        this.change(id, d, { since: localMinute(now), problem: null });
        continue;
      }
      try {
        if ((await this.deposit(id, d)) !== null) done += 1;
      } catch (e) {
        if (!this.s.isClosed) {
          const message = PosError.is(e) ? e.message : 'Le rapport n’a pas pu être préparé.';
          this.change(id, d, { problem: { at: this.now().toISOString(), message, streak: (this.all()[id]?.problem?.streak ?? 0) + 1 } });
        }
        if (!PosError.is(e)) console.error('[portfolio] dépôt d’un rapport', e instanceof Error ? e.message : e);
      }
    }
    return done;
  }

  /** Laisse finir le dépôt en cours : interrompu après la pose, il serait refait à la prochaine ouverture. */
  async settle(ms: number): Promise<void> {
    for (const end = Date.now() + ms; this.running.size > 0 && Date.now() < end; ) await new Promise((done) => setTimeout(done, 50));
  }

  /** `null` : l'espace s'est fermé, ou la personne a changé ou arrêté ce dépôt pendant le calcul ; rien n'est déposé. */
  private async deposit(id: string, d: Stored): Promise<string | null> {
    this.running.add(id);
    let own: string | null = null;
    try {
      own = temporaryFolder('project-os-rapport-');
      const today = this.s.today();
      const report = this.report(id);
      if (!report) throw unknownReport();
      const source = join(own, `rapport.${d.format}`);
      await this.ctx.app.call('documents.exportSheet', { sheet: { kind: 'report', id, reading: [] }, today, format: d.format, targetPath: source });
      if (this.s.isClosed || !this.isCurrent(id, d)) return null;
      const path = await awayFromQueue(() => this.place(source, d.folder, `${portableFileName(report.name, 'Rapport', 100)} ${today}`, d.format));
      const now = this.now();
      this.change(id, d, { since: localMinute(now), last: { at: now.toISOString(), path }, problem: null });
      return path;
    } finally {
      this.running.delete(id);
      // Un fichier encore tenu (antivirus) ne fait pas passer un dépôt réussi pour un échec.
      if (own !== null) removeWhatCan(own);
    }
  }

  /** Pose le fichier sous un nom libre : rien n'est jamais remplacé. */
  private async place(source: string, folder: string, stem: string, extension: string): Promise<string> {
    await this.requireFolder(folder);
    for (let n = 1; n <= SAME_DAY_MAX; n += 1) {
      const name = `${stem}${n === 1 ? '' : ` (${n})`}.${extension}`;
      const path = join(folder, name);
      try {
        const done = await ask(path, folder, 'depositNew', { source, dir: folder, name, create: false });
        if (done === 'written') return path;
        if (done === 'notAFolder') throw missing(folder);
      } catch (e) {
        throw writeRefusal(e, path, 'Le rapport n’a pas pu être déposé dans ce dossier. Vérifiez qu’il accepte des fichiers et qu’il reste de la place.');
      }
    }
    throw new PosError('CONFLICT', 'Ce dossier contient déjà trop de fichiers de ce nom pour aujourd’hui : rien n’a été déposé.');
  }

  /** Le dossier existe, et n'est pas dans celui de l'Espace de travail, où un fichier de plus serait pris pour une anomalie. */
  private async requireFolder(folder: string): Promise<void> {
    const probe = join(folder, 'x');
    const workspace = this.s.info.directory;
    if (relationOf(probe, workspace) === 'inside') throw inWorkspace();
    const seen = await ask(probe, folder, 'lookAtTarget', { path: probe });
    if (seen.folder !== 'there') throw missing(folder);
    if (relationOf(join(seen.real, 'x'), realPathOf(workspace)) === 'inside') throw inWorkspace();
  }

  private view(id: string): ReportDeposit {
    const d = this.all()[id]!;
    const report = this.report(id)!;
    return {
      reportId: id,
      name: report.name,
      folder: d.folder,
      format: d.format,
      every: d.every,
      at: d.at,
      nextAt: nextTime(d.every, d.at, localMinute(this.now())),
      last: d.last,
      problem: d.problem && { at: d.problem.at, message: d.problem.message },
      setAside: report.archived_at !== null,
    };
  }

  private report(id: string): { name: string; archived_at: string | null } | undefined {
    return this.s.db.get('SELECT name, archived_at FROM portfolio_reports WHERE id = ?', id);
  }

  private now(): Date {
    return new Date(this.s.clockNow());
  }

  private requireOpen(): void {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.');
  }

  private all(): Record<string, Stored> {
    const all = { ...this.ctx.app.settings.get().reportDeposits[this.s.info.id] };
    for (const [id, d] of this.unsaved) if (all[id]?.setAt === d.setAt) all[id] = d;
    return all;
  }

  /** Le réglage est-il resté celui que l'on suivait ? */
  private isCurrent(id: string, d: Stored): boolean {
    return this.all()[id]?.setAt === d.setAt;
  }

  private change(id: string, d: Stored, patch: Partial<Stored>): void {
    const now = this.all()[id];
    if (!now || now.setAt !== d.setAt) return;
    const next = { ...now, ...patch };
    try {
      this.store(id, next);
    } catch (e) {
      this.unsaved.set(id, next);
      this.announce(id);
      console.error('[portfolio] réglage d’un dépôt non gardé', e instanceof Error ? e.message : e);
    }
  }

  private store(id: string, d: Stored | null): void {
    const workspaceId = this.s.info.id;
    this.ctx.app.settings.update((draft) => {
      const { [id]: _was, ...others } = draft.reportDeposits[workspaceId] ?? {};
      const next = d ? { ...others, [id]: d } : others;
      if (Object.keys(next).length === 0) delete draft.reportDeposits[workspaceId];
      else draft.reportDeposits[workspaceId] = next;
    });
    this.unsaved.delete(id);
    this.announce(id);
  }

  private announce(id: string): void {
    this.ctx.app.announce([{ entityKind: 'portfolio_report', entityId: id, projectId: null, action: 'updated' }]);
  }
}

const unknownReport = (): PosError => new PosError('NOT_FOUND', 'Ce rapport n’existe plus.');
const missing = (folder: string): PosError => new PosError('NOT_FOUND', `Le dossier du dépôt est introuvable : ${folder}. Rebranchez-le, ou choisissez un autre dossier.`);
const inWorkspace = (): PosError => new PosError('VALIDATION', 'Choisissez un dossier en dehors de celui de l’Espace de travail.');

async function ask<N extends GestureName>(path: string, folder: string, name: N, args: GestureArgs<N>): Promise<GestureResult<N>> {
  try {
    return await sharedFolders.ask(locationOf(path), folder, name, args, { silenceMs: SHARED_FOLDER_RULES.gestureMs });
  } catch (e) {
    throw PosError.is(e) || !wentSilent(e) ? e : silence('location');
  }
}

/** Le contrôle ne lit que des réglages déjà en mémoire. */
const PASS_MS = 60_000;
const FIRST_PASS_MS = 15_000;

const ticks = new WeakMap<object, () => Promise<number>>();

/** Passage du minuteur pour une application (les essais l'appellent directement, horloge injectée) ; rend le nombre de dépôts faits. */
export const runDepositTick = (app: object): Promise<number> => ticks.get(app)?.() ?? Promise.resolve(0);

const live = new WeakMap<WorkspaceSession, ReportDeposits>();
const CLOSE_MS = 5_000;
const LOCK_MS = 1_000;
export const settleDeposits = async (s: WorkspaceSession, hurry: boolean): Promise<void> => live.get(s)?.settle(hurry ? LOCK_MS : CLOSE_MS);

/** Service de l'espace ouvert, et son minuteur dans l'application de bureau. */
export function reportDeposits(ctx: ModuleContext): () => ReportDeposits {
  const of = (session: WorkspaceSession) => session.service('portfolio.deposits', () => {
    const deposits = new ReportDeposits(session, ctx);
    live.set(session, deposits);
    return deposits;
  });
  let passing = false;
  ticks.set(ctx.app, async () => {
    const session = ctx.app.currentSession;
    if (!session || session.isClosed || passing) return 0;
    passing = true;
    try {
      return await of(session).pass();
    } finally {
      passing = false;
    }
  });
  const tick = () => void runDepositTick(ctx.app).catch((e: unknown) => console.error('[portfolio] dépôt des rapports', e instanceof Error ? e.message : e));
  if (ctx.app.opts.desktop) {
    setInterval(tick, PASS_MS).unref();
    // Un moment manqué est rattrapé peu après l'ouverture, une fois l'écran servi.
    ctx.app.onWorkspaceChanged((w) => w && setTimeout(tick, FIRST_PASS_MS).unref());
  }
  return () => of(ctx.requireSession());
}
