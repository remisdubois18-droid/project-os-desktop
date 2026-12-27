/**
 * Déplacement des fichiers d'un projet vers son dossier (« out »), et retour (« back »).
 *
 * 1. `copying` : chaque fichier est copié sous un nom libre, puis relu. Les originaux ne bougent pas et servent toujours. Ce qui est fait
 *    est noté au fur et à mesure : après un arrêt, un lecteur coupé ou un disque plein, le geste se reprend ou s'annule.
 * 2. Bascule : une seule transaction, faite seulement si aucun original n'a changé depuis sa copie.
 * 3. `switched` : les anciens fichiers sont rangés. À l'aller, mis de côté dans l'Espace de travail ; au retour, retirés du dossier s'ils
 *    sont identiques à ce qui vient d'être relu. Un fichier modifié entre-temps est gardé et dit.
 */
import { basename, dirname, extname, join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_DIRS, type ProjectFolderMove, type ProjectFolderRefusal } from '../../../core/contracts/project-folder';
import { explainCopy, type Content } from '../../shared/files-io';
import { codeOf } from '../../shared/marker';
import type { Under } from '../../shared/gestures';
import { relationOf } from '../../util/folder-relation';
import { awaitedRefusal, awaitedState, isUnproven } from '../../workspace/awaited-contents';
import { declaredLostFiles } from '../../workspace/integrity';
import { newSetAsideFolder, SET_ASIDE_DIR } from '../../workspace/orphan-files';
import { keptContentsOf, keptName } from '../../workspace/kept-contents';
import type { ProjectFilesDir } from '../../workspace/project-folders';
import { blocksReading, type FolderAccess } from './access';
import type { FolderDrawings } from './drawings';
import { editorLocksOf, freeName, nameKey } from './names';
import { Originals } from './originals';
import { clearFolder, isRemade, mayComeBack, type FolderTarget, type PlacedFile } from './removal';
import { trackedFiles, type TrackedFile } from './tracked';

export interface MoveRow extends FolderTarget {
  direction: 'out' | 'back';
  step: 'copying' | 'switched';
  rebind: number;
  /** Ce que sera le dossier une fois le projet arrivé (`FolderRow`). */
  kept: number;
  team: string | null;
  started_at: string;
}
interface MoveFileRow {
  rel: string;
  dir: ProjectFilesDir;
  file_name: string;
  sha256: string;
  state: 'planned' | 'copied' | 'bound';
  other: string | null;
  other_sha256: string | null;
}

/** Copies refaites quand un original change pendant le geste ; au-delà, la personne est prévenue. */
const ATTEMPTS = 3;

/** Ce que le service des dossiers garde pour lui. */
export interface MoveHost {
  /** Refuse si l'Espace de travail a été fermé pendant une attente. */
  requireOpen(): void;
  /** Inscrit le dossier du projet, dans la transaction de la bascule. */
  register(row: MoveRow): void;
  trace(projectId: string, action: string, summary: string): void;
}

const refuse = (reason: ProjectFolderRefusal, message: string, details: Record<string, unknown> = {}) => new PosError('CONFLICT', message, { reason, ...details });
const damaged = ({ id, label }: TrackedFile) =>
  new PosError('WORKSPACE_INVALID', `Le fichier de ${label} est absent ou abîmé dans l’Espace de travail. Réparez-le dans « Fichiers à vérifier », puis réessayez.`, { fileId: id });
export const listed = (labels: readonly string[]): string => `${labels.slice(0, 5).join(', ')}${labels.length > 5 ? ` et ${labels.length - 5} autres` : ''}`;

export class FolderMoves {
  /** Dossier daté de « fichiers-mis-de-cote » pour le geste en cours de chaque projet. */
  private readonly asides = new Map<string, string>();
  /** Fichiers à leur place ordinaire, hors du dossier du projet. */
  private readonly originals: Originals;

  constructor(
    private readonly access: FolderAccess,
    private readonly drawings: FolderDrawings,
    private readonly host: MoveHost,
  ) {
    this.originals = new Originals(access);
  }

  private get s() {
    return this.access.s;
  }

  row(projectId: string): MoveRow | null {
    return this.s.db.get<MoveRow>('SELECT * FROM project_folder_moves WHERE project_id = ?', projectId) ?? null;
  }

