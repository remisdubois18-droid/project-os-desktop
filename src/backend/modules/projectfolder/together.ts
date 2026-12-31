/**
 * Dossier d'un projet tenu par plusieurs ordinateurs d'une équipe (D-538). Chacun a sa base ; le dossier est le même. Le nom d'un fichier du
 * dossier ne voyage pas : chaque ordinateur rattache lui-même ce que les autres y ont rangé.
 *
 * - Tout ordinateur rattache les fichiers des documents et des pièces qu'il apprend, et note de quelle version part chaque copie.
 * - Un seul, celui que la fiche nomme, écrit ce que personne n'a rangé (document créé par un collègue sans le dossier) et remet à jour une copie
 *   dépassée. Il attend un peu : l'auteur est peut-être en train de le faire. À plusieurs, chacun ajouterait son « (2) ».
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { basename, dirname, join } from 'node:path';
import { markerTeam, type ProjectFolderMarker } from '../../../core/contracts/project-folder';
import { inBackground } from '../../shared/call-place';
import { isUnproven } from '../../workspace/awaited-contents';
import { keptContentsOf, keptName } from '../../workspace/kept-contents';
import { folderSourcesOf } from '../../workspace/project-folders';
import { teamOfProject } from '../../workspace/shared-projects';
import { blocksReading, type FolderAccess, type FolderRow } from './access';
import { bindFiles } from './bind';
import { editorLocksOf, nameKey } from './names';
import { Originals } from './originals';
import { trackedFiles, type TrackedFile } from './tracked';
import { pushTo } from '../../../core/domain/grouping';

/** Durées ; les essais les raccourcissent. */
export const TOGETHER_TIMES = {
  /** Après un changement du projet. */
  soonMs: 1_500,
  /** Avant que l'ordinateur qui tient le dossier y range le fichier d'un autre. */
  placeAfterMs: 3 * 60_000,
  /** Les mêmes fichiers introuvables ne sont pas cherchés plus souvent, même quand la personne ouvre des documents. */
  againMs: 5_000,
};

/** Ce qu'un passage appelle lui-même n'attend pas la fin de ce passage. */
const inRound = new AsyncLocalStorage<true>();

export interface TogetherHost {
  /** Un geste de la personne est en cours sur ce projet, ou un déplacement est commencé. */
  isBusy(projectId: string): boolean;
  /** Réécrit la fiche du dossier, pour qu'elle nomme l'équipe. */
  nameTeam(row: FolderRow): Promise<ProjectFolderMarker>;
}

export class FolderTogether {
  private readonly originals: Originals;
  /** `whole` : le passage entier ; `bound` : les fichiers des collègues sont rattachés, le reste ne concerne pas qui attend. */
  private readonly running = new Map<string, { whole: Promise<void>; bound: Promise<void> }>();
  private readonly timers = new Map<string, { at: number; handle: NodeJS.Timeout }>();
  /** Fichiers cherchés sans succès : lesquels, quand, et depuis quand chacun manque. */
  private readonly missed = new Map<string, { rels: string; at: number }>();
  private readonly since = new Map<string, number>();

  constructor(
    private readonly access: FolderAccess,
    private readonly host: TogetherHost,
  ) {
    this.originals = new Originals(access);
  }

  private get s() {
    return this.access.s;
  }

  /** Ce projet a son dossier et il est partagé : ce qui change peut concerner le dossier. */
  private concerns(projectId: string): FolderRow | null {
    const row = this.access.row(projectId);
    return row !== null && teamOfProject(this.s.db, projectId) !== null ? row : null;
  }

  soon(projectId: string, ms = TOGETHER_TIMES.soonMs): void {
    if (this.s.isClosed || this.concerns(projectId) === null) return;
    const at = Date.now() + ms;
    const before = this.timers.get(projectId);
    if (before !== undefined && before.at <= at) return;
    clearTimeout(before?.handle);
    const handle = inBackground(() => setTimeout(() => {
      this.timers.delete(projectId);
      void this.settle(projectId).catch(() => undefined);
    }, ms));
    handle.unref();
    this.timers.set(projectId, { at, handle });
  }

  /**
   * Avant d'ouvrir ou d'écrire un document : un collègue l'a peut-être déjà rangé. Rien à chercher, rien n'attend. Dans une opération en plusieurs étapes
   * non plus : un passage attend, pour écrire, qu'elle soit finie.
   */
  beforeUse(projectId: string): Promise<void> | null {
    if (inRound.getStore() || this.s.inBatch || this.concerns(projectId) === null || this.host.isBusy(projectId)) return null;
    const rels = this.unbound(projectId).map((f) => f.rel).join('\n');
    if (rels === '') return null;
    const before = this.missed.get(projectId);
    if (before?.rels === rels && Date.now() - before.at < TOGETHER_TIMES.againMs) return null;
    void this.settle(projectId).catch(() => undefined);
    const bound = this.running.get(projectId)?.bound ?? null;
    // Une opération commencée pendant l'attente retient le passage : elle ne doit pas l'attendre à son tour.
    return bound === null ? null : Promise.race([bound, this.batchStarted(bound)]);
  }
  private async batchStarted(bound: Promise<void>): Promise<void> {
    let over = false;
    void bound.finally(() => (over = true));
    while (!over && !this.s.isClosed && !this.s.inBatch) await new Promise((done) => setTimeout(done, 50));
  }

