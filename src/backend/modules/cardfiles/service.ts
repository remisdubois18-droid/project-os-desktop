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
import { existsSync, lstatSync, readFileSync } from '../../util/fs';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import type { CardFile, CardFileCounts, CardFileImage, CardFileList } from '../../../core/contracts/api/cardfiles';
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
  hasDirectionControl,
  isRefusedCardFileType,
  CARD_FILE_TYPE_REFUSAL,
  DIRECTION_CONTROL_REFUSAL,
} from '../../../core/domain/card-notes';
import { PROGRAM_IMPORT_REFUSAL } from '../../../core/documents/program-files';
import { COVER_IMAGE_MAX_BYTES, COVER_TOO_BIG, isCoverImage } from '../../../core/domain/board-look';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import { cardFileFollowers } from '../../util/card-file-removed';
import { removeQuietly } from '../../util/files';
import { withoutPlace } from '../../util/photo-place';
import { rethrowSilence } from '../../util/temp-files';
import { dropRefused } from '../../workspace/kept-contents';
import { absentAttachment, isUnproven } from '../../workspace/awaited-contents';
import { folderFileName, projectFoldersOf } from '../../workspace/project-folders';
import { assertPathId, copyFailureReason, fileStateOf, ioCode } from '../../util/managed-file';
import type { FilesPort } from '../types';
import type { WorkspaceSession } from '../../workspace/session';
import { keepRemovedFile, removeKeeping } from '../../workspace/removed-files';
import { onShares } from '../../workspace/share-run';
import { verifiedPdfOrImage } from '../documents/view';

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
const CARD_FILE_CONTENT_ABSENT_MESSAGE = 'Le contenu de la pièce jointe n’est pas sur ce poste : ajoutez le fichier depuis la fiche.';

export class CardFileService {
  constructor(private readonly s: WorkspaceSession) {}

  private deps: { files: FilesPort; call: (params: CardFileRefCall) => Promise<CardFileList>; /** Réglage de ce poste (D-1430). */ keepsPhotoPlace: () => boolean } | null = null;
  attachDeps(deps: NonNullable<CardFileService['deps']>): void {
    this.deps = deps;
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
    if (isUnproven(this.s.db, { sha256: r.sha256, by: { source: 'card_files', owner: r.id } })) return false;
    try {
      return this.deps?.files.has({ sha256: r.sha256, size: Number(r.size), fileName: r.file_name }) ?? false;
    } catch {
      return false;
    }
  }

  /** Où lire la pièce pour la garder à la corbeille. Dossier de projet injoignable : le retrait est refusé, sa seule copie y est peut-être. */
  private sourceOf(r: Row): string | null {
    const folders = projectFoldersOf(this.s.db);
    const place = folders?.placeOf(r.relative_path) ?? null;
    if (place === null) return this.derived(r);
    const refused = folders!.unreachable(place.projectId);
    if (refused) throw refused;
    return place.path;
  }

