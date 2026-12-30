/**
 * Service du module Documents (UC-23 à UC-28).
 * Un document géré est un objet du noyau (trait `document`) : son statut est le workflow du type, écrit par le
 * noyau. Ce service gère les compléments dans les tables `document_*` et les fichiers sous `files/documents/` :
 * - modèles importés, versionnés (versions publiées figées), rattachés à une méthode et à un type de document ;
 * - correspondances explicites emplacement → donnée, validées contre une version de méthode ;
 * - génération (valeurs absentes signalées, jamais inventées), versions jamais remplacées (fichiers en lecture
 *   seule, lignes figées par déclencheurs), copie de travail ouverte avec l'éditeur du poste ;
 * - détection des modifications hors application (empreinte SHA-256) et des divergences avec la donnée de
 *   référence, présentées avec leur provenance ; le report d'une valeur passe par le noyau, sur action humaine.
 * Toute écriture est transactionnelle et tracée dans l'historique (entités `document` et `document_template`).
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts`) → modèles (`service-templates.ts`) → rendu
 * (`service-rendering.ts`) → versions (`service-versions.ts`) → relevé des copies (`service-sync.ts`) → édition native
 * (`service-native.ts`) → modèles écrits ici (`service-template-editor.ts`) → reprise et divergences (`service-reuse.ts`) → ce fichier (génération, import, schémas,
 * archivage, rejeu des versions déclarées). Aides sans état : `service-support.ts` et `copy-io.ts`.
 */
import { noteImportedOrigin } from './origin-mark';
import { readZoneId } from '../../util/zone-mark';
import { readFileSync, rmSync } from '../../util/fs';
import { ensureFolderOf } from '../../util/temp-files';
import { basename, dirname, extname } from 'node:path';
import type { Binding, DocumentDetail, DocumentVersion, GenerationReport, TemplateSlot } from '../../../core/contracts/api/documents';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { DIAGRAM_FILE_EXTENSION, diagramOutline, encodeDiagram } from '../../../core/diagrams';
import { buildRenderModel, isRedactionMissing, validateBindings } from '../../../core/documents/sources';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { adapterOf } from './adapters';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { applyCarriedValues, carryOverEventSuffix, carryOverSentence } from '../../../core/documents/reuse';
import type { ListRestriction } from '../../../core/contracts/api/documents';
import { isWritable } from '../../../core/documents/written-slots';
import { plural } from '../../../core/domain/text';
import { provideDocumentEvidence } from '../core/phases';
import { type CarryOverParam, type ConvertedPieceText, DOCUMENT_ENTITY, type DetailsRow, type PreparedPieceContent, RESTRICTION_REPORT_KEY, type ReleveStaging, type VersionPlan, restrictionMap, storedRestriction, versionRead, workingFileName, writtenIds } from './service-support';
import { copyToNewFile, refuseProgramFile, removeQuietly, removeTemp } from './copy-io';
import { applyMergedValues, MERGE_REPORT_KEY, mergeNotice, storedMerge, type StoredMerge } from '../../../core/documents/merge-list';
import { DocumentReuse } from './service-reuse';

