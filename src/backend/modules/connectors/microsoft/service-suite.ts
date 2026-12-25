/**
 * Microsoft 365, suite (D-358 ; US-039, constat INT-01 de l'audit du 2026-12-11) : documents OneDrive et SharePoint, et
 * tâches Planner, au nom de la personne connectée et avec ses seuls droits. Couche au-dessus de `service.ts` (compte,
 * connexion, jetons, agenda, invitation, courriel), selon la règle des couches de D-343.
 *
 * - **Documents** (usage `files`) : bibliothèques (OneDrive de la personne, bibliothèques des sites SharePoint trouvés
 *   par leur nom), éléments d'un dossier, **dépôt** d'une version d'un document du projet et **reprise** d'un fichier sur
 *   ce poste. Un dépôt suit la règle des envois : aperçu exact (dossier lu dans Microsoft 365, nom, taille, empreinte),
 *   accord explicite, empreinte de l'aperçu, accord à usage unique ; **jamais de remplacement** (`conflictBehavior=fail`) ;
 *   résumé dans l'historique du projet (nom du fichier et dossier, jamais le contenu ni d'adresse). Une reprise écrit le
 *   fichier hors du dossier de l'espace, sans remplacer un fichier existant sans `overwrite`.
 * - **Planner** (usage `planner`) : plans de la personne, tâches d'un plan proposées comme actions d'un projet (tâches
 *   terminées écartées par défaut), reprise des tâches retenues **tout ou rien** après accord. Une tâche déjà reprise dans
 *   le projet (provenance `externalSource` = Planner, `externalKey` = tâche) n'est jamais reproposée ni recréée. Lecture
 *   seule côté Microsoft : rien n'est écrit dans Planner.
 */
import { existsSync, readFileSync, statSync } from '../../../util/fs';
import { basename, isAbsolute } from 'node:path';
import type { M365Deposit, M365DepositPreview, M365Fetched, M365Folder, M365Place, M365Places, M365PlannerImport, M365PlannerPlan, M365PlannerPreview, M365PlannerTaskProposal } from '../../../../core/contracts/api/connectors';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import type { DocumentVersion } from '../../../../core/contracts/api/documents';
import type { FieldValues } from '../../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { M365_FILE_MAX_BYTES, M365_FOLDER_MAX_ENTRIES, M365_SITES_MAX, childrenTarget, depositFileName, driveFileNameProblems, readDrive, readDriveEntry, readSite, safeWebUrl, sortDriveEntries, uploadTarget } from '../../../../core/connectors/microsoft/files';
import { PLANNER_MAX_PLANS, PLANNER_MAX_TASKS, PLANNER_SOURCE, PLANNER_TOOL, plannerDescription, plannerProgress, readPlan, readTask, type PlannerTask } from '../../../../core/connectors/microsoft/planner';
import { findType, typesWithTrait } from '../../../../core/domain/method-model';
import { dueKey } from '../../../../core/domain/work-due';
import { newId } from '../../../../core/domain/ids';
import { plural } from '../../../../core/domain/text';
import { scrubSecrets } from '../../../../core/providers/transport';
import { isVaultLockedError } from '../../../app/secrets';
import { writeFileAtomic } from '../../../util/files';
import { INTERNET_ZONE, writeZoneMark } from '../../../util/zone-mark';
import { checksumOf, sha256 } from '../../../util/hash';
import { isWithinDirectory } from '../../../util/paths';
import { awaitedRefusal } from '../../../workspace/awaited-contents';
import { documentsFolderOf } from '../../../workspace/integrity';
import { assertAccord, minuteOf, previewMinute, rememberPreview, reserveAccord, type AccordWords } from '../accord';
import { OUTCOME_UNKNOWN } from '../mail-wire';
import { GraphTransportFailure, downloadPreauthorized, graphJson, graphProblem, type GraphRequest } from './graph';
import { MicrosoftService, type AccountRow } from './service';

