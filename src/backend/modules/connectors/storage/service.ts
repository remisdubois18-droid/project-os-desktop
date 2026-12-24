/**
 * Documents rangés hors du poste (D-587, UC-39) : dossiers Nextcloud ou WebDAV de ce poste, et gestes communs à eux et à
 * Google Drive. Règles reprises des documents Microsoft 365 (`microsoft/service-suite.ts`) :
 *
 * - **Dépôt** : aperçu exact, accord explicite et à usage unique (`accord.ts`), jamais de remplacement, résumé dans
 *   l'historique du projet (nom du fichier et du dossier, jamais le contenu ni une adresse).
 * - **Reprise** : fichier écrit hors de l'espace et du dossier des documents, sans remplacer un fichier existant sans
 *   accord, avec la marque « venu d'Internet » (D-377).
 * - Mot de passe d'application au coffre du poste, lié à l'adresse et à l'identifiant ; compte réservé à qui l'a relié.
 */
import { isAbsolute } from 'node:path';
import type { ConnectorRemoteTest } from '../../../../core/contracts/api/connectors';
import type { StorageAccount, StorageDeposit, StorageDepositPreview, StorageFetched, StorageFolder, StorageKind, StoragePlaces } from '../../../../core/contracts/api/connectors-google';
import type { DocumentDetail, DocumentVersion } from '../../../../core/contracts/api/documents';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import { STORAGE_FILE_MAX_BYTES, STORAGE_ROOT, storageDepositName, storageNameProblems, type StorageExportFormat } from '../../../../core/connectors/storage/files';
import { folderAddress, webdavFolderProblems } from '../../../../core/connectors/storage/webdav';
import { newId } from '../../../../core/domain/ids';
import { plural } from '../../../../core/domain/text';
import { originOf } from '../../../../core/providers/endpoint';
import { SECRET_OTHER_ADDRESS, bindSecret, readBoundSecret } from '../../../../core/providers/secret-binding';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import { writeFileAtomic } from '../../../util/files';
import { existsSync, readFileSync, statSync } from '../../../util/fs';
import { checksumOf, sha256 } from '../../../util/hash';
import { isWithinDirectory } from '../../../util/paths';
import { INTERNET_ZONE, writeZoneMark } from '../../../util/zone-mark';
import { awaitedRefusal } from '../../../workspace/awaited-contents';
import { documentsFolderOf } from '../../../workspace/integrity';
import type { WorkspaceSession } from '../../../workspace/session';
import { requireRev } from '../../core/errors';
import { assertAccord, minuteOf, previewMinute, rememberPreview, reserveAccord, type AccordWords } from '../accord';
import { googleAccounts } from '../google/account';
import { googleDriveStore } from '../google/drive-store';
import { OUTCOME_UNKNOWN } from '../mail-wire';
import { StorageOutcomeUnknown, nameTakenError, tooBig, type StorageAdapter } from './adapter';
import { webdavStore } from './webdav-folders';

/** Vie d'un dossier WebDAV : genre d'historique propre au poste, sans projet. */
export const STORAGE_ENTITY = 'storage_account';
/** Dépôt d'un document, dans l'historique du projet. */
export const STORAGE_FILE_ENTITY = 'storage_file';

const ACCORD: AccordWords = { done: 'Ce dépôt vient d’être fait', check: 'vérifiez le dossier de destination', again: 'Pour un nouveau dépôt' };
const secretKey = (id: string) => `connectors/storage-${id}`;

/** Lecture d'un document par l'API (`documents.get`). */
export type ReadDocument = (documentId: string) => Promise<DocumentDetail>;

interface StorageRow {
  id: string;
  label: string;
  url: string;
  username: string;
  owner_id: string;
  rev: number;
  created_at: string;
  created_by: string;
  archived_at: string | null;
}

export interface StorageDepositInput {
  kind: StorageKind;
  id: string;
  placeId: string;
  folderId: string;
  projectId: string;
  documentId: string;
  versionId?: string | undefined;
  remoteName?: string | undefined;
}

