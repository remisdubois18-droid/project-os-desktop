/**
 * Carnet des écritures sur un dossier partagé (D-490). Une ligne est notée ici avant qu'un fichier soit posé là-bas, et retirée quand la
 * base et le partage disent la même chose. Coupure ou arrêt entre les deux : la ligne reste, et se règle au retour du partage ou à
 * l'ouverture suivante. La base fait foi : un fichier qu'elle n'a pas retenu est retiré, un fichier remplacé retrouve son ancien contenu.
 *
 * Le carnet est sur le disque du poste, hors des sauvegardes, et pas dans la base : l'annulation d'une opération en plusieurs étapes
 * l'effacerait avec elle. Il porte des noms et d'anciennes versions de documents : tout y est chiffré, avec une clé gardée dans la base.
 * Seul le poste qui tient le verrou de l'Espace de travail le règle.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { newId, UUID_PATTERN } from '../../core/domain/ids';
import { inBackground } from '../shared/call-place';
import { sharedFolders } from '../shared/folders';
import type { OurMark, ToUndo } from '../shared/publish';
import { STATION } from '../util/temp-files';
import { acceptedFoldersOf } from './project-folders';
import { documentsFolderOf } from './integrity';
import { withPassage } from './passage';
import { PENDING_WRITES_KEY_META } from './pending-writes-key';
import type { WorkspaceSession } from './session';

export const PENDING_WRITES_DIR = '.carnet';
/** Preuve, écrite dans la même transaction que les lignes de la base, que l'écriture a été retenue. */
const DONE = 'ecriture_partagee:';
const LINE = 'ligne';
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Délai entre deux essais de régler ce qui attend. */
export const PENDING_WRITES_RULES = { retryMs: 30_000 };

export interface FileLine {
  op: 'put' | 'remove';
  path: string;
  temp: string;
  sha256: string | null;
  /** `null` : pas encore posé ; `name` : le nom a été tiré pour ce fichier, son contenu suffit à le reconnaître. */
  mark: OurMark | 'name' | null;
  /** Ancien contenu, gardé dans la ligne sous ce nom. */
  old: { kept: string; sha256: string; mode: number } | null;
  made: string | null;
}
export interface LineBody {
  /** `files` : réglée ici ; un autre genre l'est par la partie qui l'a notée (`handle`). */
  kind: string;
  location: string;
  /** Dossier choisi par la personne qui contient les fichiers. */
  folder: string;
  files: FileLine[];
  data?: Record<string, string | number | null>;
}
export interface PendingLine extends LineBody {
  id: string;
  station: string;
}

/** `keep` : à essayer de nouveau plus tard. */
export type Settled = 'settled' | 'keep';
export type SettleLine = (line: PendingLine, writes: PendingWrites) => Promise<Settled>;

