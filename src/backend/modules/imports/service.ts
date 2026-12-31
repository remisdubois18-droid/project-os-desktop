/**
 * Service d'import d'un projet déjà commencé (UC-06).
 *
 * - `preview` : lit le fichier, calcule le plan (logique pure `core/imports`) puis rejoue les écritures du noyau
 *   dans une transaction **annulée** (un point de reprise par ligne) : contrôles bloquants de la méthode, champs
 *   obligatoires, conditions de transition et révisions sont vérifiés exactement comme à l'exécution. Rien n'est
 *   conservé : ni objet, ni événement, ni compteur de référence.
 * - `execute` : refait la même analyse ; si son empreinte diffère de l'aperçu confirmé (fichier, correspondances,
 *   objets du projet modifiés entre-temps), refus explicite. Sinon, une seule transaction : projet éventuel, objets
 *   créés avec leur provenance `import`, mises à jour, transitions par le workflow, lot et résultat de chaque ligne,
 *   événement d'historique. Le fichier source est conservé en lecture seule sous `files/imports/<lot>/`.
 * - L'empreinte ne porte que sur le contenu : l'avertissement d'un dossier de travail resté du lecteur Access
 *   (`WORK_DIRECTORY_LEFT`) est montré dans l'aperçu et ajouté au message d'un refus, jamais compté dans l'empreinte ni
 *   inscrit dans l'historique ; après une exécution réussie, il est consigné au journal du poste.
 * Les écritures passent toutes par les services du noyau (`session.items`, `session.projects`).
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts` : cible, écriture d'une ligne, lots, retours en arrière) →
 * lecture des sources et analyse simulée (`service-sources.ts`) → ce fichier (exécution, application confirmée,
 * retour en arrière, rapport, documents). Aides sans état : `service-support.ts`.
 */
import { readdirSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { DocumentScan, ImportBatchDetail, ImportSettings, ImportTarget } from '../../../core/contracts/api/imports';
import { IMPORT_APPLY_LIMITS } from '../../../core/contracts/api/imports';
import type { Item } from '../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import type { AddedSince } from './added-since';
import { isEmptyProgress, progressOf } from '../../../core/domain/actual-progress';
import { jsonEqual } from '../../../core/domain/canonical';
import { newId } from '../../../core/domain/ids';
import { WHOLE_DAYS } from '../../../core/domain/day-halves';
import { schedulingOf } from '../../../core/domain/task-constraint';
import { plural } from '../../../core/domain/text';
import { groupDocumentVersions, normalizeLabel, reportCsv, externalMatchNote } from '../../../core/imports';
import type { SharesChange } from '../../../core/resources';
import { liveEvent } from '../../workspace/aside-events';
import { keepContent } from '../../workspace/keep-content';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { parseJson } from '../../util/json';
import type { ImportApplyParams } from '../../../core/contracts/api/imports';
import { type Analysis, type Applied, type BeforeSnapshot, IMPORT_ENTITY, OUTCOME_OF_STATUS, type PreparedDatabase, type RowRecord, keyOfRow, planKeysOf, referenceLabel, referenceOf, safeFileName, withLeftoverNotice } from './service-support';
import { ImportSources } from './service-sources';
import { removeImportedBoard } from './board-write';
import { linksText, writeImportLinks, type ImportLinksWritten } from './links';


export class ImportService extends ImportSources {
  async execute(p: {
    target: ImportTarget;
    sourcePath: string;
    typeKey: string;
    settings?: ImportSettings | undefined;
    fingerprint: string;
    confirmDecisionsTaken?: boolean | undefined;
  }): Promise<ImportBatchDetail> {
    const database = await this.prepareDatabase(p);
    const leftover = database?.leftover ?? [];
    let batch: ImportBatchDetail;
    try {
      batch = this.executePrepared(p, database);
    } catch (e) {
      throw withLeftoverNotice(e, leftover);
    }
    // Import exécuté : jamais perdu à cause du retrait. `ImportBatchDetail` n'a pas de champ d'avertissement (contrat du
    // module, point ouvert) : l'avertissement est consigné au journal du poste, jamais dans l'historique de l'espace
    // (chemin du dossier temporaire du poste).
    if (leftover.length) console.error(`[imports] lot ${batch.id} : ${leftover.map((d) => d.message).join(' ')}`);
    return batch;
  }

  /** Exécution après la lecture de la base éventuelle (`execute`), sans les avertissements de dossier resté. */
  private executePrepared(p: Parameters<ImportService['execute']>[0], database: PreparedDatabase | undefined): ImportBatchDetail {
    const a = this.analyse(p, database);
    if (a.preview.problems.length) throw new PosError('VALIDATION', 'L’import ne peut pas être exécuté.', a.preview.problems.map((message) => ({ message })));
    if (a.preview.fingerprint !== p.fingerprint) {
      throw new PosError('CONFLICT', 'Le fichier, les correspondances ou les éléments du projet ont changé depuis l’aperçu : rien n’a été importé. Vérifiez le nouvel aperçu puis confirmez à nouveau.');
    }
    const decisionsTaken = a.preview.decisionsTaken;
    if (decisionsTaken > 0 && p.confirmDecisionsTaken !== true) {
      throw new PosError(
        'VALIDATION',
        `${plural(decisionsTaken, 'ligne importe', 'lignes importent')} une décision comme prise : cochez la confirmation distincte avant d’importer. Rien n’a été importé.`,
      );
    }
    // Un seul instant pour tout le lot (REP-IMP-3, K).
    const at = this.s.now();
    const decisionConfirmation = decisionsTaken > 0 ? { count: decisionsTaken, confirmedBy: this.s.actor.name, confirmedAt: at } : null;
    const toWrite = a.plan.filter((r) => r.status === 'create' || r.status === 'update');
    // D-461 (suite de D-424) : un réimport dont toutes les tâches sont déjà à jour crée quand même les liens qui manquent ; refusé
    // seulement s'il n'y a ni ligne ni lien à écrire (bilan de l'aperçu, rejoué par le noyau, identique à celui de l'exécution).
    const linksToCreate = a.links ? (a.preview.links?.created ?? 0) : 0;
    if (toWrite.length === 0 && linksToCreate === 0) {
      throw new PosError(
        'VALIDATION',
        a.links
          ? 'Rien à importer : toutes les lignes sont ignorées, inchangées ou en erreur, et aucun lien entre les tâches ne manque dans le projet.'
          : 'Aucune ligne à importer : toutes les lignes sont ignorées, inchangées ou en erreur.',
      );
    }

    const batchId = newId();
    const { source } = a.preview;
    const params = this.applyParamsOf(a, p.target, batchId, decisionConfirmation);
    const relativePath = `files/imports/${batchId}/${safeFileName(source.fileName)}`;
    // Détail de l'historique propre au poste importateur (diagnostics du lecteur de base) : ne voyage pas.
    const extra = source.access ? { access: source.access } : source.odb ? { odb: source.odb } : undefined;
    this.s.atInstant(at, () =>
      this.asImport(batchId, () =>
        this.s.tx(() => {
          this.keepSource(a.content, source);
          this.applyBatch(params, relativePath, extra, a.context, planKeysOf(a.plan));
        }),
      ),
    );
    return this.get(batchId);
  }



  /** Le fichier importé, chiffré, dans le magasin (D-500). `stored_path` n'est plus que son nom. */
  private keepSource(content: Uint8Array, source: { sha256: string; size: number }): void {
    try {
      keepContent(this.s, { sha256: source.sha256, size: source.size }, { bytes: Buffer.from(content.buffer, content.byteOffset, content.byteLength) });
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw new PosError('INTERNAL', 'L’écriture du fichier a échoué ; rien n’a été enregistré.', { message: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Plan confirmé converti en lot à appliquer (`ImportApplyParams`) : ni chemin, ni octet du fichier source. */
  private applyParamsOf(a: Analysis, target: ImportTarget, batchId: string, decisionConfirmation: { count: number; confirmedBy: string; confirmedAt: string } | null): ImportApplyParams {
    const { source } = a.preview;
    const rows: ImportApplyParams['rows'] = a.plan.map((row) => {
      const outcome = OUTCOME_OF_STATUS[row.status];
      const written = row.status === 'create' || row.status === 'update';
      const confirmed = row.decisionTaken ? [`Décision importée comme prise, confirmée par ${this.s.actor.name}.`] : [];
      const found = row.match?.by === 'external' && row.decision === 'update' ? [externalMatchNote(row.externalKey)] : [];
      const messages = [...confirmed, ...found, ...row.errors.map((e) => (e.column ? `${e.column} : ${e.message}` : e.message)), ...row.warnings];
      return {
        index: row.index,
        line: row.line,
        outcome,
        title: row.title,
        message: messages.filter((m) => !m.startsWith('Décision importée comme prise (statut')).join(' ').slice(0, IMPORT_APPLY_LIMITS.message) || null,
        itemId: row.match?.itemId ?? null,
        itemRef: row.match?.ref ?? null,
        ...(written ? { write: this.writeOf(row, row.decision === 'update' ? this.s.items.get(row.match!.itemId).rev : null) } : {}),
      };
    });
    return {
      batchId,
      // Nouveau projet : la version de la méthode est fixée (le poste récepteur n'en choisit pas une autre).
      target: 'projectId' in target ? target : { newProject: { ...target.newProject, methodVersion: a.context.method.version } },
      typeKey: a.context.type.key,
      source: {
        name: source.fileName,
        sha256: source.sha256,
        size: source.size,
        encoding: source.encoding,
        delimiter: source.delimiter,
        ...(source.sheet ? { sheet: source.sheet } : {}),
      },
      settings: this.confirmedSettings(a),
      decisionConfirmation,
      rows,
      ...referenceOf(a.plan, source.fileName),
      ...(a.links ? { links: a.links } : {}),
    };
  }

  /**
   * Applique un lot converti, dans la transaction de l'appelant : projet éventuel, éléments (provenance `import`), lot,
   * résultat de chaque ligne, événement d'historique. Chemin de l'exécution locale (`execute`) et de l'opération interne
   * `apply`. `storedPath` : fichier source conservé.
   */
  private applyBatch(
    p: ImportApplyParams,
    storedPath: string | null,
    extra?: { access?: unknown; odb?: unknown },
    known?: Analysis['context'],
    /** Exécution locale (S28) : numéro de ticket et outil de chaque ligne du plan, inchangées comprises ; sinon, ceux des écritures. */
    planKeys?: ReadonlyMap<number, { key: string; source: string | null }>,
  ): void {
    const batchId = p.batchId;
    if (this.s.db.get('SELECT 1 FROM import_batches WHERE id = ?', batchId)) throw new PosError('CONFLICT', 'Ce lot d’import est déjà enregistré.');
    const context = known ?? this.targetContext(p.target, p.typeKey);
    const projectId = this.ensureProject(context, p.target);
    const results = new Map<number, Applied>();
    // Le plan vient d'être contrôlé : tout échec d'écriture annule le lot. Seul un enfant dont le parent n'est pas importé
    // est ignoré et compté, jamais silencieusement.
    const notApplied = new Map<number, string>();
    const touched = new Set<string>();
    // BAO-2 : index de ligne → élément écrit ici, pour résoudre `parentIndex`.
    const itemOfRow = new Map<number, string>();
    const rowOfIndex = new Map(p.rows.map((r) => [r.index, r] as const));
    /**
     * Parent d'une création (BAO-2, relance 1). Ligne parent créée ici : son élément ; ligne parent « mettre à jour » (même
     * refusée ici par la garde) ou inchangée : l'élément rapproché (`itemId`). Sinon (création non appliquée ici, ligne en
     * erreur ou ignorée, ligne absente) : non résolu, et l'enfant est refusé, même sans garde — jamais rangé à la racine en
     * silence ; il doit exister dans le projet.
     * Exécution locale (relance 2) : un parent rapproché supprimé depuis l'aperçu refuse le lot entier, avec une phrase claire.
     */
    const parentOf = (row: ImportApplyParams['rows'][number], w: NonNullable<ImportApplyParams['rows'][number]['write']>): { id: string | null; ok: boolean } => {
      if (w.parentIndex === undefined) return { id: null, ok: true };
      const pr = rowOfIndex.get(w.parentIndex);
      const id = !pr
        ? null
        : (itemOfRow.get(pr.index) ?? ((pr.write?.decision === 'update' || (!pr.write && pr.outcome === 'unchanged')) && pr.itemId ? pr.itemId : null));
      if (!id) return { id: null, ok: false };
      const found = this.s.db.get<{ project_id: string; ref: string; deleted_at: string | null }>('SELECT project_id, ref, deleted_at FROM items WHERE id = ?', id);
      if (!found || found.project_id !== projectId) return { id: null, ok: false };
      if (found.deleted_at) {
        throw new PosError('CONFLICT', `La ligne ${row.line} ne peut plus être importée : son parent ${found.ref} (ligne ${pr!.line}) a été supprimé depuis l’aperçu. Rien n’a été importé : relancez l’aperçu.`);
      }
      return { id, ok: true };
    };
    for (const row of p.rows) {
      const w = row.write;
      if (!w) continue;
      // BAO-2 : si la ligne parent ne désigne aucun élément, l'enfant n'est pas appliqué non plus, jamais rangé ailleurs.
      const parent = parentOf(row, w);
      const parentId = parent.id;
      if (!parent.ok) {
        notApplied.set(row.index, 'parent non importé');
        continue;
      }
      try {
        // Deux lignes « mettre à jour » du même objet (REP-IMP-3, C) : la révision de l'aperçu ne vaut que pour la première.
        const applied = this.applyWrite(projectId, context, w, row.itemId, batchId, row.itemId && touched.has(row.itemId) ? null : w.rev, parentId);
        itemOfRow.set(row.index, applied.item.id);
        results.set(row.index, applied);
        if (w.decision === 'update' && row.itemId) touched.add(row.itemId);
      } catch (e) {
        throw new PosError('CONFLICT', `La ligne ${row.line} ne peut plus être importée (${errorMessages(e).join(' ; ')}) : rien n’a été importé. Relancez l’aperçu.`);
      }
    }
    // D-1525 : partages de la charge, d'un seul coup ; deux lignes d'un même élément : la dernière l'emporte.
    const shared = new Map([...results.values()].flatMap((r) => (r.shares ? [[r.item.id, r] as const] : [])));
    const changes = shared.size ? this.shares().set(projectId, new Map([...shared].map(([id, r]) => [id, r.shares!])), batchId) : new Map<string, SharesChange>();
    for (const [id, change] of changes) {
      const { before } = shared.get(id)!;
      if (before) before.shares = change;
    }
    const outcomes: RowRecord[] = p.rows.map((row) => {
      const applied = results.get(row.index);
      const refused = notApplied.get(row.index);
      return {
        batch_id: batchId,
        row_index: row.index,
        line: row.line,
        outcome: refused ? 'skipped' : row.outcome,
        item_id: applied?.item.id ?? row.itemId,
        item_ref: applied?.item.ref ?? row.itemRef,
        item_rev: applied ? applied.item.rev : null,
        title: applied?.item.title ?? row.title,
        message: refused ? [`Non appliquée : ${refused}`, row.message].filter(Boolean).join(' ') : row.message,
        before: applied?.before ? JSON.stringify(applied.before) : null,
        ...(!refused ? keyOfRow(planKeys?.get(row.index), row.write) : {}),
      };
    });
    const counts = this.countOutcomes(outcomes.map((o) => o.outcome));
    const notAppliedText = notApplied.size ? ` — ${this.notAppliedText(notApplied)}` : '';
    // D-424 (`keepLinks`) : liens entre les éléments des lignes (écrits ici, ou rapprochés et appliqués), après toutes les lignes.
    const links = p.links
      ? writeImportLinks(this.s, projectId, p.links, (index) => {
          const written = itemOfRow.get(index);
          if (written) return written;
          const row = rowOfIndex.get(index);
          return row && !notApplied.has(index) && (row.outcome === 'unchanged' || row.outcome === 'updated') ? row.itemId : null;
        })
      : null;
    this.s.db.run(
      `INSERT INTO import_batches (id, project_id, kind, type_key, file_name, file_sha256, size, encoding, delimiter, stored_path, settings, counts, created_at, created_by, decision_confirmation, links)
       VALUES (?, ?, 'items', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      batchId,
      projectId,
      context.type.key,
      p.source.name,
      p.source.sha256,
      p.source.size,
      p.source.encoding,
      p.source.delimiter,
      storedPath,
      JSON.stringify(p.settings),
      JSON.stringify(counts),
      this.s.now(),
      this.s.actor.name,
      p.decisionConfirmation ? JSON.stringify(p.decisionConfirmation) : null,
      links ? JSON.stringify(links) : null,
    );
    for (const o of outcomes) this.insertRow(o);
    // D-337 : dates de référence du fichier, enregistrées comme nouvelle référence du projet (sauf si la plus récente les a déjà).
    if (p.reference) {
      const spans = new Map<string, { start: string; end: string }>();
      for (const r of p.reference.rows) {
        const row = rowOfIndex.get(r.index);
        const id = itemOfRow.get(r.index) ?? (row && !notApplied.has(r.index) ? row.itemId : null);
        if (id) spans.set(id, { start: r.start, end: r.end });
      }
      if (spans.size > 0) this.s.baselines.captureWithSpans({ projectId, label: p.reference.label, spans, correlationId: batchId });
    }
    const confirmation = p.decisionConfirmation;
    this.s.record({
      projectId,
      entityKind: IMPORT_ENTITY,
      entityId: batchId,
      action: 'created',
      data: {
        ref: 'Import',
        title: p.source.name,
        summary:
          `Import de « ${p.source.name} » (${context.type.label}) : ${this.countsText(counts)}${notAppliedText}` +
          (links ? ` ; ${linksText(links.summary)}` : '') +
          (confirmation ? ` — dont ${plural(confirmation.count, 'décision importée comme prise', 'décisions importées comme prises')}, confirmation distincte de ${confirmation.confirmedBy}` : ''),
        decisionConfirmation: confirmation,
        sha256: p.source.sha256,
        ...(extra?.access ? { access: extra.access, table: p.source.sheet } : {}),
        ...(extra?.odb ? { odb: extra.odb, table: p.source.sheet } : {}),
        counts,
        ...(links ? { links: { created: links.summary.created, existing: links.summary.existing, ignored: links.summary.ignored, adjusted: links.summary.adjusted } } : {}),
      },
      correlationId: batchId,
    });
  }

  /** « 2 lignes non appliquées : élément modifié depuis l'aperçu (…), … » : compte rendu d'un lot rejoué. */
  private notAppliedText(refused: ReadonlyMap<number, string>): string {
    const byReason = new Map<string, number>();
    for (const why of refused.values()) byReason.set(why, (byReason.get(why) ?? 0) + 1);
    const detail = [...byReason].map(([why, n]) => (byReason.size > 1 ? `${why} (${n})` : why)).join(', ');
    return `${plural(refused.size, 'ligne non appliquée', 'lignes non appliquées')} : ${detail}`;
  }

  /** Paramètres effectivement confirmés (correspondances complètes et décisions retenues). */
  private confirmedSettings(a: Analysis): ImportSettings {
    const src = a.preview.source;
    return {
      ...(src.encoding === 'utf-8' || src.encoding === 'windows-1252' ? { encoding: src.encoding } : {}),
      ...(src.delimiter ? { delimiter: src.delimiter } : {}),
      ...(src.sheet ? { sheet: src.sheet } : {}),
      mapping: a.preview.columns.map((c) => c.target),
      valueMappings: a.settings.valueMappings ?? {},
      decisions: Object.fromEntries(a.plan.filter((r) => r.decision).map((r) => [String(r.index), r.decision!])),
      ...(a.preview.milestones ? { milestoneTypeKey: a.preview.milestones.typeKey } : {}),
    };
  }

  /**
   * Annule un lot : objets créés supprimés (suppression logique), objets mis à jour remis à leurs valeurs d'avant (avancement réel et dates
   * imposées compris), liens et référence du planning créés par le lot retirés. Ce que quelqu'un a changé depuis reste : un champ empêche
   * l'annulation (`rowBlockers`) ; un avancement, une date imposée ou un lien, qui ne changent pas la révision, gardent leur valeur d'aujourd'hui.
   * Appel direct : tout ou rien, les motifs sont listés.
   */
  revert(id: string, reason: string, seen: Partial<AddedSince> = {}): ImportBatchDetail {
    // Un seul instant pour toutes les écritures de l'annulation (REP-IMP-3, K).
    const at = this.s.now();
    this.s.atInstant(at, () => this.asImport(id, () => this.s.tx(() => {
      const b = this.batchRow(id);
      const rows = this.rowRecords(id);
      const batchReasons = [...this.lotBlockers(b), ...this.projectBlockers(b)];
      const rowReasons = (this.lotBlockers(b).length ? [] : rows).flatMap((r) => this.rowBlockers(b, r, rows));
      const blockers = [...batchReasons, ...rowReasons];
      if (blockers.length) throw new PosError('CONFLICT', 'Ce lot ne peut pas être annulé.', blockers.map((message) => ({ message })));
      // Ce qui a été ajouté depuis part avec les éléments créés (D-1442) : seulement si la personne vient de le lire.
      const { added, detached } = this.addedSince(b, rows);
      if (!jsonEqual(added, seen.added ?? []) || detached !== (seen.detached ?? 0)) throw new PosError('CONFLICT', `Du travail a été ajouté ou retiré depuis sur les éléments de ce lot${added.length > 0 ? ` : ${added.join(', ')}` : ''}. Relisez ce qui partira avant d’annuler. Rien n’a été annulé.`);
      let deleted = 0;
      let restored = 0;
      const written: { id: string; before: BeforeSnapshot }[] = [];
      const created = new Set(rows.flatMap((r) => (r.outcome === 'created' ? [r.item_id] : [])));
      // D-424 : liens créés par le lot, retirés d'abord. Déjà retiré à la main : passé. Changé à la main : il reste, sauf si le lot a créé un de ses bouts.
      let unlinked = 0;
      for (const linkId of parseJson<ImportLinksWritten | null>(b.links ?? 'null', null)?.createdIds ?? []) {
        const link = this.s.db.get<{ from_id: string; to_id: string }>('SELECT from_id, to_id FROM links WHERE id = ?', linkId);
        if (!link) continue;
        const changed = this.s.db.get(`SELECT 1 FROM events WHERE entity_kind = 'link' AND entity_id = ? AND action = 'updated' AND ${liveEvent(this.s.db, 'events')} LIMIT 1`, linkId) !== undefined;
        if (changed && !created.has(link.from_id) && !created.has(link.to_id)) continue;
        this.s.links.delete(linkId);
        unlinked++;
      }
      for (const r of rows) {
        if (r.outcome === 'created') {
          this.s.items.delete({ id: r.item_id!, rev: Number(r.item_rev), correlationId: id });
          deleted++;
        } else if (r.outcome === 'updated') {
          const before = parseJson<BeforeSnapshot | null>(r.before ?? 'null', null);
          if (!before) continue;
          const current = this.s.items.get(r.item_id!);
          this.s.items.update({
            id: current.id,
            rev: current.rev,
            correlationId: id,
            ...(before.title !== current.title ? { title: before.title } : {}),
            ...(Object.keys(before.fields).length ? { fields: before.fields } : {}),
            ...(before.phase !== current.phase ? { phase: before.phase } : {}),
          });
          written.push({ id: current.id, before });
          restored++;
        }
      }
      // Avancement réel et dates imposées (D-559) d'avant, une fois les sous-tâches créées par le lot retirées, de la dernière ligne à la première (deux
      // lignes peuvent viser le même élément). Devenu parent depuis, un élément les calcule depuis ses sous-éléments : le noyau les refuserait.
      for (const { id: itemId, before } of written.reverse()) {
        const { scheduling, progress } = before;
        if (!scheduling && !progress) continue;
        const now = this.s.items.get(itemId);
        const parent = this.s.db.get('SELECT 1 FROM items WHERE parent_id = ? AND deleted_at IS NULL LIMIT 1', itemId) !== undefined;
        const constraintRefused = parent && !!scheduling?.before.constraint && !jsonEqual(scheduling.before.constraint, scheduling.after.constraint);
        // Des interruptions rendues à un parent n'y feraient rien : il garde les siennes, le reste du lot s'annule.
        const pauses = parent ? (now.pauses ?? []) : (scheduling?.before.pauses ?? []);
        const progressRefused = parent && !!progress && !isEmptyProgress(progress.before);
        if (scheduling && !constraintRefused && jsonEqual(schedulingOf(now), scheduling.after)) this.s.items.setScheduling({ id: itemId, ...scheduling.before, halves: scheduling.before.halves ?? WHOLE_DAYS, pauses, correlationId: id });
        if (progress && !progressRefused && jsonEqual(progressOf(now), progress.after)) this.s.items.setProgress({ id: itemId, ...progress.before, correlationId: id });
      }
      // Partages de la charge (D-1525), si la personne peut encore les changer.
      const shares = new Map(written.flatMap(({ id: itemId, before }) => (before.shares ? [[itemId, before.shares] as const] : [])));
      if (shares.size && this.mayShare(b.project_id)) this.shares().undo(b.project_id, shares, id);
      const reference = this.s.baselines.removeImported({ projectId: b.project_id, label: referenceLabel(b.file_name), capturedAt: b.created_at });
      // D-1530 : le tableau repris quitte le menu, ses étiquettes partent si plus rien ne les porte.
      const board = removeImportedBoard(this.s, b.project_id, id, b.settings);
      this.s.db.run('UPDATE import_batches SET reverted_at = ?, reverted_by = ?, revert_reason = ? WHERE id = ?', at, this.s.actor.name, reason.trim(), id);
      this.s.record({
        projectId: b.project_id,
        entityKind: IMPORT_ENTITY,
        entityId: id,
        action: 'imports.reverted',
        data: {
          ref: 'Import',
          title: b.file_name,
          summary:
            `Import de « ${b.file_name} » annulé : ${plural(deleted, 'élément supprimé', 'éléments supprimés')}, ${plural(restored, 'élément remis à ses valeurs d’avant', 'éléments remis à leurs valeurs d’avant')}${unlinked ? `, ${plural(unlinked, 'lien retiré', 'liens retirés')}` : ''}${reference ? `, référence n° ${reference.number} « ${reference.label} » retirée` : ''}${board.board ? `, tableau « ${board.board} » retiré du menu` : ''}${board.labels ? `, ${plural(board.labels, 'étiquette retirée', 'étiquettes retirées')}` : ''} — motif : « ${reason.trim()} »`,
          reason: reason.trim(),
        },
        correlationId: id,
      });
    })));
    return this.get(id);
  }

  /**
   * Compte rendu CSV d'un lot. Le détail est lu par l'appelant (`imports.get` en appel imbriqué), après le contrôle de la
   * destination.
   */
  async exportReport(read: () => Promise<ImportBatchDetail>, targetPath: string, overwrite?: boolean | undefined): Promise<{ path: string; replaced: boolean }> {
    // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans l'espace (un compte rendu ne remplace
    // ni la base ni un fichier d'un projet, R3-K-2) ; remplacement atomique seulement s'il a été confirmé.
    const target = prepareExportTarget(targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite,
      what: 'Le compte rendu d’import',
      example: 'C:\\Users\\vous\\Documents\\compte-rendu.csv',
    });
    const text = reportCsv(await read());
    const bom = '﻿';
    // Écriture commune des exports : un fichier de l'utilisateur voisin de la cible n'est jamais touché.
    const written = writeExportFile(target, bom + text, 'Le compte rendu n’a pas pu être écrit à cet emplacement.');
    return { path: written.path, replaced: written.replaced };
  }

  /* ----------------------------------------------------------------------------- Documents */

  scanDocuments(p: { projectId: string; directory: string; typeKey?: string | undefined }): DocumentScan {
    const project = this.s.projects.get(p.projectId);
    const def = this.s.projects.methodOf(project);
    const types = this.documentTypes(def);
    if (types.length === 0) throw new PosError('VALIDATION', 'La méthode de ce projet n’a pas de type de document géré : l’import de documents n’est pas disponible.');
    const type = p.typeKey ? types.find((t) => t.key === p.typeKey) : types[0];
    if (!type) throw new PosError('VALIDATION', `Le type « ${p.typeKey} » n’est pas un type de document de la méthode.`);
    let entries: string[];
    try {
      entries = readdirSync(p.directory, { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => e.name)
        .sort((a, b) => a.localeCompare(b, 'fr'));
    } catch {
      throw new PosError('NOT_FOUND', `Dossier introuvable ou illisible : ${p.directory}`);
    }
    const all = this.s.items.list({ projectId: project.id, typeKeys: [type.key] });
    const byTitle = new Map(all.map((i) => [normalizeLabel(i.title), i]));
    const files = entries.map((name) => {
      const path = join(p.directory, name);
      const stat = statSync(path);
      const size = stat.size;
      const extension = extname(name).toLowerCase();
      const title = (extension ? name.slice(0, -extension.length) : name).trim() || name;
      const same = byTitle.get(normalizeLabel(title));
      let problem: string | null = null;
      if (name.startsWith('~$') || name.startsWith('.')) problem = 'Fichier temporaire ou caché : non importé.';
      else if (size === 0) problem = 'Fichier vide : non importé.';
      return { fileName: name, path, size, extension, title: title.slice(0, 500), match: same ? { itemId: same.id, ref: same.ref, title: same.title } : null, problem, modifiedAt: stat.mtime.toISOString() };
    });
    // S06 (s06-versions) : versions d'un même document proposées parmi les seuls fichiers importables (règle pure du plan
    // d'import) ; rapprochement du titre proposé sur les mêmes documents que les fichiers.
    const versionGroups = groupDocumentVersions(files.filter((f) => f.problem === null)).map((g) => {
      const same = byTitle.get(normalizeLabel(g.title));
      return { ...g, title: g.title.slice(0, 500), match: same ? { itemId: same.id, ref: same.ref, title: same.title } : null };
    });
    return { batchId: newId(), directory: p.directory, types: types.map((t) => ({ key: t.key, label: t.label })), typeKey: type.key, files, versionGroups };
  }

  recordDocuments(p: {
    projectId: string;
    directory: string;
    typeKey: string;
    batchId?: string | undefined;
    results: { fileName: string; outcome: 'created' | 'updated' | 'skipped' | 'error'; itemId?: string | undefined; message?: string | undefined }[];
  }): ImportBatchDetail {
    const batchId = p.batchId ?? newId();
    if (this.s.db.get('SELECT 1 FROM import_batches WHERE id = ?', batchId)) throw new PosError('CONFLICT', 'Ce lot d’import est déjà enregistré.');
    this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      const type = this.documentTypes(def).find((t) => t.key === p.typeKey);
      if (!type) throw new PosError('VALIDATION', `Le type « ${p.typeKey} » n’est pas un type de document de la méthode.`);
      /** S06 : documents créés plus haut dans ce lot, seuls à pouvoir recevoir une version ajoutée (`updated`). */
      const createdHere = new Set<string>();
      const rows: RowRecord[] = p.results.map((r, index) => {
        let item: Item | null = null;
        if (r.outcome === 'created' || r.outcome === 'updated') {
          if (!r.itemId) throw new PosError('VALIDATION', `Ligne ${index + 1} : élément créé non indiqué.`);
          item = this.s.items.get(r.itemId);
          if (item.projectId !== project.id || item.typeKey !== type.key) throw new PosError('VALIDATION', `${item.ref} n’est pas un document de ce projet.`);
          if (p.batchId && (item.origin.kind !== 'import' || item.origin.importId !== p.batchId)) {
            throw new PosError('VALIDATION', `${item.ref} ne porte pas la provenance de ce lot d’import.`);
          }
          if (r.outcome === 'created' && createdHere.has(item.id)) {
            throw new PosError('VALIDATION', `Ligne ${index + 1} : ${item.ref} est déjà créé plus haut dans ce lot.`);
          }
          if (r.outcome === 'updated' && !createdHere.has(item.id)) {
            throw new PosError('VALIDATION', `Ligne ${index + 1} : ${item.ref} n’a pas été créé plus haut dans ce lot : une version ne s’ajoute qu’au document créé par le même lot.`);
          }
          createdHere.add(item.id);
        }
        return {
          batch_id: batchId,
          row_index: index,
          line: index + 1,
          outcome: r.outcome,
          item_id: item?.id ?? null,
          item_ref: item?.ref ?? null,
          item_rev: item?.rev ?? null,
          title: item?.title ?? r.fileName,
          message: r.outcome === 'created' ? `Fichier : ${r.fileName}` : r.outcome === 'updated' ? `Fichier : ${r.fileName}, ajouté comme nouvelle version de ${item!.ref}` : r.message ?? null,
          before: null,
        };
      });
      const counts = this.countOutcomes(rows.map((r) => r.outcome));
      const folder = basename(p.directory) || p.directory;
      this.s.db.run(
        `INSERT INTO import_batches (id, project_id, kind, type_key, file_name, settings, counts, created_at, created_by)
         VALUES (?, ?, 'documents', ?, ?, ?, ?, ?, ?)`,
        batchId,
        project.id,
        type.key,
        folder,
        JSON.stringify({ directory: p.directory }),
        JSON.stringify(counts),
        this.s.now(),
        this.s.actor.name,
      );
      for (const r of rows) this.insertRow(r);
      this.s.record({
        projectId: project.id,
        entityKind: IMPORT_ENTITY,
        entityId: batchId,
        action: 'created',
        data: {
          ref: 'Import',
          title: folder,
          summary: `Import de documents du dossier « ${folder} » (${type.label}) : ${plural(counts.created, 'document importé', 'documents importés')}, ${counts.updated ? `${plural(counts.updated, 'version ajoutée', 'versions ajoutées')}, ` : ''}${plural(counts.skipped, 'ignoré', 'ignorés')}, ${plural(counts.error, 'en erreur', 'en erreur')}`,
          counts,
        },
        correlationId: batchId,
      });
    });
    return this.get(batchId);
  }
}
