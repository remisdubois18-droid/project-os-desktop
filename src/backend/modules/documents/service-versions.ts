/**
 * Documents — versions : lecture, écriture des fichiers de version, originaux gardés, copie de travail à ouvrir (US-053).
 */
import { inView, lstatSync } from '../../util/fs';
import { basename, dirname, extname } from 'node:path';
import type { ApiResult } from '../../../core/contracts/api';
import type { ApartVersionView, Binding, CommonDocument, DocumentDetail, DocumentSummary, DocumentVersion, GenerationReport, SearchHit, VersionSource, WorkingCopyStatus } from '../../../core/contracts/api/documents';
import type { FieldValues, Item, Project, Provenance } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { isDiagramFileName } from '../../../core/diagrams';
import { type LineageLink, NO_BASE, apartVersions, isStraight, lastCommon } from '../../../core/documents/lineage';
import { citedInWord } from '../../../core/documents/citations';
import { withoutSignature } from '../../../core/documents/missing-marker';
import { excerptOfPhrase, searchFold } from '../../../core/domain/search-text';
import { MAX_ONE_INPUT_BYTES } from '../../../core/documents/one';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { findState, findType, findWorkflow, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { writeFileAtomic } from '../../util/files';
import { presentSync, writeRefusal } from '../../util/temp-files';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { rethrowSilence } from '../../util/temp-files';
import { ZipReader } from '../../util/zip';
import { adapterFor } from './adapters';
import { noteGeneratedOrigin } from './origin-mark';
import { folderSilence, missingRefusal } from './folder';
import { DIAGRAM_ELSEWHERE, isToolCapacityError, previewTooLarge, READ_TOOL_MAX_BYTES } from './package';
import { PackageDigestRefusal, packageDigests } from './package';
import { packageDiff, packageFormatOf } from '../../../core/documents/package-diff';
import { PACKAGE_DIFF_LIMITS, type VersionChanges, type VersionMerge, type VersionOriginal } from '../../../core/contracts/api/documents';
import { readerFor } from './readers';
import { ONE_TOO_LARGE_NOTE, oneBeyondReader } from './one';
import { DOCUMENT_RECORD_LIMITS } from '../../../core/contracts/api/documents';
import { DOCUMENT_ENTITY, type ConvertedPieceText, type DetailsRow, type PreparedPieceContent, type ReferenceValues, type TemplateRow, type VersionPlan, type VersionRow, WRITE_FAILURE, fileSize, missingVersion, publicReport, readDigest, versionRead, workingFileName } from './service-support';
import { type KeptOriginal, type OriginalAnchor, type StagedFile, capacityNote, copyCheckedTo, copyToNewFile, publishVersionFile, removeLink, removeQuietly, removeTemp, replaceWithFile, tempBeside } from './copy-io';
import { shownNote } from '../../util/pdf-text';
import { DocumentRendering } from './service-rendering';
import { wasShared } from '../../workspace/shared-projects';
import { projectFoldersOf } from '../../workspace/project-folders';
import { keptDocument, originalContents, originalRel } from '../../workspace/document-contents';
import { awaitedField, awaitedRefusal, awaitedState } from '../../workspace/awaited-contents';
import { setAsideUncitedVersion } from '../../workspace/orphan-files';

/** Fichier du dossier d'un projet : là, ou vraiment absent. Un serveur qui tombe est un refus, jamais une absence (`existsSync` confond les deux). */
export function presentIn(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (e) {
    if (['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) return false;
    throw new PosError('NOT_FOUND', 'Le dossier du projet ne répond plus : rien n’a été ouvert ni écrit. Vérifiez la connexion, puis recommencez.', { projectFolder: true, path });
  }
}

/** Copie de travail : là, ou vraiment absente. Un partage coupé est un refus : recréée ou retirée à tort, elle perdrait des modifications. */
function copyThere(path: string): boolean {
  try {
    return presentSync(path);
  } catch (e) {
    throw writeRefusal(e, path, WRITE_FAILURE);
  }
}

/** Document ouvert dans un logiciel sans fichier de verrou : tenu pour ouvert d'ici pendant ce délai. */
const OPENING_KEPT_MS = 7 * 86_400_000;
/** Tant qu'un logiciel tient le document, ce délai repart, une fois par jour. */
const OPENING_RENEWED_MS = 86_400_000;
/** Dossier tenu à plusieurs : après l'ouverture de Project OS, attente de ce que les collègues ont écrit pendant qu'il était fermé. */
export const DOCUMENT_TIMES = { backMs: 2 * 60_000 };
const VERSIONS_SEEN = 'versions_seen';
const lineageOf = (r: VersionRow) => ({ id: r.id, version: Number(r.version), base: r.made_from, sha256: r.sha256 });

/** Couche des versions du service des documents (voir `service.ts`). */
export abstract class DocumentVersions extends DocumentRendering {
  private readonly startedAt = Date.parse(this.s.now());

  /**
   * État de la copie de travail par rapport à la dernière version. `reuse` : empreinte mémorisée admise (voir
   * `checkFile`) — affichage (fiche, liste, recherche) et relevé automatique au retour (`oneExternalSnapshot` en mode
   * `automatic`) ; sans `reuse` : décision prise sur les octets relus (demande de la personne, conservation). Une copie présente mais illisible est montrée absente (le contrat n'a pas d'autre état) : une décision
   * qui doit l'en distinguer lit `checkFile` (`syncOne`).
   */
  protected workingStatus(details: DetailsRow | undefined, latest: VersionRow | undefined, reuse: boolean): WorkingCopyStatus {
    if (!details || !latest) return 'unchanged';
    // Dossier du projet coupé : ni absente, ni perdue. Rien n'est lu.
    if (this.projectPlace(details.working_path) !== null && this.folderRefusal(details.project_id) !== null) return 'unreachable';
    // Copie remplacée par un lien, ou dans un dossier remplacé par un lien : jamais lue ; recréée à l'ouverture si seule la
    // copie est un lien (sinon l'ouverture est refusée : bandeau alors inexact, limite dite).
    if (this.copyLink(details.working_path)) return 'missing';
    let check = this.checkCopy(details, latest, reuse);
    // Dossier tenu à plusieurs : une copie remplacée par une version d'un collègue n'est pas une modification.
    if (check === 'different' && this.versionInFolder(details, reuse) !== null) check = 'same';
    // Présent mais illisible (tenu par un autre logiciel, serveur qui tombe) : dans le dossier d'un projet, jamais dit introuvable.
    if (check === 'unreadable' && this.projectPlace(details.working_path) !== null) return 'unreachable';
    // Même règle pour le dossier des documents : quand il ne répond plus, aucun fichier n'est dit supprimé.
    if ((check === 'missing' || check === 'unreadable') && this.projectPlace(details.working_path) === null && folderSilence(this.s.db) !== null) return 'unreachable';
    if (check === 'different') return this.isDamagedCopy(details, latest) ? 'damaged' : 'modified';
    return check === 'same' ? 'unchanged' : 'missing';
  }

  protected toVersion(r: VersionRow): DocumentVersion {
    const path = this.contentPath(r, 'document_versions');
    const intact = this.checkFile(path, r, true) === 'same';
    return {
      id: r.id,
      documentId: r.document_id,
      version: Number(r.version),
      source: r.source,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath: path,
      size: Number(r.size),
      sha256: r.sha256,
      templateVersionId: r.template_version_id,
      report: publicReport(parseJson<GenerationReport | null>(r.report, null)),
      stateAtCreation: r.state_at_creation,
      note: shownNote(r.note),
      createdAt: r.created_at,
      createdBy: r.created_by,
      // Affichage (marque « fichier altéré », boutons) : empreinte mémorisée admise ; ouverture, aperçu et exports
      // passent par `pathToOpen`/`versionFile`, les divergences et la recréation de la copie de travail par un contrôle
      // propre, qui relisent les octets. Aucun code du serveur ne décide sur `intact`.
      intact,
      ...(intact ? {} : awaitedField(this.s.db, r.sha256, { source: 'document_versions', owner: r.id })),
      // D-288 (Doc-F, ajout) : fichier d'origine gardé d'une version importée par conversion.
      ...this.originalField(r.document_id, r.id),
      // D-288 (doc-h2, ajout) : provenance d'une version fusionnée (deux versions de départ, version commune).
      ...this.mergeField(r.document_id, r.id),
    };
  }

  protected summary(item: Item, def: MethodDefinition, details: DetailsRow | undefined, versions: VersionRow[]): DocumentSummary {
    const type = findType(def, item.typeKey);
    const latest = versions[versions.length - 1];
    const template = details?.template_id ? this.s.db.get<TemplateRow>('SELECT * FROM document_templates WHERE id = ?', details.template_id) : undefined;
    const category = stateCategory(def, item.typeKey, item.state);
    const validated = category === 'done' ? this.lastValidatedVersion(item, def, versions) : null;
    return {
      item,
      typeLabel: type?.label ?? item.typeKey,
      stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? item.state,
      category,
      templateId: details?.template_id ?? null,
      templateName: template?.name ?? null,
      currentVersion: latest ? Number(latest.version) : null,
      ...(latest ? { currentVersionId: latest.id } : {}),
      archived: !!details?.archived_at,
      ...(details?.common_at ? { common: true as const } : {}),
      workingCopy: this.workingStatus(details, latest, true),
      awaitingReview: validated !== null && latest !== undefined && Number(latest.version) > validated,
      updatedAt: latest && latest.created_at > item.updatedAt ? latest.created_at : item.updatedAt,
      ...this.apartField(item.id, versions),
    };
  }

  list(projectId: string, includeArchived = false): DocumentSummary[] {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const typeKeys = typesWithTrait(def, 'document').map((t) => t.key);
    // Conservation : un document déjà géré reste listé même si son type n'a plus le trait « document ».
    const managed = new Set(this.s.db.all<{ document_id: string }>('SELECT document_id FROM document_details WHERE project_id = ?', projectId).map((r) => r.document_id));
    if (typeKeys.length === 0 && managed.size === 0) return [];
    return this.s.items
      .listReadable({ projectId })
      .filter((i) => typeKeys.includes(i.typeKey) || managed.has(i.id))
      .map((item) => this.summary(item, def, this.details(item.id), this.versionRows(item.id)))
      .filter((d) => includeArchived || !d.archived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /** Documents montrés dans tous les projets (D-1083), hors corbeille et hors archives, dans l'ordre des titres. */
  commons(): CommonDocument[] {
    return this.s.db
      .all<CommonDocument>(
        `SELECT d.document_id AS documentId, i.ref, i.title, p.id AS projectId, p.name AS projectName
           FROM document_details d JOIN items i ON i.id = d.document_id JOIN projects p ON p.id = d.project_id
          WHERE d.common_at IS NOT NULL AND d.archived_at IS NULL AND i.deleted_at IS NULL AND p.deleted_at IS NULL`,
      )
      .sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true }) || a.documentId.localeCompare(b.documentId));
  }

  get(documentId: string): DocumentDetail {
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    const base = this.summary(c.item, c.def, c.details, rows);
    return {
      ...base,
      archivedAt: c.details?.archived_at ?? null,
      archivedBy: c.details?.archived_by ?? null,
      workingPath: c.details ? this.abs(c.details.working_path) : null,
      ...(c.details && this.projectPlace(c.details.working_path) !== null ? { inProjectFolder: true } : {}),
      versions: rows.map((r) => this.toVersion(r)),
      lastValidatedVersion: this.lastValidatedVersion(c.item, c.def, rows),
      lastValidatedStateLabel: this.lastValidation(c.item, c.def, rows)?.stateLabel ?? null,
      ...this.staleBase(documentId, base.workingCopy, rows),
      ...(base.workingCopy === 'missing' && c.details && this.projectPlace(c.details.working_path) === null && !this.hadCopy(documentId) ? { workingCopyNeverMade: true } : {}),
    };
  }

  /**
   * Port de lecture de la preuve exigée au jalon (mandat D-288, L2.4-c, L2.4-d ; `provideDocumentEvidence` du noyau) : pour chaque
   * élément cité qui est un document géré, nombre de versions, version courante et version validée, par les mêmes règles que la fiche
   * du document (`get`). Lecture seule : ni copie de travail relue, ni fichier touché ; un élément qui n'est pas un document est absent.
   */
  evidenceFacts(documentIds: readonly string[]): Map<string, { versions: number; currentVersion: number | null; lastValidatedVersion: number | null }> {
    const out = new Map<string, { versions: number; currentVersion: number | null; lastValidatedVersion: number | null }>();
    for (const id of documentIds) {
      let c: ReturnType<DocumentVersions['docContext']>;
      try {
        c = this.docContext(id);
      } catch (e) {
        if (e instanceof PosError) continue;
        throw e;
      }
      const rows = this.versionRows(id);
      out.set(id, { versions: rows.length, currentVersion: rows.length > 0 ? Number(rows[rows.length - 1]!.version) : null, lastValidatedVersion: this.lastValidatedVersion(c.item, c.def, rows) });
    }
    return out;
  }

  /**
   * Copie de travail **modifiée** qui part d'une version plus ancienne que la dernière (une version est arrivée d'un autre
   * poste depuis) : « votre copie part de la version N ; la version M est arrivée ». Sans objet (champ absent) pour une copie
   * intacte (rafraîchie à l'ouverture) ou qui part de la dernière version.
   */
  protected staleBase(documentId: string, status: WorkingCopyStatus, rows: VersionRow[]): { workingCopyBase: { version: number; latestVersion: number } } | Record<string, never> {
    const latest = rows[rows.length - 1];
    const base = (status === 'modified' || status === 'damaged') && latest ? this.baseOf(documentId) : null;
    const from = base ? rows.find((r) => r.id === base.versionId) : undefined;
    return from && latest && Number(from.version) < Number(latest.version) ? { workingCopyBase: { version: Number(from.version), latestVersion: Number(latest.version) } } : {};
  }

  /**
   * Versions faites en même temps que la branche en cours, et pas reprises par elle (D-538) : rien n'est perdu ni remplacé, mais la
   * dernière version ne les contient pas. Elles se montrent jusqu'à une fusion, ou jusqu'à ce qu'une personne dise les avoir vues.
   */
  protected apart(documentId: string, rows: VersionRow[]): ApartVersionView[] {
    const lines = rows.map(lineageOf);
    if (isStraight(lines)) return [];
    const byId = new Map(rows.map((r) => [r.id, r]));
    return apartVersions(lines, this.lineageLinks(documentId)).map((a) => {
      const row = byId.get(a.id)!;
      const common = a.common === null ? undefined : byId.get(a.common);
      return { versionId: a.id, version: Number(row.version), createdBy: row.created_by, createdAt: row.created_at, common: common ? Number(common.version) : null, commonId: common?.id ?? null };
    });
  }

  /** Dernière version que ces deux versions ont en commun : `b` elle-même quand `a` la reprend. Sans version commune, `b`. */
  protected commonVersion(documentId: string, a: string, b: string): string {
    return lastCommon(this.versionRows(documentId).map(lineageOf), this.lineageLinks(documentId), a, b) ?? b;
  }

  private apartField(documentId: string, rows: VersionRow[]): { apart?: ApartVersionView[] } {
    const apart = this.apart(documentId, rows);
    return apart.length > 0 ? { apart } : {};
  }

  /** Fusions, et versions qu'une personne a dit avoir vues : lues dans l'historique, qui voyage avec le projet. */
  private lineageLinks(documentId: string): LineageLink[] {
    const rows = this.s.db.all<{ action: string; data: string | null }>(
      `SELECT action, data FROM events WHERE entity_id = ? AND entity_kind = 'document' AND (action = 'documents.${VERSIONS_SEEN}' OR (action = 'documents.version_imported' AND data LIKE '%"merge":%')) ORDER BY seq`,
      documentId,
    );
    return rows.flatMap((r) => {
      const data = parseJson<{ merge?: { versionId?: unknown; ids?: unknown }; versionId?: unknown; seen?: unknown } | null>(r.data, null);
      const [version, seen] = r.action === `documents.${VERSIONS_SEEN}` ? [data?.versionId, data?.seen] : [data?.merge?.versionId, data?.merge?.ids];
      if (typeof version !== 'string' || !Array.isArray(seen)) return [];
      return seen.filter((s): s is string => typeof s === 'string').map((s) => ({ version, seen: s }));
    });
  }

  /**
   * Version qu'une personne pouvait lire quand elle change le statut d'un document (`itemTransitionFacts`) : jamais une version dont le fichier n'est
   * pas encore arrivé. `null` : cet élément n'est pas un document géré.
   */
  versionInView(documentId: string): { versionId: string | null } | null {
    return this.details(documentId) ? { versionId: this.versionRows(documentId).findLast((r) => awaitedState(this.s.db, r.sha256, { source: 'document_versions', owner: r.id }) === null)?.id ?? null } : null;
  }

  /** « J'ai vu ces versions » : la version en cours tient compte d'elles. Refusé si la liste a changé depuis l'affichage. */
  keepCurrentVersion(p: { documentId: string; versionId: string; seen: string[] }): DocumentDetail {
    this.inOneInstant(() => {
      const c = this.docContext(p.documentId);
      this.assertDocWritable(c);
      const rows = this.versionRows(p.documentId);
      const latest = rows.at(-1);
      const apart = this.apart(p.documentId, rows);
      const chosen = p.seen.map((id) => apart.find((a) => a.versionId === id));
      if (latest === undefined || latest.id !== p.versionId || chosen.some((a) => a === undefined)) {
        throw new PosError('CONFLICT', 'Les versions de ce document ont changé depuis l’affichage : rien n’a été enregistré. Regardez-les de nouveau.');
      }
      // Dire « vue » une version que personne n'a pu ouvrir ici réglerait la question pour toute l'équipe. Un fichier qui n'arrivera plus ne la bloque pas.
      const toCome = rows.find((r) => (r === latest || p.seen.includes(r.id)) && awaitedState(this.s.db, r.sha256, { source: 'document_versions', owner: r.id }) === 'coming');
      if (toCome) throw awaitedRefusal(`Le fichier de la version ${toCome.version}`, 'coming');
      const numbers = chosen.map((a) => a!.version);
      this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, VERSIONS_SEEN, `Version ${latest.version} gardée comme version en cours ; ${numbers.length > 1 ? 'versions' : 'version'} ${numbers.join(', ')} conservée${numbers.length > 1 ? 's' : ''} dans la liste`, {
        ref: c.item.ref,
        versionId: latest.id,
        seen: p.seen,
      });
    });
    return this.get(p.documentId);
  }

  /**
   * Version validée : la plus récente version en place lorsque le document est entré dans un état de catégorie
   * « terminé » (d'après l'historique des transitions). Une version validée reste consultable (UC-27).
   */
  protected lastValidatedVersion(item: Item, def: MethodDefinition, rows: VersionRow[]): number | null {
    return this.lastValidation(item, def, rows)?.version ?? null;
  }

  /** Dernière validation : version en place au passage à un état de catégorie `done`, et libellé de cet état. */
  protected lastValidation(item: Item, def: MethodDefinition, rows: VersionRow[]): { version: number; stateLabel: string } | null {
    const wf = findWorkflow(def, item.typeKey);
    if (!wf || rows.length === 0) return null;
    const doneStates = new Set(wf.states.filter((s) => s.category === 'done').map((s) => s.key));
    const events = this.s.history.list({ entityId: item.id, limit: 100_000 });
    let validated: { version: number; stateLabel: string } | null = null;
    for (const e of events) {
      if (e.action !== 'transitioned') continue;
      const to = e.changes.find((ch) => ch.field === 'state')?.after;
      if (typeof to !== 'string' || !doneStates.has(to)) continue;
      // D-538 : la version que la personne voyait est notée avec le statut. Avant ce suivi, la date décide ; elle se tromperait d'une version écrite
      // ailleurs et arrivée depuis.
      const seen = (e.data as { versionId?: unknown } | null)?.versionId;
      const current = seen === undefined ? rows.filter((r) => r.created_at <= e.at).pop() : rows.find((r) => r.id === seen);
      if (current && (validated === null || Number(current.version) > validated.version)) {
        validated = { version: Number(current.version), stateLabel: wf.states.find((st) => st.key === to)?.label ?? to };
      }
    }
    return validated;
  }

  /** Crée l'objet document (noyau) et ses compléments ; retourne l'objet. */
  protected createDocumentItem(
    project: Project,
    type: ObjectTypeDef,
    title: string,
    fields: FieldValues | undefined,
    templateId: string | null,
    extension: string,
    origin?: Provenance,
    /** Nom de la copie de travail imposé (rejeu : celui de l'origine) ; sinon dérivé de la référence et du titre. */
    workingName?: string,
  ): Item {
    const item = this.s.items.create({ projectId: project.id, typeKey: type.key, title, fields: fields ?? {}, ...(origin ? { origin } : {}) });
    const workingPath = `files/documents/${item.id}/${workingName ?? `${workingFileName(item.ref, title)}${extension}`}`;
    this.s.db.run(
      `INSERT INTO document_details (document_id, project_id, template_id, working_path, archived_at, archived_by, created_at, created_by)
       VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
      item.id,
      project.id,
      templateId,
      workingPath,
      this.s.now(),
      this.s.actor.name,
    );
    return item;
  }

  protected nextVersion(documentId: string): number {
    const row = this.s.db.get<{ v: number | null }>('SELECT MAX(version) AS v FROM document_versions WHERE document_id = ?', documentId);
    return Number(row?.v ?? 0) + 1;
  }

  protected versionPath(details: DetailsRow, version: number): { relativePath: string; fileName: string } {
    const working = basename(details.working_path);
    const fileName = `v${version}-${working}`;
    return { relativePath: `files/documents/${details.document_id}/versions/${fileName}`, fileName };
  }

  protected insertVersion(v: {
    id: string;
    documentId: string;
    version: number;
    source: VersionSource;
    fileName: string;
    relativePath: string;
    /** Taille et empreinte des octets du fichier de version, tels qu'écrits. */
    stored: { size: number; sha256: string };
    templateVersionId: string | null;
    bindings: Binding[] | null;
    referenceValues: ReferenceValues | null;
    report: GenerationReport | null;
    text: string;
    state: string | null;
    note: string | null;
    projectId: string;
    /** Version dont celle-ci part (`NO_BASE` : aucune). */
    base: string;
  }): void {
    this.s.db.run(
      `INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, template_version_id, bindings, reference_values, report,
        content_text, state_at_creation, note, created_at, created_by, project_id, made_from)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      v.id,
      v.documentId,
      v.version,
      v.source,
      v.fileName,
      v.relativePath,
      v.stored.size,
      v.stored.sha256,
      v.templateVersionId,
      v.bindings ? JSON.stringify(v.bindings) : null,
      v.referenceValues ? JSON.stringify(v.referenceValues) : null,
      v.report ? JSON.stringify(v.report) : null,
      v.text,
      v.state,
      v.note,
      this.s.now(),
      this.s.actor.name,
      v.projectId,
      v.base,
    );
  }

  /**
   * Aperçu du texte d'une version de document (mission 4 de L) : paragraphes lus par l'adaptateur de son format ou par
   * un lecteur en lecture seule ; format sans lecture : refus expliqué.
   */
  previewFile(
    documentId: string,
    versionId?: string,
    /** Version déjà résolue (`versionFile`) : l'empreinte n'est pas recalculée (MC20-L-9). */
    resolved?: { path: string; version: number; fileName: string },
  ): { version: number; fileName: string; paragraphs: string[] } {
    const v = resolved ?? this.versionFile(documentId, versionId);
    if (extname(v.fileName).toLowerCase() === '.one') throw new PosError('UNSUPPORTED', 'L’aperçu OneNote nécessite le lecteur asynchrone ; aucun texte partiel n’est affiché.');
    const reader = readerFor(v.fileName);
    let adapter;
    if (!reader) {
      try {
        adapter = adapterFor(v.fileName);
      } catch {
        // `.mpp` binaire : non pris en charge par décision (UC-06) ; la conduite est dite, pas seulement l'absence de lecteur.
        if (extname(v.fileName).toLowerCase() === '.mpp') {
          throw new PosError('UNSUPPORTED', `Aperçu indisponible : le format .mpp (Microsoft Project binaire) n’est pas pris en charge. Enregistrez le planning en XML de projet ou en MPX depuis l’outil de planification, puis ajoutez ce fichier (le fichier « ${v.fileName} » est conservé tel quel).`, { fileName: v.fileName });
        }
        if (isDiagramFileName(v.fileName)) throw new PosError('UNSUPPORTED', DIAGRAM_ELSEWHERE, { fileName: v.fileName });
        throw new PosError('UNSUPPORTED', `Aperçu indisponible : le format de « ${v.fileName} » n’est pas lu par Project OS (voir « Types de fichiers lus »). Ouvrez le fichier dans l’éditeur du poste.`, { fileName: v.fileName });
      }
    }
    // Capacité de l'outil de lecture (D-SD-5 : celle de l'outil, jamais celle du document) : aperçu indisponible, dit
    // avant toute lecture ; le document reste entier.
    if (fileSize(v.path) > READ_TOOL_MAX_BYTES) throw previewTooLarge(v.fileName);
    let paragraphs: string[];
    try {
      paragraphs = reader ? reader.paragraphs(v.path) : (adapter!.shownText?.(v.path) ?? adapter!.read(v.path).text).split('\n');
    } catch (e) {
      if (isToolCapacityError(e)) throw previewTooLarge(v.fileName);
      throw e;
    }
    return { version: v.version, fileName: v.fileName, paragraphs };
  }

  /**
   * Contenu d'un document importé : octets préparés par un lecteur asynchrone (`.one`), ou fichier choisi copié **en flux**
   * dans l'espace (`StagedFile`, jamais chargé en mémoire), sans borne de taille (D-SD-5 : aucune limite de taille d'un
   * document en usage individuel). La capacité d'un outil de lecture ne refuse jamais le document : au-delà, son texte
   * est vide et la note de version le dit (`capacityNote`). Un `.one` garde son texte vérifié par le lecteur jusqu'à sa
   * capacité (16 Mio) : de 16 Mio au plus, il n'est accepté qu'avec les octets préparés par le lecteur ; au-delà (D-SD-14 A,
   * T2c), il est copié en flux sans lecteur, sans texte, avec la note de la décision (`ONE_TOO_LARGE_NOTE`), à condition
   * que la taille relevée avant la copie **et** celle des octets copiés dépassent 16 Mio. Des octets préparés de plus de
   * 16 Mio restent refusés : le lecteur ne peut pas les avoir lus. L'appelant retire le fichier copié s'il n'est pas
   * publié (`removeTemp`).
   * D234-IMPORT-DOCUMENT-SANS-LIEN (décision du propriétaire, section D-226, point 16, option (a)) : un fichier choisi sous le
   * dossier des documents ou celui de l'espace, par son chemin ou son chemin réel, est copié sur le descripteur contrôlé, jamais
   * à travers un lien, une jonction hors de sa place ni un second nom (`stageChosenImport`), et son texte de recherche est tiré de
   * la copie écrite. Un fichier choisi ailleurs est copié et lu comme avant, lien compris (point 17 (d) : le choix de la personne).
   */
  protected importedContent(sourcePath: string, converted?: ConvertedPieceText | PreparedPieceContent, original?: string): { content: Buffer | StagedFile; text: string; note: string | null; original: KeptOriginal | null } {
    // D-288 (Doc-F, ajout) : fichier d'origine d'un ancien format converti (D-305), copié tel quel avant tout le reste ; retiré
    // par l'appelant (`discard`) s'il n'est pas gardé, et ici si l'import échoue avant de rendre la main.
    const kept = original === undefined ? null : this.stageOriginal(original);
    try {
      return { ...this.importedBody(sourcePath, converted), original: kept };
    } catch (e) {
      if (kept) removeTemp(kept.path);
      throw e;
    }
  }

  protected importedBody(sourcePath: string, converted?: ConvertedPieceText | PreparedPieceContent): { content: Buffer | StagedFile; text: string; note: string | null } {
    if (converted && 'bytes' in converted) {
      if (converted.sourceName !== basename(sourcePath) || sha256(converted.bytes) !== converted.sha256) throw new PosError('CONFLICT', 'Les octets préparés du document ne correspondent plus à la lecture. Relancez l’import.');
      if (extname(sourcePath).toLowerCase() === '.one' && converted.bytes.length > MAX_ONE_INPUT_BYTES) {
        throw new PosError(
          'VALIDATION',
          `Le fichier OneNote pèse ${Math.ceil(converted.bytes.length / 1024 / 1024)} Mio, au-delà de la capacité du lecteur OneNote (${MAX_ONE_INPUT_BYTES / 1024 / 1024} Mio) : il ne peut pas être enregistré sans texte vérifié. Aucun document n’a été créé.`,
          { size: converted.bytes.length, maxBytes: MAX_ONE_INPUT_BYTES },
        );
      }
      return { content: converted.bytes, text: converted.text, note: converted.note };
    }
    // Un appel direct ne doit pas contourner le lecteur asynchrone et enregistrer un ONE lisible sans index vérifié : seul
    // un fichier ordinaire de plus de 16 Mio, relevé sans suivre les liens, prend le chemin « trop gros pour le lecteur ».
    const isOne = extname(sourcePath).toLowerCase() === '.one';
    const oneRefusal = () => new PosError('UNSUPPORTED', 'L’import OneNote nécessite le lecteur asynchrone. Aucun document n’a été créé.');
    if (isOne && (converted || !oneBeyondReader(sourcePath))) throw oneRefusal();
    // D234-IMPORT-DOCUMENT-SANS-LIEN : source choisie sous une racine (par le texte ou le chemin réel), copiée sur le descripteur
    // contrôlé, jamais lue à travers un lien ni un second nom (`stageChosenImport`) ; hors des racines (`null`), rien ne change.
    const newTemp = (): string => this.provisional('files/documents', '.import-');
    const notRead = () => new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: sourcePath });
    if (isOne) {
      let staged = this.stageChosenImport(sourcePath, newTemp, false);
      if (staged === null) {
        const temp = newTemp();
        const copied = copyToNewFile(sourcePath, temp, 'le document n’a pas été importé', { noFollow: true });
        if (typeof copied !== 'object') throw notRead();
        staged = { path: temp, ...copied };
      }
      // Fichier remplacé par un plus petit entre le relevé et la copie : il relève du lecteur, refus comme avant.
      if (staged.size <= MAX_ONE_INPUT_BYTES) {
        removeTemp(staged.path);
        throw oneRefusal();
      }
      return { content: staged, text: '', note: ONE_TOO_LARGE_NOTE };
    }
    const controlled = this.stageChosenImport(sourcePath, newTemp, true);
    let staged: StagedFile;
    if (controlled !== null) staged = controlled;
    else {
      fileSize(sourcePath);
      const temp = newTemp();
      // SEC-N11 (D-425) : hors des racines aussi, la source n'est jamais lue à travers un lien (refusée plus tôt par le gestionnaire).
      const copied = copyToNewFile(sourcePath, temp, 'le document n’a pas été importé', { noFollow: true });
      if (typeof copied !== 'object') throw notRead();
      staged = { path: temp, ...copied };
    }
    try {
      // Le texte de recherche est tiré de la copie écrite, jamais d'une relecture du chemin choisi (même forme que le relevé
      // d'une copie de travail, `prepareReleve`) ; hors des racines aussi depuis SEC-N11 (D-425).
      const text = converted?.text ?? this.textOf(staged.path, sourcePath);
      return { content: staged, text, note: converted ? converted.note : capacityNote(sourcePath, staged.size) };
    } catch (e) {
      removeTemp(staged.path);
      throw e;
    }
  }

  /**
   * Version décidée avant toute écriture : numéro, chemin (dérivé), identifiant (`newEntityId()`, imposé au rejeu, C2),
   * empreinte. `content` : octets en mémoire, ou fichier déjà copié en flux (`StagedFile`).
   */
  protected planFileVersion(item: Item, details: DetailsRow, content: Buffer | StagedFile, source: VersionSource, text: string, note: string | null, number: number): VersionPlan {
    const { relativePath, fileName } = this.versionPath(details, number);
    return {
      id: this.s.newEntityId(),
      number,
      source,
      fileName,
      relativePath,
      stored: Buffer.isBuffer(content) ? { size: content.length, sha256: sha256(content) } : { size: content.size, sha256: content.sha256 },
      content,
      templateVersionId: null,
      bindings: null,
      referenceValues: null,
      report: null,
      text,
      state: item.state,
      note: this.recordableNote(note),
    };
  }

  /**
   * Note de version telle que l'opération « enregistrer » la porte (rognée, bornée à `DOCUMENT_RECORD_LIMITS.note`) : la
   * ligne locale est écrite avec cette même valeur, pour qu'elle soit identique à l'octet sur tous les postes (C9).
   */
  protected recordableNote(note: string | null): string | null {
    const trimmed = note?.trim().slice(0, DOCUMENT_RECORD_LIMITS.note).trim();
    return trimmed ? trimmed : null;
  }

  /**
   * D-461 (suite de D-420) : un fichier déjà au nom de la nouvelle version, resté sans sa ligne après un arrêt brutal pendant
   * l'enregistrement d'une version précédente, bloquait cette version (« Un fichier de version existe déjà… ») jusqu'à sa mise de
   * côté à une ouverture 24 h plus tard. Il est mis de côté maintenant s'il est prouvé qu'aucune ligne ne le cite
   * (`setAsideUncitedVersion`, règles du relevé des fichiers sans propriétaire), avec une ligne au Journal ; sinon rien ne bouge et
   * l'écriture garde son refus. Lu dans la transaction de la version : aucun autre enregistrement ne peut s'intercaler.
   */
  private setAsideLeftVersion(relativePath: string, target: string): void {
    if (lstatSync(target, { throwIfNoEntry: false }) === undefined) return;
    const moved = setAsideUncitedVersion(this.s.db, this.s.info.directory, relativePath, new Date(this.s.now()));
    if (moved === null) return;
    const folder = moved.slice(0, moved.indexOf('/files/'));
    const line = {
      projectId: null,
      entityKind: 'workspace',
      entityId: this.s.info.id,
      action: 'orphan_files_set_aside',
      data: {
        count: 1,
        left: 0,
        folder,
        summary: `Le fichier « ${basename(relativePath)} », resté sans sa version après un arrêt brutal, occupait la place de la nouvelle version : il a été mis de côté dans « ${folder} » du dossier de l’Espace de travail. Rien n’a été effacé.`,
      },
    } as const;
    const { id } = this.s.tx(() => this.s.record(line));
    // Le fichier a bougé sur le disque, la ligne est dans la transaction de la version : si cette transaction est annulée ensuite
    // (copie de travail retenue, autre plan en échec), la ligne disparaît alors que le fichier reste mis de côté. Relue dès la fin
    // de l'enregistrement (transaction synchrone, finie avant toute micro-tâche) et réécrite seule si elle manque.
    // Sur une vue, rien n'a encore bougé : le geste est retenu ou annulé en entier.
    if (inView()) return;
    const session = this.s;
    queueMicrotask(() => {
      try {
        if (session.isClosed || session.db.get('SELECT 1 AS x FROM events WHERE id = ?', id) !== undefined) return;
        session.tx(() => session.record(line));
      } catch {
        /* espace fermé entre-temps : le fichier reste mis de côté, sans ligne */
      }
    });
  }

  /** Dossiers où une version de ce document s'écrit : aucun n'est un lien. */
  protected assertPlaceOfVersions(details: DetailsRow): void {
    if (!this.stores(details.project_id)) this.assertFolderInPlace(details.document_id, `files/documents/${details.document_id}/versions`);
    else if (this.projectPlace(details.working_path) === null) this.assertFolderInPlace(details.document_id, `files/documents/${details.document_id}`);
  }

  /** Écrit le fichier d'une version : dans le magasin, ou en clair dans le dossier commun. Rend le chemin par lequel le relire. */
  private writeVersionFile({ id, relativePath, content, stored }: VersionPlan, details: DetailsRow, written: string[]): string {
    if (this.stores(details.project_id)) {
      this.keep(content, stored);
      return this.contentPath({ id, relative_path: relativePath, sha256: stored.sha256 }, 'document_versions');
    }
    const target = this.absWrite(relativePath);
    this.setAsideLeftVersion(relativePath, target);
    if (Buffer.isBuffer(content)) writeFileAtomic(target, content, { readOnly: true, failure: WRITE_FAILURE });
    else publishVersionFile(content, target);
    written.push(target);
    return target;
  }

  /**
   * Écrit une version décidée : fichier de version, puis copie de travail (sauf relevé `external`, dont la copie est la
   * source) et sa base, puis la ligne. `oneUndo` (import d'un `.one`) : la copie de travail précédente est d'abord
   * copiée en flux à côté d'elle, pour être rétablie si la transaction échoue (`undo`) ; ce double est retiré dans tous
   * les cas par l'appelant (`discard`).
   */
  protected writeVersion(plan: VersionPlan, details: DetailsRow, written: string[], oneUndo?: { undo: (() => void)[]; discard: string[] }): void {
    // Rien n'est écrit à travers un lien de dossier (version, copie de travail ; D229-COPIES-SANS-LIEN (4)).
    this.assertPlaceOfVersions(details);
    // Dossier du projet (D-485) : refus avant d'écrire quoi que ce soit.
    if (plan.source !== 'external') this.requireProjectCopy(details, written);
    const { content, stored } = plan;
    const target = this.writeVersionFile(plan, details, written);
    if (plan.source !== 'external') {
      const workingPath = this.absWrite(details.working_path);
      if (oneUndo) {
        let previous: string | null = null;
        if (copyThere(workingPath)) {
          previous = tempBeside(workingPath);
          oneUndo.discard.push(previous);
          const kept = copyToNewFile(workingPath, previous, 'la copie de travail n’a pas été remplacée', { noFollow: true });
          if (typeof kept !== 'object') throw new PosError('CONFLICT', 'La copie de travail n’a pas pu être relue avant d’être remplacée (fichier verrouillé ou modifié pendant la lecture ?) : rien n’a été remplacé. Réessayez.', { path: workingPath });
        }
        const kept = previous;
        oneUndo.undo.push(() => {
          if (kept) {
            try {
              replaceWithFile(kept, workingPath);
            } catch {
              /* le double reste à côté de la copie jusqu'à son retrait : le refus d'origine prime */
            }
          } else removeQuietly(workingPath);
          this.digests.delete(workingPath);
        });
      }
      if (Buffer.isBuffer(content)) writeFileAtomic(workingPath, content, { readOnly: false, replaceReadOnly: true, failure: WRITE_FAILURE });
      else {
        copyCheckedTo(target, workingPath, stored, 'la copie de travail n’a pas été remplacée', {
          missing: () => new PosError('INTERNAL', WRITE_FAILURE, { path: target }),
          altered: () => new PosError('WORKSPACE_INVALID', 'Le fichier de la nouvelle version a changé sur le disque pendant sa recopie : la copie de travail n’a pas été remplacée.', { path: target }),
        });
      }
      this.digests.delete(workingPath);
    }
    // D-538 : un fichier modifié hors application part de la version de la copie, un texte écrit dans Project OS de la version ouverte ; toute
    // autre version, de la dernière.
    const rows = this.versionRows(details.document_id);
    const opened = plan.source === 'external' ? this.baseOf(details.document_id)?.versionId : plan.madeFrom;
    const base = (opened !== undefined && rows.some((r) => r.id === opened) ? opened : rows.at(-1)?.id) ?? NO_BASE;
    // La copie de travail vient de cette version (relevé : elle en est la source) : c'est sa nouvelle base.
    this.setBase(details.document_id, { id: plan.id, size: stored.size, sha256: stored.sha256 });
    this.insertVersion({
      id: plan.id,
      documentId: details.document_id,
      version: plan.number,
      source: plan.source,
      fileName: plan.fileName,
      relativePath: plan.relativePath,
      stored,
      templateVersionId: plan.templateVersionId,
      bindings: plan.bindings,
      referenceValues: plan.referenceValues,
      report: plan.report,
      text: plan.text,
      state: plan.state,
      note: plan.note,
      projectId: details.project_id,
      base,
    });
    // SEC-N17 (D-377) : un document produit ici par Project OS n'est pas « venu d'Internet » (sauf origine déjà relevée).
    // ATQ-02 : la zone d'un modèle venu d'Internet passe au document produit (ses macros sont celles du modèle).
    if (plan.source === 'generated') noteGeneratedOrigin(this.s.db, details.document_id, this.s.now(), plan.templateVersionId);
  }

  /* ------------------------------------------------------------ Réplication : déclarer, rejouer */

  /**
   * D-288 (doc-h2) : provenance d'une fusion de deux versions enregistrées (`documents.saveNativeVersion`, `merge`). La version de
   * départ (`source`, gardée à l'octet) et `other` sont deux versions distinctes existantes ; `common` est plus ancienne que les deux ;
   * document Word seulement. Sinon `VALIDATION`, rien n'est écrit. Désignées par leur identifiant, elles sont celles que la personne a
   * lues, quel que soit leur numéro du moment.
   */
  protected mergeProvenance(rows: readonly VersionRow[], ext: string, source: VersionRow, m: { other: number; otherId?: string | undefined; common: number; commonId?: string | undefined }): VersionMerge & { ids: string[] } {
    const refuse = (why: string) => new PosError('VALIDATION', `Fusion impossible : ${why} Rien n’a été enregistré.`, { merge: m });
    if (ext !== '.docx') throw refuse('seules deux versions d’un document Word (.docx) se fusionnent dans Project OS.');
    const other = versionRead(rows, m.other, m.otherId);
    const latest = Number(rows.at(-1)!.version);
    if (other?.id === source.id) throw refuse(`la version ${source.version} ne se fusionne pas avec elle-même.`);
    if (m.otherId === undefined && m.other > latest) throw refuse(`la version ${m.other} n’existe pas (dernière version : ${latest}).`);
    if (!other) throw missingVersion(m.other);
    const [older, newer] = Number(source.version) < Number(other.version) ? [source, other] : [other, source];
    const versions: [number, number] = [Number(older.version), Number(newer.version)];
    const common = versionRead(rows, m.common, m.commonId);
    // L'ordre des numéros ne juge que les numéros : deux postes ont pu en donner chacun de leur côté.
    if (m.commonId === undefined ? m.common >= versions[0] : common?.id === older.id || common?.id === newer.id) {
      throw refuse(`la version commune ${common?.version ?? m.common} doit être plus ancienne que les versions ${versions[0]} et ${versions[1]}.`);
    }
    if (!common) throw missingVersion(m.common);
    // Les numéros peuvent changer quand une version arrive d'un collègue : les identifiants disent lesquelles ont été fusionnées.
    return { versions, common: Number(common.version), ids: [older.id, newer.id, common.id] };
  }

  /** D-288 (doc-h2), D-881 : champ `merged` ou `resumedFrom` d'une version : provenance lue dans l'événement qui l'a créée, sinon rien. */
  protected mergeField(documentId: string, versionId: string): { merged?: VersionMerge; resumedFrom?: string } {
    const rows = this.s.db.all<{ data: string | null }>(
      `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.version_imported' AND data LIKE ? ORDER BY seq`,
      documentId,
      `%"versionId":"${versionId}"%`,
    );
    for (const r of rows) {
      const data = parseJson<{ merge?: { versionId?: unknown; versions?: unknown; common?: unknown; ids?: unknown }; resumed?: { versionId?: unknown; from?: unknown } } | null>(r.data, null);
      if (data?.resumed?.versionId === versionId && typeof data.resumed.from === 'string') return { resumedFrom: data.resumed.from };
      const m = data?.merge;
      if (!m || m.versionId !== versionId) continue;
      const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1;
      if (!Array.isArray(m.versions) || m.versions.length !== 2 || !m.versions.every(ok) || !ok(m.common)) return {};
      const now = Array.isArray(m.ids) ? m.ids.map((id) => this.s.db.get<{ version: number }>('SELECT version FROM document_versions WHERE id = ? AND document_id = ?', String(id), documentId)) : [];
      const [a, b, c] = [m.versions[0]!, m.versions[1]!, m.common].map((written, i) => Number(now[i]?.version ?? written));
      return { merged: { versions: [Math.min(a!, b!), Math.max(a!, b!)], common: c! } };
    }
    return {};
  }

  /** Dossier des originaux gardés d'un document ; manifeste et fichier d'une version (identifiant immuable). */
  protected originalPaths(documentId: string, versionId: string): { dir: string; file: (name: string) => string } {
    return { dir: `files/documents/${documentId}/originals`, file: (name) => originalRel(documentId, versionId, name) };
  }

  /**
   * Copie tel quel le fichier d'origine `source` (ancien format, avant conversion) dans un temporaire du dossier des documents :
   * copie en flux, empreinte relevée au passage (même copie que l'import, `copyToNewFile`). Le gestionnaire passe la copie
   * contrôlée qu'il a faite sous une racine, ou le fichier choisi ailleurs (même règle que l'import).
   */
  protected stageOriginal(source: string): KeptOriginal {
    const temp = this.provisional('files/documents', '.original-');
    const copied = copyToNewFile(source, temp, 'le document n’a pas été importé', { noFollow: true });
    if (typeof copied !== 'object') throw new PosError('NOT_FOUND', 'Le fichier d’origine est introuvable ou illisible : rien n’a été importé.', { path: source });
    return { path: temp, ...copied, fileName: basename(source) };
  }

  /**
   * Range l'original d'une version, dans la transaction de la version (R-41 : jamais remplacé) : dans le magasin (D-500), ou, avec un
   * dossier commun, fichier publié en lecture seule sous `originals/<version>/original.<ext>`. Rien n'est écrit à travers un lien de dossier ; le fichier est retiré par l'appelant si
   * la transaction échoue (`written`). Rend l'ancre à porter dans les données de l'événement d'import (relance 1, point 3) : nom
   * d'origine, taille et empreinte, gardés **en base** (historique en ajout seul), jamais sur le disque seul.
   */
  protected keepOriginal(documentId: string, versionId: string, original: KeptOriginal, written: string[]): OriginalAnchor {
    if (this.stores(this.details(documentId)?.project_id ?? null)) this.keep(original, original);
    else {
      const relative = this.originalPaths(documentId, versionId).file(original.fileName);
      this.assertFolderInPlace(documentId, dirname(relative));
      const target = this.absWrite(relative);
      publishVersionFile(original, target);
      written.push(target);
    }
    return { versionId, fileName: original.fileName, size: original.size, sha256: original.sha256 };
  }

  /**
   * Ancre de l'original d'une version, lue dans l'historique (événement `documents.imported` ou `documents.version_imported` du
   * document, données `original`) ; `null` sans ancre valide. Un fichier posé dans le dossier sans événement n'est jamais montré.
   */
  protected originalAnchor(documentId: string, versionId: string): OriginalAnchor | null {
    const rows = this.s.db.all<{ data: string | null }>(
      `SELECT data FROM events WHERE entity_id = ? AND action IN ('documents.imported', 'documents.version_imported') AND data LIKE ? ORDER BY seq`,
      documentId,
      `%"versionId":"${versionId}"%`,
    );
    for (const r of rows) {
      const o = parseJson<{ original?: Partial<OriginalAnchor> } | null>(r.data, null)?.original;
      if (!o || o.versionId !== versionId) continue;
      const { fileName, size, sha256: digest } = o;
      if (typeof fileName !== 'string' || !fileName || fileName.length > 255 || /[\\/\u0000]/.test(fileName) || typeof size !== 'number' || typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return null;
      // La base et cette lecture peuvent comprendre autrement un événement venu d'ailleurs : seul compte ce que la base a retenu (D-538).
      return originalContents(this.s.db, versionId).some((c) => c.sha256 === digest) ? { versionId, fileName, size, sha256: digest } : null;
    }
    return null;
  }

  /**
   * Original gardé d'une version : ancre lue en base (`originalAnchor`), fichier relevé sans suivre de lien, à la taille ancrée ;
   * `null` sinon. L'empreinte ancrée est contrôlée à l'export, sur les octets relus.
   */
  protected keptOriginal(documentId: string, versionId: string): { path: string; fileName: string; size: number; sha256: string } | null {
    const anchor = this.originalAnchor(documentId, versionId);
    if (!anchor) return null;
    const at = this.originalPaths(documentId, versionId);
    const kept = keptDocument(this.s.db, { rel: at.file(anchor.fileName), sha256: anchor.sha256, by: { source: 'original', owner: versionId } });
    if (kept !== null) return { path: kept, fileName: anchor.fileName, size: anchor.size, sha256: anchor.sha256 };
    if (this.copyLink(at.dir) !== null) return null;
    const relative = at.file(anchor.fileName);
    if (this.copyLink(dirname(relative)) !== null) return null;
    const path = this.contentPath({ id: versionId, relative_path: relative, sha256: anchor.sha256 }, 'original');
    const f = lstatSync(path, { throwIfNoEntry: false });
    if (!f?.isFile() || f.size !== anchor.size) return null;
    return { path, fileName: anchor.fileName, size: anchor.size, sha256: anchor.sha256 };
  }

  /** Champ `original` d'une version (affichage) : présent seulement si un original est gardé. */
  protected originalField(documentId: string, versionId: string): { original?: VersionOriginal } {
    let kept: ReturnType<DocumentVersions['keptOriginal']>;
    try {
      kept = this.keptOriginal(documentId, versionId);
    } catch {
      // Champ d'affichage seulement : un relevé du disque qui échoue (droits, partage injoignable) ne fait pas échouer la fiche.
      return {};
    }
    return kept ? { original: { fileName: kept.fileName, size: kept.size } } : {};
  }

  /**
   * `documents.versionChanges` : relevé de préservation d'une version par rapport à la précédente (règle `packageDiff` du noyau),
   * et original gardé. Octets des deux versions relus et comparés à leur empreinte (`versionFile`) ; lecture bornée
   * (`PACKAGE_DIFF_LIMITS`, échéance comprise) ; tout refus est rendu comme motif (`available: false`). Rien n'est écrit.
   */
  versionChanges(p: { documentId: string; versionId: string }, now: () => number = Date.now): VersionChanges {
    const rows = this.versionRows(p.documentId);
    this.docContext(p.documentId);
    const index = rows.findIndex((r) => r.id === p.versionId);
    if (index < 0) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId: p.versionId });
    const row = rows[index]!;
    const previous = index > 0 ? rows[index - 1]! : null;
    const format = packageFormatOf(row.file_name);
    const kept = this.keptOriginal(p.documentId, row.id);
    const base = { documentId: p.documentId, versionId: row.id, version: Number(row.version), previousVersion: previous ? Number(previous.version) : null, format, original: kept ? { fileName: kept.fileName, size: kept.size } : null };
    const refused = (reason: string): VersionChanges => ({ ...base, available: false, reason, categories: [] });
    if (!format) return refused('Le relevé partie par partie ne porte que sur un document Word (.docx), un classeur Excel (.xlsx) ou une présentation PowerPoint (.pptx).');
    if (!previous) return refused('Première version : il n’y a pas de version précédente à comparer.');
    if (packageFormatOf(previous.file_name) !== format) return refused(`La version ${previous.version} n’est pas du même format : rien à comparer partie par partie.`);
    // Taille enregistrée relevée d'abord (relecture, point 1) : un fichier hors borne n'est ni relu ni haché (D-SD-5 : aucune
    // limite d'un document ; la borne est celle du relevé).
    for (const r of [previous, row]) {
      if (Number(r.size) > PACKAGE_DIFF_LIMITS.fileBytes) return refused(`Relevé impossible : version ${r.version} : le fichier dépasse ${PACKAGE_DIFF_LIMITS.fileBytes / 1024 / 1024} Mio, borne du relevé. Rien n’a été lu ; le document est intact.`);
    }
    const deadline = now() + PACKAGE_DIFF_LIMITS.millis;
    const digestsOf = (r: VersionRow) => {
      let file: { path: string };
      try {
        file = this.versionFile(p.documentId, r.id);
      } catch (e) {
        if (!PosError.is(e)) throw e;
        throw new PackageDigestRefusal(`le fichier de la version ${r.version} n’est pas lisible (${e.message})`);
      }
      try {
        return packageDigests(file.path, PACKAGE_DIFF_LIMITS, deadline, now);
      } catch (e) {
        if (e instanceof PackageDigestRefusal) throw new PackageDigestRefusal(`version ${r.version} : ${e.message}`);
        throw e;
      }
    };
    try {
      const before = digestsOf(previous);
      const after = digestsOf(row);
      return { ...base, available: true, reason: null, categories: packageDiff(before, after) };
    } catch (e) {
      if (e instanceof PackageDigestRefusal) return refused(`Relevé impossible : ${e.message}. Rien n’a été lu au-delà ; le document est intact.`);
      throw e;
    }
  }

  /** `documents.exportOriginal` : original gardé d'une version (chemin, nom, empreinte gardée) ; `NOT_FOUND` s'il n'y en a pas. */
  originalFile(documentId: string, versionId: string): { path: string; version: number; fileName: string; sha256: string } {
    const rows = this.versionRows(documentId);
    this.docContext(documentId);
    const row = rows.find((r) => r.id === versionId);
    if (!row) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
    const kept = this.keptOriginal(documentId, row.id);
    if (!kept) throw new PosError('NOT_FOUND', `La version ${row.version} n’a pas de fichier d’origine gardé (elle n’a pas été importée depuis un ancien format, ou l’a été avant que Project OS ne le garde).`, { versionId });
    return { path: kept.path, version: Number(row.version), fileName: kept.fileName, sha256: kept.sha256 };
  }

  /**
   * Fichier d'une version de document (dernière par défaut), contrôlé par son empreinte, pour un export dérivé (PDF,
   * mission 4 de L) : lecture seule, jamais la copie de travail.
   */
  versionFile(documentId: string, versionId?: string): { path: string; version: number; fileName: string; sha256: string } {
    const rows = this.versionRows(documentId);
    this.docContext(documentId);
    const r = versionId ? rows.find((x) => x.id === versionId) : rows[rows.length - 1];
    if (!r) throw new PosError(versionId ? 'NOT_FOUND' : 'VALIDATION', versionId ? 'Version introuvable.' : 'Ce document n’a pas encore de fichier : générez-le ou importez-le d’abord.', { versionId });
    const { path } = this.pathToOpen(documentId, r.id);
    return { path, version: r.version, fileName: r.file_name, sha256: r.sha256 };
  }

  /**
   * Copie de travail d'un projet qui a son dossier, avant une écriture : le dossier répond et c'est toujours le nôtre ; un document neuf y
   * retient un nom libre (`written` : à retirer si la transaction échoue) ; un fichier renommé, déplacé ou effacé dans l'Explorateur n'est
   * jamais recréé en silence.
   */
  protected requireProjectCopy(details: DetailsRow, written: string[]): void {
    const folders = projectFoldersOf(this.s.db);
    if (!folders?.hasFolder(details.project_id)) return;
    const place = folders.placeOf(details.working_path);
    if (place === null) {
      const path = folders.reserve(details.project_id, details.working_path, 'documents', basename(details.working_path));
      written.push(path);
      this.s.onBatchAbort(() => removeQuietly(path));
      return;
    }
    folders.requireWritable(details.project_id);
    this.requirePresentCopy(details);
    // D-538 : remplacer un fichier qu'un collègue a sous les yeux lui ferait enregistrer, ensuite, un contenu sans cette version.
    if (folders.together(details.project_id) !== null && this.isOpenElsewhere(place.path)) {
      throw new PosError('CONFLICT', `« ${basename(place.path)} » est ouvert dans un autre logiciel, ici ou chez un collègue. Attendez qu’il soit fermé, puis réessayez. Rien n’a été enregistré.`, { projectFolder: true, documentOpen: true, documentId: details.document_id });
    }
  }

  /** La copie de travail de ce document est ouverte dans un logiciel qui le dit. */
  isOpenInProgram(documentId: string): boolean {
    const details = this.details(documentId);
    if (!details || this.copyLink(details.working_path) !== null) return false;
    const path = this.abs(details.working_path);
    if (!presentIn(path)) return false;
    const open = this.lookAtLock(documentId, path);
    if (!open) this.closeIfRead(documentId, path);
    return open;
  }

  /**
   * Dossier tenu à plusieurs (D-538) : document ouvert d'ici. Un contenu nouveau est enregistré par l'ordinateur qui l'a ouvert, sinon chacun en ferait
   * une version à son nom ; et cette version part de ce que la personne avait sous les yeux (`seen`), même si le dossier a changé depuis. Gardé dans la
   * base : la personne peut fermer Project OS avant son logiciel. Un logiciel sans fichier de verrou ne dit pas quand il se ferme : oublié après un délai.
   */
  protected openingOf(documentId: string): { at: number; seen: string; written: string | null; locked: boolean } | null {
    const r = this.s.db.get<{ opened_at: string; seen: string; written: string | null; locked: number }>('SELECT opened_at, seen, written, locked FROM document_openings WHERE document_id = ?', documentId);
    const at = r === undefined ? 0 : Date.parse(r.opened_at);
    return r === undefined || !(Date.parse(this.s.now()) - at < OPENING_KEPT_MS) ? null : { at, seen: r.seen, written: r.written, locked: r.locked === 1 };
  }
  /** Vu ouvert dans un logiciel avant la fermeture de Project OS, qui vient de rouvrir : ce qui a changé depuis peut être d'un collègue. */
  protected isJustBack(opening: { at: number; locked: boolean }): boolean {
    return opening.locked && opening.at < this.startedAt && Date.parse(this.s.now()) - this.startedAt < DOCUMENT_TIMES.backMs;
  }
  private ago(ms: number): string {
    return new Date(Date.parse(this.s.now()) - ms).toISOString();
  }
  /** Ouvert d'ici, ou tenu par un logiciel la dernière fois, même il y a longtemps : le fichier de verrou est à regarder. */
  protected isLockToCheck(documentId: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM document_openings WHERE document_id = ? AND (locked = 1 OR opened_at > ?)', documentId, this.ago(OPENING_KEPT_MS)) !== undefined;
  }
  /** Repris sur un autre poste, l'Espace de travail se lit encore, mais rien ne s'y note. */
  protected noteOpened(sql: string, ...values: (string | null)[]): void {
    if (!this.s.lockLost) this.s.db.run(sql, ...values);
  }

  /** Un logiciel tient-il ce fichier ? Tant que oui, l'ouverture d'ici ne s'oublie pas. */
  protected lookAtLock(documentId: string, path: string): boolean {
    const open = this.isOpenElsewhere(path);
    if (open) {
      this.noteOpened('UPDATE document_openings SET locked = 1 WHERE document_id = ? AND locked = 0 AND opened_at > ?', documentId, this.ago(OPENING_KEPT_MS));
      this.noteOpened('UPDATE document_openings SET opened_at = ? WHERE document_id = ? AND locked = 1 AND opened_at < ?', this.s.now(), documentId, this.ago(OPENING_RENEWED_MS));
    }
    return open;
  }
  /** Refermé sans rien y changer, ou dossier revenu à une version connue : ce qui s'y écrira ensuite n'est pas de la personne d'ici. */
  protected closeIfRead(documentId: string, path: string): void {
    const open = this.s.db.get<{ seen: string }>('SELECT seen FROM document_openings WHERE document_id = ? AND locked = 1', documentId);
    if (open === undefined) return;
    const now = this.digestNow(path);
    if (now !== null && (now === open.seen || this.versionRows(documentId).some((v) => v.sha256 === now))) this.closeIfDone(documentId);
  }
  /** Empreinte du fichier en ce moment ; `null` : il ne se lit pas. */
  protected digestNow(path: string): string | null {
    const read = readDigest(path, lstatSync(path, { throwIfNoEntry: false })?.size ?? 0);
    return typeof read === 'object' ? read.sha : null;
  }
  protected closeIfDone(documentId: string): void {
    this.noteOpened('DELETE FROM document_openings WHERE document_id = ? AND locked = 1', documentId);
  }

  /** La personne va ouvrir ce fichier. Un collègue le tient déjà : son logiciel le montrera en lecture seule, elle n'y écrira pas. */
  private noteOpening(documentId: string, path: string): void {
    if (this.isOpenElsewhere(path)) return;
    const now = this.digestNow(path);
    if (now === null) return;
    // Rouvert avant d'être enregistré : ce texte n'est celui de la personne que si un relevé l'a reconnu, ou si un logiciel a tenu le document depuis
    // qu'elle l'a ouvert ; il part alors toujours de ce qu'elle avait d'abord sous les yeux. Sans rien qui le dise, un collègue a pu l'écrire.
    const before = this.openingOf(documentId);
    const fresh = before !== null && before.seen !== now && !this.versionRows(documentId).some((v) => v.sha256 === now);
    // Au retour, l'ouverture d'avant reste notée : le relevé attend encore la version d'un collègue.
    if (fresh && this.isJustBack(before)) return;
    const own = fresh && (before.locked || before.written === now);
    this.noteOpened('INSERT OR REPLACE INTO document_openings (document_id, opened_at, seen, written) VALUES (?, ?, ?, ?)', documentId, this.s.now(), own ? before.seen : now, own ? now : null);
  }
  /** Dossier tenu à plusieurs : ce que la personne a écrit est enregistré ; son logiciel montre ce contenu, ou bien il est refermé. */
  protected settleOpening(details: DetailsRow, sha256: string): void {
    const id = details.document_id;
    if (projectFoldersOf(this.s.db)?.together(details.project_id) == null) return;
    this.noteOpened('UPDATE document_openings SET seen = ?, written = NULL WHERE document_id = ?', sha256, id);
    try {
      if (!this.isOpenInProgram(id)) this.closeIfDone(id);
    } catch {
      // Le dossier ne répond plus : la version est enregistrée quand même, et le relevé suivant dira si le document est refermé.
    }
  }

  /**
   * Dossier tenu à plusieurs (D-538) : version, connue ici, dont la copie du dossier a le contenu. Un collègue peut l'avoir remplacée ; la base de cet
   * ordinateur ne le sait pas encore. `null` : contenu inconnu, ou dossier tenu seul.
   */
  protected versionInFolder(details: DetailsRow, reuse: boolean): VersionRow | null {
    if (projectFoldersOf(this.s.db)?.together(details.project_id) == null || this.projectPlace(details.working_path) === null) return null;
    const path = this.abs(details.working_path);
    const size = lstatSync(path, { throwIfNoEntry: false })?.size;
    return this.versionRows(details.document_id).reverse().find((v) => Number(v.size) === size && this.checkFile(path, v, reuse) === 'same') ?? null;
  }

  /**
   * Version qu'est le contenu du dossier ; `null` : inconnu. Note au passage de laquelle part la copie : celle-là, ou celle que la personne a encore sous les
   * yeux si elle a ouvert le document d'ici.
   */
  protected followFolder(details: DetailsRow): VersionRow | null {
    const id = details.document_id;
    const found = this.versionInFolder(details, false);
    const opening = this.openingOf(id);
    const from = opening === null ? found : (this.versionRows(id).findLast((v) => v.sha256 === opening.seen) ?? null);
    if (from !== null && this.baseOf(id)?.versionId !== from.id) this.setBase(id, from);
    return found;
  }

  /** Fichier d'un document dans le dossier de son projet : présent, et atteint sans lien. */
  private requirePresentCopy(details: DetailsRow): void {
    const place = this.projectPlace(details.working_path)!;
    if (this.copyLink(details.working_path) !== null) {
      throw new PosError('CONFLICT', 'Dans le dossier du projet, un lien a pris la place du fichier de ce document ou de son dossier. Project OS ne le suit pas. Remettez un fichier ordinaire à sa place.', { projectFolder: true, path: place.path });
    }
    if (!presentIn(place.path)) {
      throw new PosError('NOT_FOUND', `Le fichier « ${basename(place.path)} » est introuvable dans le dossier du projet. S’il a été renommé ou déplacé, choisissez « Retrouver le fichier… ». S’il a été effacé, vous pouvez le recréer.`, {
        projectFolder: true,
        fileMissing: true,
        documentId: details.document_id,
      });
    }
  }

  /** Recrée, sur demande, le fichier d'un document effacé du dossier de son projet, depuis sa dernière version. */
  recreateWorkingCopy(documentId: string): DocumentDetail {
    const c = this.docContext(documentId);
    this.assertDocWritable(c);
    const latest = this.versionRows(documentId).at(-1);
    const place = c.details ? this.projectPlace(c.details.working_path) : null;
    if (!c.details || !latest || place === null) throw new PosError('VALIDATION', 'Le fichier de ce document n’est pas dans le dossier d’un projet : il se recrée à l’ouverture.');
    const path = this.absWrite(c.details.working_path);
    if (this.copyLink(c.details.working_path) !== null) this.requirePresentCopy(c.details);
    if (presentIn(path)) throw new PosError('CONFLICT', 'Le fichier de ce document est de nouveau à sa place : rien n’a été recréé.');
    this.inOneInstant(() => {
      this.restoreWorkingCopy(latest, path, 'le fichier n’est pas recréé');
      this.digests.delete(path);
      this.record(c.project.id, 'document', documentId, 'copy_recreated', `Fichier recréé dans le dossier du projet depuis la version ${latest.version}`, { ref: c.item.ref, version: Number(latest.version) });
    });
    return this.get(documentId);
  }

  /** Copie de travail à ouvrir, dans le dossier du projet ; `null` : ce projet n'a pas de dossier. */
  private projectCopyToOpen(details: DetailsRow, latest: VersionRow): string | null {
    const folders = projectFoldersOf(this.s.db);
    if (!folders?.hasFolder(details.project_id)) return null;
    const refused = folders.unreachable(details.project_id);
    if (refused) throw refused;
    const place = folders.placeOf(details.working_path);
    if (place !== null) {
      this.requirePresentCopy(details);
      if (folders.together(details.project_id) !== null) {
        const found = this.versionInFolder(details, false);
        if (found !== null && !this.isOpenElsewhere(place.path)) {
          if (found.id === latest.id) this.setBase(details.document_id, found);
          else this.restoreWorkingCopy(latest, this.absWrite(details.working_path), 'la copie de travail n’en est pas rafraîchie');
          this.digests.delete(place.path);
        }
        this.noteOpening(details.document_id, place.path);
        return place.path;
      }
      this.followCommonCopy(details, false);
      const base = this.baseOf(details.document_id);
      // Partage arrêté : d'anciens collègues ont peut-être encore ce fichier sous les yeux.
      const held = wasShared(this.s.db, details.project_id) && this.isOpenElsewhere(place.path);
      if (base && base.versionId !== latest.id && !held && this.checkFile(place.path, base, false) === 'same') {
        this.restoreWorkingCopy(latest, this.absWrite(details.working_path), 'la copie de travail n’en est pas rafraîchie');
        this.digests.delete(place.path);
      }
      return place.path;
    }
    const written: string[] = [];
    try {
      this.inOneInstant(() => {
        this.requireProjectCopy(details, written);
        this.restoreWorkingCopy(latest, written[0]!, 'la copie de travail n’en est pas recréée');
      });
      if (folders.together(details.project_id) !== null) this.noteOpening(details.document_id, written[0]!);
      return written[0]!;
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    }
  }

  pathToOpen(documentId: string, versionId?: string): { path: string; readOnly: boolean } {
    const c = this.docContext(documentId);
    const rows = this.versionRows(documentId);
    if (versionId) {
      const r = rows.find((x) => x.id === versionId);
      if (!r) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId });
      const path = this.contentPath(r, 'document_versions');
      // Contrôle avant ouverture, aperçu ou export (`versionFile`) : octets relus, jamais une empreinte mémorisée.
      const check = this.checkFile(path, r, false);
      if (check === 'missing' || check === 'unreadable') throw missingRefusal(this.s.db, path, `Le fichier de la version ${r.version}`, check, '', { sha256: r.sha256, by: { source: 'document_versions', owner: r.id } });
      if (check !== 'same') throw new PosError('WORKSPACE_INVALID', `Le fichier de la version ${r.version} a été altéré sur le disque : il ne correspond plus à son empreinte.`, { path });
      return { path, readOnly: true };
    }
    if (!c.details || rows.length === 0) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier : générez-le ou importez-le d’abord.');
    const path = this.abs(c.details.working_path);
    if (c.details.archived_at || c.item.deletedAt || c.project.status !== 'active' || this.s.handedBack(c.project.id)) {
      // Document figé (F3D : copie rendue comprise) : consultation de la dernière version, en lecture seule.
      return this.pathToOpen(documentId, rows[rows.length - 1]!.id);
    }
    const latest = rows[rows.length - 1]!;
    // Dernière version joignable seulement à travers un lien de dossier (dossier du document ou `versions/`,
    // D229-COPIES-SANS-LIEN, décision (3) d'ORCH) : le retirer rendrait toutes les versions introuvables ; ouverture
    // refusée, lien gardé. Limite dite : le bandeau de la copie montrée absente (« recréée à la prochaine ouverture ») est
    // alors inexact.
    // Version dans le magasin : seul le dossier de la copie de travail compte.
    if (this.contentPath(latest, 'document_versions') === this.abs(latest.relative_path)) this.assertFolderInPlace(documentId, dirname(latest.relative_path), true);
    else if (!projectFoldersOf(this.s.db)?.hasFolder(c.project.id)) this.assertFolderInPlace(documentId, `files/documents/${documentId}`, true);
    const inProject = this.projectCopyToOpen(c.details, latest);
    if (inProject !== null) return { path: inProject, readOnly: false };
    // Copie seule remplacée par un lien (décision (B)) : traitée comme absente ; le lien lui-même est retiré, jamais ce
    // qu'il vise, puis la copie recréée sans lui : rien n'est lu ni écrit à travers lui.
    const link = this.copyLink(c.details.working_path);
    if (link) removeLink(link);
    if (link || !copyThere(path)) {
      // Copie de travail supprimée hors application : recréée depuis la dernière version (aucune donnée perdue), sur ses
      // octets relus et contrôlés. Des octets altérés recopiés ici deviendraient, au relevé suivant, une version « hors
      // application » en règle.
      this.restoreWorkingCopy(latest, path, 'la copie de travail n’en est pas recréée');
      this.digests.delete(path);
    } else {
      // Version arrivée d'un autre poste (§3.4) : copie **intacte** (octets de sa base) rafraîchie à l'ouverture ; copie
      // **modifiée** gardée telle quelle (son relevé créera une version de base antérieure, jamais une fausse version).
      this.followCommonCopy(c.details, false);
      const base = this.baseOf(documentId);
      if (base && base.versionId !== latest.id && this.checkFile(path, base, false) === 'same') {
        this.restoreWorkingCopy(latest, path, 'la copie de travail n’en est pas rafraîchie');
        this.digests.delete(path);
      }
    }
    return { path, readOnly: false };
  }

  /** Recherche d'une suite de mots, pliée comme la recherche générale (`searchFold` : accents, casse, œ, apostrophes, espaces). */
  /** Fiches citées par un fichier, par empreinte : une version ne change plus. */
  private readonly citedBy = new Map<string, ReadonlySet<string>>();

  /**
   * `documents.citing` (D-1081) : une référence de cette famille (« ACT- »), écrite avec la citation, désigne les documents à ouvrir ; le
   * renvoi du fichier fait foi. Le numéro n'est pas regardé : une équipe peut l'avoir changé depuis.
   */
  citing(projectId: string, itemId: string): ApiResult<'documents.citing'> {
    const item = this.s.items.get(itemId);
    if (item.projectId !== projectId) throw new PosError('NOT_FOUND', 'Cette fiche n’est pas dans ce projet.');
    const found: ApiResult<'documents.citing'> = { documents: [], unread: 0 };
    for (const { item: doc } of this.list(projectId)) {
      const v = this.s.db.get<VersionRow>('SELECT * FROM document_versions WHERE document_id = ? AND instr(content_text, ?) > 0 AND version = (SELECT MAX(version) FROM document_versions WHERE document_id = ?)', doc.id, item.ref.replace(/\d+$/, ''), doc.id);
      if (!v || extname(v.file_name).toLowerCase() !== '.docx') continue;
      const cited = this.citedIn(v);
      if (!cited) found.unread++;
      else if (cited.has(itemId)) found.documents.push({ id: doc.id, ref: doc.ref, title: doc.title, version: Number(v.version) });
    }
    return found;
  }

  private citedIn(v: VersionRow): ReadonlySet<string> | null {
    const known = this.citedBy.get(v.sha256);
    if (known) return known;
    const path = this.contentPath(v, 'document_versions');
    let zip: ZipReader | undefined;
    try {
      zip = ZipReader.open(path);
      const main = zip.find('word/document.xml');
      const cited = citedInWord(main ? zip.read(main, { maxBytes: READ_TOOL_MAX_BYTES }).toString('utf8') : '');
      this.citedBy.set(v.sha256, cited);
      return cited;
    } catch (e) {
      // Un dossier partagé qui se tait n'est pas un fichier illisible.
      rethrowSilence(e, path);
      return null;
    } finally {
      zip?.close();
    }
  }

  search(projectId: string, query: string, includeArchived = false): SearchHit[] {
    const q = searchFold(query).trim();
    const docs = this.list(projectId, includeArchived);
    if (!q) return docs.map((d) => ({ document: d, matchedIn: [], excerpt: null }));
    const hits: SearchHit[] = [];
    for (const d of docs) {
      const matchedIn: SearchHit['matchedIn'] = [];
      if (searchFold(d.item.title).includes(q)) matchedIn.push('title');
      if (searchFold(d.item.ref).includes(q)) matchedIn.push('ref');
      if (d.stateLabel && searchFold(d.stateLabel).includes(q)) matchedIn.push('state');
      let excerpt: string | null = null;
      const latest = this.s.db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE document_id = ? ORDER BY version DESC LIMIT 1', d.item.id);
      const text = withoutSignature(latest?.content_text ?? '').replace(/\s+/g, ' ').trim();
      const at = searchFold(text).indexOf(q);
      if (at >= 0) {
        matchedIn.push('text');
        excerpt = excerptOfPhrase(text, at, q.length);
      }
      if (matchedIn.length) hits.push({ document: d, matchedIn, excerpt });
    }
    return hits;
  }
}