export class PendingWrites {
  private readonly lines = new Map<string, PendingLine>();
  /** Lignes d'un geste en cours, ou d'une opération pas encore validée. */
  private readonly busy = new Set<string>();
  private readonly handlers = new Map<string, SettleLine>([['files', (line) => this.undoFiles(line)]]);
  private key: Buffer | null = null;
  private readonly tried = new Map<string, number>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly s: WorkspaceSession) {}

  private get root(): string {
    return join(this.s.info.directory, PENDING_WRITES_DIR);
  }
  private dirOf(id: string): string {
    return join(this.root, id);
  }

  /** À l'ouverture, verrou tenu, avant tout geste. */
  start(): void {
    const { db } = this.s;
    const known = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', PENDING_WRITES_KEY_META);
    if (known) this.key = Buffer.from(known.value, 'base64');
    else {
      this.key = randomBytes(32);
      const drawn = this.key.toString('base64');
      this.s.tx(() => db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', PENDING_WRITES_KEY_META, drawn));
    }
    for (const id of this.listDirs()) {
      const line = this.read(id);
      if (line !== null) this.lines.set(id, line);
    }
    // Preuve restée après sa ligne : arrêt entre les deux retraits.
    const proofs = db.all<{ key: string }>('SELECT key FROM workspace_meta WHERE key >= ? AND key < ?', DONE, `${DONE}~`).filter((p) => !this.lines.has(p.key.slice(DONE.length)));
    if (proofs.length > 0) this.s.tx(() => proofs.forEach((p) => db.run('DELETE FROM workspace_meta WHERE key = ?', p.key)));
    this.wake(0);
  }

  handle(kind: string, settle: SettleLine): void {
    this.handlers.set(kind, settle);
  }

  /** La ligne est encore tenue. */
  holds(line: PendingLine): boolean {
    return this.lines.has(line.id);
  }

  /** Une ligne attend encore pour ce dossier. */
  waiting(match: (line: PendingLine) => boolean): boolean {
    return [...this.lines.values()].some(match);
  }

  /* ------------------------------------------------------------------ Tenir une ligne */

  /** Note ce qui va être fait, avant de le faire. */
  begin(body: LineBody): PendingLine {
    this.s.requireLockOwned();
    const line: PendingLine = { ...body, id: newId(), station: STATION };
    mkdirSync(this.dirOf(line.id), { recursive: true, mode: 0o700 });
    this.busy.add(line.id);
    this.lines.set(line.id, line);
    this.save(line);
    return line;
  }

  save(line: PendingLine): void {
    const iv = randomBytes(IV_BYTES);
    const c = createCipheriv('aes-256-gcm', this.key!, iv);
    c.setAAD(this.bound(line.id, LINE));
    const data = Buffer.concat([iv, c.update(JSON.stringify(line), 'utf8'), c.final(), c.getAuthTag()]);
    const path = join(this.dirOf(line.id), LINE);
    writeFileSync(`${path}.neuf`, data, { mode: 0o600, flush: true });
    renameSync(`${path}.neuf`, path);
  }

  /** Garde une copie chiffrée d'un fichier du poste. */
  async keep(line: PendingLine, name: string, source: string): Promise<void> {
    const iv = randomBytes(IV_BYTES);
    const c = createCipheriv('aes-256-gcm', this.key!, iv);
    c.setAAD(this.bound(line.id, name));
    const seal = new Transform({
      construct(done) {
        this.push(iv);
        done();
      },
      transform: (chunk: Buffer, _encoding, done) => done(null, c.update(chunk)),
      flush(done) {
        this.push(c.final());
        done(null, c.getAuthTag());
      },
    });
    await pipeline(createReadStream(source), seal, createWriteStream(join(this.dirOf(line.id), name), { flags: 'wx', mode: 0o600, flush: true }));
  }

  /** Rend dans `target` ce que `keep` a gardé. Contenu abîmé : erreur, et rien n'est laissé. */
  async restore(line: PendingLine, name: string, target: string): Promise<void> {
    const path = join(this.dirOf(line.id), name);
    const file = await open(path, 'r');
    try {
      const { size } = await file.stat();
      const iv = Buffer.alloc(IV_BYTES);
      const tag = Buffer.alloc(TAG_BYTES);
      await file.read(iv, 0, IV_BYTES, 0);
      await file.read(tag, 0, TAG_BYTES, size - TAG_BYTES);
      const d = createDecipheriv('aes-256-gcm', this.key!, iv, { authTagLength: TAG_BYTES });
      d.setAAD(this.bound(line.id, name));
      d.setAuthTag(tag);
      const body = size - IV_BYTES - TAG_BYTES;
      const source = body > 0 ? createReadStream(path, { start: IV_BYTES, end: size - TAG_BYTES - 1 }) : [];
      await pipeline(source, d, createWriteStream(target, { flags: 'wx', mode: 0o600 }));
    } catch (e) {
      rmSync(target, { force: true });
      throw e;
    } finally {
      await file.close();
    }
  }

  /** Rien n'a été posé : la ligne n'a plus d'objet. */
  forget(line: PendingLine): void {
    this.busy.delete(line.id);
    this.close(line);
  }

  /** À appeler dans la transaction qui retient l'écriture. */
  prove(line: PendingLine): void {
    this.s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', DONE + line.id, this.s.now());
  }

  /**
   * Fin du geste. La ligne est réglée tout de suite ; à la fin de l'opération en plusieurs étapes s'il y en a une, car rien ne dit
   * jusque-là que la base retiendra l'écriture ; ou plus tard (`later`) si le dossier vient de se taire.
   */
  async release(line: PendingLine, later = false): Promise<void> {
    if (this.s.inBatch) {
      this.s.onBatchEnd(() => {
        this.busy.delete(line.id);
        this.wake(0);
      });
      return;
    }
    this.busy.delete(line.id);
    if (later) this.tried.set(line.id, Date.now());
    else await this.attempt(line);
    this.wake(PENDING_WRITES_RULES.retryMs);
  }

  /* ------------------------------------------------------------------ Régler */

  /** Règle ce qui peut l'être ; ne lève jamais. `now` : aussi ce qui vient d'être essayé. */
  async settle(now = false): Promise<void> {
    if (this.s.isClosed || this.s.inBatch) return;
    // La dernière d'abord : elle a pu remplacer ce qu'une autre avait posé.
    for (const line of [...this.lines.values()].reverse()) {
      if (!now && Date.now() - (this.tried.get(line.id) ?? -Infinity) < PENDING_WRITES_RULES.retryMs) continue;
      await this.attempt(line);
      if (this.s.isClosed) return;
    }
    this.wake(PENDING_WRITES_RULES.retryMs);
  }

  private async attempt(line: PendingLine): Promise<void> {
    if (this.busy.has(line.id) || !this.lines.has(line.id)) return;
    this.busy.add(line.id);
    this.tried.set(line.id, Date.now());
    try {
      this.s.requireLockOwned();
      const settle = this.handlers.get(line.kind);
      const done = this.proven(line) || (settle !== undefined && (await settle(line, this)) === 'settled');
      if (!done) return;
      await this.outsideBatch();
      this.close(line);
    } catch {
      /* dossier injoignable, verrou repris, espace fermé : la ligne reste */
    } finally {
      this.busy.delete(line.id);
    }
  }

  /** Ce qui suit, jusqu'à la prochaine attente, n'entre pas dans l'opération en plusieurs étapes d'un autre écran. */
  async outsideBatch(): Promise<void> {
    while (this.s.inBatch) await new Promise<void>((done) => this.s.onBatchEnd(() => done()));
    this.s.requireLockOwned();
  }

  /** Le dossier peut être touché : il est à ce poste, et aucun programme arrêté n'y retient encore un dernier ordre. */
  reachable(line: PendingLine): boolean {
    this.s.requireLockOwned();
    return this.mayContact(line) && sharedFolders.settled(line.location);
  }

  private proven(line: PendingLine): boolean {
    return this.s.db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', DONE + line.id) !== undefined;
  }

  /** Jamais un dossier que ce poste n'a pas accepté, ou n'a pas joint lui-même. */
  private mayContact({ station, folder }: PendingLine): boolean {
    if (station === STATION || documentsFolderOf(this.s.db) === folder) return true;
    const known = this.s.db.get<{ folder_id: string; folder: string; real_folder: string }>('SELECT folder_id, folder, real_folder FROM project_folders WHERE folder = ?', folder);
    return known !== undefined && (acceptedFoldersOf(this.s.db)?.has(known) ?? false);
  }

  /** Remet chaque fichier comme il était, le dernier d'abord. */
  async undoFiles(line: PendingLine): Promise<Settled> {
    if (!this.reachable(line)) return 'keep';
    const edited: string[] = [];
    for (const f of [...line.files].reverse()) {
      // Retrait noté sans son ancien contenu : il n'a pas eu lieu.
      if (f.op === 'remove' && f.old === null) continue;
      const result = await withPassage(this.s.info.directory, async (source) => {
        if (f.old !== null) await this.restore(line, f.old.kept, source);
        this.s.requireLockOwned();
        const args: ToUndo = {
          op: f.op,
          path: f.path,
          temp: f.temp,
          ours: f.sha256 === null || f.mark === null ? null : { sha256: f.sha256, mark: f.mark === 'name' ? null : f.mark },
          old: f.old === null ? null : { source, sha256: f.old.sha256, mode: f.old.mode },
          made: f.made,
        };
        return sharedFolders.ask(line.location, line.folder, 'undo', args);
      });
      if (result.left) edited.push(f.path);
      else if (f.old !== null) this.nowHeldBy(line, f.path, f.old.sha256, result.mark);
    }
    if (edited.length > 0 && line.kind === 'files') await this.tellEdited(edited);
    return 'settled';
  }

  /** Remis comme avant, le fichier porte ce qu'une autre ligne, plus ancienne, y avait posé : elle le reconnaît à sa nouvelle marque. */
  private nowHeldBy(line: PendingLine, path: string, sha256: string, mark: OurMark | null): void {
    for (const other of this.lines.values()) {
      const file = other === line ? undefined : other.files.find((g) => g.op === 'put' && g.path === path && g.sha256 === sha256);
      if (file === undefined || file.mark === 'name' || mark === null) continue;
      file.mark = mark;
      this.save(other);
    }
  }

  /** Au Journal, les noms seulement : un chemin ne vaut que sur ce poste. */
  private async tellEdited(paths: readonly string[]): Promise<void> {
    await this.outsideBatch();
    const names = paths.map((p) => `« ${basename(p)} »`).join(', ');
    const summary = `Enregistrement coupé dans un dossier partagé : ${names} a changé depuis dans ce dossier. Le fichier est laissé tel quel. Project OS n’a pas retenu cet enregistrement.`;
    this.s.tx(() => this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action: 'shared_write_left', data: { count: paths.length, summary } }));
  }

  /** La base et le partage disent la même chose. */
  private close(line: PendingLine): void {
    this.s.requireLockOwned();
    rmSync(this.dirOf(line.id), { recursive: true, force: true });
    this.lines.delete(line.id);
    this.tried.delete(line.id);
    if (this.proven(line)) this.s.tx(() => this.s.db.run('DELETE FROM workspace_meta WHERE key = ?', DONE + line.id));
  }

  private wake(ms: number): void {
    clearTimeout(this.timer);
    if (this.lines.size === 0) return;
    this.timer = inBackground(() => setTimeout(() => void this.settle(), ms));
    this.timer.unref();
  }

  private bound(id: string, name: string): Buffer {
    return Buffer.from(JSON.stringify(['project-os/carnet', 1, id, name]), 'utf8');
  }
  private listDirs(): string[] {
    return existsSync(this.root) ? readdirSync(this.root).filter((n) => UUID_PATTERN.test(n)).sort() : [];
  }
  /** `null` : notée avec une autre base (sauvegarde restaurée ici), ou abîmée. Elle n'est ni suivie ni effacée. */
  private read(id: string): PendingLine | null {
    try {
      const data = readFileSync(join(this.dirOf(id), LINE));
      const d = createDecipheriv('aes-256-gcm', this.key!, data.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
      d.setAAD(this.bound(id, LINE));
      d.setAuthTag(data.subarray(data.length - TAG_BYTES));
      return JSON.parse(Buffer.concat([d.update(data.subarray(IV_BYTES, data.length - TAG_BYTES)), d.final()]).toString('utf8')) as PendingLine;
    } catch {
      return null;
    }
  }
}

export const pendingWritesOf = (s: WorkspaceSession): PendingWrites => s.service('pending-writes', () => new PendingWrites(s));
