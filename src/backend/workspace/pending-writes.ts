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
import { basename, dirname, join, relative } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { newId, UUID_PATTERN } from '../../core/domain/ids';
import { inBackground } from '../shared/call-place';
import { sharedFolders, wentSilent } from '../shared/folders';
import { folderIdOf, sameFolder, type FolderId } from '../shared/inspect';
import { locationOf } from '../shared/location';
import type { OurMark, ToUndo } from '../shared/publish';
import { STATION } from '../util/temp-files';
import { acceptedFoldersOf } from './project-folders';
import { documentsFolderOf } from './integrity';
import { withPassage } from './passage';
import { PENDING_WRITES_KEY_META } from './pending-writes-key';
import { newSetAsideFolder, SET_ASIDE_DIR } from './orphan-files';
import type { WorkspaceSession } from './session';
import { shareTrafficOf } from './share-traffic';

export const PENDING_WRITES_DIR = '.carnet';
/** Preuve, écrite dans la même transaction que les lignes de la base, que l'écriture a été retenue. */
const DONE = 'ecriture_partagee:';
const LINE = 'ligne';
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Délai entre deux essais de régler ce qui attend. */
export const PENDING_WRITES_RULES = {
  retryMs: 30_000,
  /** Un autre dossier est à la place du nôtre (serveur remplacé, sauvegarde remise) : au-delà, celui-ci n'est plus attendu. */
  otherFolderMs: 30 * 24 * 3_600_000,
};