/** Genre d'historique d'un dépôt de document (dans le projet) : nom du fichier et dossier, jamais le contenu ni une adresse. */
export const M365_FILE_ENTITY = 'm365_file';
/** Pages lues au plus d'une liste paginée de Graph (garde contre une pagination sans fin). */
const MAX_PAGES = 50;

/** Accord du dépôt (durée, usage unique) : règle commune des envois, `accord.ts`. */
const ACCORD: AccordWords = { done: 'Ce dépôt vient d’être fait', check: 'vérifiez le dossier dans Microsoft 365', again: 'Pour un nouveau dépôt' };

interface DepositInput {
  id: string;
  projectId: string;
  documentId: string;
  versionId?: string | undefined;
  driveId: string;
  folderId: string;
  remoteName?: string | undefined;
}

interface PlannerInput {
  id: string;
  projectId: string;
  planId: string;
  typeKey?: string | undefined;
  includeDone?: boolean | undefined;
}

interface FolderMeta {
  id: string;
  name: string | null;
  parentId: string | null;
  webUrl: string | null;
}

interface PlannerFields {
  due: string | null;
  start: string | null;
  description: string | null;
  labels: string[];
}

/** Champs de l'action remplis depuis une tâche Planner, selon les rôles du type (date pour l'échéance et le début). */
function plannerFields(def: MethodDefinition, type: ObjectTypeDef): PlannerFields {
  const field = (key: string | undefined, kinds: readonly string[]) => type.fields.find((f) => f.key === key && kinds.includes(f.type)) ?? null;
  const due = field(dueKey(def, type.key), ['date']);
  const start = field(type.roles?.start, ['date']);
  const description = field(type.roles?.description, ['longtext', 'text']);
  return {
    due: due?.key ?? null,
    start: start?.key ?? null,
    description: description?.key ?? null,
    labels: [due, start, description].filter((d): d is NonNullable<typeof d> => !!d).map((d) => d.label),
  };
}

export class MicrosoftSuiteService extends MicrosoftService {
  /** Compte connecté, à soi, avec l'usage demandé ; sinon refus net avant tout réseau. */
  private async using(id: string, use: 'files' | 'planner' | 'agenda'): Promise<AccountRow> {
    const r = await this.ready(id);
    if (!this.usesOf(r)[use]) {
      throw new PosError(
        'VALIDATION',
        use === 'agenda'
          ? 'Ce compte Microsoft 365 n’a pas été connecté pour l’agenda dans les deux sens (usage non coché à sa création) : ajoutez un compte avec cet usage. Rien n’a été lu ni écrit.'
          : use === 'files'
          ? 'Ce compte Microsoft 365 n’a pas été connecté pour les documents OneDrive et SharePoint (usage non coché à sa création) : ajoutez un compte avec cet usage. Rien n’a été lu ni envoyé.'
          : 'Ce compte Microsoft 365 n’a pas été connecté pour Planner (usage non coché à sa création) : ajoutez un compte avec cet usage. Rien n’a été lu.',
      );
    }
    return r;
  }

  /** Échange du port d'agenda (D-586, `agenda/graph-port.ts`) : compte à soi, connecté, avec l'usage « agenda ». */
  async agendaExchange(id: string, req: GraphRequest): ReturnType<MicrosoftService['graph']> {
    return this.graph((await this.using(id, 'agenda')).id, req);
  }

  /** Lecture JSON d'une cible de Graph ; refus lisible hors 200. */
  private async read(id: string, target: string, what: string): Promise<Record<string, unknown>> {
    const { status, res, secrets } = await this.graph(id, { method: 'GET', target });
    if (status !== 200) throw graphProblem(res, what, secrets);
    return graphJson(res);
  }

