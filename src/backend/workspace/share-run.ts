/**
 * Gestes des services sur des dossiers partagés (D-490). Un service lit, contrôle et écrit d'un trait, sans rendre la main ; un partage peut
 * se taire. Le geste est donc mené sur une vue tenue sur le poste (`shared/view.ts`) :
 * 1. essai : la base est dans une transaction annulée à la fin ; ce qui manque est apporté par le programme à part, puis l'essai recommence ;
 * 2. les fichiers à écrire sont notés dans le carnet, posés à côté de leur place, puis publiés ;
 * 3. le même geste est refait à l'identique (mêmes identifiants, même heure) : il doit écrire les mêmes fichiers. La base le retient, avec
 *    la preuve que le carnet attend.
 * Coupure ou arrêt à n'importe quel moment : la preuve est là et tout est écrit, ou elle n'y est pas et le partage est remis comme avant.
 * Sans dossier partagé en jeu, le service est appelé tel quel.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { chmodSync, copyFileSync, lstatSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { ProjectFolderCause } from '../../core/contracts/project-folder';
import { newId, withIds } from '../../core/domain/ids';
import { awayFromQueue } from '../shared/call-place';
import { sharedFolders, unanswered, wentSilent } from '../shared/folders';
import type { GestureResult } from '../shared/gestures';
import { locationOf } from '../shared/location';
import { sideBySide } from '../shared/side-by-side';
import type { OurMark, SeenDirs, ToPublish } from '../shared/publish';
import { innermost, nameUnder, ShareView, type Effect, type ShareRoot } from '../shared/view';
import { inView, underView } from '../util/fs';
import { isSilent, temporaryFor, writeRefusal } from '../util/temp-files';
import { documentsFolderOf } from './integrity';
import { PASSAGE_DIR, withPassage } from './passage';
import { PENDING_WRITES_DIR, pendingWritesOf, type FileLine, type Owners, type PendingLine, type PendingWrites } from './pending-writes';
import { projectFoldersOf } from './project-folders';
import type { WorkspaceSession } from './session';
import { shareTrafficOf, type ShareTraffic } from './share-traffic';

/** Essais d'un geste dont le partage a changé pendant qu'il se menait. */
const ATTEMPTS = 3;
/** Faits manquants apportés à un même geste ; au-delà, il en demande sans fin, et c'est une erreur du programme. */
const ROUNDS = 20_000;
const REFUSED = 'Un fichier n’a pas pu être écrit dans le dossier partagé : rien n’a été enregistré. Réessayez.';
const MOVED = 'Le dossier partagé a changé pendant cette opération : rien n’a été enregistré. Recommencez.';
const UNSTEADY = 'Cette opération n’a pas pu aller au bout : rien n’a été enregistré. Recommencez.';

export interface ShareRunHooks {
  /** Essais : juste avant chaque étape d'une écriture. */
  step?: ((step: 'noted' | 'staged' | 'published' | 'committed') => void) | undefined;
}
export const SHARE_RUN_HOOKS: ShareRunHooks = {};

/** Dossiers partagés de cet Espace de travail. Un dossier jamais accepté, ou qui ne répond pas, est vu comme muet. */
export function shareRootsOf(s: WorkspaceSession): ShareRoot[] {
  const common = documentsFolderOf(s.db);
  const roots = projectFoldersOf(s.db)?.shares() ?? [];
  return common === null ? roots : [{ root: common, location: locationOf(common), dead: null }, ...roots];
}

/** Dossier partagé qui contient ce chemin ; `null` : il est sur le poste. */
export function shareRootOf(s: WorkspaceSession, path: string): ShareRoot | null {
  return innermost(shareRootsOf(s), path);
}

/** Ce qu'un appel de l'écran apporte du partage reste sur le poste jusqu'à sa fin. */
interface CallScope {
  dir: string | null;
  count: number;
}
const scopes = new AsyncLocalStorage<CallScope>();

