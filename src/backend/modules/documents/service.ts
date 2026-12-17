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
 * (`service-native.ts`) → reprise et divergences (`service-reuse.ts`) → ce fichier (génération, import, schémas,
 * archivage, rejeu des versions déclarées). Aides sans état : `service-support.ts` et `copy-io.ts`.
 */
import { noteImportedOrigin } from './origin-mark';
import { INTERNET_ZONE, readZoneId } from '../../util/zone-mark';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import type { Binding, DocumentDetail, DocumentVersion, GenerationReport, TemplateSlot } from '../../../core/contracts/api/documents';
import type { FieldValues, Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { DIAGRAM_FILE_EXTENSION, diagramOutline, encodeDiagram } from '../../../core/diagrams';
import { buildRenderModel, isRedactionMissing, parseDerivedSource, validateBindings } from '../../../core/documents/sources';
import { newId, UUID_PATTERN } from '../../../core/domain/ids';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { publishWithoutReplace } from '../../util/files';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { adapterOf } from './adapters';
import type { FileRef } from '../../../core/contracts/capture';
import { keptBindings } from '../../../core/documents/auto-bindings';
import { applyCarriedValues, carryOverEventSuffix, carryOverSentence, parseCarryOver, isOtherProjectTrace } from '../../../core/documents/reuse';
import type { ListRestriction } from '../../../core/contracts/api/documents';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { plural } from '../../../core/domain/text';
import { provideDocumentEvidence } from '../core/phases';
import { type CarryOverParam, type ConvertedPieceText, DOCUMENT_ENTITY, type DetailsRow, type PreparedPieceContent, RESTRICTION_REPORT_KEY, type RecordCreationParams, type RecordVersionParams, type RecordedVersion, type ReferenceValues, type ReleveStaging, type VersionPlan, type VersionRow, restrictionMap, safeFileName, storedRestriction, writtenIds } from './service-support';
import { copyToNewFile, refuseProgramFile, removeQuietly, removeTemp, tempBeside } from './copy-io';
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

  generate(p: {
    projectId: string;
    templateId: string;
    documentId?: string | undefined;
    title?: string | undefined;
    fields?: FieldValues | undefined;
    templateVersion?: number | undefined;
    carryOver?: CarryOverParam | undefined;
    restrictLists?: ListRestriction[] | undefined;
    /** D-345 (`documents.generateMerged`) : valeurs d'une ligne de liste, nouveau document seulement. */
    merge?: StoredMerge | undefined;
  }): {
    document: DocumentDetail;
    version: DocumentVersion;
    report: GenerationReport;
  } {
    // Trois temps (C3) : *préparer* (lire, copier à côté la modification hors application, empreintes), *déclarer*
    // (`journalUnder`), *écrire en une seule transaction* (relevé éventuel **et** nouvelle version).
    // Une modification hors application non encore enregistrée est conservée d'abord : rien n'est perdu. Décision
    // prise sur les octets relus (jamais une empreinte mémorisée) : la copie de travail va être remplacée ; copie
    // présente mais illisible : génération refusée.
    // UC08-REGEN (tranche REGEN) : la lecture de chaque élément repris est décidée avant toute écriture, donc avant cette
    // conservation (qui peut enregistrer une version) ; sources non résolues ici : décidée dans la transaction.
    // Restriction des listes (BAO-14 étape 4) : toujours un nouveau document ; une régénération reprend la restriction rangée.
    if (p.restrictLists && p.documentId) throw new PosError('VALIDATION', 'Une génération restreinte crée toujours un nouveau document.');
    if (p.merge && p.documentId) throw new PosError('VALIDATION', 'Une génération depuis une liste crée toujours un nouveau document.');
    // Reprise (B3) : décidée et vérifiée avant toute écriture ; le serveur refait le calcul, le client n'envoie que des clés.
    const carry = p.carryOver ? this.prepareCarryOver(p, p.carryOver) : null;
    let readsChecked = false;
    let releve: ReleveStaging | null = null;
    if (p.documentId) {
      const sources = this.regenerationSources(p as typeof p & { documentId: string });
      if (sources) {
        this.assertReadsEveryUsedItem(sources.bindings, sources.ctx);
        readsChecked = true;
      }
      releve = this.prepareReleve(p.documentId, 'refuse');
    }
    const written: string[] = [];
    try {
      const result = this.inOneInstant(() => {
        const t = this.templateRow(p.templateId);
        if (t.archived_at) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : désarchivez-le pour l’utiliser de nouveau.');
        this.requireAssociation(t, 'générer un document');
        const published = this.templateVersions(t.id).filter((v) => v.status === 'published');
        // Projet historique : une version publiée antérieure peut être choisie explicitement.
        const tv = p.templateVersion ? published.find((v) => Number(v.version) === p.templateVersion) : published[published.length - 1];
        if (!tv) {
          throw new PosError('VALIDATION', p.templateVersion ? `Le modèle « ${t.name} » n’a pas de version publiée ${p.templateVersion}.` : `Le modèle « ${t.name} » n’a aucune version publiée.`);
        }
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
              item.id, project.id, t.id, `files/documents/${item.id}/${safeFileName(`${item.ref} ${item.title}`)}${adapter.outputExtension}`, this.s.now(), this.s.actor.name,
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
        const linked = buildRenderModel(bindings, ctx);
        const built = merge ? applyMergedValues(linked, slots, merge, bindings) : linked;
        // UC08-REGEN : création (document créé dans cette transaction, annulé avec elle) ou régénération dont les
        // sources n'ont pas été résolues avant la conservation — avant le premier fichier écrit.
        if (!readsChecked) this.assertReadsEveryUsedItem(bindings, ctx);
        const { relativePath, fileName } = this.versionPath(details, version);
        // Dossier des versions (ou du document) remplacé par un lien : refus avant le temporaire (D229-COPIES-SANS-LIEN (4)).
        this.assertFolderInPlace(item.id, dirname(relativePath));
        const target = this.absWrite(relativePath);
        mkdirSync(join(target, '..'), { recursive: true });
        const temp = `${target}.gen`;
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
        // Déclarer, puis écrire : relevé éventuel et nouvelle version dans la même transaction.
        if (creating) this.declareCreation(project.id, item, type.key, p.title ?? t.name, p.fields, undefined, t.id, details, plans);
        else this.declareVersions(project.id, item.id, plans);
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
        // D4 (BAO-13, D-274 réponse 6) : totaux demandés par le modèle et non repris pour ce compte (droit du compte, jamais l'existence d'une ligne).
        const budgetUnread = bindings.some((b) => b.kind === 'scalar' && parseDerivedSource(b.source)?.scope === 'budget') && ctx.budget?.() === null;
        // D-345 : dossier du document créé, retiré si le lot qui l'a créé est annulé (la ligne disparaît avec la base).
        const createdDir = creating ? dirname(this.abs(details.working_path)) : null;
        return { documentId: item.id, versionId, report, budgetUnread, createdDir };
      });
      if (result.createdDir) {
        const dir = result.createdDir;
        this.s.onBatchAbort(() => rmSync(dir, { recursive: true, force: true }));
      }
      const document = this.get(result.documentId);
      // Phrase dite au seul compte qui génère : sur une copie du compte rendu de la réponse, jamais dans le compte rendu rangé (`plans[].report`).
      const report = result.budgetUnread ? { ...result.report, notices: [...(result.report.notices ?? []), 'Totaux du budget non repris : votre compte ne lit pas tout le budget du projet.'] } : result.report;
      return { document, version: document.versions.find((v) => v.id === result.versionId)!, report };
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
        this.declareCreation(project.id, item, type.key, p.title, p.fields, p.origin, null, details, [plan]);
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
   * Texte de recherche : le plan textuel (ni titre ni identifiant de tâche). Se journalise sous `documents.recordCreation`.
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
        this.declareCreation(project.id, item, type.key, p.title, p.fields, undefined, null, details, [plan]);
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
        this.declareVersions(c.project.id, c.item.id, plans);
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
   * SCHEMAS (ajout) : enregistre une nouvelle version d'un schéma depuis un contenu **en mémoire**. Même enchaînement
   * qu'`importVersion` (relevé d'une copie de travail modifiée hors application d'abord, dans la même transaction). `baseVersion` est
   * exigée : si une version plus récente existe, rien n'est écrit (`CONFLICT`). Le contenu est validé par le noyau avant toute écriture.
   */
  saveDiagramVersion(p: { documentId: string; baseVersion: number; content: unknown; note?: string | undefined }): DocumentDetail {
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
        if (!Number.isInteger(p.baseVersion) || p.baseVersion !== latest) {
          throw new PosError(
            'CONFLICT',
            p.baseVersion < latest
              ? `Ce schéma a déjà une version ${latest}, plus récente que la version ${p.baseVersion} que vous modifiez : rien n’a été enregistré. Rouvrez le schéma pour repartir de la dernière version.`
              : `La version ${p.baseVersion} de ce schéma n’existe pas (dernière version : ${latest}) : rien n’a été enregistré.`,
            { baseVersion: p.baseVersion, latestVersion: latest },
          );
        }
        const plans: VersionPlan[] = [];
        if (releve) plans.push(this.planFileVersion(c.item, c.details, releve.staged, 'external', releve.text, releve.note, next++));
        plans.push(this.planFileVersion(c.item, c.details, content, 'imported', text, p.note ?? null, next));
        this.declareVersions(c.project.id, c.item.id, plans);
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

  /**
   * Le chemin des fichiers d'un document est dérivé de son identifiant (`files/documents/<document>/…`) : un identifiant reçu
   * d'un autre poste n'a d'autre forme que celle d'un identifiant créé par l'application (SEC-REPLAY-IDENTIFIANTS). Le contrat
   * le borne déjà (`replayIdSchema`) ; ce contrôle tient aussi pour un appel qui n'a pas passé par lui. Refus avant toute écriture.
   */
  private assertRecordedIds(documentId: string, versions: readonly { versionId: string }[]): void {
    if (!UUID_PATTERN.test(documentId) || versions.some((v) => !UUID_PATTERN.test(v.versionId))) {
      throw new PosError('VALIDATION', 'Identifiant de document ou de version invalide : rien n’a été appliqué.');
    }
  }

  /**
   * Rejeu de `documents.recordCreation` : écrit l'objet du noyau (identifiant imposé), ses compléments puis ses versions,
   * sans rien régénérer. Chemins dérivés ici de champs validés, jamais reçus ; le fichier de chaque version arrive par
   * le magasin des contenus (passe de réception de `sync`). `texts` : textes de recherche recalculés par le gestionnaire
   * pour les versions dont le texte n'a pas voyagé (> 1 Mio).
   */
  recordCreation(p: RecordCreationParams, texts: ReadonlyMap<string, string> = new Map()): { documentId: string } {
    this.assertRecordedIds(p.documentId, p.versions);
    const authoritative = this.s.callInfo().replaySource !== 'received';
    return this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      if (authoritative && project.status !== 'active') throw new PosError('CONFLICT', `Le projet « ${project.name} » a été clôturé avant votre document ; votre fichier est conservé.`);
      if (authoritative) this.s.projects.assertWritable(project);
      if (authoritative) this.assertDeclaredSource(project, p.versions);
      const type = this.documentType(this.s.projects.methodOf(project), p.typeKey);
      const templateId = p.templateId && this.s.db.get('SELECT 1 AS x FROM document_templates WHERE id = ?', p.templateId) ? p.templateId : null;
      const item = this.createDocumentItem(project, type, p.title, p.fields, templateId, '', p.origin, p.workingName);
      if (item.id !== p.documentId) throw new PosError('CONFLICT', 'Rejeu divergent : le document créé n’a pas l’identifiant de l’original. Rien n’a été appliqué.', { documentId: p.documentId });
      const details = this.details(item.id)!;
      this.writeRecordedVersions(project, item, details, p.versions, p.fileRefs, texts, true);
      return { documentId: item.id };
    });
  }

  /**
   * Rejeu de `documents.recordVersion` : versions (relevé éventuel puis nouvelle version) d'un document existant, puis son
   * archivage si demandé. Au point (et seulement là : un poste qui reçoit une opération acceptée n'y refait pas les contrôles),
   * la version concurrente est **refusée** (jamais écrasée) : `baseVersionId` doit être la dernière version connue, le
   * document ne doit être ni supprimé, ni archivé, ni d'un projet clôturé. Le refus nomme l'auteur de la version arrivée
   * avant et son numéro ; le fichier de l'auteur est conservé dans son dossier de récupération.
   */
  recordVersion(p: RecordVersionParams, texts: ReadonlyMap<string, string> = new Map()): { documentId: string; versionIds: string[] } {
    this.assertRecordedIds(p.documentId, p.versions);
    const authoritative = this.s.callInfo().replaySource !== 'received';
    const cleanup: string[] = [];
    const out = this.s.tx(() => {
      const c = this.docContext(p.documentId);
      if (c.item.projectId !== p.projectId) throw new PosError('VALIDATION', 'Ce document n’appartient pas au projet indiqué.');
      const rows = this.versionRows(p.documentId);
      const latest = rows[rows.length - 1];
      if (p.versions.length > 0) {
        if (authoritative) {
          this.assertRecordable(c, rows, p);
          this.assertDeclaredSource(c.project, p.versions);
        }
        // Poste dont la copie de travail est antérieure à la base (document d'avant la mise à jour) : la copie vient de la
        // dernière version connue, jamais d'une version qui arrive.
        if (latest && !this.s.db.get('SELECT 1 AS x FROM document_working_copies WHERE document_id = ?', p.documentId)) this.setBase(p.documentId, latest);
      }
      let details = c.details;
      if (!details && p.versions.length > 0) {
        // Document créé hors du module, géré à la première génération (compléments absents ici).
        const first = p.versions[0]!;
        const working = /^v\d+-(.+)$/.exec(first.fileName)?.[1];
        if (!working) throw new PosError('VALIDATION', 'Nom de fichier de version invalide.');
        const template = first.templateVersionId ? this.s.db.get<{ template_id: string }>('SELECT template_id FROM document_template_versions WHERE id = ?', first.templateVersionId) : undefined;
        this.s.db.run(
          `INSERT INTO document_details (document_id, project_id, template_id, working_path, archived_at, archived_by, created_at, created_by) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`,
          c.item.id, c.project.id, template?.template_id ?? null, `files/documents/${c.item.id}/${working}`, this.s.now(), this.s.actor.name,
        );
        details = this.details(c.item.id);
      }
      if (!details) throw new PosError('VALIDATION', 'Ce document n’a pas encore de fichier géré.');
      // Opération acceptée par le point (reçue) : ses versions font foi. Une version de ce poste que le point n'a pas
      // retenue (même numéro, refusée ou pas encore envoyée) cède la place, son travail est gardé (§3.5).
      if (!authoritative && p.versions[0]) this.displaceLocalVersions(c.project, c.item, details, p.versions[0].number, new Set(p.versions.map((v) => v.versionId)), cleanup);
      this.writeRecordedVersions(c.project, c.item, details, p.versions, p.fileRefs, texts, false);
      if (p.archived !== undefined && (details.archived_at !== null) !== p.archived) {
        this.s.db.run('UPDATE document_details SET archived_at = ?, archived_by = ? WHERE document_id = ?', p.archived ? this.s.now() : null, p.archived ? this.s.actor.name : null, c.item.id);
        this.record(c.project.id, DOCUMENT_ENTITY, c.item.id, p.archived ? 'archived' : 'unarchived', p.archived ? 'Document archivé (versions conservées)' : 'Document désarchivé', { ref: c.item.ref });
      }
      return { documentId: c.item.id, versionIds: p.versions.map((v) => v.versionId) };
    });
    for (const f of cleanup) removeQuietly(f);
    return out;
  }

  /**
   * Version concurrente de ce poste, **jamais retenue par le point** : elle cède la place à la version du point de même
   * numéro (les versions du point font foi, même ordre partout). Rien n'est perdu : le fichier de chaque version cédée est
   * gardé dans `files/documents/<document>/recovered/` (non servi, propre au poste) et la copie de travail — qui en
   * portait le contenu — reste telle quelle, désormais **modifiée** par rapport à sa base (la version qui précède) : son
   * enregistrement (« Enregistrer comme nouvelle version ») crée la version suivante, sans nouveau dépôt (le contenu est
   * déjà au point). Les versions sont immuables : seul ce chemin lève, le temps de la transaction, le déclencheur
   * d'interdiction de suppression, pour des lignes que le point n'a jamais acceptées. Fichiers d'origine retirés par
   * l'appelant après la validation (`cleanup`).
   */
  private displaceLocalVersions(project: Project, item: Item, details: DetailsRow, fromNumber: number, keepIds: ReadonlySet<string>, cleanup: string[]): void {
    const displaced = this.s.db.all<VersionRow>('SELECT * FROM document_versions WHERE document_id = ? AND version >= ? ORDER BY version', item.id, fromNumber).filter((r) => !keepIds.has(r.id));
    if (displaced.length === 0) return;
    // Le point fait foi (revue des corrections d'ORCH, B1-a) : la réception ne refuse jamais (une opération reçue refusée
    // n'est jamais rejouée, le poste resterait divergent). Un fichier de version douteux — remplacé par un lien (même sans
    // cible), porteur d'autres octets, illisible — ou un dossier du document remplacé par un lien (versions/, recovered/,
    // jonction comprise, D229-COPIES-SANS-LIEN (4) et (5)), ou une destination déjà occupée par un lien : la version cède
    // quand même sa place, mais rien n'en est gardé ; rien n'est lu, copié ni retiré à travers un lien, et l'historique le
    // dit. Le travail du poste reste dans la copie de travail.
    const notKept: number[] = [];
    for (const r of displaced) {
      const versionsLinked = this.copyLink(dirname(r.relative_path)) !== null;
      const recoveredLinked = this.copyLink(`files/documents/${item.id}/recovered`) !== null;
      const from = this.abs(r.relative_path);
      if (versionsLinked) {
        // Fichier derrière un lien de dossier : ni lu, ni retiré (le retirer effacerait la cible hors de l'espace).
        notKept.push(Number(r.version));
        continue;
      }
      const fromStat = lstatSync(from, { throwIfNoEntry: false });
      if (!fromStat) continue;
      if (fromStat.isSymbolicLink() || recoveredLinked) {
        // Lien à la place du fichier de la version : retiré lui-même par l'appelant (removeQuietly ne le suit pas).
        notKept.push(Number(r.version));
        cleanup.push(from);
        continue;
      }
      // Un fichier déjà gardé sous ce nom avec d'autres octets (même numéro cédé une seconde fois) n'est jamais remplacé :
      // le nouveau reçoit un nom distinct (début de son empreinte). Destination relevée sans suivre de lien avant la copie
      // (décision (7)) : un lien, même sans cible (`existsSync` le dit absent), y fait passer la version sans la garder.
      let name = r.file_name;
      let to = this.absWrite(`files/documents/${item.id}/recovered/${name}`);
      mkdirSync(dirname(to), { recursive: true });
      if (existsSync(to) && this.checkFile(to, r, false) !== 'same') {
        name = `${basename(r.file_name, extname(r.file_name))}.${r.sha256.slice(0, 8)}${extname(r.file_name)}`;
        to = this.absWrite(`files/documents/${item.id}/recovered/${name}`);
      }
      const kept = lstatSync(to, { throwIfNoEntry: false });
      if (kept?.isSymbolicLink()) {
        notKept.push(Number(r.version));
        cleanup.push(from);
        continue;
      }
      if (!kept) {
        // Copie sans suivre de lien (`openNoFollowSync`, Windows compris), contrôlée contre la taille et l'empreinte de la
        // version avant d'être publiée sans remplacement : d'autres octets ne sont jamais gardés comme cette version (B1).
        const temp = tempBeside(to);
        const copied = copyToNewFile(from, temp, 'la version cédée n’a pas été gardée', { noFollow: true, maxBytes: r.size });
        if (copied === 'absent') continue;
        if (copied === 'unreadable' || copied === 'longer' || copied.size !== r.size || copied.sha256 !== r.sha256) {
          if (copied !== 'unreadable') removeTemp(temp);
          notKept.push(Number(r.version));
          cleanup.push(from);
          continue;
        }
        try {
          publishWithoutReplace(temp, to);
        } catch {
          // Destination occupée entre le relevé et la publication : le temporaire est retiré, la version n'est pas gardée.
          removeTemp(temp);
          notKept.push(Number(r.version));
          cleanup.push(from);
          continue;
        }
      }
      cleanup.push(from);
      this.keepInRecoveryFolder(project, item, r, `files/documents/${item.id}/recovered/${name}`);
    }
    this.s.db.exec('DROP TRIGGER document_versions_no_delete');
    for (const r of displaced) this.s.db.run('DELETE FROM document_versions WHERE id = ?', r.id);
    this.s.db.exec(`CREATE TRIGGER document_versions_no_delete BEFORE DELETE ON document_versions
      BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de document'); END;`);
    const base = this.s.db.get<{ base_version_id: string }>('SELECT base_version_id FROM document_working_copies WHERE document_id = ?', item.id);
    if (base && displaced.some((r) => r.id === base.base_version_id)) {
      // La copie de travail venait d'une version cédée : sa base est la version qui précède.
      const previous = this.versionRows(item.id).pop();
      if (previous) this.setBase(item.id, previous);
      else this.s.db.run('DELETE FROM document_working_copies WHERE document_id = ?', item.id);
    }
    this.digests.delete(this.abs(details.working_path));
    const numbers = displaced.map((r) => Number(r.version));
    this.record(
      project.id,
      DOCUMENT_ENTITY,
      item.id,
      'version_displaced',
      notKept.length === 0
        ? `Votre version ${numbers.join(', ')} n’a pas été retenue : une autre version est arrivée avant la vôtre. Votre fichier est conservé (copie de travail et dossier « recovered » du document) : enregistrez-le comme nouvelle version.`
        : `Votre version ${numbers.join(', ')} n’a pas été retenue : une autre version est arrivée avant la vôtre. Le fichier de la version ${notKept.join(', ')} n’a pas été gardé dans le dossier « recovered » : il avait été remplacé (lien) ou modifié, ou un dossier du document est un lien ; Project OS n’a rien lu, copié ni retiré à travers un lien. Votre travail reste dans la copie de travail : enregistrez-le comme nouvelle version.`,
      { ref: item.ref, versions: numbers, ...(notKept.length ? { notKept } : {}) },
    );
  }

  /**
   * Entrée du dossier de récupération (sorte `document`, DOC-1b) pour une version cédée dont le fichier est gardé sous
   * `recovered/` : écrite dans la transaction de la cession, sans copie du contenu (la ligne de K désigne ce fichier, source
   * unique ; K l'exporte, l'ouvre en lecture et, à « Abandonner », le retire). Choix de la sorte `document` plutôt que
   * `working-copy` : ce qui est gardé est le fichier d'une **version** non retenue, pas la copie de travail du poste (qui
   * reste en place, modifiée, et s'enregistre par « Enregistrer comme version suivante »). Visible du seul compte auteur de la
   * version (retrouvé par son nom) ; sans table de récupération (espace sans synchronisation) ou sans compte retrouvé : rien.
   */
  private keepInRecoveryFolder(project: Project, item: Item, r: VersionRow, relativePath: string): void {
    const db = this.s.db;
    if (!db.get('SELECT 1 AS x FROM sqlite_master WHERE type = ? AND name = ?', 'table', 'sync_recovery_items')) return;
    const account = db.get('SELECT 1 AS x FROM sqlite_master WHERE type = ? AND name = ?', 'table', 'access_accounts')
      ? db.get<{ id: string }>('SELECT id FROM access_accounts WHERE name = ?', r.created_by)
      : undefined;
    if (!account) return;
    const number = Number(r.version);
    const by = this.s.actor.name;
    const payload = {
      method: 'documents.recordVersion',
      at: r.created_at,
      documentId: item.id,
      documentRef: item.ref,
      version: number,
      displacedBy: by,
      message: `Votre version ${number} n’a pas été retenue : ${by} a ajouté la version ${number} avant vous. Votre fichier est conservé ici : enregistrez-le comme version suivante, exportez-le ou abandonnez-le.`,
    };
    db.run(
      `INSERT INTO sync_recovery_items (id, kind, account_id, origin_project_id, entity_kind, entity_id, label, payload, size, sha256, file_path, reason, origin_operation_id, item_key, created_at)
       VALUES (?, 'document', ?, ?, 'item', ?, ?, ?, ?, ?, ?, 'refused', ?, ?, ?)
       ON CONFLICT (origin_operation_id, kind, item_key) DO NOTHING`,
      newId(), account.id, project.id, item.id, basename(relativePath), JSON.stringify(payload), Number(r.size), r.sha256, relativePath, this.s.callInfo().operationId ?? r.id, r.id, this.s.now(),
    );
  }

  /**
   * Source déclarée par une opération rejouée (B4, choix 7). **Seulement là où le serveur fait foi** (origine, point, rejeu
   * local : les appelants ne l'invoquent pas pour une opération reçue du point, que les postes appliquent telle quelle).
   * Une opération dont le compte rendu se déclare repris d'un document d'un autre projet est refusée **en entière** si ce
   * document est présent sur ce nœud et que son auteur ne le lit pas, si le projet déclaré n'est pas le sien, ou si sa
   * méthode n'est pas celle du projet où l'on écrit. Un document absent de ce nœud n'est pas un motif de refus. Menace
   * visée : la cohérence de la trace, pas la confidentialité. Le refus ne nomme rien.
   */
  private assertDeclaredSource(project: Project, versions: readonly RecordedVersion[]): void {
    for (const v of versions) {
      const trace = parseCarryOver(v.report);
      if (!trace || !isOtherProjectTrace(trace)) continue;
      const row = this.s.db.get<{ id: string }>('SELECT id FROM items WHERE id = ?', trace.source.documentId);
      if (!row) continue;
      const refuse = () => new PosError('FORBIDDEN', 'Cette opération déclare une reprise depuis un document que son auteur ne peut pas lire ou qui n’est pas d’une méthode compatible : elle n’a pas été appliquée.');
      const item = this.s.items.get(row.id);
      if (!this.callerReads(item)) throw refuse();
      if (item.projectId !== trace.source.projectId || item.projectId === project.id) throw refuse();
      if (this.s.projects.get(item.projectId).methodKey !== project.methodKey) throw refuse();
    }
  }

  /** Contrôles du point avant d'accepter des versions (voir `recordVersion`) : refus `CONFLICT`, message en français clair. */
  private assertRecordable(c: { item: Item; project: Project; details: DetailsRow | undefined }, rows: VersionRow[], p: RecordVersionParams): void {
    const kept = 'votre fichier est conservé.';
    if (c.item.deletedAt) throw new PosError('CONFLICT', `Ce document a été supprimé avant votre version ; ${kept}`, { documentId: p.documentId });
    if (c.details?.archived_at) {
      const by = c.details.archived_by ? ` par ${c.details.archived_by}` : '';
      throw new PosError('CONFLICT', `Ce document a été archivé${by} avant votre version ; ${kept}`, { documentId: p.documentId });
    }
    if (projectWriteRefusal(c.project) !== null) throw new PosError('CONFLICT', `Le projet « ${c.project.name} » a été clôturé avant votre version ; ${kept}`, { documentId: p.documentId });
    const latest = rows[rows.length - 1];
    if ((latest?.id ?? null) !== p.baseVersionId) {
      const base = rows.find((r) => r.id === p.baseVersionId);
      const ahead = rows.find((r) => Number(r.version) > Number(base?.version ?? 0)) ?? latest;
      const who = ahead?.created_by ? ahead.created_by : 'Un autre membre';
      throw new PosError('CONFLICT', `${who} a ajouté la version ${ahead ? Number(ahead.version) : 1} avant vous ; ${kept}`, { documentId: p.documentId, baseVersionId: p.baseVersionId, latestVersionId: latest?.id ?? null });
    }
    const first = Number(latest?.version ?? 0) + 1;
    p.versions.forEach((v, i) => {
      if (v.number !== first + i) throw new PosError('CONFLICT', `Numéro de version inattendu (${v.number} au lieu de ${first + i}) ; ${kept}`, { documentId: p.documentId });
    });
  }

  /**
   * Lignes des versions reçues (création : `creating`). Identifiants pris par `newEntityId()` dans l'ordre de l'original
   * (imposés au rejeu, C2) ; chemin dérivé de `documentId`, du numéro et du nom de la copie de travail, jamais reçu ; la
   * ligne est écrite avant l'arrivée du fichier, que la synchronisation pose ensuite (« jamais un rejeu sans le contenu »
   * est tenu avant le rejeu par le magasin des contenus). Un modèle ou une version de modèle inconnu de ce poste (les
   * modèles ne sont pas encore répliqués, DOC-2) laisse le lien vide.
   */
  private writeRecordedVersions(project: Project, item: Item, details: DetailsRow, versions: readonly RecordedVersion[], fileRefs: readonly FileRef[], texts: ReadonlyMap<string, string>, creating: boolean): void {
    const working = basename(details.working_path);
    const def = this.s.projects.methodOf(project);
    for (const v of versions) {
      if (v.fileName !== `v${v.number}-${working}`) throw new PosError('VALIDATION', 'Nom de fichier de version invalide : il ne correspond pas à la copie de travail du document.', { versionId: v.versionId });
      const id = this.s.newEntityId();
      if (id !== v.versionId) throw new PosError('CONFLICT', 'Rejeu divergent : la version créée n’a pas l’identifiant de l’original. Rien n’a été appliqué.', { versionId: v.versionId });
      const ref = fileRefs[v.contentIndex];
      if (!ref) throw new PosError('VALIDATION', 'Version sans contenu.', { versionId: v.versionId });
      if (ref.fileName !== v.fileName) throw new PosError('VALIDATION', 'Le contenu désigné ne correspond pas au fichier de la version.', { versionId: v.versionId });
      const stored = { size: ref.size, sha256: ref.sha256 };
      const tv = v.templateVersionId ? this.s.db.get<{ template_id: string }>('SELECT template_id FROM document_template_versions WHERE id = ?', v.templateVersionId) : undefined;
      const rowsBefore = this.versionRows(item.id);
      this.insertVersion({
        id,
        documentId: item.id,
        version: v.number,
        source: v.source,
        fileName: v.fileName,
        relativePath: `files/documents/${item.id}/versions/${v.fileName}`,
        stored,
        templateVersionId: tv ? v.templateVersionId ?? null : null,
        bindings: (v.bindings as Binding[] | null | undefined) ?? null,
        referenceValues: (v.referenceValues as ReferenceValues | null | undefined) ?? null,
        report: (v.report as GenerationReport | null | undefined) ?? null,
        text: v.text ?? texts.get(id) ?? '',
        state: v.stateAtCreation ?? null,
        note: v.note ?? null,
        projectId: details.project_id,
      });
      // SEC-N17 (D-377) : une version importée ou modifiée sur un autre poste vient de l'extérieur pour ce poste.
      if (v.source !== 'generated') noteImportedOrigin(this.s.db, item.id, INTERNET_ZONE, this.s.now());
      if (v.source === 'generated') {
        if (tv && details.template_id !== tv.template_id) this.s.db.run('UPDATE document_details SET template_id = ? WHERE document_id = ?', tv.template_id, item.id);
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'generated', `Version ${v.number} générée depuis un modèle${(() => { const t = parseCarryOver(v.report); return t ? carryOverEventSuffix(t) : ''; })()}`, { ref: item.ref, version: v.number });
        if (!creating && this.lastValidatedVersion(item, def, rowsBefore) !== null && stateCategory(def, item.typeKey, item.state) === 'done') {
          this.record(project.id, DOCUMENT_ENTITY, item.id, 'new_version_after_validation', `Nouvelle version ${v.number} créée alors que le document est dans un état terminé : la version validée reste consultable`, { version: v.number });
        }
      } else if (v.source === 'external') {
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'external_change', `Modification hors application enregistrée comme version ${v.number}`, { ref: item.ref, version: v.number });
      } else if (creating) {
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'imported', 'Document importé (version 1)', { ref: item.ref });
      } else {
        this.record(project.id, DOCUMENT_ENTITY, item.id, 'version_imported', `Version ${v.number} importée`, { ref: item.ref, version: v.number });
      }
    }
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
        this.declareVersions(c.project.id, c.item.id, plans, archived);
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