  private plan(projectId: string): MoveFileRow[] {
    return this.s.db.all<MoveFileRow>('SELECT * FROM project_folder_move_files WHERE project_id = ? ORDER BY rowid', projectId);
  }

  state(projectId: string, running: boolean): ProjectFolderMove | null {
    const row = this.row(projectId);
    if (row === null) return null;
    const plan = this.plan(projectId);
    const total = row.step === 'switched' ? plan.length : Math.max(plan.length, trackedFiles(this.s, projectId).length);
    return { direction: row.direction, step: row.step, folder: row.folder, toConfirm: !this.access.accepted(row), running, done: row.step === 'switched' ? 0 : plan.filter((f) => f.state !== 'planned').length, total };
  }

  begin(row: Omit<MoveRow, 'step' | 'started_at' | 'kept' | 'team'> & Partial<Pick<MoveRow, 'kept' | 'team'>>): void {
    this.s.tx(() =>
      this.s.db.run(
        "INSERT INTO project_folder_moves (project_id, direction, step, rebind, folder_id, folder, real_folder, created_dirs, started_at, kept, team) VALUES (?, ?, 'copying', ?, ?, ?, ?, ?, ?, ?, ?)",
        row.project_id, row.direction, row.rebind, row.folder_id, row.folder, row.real_folder, row.created_dirs, this.s.now(), row.kept ?? 1, row.team ?? null,
      ),
    );
  }

  private put(projectId: string, f: MoveFileRow): void {
    this.host.requireOpen();
    this.s.tx(() =>
      this.s.db.run(
        'INSERT OR REPLACE INTO project_folder_move_files (project_id, rel, dir, file_name, sha256, state, other, other_sha256) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        projectId, f.rel, f.dir, f.file_name, f.sha256, f.state, f.other, f.other_sha256,
      ),
    );
  }

  /** Contenu d'un fichier du dossier, jamais lu à travers un lien. */
  private contentIn(row: FolderTarget, dir: ProjectFilesDir, name: string): Promise<Content | null> {
    return this.access.ask(row, 'content', this.under(row, dir, name));
  }

  private under(row: FolderTarget, dir: ProjectFilesDir, name: string): Under {
    return { root: join(row.folder, PROJECT_FOLDER_DIRS[dir]), name };
  }

  private inFolder(row: FolderTarget, dir: ProjectFilesDir, name: string): string {
    return join(row.folder, PROJECT_FOLDER_DIRS[dir], ...name.split('/'));
  }

  /* ------------------------------------------------------------------ Documents ouverts */

  /** Refuse tant qu'un document est ouvert dans Word, Excel ou LibreOffice, en le nommant. */
  async refuseOpened(files: readonly { path: string; label: string }[], row: Pick<FolderTarget, 'folder' | 'real_folder'> | null): Promise<void> {
    const seen = new Map<string, ReadonlySet<string>>();
    const opened: string[] = [];
    for (const f of files) {
      const dir = dirname(f.path);
      if (!seen.has(dir)) {
        const inFolder = row !== null && relationOf(dir, row.folder) === 'inside';
        const names = inFolder ? await this.access.ask(row, 'names', { dir }).catch(() => null) : await this.originals.names(dir).catch(() => null);
        seen.set(dir, new Set((names ?? []).map(nameKey)));
      }
      const names = seen.get(dir)!;
      if (editorLocksOf(basename(f.path)).some((lock) => names.has(lock))) opened.push(f.label);
    }
    if (opened.length > 0) {
      throw refuse('documentOpen', `${opened.length === 1 ? 'Un document est ouvert' : 'Des documents sont ouverts'} dans un autre logiciel : ${listed(opened)}. Enregistrez, fermez, puis réessayez.`, { opened });
    }
  }

  openable(projectId: string, direction: 'out' | 'back'): { path: string; label: string }[] {
    return trackedFiles(this.s, projectId).map((f) => ({ label: f.label, path: (direction === 'out' ? null : this.access.placeOf(f.rel)?.path) ?? this.originals.path(f.rel) }));
  }

  /* ------------------------------------------------------------------ Déroulement */