/** Repris sur un autre poste, l'Espace de travail se lit encore, mais rien ne s'y écrit : le passage est alors un dossier privé du système. */
async function withWorkDir<T>(s: WorkspaceSession, use: (path: string) => Promise<T>): Promise<T> {
  if (!s.lockLost) return withPassage(s.info.directory, use);
  const own = mkdtempSync(join(tmpdir(), 'project-os-passage-'));
  try {
    return await use(join(own, 'contenu'));
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
}

/** Mène un appel ; les fichiers apportés pour lui sont retirés quand il finit. */
export async function withShareScope<T>(s: WorkspaceSession, call: () => T | Promise<T>): Promise<T> {
  return withWorkDir(s, async (dir) => {
    mkdirSync(dir, { mode: 0o700 });
    return scopes.run({ dir, count: 0 }, async () => call());
  });
}

/** Les gestionnaires d'un module, chacun mené par `withShareScope` dès qu'un dossier partagé est réglé. */
export function withShareScopes<H extends object>(current: () => WorkspaceSession | null, handlers: H): H {
  const scoped = Object.entries(handlers as Record<string, (p: unknown) => unknown>).map(([method, handler]) => {
    const call = (p: unknown) => {
      const s = current();
      return s === null || shareRootsOf(s).length === 0 ? handler(p) : withShareScope(s, () => handler(p));
    };
    return [method, call];
  });
  return Object.fromEntries(scoped) as H;
}

/** Résultat d'un essai qui ne peut pas être retenu tel quel : la transaction est annulée. */
class Retry extends Error {}

type Outcome<T> = { value: T } | { error: unknown };
type Effects = { shared: Effect[]; local: Effect[] };

const signature = (effects: readonly Effect[]): string =>
  JSON.stringify(effects.map((e) => (e.op === 'put' ? [e.path, e.size, e.sha256, e.mode, e.old] : [e.path, null, e.old])).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)));

/**
 * Mène `work`, qui ne rend pas la main. `bring` : fichiers du résultat à apporter sur le poste ; rend le résultat avec leur nouvelle place.
 * Rend tout de suite, sans promesse, quand aucun dossier partagé n'est réglé.
 */
export function onShares<T>(s: WorkspaceSession, work: () => T, bring?: (value: T, local: (path: string) => string) => T): T | Promise<T> {
  // À l'intérieur d'un autre geste, ou d'une transaction de l'appelant : celui-ci en fait partie.
  if (inView()) return work();
  const roots = shareRootsOf(s);
  if (roots.length === 0) return work();
  const scope = scopes.getStore();
  const within = (dir: string): Promise<T> => new ShareRun(s, roots, dir, work, bring).run();
  if (scope?.dir) {
    const own = join(scope.dir, String(scope.count++));
    mkdirSync(own, { mode: 0o700 });
    return within(own);
  }
  return withWorkDir(s, (dir) => {
    mkdirSync(dir, { mode: 0o700 });
    return within(dir);
  });
}

/** Geste mené sur une vue, pendant qu'il se mène. */
let leading: { ends: (() => void)[] } | null = null;
function ledBy<R>(run: { ends: (() => void)[] }, work: () => R): R {
  const outer = leading;
  leading = run;
  try {
    return work();
  } finally {
    leading = outer;
  }
}

/**
 * Appelle `then` quand le geste en cours est fini, retenu ou annulé, l'opération en plusieurs étapes comprise. Pour ce qu'un geste écrit hors
 * de la vue et de la base : mené plusieurs fois, il ne doit rien laisser d'un essai annulé. `then` ne lève jamais.
 */
export function afterGesture(s: WorkspaceSession, then: () => void): void {
  if (inView() && leading !== null) leading.ends.push(then);
  else whenSettled(s, then);
}
function whenSettled(s: WorkspaceSession, then: () => void): void {
  if (s.inBatch) s.onBatchEnd(then);
  else queueMicrotask(then);
}