  /** Liste paginée de Graph (`value`, `@odata.nextLink`), bornée à `max` éléments. */
  private async readAll(id: string, first: string, what: string, max: number): Promise<{ values: unknown[]; truncated: boolean }> {
    const values: unknown[] = [];
    let target: string | null = first;
    for (let page = 0; target; page++) {
      if (page >= MAX_PAGES || values.length >= max) return { values: values.slice(0, max), truncated: true };
      const body = await this.read(id, target, what);
      if (!Array.isArray(body.value)) throw new PosError('CONFLICT', `${what} : réponse inattendue de Microsoft Graph (liste attendue).`);
      values.push(...body.value);
      const next: unknown = body['@odata.nextLink'];
      target = typeof next === 'string' && next ? next : null;
    }
    return { values: values.slice(0, max), truncated: values.length > max };
  }

  /* ---------------------------------------------------------------------------------------- Documents */

  async places(p: { id: string; siteSearch?: string | undefined }): Promise<M365Places> {
    const r = await this.using(p.id, 'files');
    const places: M365Place[] = [];
    const problems: string[] = [];
    const { status, res, secrets } = await this.graph(r.id, { method: 'GET', target: 'me/drive?$select=id,name,webUrl' });
    if (status === 200) {
      const own = readDrive(graphJson(res), null);
      if (own) places.push({ ...own, label: 'OneDrive' });
    } else if (status === 404) problems.push('Ce compte n’a pas d’espace OneDrive (licence ou réglage de l’organisation).');
    else throw graphProblem(res, 'Lecture du OneDrive', secrets);
    const q = p.siteSearch?.trim();
    if (q) {
      const found = await this.readAll(r.id, `sites?search=${encodeURIComponent(q)}&$select=id,displayName,name,webUrl&$top=${M365_SITES_MAX}`, 'Recherche des sites SharePoint', M365_SITES_MAX);
      if (found.truncated) problems.push(`Plus de ${M365_SITES_MAX} sites trouvés : seuls les ${M365_SITES_MAX} premiers sont montrés ; précisez le nom.`);
      const sites = found.values.map(readSite).filter((x): x is NonNullable<typeof x> => !!x);
      if (!sites.length) problems.push(`Aucun site SharePoint trouvé pour « ${q} » parmi ceux qui vous sont ouverts.`);
      for (const site of sites) {
        try {
          const drives = await this.readAll(r.id, `sites/${encodeURIComponent(site.id)}/drives?$select=id,name,webUrl`, `Bibliothèques du site « ${site.name} »`, 50);
          for (const d of drives.values) {
            const drive = readDrive(d, site.name);
            if (drive) places.push(drive);
          }
        } catch (e) {
          if (isVaultLockedError(e)) throw e;
          problems.push(scrubSecrets(errorMessages(e).join(' '), this.secretsOf(r.id)));
        }
      }
    }
    return { places, problems };
  }

  /** Dossier lu dans Microsoft 365 (identifiant réel, nom, parent) ; refus si l'élément n'est pas un dossier. */
  private async folderMeta(id: string, driveId: string, folderId: string): Promise<FolderMeta> {
    const target = folderId === 'root' ? `drives/${encodeURIComponent(driveId)}/root?$select=id,name,webUrl,folder,root,parentReference` : `drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(folderId)}?$select=id,name,webUrl,folder,root,parentReference`;
    const meta = await this.read(id, target, 'Lecture du dossier');
    const realId = typeof meta.id === 'string' && meta.id ? meta.id : null;
    if (!realId || !meta.folder || typeof meta.folder !== 'object') throw new PosError('VALIDATION', 'Cet élément n’est pas un dossier OneDrive ou SharePoint. Rien n’a été lu ni envoyé.');
    const isRoot = !!meta.root || folderId === 'root';
    const parent = meta.parentReference && typeof meta.parentReference === 'object' ? (meta.parentReference as Record<string, unknown>).id : undefined;
    return { id: realId, name: isRoot ? null : typeof meta.name === 'string' ? meta.name : null, parentId: !isRoot && typeof parent === 'string' && parent ? parent : null, webUrl: safeWebUrl(meta.webUrl) };
  }