export interface FileLine {
  op: 'put' | 'remove';
  path: string;
  temp: string;
  sha256: string | null;
  /** `null` : pas encore posé ; `name` : le nom a été tiré pour ce fichier, son contenu suffit à le reconnaître. */
  mark: OurMark | 'name' | null;
  /** Ancien contenu, gardé dans la ligne sous ce nom. */
  old: { kept: string; sha256: string; mode: number } | null;
  /** Dossier où cet ancien contenu a été mis de côté : ce fichier est réglé. */
  aside?: string;
  made: string | null;
  /** Dossiers du chemin, sous le dossier choisi, présents avant l'écriture. */
  dirs: readonly string[];
}
export interface Owners {
  projects: string[];
  items: string[];
}
export interface LineBody {
  /** `files` : réglée ici ; un autre genre l'est par la partie qui l'a notée (`handle`). */
  kind: string;
  location: string;
  /** Dossier choisi par la personne qui contient les fichiers, et ce qui le fait reconnaître. */
  folder: string;
  root: FolderId;
  /** Dossier d'un projet : son numéro, qui le suit quand la personne le range ailleurs. */
  projectFolder?: string | undefined;
  files: FileLine[];
  /** Projets et éléments de la base que cette écriture touche : effacés définitivement, ils ne laissent ici aucun contenu. */
  about?: Owners;
  data?: Record<string, string | number | null>;
}
export interface PendingLine extends LineBody {
  id: string;
  since: number;
  station: string;
  erased?: boolean;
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
  /** Lignes dont le dossier répond mais qui n'ont pas pu être réglées (fichier tenu ouvert). */
  private readonly stuck = new Set<string>();
  /** Lignes dont le dossier répond, mais n'est pas reconnu comme celui où l'écriture a commencé. */
  private readonly strange = new Set<string>();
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
      // Arrêt avant d'avoir noté quoi que ce soit, ou pendant le retrait de la ligne.
      if (!existsSync(join(this.dirOf(id), LINE))) rmSync(this.dirOf(id), { recursive: true, force: true });
      const line = this.read(id);
      if (line !== null) this.lines.set(id, line);
    }
    this.forgetErased();
    // Preuve restée après sa ligne : arrêt entre les deux retraits. Une ligne illisible un instant (antivirus) garde la sienne.
    const there = new Set(this.listDirs());
    const proofs = db.all<{ key: string }>('SELECT key FROM workspace_meta WHERE key >= ? AND key < ?', DONE, `${DONE}~`).filter((p) => !there.has(p.key.slice(DONE.length)));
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

  /** Noms encore tenus par des lignes dans ce dossier : un fichier neuf en prend un autre. */
  namesIn(dir: string): string[] {
    return [...this.lines.values()].flatMap((l) => this.pathsOf(l)).filter((p) => dirname(p) === dir).map((p) => basename(p));
  }

  /** Fichier d'une écriture passée qui n'a pas pu être remis en place, bien que son dossier réponde ; `null` : aucun de ceux-là. */
  stuckOn(concerned: (path: string) => boolean): string | null {
    return [...this.lines.values()].filter((l) => this.stuck.has(l.id)).flatMap((l) => this.pathsOf(l)).find(concerned) ?? null;
  }

  /** Fichier d'une écriture passée dont le dossier répond sans être reconnu. */
  strangeOn(concerned: (path: string) => boolean): string | null {
    return [...this.lines.values()].filter((l) => this.strange.has(l.id)).flatMap((l) => this.pathsOf(l)).find(concerned) ?? null;
  }

  /** Fichiers neufs que ces écritures ont pu laisser : la base n'en a retenu aucun. */
  leftoversIn(folder: string): string[] {
    return [...this.lines.values()].filter((l) => this.strange.has(l.id) && this.whereNow(l).folder === folder).flatMap((l) => l.files.filter((f) => f.op === 'put' && f.old === null).map((f) => this.hereOf(l)(f.path)));
  }

  /**
   * Avant de déplacer des documents : règle ce qui peut l'être. Vrai : un enregistrement coupé attend encore. Celui dont le dossier n'est pas
   * reconnu ne retient personne : son ancien contenu reste gardé, et il attendrait des semaines.
   */
  async stillHolds(concerned: (line: PendingLine) => boolean): Promise<boolean> {
    if (this.waiting(concerned)) await this.settle(true);
    return this.waiting((l) => concerned(l) && !this.strange.has(l.id));
  }

  /** Une ligne attend encore pour ce dossier. */
  waiting(match: (line: PendingLine) => boolean): boolean {
    return [...this.lines.values()].some(match);
  }

  /* ------------------------------------------------------------------ Tenir une ligne */

  /** Note ce qui va être fait, avant de le faire. */
  begin(body: LineBody): PendingLine {
    this.s.requireLockOwned();
    const line: PendingLine = { ...body, id: newId(), since: Date.now(), station: STATION };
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
   * jusque-là que la base retiendra l'écriture ; ou plus tard (`later`) si le dossier vient de se taire. `writing` : l'appelant tient déjà
   * l'écriture sur cet emplacement (`share-traffic.ts`).
   */
  async release(line: PendingLine, { later = false, writing = false } = {}): Promise<void> {
    if (this.s.inBatch) {
      this.s.onBatchEnd(() => {
        this.busy.delete(line.id);
        this.wake(0);
      });
      return;
    }
    this.busy.delete(line.id);
    if (later) this.tried.set(line.id, Date.now());
    else if (writing) await this.attempt(line);
    else await this.attemptAlone(line);
    this.wake(PENDING_WRITES_RULES.retryMs);
  }

  /* ------------------------------------------------------------------ Effacement définitif */

  /** Après un effacement définitif, sa transaction finie : les contenus gardés pour ce qui n'existe plus partent tout de suite. */
  eraseSoon(): void {
    inBackground(() =>
      setImmediate(() => {
        if (!this.s.isClosed && !this.s.lockLost) this.forgetErased();
      }),
    );
  }

  private forgetErased(): void {
    for (const line of this.lines.values()) {
      if (this.busy.has(line.id)) continue;
      try {
        this.eraseIfGone(line);
      } catch {
        /* disque plein, fichier tenu : repris au prochain règlement de la ligne */
      }
    }
  }

  /** Ce que l'écriture touchait n'existe plus : son ancien contenu n'est jamais remis, et n'est plus gardé. */
  private eraseIfGone(line: PendingLine): void {
    const gone = (table: 'projects' | 'items', ids: readonly string[] = []) => ids.length > 0 && ids.every((id) => this.s.db.get(`SELECT 1 AS x FROM ${table} WHERE id = ?`, id) === undefined);
    if (!line.erased && !gone('projects', line.about?.projects) && !gone('items', line.about?.items)) return;
    if (!line.erased) {
      this.save({ ...line, erased: true, files: line.files.map((f) => ({ ...f, old: null })) });
      line.erased = true;
      for (const f of line.files) f.old = null;
    }
    for (const name of readdirSync(this.dirOf(line.id))) if (name !== LINE) rmSync(join(this.dirOf(line.id), name), { force: true });
  }

  /* ------------------------------------------------------------------ Régler */

  /** Règle ce qui peut l'être ; ne lève jamais. `now` : aussi ce qui vient d'être essayé. */
  async settle(now = false): Promise<void> {
    if (this.s.isClosed) return;
    if (this.s.inBatch) {
      this.s.onBatchEnd(() => this.wake(0));
      return;
    }
    // La dernière d'abord : elle a pu remplacer ce qu'une autre avait posé.
    for (const line of [...this.lines.values()].reverse()) {
      if (!now && Date.now() - (this.tried.get(line.id) ?? -Infinity) < PENDING_WRITES_RULES.retryMs) continue;
      await this.attemptAlone(line);
      if (this.s.isClosed) return;
    }
    this.wake(PENDING_WRITES_RULES.retryMs);
  }

  private async attemptAlone(line: PendingLine): Promise<void> {
    if (this.s.isClosed) return;
    await shareTrafficOf(this.s).write([this.whereNow(line).location], false, () => this.attempt(line));
  }

  private async attempt(line: PendingLine): Promise<void> {
    if (this.s.isClosed || this.busy.has(line.id) || !this.lines.has(line.id) || this.covered(line)) return;
    this.busy.add(line.id);
    this.tried.set(line.id, Date.now());
    this.stuck.delete(line.id);
    this.strange.delete(line.id);
    try {
      this.s.requireLockOwned();
      this.eraseIfGone(line);
      const settle = this.handlers.get(line.kind);
      const done = this.proven(line) || (settle !== undefined && (await settle(line, this)) === 'settled');
      if (!done) return;
      await this.outsideBatch();
      this.close(line);
    } catch (e) {
      // Dossier injoignable, verrou repris, espace fermé, fichier tenu : la ligne reste.
      if (!wentSilent(e) && !this.s.isClosed) this.stuck.add(line.id);
    } finally {
      this.busy.delete(line.id);
    }
  }

  /** Une ligne plus récente tient encore l'un de ces fichiers : elle est à défaire d'abord, sinon celui-ci ne se reconnaît pas. */
  private covered(line: PendingLine): boolean {
    const mine = new Set(this.pathsOf(line));
    return [...this.lines.values()].some((l) => l.id > line.id && this.pathsOf(l).some((p) => mine.has(p)));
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

  /** Où est aujourd'hui le dossier de la ligne : celui d'un projet a pu être renommé ou rangé ailleurs, et montré de nouveau. */
  private whereNow(line: PendingLine): { folder: string; location: string } {
    const row = line.projectFolder === undefined ? undefined : this.s.db.get<{ folder: string; real_folder: string }>('SELECT folder, real_folder FROM project_folders WHERE folder_id = ?', line.projectFolder);
    return row === undefined ? line : { folder: row.folder, location: locationOf(row.real_folder) };
  }
  private hereOf(line: PendingLine): (path: string) => string {
    const { folder } = this.whereNow(line);
    return (path) => (folder === line.folder ? path : join(folder, relative(line.folder, path)));
  }
  private pathsOf(line: PendingLine): string[] {
    return line.files.map((f) => f.path).map(this.hereOf(line));
  }
  /** Ce dossier sert encore à cet Espace de travail. */
  private inUse(folder: string): boolean {
    return documentsFolderOf(this.s.db) === folder || this.s.db.get('SELECT 1 AS x FROM project_folders WHERE folder = ?', folder) !== undefined;
  }

  /** Le dossier choisi est là, et c'est bien celui où l'écriture a commencé. */
  async sameRoot(line: PendingLine): Promise<boolean> {
    const top = (await sharedFolders.ask(line.location, line.folder, 'lookAtLevels', { root: line.folder, names: [] }))['']!;
    return !('code' in top) && sameFolder(folderIdOf(top.stat), line.root);
  }

  /** Remet chaque fichier comme il était, le dernier d'abord. */
  async undoFiles(line: PendingLine): Promise<Settled> {
    const now = this.whereNow(line);
    if (!this.reachable({ ...line, ...now })) return 'keep';
    const here = this.hereOf(line);
    const edited: string[] = [];
    const kept: string[] = [];
    for (const f of [...line.files].reverse()) {
      // Retrait noté sans son ancien contenu : il n'a pas eu lieu.
      if (f.op === 'remove' && f.old === null) continue;
      if (f.aside !== undefined) {
        kept.push(f.aside);
        continue;
      }
      const result = await withPassage(this.s.info.directory, async (source) => {
        if (f.old !== null) await this.restore(line, f.old.kept, source);
        this.s.requireLockOwned();
        const args: ToUndo = {
          op: f.op,
          path: here(f.path),
          temp: here(f.temp),
          folder: now.folder,
          id: line.root,
          dirs: f.dirs.map(here),
          ours: f.sha256 === null || f.mark === null ? null : { sha256: f.sha256, mark: f.mark === 'name' ? null : f.mark },
          old: f.old === null ? null : { source, sha256: f.old.sha256, mode: f.old.mode },
          made: f.made === null ? null : here(f.made),
        };
        return sharedFolders.ask(now.location, now.folder, 'undo', args);
      });
      // Effacé pendant cette attente : il ne reste rien à garder.
      this.eraseIfGone(line);
      // Dossier absent : le fichier y est peut-être encore. Un dossier qui ne sert plus à cet Espace de travail n'est pas attendu ; un
      // projet donné l'est toujours, quelqu'un d'autre pourrait y prendre son fichier ; un projet effacé aussi, rien d'autre ne le retirera.
      if (result.state === 'other') this.strange.add(line.id);
      const tooLate = result.state === 'other' && Date.now() - line.since > PENDING_WRITES_RULES.otherFolderMs;
      if ((result.state === 'away' || result.state === 'other') && (line.kind === 'relay' || ((line.erased || this.inUse(now.folder)) && !tooLate))) return 'keep';
      if (result.state === 'left') edited.push(f.path);
      if (f.old === null) continue;
      if (result.state !== 'done') {
        const aside = await this.setOldAside(line, f);
        if (aside === null) continue;
        f.aside = aside;
        this.save(line);
        kept.push(aside);
      } else this.nowHeldBy(line, here(f.path), f.old.sha256, result.mark);
    }
    if (line.kind !== 'relay' && edited.length + kept.length > 0) await this.tell(line, edited, kept);
    return 'settled';
  }

  /** Remis comme avant, le fichier porte ce qu'une autre ligne, plus ancienne, y avait posé : elle le reconnaît à sa nouvelle marque. */
  private nowHeldBy(line: PendingLine, path: string, sha256: string, mark: OurMark | null): void {
    for (const other of this.lines.values()) {
      const file = other === line ? undefined : other.files.find((g) => g.op === 'put' && this.hereOf(other)(g.path) === path && g.sha256 === sha256);
      if (file === undefined || file.mark === 'name' || mark === null) continue;
      file.mark = mark;
      this.save(other);
    }
  }

  /** L'ancien contenu n'a plus sa place dans le dossier : il est mis de côté sur ce poste, sauf si une version enregistrée l'a déjà. */
  private async setOldAside(line: PendingLine, f: FileLine): Promise<string | null> {
    const old = f.old!;
    if (this.s.db.get('SELECT 1 AS x FROM document_versions WHERE sha256 = ? UNION SELECT 1 FROM document_template_versions WHERE sha256 = ?', old.sha256, old.sha256) !== undefined) return null;
    const folder = newSetAsideFolder(this.s.info.directory, new Date(this.s.now()));
    if (folder === null) throw new Error('Dossier des fichiers mis de côté inaccessible.');
    const name = basename(f.path);
    await this.restore(line, old.kept, join(this.s.info.directory, SET_ASIDE_DIR, folder, name));
    await this.outsideBatch();
    this.eraseIfGone(line);
    if (line.erased) {
      rmSync(join(this.s.info.directory, SET_ASIDE_DIR, folder), { recursive: true, force: true });
      return null;
    }
    // Retiré avec le projet, ou l'élément, s'il est un jour effacé définitivement.
    for (const project of line.about?.projects.slice(0, 1) ?? [])
      this.s.tx(() => this.s.db.run('INSERT OR REPLACE INTO project_folder_asides (path, project_id, rel) VALUES (?, ?, ?)', `${SET_ASIDE_DIR}/${folder}/${name}`, project, `files/documents/${line.about!.items[0] ?? project}/${name}`));
    return `${SET_ASIDE_DIR}/${folder}`;
  }

  /** Au Journal, les noms seulement : un chemin du partage ne vaut que sur ce poste. */
  private async tell(line: PendingLine, edited: readonly string[], kept: readonly string[]): Promise<void> {
    await this.outsideBatch();
    this.eraseIfGone(line);
    if (line.erased) return;
    const said = ['Un enregistrement a été coupé dans un dossier partagé.'];
    if (edited.length > 0) said.push(`${edited.map((p) => `« ${basename(p)} »`).join(', ')} : modifié depuis, laissé tel quel. Project OS n’a pas retenu cet enregistrement.`);
    if (kept.length > 0) said.push(`L’ancien contenu n’a pas pu reprendre sa place : il est dans « ${kept.join(' », « ')} » de l’Espace de travail.`);
    this.s.tx(() => this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action: 'shared_write_left', data: { ...line.about, count: edited.length, kept: kept.length, summary: said.join(' ') } }));
  }

  /** La base et le partage disent la même chose. */
  private close(line: PendingLine): void {
    this.s.requireLockOwned();
    rmSync(this.dirOf(line.id), { recursive: true, force: true });
    this.lines.delete(line.id);
    this.tried.delete(line.id);
    this.stuck.delete(line.id);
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