class ShareRun<T> {
  /** À appeler à la fin (`afterGesture`). */
  readonly ends: (() => void)[] = [];
  private readonly view: ShareView;
  private readonly traffic: ShareTraffic;
  /** Tour d'écriture de chaque emplacement quand ses premiers faits ont été relevés. */
  private readonly seenAt = new Map<string, number>();
  /** Fois où le geste refait n'a pas écrit la même chose, le partage n'ayant pas changé : à chaque essai, c'est un défaut du geste. */
  private unsteady = 0;
  /** Ce geste est celui qui écrit. */
  private writing = false;
  private readonly ids: string[] = [];
  /** Ce que le geste inscrit au Journal : les projets et les éléments qu'il touche. */
  private about: Owners = { projects: [], items: [] };
  private readonly at: string;
  private readonly documents: string | null;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly roots: ShareRoot[],
    dir: string,
    private readonly work: () => T,
    private readonly bring: ((value: T, local: (path: string) => string) => T) | undefined,
  ) {
    const workspace = s.info.directory;
    this.at = s.now();
    this.documents = documentsFolderOf(s.db);
    this.traffic = shareTrafficOf(s);
    this.view = new ShareView(roots, workspace, [PASSAGE_DIR, PENDING_WRITES_DIR].map((d) => join(workspace, d)), dir, new Date(this.at), bring !== undefined);
  }

  async run(): Promise<T> {
    try {
      return await this.lead();
    } finally {
      for (const then of this.ends) whenSettled(this.s, then);
    }
  }

  private async lead(): Promise<T> {
    const writes = pendingWritesOf(this.s);
    // Une écriture coupée sur ces dossiers est réglée d'abord : le geste ne part pas d'un état que la base ne connaît pas.
    if (!this.s.inBatch && writes.waiting((l) => this.roots.some((r) => r.location === l.location && r.dead === null))) await writes.settle(true);
    for (let attempt = 1; ; ) {
      const tried = await this.rehearse();
      if ('done' in tried) {
        // Le reste d'un enregistrement coupé peut occuper la place : c'est lui que la personne doit libérer.
        if ('error' in tried.done && PosError.is(tried.done.error) && tried.done.error.code === 'CONFLICT') {
          this.requireSettled(writes, (path) => this.view.saw(path));
          // Le reste de cet enregistrement occupe la place, et rien ne dit qu'il est à nous.
          const strange = writes.strangeOn((path) => this.view.saw(path));
          if (strange !== null) throw new PosError('CONFLICT', notRecognized(strange));
        }
        return this.give(tried.done);
      }
      const done = await this.traffic.write(tried.planned.shared.map((e) => this.view.shareOf(e.path)!.location), this.s.inBatch, async () => {
        if (!this.fresh()) return 'stale' as const;
        this.writing = true;
        return this.write(tried.planned, writes).finally(() => (this.writing = false));
      });
      if (done === 'stale') {
        this.startOver();
        continue;
      }
      if (done !== null) return this.give(done);
      if (attempt++ === ATTEMPTS) throw this.unsteady === ATTEMPTS ? new PosError('INTERNAL', UNSTEADY, { paths: tried.planned.shared.map((e) => basename(e.path)) }) : new PosError('CONFLICT', MOVED);
    }
  }

  private requireSettled(writes: PendingWrites, concerned: (path: string) => boolean): void {
    const stuck = writes.stuckOn(concerned);
    if (stuck === null) return;
    throw new PosError('CONFLICT', `Un enregistrement coupé de « ${basename(stuck)} » n’est pas encore remis en ordre. Fermez ce fichier s’il est ouvert, puis réessayez.`, { reason: 'documentOpen', path: stuck });
  }

  /** Aucun autre geste n'a écrit sur ces dossiers depuis que leurs faits ont été relevés. */
  private fresh(): boolean {
    return [...this.seenAt].every(([location, at]) => this.traffic.turn(location) === at);
  }
  private startOver(): void {
    this.view.forgetShares();
    this.seenAt.clear();
  }

  private give(outcome: Outcome<T>): T {
    if ('error' in outcome) throw outcome.error;
    return outcome.value;
  }

  /** Une fois : dans une transaction, sur la vue. `keep` dit s'il faut la retenir. */
  private once<R>(keep: (outcome: Outcome<T>, effects: Effects) => R): R {
    this.requireOpen();
    const inside = (): R => {
      this.view.restart();
      const before = this.lastEvent();
      const outcome = underView(this.view, (): Outcome<T> => {
        try {
          const value = ledBy(this, this.work);
          return { value: this.bring ? this.bring(value, (path) => this.view.localCopy(path)) : value };
        } catch (error) {
          return { error };
        }
      });
      const effects = this.view.effects();
      if (this.view.incomplete) throw new Retry();
      // Relevé pendant qu'un autre geste écrivait : ni l'ancien état ni le nouveau.
      if (!this.s.inBatch && (!this.fresh() || (!this.writing && [...this.seenAt.keys()].some((l) => this.traffic.busy(l))))) {
        this.startOver();
        throw new Retry();
      }
      if (effects.shared.length > 0) this.about = this.touchedSince(before);
      return keep(outcome, effects);
    };
    // Espace repris sur un autre poste : il se lit encore, sans transaction, et rien ne s'y écrit.
    const guarded = this.s.lockLost ? inside : () => this.s.tx(inside);
    return this.s.atInstant(this.at, () => withIds(this.ids, guarded));
  }

  /** L'Espace de travail a pu se fermer pendant une attente. Ce qui est déjà posé se règle à l'ouverture suivante. */
  private requireOpen(): void {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant cette opération : rien n’a été enregistré.');
    // Le dossier des documents vient d'être changé : la vue tient l'ancien.
    if (documentsFolderOf(this.s.db) !== this.documents) throw new PosError('CONFLICT', MOVED);
  }

  private lastEvent(): number {
    return this.s.db.get<{ seq: number | null }>('SELECT max(seq) AS seq FROM events')?.seq ?? 0;
  }
  private touchedSince(seq: number): Owners {
    const rows = this.s.db.all<{ project_id: string | null; entity_id: string }>('SELECT DISTINCT project_id, entity_id FROM events WHERE seq > ?', seq);
    return { projects: [...new Set(rows.flatMap((r) => r.project_id ?? []))], items: [...new Set(rows.map((r) => r.entity_id))] };
  }
  /** Sans ce que le geste crée lui-même : cela n'existe pas encore, et n'a pas été effacé. */
  private ownersNow(): Owners {
    const there = (table: 'projects' | 'items', ids: string[]) => ids.filter((id) => this.s.db.get(`SELECT 1 AS x FROM ${table} WHERE id = ?`, id) !== undefined);
    return { projects: there('projects', this.about.projects), items: there('items', this.about.items) };
  }

  /** Essaie jusqu'à ce qu'aucun fait ne manque. Sans rien à écrire sur un partage, le geste est aussitôt retenu. */
  private async rehearse(): Promise<{ done: Outcome<T> } | { planned: Effects }> {
    for (let round = 0; round < ROUNDS; round++) {
      let planned: Effects | null = null;
      let local: LocalWrites | null = null;
      try {
        const done = this.once((outcome, effects) => {
          if (effects.shared.length > 0) {
            planned = effects;
            throw new Retry();
          }
          local = new LocalWrites(effects.local, this.s);
          return outcome;
        });
        this.keepLocal(local);
        return { done };
      } catch (e) {
        (local as LocalWrites | null)?.undo();
        if (!(e instanceof Retry)) throw e;
        if (planned !== null) return { planned };
      }
      await this.fetch();
    }
    throw new PosError('INTERNAL', 'Cette opération sur un dossier partagé ne se termine pas : rien n’a été enregistré.');
  }

  private keepLocal(local: LocalWrites | null): void {
    if (this.s.inBatch) this.s.onBatchEnd((committed) => (committed ? local?.done() : local?.undo()));
    else local?.done();
  }

  /** Apporte ce qui manque. Un dossier qui se tait est vu comme muet : le service dit ce qu'il a l'habitude de dire. */
  private async fetch(): Promise<void> {
    const { needs } = this.view;
    for (const root of this.roots) {
      const mine = (paths: Set<string>) => [...paths].filter((p) => this.view.shareOf(p) === root);
      const ask: () => Promise<void> = async () => {
        if (Object.values(needs).every((paths: Set<string>) => mine(paths).length === 0)) return;
        if (!this.s.inBatch) await this.traffic.quiet(root.location);
        if (!this.seenAt.has(root.location)) this.seenAt.set(root.location, this.traffic.turn(root.location));
        const looks = mine(needs.look);
        if (looks.length > 0) {
          const levels = await this.ask(root, 'lookAtLevels', { root: root.root, names: looks.map((p) => nameUnder(root.root, p)).filter((n) => n !== '') });
          for (const level of Object.values(levels)) await this.stillThere(root, level);
          this.view.learnLevels(root.root, levels);
        }
        for (const path of mine(needs.names)) this.view.learnNames(path, await this.ask(root, 'names', { dir: path }));
        for (const path of mine(needs.writable)) this.view.learnWritable(path, await this.ask(root, 'writable', { folder: path }));
        // Une seule sortie de file pour toutes : la première finie ne reprend pas sa place pendant que les autres attendent le serveur.
        const reads = [...new Set([...mine(needs.content), ...mine(needs.digest)])];
        await awayFromQueue(() => sideBySide(reads, async (path) => {
          const target = needs.content.has(path) ? this.view.scratchFile() : null;
          const seen = await this.ask(root, 'readWhole', { path, target });
          await this.stillThere(root, seen);
          if ('code' in seen) this.view.learnContent(path, seen);
          else this.view.learnContent(path, { ...seen.content, backing: target }, seen.level);
        }));
      };
      try {
        await ask();
      } catch (e) {
        if (!wentSilent(e)) throw e;
        root.dead = 'ETIMEDOUT';
        root.silent?.((e as { details?: { cause?: ProjectFolderCause } }).details?.cause ?? 'noAnswer');
      }
    }
  }

  /** Un seul fichier illisible n'accuse pas le dossier ; un dossier qui ne se lit plus lui-même est coupé. */
  private async stillThere(root: ShareRoot, fact: object): Promise<void> {
    if (!('code' in fact) || !isSilent(fact)) return;
    const level = (await this.ask(root, 'lookAtLevels', { root: root.root, names: [] }))['']!;
    if ('code' in level && isSilent(level)) throw Object.assign(new Error(`${level.code} : ${root.root}`), { code: level.code });
  }

  private async ask<N extends 'lookAtLevels' | 'names' | 'writable' | 'readWhole' | 'stage' | 'publish'>(root: ShareRoot, name: N, args: Parameters<typeof sharedFolders.ask<N>>[3]): Promise<GestureResult<N>> {
    const answer = await sharedFolders.ask(root.location, root.root, name, args);
    this.requireOpen();
    return answer;
  }

  /** `null` : le partage ou la base a changé entre-temps, tout est remis comme avant et le geste est à refaire. */
  private async write({ shared }: Effects, writes: PendingWrites): Promise<Outcome<T> | null> {
    this.requireOpen();
    this.requireSettled(writes, (path) => shared.some((e) => e.path === path));
    const about = this.ownersNow();
    const lines: { root: ShareRoot; line: PendingLine; effects: Effect[] }[] = [];
    let quiet = false;
    try {
      for (const root of this.roots) {
        const effects = shared.filter((e) => this.view.shareOf(e.path) === root);
        if (effects.length === 0) continue;
        const files = effects.map((e): FileLine => ({ op: e.op, path: e.path, temp: temporaryFor(e.path), sha256: e.op === 'put' ? e.sha256 : null, mark: null, old: null, made: this.view.firstMissing(root.root, dirname(e.path)), dirs: this.dirsOf(root, e.path).slice(1).map((d) => d.path) }));
        const line = writes.begin({ kind: 'files', location: root.location, folder: root.root, root: this.view.folderId(root.root), projectFolder: root.projectFolder, files, about });
        lines.push({ root, line, effects });
        if (!(await this.prepare(root, line, effects, writes))) return null;
      }
      SHARE_RUN_HOOKS.step?.('staged');
      for (const { root, line, effects } of lines) {
        const files = effects.map((e, i): ToPublish => (e.op === 'put' ? { op: 'put', path: e.path, temp: line.files[i]!.temp, mode: e.mode, old: e.old, dirs: this.dirsOf(root, e.path) } : { op: 'remove', path: e.path, old: e.old, dirs: this.dirsOf(root, e.path) }));
        const published = await this.ask(root, 'publish', { files });
        if (published.refused === undefined) continue;
        const at = published.path ?? root.root;
        if (typeof published.refused === 'object') throw writeRefusal(published.refused, at, REFUSED, effects.some((e) => e.path === at && e.old !== null));
        return null;
      }
      SHARE_RUN_HOOKS.step?.('published');
      return this.commit(signature(shared), lines.map((l) => l.line), writes);
    } catch (e) {
      quiet = unanswered(e);
      throw PosError.is(e) || !isSystem(e) ? e : writeRefusal(e, e.path ?? lines.at(-1)?.root.root ?? '', REFUSED);
    } finally {
      // Sans preuve dans la base, chaque ligne remet le partage comme il était ; avec elle, la ligne est simplement retirée.
      for (const { line } of lines) await writes.release(line, { later: quiet, writing: true });
      this.view.forget(shared.map((e) => e.path));
    }
  }

  /** Ancien contenu gardé, puis fichiers neufs posés sous un nom provisoire. `false` : le partage n'est plus tel qu'il a été vu. */
  private async prepare(root: ShareRoot, line: PendingLine, effects: readonly Effect[], writes: PendingWrites): Promise<boolean> {
    for (const [i, e] of effects.entries()) {
      if (e.old === null) continue;
      const old = this.view.scratchFile();
      const seen = await this.ask(root, 'readWhole', { path: e.path, target: old });
      if ('code' in seen || 'code' in seen.level || this.view.stampAt(seen.level.stat) !== e.old) return false;
      await writes.keep(line, `ancien-${i}`, old);
      rmSync(old, { force: true });
      line.files[i]!.old = { kept: `ancien-${i}`, sha256: seen.content.sha256, mode: Number(seen.level.stat.mode) & 0o777 };
    }
    writes.save(line);
    SHARE_RUN_HOOKS.step?.('noted');
    for (const [i, e] of effects.entries()) {
      if (e.op !== 'put') continue;
      const file = line.files[i]!;
      const staged: 'changed' | { made: string | null; mark: OurMark } = await this.ask(root, 'stage', { source: e.source, target: e.path, temp: file.temp, dirs: this.dirsOf(root, e.path), sha256: e.sha256 });
      if (staged === 'changed') return false;
      file.mark = staged.mark;
      file.made = staged.made;
    }
    writes.save(line);
    return true;
  }

  private dirsOf(root: ShareRoot, path: string): SeenDirs {
    return this.view.seenDirs(root.root, dirname(path));
  }

  /** Le geste, refait à l'identique ; `null` : il écrirait autre chose que ce qui vient d'être publié. */
  private commit(expected: string, lines: readonly PendingLine[], writes: PendingWrites): Outcome<T> | null {
    let local: LocalWrites | null = null;
    try {
      const outcome = this.once((again, effects) => {
        if (signature(effects.shared) !== expected) throw new Retry();
        local = new LocalWrites(effects.local, this.s);
        for (const line of lines) writes.prove(line);
        return again;
      });
      this.keepLocal(local);
      SHARE_RUN_HOOKS.step?.('committed');
      return outcome;
    } catch (e) {
      (local as LocalWrites | null)?.undo();
      if (e instanceof Retry) {
        this.unsteady += 1;
        return null;
      }
      throw e;
    }
  }
}