  async folder(p: { id: string; driveId: string; folderId?: string | undefined }): Promise<M365Folder> {
    const r = await this.using(p.id, 'files');
    const meta = await this.folderMeta(r.id, p.driveId, p.folderId ?? 'root');
    const read = await this.readAll(r.id, childrenTarget(p.driveId, meta.id), 'Lecture du dossier', M365_FOLDER_MAX_ENTRIES);
    const entries = read.values.map(readDriveEntry).filter((x): x is NonNullable<typeof x> => !!x);
    const problems: string[] = [];
    const unreadable = read.values.length - entries.length;
    if (unreadable) problems.push(`${plural(unreadable, 'élément illisible écarté', 'éléments illisibles écartés')}.`);
    if (read.truncated) problems.push(`Dossier de plus de ${M365_FOLDER_MAX_ENTRIES} éléments : seuls les ${M365_FOLDER_MAX_ENTRIES} premiers sont montrés.`);
    return { driveId: p.driveId, folderId: meta.id, name: meta.name, parentId: meta.parentId, webUrl: meta.webUrl, entries: sortDriveEntries(entries), problems };
  }

  /** Version d'un document du projet, relue sur le disque et comparée à son empreinte. */
  private async versionOf(p: DepositInput): Promise<{ version: DocumentVersion; latest: number; bytes: Uint8Array; title: string }> {
    const doc = await this.ports.document(p.documentId);
    if (doc.item.projectId !== p.projectId) throw new PosError('VALIDATION', 'Ce document n’appartient pas à ce projet. Rien n’a été envoyé.');
    if (!doc.versions.length) throw new PosError('VALIDATION', 'Ce document n’a encore aucune version : rien à déposer.');
    const latest = Math.max(...doc.versions.map((v) => v.version));
    const version = p.versionId ? doc.versions.find((v) => v.id === p.versionId) : doc.versions.find((v) => v.version === latest);
    if (!version) throw new PosError('NOT_FOUND', 'Version du document introuvable. Rien n’a été envoyé.');
    if (version.awaited) throw awaitedRefusal(`Le fichier de la version ${version.version}`, version.awaited);
    if (!version.intact || !existsSync(version.absolutePath)) throw new PosError('CONFLICT', `Le fichier de la version ${version.version} a disparu ou a été modifié sur le disque : il n’est pas déposé.`);
    const size = statSync(version.absolutePath).size;
    if (size > M365_FILE_MAX_BYTES) throw new PosError('VALIDATION', `Fichier trop gros pour un dépôt (${Math.ceil(size / 1024 / 1024)} Mo ; ${M365_FILE_MAX_BYTES / 1024 / 1024} Mo au plus). Rien n’a été envoyé.`);
    const bytes = new Uint8Array(readFileSync(version.absolutePath));
    if (sha256(bytes) !== version.sha256) throw new PosError('CONFLICT', `Le fichier de la version ${version.version} ne correspond plus à son empreinte : il n’est pas déposé.`);
    return { version, latest, bytes, title: doc.item.title };
  }

  /** Tout ce que le dépôt remet à Graph, calculé de la même façon pour l'aperçu et pour l'envoi. */
  private async depositOutgoing(p: DepositInput, minute: string) {
    const r = await this.using(p.id, 'files');
    this.s.projects.assertWritable(this.s.projects.get(p.projectId));
    const { version, latest, bytes, title } = await this.versionOf(p);
    const fileName = p.remoteName ?? depositFileName(title, version.fileName);
    const issues = driveFileNameProblems(fileName);
    if (issues.length) throw new PosError('VALIDATION', `${issues.join(' ')} Rien n’a été envoyé.`);
    const folder = await this.folderMeta(r.id, p.driveId, p.folderId);
    // Un fichier du même nom ? Dit dès l'aperçu ; Microsoft refuse de toute façon le dépôt (jamais de remplacement).
    const probe = await this.graph(r.id, { method: 'GET', target: `drives/${encodeURIComponent(p.driveId)}/items/${encodeURIComponent(folder.id)}:/${encodeURIComponent(fileName)}?$select=id` });
    if (probe.status !== 200 && probe.status !== 404) throw graphProblem(probe.res, 'Lecture du dossier', probe.secrets);
    const nameTaken = probe.status === 200;
    const digest = sha256(bytes);
    const fingerprint = checksumOf({ kind: 'deposit', account: [r.id, r.client_id, r.graph, r.username], project: p.projectId, document: p.documentId, version: version.id, latest, sha256: digest, drive: p.driveId, folder: folder.id, fileName, minute });
    const content = checksumOf({ kind: 'deposit', account: r.id, project: p.projectId, sha256: digest, drive: p.driveId, folder: folder.id, fileName });
    return { r, version, latest, bytes, digest, fileName, folder, nameTaken, fingerprint, content };
  }