export class StorageService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
  ) {}

  /* ------------------------------------------------------------------------------------------ Comptes */

  private row(id: string): StorageRow {
    const r = this.s.db.get<StorageRow>('SELECT * FROM connector_storage_accounts WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Dossier Nextcloud ou WebDAV introuvable.');
    return r;
  }

  private usable(id: string): StorageRow {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce dossier est retiré.');
    if (r.owner_id !== this.s.actor.id) throw new PosError('FORBIDDEN', `Ce dossier a été relié sous un autre profil (${r.created_by}). Reliez-le à nouveau sous votre profil. Rien n’a été lu ni envoyé.`);
    return r;
  }

  private bound(r: StorageRow) {
    return readBoundSecret(this.secrets.get(secretKey(r.id)), originOf(r.url), r.username);
  }

  private toAccount(r: StorageRow): StorageAccount {
    let secret: StorageAccount['secret'];
    try {
      const b = this.bound(r).state;
      secret = b === 'other-address' ? 'reenter' : b;
    } catch (e) {
      secret = isVaultLockedError(e) ? 'locked' : 'reenter';
    }
    return { id: r.id, label: r.label, url: r.url, username: r.username, secret, mine: r.owner_id === this.s.actor.id, rev: Number(r.rev), createdAt: r.created_at, createdBy: r.created_by, archivedAt: r.archived_at };
  }

  private record(r: Pick<StorageRow, 'id' | 'label'>, action: string, summary: string): void {
    this.s.record({ projectId: null, entityKind: STORAGE_ENTITY, entityId: r.id, action, data: { ref: 'Dossier WebDAV', title: r.label, summary } });
  }

  accounts(p: { includeArchived?: boolean | undefined } = {}): StorageAccount[] {
    return this.s.db
      .all<StorageRow>('SELECT * FROM connector_storage_accounts ORDER BY created_at, id')
      .filter((r) => p.includeArchived || !r.archived_at)
      .map((r) => this.toAccount(r));
  }

  private writeSecret(id: string, url: string, username: string, password: string): void {
    if (!this.secrets.available()) throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : le mot de passe n’est pas conservé en clair. Rien n’a été enregistré.', { vaultMissing: true });
    this.secrets.set(secretKey(id), bindSecret(password, originOf(url) ?? '', username));
  }

  create(p: { label: string; url: string; username: string; appPassword: string }): StorageAccount {
    const issues = webdavFolderProblems(p);
    if (issues.length) throw new PosError('VALIDATION', 'Le dossier est incomplet ou son adresse est invalide.', issues.map((message) => ({ message })));
    const id = newId();
    const url = folderAddress(p.url);
    // Coffre d'abord : s'il refuse, aucun dossier n'est créé.
    this.writeSecret(id, url, p.username, p.appPassword);
    try {
      this.s.tx(() => {
        const now = this.s.now();
        const who = this.s.actor.name;
        this.s.db.run(
          'INSERT INTO connector_storage_accounts (id, label, url, username, owner_id, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
          id, p.label, url, p.username, this.s.actor.id, now, who, now, who,
        );
        this.record({ id, label: p.label }, 'created', `Dossier Nextcloud ou WebDAV « ${p.label} » relié sur ce poste : rien n’a été lu ni envoyé`);
      });
    } catch (e) {
      this.secrets.delete(secretKey(id));
      throw e;
    }
    return this.toAccount(this.row(id));
  }

  setSecret(p: { id: string; appPassword: string }): StorageAccount {
    const r = this.usable(p.id);
    this.writeSecret(r.id, r.url, r.username, p.appPassword);
    this.s.tx(() => this.record(r, 'secret_set', `Mot de passe d’application remplacé pour « ${r.label} » (gardé au coffre du poste)`));
    return this.toAccount(r);
  }

  archive(p: { id: string; rev: number }): StorageAccount {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce dossier est déjà retiré.');
      // Effacé avant l'écriture : un coffre qui refuse laisse le dossier relié, et la personne le sait.
      this.secrets.delete(secretKey(r.id));
      this.s.db.run('UPDATE connector_storage_accounts SET archived_at = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'archived', `Dossier « ${r.label} » retiré de ce poste, mot de passe effacé ; rien n’est supprimé sur le serveur`);
    });
    return this.toAccount(this.row(p.id));
  }

  async test(id: string): Promise<ConnectorRemoteTest> {
    const at = this.s.now();
    try {
      const { adapter } = await this.open('webdav', id);
      const place = (await adapter.places()).places[0]!;
      const f = await adapter.folder(place.id, STORAGE_ROOT);
      return { ok: true, at, steps: [{ label: 'Dossier', ok: true, detail: `Ouvert : ${plural(f.entries.length, 'élément', 'éléments')}. Rien n’a été écrit.` }], error: null };
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      const detail = errorMessages(e).join(' ');
      return { ok: false, at, steps: [{ label: 'Dossier', ok: false, detail }], error: detail };
    }
  }

  /* ---------------------------------------------------------------------------------------- Documents */

  private async open(kind: StorageKind, id: string): Promise<{ adapter: StorageAdapter }> {
    if (kind === 'google') return { adapter: await googleDriveStore(googleAccounts(this.s, this.secrets), id) };
    const r = this.usable(id);
    const secret = this.bound(r);
    if (secret.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    if (secret.state === 'absent') throw new PosError('VALIDATION', 'Aucun mot de passe d’application sur ce poste pour ce dossier : saisissez-le depuis « Connecteurs ». Rien n’a été lu ni envoyé.');
    return { adapter: webdavStore(r, secret.secret) };
  }

  /** Geste sur un emplacement ; tout message d'erreur sort sans secret. */
  private async using<T>(p: { kind: StorageKind; id: string }, work: (a: StorageAdapter) => Promise<T>): Promise<T> {
    const { adapter } = await this.open(p.kind, p.id);
    try {
      return await work(adapter);
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      if (!PosError.is(e)) throw e;
      throw new PosError(e.code, adapter.scrub(e.message), e.details);
    }
  }

  places(p: { kind: StorageKind; id: string }): Promise<StoragePlaces> {
    return this.using(p, (a) => a.places());
  }

  browse(p: { kind: StorageKind; id: string; placeId: string; folderId?: string | undefined }): Promise<StorageFolder> {
    return this.using(p, async (a) => {
      const { id, ...f } = await a.folder(p.placeId, p.folderId ?? STORAGE_ROOT);
      return { placeId: p.placeId, folderId: id, ...f };
    });
  }

  /** Version du document, relue sur le disque et comparée à son empreinte. */
  private async versionOf(p: StorageDepositInput, read: ReadDocument): Promise<{ version: DocumentVersion; latest: number; bytes: Uint8Array; title: string }> {
    const doc = await read(p.documentId);
    if (doc.item.projectId !== p.projectId) throw new PosError('VALIDATION', 'Ce document n’appartient pas à ce projet. Rien n’a été envoyé.');
    if (!doc.versions.length) throw new PosError('VALIDATION', 'Ce document n’a encore aucune version : rien à déposer.');
    const latest = Math.max(...doc.versions.map((v) => v.version));
    const version = doc.versions.find((v) => (p.versionId ? v.id === p.versionId : v.version === latest));
    if (!version) throw new PosError('NOT_FOUND', 'Version du document introuvable. Rien n’a été envoyé.');
    const changed = `Le fichier de la version ${version.version} a disparu ou a été modifié sur le disque : il n’est pas déposé.`;
    if (version.awaited) throw awaitedRefusal(`Le fichier de la version ${version.version}`, version.awaited);
    if (!version.intact || !existsSync(version.absolutePath)) throw new PosError('CONFLICT', changed);
    const size = statSync(version.absolutePath).size;
    if (size > STORAGE_FILE_MAX_BYTES) throw tooBig(size, STORAGE_FILE_MAX_BYTES, 'un dépôt');
    const bytes = new Uint8Array(readFileSync(version.absolutePath));
    if (sha256(bytes) !== version.sha256) throw new PosError('CONFLICT', changed);
    return { version, latest, bytes, title: doc.item.title };
  }

  /** Tout ce que le dépôt envoie, calculé de la même façon pour l'aperçu et pour l'envoi. */
  private async outgoing(a: StorageAdapter, p: StorageDepositInput, read: ReadDocument, minute: string) {
    this.s.projects.assertWritable(this.s.projects.get(p.projectId));
    const { version, latest, bytes, title } = await this.versionOf(p, read);
    const fileName = p.remoteName ?? storageDepositName(title, version.fileName);
    const issues = storageNameProblems(fileName);
    if (issues.length) throw new PosError('VALIDATION', `${issues.join(' ')} Rien n’a été envoyé.`);
    const target = await a.target(p.placeId, p.folderId, fileName);
    const digest = sha256(bytes);
    const where = { kind: p.kind, project: p.projectId, sha256: digest, place: p.placeId, folder: target.folderId, fileName };
    return {
      version, latest, bytes, fileName, target, digest,
      fingerprint: checksumOf({ ...where, account: a.identity, document: p.documentId, version: version.id, latest, minute }),
      content: checksumOf({ ...where, account: p.id }),
    };
  }

  depositPreview(p: StorageDepositInput, read: ReadDocument): Promise<StorageDepositPreview> {
    return this.using(p, async (a) => {
      const minute = minuteOf(this.s.now());
      const o = await this.outgoing(a, p, read, minute);
      rememberPreview(o.fingerprint, o.content, minute, this.s.now());
      return {
        destination: a.destination,
        from: a.from,
        folderName: o.target.folderName,
        documentId: p.documentId,
        versionId: o.version.id,
        version: o.version.version,
        latestVersion: o.latest,
        fileName: o.fileName,
        size: o.bytes.byteLength,
        sha256: o.digest,
        nameTaken: o.target.nameTaken,
        fingerprint: o.fingerprint,
      };
    });
  }

  depositSend(p: StorageDepositInput & { fingerprint: string }, read: ReadDocument): Promise<StorageDeposit> {
    return this.using(p, async (a) => {
      const minute = previewMinute(p.fingerprint, this.s.now());
      const o = await this.outgoing(a, p, read, minute ?? minuteOf(this.s.now()));
      assertAccord(p.fingerprint, minute, o.fingerprint, 'Le document, le dossier ou le compte');
      const reservation = reserveAccord(o.fingerprint, o.content, minute, this.s.now(), ACCORD);
      try {
        if (o.target.nameTaken) throw nameTakenError(o.fileName);
        let done: Awaited<ReturnType<StorageAdapter['put']>>;
        try {
          done = await a.put(p.placeId, o.target.folderId, o.fileName, o.bytes);
        } catch (e) {
          if (!(e instanceof StorageOutcomeUnknown)) throw e;
          reservation.consume('unknown', this.s.now());
          try {
            this.s.tx(() =>
              this.s.record({
                projectId: p.projectId,
                entityKind: STORAGE_FILE_ENTITY,
                entityId: p.documentId,
                action: 'deposit_unknown',
                data: { ref: a.label, title: o.fileName, summary: `Dépôt du document « ${o.fileName} » (version ${o.version.version}) dans « ${o.target.folderName} » par ${a.label} : issue inconnue, le service n’a pas répondu` },
              }),
            );
          } catch {
            /* La trace manque : la personne est prévenue juste après. */
          }
          throw new PosError('CONFLICT', `${OUTCOME_UNKNOWN} : ${e.message} Le dépôt a pu aboutir : vérifiez le dossier avant de recommencer.`);
        }
        const at = this.s.now();
        reservation.consume('sent', at);
        // Le dépôt a abouti : une trace qui échoue ne le transforme pas en échec (il serait refait en double).
        let traced = true;
        try {
          this.s.tx(() =>
            this.s.record({
              projectId: p.projectId,
              entityKind: STORAGE_FILE_ENTITY,
              entityId: p.documentId,
              action: 'deposited',
              data: { ref: a.label, title: o.fileName, summary: `Document « ${o.fileName} » (version ${o.version.version}, ${o.bytes.byteLength} octets) déposé dans « ${o.target.folderName} » par ${a.label} (accord explicite)${done.warning ? ' ; le serveur dit avoir modifié un fichier existant' : ' ; aucun fichier remplacé'}` },
            }),
          );
        } catch {
          traced = false;
        }
        return { fileName: o.fileName, size: o.bytes.byteLength, sha256: o.digest, itemId: done.itemId, webUrl: done.webUrl, at, traced, warning: done.warning };
      } finally {
        reservation.end();
      }
    });
  }

  async fetchFile(p: { kind: StorageKind; id: string; placeId: string; itemId: string; format?: StorageExportFormat | undefined; targetPath: string; overwrite?: boolean | undefined }): Promise<StorageFetched> {
    // Destination contrôlée avant tout réseau : chemin complet, hors de l'espace, jamais de remplacement sans accord.
    if (!isAbsolute(p.targetPath)) throw new PosError('VALIDATION', 'Choisissez où enregistrer le fichier (chemin complet).');
    const managed = [this.s.info.directory, documentsFolderOf(this.s.db)].filter((d): d is string => !!d);
    if (managed.some((d) => isWithinDirectory(d, p.targetPath))) throw new PosError('VALIDATION', 'Le fichier doit être enregistré hors du dossier de l’Espace de travail et du dossier des documents (ils sont gérés par Project OS). Ajoutez-le ensuite au projet depuis « Documents ».');
    const exists = existsSync(p.targetPath);
    if (exists && !statSync(p.targetPath).isFile()) throw new PosError('VALIDATION', 'Cet emplacement est un dossier : choisissez un nom de fichier.');
    if (exists && !p.overwrite) throw new PosError('CONFLICT', 'Ce fichier existe déjà sur ce poste : confirmez son remplacement, ou choisissez un autre nom. Rien n’a été écrit.');
    return this.using(p, async (a) => {
      const { name, bytes } = await a.read(p.placeId, p.itemId, p.format);
      // La destination a pu changer pendant la lecture : contrôle refait juste avant l'écriture.
      const replaced = existsSync(p.targetPath);
      if (replaced && !p.overwrite) throw new PosError('CONFLICT', 'Ce fichier est apparu sur ce poste pendant la lecture : il n’est pas remplacé. Rien n’a été écrit.');
      writeFileAtomic(p.targetPath, bytes, { failure: 'Le fichier n’a pas pu être écrit sur ce poste.' });
      writeZoneMark(p.targetPath, INTERNET_ZONE);
      return { filePath: p.targetPath, fileName: name, size: bytes.byteLength, sha256: sha256(bytes), replaced };
    });
  }
}
