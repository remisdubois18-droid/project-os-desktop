/**
 * Service des pièces jointes d'une carte (D2B, UC-37, UC-42). Modèle : les pièces jointes des réunions (deux formes d'une même
 * méthode, fichiers par code de contrôle). Toute écriture : transaction, une ligne au Journal par geste (genre `card_file`,
 * rattachée à la carte, résumé en français sans chemin du poste), identifiant créé par `session.newEntityId()` (imposé au rejeu).
 *
 * **Le chemin est dérivé à chaque emploi** (`files/cards/<carte>/<pièce>-<nom>`), jamais lu tel quel d'une ligne : une ligne
 * reçue d'un autre poste peut déjà être empoisonnée. Une ligne dont le chemin n'est pas celui attendu est « inaccessible » en
 * lecture et refusée en retrait ; aucun chemin hostile n'est jamais rendu, ouvert ni supprimé.
 *
 * Règles de rejeu. **Toujours** : la carte existe, n'est pas supprimée, le projet est modifiable, la forme des identifiants, le
 * projet de la référence. **À l'origine et au point seulement** (jamais au rejeu d'une opération reçue du point, qui l'a déjà
 * acceptée) : le nombre de pièces, la taille, le programme.
 */
import { existsSync, lstatSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import type { CardFile, CardFileCounts, CardFileList } from '../../../core/contracts/api/cardfiles';
import { PosError } from '../../../core/contracts/errors';
import type { Item, Project } from '../../../core/contracts/entities';
import {
  CARD_FILE_CARD_DELETED_MESSAGE,
  CARD_FILE_DOCUMENT_MESSAGE,
  CARD_FILE_INVALID_MESSAGE,
  CARD_FILE_LINK_MESSAGE,
  CARD_FILE_MAX_BYTES,
  CARD_FILE_MAX_PER_ITEM,
  CARD_FILE_MEETING_MESSAGE,
  CARD_FILE_NOT_A_FILE_MESSAGE,
  CARD_FILE_NOT_FOUND_MESSAGE,
  cardFileLimitMessage,
  cardFileName,
  cardFileTooBigMessage,
  isAttachable,
} from '../../../core/domain/card-notes';
import { PROGRAM_IMPORT_REFUSAL } from '../../../core/documents/program-files';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import { removeQuietly } from '../../util/files';
import { assertPathId, copyFailureReason, fileStateOf, ioCode } from '../../util/managed-file';
import type { FilesPort } from '../types';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  item_id: string;
  project_id: string;
  file_name: string;
  relative_path: string;
  size: number;
  sha256: string;
  added_at: string;
  added_by: string;
}

/** Paramètres de l'appel capturable qui écrit la ligne (forme transportée). */
export interface CardFileRefCall {
  itemId: string;
  fileRef: FileRef;
  projectId: string;
}

/** Refus du contenu absent du magasin de ce poste — le seul message d'un refus par empreinte (présent ou non : même texte). */
const CARD_FILE_CONTENT_ABSENT_MESSAGE = 'Le contenu de la pièce jointe n’est pas sur ce poste : ajoutez le fichier depuis la carte.';

export class CardFileService {
  constructor(private readonly s: WorkspaceSession) {}

  private deps: { files: FilesPort; call: (params: CardFileRefCall) => Promise<CardFileList> } | null = null;
  attachDeps(deps: NonNullable<CardFileService['deps']>): void {
    this.deps = deps;
  }