  async depositPreview(p: DepositInput): Promise<M365DepositPreview> {
    const minute = minuteOf(this.s.now());
    const o = await this.depositOutgoing(p, minute);
    rememberPreview(o.fingerprint, o.content, minute, this.s.now());
    return {
      destination: new URL(this.apiBase(o.r)).host,
      from: o.r.username ?? o.r.label,
      driveId: p.driveId,
      folderId: o.folder.id,
      folderName: o.folder.name ?? 'Racine de la bibliothèque',
      folderWebUrl: o.folder.webUrl,
      documentId: p.documentId,
      versionId: o.version.id,
      version: o.version.version,
      latestVersion: o.latest,
      fileName: o.fileName,
      size: o.bytes.byteLength,
      sha256: o.digest,
      nameTaken: o.nameTaken,
      fingerprint: o.fingerprint,
    };
  }

  async depositSend(p: DepositInput & { fingerprint: string }): Promise<M365Deposit> {
    const minute = previewMinute(p.fingerprint, this.s.now());
    const o = await this.depositOutgoing(p, minute ?? minuteOf(this.s.now()));
    assertAccord(p.fingerprint, minute, o.fingerprint, 'Le document, le dossier ou le compte');
    const reservation = reserveAccord(o.fingerprint, o.content, minute, this.s.now(), ACCORD);
    try {
      if (o.nameTaken) throw new PosError('CONFLICT', `Un fichier « ${o.fileName} » existe déjà dans ce dossier : il n’est jamais remplacé. Choisissez un autre nom ou un autre dossier. Rien n’a été envoyé.`);
      let status: number;
      let body: Record<string, unknown> = {};
      try {
        const sent = await this.graph(o.r.id, { method: 'PUT', target: uploadTarget(p.driveId, o.folder.id, o.fileName), headers: { 'content-type': 'application/octet-stream' }, body: o.bytes, long: true });
        status = sent.status;
        if (status === 409) throw new PosError('CONFLICT', `Un fichier « ${o.fileName} » existe déjà dans ce dossier : il n’a pas été remplacé. Rien n’a été envoyé.`);
        if (status >= 500) {
          reservation.consume('unknown', this.s.now());
          throw new PosError('CONFLICT', `${OUTCOME_UNKNOWN} : ${graphProblem(sent.res, 'Dépôt du document', sent.secrets).message} Le dépôt a pu aboutir : vérifiez le dossier avant de recommencer.`);
        }
        if (status !== 200 && status !== 201) throw graphProblem(sent.res, 'Dépôt du document', sent.secrets);
        body = graphJson(sent.res);
      } catch (e) {
        if (e instanceof GraphTransportFailure) {
          if (e.sent === 'maybe') reservation.consume('unknown', this.s.now());
          throw new PosError('CONFLICT', `${e.sent === 'maybe' ? `${OUTCOME_UNKNOWN} : ` : ''}${e.message}${e.sent === 'maybe' ? ' Le dépôt a pu aboutir : vérifiez le dossier avant de recommencer.' : ' Rien n’a été envoyé.'}`);
        }
        throw e;
      }
      const at = this.s.now();
      reservation.consume('sent', at);
      const where = o.folder.name ? `dossier « ${o.folder.name} »` : 'racine de la bibliothèque';
      // Le dépôt a abouti : une trace qui échoue ne le transforme pas en échec (il serait refait en double).
      let traced = true;
      try {
        this.s.tx(() =>
          this.s.record({
            projectId: p.projectId,
            entityKind: M365_FILE_ENTITY,
            entityId: p.documentId,
            action: 'deposited',
            data: { ref: 'Microsoft 365', title: o.fileName, summary: `Document « ${o.fileName} » (version ${o.version.version}, ${o.bytes.byteLength} octets) déposé dans le ${where} depuis ${o.r.username ?? 'le compte'} par Microsoft 365 (accord explicite ; aucun fichier remplacé)` },
          }),
        );
      } catch {
        traced = false;
      }
      const itemId = typeof body.id === 'string' && body.id.length <= 500 ? body.id : null;
      return { fileName: o.fileName, size: o.bytes.byteLength, sha256: o.digest, webUrl: safeWebUrl(body.webUrl), itemId, at, traced };
    } catch (e) {
      if (isVaultLockedError(e) || !PosError.is(e)) throw e;
      throw new PosError(e.code, scrubSecrets(e.message, this.secretsOf(o.r.id)));
    } finally {
      reservation.end();
    }
  }