  /** Mène le déplacement noté jusqu'au bout. Une erreur le laisse où il en est : il se reprend ou s'annule. */
  async run(projectId: string): Promise<void> {
    const row = this.row(projectId);
    if (row === null) return;
    this.asides.delete(projectId);
    try {
      if (row.step === 'copying') {
        await this.requireFolder(row, row.direction === 'out');
        await this.refuseOpened(this.openable(projectId, row.direction), row);
        if (row.direction === 'out') await this.copyOut(row);
        else await this.copyBack(row);
        this.access.forget(projectId, row.direction === 'out');
      }
    } catch (e) {
      const told = explainCopy(e);
      throw new PosError(told.code, `${told.message} Vos documents n’ont pas bougé. Vous pouvez reprendre le déplacement ou l’annuler.`, { ...(told.details as object | undefined), moveStarted: true });
    }
    await this.tidy(projectId);
  }

  private async requireFolder(row: MoveRow, write: boolean): Promise<void> {
    const cause = await this.access.contact(row, write);
    this.host.requireOpen();
    if (write ? cause !== null : blocksReading(cause)) throw new PosError('NOT_FOUND', PROJECT_FOLDER_CAUSES[cause!].message, { reason: 'notReachable', cause, folder: row.folder });
  }

  private async copyOut(row: MoveRow): Promise<void> {
    const projectId = row.project_id;
    const names = new Map<ProjectFilesDir, Set<string>>();
    const known = row.rebind === 1 ? this.s.db.all<{ rel: string; name: string }>('SELECT rel, file_name AS name FROM project_folder_files WHERE project_id = ?', projectId) : [];
    const previous = new Map(known.map((f) => [f.rel, f.name]));
    const lost = new Set(declaredLostFiles(this.s.db).map((f) => f.path));
    const takenIn = async (dir: ProjectFilesDir): Promise<Set<string>> => {
      let taken = names.get(dir);
      if (taken === undefined) {
        taken = new Set(((await this.access.ask(row, 'names', { dir: join(row.folder, PROJECT_FOLDER_DIRS[dir]) })) ?? []).map(nameKey));
        names.set(dir, taken);
      }
      return taken;
    };
    /** Copie le fichier de `rel` sous un nom libre du dossier ; `keep` note le nom avant la copie. */
    const place = async (rel: string, { dir, zone }: TrackedFile, wanted: string, keep: (name: string) => void): Promise<Content> => {
      const taken = await takenIn(dir);
      for (;;) {
        const name = freeName(wanted, taken);
        taken.add(nameKey(name));
        keep(name);
        this.access.requireOwned();
        try {
          const copied = await this.originals.lend(rel, (source) => this.access.ask(row, 'copyIn', { source, folder: row.folder, to: this.under(row, dir, name), zone }));
          if (copied === null) throw refuse('changing', 'Un document vient d’être déplacé ou effacé.');
          return copied;
        } catch (e) {
          if (codeOf(e) !== 'EEXIST') throw e;
        }
      }
    };

    for (let attempt = 1; ; attempt++) {
      const files = trackedFiles(this.s, projectId);
      const stamps = new Map<string, string | null>();
      await this.forgetVanished(row, new Set(files.map((f) => f.rel)));
      for (const file of files) {
        const now = await this.originals.content(file.rel);
        stamps.set(file.rel, now?.stamp ?? null);
        const planned = this.plan(projectId).find((f) => f.rel === file.rel);
        const latest = file.versions.at(-1)!;
        const wantedSha = now?.sha256 ?? latest.sha256;
        if (planned && planned.sha256 === wantedSha) {
          if (planned.state === 'bound') continue;
          const there = await this.contentIn(row, planned.dir, planned.file_name);
          if (there?.sha256 === wantedSha && planned.other === null) {
            if (planned.state !== 'copied') this.put(projectId, { ...planned, state: 'copied' });
            continue;
          }
        }
        if (planned) await this.dropCopy(row, planned);
        const old = previous.get(file.rel);
        const there = old === undefined ? null : await this.contentIn(row, file.dir, old);
        const entry: MoveFileRow = { rel: file.rel, dir: file.dir, file_name: old ?? file.wanted, sha256: wantedSha, state: 'planned', other: null, other_sha256: null };
        if (there !== null) {
          // Le dossier a déjà ce document : son fichier est gardé. Un autre contenu dans l'Espace de travail est gardé aussi, et dit.
          if (now !== null && now.sha256 !== there.sha256) await this.keepBoth(row, file, now, entry, (wanted, keep) => place(file.rel, file, wanted, keep));
          this.put(projectId, { ...entry, state: 'bound' });
          continue;
        }
        if ((now === null || file.of === 'attachment') && isUnproven(this.s.db, latest)) {
          // Son fichier n'est pas arrivé de l'équipe : celui d'ici, du même contenu, est peut-être celui d'un projet gardé pour soi.
          if (file.of === 'attachment' || row.team !== null) continue;
          throw awaitedRefusal(`Le fichier de ${file.label}`, awaitedState(this.s.db, latest.sha256, latest.by) ?? 'coming');
        }
        const from = now !== null ? file.rel : keptContentsOf(this.s.db)?.holds(latest.sha256) ? keptName(latest.sha256) : latest.rel;
        if (now === null && (await this.originals.content(from)) === null) {
          // Repris d'une copie du projet : ce fichier est introuvable dans le dossier, et son contenu est resté sur l'autre poste. Il est dit manquant.
          if (old !== undefined && lost.has(latest.rel)) {
            this.put(projectId, { ...entry, state: 'bound' });
            continue;
          }
          // Pièce jointe déjà perdue avant ce geste : elle reste dite indisponible, et n'empêche rien.
          if (file.of === 'attachment') continue;
          const awaited = awaitedState(this.s.db, latest.sha256, latest.by);
          // Dossier tenu à plusieurs : il y viendra, d'ici ou d'un collègue, une fois arrivé (`together.ts`).
          if (awaited !== null && row.team !== null) continue;
          throw awaited === null ? damaged(file) : awaitedRefusal(`Le fichier de ${file.label}`, awaited);
        }
        const copied = await place(from, file, file.wanted, (name) => this.put(projectId, Object.assign(entry, { file_name: name })));
        if (now === null && copied.sha256 !== latest.sha256) {
          await this.dropCopy(row, { ...entry, sha256: copied.sha256 });
          throw damaged(file);
        }
        // Enregistré entre la lecture et la copie : c'est le contenu copié qui compte, et l'original sera relu.
        if (now !== null) stamps.set(file.rel, copied.stamp);
        this.put(projectId, { ...entry, sha256: copied.sha256, state: 'copied' });
      }
      this.host.requireOpen();
      // Relevés juste avant la bascule, jamais pendant : un fichier enregistré entre les deux est mis de côté et montré ensuite (`tidy`).
      const latest = await this.originals.stamps([...stamps.keys()]);
      this.host.requireOpen();
      if (this.switchOver(row, stamps, (rel) => latest.get(rel) ?? null, () => this.arrive(row))) return;
      if (attempt >= ATTEMPTS) throw refuse('changing', 'Des documents changent pendant la copie. Fermez les logiciels qui s’en servent, puis réessayez.');
    }
  }