  /**
   * Marques de dépôt (SD-CONTENUS-EMPREINTE, CH-299). La forme `fileRef` lit le magasin de ce poste **par empreinte**, sans
   * décision d'accès sur le contenu : à l'origine, en espace d'équipe, elle n'est donc acceptée que pour un contenu que
   * l'appel `sourcePath` **en cours** de ce service vient d'y déposer. Clé : carte, empreinte, taille. Marque posée juste
   * avant le rappel hors opération, **consommée** par la forme `fileRef`, et bornée dans le `finally` de l'appel `sourcePath`
   * (aucune marque ne survit aux appels en cours). Mémoire seule (une instance par session, la même pour l'appel et son
   * rappel) : jamais un paramètre, jamais en base ni sur disque, jamais lue au rejeu. Deux compteurs plutôt qu'un ensemble :
   * deux ajouts simultanés du même fichier sur la même carte ont chacun leur marque, et la fin de l'un ne retire pas celle de l'autre.
   */
  private readonly staged = new Map<string, { calls: number; marks: number }>();
  private static stagedKey(targetId: string, ref: { sha256: string; size: number }): string {
    return `${targetId}\n${ref.sha256}\n${ref.size}`;
  }
  private markStaged(key: string): void {
    const e = this.staged.get(key) ?? { calls: 0, marks: 0 };
    this.staged.set(key, { calls: e.calls + 1, marks: e.marks + 1 });
  }
  private takeStaged(key: string): boolean {
    const e = this.staged.get(key);
    if (!e || e.marks <= 0) return false;
    e.marks -= 1;
    return true;
  }
  private endStaged(key: string): void {
    const e = this.staged.get(key);
    if (!e) return;
    e.calls -= 1;
    e.marks = Math.min(e.marks, e.calls);
    if (e.calls <= 0) this.staged.delete(key);
  }

  /**
   * Espace d'équipe (`access_settings.team`, lecture seule) : en espace individuel, la marque de dépôt n'est pas exigée.
   * **Fermé en cas d'erreur** : un réglage illisible vaut espace d'équipe — la marque est exigée, la garde ne s'ouvre
   * jamais sur une lecture en échec (la forme `sourcePath`, qui pose sa marque, reste servie).
   */
  private teamSpace(): boolean {
    try {
      return this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
    } catch {
      return true;
    }
  }

