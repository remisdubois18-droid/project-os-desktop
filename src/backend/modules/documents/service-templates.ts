/**
 * Documents — modèles : catalogue, import, versions, publication, correspondances et rejeu des modèles déclarés (US-053).
 */
import { fchmodSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from '../../util/fs';
import { keptDocument } from '../../workspace/document-contents';
import { forgetDrafts } from '../../workspace/drafts';
import { dropIfUnused } from '../../workspace/keep-content';
import { onShares } from '../../workspace/share-run';
import { basename, dirname, extname, join, resolve } from 'node:path';
import type { Binding, BindingIssue, ContentReview, BindingValidation, DocumentsResults, SourceCatalog, LibraryEntry, TemplateDetail, TemplateOrigin, TemplateScope, TemplateSlot, TemplateSummary, TemplateVersion } from '../../../core/contracts/api/documents';
import { type Issue, PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { sourceCatalog, validateBindings } from '../../../core/documents/sources';
import { LIBRARY, libraryTemplate, previewLibrary } from '../../../core/documents/library';
import { compareSemver } from '../../../core/domain/semver';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import { copyExportFile, prepareExportTarget } from '../../util/export-target';
import { runInWorkDirectory, writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { openNoFollowSync, READ_NONBLOCK } from '../../util/bounded-file';
import { parseJson } from '../../util/json';
import { adapterFor, adapterOf } from './adapters';
import { writeLibraryPackage } from './docx';
import { MAX_DOCUMENT_BYTES } from './package';
import { stripOutboundCopy } from './pptx-outbound';
import { noteTemplateOrigin, templateZone } from './origin-mark';
import { readZoneId } from '../../util/zone-mark';
import { CREATED_HERE, templateRecordSchema, templateVersionRecordSchema } from '../../../core/contracts/api/documents';
import type { FileRef } from '../../../core/contracts/capture';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { reboundBindings } from '../../../core/documents/rebind';
import { minutesSourceCatalog, reservedMinutesIssues, validateMinutesBindings } from '../../../core/documents/minutes-sources';
import { libraryBindings } from '../../../core/documents/library-minutes';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import { plural } from '../../../core/domain/text';
import { type RecordTemplateParams, type RecordTemplateVersionParams, type RecordedTemplateVersion, TEMPLATE_ENTITY, type TemplateRow, type TemplateVersionRow, WRITE_FAILURE, fileSize, safeFileName } from './service-support';
import { closeQuietly, onWindows } from '../../util/checked-source';
import { OTHER_NAME_KEPT, chosenSourceLink, hasOtherName, linkTookPlace, templateLinkRefusal, templateOtherNameRefusal } from './copy-io';
import { DocumentServiceBase } from './service-base';
import { temporaryFolder } from '../../util/private-dir';

/** Couche des modèles du service des documents (voir `service.ts`). */
export abstract class DocumentTemplates extends DocumentServiceBase {
  sources(methodKey: string, methodVersion: string | undefined, typeKey: string): SourceCatalog {
    const version = methodVersion ?? this.latestMethodVersion(methodKey, typeKey);
    const def = this.s.methods.definition(methodKey, version);
    const type = this.documentType(def, typeKey);
    return { methodKey, methodVersion: version, typeKey, ...sourceCatalog(def, type) };
  }

  /**
   * CR-MODELE (point 3) : catalogue d'un modèle de compte rendu — liste fermée ; avec une réunion **déjà lue par l'API**
   * (`meetings.get`, au module), ses sections et les champs de son type (hors `reference`).
   */
  minutesSources(meeting: MeetingDetail | null): SourceCatalog {
    if (!meeting) return { methodKey: '', methodVersion: '', typeKey: '', ...minutesSourceCatalog() };
    const sections = meeting.minutesVersions[meeting.minutesVersions.length - 1]?.sections ?? meeting.minutesDraft?.sections ?? [];
    return { methodKey: '', methodVersion: '', typeKey: '', ...minutesSourceCatalog({ fields: this.meetingFieldDefs(meeting).fields, sections }) };
  }

  protected labels(methodKey: string, typeKey: string): { methodName: string | null; typeLabel: string | null } {
    if (!methodKey) return { methodName: null, typeLabel: null };
    const v = this.referenceMethodVersion(methodKey) ?? this.draftMethodVersion(methodKey);
    if (!v) return { methodName: null, typeLabel: null };
    const def = this.s.methods.definition(methodKey, v);
    return { methodName: def.name, typeLabel: findType(def, typeKey)?.label ?? null };
  }

  /** Nom de la méthode pour un message ou le journal (STU-12) ; le nom court seulement si aucune version n'est lisible. */
  protected methodNameOf(methodKey: string | null): string {
    return methodKey ? (this.labels(methodKey, '').methodName ?? methodKey) : '';
  }

  protected toTemplateSummary(r: TemplateRow, versions = this.templateVersions(r.id)): TemplateSummary {
    const published = versions.filter((v) => v.status === 'published').map((v) => Number(v.version));
    const draft = versions.find((v) => v.status === 'draft');
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      methodKey: r.method_key || null,
      typeKey: r.type_key || null,
      ...this.labels(r.method_key, r.type_key),
      origin: r.origin ?? 'imported',
      originRef: r.origin_ref ?? null,
      scope: r.scope ?? 'private',
      catalogNotices: this.catalogNotices(r, versions),
      format: r.format as TemplateSummary['format'],
      archived: r.archived_at !== null,
      publishedVersion: published.length ? Math.max(...published) : null,
      draftVersion: draft ? Number(draft.version) : null,
      ...this.linkedDeliverables(r.id),
      updatedAt: r.updated_at,
    };
  }

  /** SM-19 : documents attendus auxquels ce modèle est rattaché (membre absent s'il n'en sert aucun). */
  protected linkedDeliverables(templateId: string): { deliverables?: string[] } {
    const ids = this.s.db.all<{ deliverable_id: string }>('SELECT deliverable_id FROM document_template_links WHERE template_id = ? ORDER BY deliverable_id', templateId).map((r) => r.deliverable_id);
    return ids.length ? { deliverables: ids } : {};
  }

  /**
   * Signaux d'évolution du catalogue, sans effet sur le modèle : méthode retirée, version de méthode plus récente que
   * celle de la publication, modèle fourni retiré ou mis à jour dans la bibliothèque de l'application.
   */
  protected catalogNotices(r: TemplateRow, versions: TemplateVersionRow[]): string[] {
    const out: string[] = [];
    if (r.method_key) {
      const inService = this.s.methods.latestPublished(r.method_key);
      const ref = this.referenceMethodVersion(r.method_key);
      if (!inService && ref) out.push(`La méthode « ${this.methodNameOf(r.method_key)} » est archivée : le modèle reste conservé et utilisable pour les projets qui l’emploient.`);
      const lastPublished = versions.filter((v) => v.status === 'published').pop();
      if (lastPublished?.validated_method_version && ref && compareSemver(ref, lastPublished.validated_method_version) > 0) {
        out.push(`Publié pour la version ${lastPublished.validated_method_version} de la méthode « ${this.methodNameOf(r.method_key)} ». La version ${ref} existe : vérifiez les correspondances avant de l’utiliser avec elle.`);
      }
    }
    if (r.origin === 'library' && r.origin_ref) {
      const m = /^(\S+) v(\d+)$/.exec(r.origin_ref);
      const lib = m ? libraryTemplate(m[1]!) : undefined;
      if (m && !lib) out.push('Le modèle fourni d’origine a été retiré de la bibliothèque de l’application : votre copie est conservée telle quelle.');
      else if (m && lib && lib.version > Number(m[2])) out.push(`Une version plus récente du modèle fourni existe (v${lib.version}) : votre copie n’est pas modifiée ; ajoutez la nouvelle si vous le souhaitez.`);
    }
    return out;
  }

  listTemplates(
    opts: { methodKey?: string | undefined; includeArchived?: boolean | undefined; association?: 'all' | 'none' | 'associated' | undefined; scope?: TemplateScope | undefined; projectId?: string | undefined } = {},
  ): TemplateSummary[] {
    if (opts.projectId) return this.templatesServing(opts.projectId, opts);
    return this.s.db
      .all<TemplateRow>('SELECT * FROM document_templates ORDER BY name COLLATE NOCASE, created_at')
      .filter((r) => (!opts.methodKey || r.method_key === opts.methodKey) && (opts.includeArchived || r.archived_at === null))
      .filter((r) => !opts.association || opts.association === 'all' || (opts.association === 'none' ? !r.method_key : !!r.method_key))
      .filter((r) => !opts.scope || (r.scope ?? 'private') === opts.scope)
      .map((r) => this.toTemplateSummary(r));
  }

  /** SM-19 : les modèles qui servent un projet : ceux de sa méthode, puis ceux de ses méthodes d'origine (modèle hérité, ARB-E-06). */
  protected templatesServing(projectId: string, opts: { includeArchived?: boolean | undefined; scope?: TemplateScope | undefined }): TemplateSummary[] {
    const project = this.s.projects.get(projectId);
    const own: TemplateSummary[] = [];
    const inherited: TemplateSummary[] = [];
    for (const r of this.s.db.all<TemplateRow>('SELECT * FROM document_templates ORDER BY name COLLATE NOCASE, created_at')) {
      if (!opts.includeArchived && r.archived_at !== null) continue;
      if (opts.scope && (r.scope ?? 'private') !== opts.scope) continue;
      const serving = this.serving(r, project);
      if (!serving) continue;
      const summary = this.toTemplateSummary(r);
      if (serving.kind === 'own') own.push(summary);
      else inherited.push({ ...summary, inheritedFrom: { key: serving.originKey, name: summary.methodName } });
    }
    return [...own, ...inherited];
  }

  /**
   * SM-19 (ARB-R-16) : rattache un modèle à un document attendu d'une méthode, ou retire le lien (`templateId` nul). Le lien est tenu
   * ici, jamais dans la définition. La clé de méthode et la sorte doivent concorder. Ni modèle copié, ni modèle effacé.
   */
  setDeliverableTemplate(p: { methodKey: string; deliverableId: string; templateId: string | null }): { methodKey: string; deliverableId: string; templateId: string | null } {
    const typeKey = this.deliverableTypeKey(p.methodKey, p.deliverableId);
    if (typeKey === null) throw new PosError('VALIDATION', 'Ce document attendu n’existe pas dans cette méthode.');
    this.inOneInstant(() => {
      const before = this.s.db.get<{ template_id: string }>('SELECT template_id FROM document_template_links WHERE method_key = ? AND deliverable_id = ?', p.methodKey, p.deliverableId);
      if (p.templateId === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM document_template_links WHERE method_key = ? AND deliverable_id = ?', p.methodKey, p.deliverableId);
        this.record(null, TEMPLATE_ENTITY, before.template_id, 'template_unlinked', 'Modèle retiré d’un document attendu', { methodKey: p.methodKey, deliverableId: p.deliverableId });
        return;
      }
      const t = this.templateRow(p.templateId);
      if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
      const a = this.requireAssociation(t, 'le rattacher à un document attendu');
      if (a.methodKey !== p.methodKey) throw new PosError('VALIDATION', 'Ce modèle est associé à une autre méthode que ce document attendu.');
      if (a.typeKey !== typeKey) throw new PosError('VALIDATION', 'Ce modèle est associé à une autre sorte de document que ce document attendu.');
      if (before?.template_id === t.id) return;
      this.s.db.run(
        `INSERT INTO document_template_links (method_key, deliverable_id, template_id, linked_at, linked_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (method_key, deliverable_id) DO UPDATE SET template_id = excluded.template_id, linked_at = excluded.linked_at, linked_by = excluded.linked_by`,
        p.methodKey,
        p.deliverableId,
        t.id,
        this.s.now(),
        this.s.actor.name,
      );
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_linked', `Modèle « ${t.name} » rattaché à un document attendu`, { methodKey: p.methodKey, deliverableId: p.deliverableId });
    });
    return { methodKey: p.methodKey, deliverableId: p.deliverableId, templateId: p.templateId };
  }

  /** Sorte d'un document attendu, lue dans la version la plus récente (brouillon compris) qui le porte ; `null` s'il n'existe nulle part. */
  protected deliverableTypeKey(methodKey: string, deliverableId: string): string | null {
    const versions = this.s.methods.list({ includeDrafts: true }).filter((m) => m.key === methodKey);
    for (const v of [...versions].reverse()) {
      const found = (this.s.methods.get(methodKey, v.version).definition.deliverables ?? []).find((d) => d.id === deliverableId);
      if (found) return found.typeKey;
    }
    return null;
  }

  getTemplate(templateId: string): TemplateDetail {
    const r = this.templateRow(templateId);
    const versions = this.templateVersions(r.id);
    return { ...this.toTemplateSummary(r, versions), versions: versions.map((v) => this.toTemplateVersion(v)) };
  }

  /**
   * Copie un fichier modèle dans l'espace (inspection préalable ; le fichier source n'est jamais modifié). Avec
   * `anonymize`, la copie conservée est débarrassée des métadonnées identifiantes (retirées : `removed`).
   *
   * Relance 3 : la source est lue **une seule fois** (tampon) ; ces octets sont écrits dans un dossier de travail privé du
   * système (jamais dans `files/documents/modeles/<id>/`), inspectés là (contrôle du contenu actif EC-31 compris), puis
   * anonymisés à partir de cette copie privée (relue sans suivre de lien). Inspection, taille, empreinte et octets rangés
   * viennent donc de la même lecture, jamais d'une relecture par chemin de la source ou de la cible, qu'un lien ou une autre
   * écriture aurait pu changer. Source de l'espace (`expected`, copie d'un modèle) : lue sans suivre de lien et refusée si son
   * empreinte diffère de celle de sa ligne (CONFLICT, rien n'est écrit) ; source choisie par la personne : le chemin choisi est suivi.
   * `work` : dossier de travail privé, retiré par l'appelant. Le geste peut être mené plusieurs fois (`onShares`) : chaque fois a le sien.
   */
  protected storeTemplateFile(
    work: string,
    sourcePath: string,
    templateId: string,
    version: number,
    opts: {
      anonymize?: boolean | undefined;
      fileName?: string;
      acceptActiveContent?: boolean | undefined;
      privateSource?: boolean;
      /** Source de l'espace : numéro et empreinte de la ligne qui la décrit. */
      expected?: { sha256: string; version: number };
      /** ATQ-02 : zone relevée par le gestionnaire sur le fichier choisi (`undefined` : relevée ici sur `sourcePath`). */
      sourceZone?: number | null | undefined;
      /** Nom à part dans le dossier du modèle (D-622) : un brouillon réécrit ne remplace jamais le fichier que sa ligne cite encore. */
      mark?: string;
    } = {},
  ) {
    const adapter = adapterFor(opts.fileName ?? sourcePath);
    // Chemin normalisé une seule fois (`..` résolus sans toucher au disque) : la marche, la taille et la lecture portent sur le même
    // chemin ; « lien/../x » ne se lit plus à travers le lien, que la marche ne voyait pas.
    const chosenPath = resolve(sourcePath);
    // Source choisie sous la racine des documents ou de l'espace : un lien (fichier ou dossier) est refusé avant toute lecture, rien n'est écrit.
    // D234-IMPORT-DOCUMENT-SANS-LIEN : « sous une racine » par le texte ou par le chemin réel du dossier parent (`chosenRootPlace`) ;
    // la marche et la lecture portent sur le chemin contrôlé.
    const chosen = !opts.privateSource && !opts.expected;
    // ATQ-02 (D-377) : zone de Windows du fichier choisi, relevée sur l'original (jamais sur une copie) ; `null` hors de Windows.
    const sourceZone = opts.sourceZone !== undefined ? opts.sourceZone : chosen ? readZoneId(chosenPath) : null;
    const place = chosen ? this.chosenRootPlace(chosenPath) : null;
    if (place) {
      const link = this.chosenSourceLink(place.controlled);
      if (link !== null) throw chosenSourceLink(link);
    }
    const sourceSize = fileSize(chosenPath);
    const fileName = opts.fileName ?? safeFileName(basename(sourcePath), `modele${adapter.extensions[0]}`);
    const relativePath = `files/documents/modeles/${templateId}/v${version}-${opts.mark ? `${opts.mark}-` : ''}${fileName}`;
    // Rangé dans le magasin (D-500), ou en clair dans le dossier commun des documents.
    const kept = this.stores(null);
    const target = kept ? null : this.absWrite(relativePath);
    // D231-MODELES-SANS-LIEN (1) : dossiers du chemin et fichier de la version vus par `lstat` et à leur place, avant toute écriture.
    if (target !== null) this.assertTemplatePathInPlace(relativePath);
    const limit = Math.max(MAX_DOCUMENT_BYTES, sourceSize * 2);
    // Lecture unique de la source.
    let source: Buffer;
    if (opts.privateSource) source = this.readNoFollow(chosenPath, limit, 'Le paquet du modèle');
    else if (opts.expected) {
      source = this.readNoFollow(chosenPath, limit, 'Le fichier du modèle');
      if (sha256(source) !== opts.expected.sha256) {
        throw new PosError('CONFLICT', `Le fichier du modèle (version ${opts.expected.version}) a été remplacé pendant la copie : il ne correspond plus à la version enregistrée. Project OS n’a rien écrit. Réessayez.`);
      }
    } else source = place ? this.readChosenSource(place.controlled, limit) : this.readNoFollow(chosenPath, limit, 'Le fichier', false);
    const ext = extname(fileName);
    const dir = mkdtempSync(join(work, 'essai-'));
    const { removed, inspection, content } = (() => {
      // Même nom que la source (les messages d'inspection le citent), dans un sous-dossier : jamais confondue avec la copie de travail.
      mkdirSync(join(dir, 'source'));
      const copy = join(dir, 'source', basename(sourcePath));
      writeFileSync(copy, source);
      const before = adapter.inspect(copy);
      // Écart EC-31 : un contenu actif (jamais exécuté ici) n'entre dans l'espace que sur confirmation explicite.
      if (before.activeContent.length > 0 && !opts.acceptActiveContent) {
        throw new PosError(
          'VALIDATION',
          `Ce fichier contient du contenu actif (${before.activeContent.join(' ; ')}) : confirmez que vous en connaissez l’origine pour l’importer.`,
          { activeContent: before.activeContent },
        );
      }
      if (!opts.anonymize) return { removed: [] as string[], inspection: before, content: source };
      const temp = join(dir, `copie${ext}`);
      const out = adapter.anonymizedCopy(copy, temp);
      // Relevé avant l'inspection (qui suivrait un lien), relecture sans suivre de lien ensuite : un lien posé à la place de la
      // copie est refusé (CONFLICT), jamais inspecté ni lu.
      if (lstatSync(temp).isSymbolicLink()) throw linkTookPlace('La copie anonymisée');
      const inspected = adapter.inspect(temp);
      return { removed: out, inspection: inspected, content: this.readNoFollow(temp, limit, 'La copie anonymisée') };
    })();
    const stored = { adapter, inspection, fileName, relativePath, size: content.length, sha: sha256(content), removed, sourceZone, kept };
    if (target === null) {
      this.keep(content, { size: stored.size, sha256: stored.sha });
      return stored;
    }
    // L'inspection prend du temps : le dossier a pu être remplacé par un lien.
    this.assertTemplatePathInPlace(relativePath);
    // Une cible déjà présente qui a plus d'un nom (lien physique) serait remise en écriture par son chemin : le fichier visé, hors
    // de l'espace, changerait de mode. Refus avant toute écriture.
    if (hasOtherName(target)) throw templateOtherNameRefusal(target, 'import');
    writeFileAtomic(target, content, { readOnly: false, replaceReadOnly: true, failure: WRITE_FAILURE });
    return stored;
  }

  protected insertTemplate(p: {
    id: string;
    name: string;
    description: string;
    methodKey: string | null;
    typeKey: string | null;
    format: string;
    origin: TemplateOrigin;
    originRef: string | null;
    scope?: TemplateScope;
  }): void {
    const now = this.s.now();
    const who = this.s.actor.name;
    this.s.db.run(
      `INSERT INTO document_templates (id, name, description, method_key, type_key, format, archived_at, origin, origin_ref, scope, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
      p.id, p.name, p.description, p.methodKey ?? '', p.typeKey ?? '', p.format, p.origin, p.originRef, p.scope ?? 'private', now, who, now, who,
    );
  }

  /** Contrôle d'une association demandée (méthode existante, type de document) ; retourne le libellé du type. */
  protected checkAssociation(methodKey: string, typeKey: string): string {
    const def = this.s.methods.definition(methodKey, this.latestMethodVersion(methodKey, typeKey));
    return this.documentType(def, typeKey).label;
  }

  /** Geste qui enregistre un modèle : mené d'un trait, avec un dossier de travail privé retiré ensuite. */
  protected templateGesture<T>(work: (directory: string) => T): Promise<T> {
    return this.inPrivateDirectory(async (directory) => onShares(this.s, () => work(directory)));
  }

  async importTemplate(p: {
    sourcePath: string;
    name: string;
    description?: string | undefined;
    methodKey?: string | undefined;
    typeKey?: string | undefined;
    metadata?: 'remove' | 'keep' | undefined;
    library?: boolean | undefined;
    acceptActiveContent?: boolean | undefined;
    /** ATQ-02 : zone de Windows relevée par le gestionnaire sur le fichier choisi (avant copie ou conversion). */
    sourceZone?: number | null | undefined;
  }): Promise<TemplateDetail> {
    return this.templateGesture((work) => {
      if (p.methodKey && p.typeKey) this.checkAssociation(p.methodKey, p.typeKey);
      // Identifiants pris par `newEntityId()` (imposés au rejeu, C2) : le modèle d'abord, sa première version ensuite.
      const id = this.s.newEntityId();
      const versionId = this.s.newEntityId();
      // Retrait par défaut des métadonnées identifiantes : conservées seulement sur choix explicite (modèle privé). Le
      // contenu visible n'est pas modifié (contrôle R-16 : l'interface invite à le relire).
      const stored = this.storeTemplateFile(work, p.sourcePath, id, 1, { anonymize: p.library || p.metadata !== 'keep', acceptActiveContent: p.acceptActiveContent, sourceZone: p.sourceZone });
      this.writeNewTemplate(
        {
          templateId: id,
          name: p.name,
          description: p.description ?? '',
          methodKey: p.methodKey ?? null,
          typeKey: p.typeKey ?? null,
          format: stored.adapter.format,
          origin: 'imported',
          originRef: null,
          scope: p.library ? 'library' : 'private',
          ...this.recordedTemplateVersion(versionId, 1, stored, [], null),
        },
        stored,
        // ATQ-02 : l'origine du fichier reçu est gardée, dans la même transaction que la version ; les documents produits la reprennent.
        () => noteTemplateOrigin(this.s.db, versionId, stored.sourceZone, this.s.now()),
      );
      return this.getTemplate(id);
    });
  }

  /**
   * Inspection d'un fichier AVANT import (rien n'est écrit) : emplacements, problèmes, et métadonnées identifiantes
   * qui seraient retirées de la copie.
   */
  inspectFile(sourcePath: string): DocumentsResults['documents.inspectFile'] {
    const adapter = adapterFor(sourcePath);
    fileSize(sourcePath);
    const i = adapter.inspect(sourcePath);
    return { format: adapter.format, slots: i.slots, problems: i.problems, notices: i.notices, remarks: i.remarks, identifying: i.identifying, activeContent: i.activeContent, unreadable: i.unreadable, review: i.review };
  }

  /**
   * Aide à la relecture d'un modèle de l'espace (EC-33) : version donnée, ou dernière version publiée du modèle (à
   * défaut la dernière version). Lecture seule.
   */
  reviewTemplate(p: { versionId: string } | { templateId: string }): ContentReview {
    let v: TemplateVersionRow;
    if ('versionId' in p) v = this.versionRow(p.versionId);
    else {
      this.templateRow(p.templateId);
      const versions = this.templateVersions(p.templateId);
      const chosen = [...versions].reverse().find((x) => x.status === 'published') ?? versions[versions.length - 1];
      if (!chosen) throw new PosError('NOT_FOUND', 'Ce modèle n’a aucune version.', { templateId: p.templateId });
      v = chosen;
    }
    return adapterOf(this.templateRow(v.template_id).format).review(this.templateFile(v));
  }

  /* ------------------------------------------------------------ Bibliothèque générique, copie, association */

  library(): LibraryEntry[] {
    return LIBRARY.map((t) => {
      const pv = previewLibrary(t);
      return { key: t.key, version: t.version, name: t.name, description: t.description, slots: pv.slots, paragraphs: pv.paragraphs };
    });
  }

  async addFromLibrary(p: { libraryKey: string; name?: string | undefined }): Promise<TemplateDetail> {
    const lib = libraryTemplate(p.libraryKey);
    if (!lib) throw new PosError('NOT_FOUND', 'Ce modèle ne figure pas (ou plus) dans la bibliothèque de cette version de l’application.', { key: p.libraryKey });
    return this.templateGesture((work) => {
      const id = this.s.newEntityId();
      const versionId = this.s.newEntityId();
      const fileName = safeFileName(`${lib.name}.docx`);
      // Paquet construit dans un dossier de travail privé (jamais sous modeles/<id>) et relu sans suivre de lien.
      const built = join(mkdtempSync(join(work, 'modele-')), 'bibliotheque.docx');
      writeLibraryPackage(lib, built);
      const stored = this.storeTemplateFile(work, built, id, 1, { fileName, privateSource: true });
      const name = p.name ?? lib.name;
      this.writeNewTemplate(
        // CR-MODELE : le modèle neutre de compte rendu arrive avec ses correspondances (liste fermée) ; les autres, sans.
        { templateId: id, name, description: lib.description, methodKey: null, typeKey: null, format: stored.adapter.format, origin: 'library', originRef: `${lib.key} v${lib.version}`, scope: 'private', ...this.recordedTemplateVersion(versionId, 1, stored, libraryBindings(lib.key), null) },
        stored,
      );
      return this.getTemplate(id);
    });
  }

  async copyTemplate(p: {
    templateId: string;
    versionId?: string | undefined;
    name: string;
    detach?: boolean | undefined;
    anonymize?: boolean | undefined;
    methodKey?: string | undefined;
    typeKey?: string | undefined;
    library?: boolean | undefined;
  }): Promise<TemplateDetail> {
    return this.templateGesture((work) => {
      const src = this.templateRow(p.templateId);
      const versions = this.templateVersions(src.id);
      const v = p.versionId ? versions.find((x) => x.id === p.versionId) : versions[versions.length - 1];
      if (!v) throw new PosError('NOT_FOUND', 'Version de modèle introuvable.', { versionId: p.versionId });
      const path = this.templateFile(v);
      const source = this.association(src);
      // Rattachement de la copie : autre rattachement demandé, aucun (bibliothèque, détachée) ou celui de l'original.
      const target = p.methodKey && p.typeKey ? { methodKey: p.methodKey, typeKey: p.typeKey } : p.library || p.detach ? null : source;
      if (p.methodKey && p.typeKey) this.checkAssociation(p.methodKey, p.typeKey);
      const sameTarget = !!target && !!source && target.methodKey === source.methodKey && target.typeKey === source.typeKey;
      const id = this.s.newEntityId();
      const versionId = this.s.newEntityId();
      // Copie d'un fichier déjà dans l'espace : son contenu actif éventuel a été accepté à son import (EC-31). Source lue une seule
      // fois, sans suivre de lien, et refusée si ses octets ne portent plus l'empreinte de sa ligne.
      const stored = this.storeTemplateFile(work, path, id, 1, { anonymize: p.anonymize || p.library, fileName: v.file_name, acceptActiveContent: true, expected: { sha256: v.sha256, version: Number(v.version) } });
      // Même rattachement : toutes les correspondances ; autre méthode ou autre type : celles qu'elle comprend (D-672). Revalidées à la publication.
      const known = parseJson<Binding[]>(v.bindings, []);
      const bindings = !target
        ? []
        : sameTarget
          ? keptBindings(known, stored.inspection.slots)
          : reboundBindings(known, stored.inspection.slots, { def: this.s.methods.definition(target.methodKey, this.latestMethodVersion(target.methodKey, target.typeKey)), docTypeKey: target.typeKey });
      const keep = target;
      this.writeNewTemplate(
        {
          templateId: id,
          name: p.name,
          description: src.description,
          methodKey: keep?.methodKey ?? null,
          typeKey: keep?.typeKey ?? null,
          format: src.format as RecordTemplateParams['format'],
          origin: 'copy',
          originRef: `${src.name} v${v.version}`,
          scope: p.library ? 'library' : 'private',
          ...this.recordedTemplateVersion(versionId, 1, stored, bindings, null),
        },
        stored,
        // ATQ-02 : une copie garde l'origine de la version copiée (un modèle reçu ne devient pas « créé ici » en le copiant).
        () => noteTemplateOrigin(this.s.db, versionId, templateZone(this.s.db, v.id), this.s.now()),
      );
      return this.getTemplate(id);
    });
  }

  associateTemplate(p: { templateId: string; methodKey: string; typeKey: string }): TemplateDetail {
    const typeLabel = this.checkAssociation(p.methodKey, p.typeKey);
    this.inOneInstant(() => {
      const t = this.templateRow(p.templateId);
      if (t.method_key === p.methodKey && t.type_key === p.typeKey) return;
      if (t.scope === 'library') {
        throw new PosError('CONFLICT', 'Un modèle de la bibliothèque générique reste sans rattachement : copiez-le (copie privée) pour l’associer à une méthode.');
      }
      // CR-MODELE (C-d) : un modèle de compte rendu ne se rattache pas à une méthode (ses sources ne lisent que la réunion).
      if (this.minutesMarked(t)) {
        throw new PosError('CONFLICT', 'Ce modèle est un modèle de compte rendu de réunion : il reste sans rattachement. Retirez d’abord ses données de compte rendu pour l’associer à une méthode.');
      }
      if (this.templateVersions(t.id).some((v) => v.status === 'published')) {
        throw new PosError('CONFLICT', 'Ce modèle a déjà des versions publiées pour une autre association : copiez-le pour l’associer à une autre méthode (l’original et ses documents restent inchangés).');
      }
      // Revue g36 : un lien n'est valable que pour la méthode et la sorte du modèle ; changer son rattachement le retire.
      this.s.db.run('DELETE FROM document_template_links WHERE template_id = ?', t.id);
      this.s.db.run('UPDATE document_templates SET method_key = ?, type_key = ? WHERE id = ?', p.methodKey, p.typeKey, t.id);
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_associated', `Modèle « ${t.name} » associé à la méthode « ${this.methodNameOf(p.methodKey)} » (${typeLabel})`, { methodKey: p.methodKey, typeKey: p.typeKey });
    });
    return this.getTemplate(p.templateId);
  }

  /** Dissociation volontaire (modèle sans version publiée) : le modèle et ses correspondances sont conservés. */
  dissociateTemplate(templateId: string): TemplateDetail {
    this.inOneInstant(() => {
      const t = this.templateRow(templateId);
      if (!this.association(t)) return;
      if (this.templateVersions(t.id).some((v) => v.status === 'published')) {
        throw new PosError('CONFLICT', 'Ce modèle a des versions publiées (des documents peuvent en dépendre) : copiez-le sans rattachement ; l’original reste inchangé.');
      }
      this.s.db.run('DELETE FROM document_template_links WHERE template_id = ?', t.id);
      this.s.db.run(`UPDATE document_templates SET method_key = '', type_key = '' WHERE id = ?`, t.id);
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_dissociated', `Modèle « ${t.name} » dissocié de la méthode « ${this.methodNameOf(t.method_key)} » (conservé sans rattachement)`, { methodKey: t.method_key, typeKey: t.type_key });
    });
    return this.getTemplate(templateId);
  }

  async importTemplateVersion(p: { templateId: string; sourcePath: string; note?: string | undefined; acceptActiveContent?: boolean | undefined; sourceZone?: number | null | undefined }): Promise<TemplateDetail> {
    return this.templateGesture((work) => {
      const t = this.templateRow(p.templateId);
      if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le avant d’en importer une nouvelle version.');
      const versions = this.templateVersions(t.id);
      if (versions.some((v) => v.status === 'draft')) {
        throw new PosError('CONFLICT', 'Une version brouillon de ce modèle existe déjà : publiez-la ou abandonnez-la avant d’en importer une autre.');
      }
      const last = versions[versions.length - 1];
      const next = (last ? Number(last.version) : 0) + 1;
      if (adapterFor(p.sourcePath).format !== t.format) throw new PosError('VALIDATION', 'Le nouveau fichier doit être du même format que le modèle.');
      const versionId = this.s.newEntityId();
      const stored = this.storeTemplateFile(work, p.sourcePath, t.id, next, { acceptActiveContent: p.acceptActiveContent, sourceZone: p.sourceZone });
      // Reprise des correspondances des emplacements conservés (même nom, même nature) : explicites, visibles.
      const previous = last ? parseJson<Binding[]>(last.bindings, []) : [];
      const kept = keptBindings(previous, stored.inspection.slots);
      const params = templateVersionRecordSchema.parse({ templateId: t.id, ...this.recordedTemplateVersion(versionId, next, stored, kept, p.note ?? null) });
      try {
        this.inOneInstant(() => {
          this.applyTemplateVersionRecord(params);
          noteTemplateOrigin(this.s.db, versionId, stored.sourceZone, this.s.now()); // ATQ-02, comme `importTemplate`.
        });
      } catch (e) {
        if (!stored.kept) this.removeTemplateFile(stored.relativePath);
        throw e;
      }
      return this.getTemplate(t.id);
    });
  }

  updateTemplate(p: { templateId: string; name?: string | undefined; description?: string | undefined; archived?: boolean | undefined }): TemplateDetail {
    this.inOneInstant(() => {
      const t = this.templateRow(p.templateId);
      const changes: string[] = [];
      if (p.name !== undefined && p.name !== t.name) {
        this.s.db.run('UPDATE document_templates SET name = ? WHERE id = ?', p.name, t.id);
        changes.push(`renommé en « ${p.name} »`);
      }
      if (p.description !== undefined && p.description !== t.description) {
        this.s.db.run('UPDATE document_templates SET description = ? WHERE id = ?', p.description, t.id);
        changes.push('description modifiée');
      }
      if (p.archived !== undefined && p.archived !== (t.archived_at !== null)) {
        this.s.db.run('UPDATE document_templates SET archived_at = ? WHERE id = ?', p.archived ? this.s.now() : null, t.id);
        changes.push(p.archived ? 'archivé' : 'désarchivé');
      }
      if (changes.length === 0) return;
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_updated', `Modèle « ${t.name} » ${changes.join(', ')}`);
    });
    return this.getTemplate(p.templateId);
  }

  setBindings(versionId: string, bindings: Binding[]): TemplateVersion {
    return this.inOneInstant(() => {
      const v = this.versionRow(versionId);
      if (v.status !== 'draft') throw new PosError('IMMUTABLE', 'Cette version du modèle est publiée : ses correspondances sont figées. Importez une nouvelle version pour les modifier.');
      const t = this.templateRow(v.template_id);
      this.s.db.run('UPDATE document_template_versions SET bindings = ? WHERE id = ?', JSON.stringify(bindings), v.id);
      this.touchTemplate(t.id);
      this.record(null, TEMPLATE_ENTITY, t.id, 'bindings_updated', `Modèle « ${t.name} » v${v.version} : correspondances enregistrées (${bindings.length})`, { version: Number(v.version) });
      return this.toTemplateVersion(this.versionRow(v.id));
    });
  }

  protected issuesFor(v: TemplateVersionRow, t: TemplateRow, def: MethodDefinition): BindingIssue[] {
    const fileProblems: BindingIssue[] = parseJson<string[]>(v.problems, []).map((m) => ({ slot: null, severity: 'error', message: m }));
    const bindings = parseJson<Binding[]>(v.bindings, []);
    // CR-MODELE : sources `cr.*`, `reunion.*` et liste `@cr.sections` interdites dans un modèle rattaché (refus explicite).
    const reserved = reservedMinutesIssues(bindings);
    const ordinary = validateBindings(bindings, parseJson<TemplateSlot[]>(v.slots, []), { def, docTypeKey: this.requireAssociation(t, 'valider ses correspondances').typeKey });
    return [...fileProblems, ...reserved, ...ordinary.filter((i) => !reserved.some((r) => r.slot !== null && r.slot === i.slot))];
  }

  /** CR-MODELE (points 2 et 4) : problèmes d'un modèle de compte rendu contre la liste fermée (fichier, format, sources). */
  protected minutesIssuesFor(v: TemplateVersionRow, t: TemplateRow): BindingIssue[] {
    const fileProblems: BindingIssue[] = parseJson<string[]>(v.problems, []).map((m) => ({ slot: null, severity: 'error', message: m }));
    return [...fileProblems, ...validateMinutesBindings(parseJson<Binding[]>(v.bindings, []), parseJson<TemplateSlot[]>(v.slots, []), { format: t.format })];
  }

  validateBindingsOf(versionId: string, methodVersion?: string): BindingValidation {
    const v = this.versionRow(versionId);
    const t = this.templateRow(v.template_id);
    const a = this.association(t);
    if (!a && this.minutesMarked(t)) {
      // CR-MODELE : modèle de compte rendu (marque déduite) → liste fermée, sans méthode.
      const issues = this.minutesIssuesFor(v, t);
      return { versionId, methodKey: '', methodVersion: '', issues, valid: !issues.some((i) => i.severity === 'error') };
    }
    if (!a) {
      // Modèle conservé sans association : rien n'est bloqué, seule la publication attend une association.
      return {
        versionId,
        methodKey: '',
        methodVersion: '',
        issues: [{ slot: null, severity: 'error', message: 'Modèle sans association : associez-le à une méthode et à un type de document pour relier ses emplacements et le publier.' }],
        valid: false,
      };
    }
    const version = methodVersion ?? this.latestMethodVersion(a.methodKey, a.typeKey);
    const def = this.s.methods.definition(a.methodKey, version);
    const issues = this.issuesFor(v, t, def);
    return { versionId, methodKey: a.methodKey, methodVersion: version, issues, valid: !issues.some((i) => i.severity === 'error') };
  }

  /** Modèles publiés d'une méthode, avec les correspondances qui ne tiennent plus dans une version (brouillon compris) ; `issues` vide : tout tient. */
  checkMethodVersion(methodKey: string, version: string): { templateId: string; templateName: string; version: number; issues: BindingIssue[] }[] {
    const def = this.s.methods.definition(methodKey, version);
    const out: { templateId: string; templateName: string; version: number; issues: BindingIssue[] }[] = [];
    for (const t of this.s.db.all<TemplateRow>('SELECT * FROM document_templates WHERE method_key = ? AND archived_at IS NULL ORDER BY name', methodKey)) {
      const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
      const last = published[published.length - 1];
      if (!last) continue;
      out.push({ templateId: t.id, templateName: t.name, version: Number(last.version), issues: this.issuesFor(last, t, def) });
    }
    return out;
  }

  /**
   * Publie un brouillon. Geste local : un lien (même sans cible) à la place du fichier ou d'un dossier de son chemin refuse
   * la publication avant toute inscription ; le descripteur est ouvert sans suivre de lien dans la transaction (ELOOP : refus
   * clair, rien inscrit) et gardé jusqu'au `fchmod` qui suit : aucun intervalle au dernier élément (D231-MODELES-SANS-LIEN).
   * Après l'ouverture, les dossiers du chemin sont revus et le descripteur est recoupé avec le chemin (`holdTemplateVersionFile`) :
   * un dossier devenu lien dans l'intervalle, que l'ouverture a traversé, est refusé (CONFLICT, rien inscrit) ; un fichier qui a
   * plus d'un nom (lien physique) compte comme un lien (relance 4), un autre nœud sans lien est refusé comme « changé pendant la publication ».
   */
  publishTemplateVersion(versionId: string, methodVersion?: string): TemplateDetail {
    let held: number | null = null;
    let templateId: string;
    try {
      templateId = this.inOneInstant(() => {
        const v = this.versionRow(versionId);
        if (v.status !== 'draft') throw new PosError('IMMUTABLE', 'Cette version du modèle est déjà publiée.');
        const t = this.templateRow(v.template_id);
        if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le avant de publier.');
        // CR-MODELE (point 2) : un modèle de compte rendu (marque déduite de ce brouillon) se publie sans rattachement.
        const minutes = !this.association(t) && this.minutesMarked(t);
        if (!minutes) this.requireAssociation(t, 'le publier');
        // D231-MODELES-SANS-LIEN (2) : lien (même sans cible) à la place du fichier ou d'un dossier : refus avant toute inscription.
        // Un fichier gardé dans le magasin n'est jamais modifiable : rien à protéger.
        if (!this.onlyKept(v)) {
          this.assertTemplatePathInPlace(v.relative_path, 'publish');
          held = this.holdTemplateVersionFile(v.relative_path);
        }
        const validation = this.validateBindingsOf(v.id, methodVersion);
        // Un brouillon de méthode change encore : un modèle ne se publie que contre une version publiée (D-753).
        if (!minutes && this.s.methods.list({ includeDrafts: true }).some((m) => m.key === t.method_key && m.version === validation.methodVersion && m.status === 'draft')) {
          throw new PosError('VALIDATION', `La méthode « ${this.methodNameOf(t.method_key)} » est encore en préparation : publiez-la, ce modèle peut être publié avec elle.`);
        }
        const errors = validation.issues.filter((i) => i.severity === 'error');
        if (errors.length) {
          throw new PosError(
            'VALIDATION',
            minutes
              ? `Le modèle de compte rendu ne peut pas être publié : ${plural(errors.length, 'problème', 'problèmes')} au regard de la liste de sources fermée du compte rendu.`
              : `Le modèle ne peut pas être publié : ${plural(errors.length, 'problème', 'problèmes')} de correspondance avec la méthode « ${this.methodNameOf(t.method_key)} » (version ${validation.methodVersion}).`,
            errors.map<Issue>((i) => ({ path: i.slot ?? undefined, message: i.message })),
          );
        }
        this.s.db.run(
          `UPDATE document_template_versions SET status = 'published', slots = ?, problems = ?, published_at = ?, published_by = ?, validated_method_version = ? WHERE id = ?`,
          v.slots,
          v.problems,
          this.s.now(),
          this.s.actor.name,
          minutes ? null : validation.methodVersion,
          v.id,
        );
        this.touchTemplate(t.id);
        this.record(
          null,
          TEMPLATE_ENTITY,
          t.id,
          'template_published',
          `Modèle « ${t.name} » : version ${v.version} publiée (${minutes ? 'modèle de compte rendu de réunion' : `méthode « ${this.methodNameOf(t.method_key)} » (version ${validation.methodVersion})`})`,
          { version: Number(v.version), methodVersion: minutes ? null : validation.methodVersion, ...(minutes ? { minutes: true } : {}) },
        );
        return t.id;
      });
    } catch (e) {
      if (held !== null) closeQuietly(held);
      throw e;
    }
    // Jamais de `chmod` à travers un lien : `fchmod` sur le descripteur ouvert sans suivre de lien et recoupé avec le chemin
    // (D231-MODELES-SANS-LIEN (2)).
    if (held !== null) {
      try {
        fchmodSync(held, 0o444);
      } catch {
        /* la protection du fichier est une précaution ; l'empreinte reste contrôlée à l'usage */
      } finally {
        closeQuietly(held);
      }
    }
    return this.getTemplate(templateId);
  }

  /**
   * Ouvre le fichier d'une version de modèle sans suivre de lien (`openNoFollowSync`) puis le recoupe avec son chemin : les
   * dossiers du chemin sont revus (`copyLink`, un dossier remplacé par un lien depuis le relevé est traversé par l'ouverture,
   * qui ne refuse que le dernier élément), le fichier ne doit avoir qu'un nom (`nlink` du descripteur : un lien physique est un
   * fichier ordinaire au relevé, mais protéger ce nom protégerait aussi l'autre, hors de l'espace) et l'identité du descripteur
   * (appareil et numéro de nœud, `fstat`) doit être celle du chemin (`lstat`). Lien : descripteur fermé, refus CONFLICT (rien
   * inscrit). Fichier à plusieurs noms : même refus avec son propre texte (« a un autre nom ailleurs sur le disque (lien
   * physique) », jamais « remplacé par un lien »). Limite : le réalignement (`realign.ts`, hors de la tranche, `carryLinkedTree`)
   * reporte les fichiers des versions par lien physique et peut laisser un second nom dans « .<nom>.realign-ancien » quand il ne
   * peut pas retirer la copie précédente : la publication de ce brouillon est alors refusée tant que cet autre nom existe. Autre
   * nœud à ce chemin sans lien : refus CONFLICT « a changé pendant la publication ». Fichier absent ou illisible : aucun
   * descripteur (`null`, la protection est une précaution). Limite : sans numéro de nœud fiable (zéro, certains systèmes FAT),
   * seuls le relevé des dossiers et le nombre de noms s'appliquent.
   */
  protected holdTemplateVersionFile(relativePath: string): number | null {
    const path = this.abs(relativePath);
    const root = this.abs('files/documents');
    let fd: number;
    try {
      fd = openNoFollowSync(path, READ_NONBLOCK);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ELOOP') return null;
      throw templateLinkRefusal(path, root, 'publish');
    }
    const place = this.placeOfHeld(relativePath, fd);
    if (place === 'in-place') return fd;
    closeQuietly(fd);
    if (place === 'changed') {
      throw new PosError('CONFLICT', 'Le fichier de cette version a changé pendant la publication : Project OS n’y a rien protégé ni publié. Réessayez.', { path });
    }
    if (place === 'names') throw templateOtherNameRefusal(path, 'publish');
    const link = this.copyLink(relativePath);
    throw templateLinkRefusal(link ?? path, root, 'publish', this.placeRefusalOf(link));
  }

  /**
   * Le descripteur ouvert est bien le fichier de ce chemin (`holdTemplateVersionFile`) : `link` si un dossier du chemin est un
   * lien, `names` si le fichier a plus d'un nom (lien physique), `changed` si le chemin désigne un autre nœud (fichier remplacé sans
   * lien), `in-place` sinon. Un relevé impossible ne fait jamais refuser.
   */
  protected placeOfHeld(relativePath: string, fd: number): 'in-place' | 'link' | 'names' | 'changed' {
    if (this.copyLink(relativePath) !== null) return 'link';
    try {
      const held = fstatSync(fd, { bigint: true });
      if (held.nlink > 1n) return 'names';
      const placed = lstatSync(this.abs(relativePath), { bigint: true });
      if (held.ino === 0n || placed.ino === 0n) return 'in-place';
      return held.dev === placed.dev && held.ino === placed.ino ? 'in-place' : 'changed';
    } catch {
      return 'in-place';
    }
  }

  /** Le fichier de cette version est dans le magasin, et rien n'est resté en clair à son ancienne place. */
  protected onlyKept(v: TemplateVersionRow): boolean {
    return keptDocument(this.s.db, { rel: v.relative_path, sha256: v.sha256, by: { source: 'document_template_versions', owner: v.id } }) !== null && lstatSync(this.abs(v.relative_path), { throwIfNoEntry: false }) === undefined;
  }

  /**
   * Abandonne un brouillon. Geste local : un dossier du chemin remplacé par un lien ou une jonction refuse l'abandon, rien
   * n'est supprimé (le retirer rendrait inscriptible puis supprimerait le fichier visé, hors de l'espace) ; un lien à la place
   * du fichier est retiré lui-même.
   */
  discardTemplateDraft(versionId: string): null {
    const v = this.versionRow(versionId);
    const kept = this.onlyKept(v);
    this.inOneInstant(() => {
      if (v.status !== 'draft') throw new PosError('IMMUTABLE', 'Une version publiée ne peut pas être supprimée.');
      const t = this.templateRow(v.template_id);
      const linkedDir = kept ? null : this.copyLink(dirname(v.relative_path));
      if (linkedDir !== null) throw templateLinkRefusal(linkedDir, this.abs('files/documents'), 'remove', this.placeRefusalOf(linkedDir));
      // Sous Windows, retirer un fichier à plusieurs noms en retire l'attribut « lecture seule » commun : geste local refusé, rien retiré.
      if (!kept && onWindows() && hasOtherName(this.abs(v.relative_path))) throw templateOtherNameRefusal(this.abs(v.relative_path), 'remove');
      this.s.db.run('DELETE FROM document_template_versions WHERE id = ?', v.id);
      this.s.db.run('DELETE FROM template_origin_marks WHERE template_version_id = ?', v.id); // ATQ-02 : la marque suit la version.
      forgetDrafts(this.s.db, [v.id]); // D-1524
      const remaining = this.templateVersions(t.id).length;
      if (remaining === 0) {
        // Revue g36 : le lien à un document attendu suit le modèle abandonné (le modèle n'existe plus).
        this.s.db.run('DELETE FROM document_template_links WHERE template_id = ?', t.id);
        this.s.db.run('DELETE FROM document_templates WHERE id = ?', t.id);
      }
      else this.touchTemplate(t.id);
      const said = remaining === 0 ? `Modèle « ${t.name} » abandonné avant publication` : `Modèle « ${t.name} » : brouillon v${v.version} abandonné`;
      this.record(null, TEMPLATE_ENTITY, t.id, 'template_draft_discarded', said, { version: Number(v.version) });
    });
    dropIfUnused(this.s, v.sha256);
    if (kept) return null;
    const removal = this.removeTemplateFile(v.relative_path);
    if (removal !== 'removed') {
      // Rien retiré, vu seulement au second relevé : un dossier remplacé par un lien depuis l'inscription, ou un fichier à plusieurs
      // noms sous Windows (autre nom posé depuis le premier relevé) ; l'historique le dit aussi.
      const why = removal === 'folder-link' ? 'un dossier de cette version est devenu un lien pendant l’abandon : Project OS n’y a rien retiré ni changé' : `fichier de cette version : ${OTHER_NAME_KEPT}`;
      this.inOneInstant(() =>
        this.record(null, TEMPLATE_ENTITY, v.template_id, 'template_draft_file_kept', `Modèle : brouillon v${v.version} abandonné ; ${why}`, {
          version: Number(v.version),
          notRemoved: true,
        }),
      );
    }
    return null;
  }

  /**
   * Copie hors de l'espace du fichier d'une version de modèle, anonymisée à la demande (même adaptateur que
   * `copyTemplate`). Destination par l'aide commune des exports (R-41, `util/export-target.ts`) : jamais dans l'espace,
   * remplacement seulement s'il est confirmé (`overwrite`), dossier existant ; copie préparée dans un dossier temporaire
   * privé du système, puis copie atomique vers la cible (aucun fichier voisin de la cible n'est touché).
   *
   * Dossier de travail retiré AVANT de rendre la main par le contrat commun (`runInWorkDirectory`), jamais par un
   * `finally` qui lève (audit du 2026-10-16, B1) :
   * - vérifié sous Linux (exécuté) : la copie « rien à retirer » d'une version publiée (0o444) en reprenait le mode
   *   (`copyFileSync` de `package.ts`, désormais écrite comme un fichier neuf) ;
   * - lu dans les sources, non exécuté sous Windows : le `rmSync` du processus principal (Node d'Electron, lié à libc++)
   *   refuse en EPERM un fichier à l'attribut lecture seule ; déduit (non exécuté sous Windows) : l'export, **déjà
   *   réussi**, était remplacé par cette erreur (création d'extension impossible, retrait des métadonnées coché par défaut).
   * Retrait impossible : l'export réussi est rendu et le dossier resté est tracé au journal du poste (le résultat de
   * l'API n'a pas de champ d'avertissement) ; un refus d'origine garde son code et ses détails, suivi de l'avertissement.
   */
  async exportTemplateFile(p: { versionId: string; targetPath: string; anonymize?: boolean | undefined; overwrite?: boolean | undefined }): Promise<{ path: string; removed: string[]; sha256: string; replaced: boolean }> {
    const v = this.versionRow(p.versionId);
    const t = this.templateRow(v.template_id);
    const source = await onShares(this.s, () => this.templateFile(v), (path, local) => local(path));
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'Le fichier du modèle exporté', example: 'C:\\Users\\vous\\Documents\\modele.docx' });
    const templateLeftover = (directory: string): string => `Le dossier de travail temporaire n’a pas pu être supprimé : il peut contenir une copie du modèle, supprimez-le (${directory}).`;
    const { value, leftover } = await runInWorkDirectory(
      temporaryFolder('project-os-modele-'),
      async (dir) => {
        const temp = join(dir, basename(target.path));
        let removed: string[] = [];
        try {
          if (p.anonymize) removed = adapterOf(t.format).anonymizedCopy(source, temp);
          else writeFileSync(temp, readFileSync(source));
          // Modèle de présentation venu d'une présentation générée : la copie qui sort est sans repères (FMT-PPTX2).
          stripOutboundCopy(temp, t.format, 'Export du fichier du modèle');
        } catch (e) {
          if (PosError.is(e)) throw e;
          throw new PosError('INTERNAL', 'Le fichier du modèle n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
        }
        const w = await copyExportFile(temp, target, 'Le fichier du modèle n’a pas pu être écrit à cet emplacement.');
        return { path: w.path, removed, sha256: w.sha256, replaced: w.replaced };
      },
      templateLeftover,
    );
    if (leftover) console.warn(`[documents:nettoyage] Export du fichier du modèle « ${t.name} » réussi (${value.path}) : ${leftover}`);
    return value;
  }

  /** Mention portée par la copie d'un fichier dont les métadonnées identifiantes ont été retirées (texte unique : l'écran et le rejeu le relisent). */
  protected static readonly REMOVED_METADATA_NOTICE = /^Métadonnées identifiantes retirées de cette copie : (.*)\. Le contenu visible \(texte, noms, logos, images\) n’a pas été modifié/s;

  /**
   * Version de modèle décidée → forme de l'opération « enregistrer » : aucun chemin, aucun octet (le contenu est désigné par
   * `fileRefs`). Les textes sont bornés comme le contrat.
   */
  protected recordedTemplateVersion(versionId: string, number: number, stored: ReturnType<DocumentTemplates['storeTemplateFile']>, bindings: Binding[], note: string | null): { version: RecordedTemplateVersion; fileRefs: FileRef[] } {
    const clamp = (t: string) => (t.length > 2000 ? t.slice(0, 2000) : t);
    const common = {
      versionId,
      number,
      fileName: stored.fileName,
      slots: stored.inspection.slots as unknown[],
      problems: stored.inspection.problems.map(clamp),
      notices: [
        ...stored.inspection.notices,
        ...(stored.removed.length
          ? [`Métadonnées identifiantes retirées de cette copie : ${stored.removed.join(' ; ')}. Le contenu visible (texte, noms, logos, images) n’a pas été modifié : relisez-le avant de partager le modèle.`]
          : []),
      ].map(clamp),
      bindings,
      note,
    };
    return { version: { ...common, contentIndex: 0 } as RecordedTemplateVersion, fileRefs: [{ sha256: stored.sha, size: stored.size, fileName: stored.fileName }] };
  }

  /**
   * Nouveau modèle (import, bibliothèque, copie) : le geste local décide, **valide les paramètres** (`templateRecordSchema`),
   * puis écrit par le seul chemin d'écriture (`applyTemplateRecord`) à partir des paramètres validés. Fichier écrit avant ;
   * retiré si l'écriture échoue.
   */
  protected writeNewTemplate(draft: Omit<RecordTemplateParams, 'fileRefs'> & { fileRefs: FileRef[] }, stored: ReturnType<DocumentTemplates['storeTemplateFile']>, alsoInTransaction?: () => void): void {
    try {
      const params = templateRecordSchema.parse({ ...draft, originRef: draft.originRef == null ? null : draft.originRef.slice(0, 200) });
      this.inOneInstant(() => {
        this.applyTemplateRecord(params);
        alsoInTransaction?.();
      });
    } catch (e) {
      // Dans le magasin, le contenu part de lui-même si le geste échoue (`keepContent`).
      if (!stored.kept) this.removeTemplateFile(stored.relativePath);
      throw e;
    }
  }

  /** Fichier d'une version de modèle reçue : taille et empreinte du contenu désigné, ou de la mention « sans contenu » ; chemin dérivé, jamais reçu. */
  protected recordedTemplateFile(templateId: string, v: RecordedTemplateVersion, fileRefs: readonly FileRef[]): { relativePath: string; size: number; sha256: string } {
    const ref = fileRefs[v.contentIndex];
    if (!ref) throw new PosError('VALIDATION', 'Version de modèle sans contenu.', { versionId: v.versionId });
    if (ref.fileName !== v.fileName) throw new PosError('VALIDATION', 'Le contenu désigné ne correspond pas au fichier de la version du modèle.', { versionId: v.versionId });
    return { relativePath: `files/documents/modeles/${templateId}/v${v.number}-${v.fileName}`, size: ref.size, sha256: ref.sha256 };
  }

  protected insertRecordedTemplateVersion(templateId: string, v: RecordedTemplateVersion, file: { relativePath: string; size: number; sha256: string }): void {
    this.s.db.run(
      `INSERT INTO document_template_versions (id, template_id, version, status, file_name, relative_path, size, sha256, slots, problems, notices, bindings, note, created_at, created_by)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      v.versionId, templateId, v.number, v.fileName, file.relativePath, file.size, file.sha256,
      JSON.stringify(v.slots), JSON.stringify(v.problems), JSON.stringify(v.notices ?? []), JSON.stringify(v.bindings), v.note ?? null,
      this.s.now(), this.s.actor.name,
    );
  }

  /**
   * Écrit un modèle et sa première version (brouillon) : **seul chemin d'écriture**, appelé par le geste local (identifiants
   * déjà pris, dans l'ordre, avant l'écriture du fichier). Un modèle déjà présent avec le même contenu : sans effet.
   */
  protected applyTemplateRecord(p: RecordTemplateParams): { templateId: string; versionId: string } {
    // Le chemin du fichier est dérivé de ces identifiants : seule la forme d'un identifiant créé ici est admise (jamais un segment
    // `..` ni un séparateur reçu d'un autre poste — le contrat ne borne que la longueur).
    if (!UUID_PATTERN.test(p.templateId) || !UUID_PATTERN.test(p.version.versionId)) throw new PosError('VALIDATION', 'Identifiant de modèle ou de version invalide : rien n’a été appliqué.');
    if (p.version.number !== 1) throw new PosError('VALIDATION', 'Un nouveau modèle commence à la version 1.', { templateId: p.templateId });
    const file = this.recordedTemplateFile(p.templateId, p.version, p.fileRefs);
    const known = this.s.db.get<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE id = ?', p.version.versionId);
    if (this.s.db.get('SELECT 1 AS x FROM document_templates WHERE id = ?', p.templateId)) {
      if (known && known.template_id === p.templateId && known.sha256 === file.sha256 && Number(known.size) === file.size) return { templateId: p.templateId, versionId: p.version.versionId };
      throw new PosError('CONFLICT', 'Un modèle de même identifiant existe déjà avec un autre contenu : rien n’a été appliqué.', { templateId: p.templateId });
    }
    this.insertTemplate({
      id: p.templateId,
      name: p.name,
      description: p.description,
      methodKey: p.methodKey,
      typeKey: p.typeKey,
      format: p.format,
      origin: p.origin,
      originRef: p.originRef ?? null,
      scope: p.scope,
    });
    this.insertRecordedTemplateVersion(p.templateId, p.version, file);
    const removed = this.removedMetadataOf(p.version.notices ?? []);
    const where = p.methodKey && p.typeKey ? (this.labels(p.methodKey, p.typeKey).typeLabel ?? p.typeKey) : 'sans association';
    if (p.origin === 'library') {
      const m = /^(\S+) v(\d+)$/.exec(p.originRef ?? '');
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_added_from_library', `Modèle « ${p.name} » ajouté depuis la bibliothèque générique (copie propre à l’Espace de travail, sans association)`, {
        libraryKey: m?.[1] ?? p.originRef ?? null,
        libraryVersion: m ? Number(m[2]) : null,
      });
    } else if (p.originRef === CREATED_HERE) {
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_created', `Modèle « ${p.name} » créé dans Project OS (${where})`, { name: p.name, methodKey: p.methodKey, typeKey: p.typeKey, format: p.format });
    } else if (p.origin === 'copy') {
      const m = /^(.*) v(\d+)$/s.exec(p.originRef ?? '');
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_copied', `Modèle « ${p.name} » créé par copie de ${m ? `« ${m[1]} » v${m[2]}` : (p.originRef ?? 'un autre modèle')}${p.methodKey ? '' : ' (sans association)'}${removed.length ? ' — métadonnées identifiantes retirées' : ''}`, {
        originRef: p.originRef ?? null,
        anonymized: removed,
      });
    } else {
      this.record(null, TEMPLATE_ENTITY, p.templateId, 'template_imported', `Modèle « ${p.name} » importé (${where}, ${plural(p.version.slots.length, 'emplacement', 'emplacements')})${removed.length ? ' — métadonnées identifiantes retirées de la copie' : ''}`, {
        name: p.name,
        methodKey: p.methodKey,
        typeKey: p.typeKey,
        fileName: p.version.fileName,
        anonymized: removed,
        activeContent: (p.version.notices ?? []).filter((n) => n.startsWith('Contenu actif : ')).map((n) => n.slice('Contenu actif : '.length)),
      });
    }
    return { templateId: p.templateId, versionId: p.version.versionId };
  }

  protected removedMetadataOf(notices: readonly string[]): string[] {
    for (const n of notices) {
      const m = DocumentTemplates.REMOVED_METADATA_NOTICE.exec(n);
      if (m) return m[1]!.split(' ; ');
    }
    return [];
  }

  /**
   * Nouvelle version (brouillon) d'un modèle existant. La règle de l'import est refaite : modèle présent et non archivé,
   * aucun brouillon en cours, numéro = suivant.
   */
  protected applyTemplateVersionRecord(p: RecordTemplateVersionParams, writtenHere = false): { templateId: string; versionId: string } {
    if (!UUID_PATTERN.test(p.templateId) || !UUID_PATTERN.test(p.version.versionId)) throw new PosError('VALIDATION', 'Identifiant de modèle ou de version invalide : rien n’a été appliqué.');
    const t = this.templateRow(p.templateId);
    const file = this.recordedTemplateFile(p.templateId, p.version, p.fileRefs);
    const same = this.s.db.get<TemplateVersionRow>('SELECT * FROM document_template_versions WHERE id = ?', p.version.versionId);
    if (same) {
      if (same.template_id === p.templateId && same.sha256 === file.sha256 && Number(same.size) === file.size) return { templateId: p.templateId, versionId: p.version.versionId };
      throw new PosError('CONFLICT', 'Une version de modèle de même identifiant existe déjà avec un autre contenu : rien n’a été appliqué.', { versionId: p.version.versionId });
    }
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le avant d’en ajouter une nouvelle version.');
    const versions = this.templateVersions(t.id);
    const taken = versions.find((v) => Number(v.version) === p.version.number);
    if (taken) {
      throw new PosError('CONFLICT', `${taken.created_by} a déjà ajouté la version ${p.version.number} du modèle « ${t.name} » avant vous ; votre fichier est conservé sur votre poste.`, { templateId: t.id, version: p.version.number });
    }
    const draft = versions.find((v) => v.status === 'draft');
    if (draft) throw new PosError('CONFLICT', `Une version brouillon du modèle « ${t.name} » (version ${draft.version}, de ${draft.created_by}) existe déjà : publiez-la ou abandonnez-la avant d’en ajouter une autre ; votre fichier est conservé sur votre poste.`, { templateId: t.id });
    const last = versions[versions.length - 1];
    if (p.version.number !== (last ? Number(last.version) : 0) + 1) throw new PosError('CONFLICT', 'La version indiquée ne suit pas la dernière version du modèle.', { templateId: t.id });
    this.insertRecordedTemplateVersion(t.id, p.version, file);
    this.touchTemplate(t.id);
    this.record(null, TEMPLATE_ENTITY, t.id, writtenHere ? 'template_version_written' : 'template_version_imported', `Modèle « ${t.name} » : version ${p.version.number} ${writtenHere ? 'écrite dans Project OS' : 'importée'} (brouillon)`, { version: p.version.number, fileName: p.version.fileName });
    return { templateId: t.id, versionId: p.version.versionId };
  }
}