  /** Deux contenus pour un même document : une version déjà gardée est citée, tout autre contenu est copié à côté. */
  private async keepBoth({ project_id: projectId, team }: MoveRow, file: TrackedFile, now: Content, entry: MoveFileRow, place: (wanted: string, keep: (name: string) => void) => Promise<Content>): Promise<void> {
    const version = file.versions.find((v) => v.sha256 === now.sha256);
    if (version) {
      // Pièce jointe : l'original gardé n'est pas une « version » ; elle est seulement dite modifiée.
      // Dossier tenu à plusieurs : chacun arrive avec sa copie, plus ancienne ou plus récente. Rien n'est à comparer.
      if (file.of === 'document' && team === null) entry.other = `version:${version.version}`;
      return;
    }
    const ext = extname(file.wanted);
    const wanted = `${file.wanted.slice(0, file.wanted.length - ext.length)} (autre contenu)${ext}`;
    entry.other_sha256 = now.sha256;
    await place(wanted, (name) => this.put(projectId, Object.assign(entry, { other: `file:${name}` })));
  }

  private async copyBack(row: MoveRow): Promise<void> {
    const projectId = row.project_id;
    for (let attempt = 1; ; attempt++) {
      const files = trackedFiles(this.s, projectId).filter((f) => this.access.placeOf(f.rel) !== null);
      const stamps = new Map<string, string | null>();
      await this.forgetVanished(row, new Set(files.map((f) => f.rel)));
      const read = new Map<string, Content>();
      const missing: string[] = [];
      for (const file of files) {
        const now = await this.contentIn(row, file.dir, this.fileName(file.rel));
        if (now === null && !file.dormant) missing.push(file.label);
        else if (now !== null) read.set(file.rel, now);
      }
      if (missing.length > 0) throw refuse('fileMissing', `Des fichiers sont introuvables dans le dossier : ${listed(missing)}. Retrouvez-les d’abord.`, { missing });
      for (const file of files) {
        const now = read.get(file.rel);
        stamps.set(file.rel, now?.stamp ?? null);
        // Document supprimé ou archivé dont le fichier manque : il repartira de sa dernière version, s'il revient.
        if (now === undefined) continue;
        const present = await this.originals.content(file.rel);
        const entry: MoveFileRow = { rel: file.rel, dir: file.dir, file_name: this.fileName(file.rel), sha256: now.sha256, state: 'copied', other: null, other_sha256: null };
        if (present?.sha256 !== now.sha256) {
          if (present !== null) await this.setAside(projectId, file.rel);
          this.put(projectId, { ...entry, state: 'planned' });
          this.access.requireOwned();
          const copied = await this.receive(row, file.dir, entry.file_name, file.rel);
          if (copied === null) throw refuse('changing', 'Un document vient d’être déplacé ou effacé.');
          entry.sha256 = copied.sha256;
          stamps.set(file.rel, copied.stamp);
        }
        this.put(projectId, entry);
      }
      this.host.requireOpen();
      // Relevés juste avant la bascule, jamais pendant : un fichier enregistré entre les deux est repris ensuite (`follow`).
      const now = await this.access.ask(row, 'stamps', { paths: files.map((f) => this.access.placeOf(f.rel)!.path) });
      this.host.requireOpen();
      const latest = new Map(files.map((f, i) => [f.rel, now[i]!]));
      if (this.switchOver(row, stamps, (rel) => latest.get(rel) ?? null, () => this.leave(projectId))) return;
      if (attempt >= ATTEMPTS) throw refuse('changing', 'Des documents changent pendant la copie. Fermez les logiciels qui s’en servent, puis réessayez.');
    }
  }