  /** Un geste de la personne attend la fin de ce qui est en cours. */
  finished(projectId: string): Promise<void> {
    return this.running.get(projectId)?.whole.catch(() => undefined) ?? Promise.resolve();
  }

  dispose(): void {
    for (const { handle } of this.timers.values()) clearTimeout(handle);
    this.timers.clear();
  }

  settle(projectId: string): Promise<void> {
    const before = this.running.get(projectId);
    if (before !== undefined) return before.whole;
    let told: () => void = () => undefined;
    const bound = new Promise<void>((done) => (told = done));
    const whole = inRound.run(true, () => this.round(projectId, told)).finally(() => {
      told();
      this.running.delete(projectId);
    });
    this.running.set(projectId, { whole, bound });
    return whole;
  }

  private unbound(projectId: string): TrackedFile[] {
    return trackedFiles(this.s, projectId).filter((f) => !f.dormant && this.access.placeOf(f.rel) === null);
  }

  /** Le geste n'a plus lieu d'être : dossier changé, geste de la personne commencé, Espace de travail repris ailleurs. */
  private gone(row: FolderRow): boolean {
    return this.s.isClosed || this.s.lockLost || this.host.isBusy(row.project_id) || this.access.row(row.project_id)?.folder !== row.folder;
  }

  private async round(projectId: string, bound: () => void): Promise<void> {
    while (!this.s.isClosed && this.s.inBatch) await new Promise((done) => setTimeout(done, 100));
    let row = this.concerns(projectId);
    if (row === null || this.gone(row) || blocksReading(await this.access.probe(row, false)) || this.gone(row)) return;
    // Le contrôle a pu apprendre qu'un collègue se charge de la copie du projet.
    row = this.access.row(projectId)!;
    if (teamOfProject(this.s.db, projectId) === null) return;
    await this.name(row);
    const left = await this.bind(row);
    bound();
    if (this.gone(row)) return;
    const later = row.kept === 1 ? await this.placeLeft(row, left) : null;
    if (this.gone(row)) return;
    await folderSourcesOf(this.s.db).followCopies?.(projectId, row.kept === 1);
    if (later !== null) this.soon(projectId, later);
  }

  /** La fiche nomme l'équipe : les collègues peuvent se rattacher au dossier. */
  private async name(row: FolderRow): Promise<void> {
    if (row.kept !== 1 || row.team === teamOfProject(this.s.db, row.project_id)) return;
    const named = markerTeam(await this.host.nameTeam(row));
    await this.access.write(() => this.s.db.run('UPDATE project_folders SET team = ? WHERE project_id = ? AND folder_id = ?', named, row.project_id, row.folder_id));
  }
  /** Les fichiers viennent d'être rangés dans le dossier choisi. Un refus n'annule rien : le passage suivant recommence. */
  async openToTeam(projectId: string): Promise<void> {
    const row = this.s.isClosed ? null : this.concerns(projectId);
    if (row !== null) await this.name(row).catch(() => undefined);
  }

  /** Rattache les fichiers déjà dans le dossier ; rend ceux qui n'y sont pas. */
  private async bind(row: FolderRow): Promise<TrackedFile[]> {
    const projectId = row.project_id;
    const wanted = this.unbound(projectId);
    if (wanted.length === 0) {
      this.missed.delete(projectId);
      return [];
    }
    const rels = new Set(wanted.map((f) => f.rel));
    const known = new Map(this.s.db.all<{ rel: string; name: string }>('SELECT rel, file_name AS name FROM project_folder_files WHERE project_id = ?', projectId).map((f) => [f.rel, f.name]));
    const bound = (await bindFiles((name, args) => this.access.ask(row, name, args), row.folder, trackedFiles(this.s, projectId), known)).filter((f) => f.found && rels.has(f.rel));
    if (this.gone(row)) return [];
    if (bound.length > 0) {
      await this.access.write(() => {
        if (this.gone(row)) return;
        const taken = new Set(this.s.db.all<{ dir: string; name: string }>('SELECT dir, file_name AS name FROM project_folder_files WHERE project_id = ?', projectId).map((f) => `${f.dir}/${nameKey(f.name)}`));
        for (const f of bound) {
          if (this.access.placeOf(f.rel) !== null || taken.has(`${f.dir}/${nameKey(f.name)}`)) continue;
          this.s.db.run('INSERT INTO project_folder_files (rel, project_id, dir, file_name) VALUES (?, ?, ?, ?)', f.rel, projectId, f.dir, f.name);
          // Les écrans ouverts relisent l'état du document.
          this.s.notify({ entityKind: 'document', entityId: trackedId(wanted, f.rel), projectId, action: 'updated' });
        }
      });
    }
    const left = this.unbound(projectId);
    this.missed.set(projectId, { rels: left.map((f) => f.rel).join('\n'), at: Date.now() });
    return left;
  }

