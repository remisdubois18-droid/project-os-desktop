/**
 * Passage au chiffré des fichiers gardés avant D-500, ou posés en clair par une restauration : versions des documents, modèles, fichiers
 * d'origine, contenus joints, sons des réunions, fichiers importés. En arrière-plan après l'ouverture, un contenu à la fois. Aucun avancement n'est noté : un fichier est lu dans le
 * magasin, sinon à sa place d'avant ; arrêté n'importe quand, le passage reprend à l'ouverture suivante.
 *
 * Rien n'est touché dans un dossier commun ni dans celui d'un projet. Un fichier que la base ne cite pas, ou dont le contenu n'est pas celui
 * qu'elle a noté, reste à sa place.
 */
import { rmdirSync } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { SHA256_HEX } from '../../core/contracts/capture';
import { logTech, systemCodeOf } from '../app/tech-log';
import type { Db } from '../db/sqlite';
import { asideContents } from './aside-events';
import { documentContents, stationContents } from './document-contents';
import { fileChecksFinished, forgetRepaired } from './file-checks';
import { DOCUMENTS_FILES_PREFIX, insideWorkspace } from './integrity';
import { keptContentsOf, keptName } from './kept-contents';
import type { WorkspaceSession } from './session';
import { contentUse } from './stored-contents';

/** Attente avant de commencer, entre deux contenus, avant de redemander si l'application est au repos, et avant chaque nouvel essai (ms). */
export const SEAL_PACE = { startMs: 3_000, betweenMs: 15, busyMs: 200, retryMs: [5_000, 60_000] };
/** Refus qui vaut pour tous les fichiers : le passage s'arrête. Tout autre ne concerne que le sien (antivirus, secteur illisible). */
const FOR_ALL = new Set(['ENOSPC', 'EDQUOT', 'EROFS', 'WORKSPACE_LOCKED', 'WORKSPACE_NOT_OPEN']);

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms).unref();
  });

/** Dossiers dont le passage range les fichiers, et combien de leurs niveaux il laisse, même vides : jamais celui du document, où Word écrit. */
const CLEAR_FOLDERS: readonly (readonly [prefix: string, kept: number])[] = [
  [DOCUMENTS_FILES_PREFIX, 3],
  ['files/recordings/', 2],
  ['files/imports/', 2],
];
const folderOf = (rel: string) => CLEAR_FOLDERS.find(([prefix]) => rel.startsWith(prefix));

/** Places, dans l'Espace de travail, où un contenu que la base cite a pu rester en clair. */
function possiblePlaces(db: Db): Map<string, Set<string>> {
  const places = new Map<string, Set<string>>();
  const add = (sha256: string, rel: string) => {
    if (SHA256_HEX.test(sha256)) places.set(sha256, (places.get(sha256) ?? new Set()).add(rel));
  };
  for (const { rel, sha256 } of [...documentContents(db), ...stationContents(db), ...asideContents(db)]) if (folderOf(rel)) add(sha256, rel);
  // Gardé en cas de désaccord entre la table et une autre colonne : chiffré comme les autres.
  for (const sha256 of keptContentsOf(db)!.clearNames()) if (contentUse(db, sha256) !== 'free') add(sha256, keptName(sha256));
  return places;
}

const isFile = (path: string) => lstat(path).then((st) => st.isFile(), () => false);

export class ExistingFilesSeal {
  private stopped = false;
  readonly finished: Promise<void>;