  private fileName(rel: string): string {
    return this.s.db.get<{ name: string }>('SELECT file_name AS name FROM project_folder_files WHERE rel = ?', rel)!.name;
  }

  /* ------------------------------------------------------------------ Bascule */

  /** Bascule si la liste des fichiers et chaque original sont tels qu'ils ont été copiés ; sinon rien ne change. */
  private switchOver(row: MoveRow, stamps: ReadonlyMap<string, string | null>, stampNow: (rel: string) => string | null, apply: () => void): boolean {
    return this.s.tx(() => {
      const now = trackedFiles(this.s, row.project_id).filter((f) => row.direction === 'out' || this.access.placeOf(f.rel) !== null);
      if (now.length !== stamps.size || !now.every((f) => stamps.has(f.rel) && stampNow(f.rel) === stamps.get(f.rel))) return false;
      apply();
      this.s.db.run("UPDATE project_folder_moves SET step = 'switched' WHERE project_id = ?", row.project_id);
      return true;
    });
  }

  private arrive(row: MoveRow): void {
    const { db } = this.s;
    this.host.register(row);
    db.run('DELETE FROM project_folder_files WHERE project_id = ?', row.project_id);
    for (const f of this.plan(row.project_id)) {
      db.run('INSERT INTO project_folder_files (rel, project_id, dir, file_name, other) VALUES (?, ?, ?, ?, ?)', f.rel, row.project_id, f.dir, f.file_name, f.other);
    }
    db.run('DELETE FROM project_folder_traces WHERE project_id = ?', row.project_id);
    // Un autre dossier : les comptes rendus validés y seront tous écrits. Le même : ils y sont déjà.
    if (row.rebind === 0) db.run('DELETE FROM project_folder_minutes WHERE project_id = ?', row.project_id);
    this.drawings.forget(row.project_id);
  }

  /** Projet ramené : ce que l'application a écrit dans son dossier n'est plus suivi. */
  private forgetMade(projectId: string): void {
    this.s.db.run('DELETE FROM project_folder_minutes WHERE project_id = ?', projectId);
    this.drawings.forget(projectId);
  }