  /** Range dans le dossier ce que personne n'y a mis. Rend le temps à attendre avant d'y revenir ; `null` : rien n'attend. */
  private async placeLeft(row: FolderRow, left: readonly TrackedFile[]): Promise<number | null> {
    let later: number | null = null;
    const now = Date.now();
    const rels = new Set(left.map((f) => f.rel));
    for (const f of left) {
      const since = this.since.get(f.rel) ?? now;
      this.since.set(f.rel, since);
      const wait = since + TOGETHER_TIMES.placeAfterMs - now;
      if (wait > 0) {
        later = Math.min(later ?? wait, wait);
        continue;
      }
      if (this.gone(row) || (await this.place(row, f))) rels.delete(f.rel);
    }
    for (const rel of this.since.keys()) if (!rels.has(rel) && this.access.placeOf(rel) !== null) this.since.delete(rel);
    return later;
  }

  /** Faux : son contenu n'est pas encore arrivé ici, ou n'est pas prouvé. */
  private async place(row: FolderRow, f: TrackedFile): Promise<boolean> {
    const latest = f.versions.at(-1)!;
    if (isUnproven(this.s.db, latest)) return false;
    const from = keptContentsOf(this.s.db)?.holds(latest.sha256) ? keptName(latest.sha256) : latest.rel;
    const content = await this.originals.content(from).catch(() => null);
    if (content?.sha256 !== latest.sha256) return false;
    let placed: { commit(): void; undo(): Promise<void> } | null = null;
    await this.originals.lend(from, async (source) => {
      placed = await this.access.placeIn(row.project_id, f.dir, { rel: f.rel, wanted: f.wanted, source, sha256: latest.sha256, zone: f.zone });
      return content;
    });
    const done = placed as { commit(): void; undo(): Promise<void> } | null;
    if (done === null) return false;
    try {
      await this.access.write(() => {
        if (this.access.placeOf(f.rel) !== null) throw new Error('Ce fichier vient d’être rattaché.');
        done.commit();
      });
      return true;
    } catch (e) {
      await done.undo();
      throw e;
    }
  }

  /* ------------------------------------------------------------------ Ouvert dans un autre logiciel */

  /** Documents du dossier ouverts dans Word, Excel ou LibreOffice, ici ou ailleurs, d'après les fichiers que ces logiciels posent à côté. */
  async openedIn(projectId: string): Promise<OpenedFile[]> {
    const row = this.concerns(projectId);
    if (row === null || blocksReading(await this.access.probe(row, false)) || this.s.isClosed) return [];
    const byDir = new Map<string, { id: string; name: string }[]>();
    for (const f of trackedFiles(this.s, projectId)) {
      const place = f.of === 'document' ? this.access.placeOf(f.rel) : null;
      if (place === null) continue;
      const dir = dirname(place.path);
      pushTo(byDir, dir, { id: f.id, name: basename(place.path) });
    }
    const out: OpenedFile[] = [];
    for (const [dir, files] of byDir) {
      const names = new Map(((await this.access.ask(row, 'names', { dir })) ?? []).map((n) => [nameKey(n), n]));
      for (const f of files) {
        const lock = editorLocksOf(f.name).map((key) => names.get(key)).find((n) => n !== undefined);
        if (lock === undefined) continue;
        const bytes = await this.access.ask(row, 'readSmallFile', { path: join(dir, lock), max: LOCK_MAX_BYTES }).catch(() => null);
        out.push({ documentId: f.id, by: bytes instanceof Uint8Array ? lockOwner(lock, bytes) : null });
      }
    }
    return out;
  }
}

export interface OpenedFile {
  documentId: string;
  /** Nom de la personne, tel que le logiciel l'a écrit ; `null` : il ne le dit pas. */
  by: string | null;
}

const LOCK_MAX_BYTES = 4 * 1024;
const NAME_MAX = 80;
const trackedId = (files: readonly TrackedFile[], rel: string): string => files.find((f) => f.rel === rel)!.id;

/**
 * Nom écrit par le logiciel qui tient le document. LibreOffice : « nom,compte,ordinateur,date,profil; ». Office : longueur du nom sur un octet, puis le
 * nom sur 54 octets, puis le même en UTF-16 après sa longueur. Ces fichiers se modifient à la main : jamais plus qu'un nom à montrer.
 */
export function lockOwner(fileName: string, bytes: Uint8Array): string | null {
  const data = Buffer.from(bytes);
  let name: string;
  if (fileName.startsWith('.~lock.')) {
    const [person, account] = data.toString('utf8').split(',');
    // Le nom est vide tant que la personne ne l'a pas réglé.
    name = person?.trim() || account || '';
  } else {
    const wide = data.length >= 57 ? data.readUInt16LE(55) : 0;
    const long = wide > 0 && wide <= 52 && data.length >= 57 + 2 * wide;
    name = long ? data.toString('utf16le', 57, 57 + 2 * wide) : data.toString('latin1', 1, 1 + Math.min(data[0] ?? 0, 53));
  }
  const clean = name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, NAME_MAX);
  return clean === '' ? null : clean;
}