  /** Contrôles d'usage (bornes, programme) : à l'origine et au point, pas au rejeu d'une opération reçue du point. */
  private get checkedHere(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  private card(itemId: string): { item: Item; project: Project } {
    const item = this.s.items.get(itemId);
    return { item, project: this.s.projects.get(item.projectId) };
  }

  private writable(itemId: string): { item: Item; project: Project } {
    const c = this.card(itemId);
    if (c.project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses pièces jointes ne se modifient pas.');
    if (c.item.deletedAt) throw new PosError('IMMUTABLE', CARD_FILE_CARD_DELETED_MESSAGE);
    const traits = findType(this.s.projects.methodOf(c.project), c.item.typeKey)?.traits ?? [];
    if (traits.includes('meeting')) throw new PosError('VALIDATION', CARD_FILE_MEETING_MESSAGE);
    if (traits.includes('document')) throw new PosError('VALIDATION', CARD_FILE_DOCUMENT_MESSAGE);
    this.s.projects.assertWritable(c.project);
    return c;
  }

  private rows(itemId: string): Row[] {
    return this.s.db.all<Row>('SELECT * FROM card_files WHERE item_id = ? ORDER BY added_at, id', itemId);
  }

  private count(itemId: string): number {
    return Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM card_files WHERE item_id = ?', itemId)?.n ?? 0);
  }

  /** Chemin absolu **dérivé** de la ligne, ou `null` si la ligne n'est pas conforme (identifiants, nom, chemin déclaré). */
  private derived(r: Row): string | null {
    if (!UUID_PATTERN.test(r.item_id) || !UUID_PATTERN.test(r.id)) return null;
    if (cardFileName(r.file_name) !== r.file_name) return null;
    const relative = `files/cards/${r.item_id}/${r.id}-${r.file_name}`;
    if (r.relative_path !== relative) return null;
    return join(this.s.info.directory, ...relative.split('/'));
  }

  private contentHere(r: Row): boolean {
    try {
      return this.deps?.files.has({ sha256: r.sha256, size: Number(r.size), fileName: r.file_name }) ?? false;
    } catch {
      return false;
    }
  }

  private toFile(r: Row): CardFile {
    const path = this.derived(r);
    const program = !isAttachable(r.file_name);
    return {
      id: r.id,
      itemId: r.item_id,
      fileName: r.file_name,
      size: Number(r.size),
      addedAt: r.added_at,
      addedBy: r.added_by,
      // `detail` de l'état est technique : jamais transporté.
      state: path ? fileStateOf(Number(r.size), path).state : 'inaccessible',
      contentHere: this.contentHere(r),
      program,
      absolutePath: path && !program ? path : null,
    };
  }

  private list_(itemId: string): CardFileList {
    return { itemId, files: this.rows(itemId).map((r) => this.toFile(r)) };
  }

  private record(c: { item: Item; project: Project }, action: string, summary: string, cardFileId: string, fileName: string): void {
    this.s.record({
      projectId: c.project.id,
      entityKind: 'card_file',
      entityId: c.item.id,
      action: `cardfile.${action}`,
      data: { ref: c.item.ref, title: c.item.title, summary, cardFileId, fileName },
    });
  }

  list(itemId: string): CardFileList {
    this.card(itemId);
    return this.list_(itemId);
  }

  counts(projectId: string): CardFileCounts {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ item_id: string; n: number }>('SELECT item_id, COUNT(*) AS n FROM card_files WHERE project_id = ? GROUP BY item_id', projectId);
    return { projectId, counts: Object.fromEntries(rows.map((r) => [r.item_id, Number(r.n)])) };
  }

  /**
   * Deux formes, exactement une. `sourcePath` : fichier de ce poste (premier niveau, jamais captée) : contrôles, dépôt au magasin,
   * puis appel de la forme `fileRef` hors de l'opération. `fileRef` + `projectId` : forme transportée et rejouée : identifiant créé
   * dans l'opération, chemin dérivé, fichier posé si le contenu est au magasin de ce poste, ligne écrite.
   */
  async add(p: { itemId: string; sourcePath?: string; fileRef?: FileRef; projectId?: string }): Promise<CardFileList> {
    if ((p.sourcePath === undefined) === (p.fileRef === undefined)) {
      throw new PosError('VALIDATION', 'Donnez soit le fichier de ce poste (« sourcePath »), soit sa référence déjà déposée (« fileRef » et « projectId »).');
    }
    const c = this.writable(p.itemId);
    assertPathId(c.item.id, CARD_FILE_INVALID_MESSAGE);
    if (p.sourcePath !== undefined) return this.addFromSource(c, p.sourcePath);
    return this.addFromRef(c, p.fileRef!, p.projectId);
  }

  private async addFromSource(c: { item: Item; project: Project }, sourcePath: string): Promise<CardFileList> {
    const deps = this.deps;
    if (!deps) throw new PosError('UNSUPPORTED', 'Le stockage des fichiers de l’espace n’est pas branché : pièce jointe impossible.');
    // Contrôles avant toute copie : rien n'est déposé si le fichier est refusé.
    if (!isAttachable(basename(sourcePath))) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
    if (this.count(c.item.id) >= CARD_FILE_MAX_PER_ITEM) throw new PosError('VALIDATION', cardFileLimitMessage());
    let size: number;
    try {
      const st = lstatSync(sourcePath);
      if (st.isSymbolicLink()) throw new PosError('VALIDATION', CARD_FILE_LINK_MESSAGE);
      if (!st.isFile()) throw new PosError('VALIDATION', CARD_FILE_NOT_A_FILE_MESSAGE);
      size = st.size;
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.');
    }
    if (size > CARD_FILE_MAX_BYTES) throw new PosError('VALIDATION', cardFileTooBigMessage());
    const staged = await deps.files.stage(sourcePath, { maxBytes: CARD_FILE_MAX_BYTES });
    // Le nom rangé est portable : un nom que la référence refuserait (espace de bord, nom réservé, point final) est renommé.
    const ref: FileRef = { ...staged, fileName: cardFileName(staged.fileName) };
    // Marque de dépôt : seul ce rappel, pour cette carte et ce contenu, est accepté en forme `fileRef` à l'origine.
    const key = CardFileService.stagedKey(c.item.id, ref);
    this.markStaged(key);
    try {
      return await this.s.outsideOperation(() => deps.call({ itemId: c.item.id, fileRef: ref, projectId: c.project.id }));
    } finally {
      this.endStaged(key);
    }
  }

  private async addFromRef(c: { item: Item; project: Project }, ref: FileRef, projectId: string | undefined): Promise<CardFileList> {
    if (projectId !== c.project.id) throw new PosError('VALIDATION', 'Le projet de la référence n’est pas celui de la carte : pièce refusée.');
    // À l'origine, en espace d'équipe : sans marque de dépôt, le refus exact du contenu absent — avant toute lecture du
    // magasin, que le contenu y soit ou non (jamais un signe d'existence). Un rejeu applique une opération déjà décidée.
    const replayed = this.s.callInfo().replayed;
    if (!replayed && this.teamSpace() && !this.takeStaged(CardFileService.stagedKey(c.item.id, ref))) {
      throw new PosError('NOT_FOUND', CARD_FILE_CONTENT_ABSENT_MESSAGE);
    }
    const fileName = cardFileName(ref.fileName);
    if (this.checkedHere) {
      if (!isAttachable(ref.fileName) || !isAttachable(fileName)) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
      if (this.count(c.item.id) >= CARD_FILE_MAX_PER_ITEM) throw new PosError('VALIDATION', cardFileLimitMessage());
      if (ref.size > CARD_FILE_MAX_BYTES) throw new PosError('VALIDATION', cardFileTooBigMessage());
    }
    // Identifiant créé dans l'opération (imposé au rejeu) ; le chemin en découle, déterministe.
    const id = this.s.newEntityId();
    assertPathId(id, CARD_FILE_INVALID_MESSAGE);
    const relativePath = `files/cards/${c.item.id}/${id}-${fileName}`;
    const files = this.deps?.files ?? null;
    let placed = false;
    if (files) {
      if (files.has(ref)) {
        try {
          await files.materialize(ref, relativePath);
          placed = true;
        } catch (e) {
          // À l'origine : rien n'est posé, rien n'est enregistré. Au rejeu seulement, la ligne est écrite quand même : la passe de
          // réception de `sync` posera le fichier (un dossier bloqué sur un poste ne fait pas échouer l'opération acceptée).
          if (!replayed) throw new PosError('INTERNAL', `La copie du fichier dans l’espace a échoué (${copyFailureReason(e)}) ; rien n’a été joint à la carte.`, { cause: ioCode(e) });
        }
      } else if (!replayed) {
        throw new PosError('NOT_FOUND', CARD_FILE_CONTENT_ABSENT_MESSAGE);
      }
    }
    try {
      return this.s.tx(() => {
        this.s.db.run(
          'INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          id, c.item.id, c.project.id, fileName, relativePath, ref.size, ref.sha256, this.s.now(), this.s.actor.name,
        );
        this.record(c, 'added', `Pièce jointe ajoutée sur ${c.item.ref} : ${fileName}`, id, fileName);
        return this.list_(c.item.id);
      });
    } catch (e) {
      if (placed) removeQuietly(join(this.s.info.directory, ...relativePath.split('/')));
      throw e;
    }
  }

  remove(id: string): CardFileList {
    const row = this.s.db.get<Row>('SELECT * FROM card_files WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', CARD_FILE_NOT_FOUND_MESSAGE, { id });
    // Chemin recalculé, jamais lu tel quel : une ligne reçue d'un autre poste peut porter un chemin hostile.
    const path = this.derived(row);
    if (!path) throw new PosError('VALIDATION', CARD_FILE_INVALID_MESSAGE);
    const list = this.s.tx(() => {
      const c = this.writable(row.item_id);
      this.s.db.run('DELETE FROM card_files WHERE id = ?', id);
      this.record(c, 'removed', `Pièce jointe retirée de ${c.item.ref} : ${row.file_name}`, id, row.file_name);
      return this.list_(row.item_id);
    });
    // Un fichier verrouillé par une autre application est toléré : la ligne est retirée, le fichier reste sur le disque.
    if (existsSync(path)) removeQuietly(path);
    return list;
  }
}
