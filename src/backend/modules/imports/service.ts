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
 * - Compte partiel (`partialAccount`, décisions SEC-1, SEC-3 et SEC-4) : l'import d'un tableau ne fait que mettre à jour
 *   des objets lus, l'import d'un dossier de documents ne fait que rattacher des fichiers aux documents lus ; rien n'est
 *   créé, et la réponse ne dépend jamais d'un objet caché.
 * Les écritures passent toutes par les services du noyau (`session.items`, `session.projects`).
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts` : cible, écriture d'une ligne, lots, retours en arrière) →
 * lecture des sources et analyse simulée (`service-sources.ts`) → ce fichier (exécution, application confirmée,
 * réplication, retour en arrière, rapport, documents). Aides sans état : `service-support.ts`.
 */
import { readdirSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { DocumentScan, ImportBatchDetail, ImportSettings, ImportTarget } from '../../../core/contracts/api/imports';
import { IMPORT_APPLY_LIMITS } from '../../../core/contracts/api/imports';
import type { Item } from '../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { plural } from '../../../core/domain/text';
import { groupDocumentVersions, normalizeLabel, reportCsv, externalMatchNote } from '../../../core/imports';
import { writeFileAtomic } from '../../util/files';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { parseJson } from '../../util/json';
import type { ImportApplyParams } from '../../../core/contracts/api/imports';
import { type Analysis, type Applied, type BeforeSnapshot, IMPORT_ENTITY, NOT_APPLIED, NO_BATCH_DOCUMENT_REFUSAL, OUTCOME_OF_STATUS, PARTIAL_DOCUMENT_REFUSAL, type PreparedDatabase, type RowRecord, attachedDocument, keyOfRow, normalizeExternalKey, planKeysOf, referenceOf, removeQuietly, safeFileName, withLeftoverNotice } from './service-support';
import { ImportSources } from './service-sources';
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
    // Un seul instant pour tout le lot (REP-IMP-3, K) : celui que le journal reporte et que les autres postes rejouent.
    const at = this.s.now();
    const decisionConfirmation = decisionsTaken > 0 ? { count: decisionsTaken, confirmedBy: this.s.actor.name, confirmedAt: at } : null;
    const toWrite = a.plan.filter((r) => r.status === 'create' || r.status === 'update');
    if (toWrite.length === 0) throw new PosError('VALIDATION', 'Aucune ligne à importer : toutes les lignes sont ignorées, inchangées ou en erreur.');

    const batchId = newId();
    const { source } = a.preview;
    const params = this.applyParamsOf(a, p.target, batchId, decisionConfirmation);
    this.declareReplication(params);
    const relativePath = `files/imports/${batchId}/${safeFileName(source.fileName)}`;
    const absolute = join(this.s.info.directory, relativePath);
    writeFileAtomic(absolute, a.content, { readOnly: true, failure: 'L’écriture du fichier a échoué ; rien n’a été enregistré.' });
    try {
      // Détail de l'historique propre au poste importateur (diagnostics du lecteur de base) : ne voyage pas.
      const extra = source.access ? { access: source.access } : source.odb ? { odb: source.odb } : undefined;
      this.s.atInstant(at, () => this.asImport(batchId, () => this.s.tx(() => this.applyBatch(params, relativePath, extra, a.context, planKeysOf(a.plan)))));
    } catch (e) {
      removeQuietly(join(absolute, '..'));
      throw e;
    }
    return this.get(batchId);
  }

  /**
   * Borne d'une opération réplicable (REP-IMP, décision (3) d'ORCH ; REP-IMP-3, D). Limite réelle d'envoi : le poste
   * n'envoie jamais une opération de plus de 4 Mio de JSON (`MAX_BATCH_BYTES` de `sync`, sous les 8 Mio du corps admis
   * par le point, `maxOpsBodyBytes`) : elle reste « locale : trop volumineuse », sans alerte. L'opération complète est
   * mesurée telle que le journal l'écrit (paramètres, identifiants créés, enveloppe) ; une opération seule par envoi
   * tient dans la limite de 200 opérations, qui ne joue donc pas. Un lot plus gros est **refusé** (rien n'est importé),
   * jamais tronqué ni envoyé en partie : un découpage romprait le « tout ou rien » du lot.
   */
  static readonly MAX_REPLICATED_BYTES = 4 * 1024 * 1024;
  /** Octets de l'enveloppe d'une opération journalisée (compte, horloge, nœud, heure : < 1 Kio) et d'un identifiant créé (UUID entre guillemets, virgule). */
  private static readonly OPERATION_ENVELOPE_BYTES = 2048;
  private static readonly CREATED_ID_BYTES = 40;

  /** Taille de l'opération `imports.apply` telle que le journal de synchronisation l'écrira et que le poste l'enverra. */
  static journalBytes(params: ImportApplyParams): number {
    const created = params.rows.filter((r) => r.write?.decision === 'create').length + ('newProject' in params.target ? 1 : 0);
    return Buffer.byteLength(JSON.stringify(params), 'utf8') + created * ImportService.CREATED_ID_BYTES + ImportService.OPERATION_ENVELOPE_BYTES;
  }

  private isTeam(): boolean {
    try {
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Ce que le journal de synchronisation retient : un espace d'équipe dont un point est configuré (`journalTransaction`
   * de `sync` : poste inscrit, ou point configuré sans inscription). Même condition ; sinon rien n'est journalisé, donc
   * rien à borner ni à faire rejouer.
   */
  private isJournaled(): boolean {
    return false; // V1 sans équipe (D-313) : rien n'est journalisé.
  }


  /**
   * Déclare que l'exécution se journalise sous `imports.apply` (plan converti, minimisé : `journalParamsOf`) : les autres
   * postes reçoivent les éléments, sans chemin ni octet du fichier source. Rien n'est journalisé hors de l'équipe ou sans
   * point : alors ni borne, ni droit de rejeu à vérifier. Contrôles avant toute écriture.
   */
  private declareReplication(full: ImportApplyParams): void {
    const params = this.journalParamsOf(full);
    if (!this.isJournaled()) {
      // Rien n'est journalisé : ni droit de rejeu ni borne ; la déclaration reste faite (la couche de capture voit la même
      // opération qu'en équipe) et son refus éventuel ne bloque pas l'import.
      try {
        this.s.journalUnder('imports.apply', params);
      } catch {
        /* sans effet hors de l'équipe */
      }
      return;
    }
    // REP-IMP-4 (A) : le rejeu de `imports.apply` s'évalue comme `imports.execute` (catalogue : `equivalentTo`) ; l'appelant
    // a déjà passé ce contrôle à l'appel, aucun refus préalable n'est plus nécessaire.
    const bytes = ImportService.journalBytes(params);
    if (bytes > ImportService.MAX_REPLICATED_BYTES) {
      throw new PosError(
        'VALIDATION',
        `Ce lot est trop volumineux pour être partagé avec l’équipe en une seule opération (${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo, limite ${ImportService.MAX_REPLICATED_BYTES / 1024 / 1024} Mo). Rien n’a été importé : scindez le fichier en plusieurs fichiers.`,
      );
    }
    this.s.journalUnder('imports.apply', params);
  }

  /**
   * Plan journalisé (REP-IMP-3, J) : seulement ce que le rejeu et le compte rendu exigent. Les lignes écrites gardent leur
   * contenu converti ; une ligne non importée ne garde que son rang et son issue (titre et message de l'erreur, qui
   * peuvent reprendre la valeur brute d'une cellule, ne partent pas ; une ligne inchangée garde la référence de l'objet
   * déjà partagé) ; l'empreinte et la taille du fichier ne partent pas ; une correspondance de valeurs d'une colonne
   * exclue et la décision d'une ligne non écrite non plus. Le nom du fichier part (compte rendu, historique).
   */
  private journalParamsOf(full: ImportApplyParams): ImportApplyParams {
    const mapped = new Set((full.settings.mapping ?? []).filter((t) => t !== ''));
    const written = new Set(full.rows.filter((r) => r.write).map((r) => String(r.index)));
    const rows = full.rows.map((r): ImportApplyParams['rows'][number] => {
      if (r.write) return r;
      const base = { index: r.index, line: r.line, outcome: r.outcome };
      if (r.outcome === 'unchanged') return { ...base, title: r.title, message: null, itemId: r.itemId, itemRef: r.itemRef };
      const message = r.outcome === 'error' ? 'Ligne en erreur sur le poste importateur : le détail n’est pas partagé avec l’équipe.' : 'Ligne ignorée à l’import.';
      return { ...base, title: '', message, itemId: null, itemRef: null };
    });
    return {
      ...full,
      source: { name: full.source.name, sha256: null, size: null, encoding: full.source.encoding, delimiter: full.source.delimiter, ...(full.source.sheet ? { sheet: full.source.sheet } : {}) },
      settings: {
        ...full.settings,
        valueMappings: Object.fromEntries(Object.entries(full.settings.valueMappings ?? {}).filter(([target]) => mapped.has(target))),
        decisions: Object.fromEntries(Object.entries(full.settings.decisions ?? {}).filter(([index]) => written.has(index))),
      },
      rows,
    };
  }

  /** Plan confirmé converti en paramètres de `imports.apply` : ni chemin, ni octet du fichier source. */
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
   * résultat de chaque ligne, événement d'historique. Chemin unique de l'exécution locale (`execute`) et du rejeu sur les
   * autres postes (`apply`) : mêmes écritures, donc mêmes identifiants imposés dans le même ordre. `storedPath` : fichier
   * source conservé sur le poste importateur seulement.
   */
  private applyBatch(
    p: ImportApplyParams,
    storedPath: string | null,
    extra?: { access?: unknown; odb?: unknown },
    known?: Analysis['context'],
    /** Exécution locale (S28) : numéro de ticket et outil de chaque ligne du plan, inchangées comprises ; au rejeu, ceux des écritures. */
    planKeys?: ReadonlyMap<number, { key: string; source: string | null }>,
  ): void {
    const batchId = p.batchId;
    if (this.s.db.get('SELECT 1 FROM import_batches WHERE id = ?', batchId)) throw new PosError('CONFLICT', 'Ce lot d’import est déjà enregistré.');
    const context = known ?? this.targetContext(p.target, p.typeKey);
    const projectId = this.ensureProject(context, p.target);
    const results = new Map<number, Applied>();
    // Rejeu d'un lot reçu (REP-IMP-3, B, F, H) : une ligne qui ne peut plus s'appliquer (élément modifié, supprimé ou
    // illisible, clé externe déjà présente, création refusée à un compte partiel) est ignorée et comptée, jamais
    // silencieusement ; les autres lignes s'appliquent. Exécution locale : le plan vient d'être contrôlé, tout échec annule le lot.
    const replayed = this.s.callInfo().replayed;
    const notApplied = new Map<number, string>();
    const guard = replayed ? this.replayGuard(projectId, context) : null;
    const touched = new Set<string>();
    // BAO-2 : index de ligne → élément écrit ici, pour résoudre `parentIndex`.
    const itemOfRow = new Map<number, string>();
    const rowOfIndex = new Map(p.rows.map((r) => [r.index, r] as const));
    /**
     * Parent d'une création (BAO-2, relance 1). Ligne parent créée ici : son élément ; ligne parent « mettre à jour » (même
     * refusée ici par la garde) ou inchangée : l'élément rapproché (`itemId`). Sinon (création non appliquée ici, ligne en
     * erreur ou ignorée, ligne absente) : non résolu, et l'enfant est refusé, même sans garde — jamais rangé à la racine en
     * silence. Au rejeu, un parent supprimé entre-temps est accepté (comme `items.create` rejoué) ; il doit exister dans le projet.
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
      if (found.deleted_at && !replayed) {
        throw new PosError('CONFLICT', `La ligne ${row.line} ne peut plus être importée : son parent ${found.ref} (ligne ${pr!.line}) a été supprimé depuis l’aperçu. Rien n’a été importé : relancez l’aperçu.`);
      }
      return { id, ok: true };
    };
    for (const row of p.rows) {
      const w = row.write;
      if (!w) continue;
      let why = guard ? guard.refuse(w, row.itemId, touched) : null;
      // BAO-2 : si la ligne parent ne désigne aucun élément sur ce poste, l'enfant n'est pas appliqué non plus : un poste a
      // les deux ou aucun, jamais un enfant rangé ailleurs.
      const parent = parentOf(row, w);
      const parentId = parent.id;
      if (!why && !parent.ok) why = 'parent non importé sur ce poste';
      if (why) {
        // La création ignorée consomme tout de même son identifiant imposé : les identifiants suivent les lignes, quelle
        // que soit la décision de chaque poste (sinon « rejeu divergent » dès qu'un poste ignore une ligne que l'autre applique).
        if (w.decision === 'create') this.s.newEntityId();
        notApplied.set(row.index, why);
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

  /**
   * Contrôles propres au rejeu d'un lot reçu (REP-IMP-3, B, F, H) : motif pour lequel une ligne ne s'applique pas ici
   * (`null` : elle s'applique). Les motifs ne disent rien d'un objet que le compte ne lit pas (ni référence, ni révision,
   * ni existence : « modifié, supprimé ou introuvable » est la réponse unique), et les contrôles de lecture et de projet
   * précèdent celui de la révision.
   */
  private replayGuard(projectId: string, context: Analysis['context']): { refuse: (w: NonNullable<ImportApplyParams['rows'][number]['write']>, itemId: string | null, touched: ReadonlySet<string>) => string | null } {
    const account = this.partialAccount(projectId, context.def);
    // Clés externes présentes avant le lot : deux lignes du même lot qui portent la même clé s'appliquent toutes deux
    // (comme à l'exécution locale, le plan les avait avertis), seule une clé d'un objet antérieur au lot est un doublon.
    const keys = new Map<string, { ref: string; source: string | undefined }[]>();
    for (const i of this.s.items.list({ projectId })) {
      if (i.deletedAt || i.origin.kind !== 'import' || !i.origin.externalKey) continue;
      const k = normalizeExternalKey(i.origin.externalKey);
      keys.set(k, [...(keys.get(k) ?? []), { ref: i.ref, source: i.origin.externalSource }]);
    }
    return {
      refuse: (w, itemId, touched) => {
        if (w.decision === 'create') {
          if (account.partial) return NOT_APPLIED.partial;
          const same = w.externalKey ? (keys.get(normalizeExternalKey(w.externalKey)) ?? []) : [];
          return same.some((x) => !w.externalSource || !x.source || x.source === w.externalSource) ? NOT_APPLIED.duplicate : null;
        }
        const row = itemId ? this.s.db.get<{ rev: number; deleted_at: string | null; project_id: string; type_key: string }>('SELECT rev, deleted_at, project_id, type_key FROM items WHERE id = ?', itemId) : undefined;
        if (!itemId || !row || row.deleted_at || row.project_id !== projectId || row.type_key !== context.type.key) return NOT_APPLIED.stale;
        if (account.partial && !account.reads.row(this.s.items.get(itemId))) return NOT_APPLIED.stale;
        if (w.rev !== null && !touched.has(itemId) && Number(row.rev) !== w.rev) return NOT_APPLIED.stale;
        return null;
      },
    };
  }

  /** « 2 lignes non appliquées : élément modifié depuis l'aperçu (…), … » : compte rendu d'un lot rejoué. */
  private notAppliedText(refused: ReadonlyMap<number, string>): string {
    const byReason = new Map<string, number>();
    for (const why of refused.values()) byReason.set(why, (byReason.get(why) ?? 0) + 1);
    const detail = [...byReason].map(([why, n]) => (byReason.size > 1 ? `${why} (${n})` : why)).join(', ');
    return `${plural(refused.size, 'ligne non appliquée', 'lignes non appliquées')} : ${detail}`;
  }

  /**
   * Rejeu d'un lot reçu d'un autre poste (`imports.apply`, jamais appelée directement : garde du dispatcher). Écrit au nom
   * du compte auteur du rejeu ; la décision d'accès de chaque écriture est celle des écritures de service d'un import.
   */
  apply(p: ImportApplyParams): ImportBatchDetail {
    this.asImport(p.batchId, () => this.s.tx(() => this.applyBatch(p, null)));
    return this.get(p.batchId);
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
    };
  }

  /**
   * Annule un lot : objets créés supprimés (suppression logique), objets mis à jour remis à leurs valeurs d'avant. Appel
   * direct : tout ou rien, les motifs sont listés. Rejeu d'une annulation faite sur un autre poste (REP-IMP-3, G) : le lot
   * ne peut pas échouer en entier à cause d'une ligne ; une ligne dont l'élément a changé ici est laissée en l'état,
   * comptée au compte rendu du lot (événement d'historique et message de la ligne), jamais silencieusement.
   */
  revert(id: string, reason: string): ImportBatchDetail {
    const replayed = this.s.callInfo().replayed;
    // Un seul instant pour toutes les écritures de l'annulation (REP-IMP-3, K) ; au rejeu, c'est déjà celui de l'opération.
    const at = this.s.now();
    this.s.atInstant(at, () => this.asImport(id, () => this.s.tx(() => {
      const b = this.batchRow(id);
      const rows = this.rowRecords(id);
      const batchReasons = [...this.lotBlockers(b), ...this.projectBlockers(b)];
      const kept = new Map<number, string[]>();
      for (const r of this.lotBlockers(b).length ? [] : rows) {
        const why = this.rowBlockers(b, r, rows);
        if (why.length) kept.set(Number(r.row_index), why);
      }
      const blockers = [...batchReasons, ...(replayed ? [] : [...kept.values()].flat())];
      if (blockers.length) throw new PosError('CONFLICT', 'Ce lot ne peut pas être annulé.', blockers.map((message) => ({ message })));
      let deleted = 0;
      let restored = 0;
      // D-424 : liens créés par le lot, retirés d'abord (ceux déjà retirés à la main sont passés).
      let unlinked = 0;
      for (const linkId of parseJson<ImportLinksWritten | null>(b.links ?? 'null', null)?.createdIds ?? []) {
        if (!this.s.db.get('SELECT 1 FROM links WHERE id = ?', linkId)) continue;
        this.s.links.delete(linkId);
        unlinked++;
      }
      for (const r of rows) {
        if (kept.has(Number(r.row_index))) continue;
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
          restored++;
        }
      }
      // Les résultats de ligne sont figés (déclencheur) : le compte rendu des lignes laissées en l'état est ajouté au motif.
      const keptText = kept.size ? `${plural(kept.size, 'ligne non annulée', 'lignes non annulées')} : élément modifié depuis l’import` : '';
      this.s.db.run('UPDATE import_batches SET reverted_at = ?, reverted_by = ?, revert_reason = ? WHERE id = ?', at, this.s.actor.name, [reason.trim(), keptText].filter(Boolean).join(' — '), id);
      this.s.record({
        projectId: b.project_id,
        entityKind: IMPORT_ENTITY,
        entityId: id,
        action: 'imports.reverted',
        data: {
          ref: 'Import',
          title: b.file_name,
          summary:
            `Import de « ${b.file_name} » annulé : ${plural(deleted, 'élément supprimé', 'éléments supprimés')}, ${plural(restored, 'élément remis à ses valeurs d’avant', 'éléments remis à leurs valeurs d’avant')}${unlinked ? `, ${plural(unlinked, 'lien retiré', 'liens retirés')}` : ''} — motif : « ${reason.trim()} »` +
            (keptText ? ` — ${keptText}` : ''),
          reason: reason.trim(),
        },
        correlationId: id,
      });
    })));
    return this.get(id);
  }

  /**
   * Compte rendu CSV d'un lot. SEC-4A (R1) : le détail est lu par l'appelant, par l'appel filtré (`imports.get` en appel
   * imbriqué : contrôles, garde « lit tout le projet » et filtre des droits ; aucune seconde règle ici), après le
   * contrôle de la destination ; jamais par la lecture interne `get()`.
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
    // Compte partiel (SEC-4) : rapprochement sur les seuls documents lus ; chaque fichier est soit rattaché au document
    // lu de même titre, soit refusé (il créerait un document) avec le même message — titre d'un document caché ≡ titre
    // nouveau. Aucun fichier n'est alors importable : l'assistant ne coche ni n'importe un fichier qui porte un motif.
    // Non partiel (mode individuel, lecteur de tout) : réponse inchangée.
    const account = this.partialAccount(project.id, def);
    // Tranche SEC-2b : un compte qui peut créer des documents (`documents.importFile`, ligne Documents) sans pouvoir
    // enregistrer le lot (`imports.recordDocuments`, ligne Import) créerait les documents avant le refus du lot : aucun
    // fichier ne lui est importable. Décisions à blanc, sans trace. Un compte qui ne peut créer aucun document n'est pas
    // concerné (rien ne serait créé) : réponse inchangée.
    const untraceable = !this.mayWrite('imports.recordDocuments', { projectId: project.id }) && this.mayWrite('documents.importFile', { projectId: project.id, typeKey: type.key });
    const all = this.s.items.list({ projectId: project.id, typeKeys: [type.key] });
    const existing = account.partial ? all.filter((i) => account.reads.row(i)) : all;
    const byTitle = new Map(existing.map((i) => [normalizeLabel(i.title), i]));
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
      else if (account.partial) problem = same ? attachedDocument(same) : PARTIAL_DOCUMENT_REFUSAL;
      else if (untraceable) problem = NO_BATCH_DOCUMENT_REFUSAL;
      return { fileName: name, path, size, extension, title: title.slice(0, 500), match: same ? { itemId: same.id, ref: same.ref, title: same.title } : null, problem, modifiedAt: stat.mtime.toISOString() };
    });
    // S06 (s06-versions) : versions d'un même document proposées parmi les seuls fichiers importables (règle pure du plan
    // d'import) ; rapprochement du titre proposé sur les mêmes documents lus que les fichiers. Un compte partiel ou sans lot
    // n'a aucun fichier importable, donc aucun groupe (rien ne dit qu'un document caché porte ce titre).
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
      // Compte partiel (SEC-4) : aucune ligne « créé » — même refus pour tout document (lu, caché, introuvable, de ce lot
      // ou d'un autre), décidé avant toute lecture de l'objet : rien ne dit que l'objet existe.
      // Non partiel : un objet qu'il ne lit pas (autre projet) donne le refus d'un identifiant introuvable (celui
      // d'`items.get`) ; sa référence n'est jamais rendue.
      const account = this.partialAccount(project.id, def);
      /** S06 : documents créés plus haut dans ce lot, seuls à pouvoir recevoir une version ajoutée (`updated`). */
      const createdHere = new Set<string>();
      const rows: RowRecord[] = p.results.map((r, index) => {
        let item: Item | null = null;
        if (r.outcome === 'created' || r.outcome === 'updated') {
          if (account.partial) throw new PosError('VALIDATION', `Ligne ${index + 1} : ${PARTIAL_DOCUMENT_REFUSAL}`);
          if (!r.itemId) throw new PosError('VALIDATION', `Ligne ${index + 1} : élément créé non indiqué.`);
          item = this.s.items.get(r.itemId);
          if (!account.reads.row(item)) throw new PosError('NOT_FOUND', 'Élément introuvable.', { id: r.itemId });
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