  async fetchFile(p: { id: string; driveId: string; itemId: string; targetPath: string; overwrite?: boolean | undefined }): Promise<M365Fetched> {
    const r = await this.using(p.id, 'files');
    // Destination contrôlée avant tout réseau : chemin complet, hors de l'espace, jamais de remplacement sans accord.
    if (!isAbsolute(p.targetPath)) throw new PosError('VALIDATION', 'Choisissez où enregistrer le fichier (chemin complet).');
    const managed = [this.s.info.directory, documentsFolderOf(this.s.db)].filter((d): d is string => !!d);
    if (managed.some((d) => isWithinDirectory(d, p.targetPath))) throw new PosError('VALIDATION', 'Le fichier doit être enregistré hors du dossier de l’Espace de travail et du dossier des documents (ils sont gérés par Project OS). Ajoutez-le ensuite au projet depuis « Documents ».');
    const exists = existsSync(p.targetPath);
    if (exists && !statSync(p.targetPath).isFile()) throw new PosError('VALIDATION', 'Cet emplacement est un dossier : choisissez un nom de fichier.');
    if (exists && !p.overwrite) throw new PosError('CONFLICT', 'Ce fichier existe déjà sur ce poste : confirmez son remplacement, ou choisissez un autre nom. Rien n’a été écrit.');
    const meta = await this.read(r.id, `drives/${encodeURIComponent(p.driveId)}/items/${encodeURIComponent(p.itemId)}`, 'Lecture du fichier');
    if (!meta.file || typeof meta.file !== 'object') throw new PosError('VALIDATION', 'Cet élément n’est pas un fichier. Rien n’a été écrit.');
    const size = typeof meta.size === 'number' ? meta.size : 0;
    if (size > M365_FILE_MAX_BYTES) throw new PosError('VALIDATION', `Fichier trop gros pour une reprise (${Math.ceil(size / 1024 / 1024)} Mo ; ${M365_FILE_MAX_BYTES / 1024 / 1024} Mo au plus). Rien n’a été écrit.`);
    const url = meta['@microsoft.graph.downloadUrl'];
    if (typeof url !== 'string' || !url) throw new PosError('CONFLICT', 'Microsoft 365 n’a pas rendu d’adresse de téléchargement pour ce fichier. Rien n’a été écrit.');
    const bytes = await downloadPreauthorized(url, M365_FILE_MAX_BYTES);
    // La destination a pu changer pendant la lecture : contrôle refait juste avant l'écriture.
    const nowExists = existsSync(p.targetPath);
    if (nowExists && !p.overwrite) throw new PosError('CONFLICT', 'Ce fichier est apparu sur ce poste pendant la lecture : il n’est pas remplacé. Rien n’a été écrit.');
    writeFileAtomic(p.targetPath, bytes, { failure: 'Le fichier n’a pas pu être écrit sur ce poste.' });
    // Fichier venu d'ailleurs (D-377) : Office l'ouvre en lecture protégée.
    writeZoneMark(p.targetPath, INTERNET_ZONE);
    const name = typeof meta.name === 'string' && meta.name ? meta.name : basename(p.targetPath);
    return { filePath: p.targetPath, fileName: name, size: bytes.byteLength, sha256: sha256(bytes), replaced: nowExists };
  }

