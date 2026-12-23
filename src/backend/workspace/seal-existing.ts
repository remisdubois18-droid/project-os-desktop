/**
 * Passage au chiffré des fichiers gardés avant D-500, ou posés en clair par une restauration : versions des documents, modèles, fichiers
 * d'origine, contenus joints. En arrière-plan après l'ouverture, un contenu à la fois. Aucun avancement n'est noté : un fichier est lu dans le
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
import { documentContents } from './document-contents';
import { fileChecksFinished } from './file-checks';
import { DOCUMENTS_FILES_PREFIX, insideWorkspace } from './integrity';
import { keptContentsOf, keptName } from './kept-contents';
import type { WorkspaceSession } from './session';
import { contentUse } from './stored-contents';

/** Attente avant de commencer, entre deux contenus, et avant de redemander si l'application est au repos (ms). */
export const SEAL_PACE = { startMs: 3_000, betweenMs: 15, busyMs: 200 };

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms).unref();
  });

/** Places, dans l'Espace de travail, où un contenu que la base cite a pu rester en clair. */
function possiblePlaces(db: Db): Map<string, Set<string>> {
  const places = new Map<string, Set<string>>();
  const add = (sha256: string, rel: string) => {
    if (SHA256_HEX.test(sha256)) places.set(sha256, (places.get(sha256) ?? new Set()).add(rel));
  };
  for (const { rel, sha256 } of [...documentContents(db), ...asideContents(db)]) if (rel.startsWith(DOCUMENTS_FILES_PREFIX)) add(sha256, rel);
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
    let sealed = 0;
    for (const [sha256, rels] of possiblePlaces(this.s.db)) {
      const present: { rel: string; path: string }[] = [];
      for (const rel of rels) {
        const path = insideWorkspace(this.s.info.directory, rel);
        if (await isFile(path)) present.push({ rel, path });
      }
      if (this.over) return;
      if (present.length === 0) continue;
      const removed = await keptContentsOf(this.s.db)!.sealExisting(sha256, present.map((p) => p.path), (gesture) =>
        this.atCalm(sha256, () => {
          gesture();
          for (const { rel } of present) this.tidy(rel);
        }),
      );
      sealed += removed;
      if (this.over) return;
      await pause(SEAL_PACE.betweenMs);
    }
    if (sealed > 0) await this.note(sealed);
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

  /** Retire les dossiers que le passage vient de vider, jamais celui du document, où Word écrit. */
  private tidy(rel: string): void {
    for (let dir = rel.split('/').slice(0, -1); rel.startsWith(DOCUMENTS_FILES_PREFIX) && dir.length > 3; dir = dir.slice(0, -1)) {
      try {
        rmdirSync(insideWorkspace(this.s.info.directory, dir.join('/')));
      } catch {
        return; // pas vide, ou retenu
      }
    }
  }

  private async note(count: number): Promise<void> {
    await this.atCalm(null, () =>
      this.s.tx(() =>
        this.s.record({
          projectId: null,
          entityKind: 'workspace',
          entityId: this.s.info.id,
          action: 'files_sealed',
          data: { count, summary: count > 1 ? `${count} anciens fichiers gardés par l’application sont maintenant chiffrés` : 'Un ancien fichier gardé par l’application est maintenant chiffré' },
        }),
      ),
    );
  }
}