  private leave(projectId: string): void {
    this.s.db.run('DELETE FROM project_folder_files WHERE project_id = ?', projectId);
    this.s.db.run('DELETE FROM project_folders WHERE project_id = ?', projectId);
    this.host.trace(projectId, 'projectfolder.brought_back', 'Projet ramené dans l’Espace de travail');
  }

  /* ------------------------------------------------------------------ Rangement des anciens fichiers */

  /** Range les anciens fichiers après la bascule. Ce qui ne peut pas l'être (fichier tenu, dossier absent) reste noté : à reprendre. */
  async tidy(projectId: string): Promise<void> {
    const row = this.row(projectId);
    if (row?.step !== 'switched') return;
    this.asides.delete(projectId);
    const done = (rel: string) => this.s.db.run('DELETE FROM project_folder_move_files WHERE project_id = ? AND rel = ?', projectId, rel);
    if (row.direction === 'out') {
      for (const f of this.plan(projectId)) {
        try {
          const now = await this.originals.content(f.rel);
          const aside = now === null ? null : await this.setAside(projectId, f.rel);
          await this.access.write(() => {
            // Enregistré dans l'ancien fichier après la bascule (il était encore ouvert) : gardé, et montré.
            if (aside !== null && now!.sha256 !== f.sha256) this.s.db.run('UPDATE project_folder_files SET other = ? WHERE rel = ?', `aside:${aside}`, f.rel);
            done(f.rel);
          });
        } catch (e) {
          if (this.s.isClosed) throw e;
        }
      }
    } else if (row.team !== null) {
      // Dossier tenu à plusieurs : les fichiers, la fiche et les copies y restent, pour les autres.
      await this.access.write(() => this.s.db.run('DELETE FROM project_folder_move_files WHERE project_id = ?', projectId));
    } else {
      const minutes = this.s.db.all<PlacedFile>("SELECT 'minutes' AS dir, file_name, sha256 FROM project_folder_minutes WHERE project_id = ?", projectId);
      const drawings = this.drawings.placed(projectId);
      const clear = () => clearFolder(this.access, row, [...this.plan(projectId).map((f) => ({ dir: f.dir, file_name: f.file_name, sha256: f.sha256 })), ...minutes, ...drawings], true, true);
      const among = (files: readonly PlacedFile[], f: MoveFileRow) => files.some((k) => k.dir === f.dir && k.file_name === f.file_name);
      let cleared = await clear();
      // Enregistré dans le dossier juste après la bascule : ce contenu, le dernier, suit le document dans l'Espace de travail.
      if (cleared.edited.some((f) => !isRemade(f))) {
        for (const f of this.plan(projectId)) if (among(cleared.edited, f)) await this.follow(row, f);
        cleared = await clear();
      }
      if (cleared.cause !== null && mayComeBack(cleared.cause)) return;
      // Un compte rendu ou un dessin modifié à la main reste dans le dossier, sans rien retenir.
      const kept = [...cleared.again, ...cleared.edited.filter((f) => !isRemade(f))];
      await this.access.write(() => {
        for (const f of this.plan(projectId)) if (!among(kept, f)) done(f.rel);
      });
      if (kept.length > 0 || cleared.copiesLeft > 0) return;
    }
    await this.access.write(() => {
      if (this.plan(projectId).length > 0) return;
      this.s.db.run('DELETE FROM project_folder_moves WHERE project_id = ?', projectId);
      if (row.direction === 'back') this.forgetMade(projectId);
    });
  }

  /** Reprend dans l'Espace de travail un fichier modifié dans le dossier après la bascule, si la copie de l'Espace de travail n'a pas bougé. */
  private async follow(row: MoveRow, f: MoveFileRow): Promise<void> {
    const present = await this.originals.content(f.rel);
    if (present !== null && present.sha256 !== f.sha256) return;
    await this.refuseOpened([{ path: this.inFolder(row, f.dir, f.file_name), label: f.file_name }], row);
    const now = await this.contentIn(row, f.dir, f.file_name);
    if (now === null) return;
    if (present !== null) await this.setAside(row.project_id, f.rel);
    this.access.requireOwned();
    const copied = await this.receive(row, f.dir, f.file_name, f.rel);
    if (copied !== null) await this.access.write(() => this.s.db.run('UPDATE project_folder_move_files SET sha256 = ? WHERE project_id = ? AND rel = ?', copied.sha256, row.project_id, f.rel));
  }