const notRecognized = (path: string): string =>
  `L’enregistrement coupé de « ${basename(path)} » n’est pas remis en ordre : ce dossier n’est pas reconnu comme celui d’avant la coupure. En attendant, vous pouvez lire et exporter ce document.`;

const isSystem = (e: unknown): e is NodeJS.ErrnoException => e instanceof Error && typeof (e as NodeJS.ErrnoException).code === 'string';

/** Écritures du geste dans l'Espace de travail, faites dans sa transaction et défaites si elle échoue. */
class LocalWrites {
  private readonly undos: (() => void)[] = [];
  private readonly asides: string[] = [];

  constructor(effects: readonly Effect[], s: WorkspaceSession) {
    if (effects.length > 0) s.requireLockOwned();
    try {
      for (const e of effects) this.apply(e);
    } catch (e) {
      this.undo();
      throw e;
    }
  }

  private apply(e: Effect): void {
    const aside = join(dirname(e.path), `.${newId()}-${basename(e.path).slice(0, 40)}.project-os-tmp`);
    let there = true;
    try {
      lstatSync(e.path);
    } catch {
      there = false;
    }
    if (e.op === 'put') {
      mkdirSync(dirname(e.path), { recursive: true });
      const fresh = `${aside}.neuf.project-os-tmp`;
      this.undos.push(() => rmSync(fresh, { force: true }));
      copyFileSync(e.source, fresh);
      chmodSync(fresh, e.mode);
      if (there) this.setAside(e.path, aside);
      renameSync(fresh, e.path);
      this.undos.push(() => rmSync(e.path, { force: true }));
    } else if (there) this.setAside(e.path, aside);
  }
  private setAside(path: string, aside: string): void {
    renameSync(path, aside);
    this.asides.push(aside);
    this.undos.push(() => renameSync(aside, path));
  }

  undo(): void {
    for (const back of this.undos.splice(0).reverse()) {
      try {
        back();
      } catch {
        /* fichier tenu : il reste, sans ligne qui le cite */
      }
    }
  }
  done(): void {
    for (const aside of this.asides) {
      try {
        rmSync(aside, { force: true });
      } catch {
        /* tenu : retiré avec les restes de ce poste */
      }
    }
  }
}