  private toFile(r: Row): CardFile {
    const folders = projectFoldersOf(this.s.db);
    const inside = this.derived(r);
    // Projet rangé dans son dossier (D-485) : injoignable, la pièce est « inaccessible », sans toucher au disque.
    const place = inside === null ? null : (folders?.placeOf(r.relative_path) ?? null);
    const path = place === null ? inside : folders!.unreachable(place.projectId) ? null : place.path;
    const program = !isAttachable(r.file_name);
    // `detail` de l'état est technique : jamais transporté.
    const state = path ? fileStateOf(Number(r.size), path).state : 'inaccessible';
    const contentHere = this.contentHere(r);
    const absent = state === 'missing' || inside === null ? absentAttachment(this.s.db, 'cards', { id: r.id, owner: r.item_id, project: r.project_id, name: r.file_name, rel: r.relative_path, sha256: r.sha256 }, contentHere) : {};
    return {
      id: r.id,
      itemId: r.item_id,
      fileName: r.file_name,
      size: Number(r.size),
      addedAt: r.added_at,
      addedBy: r.added_by,
      state,
      ...absent,
      contentHere,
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

  list(itemId: string): CardFileList | Promise<CardFileList> {
    this.card(itemId);
    return onShares(this.s, () => this.list_(itemId));
  }

  counts(projectId: string): CardFileCounts {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ item_id: string; n: number }>('SELECT item_id, COUNT(*) AS n FROM card_files WHERE project_id = ? GROUP BY item_id', projectId);
    return { projectId, counts: Object.fromEntries(rows.map((r) => [r.item_id, Number(r.n)])) };
  }

  /** Image jointe montrée en couverture (D-552) : octets contrôlés contre l'empreinte enregistrée et le type annoncé, 5 Mo au plus. */
  image(id: string): CardFileImage | Promise<CardFileImage> {
    const row = this.s.db.get<Row>('SELECT * FROM card_files WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', CARD_FILE_NOT_FOUND_MESSAGE);
    this.card(row.item_id);
    if (!isCoverImage(row.file_name)) throw new PosError('VALIDATION', 'Cette pièce jointe n’est pas une image.');
    if (Number(row.size) > COVER_IMAGE_MAX_BYTES) throw new PosError('VALIDATION', COVER_TOO_BIG);
    return onShares(this.s, () => {
      const path = this.toFile(row).absolutePath;
      if (path === null || !existsSync(path)) throw new PosError('NOT_FOUND', 'Cette image n’est pas sur ce poste.');
      const read = verifiedPdfOrImage(path, row.sha256, row.file_name, 'image', () => 'Cette image est trop grande pour servir de couverture.');
      if (read.kind !== 'image') throw new PosError('VALIDATION', 'Cette pièce jointe n’est pas une image.');
      return { id: row.id, imageType: read.imageType, dataBase64: read.bytes.toString('base64') };
    });
  }

  /**
   * Deux formes, exactement une. `sourcePath` : fichier de ce poste (premier niveau, jamais captée) : contrôles, dépôt au magasin,
   * puis appel de la forme `fileRef` hors de l'opération. `fileRef` + `projectId` : forme transportée et rejouée : identifiant créé
   * dans l'opération, chemin dérivé, fichier posé si le contenu est au magasin de ce poste, ligne écrite. `copyOf` (D-681) : la référence
   * est celle d'une pièce du même projet.
   */
  async add(p: { itemId: string; sourcePath?: string; fileRef?: FileRef; projectId?: string; copyOf?: string }): Promise<CardFileList> {
    if (p.copyOf !== undefined) {
      if (p.sourcePath !== undefined || p.fileRef !== undefined) throw new PosError('VALIDATION', 'Donnez un fichier, ou la pièce à recopier, pas les deux.');
      return this.addCopy(p.itemId, p.copyOf);
    }
    if ((p.sourcePath === undefined) === (p.fileRef === undefined)) {
      throw new PosError('VALIDATION', 'Donnez soit le fichier de ce poste (« sourcePath »), soit sa référence déjà déposée (« fileRef » et « projectId »).');
    }
    const c = this.writable(p.itemId);
    assertPathId(c.item.id, CARD_FILE_INVALID_MESSAGE);
    if (p.sourcePath !== undefined) return this.addFromSource(c, p.sourcePath);
    return this.addFromRef(c, p.fileRef!, p.projectId);
  }

  /** Le fichier posé est-il encore, octet pour octet, celui qui a été enregistré ? L'état d'une pièce ne compare que sa taille. */
  private async assertUnchanged(row: Row): Promise<void> {
    await onShares(this.s, () => {
      const { absolutePath, state } = this.toFile(row);
      if (state === 'available' && absolutePath !== null && createHash('sha256').update(readFileSync(absolutePath)).digest('hex') === row.sha256) return;
      throw new PosError('CONFLICT', `La pièce jointe « ${row.file_name} » a changé hors de l’application, ou n’est plus accessible.`);
    });
  }

  private async addCopy(itemId: string, id: string): Promise<CardFileList> {
    const c = this.writable(itemId);
    assertPathId(c.item.id, CARD_FILE_INVALID_MESSAGE);
    const row = this.s.db.get<Row>('SELECT * FROM card_files WHERE id = ?', id);
    // Une ligne reçue d'un autre poste peut être mal formée : `derived` la refuse, comme pour l'ouvrir.
    if (!row || row.project_id !== c.project.id || !this.derived(row)) throw new PosError('NOT_FOUND', CARD_FILE_NOT_FOUND_MESSAGE, { id });
    if (!this.contentHere(row)) throw new PosError('NOT_FOUND', CARD_FILE_CONTENT_ABSENT_MESSAGE);
    await this.assertUnchanged(row);
    return this.addFromRef(c, { sha256: row.sha256, size: Number(row.size), fileName: row.file_name }, c.project.id);
  }

  private async addFromSource(c: { item: Item; project: Project }, sourcePath: string): Promise<CardFileList> {
    const deps = this.deps;
    if (!deps) throw new PosError('UNSUPPORTED', 'Le stockage des fichiers de l’Espace de travail n’est pas branché : pièce jointe impossible.');
    // Contrôles avant toute copie : rien n'est déposé si le fichier est refusé.
    if (!isAttachable(basename(sourcePath))) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
    if (isRefusedCardFileType(basename(sourcePath))) throw new PosError('VALIDATION', CARD_FILE_TYPE_REFUSAL); // ATQ-03 (décision du 21/12)
    if (hasDirectionControl(basename(sourcePath))) throw new PosError('VALIDATION', DIRECTION_CONTROL_REFUSAL); // ATQ-03
    if (this.count(c.item.id) >= CARD_FILE_MAX_PER_ITEM) throw new PosError('VALIDATION', cardFileLimitMessage());
    let size: number;
    try {
      const st = lstatSync(sourcePath);
      if (st.isSymbolicLink()) throw new PosError('VALIDATION', CARD_FILE_LINK_MESSAGE);
      if (!st.isFile()) throw new PosError('VALIDATION', CARD_FILE_NOT_A_FILE_MESSAGE);
      size = st.size;
    } catch (e) {
      if (PosError.is(e)) throw e;
      rethrowSilence(e, sourcePath);
      throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.');
    }
    if (size > CARD_FILE_MAX_BYTES) throw new PosError('VALIDATION', cardFileTooBigMessage());
    let added = false;
    let placeRemoved = false;
    const staged = await withoutPlace(sourcePath, { keep: deps.keepsPhotoPlace(), maxBytes: CARD_FILE_MAX_BYTES }, (path, removed) => {
      placeRemoved = removed;
      return deps.files.stage(path, { maxBytes: CARD_FILE_MAX_BYTES, onAdded: () => (added = true) });
    });
    // Le nom rangé est portable : un nom que la référence refuserait (espace de bord, nom réservé, point final) est renommé.
    const ref: FileRef = { ...staged, fileName: cardFileName(staged.fileName) };
    const list = await dropRefused(this.s.db, { sha256: ref.sha256, added }, () => this.s.outsideOperation(() => deps.call({ itemId: c.item.id, fileRef: ref, projectId: c.project.id })));
    return placeRemoved ? { ...list, placeRemoved } : list;
  }

  private async addFromRef(c: { item: Item; project: Project }, ref: FileRef, projectId: string | undefined): Promise<CardFileList> {
    if (projectId !== c.project.id) throw new PosError('VALIDATION', 'Le projet de la référence n’est pas celui de l’élément : pièce refusée.');
    const fileName = cardFileName(ref.fileName);
    if (!isAttachable(ref.fileName) || !isAttachable(fileName)) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
    if (isRefusedCardFileType(ref.fileName) || isRefusedCardFileType(fileName)) throw new PosError('VALIDATION', CARD_FILE_TYPE_REFUSAL); // ATQ-03 (décision du 21/12)
    if (hasDirectionControl(ref.fileName) || hasDirectionControl(fileName)) throw new PosError('VALIDATION', DIRECTION_CONTROL_REFUSAL); // ATQ-03
    if (this.count(c.item.id) >= CARD_FILE_MAX_PER_ITEM) throw new PosError('VALIDATION', cardFileLimitMessage());
    if (ref.size > CARD_FILE_MAX_BYTES) throw new PosError('VALIDATION', cardFileTooBigMessage());
    // Identifiant créé dans l'opération ; le chemin en découle, déterministe.
    const id = this.s.newEntityId();
    assertPathId(id, CARD_FILE_INVALID_MESSAGE);
    const relativePath = `files/cards/${c.item.id}/${id}-${fileName}`;
    const files = this.deps?.files ?? null;
    const folders = projectFoldersOf(this.s.db);
    // Projet rangé dans son dossier (D-485) : la pièce y est copiée, sous un nom qui dit à quel élément elle appartient.
    const own = files?.has(ref) && folders?.hasFolder(c.project.id) ? await files.lend(ref, (source) => folders.place(c.project.id, { rel: relativePath, wanted: folderFileName(c.item, fileName), source, sha256: ref.sha256 })) : null;
    let placed = false;
    if (files && own === null) {
      if (files.has(ref)) {
        try {
          await files.materialize(ref, relativePath);
          placed = true;
        } catch (e) {
          // Rien n'est posé, rien n'est enregistré.
          throw new PosError('INTERNAL', `La copie du fichier dans l’Espace de travail a échoué (${copyFailureReason(e)}) ; rien n’a été joint.`, { cause: ioCode(e) });
        }
      } else {
        throw new PosError('NOT_FOUND', CARD_FILE_CONTENT_ABSENT_MESSAGE);
      }
    }
    try {
      this.s.tx(() => {
        // Projet rangé dans son dossier pendant la copie : la pièce resterait à l'écart.
        if (own === null && folders?.hasFolder(c.project.id)) throw new PosError('CONFLICT', 'Le dossier de ce projet a changé pendant la copie. Recommencez.');
        own?.commit();
        this.s.db.run(
          'INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          id, c.item.id, c.project.id, fileName, relativePath, ref.size, ref.sha256, this.s.now(), this.s.actor.name,
        );
        this.record(c, 'added', `Pièce jointe ajoutée sur ${c.item.ref} : ${fileName}`, id, fileName);
      });
    } catch (e) {
      if (placed) removeQuietly(join(this.s.info.directory, ...relativePath.split('/')));
      await own?.undo();
      throw e;
    }
    return onShares(this.s, () => this.list_(c.item.id));
  }

  /**
   * La pièce va dans la corbeille de ce poste (D-1031), sauf si son contenu n'existe plus ici. `unchanged` : la même pièce vient d'être recopiée
   * sur un autre élément (D-681) ; rien n'est à garder.
   */
  async remove(id: string, unchanged?: true): Promise<CardFileList> {
    const row = this.s.db.get<Row>('SELECT * FROM card_files WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', CARD_FILE_NOT_FOUND_MESSAGE, { id });
    if (unchanged) await this.assertUnchanged(row);
    // Chemin recalculé, jamais lu tel quel : une ligne reçue d'un autre poste peut porter un chemin hostile.
    const path = this.derived(row);
    if (!path) throw new PosError('VALIDATION', CARD_FILE_INVALID_MESSAGE);
    this.writable(row.item_id);
    const files = isUnproven(this.s.db, { sha256: row.sha256, by: { source: 'card_files', owner: row.id } }) ? null : (this.deps?.files ?? null);
    const remove = (kept: boolean) => this.s.tx(() => {
      const c = this.writable(row.item_id);
      projectFoldersOf(this.s.db)?.discard(row.relative_path, row.sha256);
      if (this.s.db.run('DELETE FROM card_files WHERE id = ?', id).changes === 0) throw new PosError('NOT_FOUND', CARD_FILE_NOT_FOUND_MESSAGE, { id });
      if (kept) keepRemovedFile(this.s, { id, source: 'card_files', projectId: row.project_id, itemId: row.item_id, fileName: row.file_name, size: Number(row.size), sha256: row.sha256, addedAt: row.added_at, addedBy: row.added_by });
      for (const follow of cardFileFollowers(this.s).values()) follow(id, row.item_id);
      this.record(c, 'removed', `Pièce jointe retirée de ${c.item.ref} : ${row.file_name}`, id, row.file_name);
    });
    if (unchanged) remove(false);
    else await removeKeeping(this.s, files, { sha256: row.sha256, size: Number(row.size), fileName: row.file_name }, () => onShares(this.s, () => this.sourceOf(row)), remove);
    // Un fichier verrouillé par une autre application est toléré : la ligne est retirée, le fichier reste sur le disque.
    if (existsSync(path)) removeQuietly(path);
    return onShares(this.s, () => this.list_(row.item_id));
  }
}