  private receive(row: MoveRow, dir: ProjectFilesDir, name: string, rel: string): Promise<Content | null> {
    return this.originals.receive((gesture, args) => this.access.ask(row, gesture, args), this.under(row, dir, name), rel);
  }

  /** Met un fichier de l'Espace de travail de côté ; rend sa nouvelle place, relative à l'Espace de travail. */
  private async setAside(projectId: string, rel: string): Promise<string> {
    const { directory } = this.s.info;
    const folder = this.asides.get(projectId) ?? newSetAsideFolder(directory, new Date(this.s.now()));
    if (folder === null) throw new PosError('INTERNAL', 'Le dossier « fichiers-mis-de-cote » de l’Espace de travail ne peut pas être créé.');
    this.asides.set(projectId, folder);
    const aside = `${SET_ASIDE_DIR}/${folder}/${rel}`;
    await this.access.write(() => this.s.db.run('INSERT OR REPLACE INTO project_folder_asides (path, project_id, rel) VALUES (?, ?, ?)', aside, projectId, rel));
    await this.originals.setAside(rel, join(directory, ...aside.split('/')));
    return aside;
  }

  /* ------------------------------------------------------------------ Annulation */

  /** Retire une copie que ce geste a faite, si elle est restée telle quelle. Un fichier déjà présent avant lui n'est jamais touché. */
  private async dropCopy(row: MoveRow, f: MoveFileRow): Promise<void> {
    const remove = async (name: string, sha256: string) => {
      this.access.requireOwned();
      const file = this.under(row, f.dir, name);
      const now = await this.access.ask(row, 'content', file);
      if (now?.sha256 === sha256) await this.access.ask(row, 'remove', { file, stamp: now.stamp });
    };
    if (row.direction === 'back') {
      this.access.requireOwned();
      await this.originals.remove(f.rel, f.sha256);
    } else {
      if (f.state !== 'bound' && f.other === null) await remove(f.file_name, f.sha256);
      if (f.other?.startsWith('file:') && f.other_sha256 !== null) await remove(f.other.slice('file:'.length), f.other_sha256);
    }
    await this.access.write(() => this.s.db.run('DELETE FROM project_folder_move_files WHERE project_id = ? AND rel = ?', row.project_id, f.rel));
  }

  /** Fichier prévu dont le document a été effacé pendant le déplacement. */
  private async forgetVanished(row: MoveRow, present: ReadonlySet<string>): Promise<void> {
    for (const f of this.plan(row.project_id)) if (!present.has(f.rel)) await this.dropCopy(row, f);
  }

  /**
   * Annule un déplacement qui n'a pas basculé : les copies sont retirées, rien d'autre. Dossier injoignable : l'annulation se fait quand
   * même, et la phrase rendue le dit. Après la bascule : cesse seulement de vouloir ranger les anciens fichiers.
   */
  async cancel(projectId: string): Promise<string | null> {
    const row = this.row(projectId);
    if (row === null) throw new PosError('NOT_FOUND', 'Aucun déplacement n’est commencé pour ce projet.');
    let told: string | null = null;
    if (row.step === 'copying') {
      try {
        if (row.direction === 'out') await this.requireFolder(row, false);
        // Dossier d'un collègue, ou qu'un collègue a repris depuis : il se sert peut-être déjà de ces copies.
        const theirs = row.direction === 'out' && row.team !== null && (row.rebind === 1 || (await this.access.contact(row, false, true)) === 'otherFolder');
        if (!theirs) for (const f of this.plan(projectId)) await this.dropCopy(row, f);
        if (!theirs && row.direction === 'out' && row.rebind === 0) await clearFolder(this.access, row, [], true);
      } catch (e) {
        if (this.s.isClosed) throw e;
        told = 'Des copies n’ont pas pu être retirées du dossier. Vous pouvez les effacer vous-même.';
      }
    }
    await this.access.write(() => {
      this.s.db.run('DELETE FROM project_folder_moves WHERE project_id = ?', projectId);
      if (row.step === 'switched' && row.direction === 'back') this.forgetMade(projectId);
    });
    return told;
  }
}