  /** `isCalm` : aucun appel de l'écran, aucune sauvegarde ni aucun autre travail n'est en cours, donc personne ne lit un de ces fichiers. */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly isCalm: () => Promise<boolean>,
  ) {
    this.finished = this.run().catch((e: unknown) => {
      // Disque plein, dossier retiré, Espace de travail repris ailleurs : les fichiers restent lisibles à leur place, jusqu'à l'ouverture suivante.
      if (!this.over) logTech({ code: 'FILES_NOT_SEALED', systemCode: systemCodeOf(e) });
    });
  }

  stop(): void {
    this.stopped = true;
  }

  private get over(): boolean {
    return this.stopped || this.s.isClosed;
  }

  private async run(): Promise<void> {
    await pause(SEAL_PACE.startMs);
    // Le contrôle de fond lit les mêmes fichiers : retirés sous ses yeux, ils passeraient pour perdus.
    if (!this.over) await fileChecksFinished(this.s.db);
    if (this.over || keptContentsOf(this.s.db) === null) return;
    const counts = { sealed: 0, left: 0 };
    try {
      await this.sealAll([...possiblePlaces(this.s.db)], counts);
    } finally {
      // Même arrêté par un disque plein : ce qui est chiffré l'est.
      if (counts.sealed > 0 && !this.over) await this.note(counts);
    }
  }

  /** Tient `counts` à jour : fichiers en clair retirés, contenus qu'il reste à chiffrer. */
  private async sealAll(contents: [sha256: string, rels: Set<string>][], counts: { sealed: number; left: number }): Promise<void> {
    let left = contents;
    let refused: unknown = null;
    for (const waitMs of [0, ...SEAL_PACE.retryMs]) {
      if (left.length === 0) return;
      await pause(waitMs);
      const again: typeof left = [];
      for (const [i, [sha256, rels]] of left.entries()) {
        if (this.over) return;
        counts.left = again.length + left.length - i;
        try {
          const { removed, held } = await this.seal(sha256, rels);
          counts.sealed += removed;
          if (held > 0) again.push([sha256, rels]);
        } catch (e) {
          if (this.over || FOR_ALL.has(systemCodeOf(e) ?? '')) throw e;
          refused = e;
          again.push([sha256, rels]);
        }
      }
      left = again;
      counts.left = left.length;
    }
    if (left.length > 0) logTech({ code: 'FILES_NOT_SEALED', count: left.length, systemCode: systemCodeOf(refused) });
  }

  /** Chiffre un contenu ; rend le nombre de fichiers en clair retirés, et de ceux qu'un autre programme retient. */
  private async seal(sha256: string, rels: ReadonlySet<string>): Promise<{ removed: number; held: number }> {
    const { directory } = this.s.info;
    const present = new Map<string, string>();
    for (const rel of rels) {
      const path = insideWorkspace(directory, rel);
      if (await isFile(path)) present.set(path, rel);
    }
    if (present.size === 0 || this.over) return { removed: 0, held: 0 };
    const { removed, held } = await keptContentsOf(this.s.db)!.sealExisting(
      sha256,
      [...present.keys()],
      (gesture) =>
        this.atCalm(sha256, () => {
          for (const path of gesture().removed) this.tidy(present.get(path)!);
          forgetRepaired(this.s.db, directory, sha256);
        }),
      () => this.over,
    );
    await pause(SEAL_PACE.betweenMs);
    return { removed: removed.length, held: held.length };
  }

  /** Mène `gesture` d'un trait, une fois l'application au repos ; faux si l'Espace de travail se ferme ou si plus rien ne cite ce contenu. */
  private async atCalm(sha256: string | null, gesture: () => void): Promise<boolean> {
    for (;;) {
      const calm = await this.isCalm();
      if (this.over) return false;
      if (calm && !this.s.inBatch && !this.s.db.inTransaction) break;
      await pause(SEAL_PACE.busyMs);
    }
    if (sha256 !== null && contentUse(this.s.db, sha256) === 'free') return false;
    this.s.requireLockOwned();
    gesture();
    return true;
  }

  /** Retire les dossiers que le passage vient de vider. */
  private tidy(rel: string): void {
    const kept = folderOf(rel)?.[1] ?? Number.POSITIVE_INFINITY;
    for (let dir = rel.split('/').slice(0, -1); dir.length > kept; dir = dir.slice(0, -1)) {
      try {
        rmdirSync(insideWorkspace(this.s.info.directory, dir.join('/')));
      } catch {
        return; // pas vide, ou retenu
      }
    }
  }

  private async note({ sealed: count, left }: { sealed: number; left: number }): Promise<void> {
    const many = count > 1 ? 's' : '';
    const rest = left === 0 ? '' : ` ; ${left} le ${left > 1 ? 'seront' : 'sera'} à une ouverture suivante`;
    await this.atCalm(null, () =>
      this.s.tx(() =>
        this.s.record({
          projectId: null,
          entityKind: 'workspace',
          entityId: this.s.info.id,
          action: 'files_sealed',
          data: { count, left, summary: `${count} ancien${many} fichier${many} gardé${many} par l’application chiffré${many} depuis cette ouverture${rest}` },
        }),
      ),
    );
  }
}