export class DocumentService extends DocumentReuse {
  /**
   * D-345 : contrôles de `generate` pour un nouveau document, sans rien écrire (lecture d'une liste avant un lot) : modèle non
   * archivé, rattaché, publié et servant la méthode du projet ; projet modifiable. Rend la dernière version publiée.
   */
  checkNewGeneration(projectId: string, templateId: string): { name: string; version: number; slots: TemplateSlot[]; bindings: Binding[] } {
    const t = this.templateRow(templateId);
    if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
    this.requireAssociation(t, 'générer un document');
    const tv = this.templateVersions(t.id).filter((v) => v.status === 'published').pop();
    if (!tv) throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’a aucune version publiée.`);
    const project = this.s.projects.get(projectId);
    this.s.projects.assertWritable(project);
    if (!this.serving(t, project)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est rattaché à une autre méthode que celle du projet.`);
    return { name: t.name, version: Number(tv.version), slots: parseJson<TemplateSlot[]>(tv.slots, []), bindings: parseJson<Binding[]>(tv.bindings, []) };
  }

  /**
   * D-816 : documents créés d'office par la méthode, encore sans aucune version, avec le modèle rattaché à ce document attendu : celui de la
   * méthode du projet, sinon celui de sa plus proche méthode d'origine. Une fiche créée à la main n'y est jamais.
   */
  expectedWithoutFile(projectId: string, elements: readonly string[]): { documentId: string; title: string; templateId: string }[] {
    const { methodKey } = this.s.projects.get(projectId);
    const keys = [methodKey, ...this.s.methods.ancestorsOf(methodKey)];
    return [...new Set(elements)].flatMap((element) => {
      const links = this.s.db.all<{ method_key: string; template_id: string }>('SELECT method_key, template_id FROM document_template_links WHERE deliverable_id = ?', element);
      const templateId = keys.map((k) => links.find((l) => l.method_key === k)?.template_id).find((id) => id !== undefined);
      if (templateId === undefined) return [];
      return this.s.db
        .all<{ id: string; title: string }>(
          `SELECT i.id, i.title FROM items i
            WHERE i.project_id = ? AND i.method_element = ? AND i.deleted_at IS NULL
              AND EXISTS (SELECT 1 FROM events e WHERE e.entity_kind = 'item' AND e.entity_id = i.id AND e.action = 'expected_created')
              AND NOT EXISTS (SELECT 1 FROM document_versions v WHERE v.document_id = i.id)`,
          projectId,
          element,
        )
        .map((i) => ({ documentId: i.id, title: i.title, templateId }));
    });
  }

  generate(p: {
    projectId: string;
    templateId: string;
    documentId?: string | undefined;
    title?: string | undefined;
    fields?: FieldValues | undefined;
    templateVersion?: number | undefined;
    templateVersionId?: string | undefined;
    carryOver?: CarryOverParam | undefined;
    restrictLists?: ListRestriction[] | undefined;
    /** D-1312 : réponses de la personne aux emplacements « à rédiger », nouveau document seulement. */
    written?: Record<string, string> | undefined;
    /** D-345 (`documents.generateMerged`) : valeurs d'une ligne de liste, nouveau document seulement. */
    merge?: StoredMerge | undefined;
  }): {
    document: DocumentDetail;
    version: DocumentVersion;
    report: GenerationReport;
  } {
    // Deux temps (C3) : *préparer* (lire, copier à côté la modification hors application, empreintes), puis *écrire en une
    // seule transaction* (relevé éventuel **et** nouvelle version).
    // Une modification hors application non encore enregistrée est conservée d'abord : rien n'est perdu. Décision
    // prise sur les octets relus (jamais une empreinte mémorisée) : la copie de travail va être remplacée ; copie
    // présente mais illisible : génération refusée.
    // Restriction des listes (BAO-14 étape 4) : toujours un nouveau document ; une régénération reprend la restriction rangée.
    if (p.restrictLists && p.documentId) throw new PosError('VALIDATION', 'Une génération restreinte crée toujours un nouveau document.');
    if (p.written && p.documentId) throw new PosError('VALIDATION', 'Ces réponses ne s’écrivent que dans un nouveau document : pour un document existant, complétez-le directement.');
    if (p.merge && p.documentId) throw new PosError('VALIDATION', 'Une génération depuis une liste crée toujours un nouveau document.');
    // Reprise (B3) : décidée et vérifiée avant toute écriture ; le serveur refait le calcul, le client n'envoie que des clés.
    const carry = p.carryOver ? this.prepareCarryOver(p, p.carryOver) : null;
    let releve: ReleveStaging | null = null;
    if (p.documentId) {
      releve = this.prepareReleve(p.documentId, 'refuse');
    }
    const written: string[] = [];
    try {
      const result = this.inOneInstant(() => {
        const t = this.templateRow(p.templateId);
        if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
        this.requireAssociation(t, 'générer un document');
        const tv = this.publishedVersion(t, p);
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        if (!this.serving(t, project)) throw new PosError('VALIDATION', `Le modèle « ${t.name} » est rattaché à une autre méthode que celle du projet.`);
        const def = this.s.projects.methodOf(project);
        const type = this.documentType(def, t.type_key);
        const adapter = adapterOf(t.format);
        const templatePath = this.templateFile(tv);

        let item: Item;
        let details: DetailsRow;
        let creating = false;
        if (p.documentId) {
          const c = this.docContext(p.documentId);
          if (c.item.projectId !== project.id) throw new PosError('VALIDATION', 'Ce document appartient à un autre projet.');
          if (c.item.typeKey !== t.type_key) throw new PosError('VALIDATION', 'Ce modèle ne correspond pas au type de ce document.');
          this.assertDocWritable(c);
          item = c.item;
          if (!c.details) {
            // Document créé hors du module : ses compléments sont créés à la première génération.
            this.s.db.run(
              `INSERT INTO document_details (document_id, project_id, template_id, working_path, archived_at, archived_by, created_at, created_by) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
              item.id, project.id, t.id, `files/documents/${item.id}/${workingFileName(item.ref, item.title)}${adapter.outputExtension}`, this.s.now(), this.s.actor.name,
            );
          } else if (c.details.template_id !== t.id) {
            this.s.db.run('UPDATE document_details SET template_id = ? WHERE document_id = ?', t.id, item.id);
          }
          details = this.details(item.id)!;
        } else {
          item = this.createDocumentItem(project, type, p.title ?? t.name, p.fields, t.id, adapter.outputExtension);
          details = this.details(item.id)!;
          creating = true;
        }

        const plans: VersionPlan[] = [];
        let next = this.nextVersion(item.id);
        // Relevé de la copie modifiée hors application : même transaction, même opération que la nouvelle version.
        if (releve) plans.push(this.planFileVersion(item, details, releve.staged, 'external', releve.text, releve.note, next++));
        const version = next;
        const slots = parseJson<TemplateSlot[]>(tv.slots, []);
        const allBindings = parseJson<Binding[]>(tv.bindings, []);
        const bindings = keptBindings(allBindings, slots);
        // Restriction : reçue (nouveau document) ou rangée avec la dernière version générée (régénération), jamais élargie.
        let restriction: ListRestriction[] | null = p.restrictLists ?? null;
        let restrictedFrom: number | null = null;
        if (!restriction && p.documentId) {
          const last = this.versionRows(item.id).filter((r) => r.source === 'generated').pop();
          restriction = last ? storedRestriction(last.report) : null;
          if (restriction) restrictedFrom = Number(last!.version);
        }
        const ctx = this.dataContext(project, def, type, item, version, restrictionMap(restriction));
        // D-345 : valeurs d'une ligne de liste, reçues (nouveau document) ou rangées avec la dernière version générée (régénération).
        let merge: StoredMerge | null = p.merge ?? null;
        if (merge) {
          const unknown = Object.keys(merge.values).filter((k) => !slots.some((s) => s.kind === 'scalar' && s.slot === k));
          if (unknown.length) throw new PosError('VALIDATION', `Le modèle « ${t.name} » n’a pas d’emplacement simple nommé ${unknown.map((k) => `« ${k} »`).join(', ')}.`);
        } else if (p.documentId) {
          const last = this.versionRows(item.id).filter((r) => r.source === 'generated').pop();
          merge = last ? storedMerge(parseJson<Record<string, unknown> | null>(last.report, null)) : null;
        }
        for (const slot of Object.keys(p.written ?? {})) {
          if (!isWritable(bindings, slot)) throw new PosError('VALIDATION', `Dans le modèle « ${t.name} », « ${slot} » n’est pas à rédiger par une personne : rien n’a été généré.`);
          if (p.carryOver?.slots?.includes(slot)) throw new PosError('VALIDATION', `« ${slot} » est à la fois repris d’un autre document et écrit dans la fenêtre : gardez l’un des deux.`);
        }
        const linked = buildRenderModel(bindings, ctx);
        const merged = merge ? applyMergedValues(linked, slots, merge, bindings) : linked;
        const built = p.written ? applyCarriedValues(merged, p.written) : merged;
        const { relativePath, fileName } = this.versionPath(details, version);
        // Dossier des versions (ou du document) remplacé par un lien : refus avant le temporaire (D229-COPIES-SANS-LIEN (4)).
        this.assertPlaceOfVersions(details);
        const temp = this.provisional(dirname(relativePath), `.${fileName}.`);
        ensureFolderOf(temp);
        written.push(temp);
        const rendered = adapter.render(templatePath, carry ? applyCarriedValues(built, carry.slotValues).model : built.model, temp);
        const content = readFileSync(temp);
        // Relecture de contrôle : le fichier produit doit être lisible et contenir ses emplacements balisés.
        const readBack = adapter.read(temp);
        removeQuietly(temp);
        const issues = validateBindings(allBindings, slots, { def, docTypeKey: t.type_key });
        const report = this.report(t, tv, def.version, rendered, issues, built.rows, built.missing);
        if (carry) {
          report.carryOver = carry.trace;
          report.notices = [...(report.notices ?? []), carryOverSentence(carry.trace)];
        }
        const mergedSlots = merge ? slots.filter((s) => s.kind === 'scalar' && s.slot in merge!.values).map((s) => s.slot) : [];
        if (merge && mergedSlots.length) report.notices = [...(report.notices ?? []), mergeNotice(merge, mergedSlots)];
        // Rangés : identifiants des lignes écrites, par type restreint (au plus le nombre de lignes du document).
        const kept = restriction ? restriction.map((r) => ({ typeKey: r.typeKey, itemIds: writtenIds(bindings, ctx, r.typeKey) })) : null;
        if (kept) {
          report.restricted = kept.map((r) => ({ typeKey: r.typeKey, label: findType(def, r.typeKey)?.label ?? r.typeKey, rows: r.itemIds.length }));
          const notes: string[] = [];
          if (restrictedFrom !== null) notes.push(`Listes limitées comme à la version ${restrictedFrom} : seuls les éléments alors retenus sont repris.`);
          for (const b of bindings) {
            if (b.kind === 'list' && kept.some((r) => r.typeKey === b.typeKey) && (built.rows[b.slot]?.length ?? 0) === 0) notes.push(`La liste « ${b.label || b.slot} » est limitée et ne contient aucune ligne.`);
          }
          if (notes.length) report.notices = [...(report.notices ?? []), ...notes];
        }
        plans.push({
          id: this.s.newEntityId(),
          number: version,
          source: 'generated',
          fileName,
          relativePath,
          stored: { size: content.length, sha256: sha256(content) },
          content,
          templateVersionId: tv.id,
          bindings,
          referenceValues: built.values,
          report: kept || merge ? ({ ...report, ...(kept ? { [RESTRICTION_REPORT_KEY]: kept } : {}), ...(merge ? { [MERGE_REPORT_KEY]: merge } : {}) } as GenerationReport) : report,
          text: readBack.text,
          state: item.state,
          note: null,
        });
        // Relevé éventuel et nouvelle version dans la même transaction.
        for (const plan of plans) this.writeVersion(plan, details, written);
        if (releve) this.record(project.id, DOCUMENT_ENTITY, item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: item.ref, version: plans[0]!.number });
        const versionId = plans[plans.length - 1]!.id;
        const missingCount = report.missing.length;
        this.record(
          project.id,
          DOCUMENT_ENTITY,
          item.id,
          'generated',
          // Tranche suites-libelles (suite de doc-b3) : les sections « à rédiger » sont dites à part, jamais comptées comme valeurs absentes.
          `Version ${version} générée depuis le modèle « ${t.name} » v${tv.version}${(() => {
            const toWrite = report.missing.filter(isRedactionMissing).length;
            const absent = missingCount - toWrite;
            const parts = [absent ? plural(absent, 'valeur absente signalée', 'valeurs absentes signalées') : '', toWrite ? plural(toWrite, 'section à rédiger', 'sections à rédiger') : ''].filter(Boolean);
            return parts.length ? ` — ${parts.join(', ')}` : '';
          })()}${carry ? carryOverEventSuffix(carry.trace) : ''}`,
          { ref: item.ref, version, templateId: t.id, templateVersion: Number(tv.version), missing: missingCount },
        );
        if (this.lastValidatedVersion(item, def, this.versionRows(item.id).filter((r) => r.id !== versionId)) !== null && stateCategory(def, item.typeKey, item.state) === 'done') {
          this.record(project.id, DOCUMENT_ENTITY, item.id, 'new_version_after_validation', `Nouvelle version ${version} créée alors que le document est dans un état terminé : la version validée reste consultable`, {
            version,
          });
        }
        // D-345 : dossier du document créé, retiré si le lot qui l'a créé est annulé (la ligne disparaît avec la base).
        const createdDir = creating ? this.abs(`files/documents/${item.id}`) : null;
        return { documentId: item.id, versionId, report, createdDir };
      });
      if (result.createdDir) {
        const dir = result.createdDir;
        this.s.onBatchAbort(() => rmSync(dir, { recursive: true, force: true }));
      }
      const document = this.get(result.documentId);
      return { document, version: document.versions.find((v) => v.id === result.versionId)!, report: result.report };
    } catch (e) {
      // Aucune écriture partielle : fichiers produits retirés si la transaction échoue. La copie de travail
      // d'un document existant n'a pas été touchée avant la transaction (relevé copié à côté seulement).
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      if (releve) removeTemp(releve.staged.path);
    }
  }

  importFile(p: {
    projectId: string;
    typeKey: string;
    sourcePath: string;
    title: string;
    fields?: FieldValues | undefined;
    origin?: { kind: 'import'; importId: string; sourceLabel: string } | undefined;
    /** Note « Converti depuis… » d'un ancien format (le gestionnaire convertit avant d'appeler), reportée sur la version 1. */
    conversionNote?: string | undefined;
    /** D-288 (Doc-F, ajout) : fichier d'origine d'un ancien format converti, gardé tel quel avec la version 1. */
    original?: string | undefined;
    /** SEC-N17 (D-377) : zone de Windows relevée sur le fichier choisi par le gestionnaire (`undefined` : relevée ici). */
    sourceZone?: number | null | undefined;
  }, converted?: ConvertedPieceText | PreparedPieceContent): DocumentDetail {
    refuseProgramFile(p.sourcePath);
    const sourceZone = p.sourceZone !== undefined ? p.sourceZone : readZoneId(p.sourcePath);
    const imported = this.importedContent(p.sourcePath, converted, p.original);
    const { content, text } = imported;
    const note = [p.conversionNote, imported.note].filter(Boolean).join('\n') || null;
    const written: string[] = [];
    const undoWorking: (() => void)[] = [];
    const discard: string[] = Buffer.isBuffer(content) ? [] : [content.path];
    if (imported.original) discard.push(imported.original.path);
    try {
      const id = this.inOneInstant(() => {
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        const def = this.s.projects.methodOf(project);
        const type = this.documentType(def, p.typeKey);
        // Provenance facultative (reprise d'un projet existant, chantier H) : enregistrée sur l'objet par le noyau.
        const item = this.createDocumentItem(project, type, p.title, p.fields, null, extname(p.sourcePath).toLowerCase(), p.origin);
        const details = this.details(item.id)!;
        const plan = this.planFileVersion(item, details, content, 'imported', text, note, 1);
        this.writeVersion(plan, details, written, extname(p.sourcePath).toLowerCase() === '.one' ? { undo: undoWorking, discard } : undefined);
        noteImportedOrigin(this.s.db, item.id, sourceZone, this.s.now());
        const anchor = imported.original ? this.keepOriginal(item.id, plan.id, imported.original, written) : null;
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', `Document importé : ${basename(p.sourcePath)} (version 1)`, { ref: item.ref, fileName: basename(p.sourcePath), ...(anchor ? { original: anchor } : {}) });
        return item.id;
      });
      return this.get(id);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      for (const undo of undoWorking.reverse()) undo();
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /**
   * SCHEMAS (ajout, UC-16 et UC-21) : crée un schéma — document du type choisi, version 1 — depuis un contenu **en mémoire**. Même
   * enchaînement qu'`importFile`, sans chemin : le contenu est validé par le noyau (`encodeDiagram` : bornes, forme stricte, structure,
   * taille en octets) **avant toute écriture**, et ce sont les octets écrits par le noyau qui sont rangés, jamais ceux de l'appelant.
   * Texte de recherche : le plan textuel (ni titre ni identifiant de tâche).
   */
  createDiagram(p: { projectId: string; typeKey: string; title: string; fields?: FieldValues | undefined; content: unknown }): DocumentDetail {
    const encoded = encodeDiagram(p.content);
    const content = Buffer.from(encoded.bytes);
    const text = diagramOutline(encoded.model);
    const written: string[] = [];
    try {
      const id = this.inOneInstant(() => {
        const project = this.s.projects.get(p.projectId);
        this.s.projects.assertWritable(project);
        const def = this.s.projects.methodOf(project);
        const type = this.documentType(def, p.typeKey);
        const item = this.createDocumentItem(project, type, p.title, p.fields, null, DIAGRAM_FILE_EXTENSION);
        const details = this.details(item.id)!;
        const plan = this.planFileVersion(item, details, content, 'imported', text, null, 1);
        this.writeVersion(plan, details, written);
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', 'Schéma créé', { ref: item.ref });
        return item.id;
      });
      return this.get(id);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    }
  }

  importVersion(p: { documentId: string; sourcePath: string; note?: string | undefined; original?: string | undefined; sourceZone?: number | null | undefined }, converted?: ConvertedPieceText | PreparedPieceContent): DocumentDetail {
    refuseProgramFile(p.sourcePath);
    const sourceZone = p.sourceZone !== undefined ? p.sourceZone : readZoneId(p.sourcePath); // SEC-N17 (D-377)
    const { content, text, note, original } = this.importedContent(p.sourcePath, converted, p.original);
    const written: string[] = [];
    const undoWorking: (() => void)[] = [];
    const discard: string[] = Buffer.isBuffer(content) ? [] : [content.path];
    // D-288 (Doc-F, ajout) : original d'un ancien format converti, gardé avec la version importée (retiré ici s'il ne l'est pas).
    if (original) discard.push(original.path);
    try {
      // Copie de travail remplacée ci-dessous : une modification hors application est conservée d'abord (copiée à côté
      // maintenant, enregistrée dans la même transaction que la version), sur ses octets relus ; copie présente mais
      // illisible : import refusé.
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) discard.push(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        if (!c.details) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier : générez-le ou importez-le d’abord.');
        const current = extname(c.details.working_path).toLowerCase();
        if (current && extname(p.sourcePath).toLowerCase() !== current) {
          throw new PosError('VALIDATION', `Le fichier doit avoir la même extension que le document (${current}).`);
        }
        const plans: VersionPlan[] = [];
        let next = this.nextVersion(c.item.id);
        if (releve) plans.push(this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, next++));
        plans.push(this.planFileVersion(c.item, c.details, content, 'imported', text, [p.note, note].filter(Boolean).join('\n') || null, next));
        for (const plan of plans) this.writeVersion(plan, c.details, written, plan.source === 'imported' && extname(p.sourcePath).toLowerCase() === '.one' ? { undo: undoWorking, discard } : undefined);
        noteImportedOrigin(this.s.db, c.item.id, sourceZone, this.s.now());
        const anchor = original ? this.keepOriginal(c.item.id, plans[plans.length - 1]!.id, original, written) : null;
        if (releve) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: c.item.ref, version: plans[0]!.number });
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', `Version ${next} importée : ${basename(p.sourcePath)}`, { ref: c.item.ref, version: next, ...(anchor ? { original: anchor } : {}) });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      for (const undo of undoWorking.reverse()) undo();
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /**
   * D-881 : le contenu d'une version gardée redevient celui de la version en cours, comme version nouvelle ; aucune version n'est effacée ni
   * réécrite. Une copie de travail modifiée hors application, abîmée ou non, est d'abord gardée comme version. Même enchaînement
   * qu'`importVersion`, sans relire le contenu : son texte de recherche est celui de la version reprise.
   */
  resumeVersion(p: { documentId: string; versionId: string; currentId: string }): DocumentDetail {
    const { path, sha256: expected } = this.versionFile(p.documentId, p.versionId);
    const written: string[] = [];
    const temp = this.provisional('files/documents', '.reprise-');
    const discard = [temp];
    try {
      const copied = copyToNewFile(path, temp, 'la version n’a pas été reprise', { noFollow: true });
      if (typeof copied !== 'object' || copied.sha256 !== expected) throw new PosError('CONFLICT', 'Le fichier de cette version a changé pendant sa lecture : rien n’a été repris. Réessayez.');
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) discard.push(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        const rows = this.versionRows(c.item.id);
        const latest = rows.at(-1);
        const source = rows.find((r) => r.id === p.versionId);
        if (!c.details || !latest || !source) throw new PosError('NOT_FOUND', 'Version introuvable.', { versionId: p.versionId });
        if (latest.id !== p.currentId) throw new PosError('CONFLICT', `La version ${latest.version} est arrivée depuis l’affichage : rien n’a été repris. Regardez-la, puis recommencez.`, { latestVersion: Number(latest.version), latestVersionId: latest.id });
        // D-880 : la version en cours ne se reprend que pour remplacer un fichier abîmé, jamais par-dessus un fichier qui se lit.
        if (latest.id === source.id && !releve?.damaged) {
          throw releve
            ? new PosError('CONFLICT', 'Le fichier de ce document se lit de nouveau, et il a changé : rien n’a été repris. Regardez-le, puis recommencez si besoin.')
            : new PosError('VALIDATION', `La version ${source.version} est déjà la version en cours.`);
        }
        if (extname(source.file_name).toLowerCase() !== extname(c.details.working_path).toLowerCase()) throw new PosError('VALIDATION', 'Cette version n’a pas la même extension que le document : elle ne peut pas être reprise.');
        let next = this.nextVersion(c.item.id);
        const plans: VersionPlan[] = [];
        if (releve) plans.push(this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, next++));
        const resumed = this.planFileVersion(c.item, c.details, { path: temp, ...copied }, 'imported', source.content_text, `Reprise de la version ${source.version}`, next);
        for (const plan of [...plans, resumed]) this.writeVersion(plan, c.details, written);
        if (releve) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: c.item.ref, version: plans[0]!.number });
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', `Version ${next} : reprise de la version ${source.version}`, { ref: c.item.ref, version: next, from: Number(source.version), resumed: { versionId: resumed.id, from: source.id } });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /**
   * SCHEMAS (ajout) : enregistre une nouvelle version d'un schéma depuis un contenu **en mémoire**. Même enchaînement
   * qu'`importVersion` (relevé d'une copie de travail modifiée hors application d'abord, dans la même transaction). `baseVersion` est
   * exigée : si une version plus récente existe, rien n'est écrit (`CONFLICT`). Le contenu est validé par le noyau avant toute écriture.
   */
  saveDiagramVersion(p: { documentId: string; baseVersion: number; baseVersionId?: string | undefined; content: unknown; note?: string | undefined }): DocumentDetail {
    const encoded = encodeDiagram(p.content);
    const content = Buffer.from(encoded.bytes);
    const text = diagramOutline(encoded.model);
    const written: string[] = [];
    const discard: string[] = [];
    try {
      const releve = this.prepareReleve(p.documentId, 'refuse');
      if (releve) discard.push(releve.staged.path);
      this.inOneInstant(() => {
        const c = this.docContext(p.documentId);
        this.assertDocWritable(c);
        if (!c.details || extname(c.details.working_path).toLowerCase() !== DIAGRAM_FILE_EXTENSION) {
          throw new PosError('VALIDATION', 'Ce document n’est pas un schéma : il ne peut pas recevoir une version de schéma.');
        }
        let next = this.nextVersion(c.item.id);
        const latest = next - 1;
        const rows = this.versionRows(c.item.id);
        const latestRow = rows.at(-1);
        const baseRow = versionRead(rows, p.baseVersion, p.baseVersionId);
        if (!latestRow || baseRow?.id !== latestRow.id) {
          const base = Number(baseRow?.version ?? p.baseVersion);
          throw new PosError(
            'CONFLICT',
            baseRow || base < latest
              ? `Ce schéma a déjà une version ${latest}, plus récente que la version ${base} que vous modifiez : rien n’a été enregistré. Rouvrez le schéma pour repartir de la dernière version.`
              : `La version ${base} de ce schéma n’existe pas (dernière version : ${latest}) : rien n’a été enregistré.`,
            { baseVersion: base, latestVersion: latest, latestVersionId: latestRow?.id },
          );
        }
        const plans: VersionPlan[] = [];
        if (releve) plans.push(this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, next++));
        plans.push({ ...this.planFileVersion(c.item, c.details, content, 'imported', text, p.note ?? null, next), madeFrom: latestRow.id });
        for (const plan of plans) this.writeVersion(plan, c.details, written);
        if (releve) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0]!.number}`, { ref: c.item.ref, version: plans[0]!.number });
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'version_imported', `Version ${next} du schéma enregistrée`, { ref: c.item.ref, version: next });
      });
      return this.get(p.documentId);
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      for (const f of discard) removeTemp(f);
    }
  }

  /* ============================================================ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

  /** Montre un document dans tous les projets, ou plus (D-1083). Il reste dans le sien : droits, versions et fichier ne changent pas. */
  setCommon(documentId: string, common: boolean): DocumentDetail {
    this.s.tx(() => {
      const c = this.docContext(documentId);
      this.s.projects.assertWritable(c.project);
      if (!c.details) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier : il n’y a rien à montrer aux autres projets.');
      if (common && c.details.archived_at) throw new PosError('IMMUTABLE', 'Ce document est archivé : désarchivez-le avant de le montrer dans tous les projets.');
      if ((c.details.common_at !== null) === common) return;
      this.s.db.run('UPDATE document_details SET common_at = ? WHERE document_id = ?', common ? this.s.now() : null, c.item.id);
      this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, common ? 'shown_everywhere' : 'shown_here', common ? 'Document montré dans tous les projets' : 'Document montré dans ce projet seulement', { ref: c.item.ref });
    });
    return this.get(documentId);
  }

  /**
   * Archivage (gel du document) : une modification de la copie de travail non encore relevée est d'abord enregistrée
   * comme version, sur ses octets relus ; copie présente mais illisible : archivage refusé. Copie OneNote : non relue ici,
   * quelle que soit sa taille. Jusqu'à 16 Mio, elle n'est relevée que par le lecteur asynchrone (« Relire », retour dans
   * l'application) ; au-delà (T2c, D-SD-14 A), `syncOne` pourrait la relever sans lecteur, mais l'archivage ne le fait pas
   * encore (point ouvert). Limite : une modification OneNote non relevée reste sur le disque, hors des versions.
   */
  setArchived(documentId: string, archived: boolean): DocumentDetail {
    let releve: ReleveStaging | null = null;
    if (archived) {
      const c = this.docContext(documentId);
      this.s.projects.assertWritable(c.project);
      if (c.details && !c.details.archived_at && extname(c.details.working_path).toLowerCase() !== '.one') releve = this.prepareReleve(documentId, 'refuse');
      if (releve?.damaged) {
        removeTemp(releve.staged.path);
        throw this.damagedRefusal(documentId);
      }
    }
    const written: string[] = [];
    try {
      this.inOneInstant(() => {
        const c = this.docContext(documentId);
        this.s.projects.assertWritable(c.project);
        if (!c.details) {
          throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier géré : rien à archiver.');
        }
        if ((c.details.archived_at !== null) === archived) return;
        // Relevé éventuel de la copie modifiée, puis archivage : une seule opération « enregistrer une version ».
        const plans: VersionPlan[] = releve ? [this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, this.nextVersion(c.item.id))] : [];
        for (const plan of plans) this.writeVersion(plan, c.details, written);
        if (plans[0]) this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, 'external_change', `Modification hors application enregistrée comme version ${plans[0].number}`, { ref: c.item.ref, version: plans[0].number });
        this.s.db.run('UPDATE document_details SET archived_at = ?, archived_by = ? WHERE document_id = ?', archived ? this.s.now() : null, archived ? this.s.actor.name : null, c.item.id);
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, archived ? 'archived' : 'unarchived', archived ? 'Document archivé (versions conservées)' : 'Document désarchivé', { ref: c.item.ref });
      });
    } catch (e) {
      for (const f of written) removeQuietly(f);
      throw e;
    } finally {
      if (releve) removeTemp(releve.staged.path);
    }
    return this.get(documentId);
  }
}

/** Service des documents de la session (le même que celui du module : clé « documents »), pour `app/mount-permits.ts`. */
export const documentServiceOf = (session: WorkspaceSession): DocumentService => session.service('documents', (s) => new DocumentService(s));

// Preuve exigée au jalon (mandat D-288, L2.4) : le noyau lit les versions par ce port, sans importer ce module.
provideDocumentEvidence((session) => documentServiceOf(session));
