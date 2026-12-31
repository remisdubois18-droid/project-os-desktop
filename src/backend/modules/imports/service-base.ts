/**
 * Imports — socle du service : contexte de la cible, écriture d'une ligne, lots, retours en arrière permis et lecture des lots (US-053).
 */
import { progressOf } from '../../../core/domain/actual-progress';
import { jsonEqual } from '../../../core/domain/canonical';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import type { ImportBatch, ImportBatchDetail, ImportDelimiter, ImportEncoding, ImportOutcome, ImportRowResult, ImportSettings, ImportTarget } from '../../../core/contracts/api/imports';
import type { FieldValues, Item, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { findType, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { evaluateRules } from '../../../core/domain/rules';
import { schedulingOf, storedScheduling } from '../../../core/domain/task-constraint';
import { plural } from '../../../core/domain/text';
import type { PlannedRow } from '../../../core/imports';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { settleRolePerson } from '../core/person-names';
import { toolNameOf } from '../../../core/imports/plan';
import type { ShareRules } from '../../../core/imports/several-people';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { resolveFinanceConfig } from '../../../core/finance';
import { ITEM_SHARES_SERVICE, NO_ASSIGNMENTS, NO_ASSIGNMENTS_SOURCE, NO_ITEM_SHARES, REMOVED_PERSON_LABEL, RESOURCE_ASSIGNMENTS_SERVICE, type ItemSharesPort, type ResourceAssignmentsSource } from '../../../core/resources';
import type { ImportApplyParams } from '../../../core/contracts/api/imports';
import { importedBoardOf } from './board-write';
import { additionsOf, type AddedSince } from './added-since';
import type { ImportLinksWritten } from './links';
import type { Analysis, Applied, BatchRow, BeforeSnapshot, RowRecord } from './service-support';

/** Socle commun des couches du service des imports (voir `service.ts`). */
export abstract class ImportServiceBase {
  constructor(
    protected readonly s: WorkspaceSession,
    protected readonly assertActive: () => void = () => {},
  ) {}

  protected checkActive(): void {
    if (this.s.isClosed) throw new PosError('CONFLICT', 'L’Espace de travail a été fermé pendant la lecture ; relancez l’aperçu.');
    this.assertActive();
  }

  protected targetContext(target: ImportTarget, typeKey: string): Analysis['context'] {
    let project: Project | null = null;
    let method: MethodVersionRecord;
    if ('projectId' in target) {
      project = this.s.projects.get(target.projectId);
      method = this.s.methods.get(project.methodKey, project.methodVersion);
    } else {
      const version = target.newProject.methodVersion ?? this.s.methods.latestPublished(target.newProject.methodKey);
      if (!version) throw new PosError('VALIDATION', 'Aucune version publiée de cette méthode n’est disponible.');
      method = this.s.methods.get(target.newProject.methodKey, version);
    }
    const def = method.definition;
    const type = findType(def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${typeKey} » n’existe pas dans la méthode du projet.`);
    return { project, method, def, type };
  }

  /**
   * Écritures au nom de l'import (D3-3, EC-44) : chaque objet créé, modifié ou supprimé passe par les gardes ordinaires des
   * services (projet prêté ou rendu, lecture seule). Dans l'aperçu (simulation), un refus apparaît sur sa ligne ; à l'exécution,
   * il annule l'import entier (rien n'est importé).
   */
  protected asImport<T>(batchId: string, fn: () => T): T {
    const actor = this.s.actor;
    return this.s.runServiceOperation({ kind: 'import', operationId: batchId, accountId: actor.id, accountName: actor.name }, fn);
  }

  protected ensureProject(context: Analysis['context'], target: ImportTarget): string {
    if ('projectId' in target) {
      this.s.projects.assertWritable(this.s.projects.get(target.projectId));
      return target.projectId;
    }
    return this.s.projects.create({ name: target.newProject.name, methodKey: context.method.key, methodVersion: context.method.version }).id;
  }

  /** Ce que l'écriture d'une ligne planifiée doit contenir (forme `ImportApplyParams` du contrat). */
  protected writeOf(row: PlannedRow, rev: number | null): NonNullable<ImportApplyParams['rows'][number]['write']> {
    return {
      decision: row.decision === 'update' ? 'update' : 'create',
      title: row.titleValue,
      fields: row.patch,
      steps: row.statePath,
      ...(row.phaseValue !== undefined ? { phase: row.phaseValue } : {}),
      sourceLabel: row.sourceLabel,
      externalKey: row.externalKey,
      externalSource: row.externalSource,
      rev,
      ...(row.parentIndex !== undefined ? { parentIndex: row.parentIndex } : {}),
      ...(row.progress ? { progress: row.progress } : {}),
      ...(row.scheduling ? { scheduling: row.scheduling } : {}),
      ...(row.typeKey ? { typeKey: row.typeKey } : {}),
      // Le responsable, en premier, est écrit avec les champs : le reste lui revient (D-1525).
      ...(row.shares ? { shares: row.shares.slice(1) } : {}),
    };
  }

  /** Écrit une ligne planifiée (aperçu) : voir `applyWrite`. `parentId` (BAO-2) : élément de la ligne parent. */
  protected applyRow(projectId: string, context: Analysis['context'], row: PlannedRow, batchId: string, parentId: string | null = null): Applied {
    return this.applyWrite(projectId, context, this.writeOf(row, null), row.match?.itemId ?? null, batchId, null, parentId);
  }

  /**
   * Écrit une ligne par les services du noyau : création ou mise à jour, puis transitions du workflow. `rev` non nul
   * (application d'un lot reçu) : l'objet doit être à la révision de l'aperçu confirmé, sinon `CONFLICT` ; `expectedRev`
   * le remplace pour un objet déjà écrit plus haut dans le même lot (sa révision a avancé avec le lot : `null`, pas de contrôle).
   */
  protected applyWrite(
    projectId: string,
    context: Analysis['context'],
    w: NonNullable<ImportApplyParams['rows'][number]['write']>,
    matchItemId: string | null,
    batchId: string,
    expectedRev: number | null = w.rev,
    /** BAO-2 : parent d'une création (élément de la ligne `parentIndex`, résolu par l'appelant) ; `null` : à la racine. */
    parentId: string | null = null,
  ): Applied {
    const { def } = context;
    let type = context.type;
    let item: Item;
    let before: BeforeSnapshot | null = null;
    let untouched: FieldValues | null = null;
    const patch = w.fields as FieldValues;
    const phase = w.phase;
    if (w.decision === 'create') {
      // Jalon d'un planning : créé sous son propre type (D-1236).
      if (w.typeKey) type = findType(def, w.typeKey) ?? type;
      item = this.s.items.create({
        projectId,
        typeKey: type.key,
        title: w.title ?? '',
        fields: patch,
        ...(phase !== undefined ? { phase } : {}),
        ...(parentId ? { parentId } : {}),
        origin: {
          kind: 'import',
          importId: batchId,
          sourceLabel: w.sourceLabel,
          ...(w.externalKey ? { externalKey: w.externalKey, ...(w.externalSource ? { externalSource: w.externalSource } : {}) } : {}),
          // S35-a : nom court de l'outil du profil, lu par la fiche (« Repris de GLPI le … »).
          ...(w.externalKey && toolNameOf(w.externalSource) ? { tool: toolNameOf(w.externalSource)! } : {}),
        },
        correlationId: batchId,
      });
    } else {
      item = this.s.items.get(matchItemId!);
      // Planning exporté par Project OS : un élément reconnu garde son type, qui peut ne pas être celui de l'import (D-559).
      type = findType(def, item.typeKey) ?? type;
      if (expectedRev !== null && item.rev !== expectedRev) {
        throw new PosError('CONFLICT', `${item.ref} a été modifié depuis l’aperçu confirmé (révision ${item.rev} au lieu de ${expectedRev}).`);
      }
      untouched = item.fields;
      const fieldKeys = Object.keys(patch);
      before = {
        title: item.title,
        fields: Object.fromEntries(fieldKeys.map((k) => [k, item.fields[k] ?? null])),
        state: item.state,
        phase: item.phase,
        stateChanged: w.steps.length > 0,
        ...(w.scheduling ? { scheduling: { before: schedulingOf(item), after: storedScheduling(w.scheduling) } } : {}),
        ...(w.progress ? { progress: { before: progressOf(item), after: w.progress } } : {}),
      };
      if (w.title !== null || fieldKeys.length || phase !== undefined) {
        item = this.s.items.update({
          id: item.id,
          rev: item.rev,
          correlationId: batchId,
          ...(w.title !== null ? { title: w.title } : {}),
          ...(fieldKeys.length ? { fields: patch } : {}),
          ...(phase !== undefined ? { phase } : {}),
        });
      }
    }
    for (const to of w.steps) {
      item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Import : statut repris de ${w.sourceLabel}`, correlationId: batchId, takenOver: true });
    }
    // D-337 : avancement réel repris du planning, par la seule écriture du noyau (mêmes règles, même événement).
    if (w.progress) item = this.s.items.setProgress({ id: item.id, ...w.progress, correlationId: batchId });
    // D-559 : contrainte et date limite, par la seule écriture du noyau.
    if (w.scheduling) item = this.s.items.setScheduling({ id: item.id, ...w.scheduling, correlationId: batchId });
    if (before) {
      // Champs changés par la même écriture sans être dans la ligne (liste dépendante vidée, champ rempli par le statut) : gardés
      // aussi, sinon annuler l'import ne les rendrait pas.
      const start = before.fields;
      for (const f of type.fields) if (!f.formula && !(f.key in start) && !jsonEqual(untouched?.[f.key] ?? null, item.fields[f.key] ?? null)) start[f.key] = untouched?.[f.key] ?? null;
    }
    const workflow = findWorkflow(def, type.key);
    const category = workflow?.states.find((s) => s.key === item.state)?.category ?? null;
    const warnings = evaluateRules(type, { title: item.title, state: item.state, fields: item.fields, category }).warnings.map((x) => `Alerte de la méthode : ${x.message}`);
    // Réglés ici, un nom voisin d'une personne de la liste refuse la ligne, comme dans un champ ; les parts s'écrivent après toutes les lignes.
    const shares = w.shares?.map((p) => ({ name: settleRolePerson(this.s, p.name, 'Partage de la charge'), percent: p.percent }));
    return { item, before, warnings, ...(shares ? { shares } : {}) };
  }

  /** Partage de la charge entre plusieurs personnes (D-1525) ; sans le module des ressources, rien ne se partage. */
  protected shares(): ItemSharesPort {
    return this.s.service<ItemSharesPort>(ITEM_SHARES_SERVICE, () => NO_ITEM_SHARES);
  }

  protected mayShare(projectId: string): boolean {
    return hasTeamRight({ teamRights: this.s.teamRightsOf?.(this.s, projectId) ?? undefined }, 'temps');
  }

  /** Types qui portent une charge, et parts d'aujourd'hui sous le nom de chaque personne. */
  protected shareRules(def: MethodDefinition, projectId: string | null): ShareRules {
    const types = resolveFinanceConfig(def).config?.workload?.types ?? [];
    const current = projectId ? this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE).forProject(projectId) : NO_ASSIGNMENTS;
    return {
      fields: new Map(types.flatMap((t) => ((key) => (key ? [[t.typeKey, key] as const] : []))(t.resourceField ?? findType(def, t.typeKey)?.roles?.assignee))),
      current: new Map([...current].map(([id, parts]) => [id, parts.map((p) => ({ name: p.resource || REMOVED_PERSON_LABEL, percent: p.percent }))])),
      refused: projectId !== null && !this.mayShare(projectId),
    };
  }

  protected countOutcomes(outcomes: ImportOutcome[]): Record<ImportOutcome, number> {
    const counts: Record<ImportOutcome, number> = { created: 0, updated: 0, unchanged: 0, skipped: 0, error: 0 };
    for (const o of outcomes) counts[o]++;
    return counts;
  }

  protected countsText(c: Record<ImportOutcome, number>): string {
    return `${plural(c.created, 'créé', 'créés')}, ${plural(c.updated, 'mis à jour', 'mis à jour')}, ${plural(c.unchanged, 'inchangé', 'inchangés')}, ${plural(c.skipped, 'ignoré', 'ignorés')}, ${plural(c.error, 'en erreur', 'en erreur')}`;
  }

  /**
   * Numéros retenus (S28, x-c-connecteurs) : numéro de ticket et outil de chaque ligne appliquée par un lot non annulé
   * (créée, mise à jour ou inchangée), du plus ancien au plus récent. Un élément rapproché par son titre est ainsi retrouvé
   * par son numéro au lot suivant, même renommé dans l'outil. Lot reçu d'un autre poste : seules ses lignes créées ou mises à
   * jour portent leur numéro (celui de l'écriture transportée) ; une ligne inchangée n'en transporte pas (limite écrite).
   */
  protected retainedKeys(projectId: string): { itemId: string; key: string; source: string | null }[] {
    return this.s.db
      .all<{ item_id: string; external_key: string; external_source: string | null }>(
        `SELECT r.item_id, r.external_key, r.external_source FROM import_rows r JOIN import_batches b ON b.id = r.batch_id
          WHERE b.project_id = ? AND b.reverted_at IS NULL AND r.item_id IS NOT NULL AND r.external_key IS NOT NULL
            AND r.outcome IN ('created', 'updated', 'unchanged')
          ORDER BY b.created_at, r.row_index`,
        projectId,
      )
      .map((r) => ({ itemId: r.item_id, key: r.external_key, source: r.external_source }));
  }

  protected insertRow(o: RowRecord): void {
    this.s.db.run(
      `INSERT INTO import_rows (batch_id, row_index, line, outcome, item_id, item_ref, item_rev, title, message, before, external_key, external_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      o.batch_id,
      o.row_index,
      o.line,
      o.outcome,
      o.item_id,
      o.item_ref,
      o.item_rev,
      o.title,
      o.message,
      o.before,
      o.external_key ?? null,
      o.external_source ?? null,
    );
  }

  /* ---------------------------------------------------------------------------------- Lots */

  protected batchRow(id: string): BatchRow {
    const row = this.s.db.get<BatchRow>('SELECT * FROM import_batches WHERE id = ?', id);
    if (!row) throw this.unknownBatch(id);
    return row;
  }

  protected rowRecords(batchId: string): RowRecord[] {
    return this.s.db.all<RowRecord>('SELECT * FROM import_rows WHERE batch_id = ? ORDER BY row_index', batchId);
  }

  protected typeLabel(projectId: string, typeKey: string): string {
    try {
      const def = this.s.projects.methodOf(this.s.projects.get(projectId));
      return findType(def, typeKey)?.label ?? typeKey;
    } catch {
      return typeKey;
    }
  }

  /**
   * Motifs empêchant l'annulation d'un lot (vide = annulation possible), visibles avant l'annulation (revue P31-14).
   */
  protected revertBlockers(b: BatchRow, rows: RowRecord[]): string[] {
    const lot = this.lotBlockers(b);
    if (lot.length) return lot;
    return [...this.projectBlockers(b), ...rows.flatMap((r) => this.rowBlockers(b, r, rows))];
  }

  /**
   * S06 : chaque ligne « créé » du lot de documents désigne, une seule fois, un objet dont la provenance est ce lot
   * (`origin.importId`, posée par `documents.importFile` à la création) ; lu directement en base, comme `rowBlockers`.
   */
  protected documentsFromLot(b: BatchRow): boolean {
    const created = this.s.db.all<{ item_id: string | null }>(`SELECT item_id FROM import_rows WHERE batch_id = ? AND outcome = 'created'`, b.id).map((r) => r.item_id);
    if (created.some((id) => !id) || new Set(created).size !== created.length) return false;
    return created.every((id) => {
      const row = this.s.db.get<{ origin: string | null }>('SELECT origin FROM items WHERE id = ?', id);
      const origin = parseJson<{ kind?: string; importId?: string } | null>(row?.origin ?? 'null', null);
      return origin?.kind === 'import' && origin.importId === b.id;
    });
  }

  /** Nombre de versions rangées d'un document (S06 : annulation d'un lot de documents). */
  protected versionCount(documentId: string): number {
    return Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions WHERE document_id = ?', documentId)?.n ?? 0);
  }

  /** Motifs qui concernent tout le lot et dispensent d'examiner les lignes (déjà annulé, documents). */
  protected lotBlockers(b: BatchRow): string[] {
    if (b.reverted_at) return [`Ce lot a déjà été annulé le ${formatDateFr(toIsoDate(new Date(b.reverted_at)))} par ${b.reverted_by}.`];
    // S06 (s06-versions) : un lot de documents s'annule comme un lot d'objets — chaque document créé par le lot est retiré
    // (suppression logique, ses versions restent rangées) s'il n'a changé ni reçu de version depuis (`rowBlockers`). Une
    // exception, refusée avant toute écriture : un lot dont une ligne « créé » désigne un document qui ne porte pas la provenance de ce lot (lot enregistré sans
    // identifiant réservé, ou d'avant la réservation) : rien ne prouve que le lot l'a créé.
    if (b.kind === 'documents') {
      if (!this.documentsFromLot(b)) return ['Ce lot ne prouve pas avoir créé ses documents (lot ancien ou sans provenance d’import) : supprimez-les depuis l’onglet Documents si nécessaire.'];
    }
    return [];
  }

  protected projectBlockers(b: BatchRow): string[] {
    return this.s.projects.get(b.project_id).status !== 'active' ? ['Le projet est clôturé ou archivé.'] : [];
  }

  /** Motifs qui empêchent d'annuler la seule ligne `r` (vide : possible). */
  protected rowBlockers(b: BatchRow, r: RowRecord, rows?: readonly RowRecord[]): string[] {
    if (r.outcome !== 'created' && r.outcome !== 'updated') return [];
    // S06 : une version ajoutée suit la création du même document dans le lot ; la ligne de création porte les motifs.
    if (b.kind === 'documents' && r.outcome === 'updated') return [];
    const reasons: string[] = [];
    const current = r.item_id ? this.s.db.get<{ rev: number; deleted_at: string | null; ref: string }>('SELECT rev, deleted_at, ref FROM items WHERE id = ?', r.item_id) : undefined;
    if (!current) return [`L’élément de la ligne ${r.line} est introuvable.`];
    if (current.deleted_at) reasons.push(`${current.ref} a été supprimé depuis l’import.`);
    else if (Number(current.rev) !== Number(r.item_rev)) reasons.push(`${current.ref} a été modifié depuis l’import.`);
    else if (b.kind === 'documents' && rows && this.versionCount(r.item_id!) > rows.filter((x) => x.item_id === r.item_id && (x.outcome === 'created' || x.outcome === 'updated')).length) {
      // Une version ajoutée ne change pas la révision de l'objet : le nombre de versions est comparé à celui du lot.
      reasons.push(`${current.ref} a reçu une nouvelle version depuis l’import.`);
    }
    const before = r.outcome === 'updated' ? parseJson<BeforeSnapshot | null>(r.before ?? 'null', null) : null;
    if (before?.stateChanged) {
      reasons.push(`L’import a changé le statut de ${current.ref} : ce changement ne s’annule que depuis la fiche de l’élément.`);
    }
    return reasons;
  }

  /**
   * Ce que l'annulation d'un lot encore annulable ne rendra pas, à dire avant qu'elle soit demandée. Un lot importé avant G-planning-1 n'a pas gardé
   * l'avancement d'avant : l'historique dit s'il en a changé un.
   */
  private keptOnRevert(b: BatchRow): string[] {
    const changed = this.s.db.get(
      `SELECT 1 FROM import_rows r JOIN events e ON e.entity_id = r.item_id AND e.correlation_id = r.batch_id
       WHERE r.batch_id = ? AND r.outcome = 'updated' AND json_extract(r.before, '$.progress') IS NULL
         AND (e.changes LIKE '%"percentComplete"%' OR e.changes LIKE '%"actualStart"%' OR e.changes LIKE '%"actualEnd"%') LIMIT 1`,
      b.id,
    );
    const shared = !this.mayShare(b.project_id) && this.s.db.get(`SELECT 1 FROM import_rows WHERE batch_id = ? AND outcome = 'updated' AND json_extract(before, '$.shares') IS NOT NULL LIMIT 1`, b.id);
    return [
      ...(changed ? ['L’avancement réel repris par cet import restera : ce lot est trop ancien pour le rendre. L’historique de chaque élément montre ses valeurs d’avant.'] : []),
      ...(shared ? ['Le partage de la charge repris par cet import restera : votre accès à ce projet ne permet pas de le changer.'] : []),
    ];
  }

  /** Travail ajouté depuis sur les éléments créés par le lot (D-1442) : l'annulation l'emporte, elle le dit donc d'abord. */
  protected addedSince(b: BatchRow, rows: readonly RowRecord[], additions = additionsOf(this.s.db, b.project_id)): AddedSince {
    const created = new Set(rows.flatMap((r) => (r.outcome === 'created' && r.item_id ? [r.item_id] : [])));
    return additions(b.id, created, parseJson<ImportLinksWritten | null>(b.links ?? 'null', null)?.createdIds ?? []);
  }

  protected toBatch(b: BatchRow, rows: RowRecord[], additions?: ReturnType<typeof additionsOf>): ImportBatch {
    const reasons = this.revertBlockers(b, rows);
    const kept = reasons.length === 0 ? this.keptOnRevert(b) : [];
    const board = importedBoardOf(b.settings);
    const { added, detached } = reasons.length === 0 ? this.addedSince(b, rows, additions) : { added: [], detached: 0 };
    return {
      id: b.id,
      projectId: b.project_id,
      kind: b.kind,
      typeKey: b.type_key,
      typeLabel: this.typeLabel(b.project_id, b.type_key),
      fileName: b.file_name,
      fileSha256: b.file_sha256,
      size: b.size === null ? null : Number(b.size),
      encoding: b.encoding as ImportEncoding | null,
      delimiter: b.delimiter as ImportDelimiter | null,
      storedPath: b.stored_path,
      counts: parseJson<Record<ImportOutcome, number>>(b.counts, { created: 0, updated: 0, unchanged: 0, skipped: 0, error: 0 }),
      createdAt: b.created_at,
      createdBy: b.created_by,
      revertedAt: b.reverted_at,
      revertedBy: b.reverted_by,
      revertReason: b.revert_reason,
      revertible: { ok: reasons.length === 0, reasons, ...(kept.length > 0 ? { kept } : {}), ...(added.length > 0 ? { added } : {}), ...(detached > 0 ? { detached } : {}) },
      // Tableau repris (D-1530) : gardé dans les réglages du lot, rendu à part.
      ...(board ? { board } : {}),
    };
  }

  /** Lots du projet (`imports.list`) ; projet inconnu : refusé. */
  listShown(projectId: string): ImportBatch[] {
    this.s.projects.get(projectId);
    return this.list(projectId);
  }

  /** Refus d'un identifiant de lot inconnu (texte unique du module). */
  unknownBatch(id: string): PosError {
    return new PosError('NOT_FOUND', `Lot d’import introuvable : ${id}`);
  }

  list(projectId: string): ImportBatch[] {
    this.s.projects.get(projectId);
    const additions = additionsOf(this.s.db, projectId);
    return this.s.db
      .all<BatchRow>('SELECT * FROM import_batches WHERE project_id = ? ORDER BY created_at DESC, id DESC', projectId)
      .map((b) => this.toBatch(b, this.rowRecords(b.id), additions));
  }

  get(id: string): ImportBatchDetail {
    const b = this.batchRow(id);
    const rows = this.rowRecords(id);
    const { board: _board, ...settings } = parseJson<ImportSettings & { board?: unknown }>(b.settings, {});
    return {
      ...this.toBatch(b, rows),
      settings,
      decisionConfirmation: parseJson<ImportBatchDetail['decisionConfirmation']>(b.decision_confirmation ?? 'null', null),
      // D-424 : bilan des liens du lot (sans les identifiants créés, propres à l'annulation).
      ...((): Pick<ImportBatchDetail, 'links'> => {
        const links = parseJson<{ summary?: ImportBatchDetail['links'] } | null>(b.links ?? 'null', null)?.summary;
        return links ? { links } : {};
      })(),
      rows: rows.map(
        (r): ImportRowResult => ({
          index: Number(r.row_index),
          line: Number(r.line),
          outcome: r.outcome,
          itemId: r.item_id,
          ref: r.item_ref,
          title: r.title,
          message: r.message,
        }),
      ),
    };
  }

  protected documentTypes(def: MethodDefinition): ObjectTypeDef[] {
    return typesWithTrait(def, 'document');
  }
}