  /* ------------------------------------------------------------------------------------------ Planner */

  async plans(id: string): Promise<M365PlannerPlan[]> {
    const r = await this.using(id, 'planner');
    const read = await this.readAll(r.id, 'me/planner/plans?$select=id,title', 'Lecture des plans Planner', PLANNER_MAX_PLANS);
    return read.values
      .map(readPlan)
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }));
  }

  /** Tâches d'un plan et ce qu'elles deviendraient dans le projet : même calcul pour l'aperçu et la reprise. */
  private async plannerProposal(p: PlannerInput): Promise<{ preview: M365PlannerPreview; tasks: Map<string, PlannerTask>; type: ObjectTypeDef; keys: PlannerFields; buckets: Map<string, string> }> {
    const r = await this.using(p.id, 'planner');
    const project = this.s.projects.get(p.projectId);
    this.s.projects.assertWritable(project);
    const def = this.s.projects.methodOf(project);
    const type = p.typeKey ? findType(def, p.typeKey) : typesWithTrait(def, 'action')[0];
    if (!type || !type.traits.includes('action')) {
      throw new PosError('VALIDATION', p.typeKey ? `Le type « ${p.typeKey} » n’est pas un type d’action de la méthode du projet.` : 'La méthode de ce projet n’a pas de type d’action : les tâches Planner ne peuvent pas y être proposées.');
    }
    const plan = readPlan(await this.read(r.id, `planner/plans/${encodeURIComponent(p.planId)}?$select=id,title`, 'Lecture du plan Planner'));
    if (!plan) throw new PosError('CONFLICT', 'Réponse inattendue de Microsoft Graph (plan sans identifiant ni titre). Rien n’a été lu.');
    const bucketRead = await this.readAll(r.id, `planner/plans/${encodeURIComponent(p.planId)}/buckets?$select=id,name`, 'Lecture des compartiments Planner', 500);
    const buckets = new Map<string, string>();
    for (const b of bucketRead.values) {
      const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
      if (typeof o.id === 'string' && typeof o.name === 'string' && o.name.trim()) buckets.set(o.id, o.name.trim().slice(0, 200));
    }
    const taskRead = await this.readAll(r.id, `planner/plans/${encodeURIComponent(p.planId)}/tasks?$select=id,title,bucketId,percentComplete,dueDateTime,startDateTime`, 'Lecture des tâches Planner', PLANNER_MAX_TASKS);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const read = taskRead.values.map((t) => readTask(t, timeZone));
    const problems: string[] = [];
    const unreadable = read.filter((t) => !t).length;
    if (unreadable) problems.push(`${plural(unreadable, 'tâche illisible écartée', 'tâches illisibles écartées')} (sans identifiant ni titre).`);
    if (taskRead.truncated) problems.push(`Plan de plus de ${PLANNER_MAX_TASKS} tâches : seules les ${PLANNER_MAX_TASKS} premières sont lues.`);
    // Tâches déjà reprises dans ce projet (provenance Planner), à la corbeille comprises : jamais reproposées.
    const already = new Map<string, { itemId: string; ref: string; inTrash: boolean }>();
    for (const row of this.s.db.all<{ id: string; ref: string; deleted_at: string | null; task: string | null }>(
      "SELECT id, ref, deleted_at, json_extract(origin, '$.externalKey') AS task FROM items WHERE project_id = ? AND json_extract(origin, '$.externalSource') = ?",
      project.id,
      PLANNER_SOURCE,
    )) {
      if (row.task) already.set(row.task, { itemId: row.id, ref: row.ref, inTrash: !!row.deleted_at });
    }
    const tasks = new Map<string, PlannerTask>();
    const proposals: M365PlannerTaskProposal[] = [];
    let doneWithheld = 0;
    for (const t of read) {
      if (!t || tasks.has(t.id)) continue;
      const known = already.get(t.id) ?? null;
      if (!known && t.percentComplete >= 100 && !p.includeDone) {
        doneWithheld += 1;
        continue;
      }
      tasks.set(t.id, t);
      proposals.push({ taskId: t.id, title: t.title, bucket: t.bucketId ? (buckets.get(t.bucketId) ?? null) : null, due: t.due, start: t.start, progress: plannerProgress(t.percentComplete) as M365PlannerTaskProposal['progress'], already: known });
    }
    const filled = plannerFields(def, type);
    const fingerprint = checksumOf({ kind: 'planner', account: [r.id, r.client_id, r.graph, r.username], project: project.id, plan, type: type.key, filled, proposals });
    return {
      preview: { planId: plan.id, planTitle: plan.title, typeKey: type.key, typeLabel: type.label, filled: filled.labels, tasks: proposals, doneWithheld, problems, fingerprint },
      tasks,
      type,
      keys: filled,
      buckets,
    };
  }

  async plannerPreview(p: PlannerInput): Promise<M365PlannerPreview> {
    return (await this.plannerProposal(p)).preview;
  }

  async plannerImport(p: PlannerInput & { taskIds: string[]; fingerprint: string }): Promise<M365PlannerImport> {
    const { preview, tasks, type, keys, buckets } = await this.plannerProposal(p);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Le plan a changé dans Planner (ou dans le projet) depuis l’aperçu : revoyez l’aperçu. Rien n’a été ajouté.');
    const chosen = [...new Set(p.taskIds)];
    const byId = new Map(preview.tasks.map((t) => [t.taskId, t]));
    for (const id of chosen) {
      const t = byId.get(id);
      if (!t) throw new PosError('VALIDATION', 'Une tâche retenue ne figure pas dans l’aperçu : revoyez l’aperçu. Rien n’a été ajouté.');
      if (t.already) throw new PosError('CONFLICT', `La tâche « ${t.title} » est déjà reprise dans ce projet (${t.already.ref}${t.already.inTrash ? ', à la corbeille' : ''}) : elle n’est pas recréée. Rien n’a été ajouté.`);
    }
    const importId = newId();
    const created: M365PlannerImport['created'] = [];
    // Tout ou rien : une action refusée (règle de la méthode, projet fermé) annule les autres.
    this.s.tx(() => {
      for (const id of chosen) {
        const task = tasks.get(id)!;
        // Deux reprises lancées ensemble : la seconde voit ici la tâche déjà créée et annule tout.
        const twin = this.s.db.get<{ ref: string }>(
          "SELECT ref FROM items WHERE project_id = ? AND json_extract(origin, '$.externalSource') = ? AND json_extract(origin, '$.externalKey') = ?",
          p.projectId,
          PLANNER_SOURCE,
          id,
        );
        if (twin) throw new PosError('CONFLICT', `La tâche « ${task.title} » vient d’être reprise dans ce projet (${twin.ref}) : elle n’est pas recréée. Rien n’a été ajouté.`);
        const fields: FieldValues = {};
        if (keys.due && task.due) fields[keys.due] = task.due;
        if (keys.start && task.start) fields[keys.start] = task.start;
        if (keys.description) fields[keys.description] = plannerDescription(task, preview.planTitle, task.bucketId ? (buckets.get(task.bucketId) ?? null) : null);
        const item = this.s.items.create({
          projectId: p.projectId,
          typeKey: type.key,
          title: task.title,
          fields,
          origin: { kind: 'import', importId, sourceLabel: `${PLANNER_TOOL}, plan « ${preview.planTitle} »`, externalKey: task.id, externalSource: PLANNER_SOURCE, tool: PLANNER_TOOL },
          correlationId: importId,
        });
        created.push({ taskId: id, itemId: item.id, ref: item.ref, title: item.title });
      }
    });
    return { created };
  }
}
