/**
 * Imports — socle du service : contexte de la cible, écriture d'une ligne, lots, retours en arrière permis et lecture des lots (US-053).
 */
import type { ImportBatch, ImportBatchDetail, ImportDelimiter, ImportEncoding, ImportOutcome, ImportRowResult, ImportSettings, ImportTarget } from '../../../core/contracts/api/imports';
import type { FieldValues, Item, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { findType, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { evaluateRules } from '../../../core/domain/rules';
import { plural } from '../../../core/domain/text';
import type { PlannedRow } from '../../../core/imports';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { toolNameOf } from '../../../core/imports/plan';
import { readDecider, type GuestPort, type ReadDecider } from './reads';
import type { ImportApplyParams } from '../../../core/contracts/api/imports';
import type { Analysis, Applied, BatchRow, BeforeSnapshot, RowRecord } from './service-support';

/** Socle commun des couches du service des imports (voir `service.ts`). */
export abstract class ImportServiceBase {
  /**
   * `guests` : port des invitations du poste (`meetingGuests`, fourni par `index.ts` depuis `ctx.app.modules`, comme le
   * portefeuille) ; omis, inconnu — refus prudent dans la règle « projet listé » (`reads.narrow`, `listedProject`).
   */
  constructor(
    protected readonly s: WorkspaceSession,
    protected readonly assertActive: () => void = () => {},
    protected readonly guests?: GuestPort,
  ) {}

  protected checkActive(): void {
    if (this.s.isClosed) throw new PosError('CONFLICT', 'L’espace a été fermé pendant la lecture ; relancez l’aperçu.');
    this.assertActive();
  }

  /**
   * Compte partiel (décisions SEC-1, SEC-3 et SEC-4, chantier `sec-fuites-modules`), critère unique de l'import d'un
   * tableau et de l'import d'un dossier de documents : propriété des seules permissions du compte, jamais des données
   * (sinon la réponse dirait qu'un objet caché existe). Non partiel : le compte lit sans condition tout objet de **chaque
   * type** de la méthode dans ce projet (`allOfType`, qui couvre la lecture de tout le projet ou de tout l'espace), que
   * ce type ait des objets ou non — l'import peut rapprocher une référence de tout type (avertissement « autre type »),
   * lier par un champ « référence », et l'empreinte porte les révisions de tous les objets du projet ; `items.list` ne
   * rend que des objets de types de la méthode. Jamais la décision sur une cible d'espace : la permission dérivée
   * « copie partielle » l'accorde à un compte partiel dès que le poste détient une copie (`access/reach.ts`).
   * Conservateur : un compte qui lit tout par une règle (même toujours vraie) ou par des portées « objet » est partiel.
   */
  protected partialAccount(projectId: string, def: MethodDefinition): { reads: ReadDecider; partial: boolean } {
    const reads = readDecider(this.s, 'import', this.guests);
    return { reads, partial: !def.objectTypes.every((t) => reads.allOfType(projectId, t.key)) };
  }

  /**
   * Le projet figure-t-il dans la liste des projets du compte (`projects.list`) ? Décision SEC-9 du propriétaire
   * (2026-10-24) : le nom d'un projet listé est montré dans l'aperçu, même si le compte ne lit pas sa fiche. Règle de
   * `projects.list` (`filterResult` et `listsProject` du module `access`, sans port de lecture — D-SEC-4) reproduite
   * comme la règle « projet vu » du portefeuille (`PortfolioService.seenItems`, tranche SEC-2a), décisions à blanc sans
   * trace : jamais plus large que `projects.list`, plus étroite en cas de doute (nom masqué). Nom montré si
   * - « Lire un projet » est accordé (`reads.project`, même décision que le filtre de la liste) : le compte lit déjà le
   *   nom par `projects.get` ; règle de la tranche SEC-2e, inchangée — y compris pour un compte, atypique, qui lirait la
   *   fiche sans « Lister les projets » (seul écart « plus que `projects.list` », sans rien révéler que `projects.get`
   *   ne rende) ;
   * - sinon, si la liste des projets est accordée (`reads.lists`) et, sans lecture sans condition de tous les objets
   *   (`allItems` refusé ; accordé sans la fiche : non listé, prudent), un objet vivant (`objects` : `items.list` sans les supprimés) dont le type est lu sans
   *   condition (`allOfType` : seule une permission sans règle de portée « type » l'accorde alors), ou un objet lu dont
   *   la lecture ordinaire de portée « type » ou « objet », hors invitation, est prouvée (`reads.narrow`).
   * Une invitation de réunion, `items.list` seule sur un objet, une lecture de portée espace ou projet (avec ou sans
   * règle) ne rendent donc jamais le nom. Écarts connus, toujours « moins listé » : ceux de `seenItems` (dont le projet
   * détenu en copie partielle, listé par `projects.list` mais non ici). Décision qui échoue : non listé.
   */
  protected listedProject(projectId: string, objects: readonly Item[], reads: ReadDecider): boolean {
    if (reads.project(projectId)) return true;
    if (!reads.lists() || reads.allItems(projectId)) return false;
    for (const i of objects) {
      if (i.deletedAt) continue;
      if (reads.allOfType(projectId, i.typeKey)) return true;
      if (reads.reads(i) && reads.narrow(i)) return true;
    }
    return false;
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
   * Écritures au nom de l'import (pré-câblage P3-2, D3-3, EC-44) : chaque objet créé, modifié ou supprimé est soumis à la
   * décision d'accès pour le compte qui lance l'import. Dans l'aperçu (simulation), un refus apparaît sur sa ligne ; à
   * l'exécution, il annule l'import entier (rien n'est importé).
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

  /** Ce que l'écriture d'une ligne planifiée doit contenir (forme transportée par `imports.apply`). */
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
    const { def, type } = context;
    let item: Item;
    let before: BeforeSnapshot | null = null;
    const patch = w.fields as FieldValues;
    const phase = w.phase;
    if (w.decision === 'create') {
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
      if (expectedRev !== null && item.rev !== expectedRev) {
        throw new PosError('CONFLICT', `${item.ref} a été modifié depuis l’aperçu confirmé (révision ${item.rev} au lieu de ${expectedRev}).`);
      }
      const fieldKeys = Object.keys(patch);
      before = {
        title: item.title,
        fields: Object.fromEntries(fieldKeys.map((k) => [k, item.fields[k] ?? null])),
        state: item.state,
        phase: item.phase,
        stateChanged: w.steps.length > 0,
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
      item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Import : statut repris de ${w.sourceLabel}`, correlationId: batchId });
    }
    // D-337 : avancement réel repris du planning, par la seule écriture du noyau (mêmes règles, même événement).
    if (w.progress) item = this.s.items.setProgress({ id: item.id, ...w.progress, correlationId: batchId });
    const workflow = findWorkflow(def, type.key);
    const category = workflow?.states.find((s) => s.key === item.state)?.category ?? null;
    const warnings = evaluateRules(type, { title: item.title, state: item.state, fields: item.fields, category }).warnings.map((x) => `Alerte de la méthode : ${x.message}`);
    return { item, before, warnings };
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
   * Motifs empêchant l'annulation d'un lot (vide = annulation possible), dont les refus de la décision d'accès des
   * écritures de service, à blanc, pour le compte qui annulerait (revue P31-14 : visibles avant l'annulation).
   */
  protected revertBlockers(b: BatchRow, rows: RowRecord[]): string[] {
    const lot = this.lotBlockers(b);
    if (lot.length) return lot;
    return [...this.projectBlockers(b), ...rows.flatMap((r) => this.rowBlockers(b, r, rows))];
  }

  /**
   * S06 : chaque ligne « créé » du lot de documents désigne, une seule fois, un objet dont la provenance est ce lot
   * (`origin.importId`, posée par `documents.importFile` à la création) ; lu sans filtre de droits, comme `rowBlockers`.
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
    if (b.reverted_at) return [`Ce lot a déjà été annulé le ${b.reverted_at.slice(0, 10)} par ${b.reverted_by}.`];
    // S06 (s06-versions) : un lot de documents s'annule comme un lot d'objets — chaque document créé par le lot est retiré
    // (suppression logique, ses versions restent rangées) s'il n'a changé ni reçu de version depuis (`rowBlockers`). Deux
    // exceptions, refusées avant toute écriture : en équipe avec un point, le lot de documents n'est enregistré que sur son
    // poste (`imports.recordDocuments` n'est pas partagé) — son annulation, rejouée ailleurs, ferait diverger les postes ;
    // et un lot dont une ligne « créé » désigne un document qui ne porte pas la provenance de ce lot (lot enregistré sans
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
    const refusal = this.revertRefusal(b, r, before);
    if (refusal) reasons.push(`${current.ref} : ${refusal}`);
    return reasons;
  }

  /** Décision à blanc de l'écriture qu'annulerait la ligne `r` (suppression d'un objet créé, retour aux valeurs d'avant). */
  protected revertRefusal(b: BatchRow, r: RowRecord, before: BeforeSnapshot | null): string | null {
    if (!r.item_id || (r.outcome === 'updated' && !before)) return null;
    const actor = this.s.actor;
    const operation = { kind: 'import' as const, operationId: b.id, accountId: actor.id, accountName: actor.name };
    const target = { projectId: b.project_id, typeKey: b.type_key, objectId: r.item_id };
    let decision;
    if (r.outcome === 'created') {
      decision = this.s.checkServiceWrite({ operation, action: 'delete', method: 'items.delete', target });
    } else {
      const current = this.s.items.get(r.item_id);
      const subject = { title: before!.title, state: current.state, fields: { ...current.fields, ...before!.fields } };
      decision = this.s.checkServiceWrite({ operation, action: 'update', method: 'items.update', target: { ...target, subject } });
    }
    return decision.allowed ? null : decision.message;
  }

  protected toBatch(b: BatchRow, rows: RowRecord[]): ImportBatch {
    const reasons = this.revertBlockers(b, rows);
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
      revertible: { ok: reasons.length === 0, reasons },
    };
  }

  /**
   * SEC-4A (Q1 de la coordination, D-267 au plus strict) : le compte de l'appel lit-il tout le projet, sans condition ?
   * Fiche du projet et tout élément (décision (a) : `reads.project && reads.allItems`, cibles « projet » seulement) : ni
   * invitation, ni copie détenue (jamais de cible d'espace, voir `reads.ts`), ni portées « type » couvrantes. Mode
   * individuel : toujours vrai. Décision qui échoue : non (côté prudent ; le lot est caché et répond comme un identifiant
   * inconnu, jamais par une erreur qui lui serait propre).
   */
  protected readsWholeProject(projectId: string): boolean {
    try {
      const reads = readDecider(this.s, 'import', this.guests);
      return reads.project(projectId) && reads.allItems(projectId);
    } catch {
      return false;
    }
  }

  /**
   * Lots du projet tels que l'API les montre (`imports.list`, SEC-4A) : aucun pour un compte qui ne lit pas tout le
   * projet (nom du fichier, nombres, auteur et motif d'annulation sont des données du projet entier).
   */
  listShown(projectId: string): ImportBatch[] {
    this.s.projects.get(projectId);
    return this.readsWholeProject(projectId) ? this.list(projectId) : [];
  }

  /**
   * Le lot existe-t-il sans être montré au compte de l'appel (`imports.get`, `imports.exportReport`, SEC-4A) ? Lot
   * introuvable : faux (la lecture répond « introuvable »). La garde vit ici et dans les gestionnaires, jamais dans
   * `get()` : la lecture interne sert de réponse à l'import, à l'annulation et à l'enregistrement de documents, dont
   * l'écriture est déjà validée.
   */
  hidden(id: string): boolean {
    const row = this.s.db.get<{ project_id: string }>('SELECT project_id FROM import_batches WHERE id = ?', id);
    return !!row && !this.readsWholeProject(row.project_id);
  }

  /** Refus d'un identifiant de lot inconnu (texte unique du module). */
  unknownBatch(id: string): PosError {
    return new PosError('NOT_FOUND', `Lot d’import introuvable : ${id}`);
  }

  list(projectId: string): ImportBatch[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<BatchRow>('SELECT * FROM import_batches WHERE project_id = ? ORDER BY created_at DESC, id DESC', projectId)
      .map((b) => this.toBatch(b, this.rowRecords(b.id)));
  }

  get(id: string): ImportBatchDetail {
    const b = this.batchRow(id);
    const rows = this.rowRecords(id);
    return {
      ...this.toBatch(b, rows),
      settings: parseJson<ImportSettings>(b.settings, {}),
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

  /**
   * Le compte de l'appel peut-il appeler la méthode d'écriture `method` sur `target` (création) ? Décision à blanc
   * (`checkServiceWrite`, décision ordinaire d'un appel direct), sans trace ni écriture ; mode individuel : oui. Une
   * décision qui échoue vaut refus.
   */
  protected mayWrite(method: 'imports.recordDocuments' | 'documents.importFile', target: { projectId: string | null; typeKey?: string }): boolean {
    const actor = this.s.actor;
    const operation = { kind: 'import' as const, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
    try {
      return this.s.checkServiceWrite({ operation, action: 'create', method, target }).allowed;
    } catch {
      return false;
    }
  }
}
