/**
 * Service des connecteurs (UC-39) : connexions par fichier, analyse sans écriture, application confirmée.
 *
 * - `analyse` lit le fichier et les objets, puis calcule la synchronisation par la logique pure (`core/connectors`) :
 *   aucune écriture, ni en base ni dans le fichier. Une empreinte couvre le fichier lu, les objets (révisions), la
 *   connexion, le dernier état synchronisé et les choix : c'est cette analyse, montrée à un humain, qui s'applique.
 * - `apply` refait l'analyse ; si l'empreinte diffère, refus (CONFLICT). Sinon, une seule transaction : écritures par
 *   les services du noyau (révision optimiste, workflows, contrôles bloquants, `correlationId` = synchronisation),
 *   dernier état synchronisé, trace, événement d'historique, puis **en dernier** le fichier (temporaire puis renommage,
 *   version précédente copiée sous `files/connectors/<connexion>/`). Une erreur annule tout ; l'échec est tracé à part
 *   avec sa cause, et reprendre = relancer l'analyse.
 * - Transport réseau (lot P2, chantier M) : le même fichier d'échange sur un serveur WebDAV (`remote.ts`). Les
 *   transactions SQLite restent synchrones : le fichier distant est lu avant l'analyse ; l'application se fait en deux
 *   temps — un passage à blanc (transaction annulée) calcule le contenu exact à écrire, le fichier distant est écrit
 *   par un PUT conditionnel (ETag), puis la même application est refaite et validée seulement si elle produit le même
 *   contenu ; tout échec après l'écriture distante remet la version précédente en place (sinon la cause est tracée).
 * - Politique d'écriture (RC-01, RC-04) : `run` applique sans confirmation ce que la politique de la connexion
 *   autorise, par le même chemin ; toute opération sensible est rendue à la confirmation (`core/connectors/policy.ts`).
 * - Source d'enregistrements entrante (tranche CF1a, fiche `connecteurs-familles` §2.3 à §2.6) : une connexion de tableur
 *   dont `remote.kind` est un genre de source est lue par son module (`sources/<genre>.ts`) avant l'analyse, en lecture
 *   seule ; le tableau lu passe par le même moteur en mode `incoming` (identifiant distant exact, tous les maîtres « la
 *   source », rien n'est jamais écrit vers la source). L'empreinte de la source est celle de sa forme canonique ; les
 *   champs variables d'une lecture (quota restant, pages) n'entrent pas dans l'empreinte d'application. L'application
 *   relit la source ; son passage à blanc doit rendre « rien à écrire ». Confirmation manuelle seulement (`SOURCE_MANUAL`).
 *
 * US-053 (D-343) : le service est découpé par sous-domaine en couches qui s'héritent, chacune n'appelant que les
 * couches au-dessous d'elle : socle (`service-base.ts`) → réglages d'une connexion (`service-settings.ts`) → ce fichier
 * (analyse sans écriture, application confirmée, écriture vers la feuille ou l'agenda, échecs tracés). Aides sans
 * état : `service-support.ts`.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ConnectorAnalysis, ConnectorPolicyRun, ConnectorSyncDetail, ConnectorSyncRow, SpreadsheetConfig, SyncChoices } from '../../../core/contracts/api/connectors';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError, errorMessages, type ErrorCode } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { buildIcs, buildSheetFile, policyVerdict, serverNotice, sheetText, countRows, itemValue, planCalendar, planSheetSync, writtenDuplicateKeys, settleReferences, settleCreations, explainCreationClashes, columnIndex, predictedItem, type CalendarLinkBase, type PlannedSheetRow, type SheetLink, type TargetValue } from '../../../core/connectors';
import { newId } from '../../../core/domain/ids';
import { SOURCE_CELL_MAX } from '../../../core/connectors/descriptor';
import { findType } from '../../../core/domain/method-model';
import { formatCount } from '../../../core/imports/csv';
import { checksumOf } from '../../util/hash';
import { isWithinDirectory } from '../../util/paths';
import { parseJson } from '../../util/json';
import { requireRev } from '../core/errors';
import { checkEndpoint, hostOf, originOf } from '../../../core/providers/endpoint';
import { remotePut, remoteRestore } from './remote';
import { backupFileName, DEFAULT_SHEET_NAME, encodeExchange, exchangeFormat, readBytes, readExchange, readExchangeBytes, renderWorkbook, truncatedSheetProblem, writeExchange, type ExchangeFile, type ExchangeFormat } from './files';
import type { ServiceWriteTarget } from '../types';
import { plural } from '../../../core/domain/text';
import { meetingHoursOfRow, type MeetingHours, type MeetingHoursColumns } from '../../../core/contracts/api/meetings';
import { type Analysis, type ApplyIo, type ApplyParams, CONNECTOR_SYNC_ENTITY, type ConnectionRow, DeferredFailure, DryRun, EMPTY_COUNTS, INCOMING_MANUAL, type LinkRow, PARTIAL_CREATE_REFUSED, POLICY_WITHOUT_ACCOUNT, type RenderedSheet, RollbackSimulation, SOURCE_MANUAL, type Snapshot, type WriteAccount, calendarSheet, fileNameOf, formulaProblem, incomingCalendar, pathPart, publicRow, readIncomingCalendar, removedRowProblem, sameBytes, verdictCounts } from './service-support';
import { ConnectorSettings } from './service-settings';


export class ConnectorService extends ConnectorSettings {
  async analyseAny(id: string, choices: SyncChoices = {}): Promise<ConnectorAnalysis> {
    const r = this.row(id);
    this.assertUsable(r);
    return this.analyseFull(id, choices, await this.snapshot(r)).public;
  }

  /** Application par politique : rien n'est écrit si une opération est sensible ou hors du périmètre accordé. */
  async run(id: string): Promise<ConnectorPolicyRun> {
    const r = this.row(id);
    this.assertUsable(r);
    if (incomingCalendar(this.config(r))) return { applied: false, reasons: [INCOMING_MANUAL], analysis: this.analyseFull(id, {}).public, sync: null };
    // Source : jamais appliquée par politique (lecture faite pour montrer l'analyse, rien n'est écrit).
    if (this.isSource(r)) return { applied: false, reasons: [SOURCE_MANUAL], analysis: this.analyseFull(id, {}, await this.snapshot(r)).public, sync: null };
    const stored = this.storedPolicy(r);
    const snap = await this.snapshot(r);
    const account = this.policyAccount(stored);
    // S35-c : lecture impossible lors d'une application par politique : inscrite à l'historique (une fois par cause).
    // Seulement si la politique est en vigueur sur le périmètre actuel (sinon rien n'aurait été appliqué de toute façon).
    if (stored?.mode === 'policy' && account && stored.scope === this.scopeOf(r) && snap && 'error' in snap) this.recordReadFailure(r, snap, 'policy');
    const full = this.analyseFull(id, {}, snap, account ?? undefined);
    const analysis = full.public;
    if (stored && !account) return { applied: false, reasons: [POLICY_WITHOUT_ACCOUNT], analysis, sync: null };
    const verdict = policyVerdict(analysis, stored ?? { mode: 'confirm' }, { network: r.transport === 'webdav', scopeCurrent: !!stored && stored.scope === this.scopeOf(r), ...verdictCounts(full) });
    if (!verdict.allowed) {
      // Feuille trop grande pour être réécrite (MC20-M-2) : application par politique refusée, inscrite à l'historique.
      const sheet = full.sheet?.file?.workbook;
      if (stored?.mode === 'policy' && sheet?.blankTail && analysis.problems.includes(truncatedSheetProblem(sheet))) {
        // Un seul refus inscrit par état du fichier (MC21-M-4) : un nouvel appel sur le même fichier ne répète pas la trace.
        const cause = `Synchronisation refusée : ${truncatedSheetProblem(sheet)}`;
        const last = this.lastSync(r.id);
        if (!(last?.outcome === 'failed' && last.error === cause && last.file_before === full.fileSha)) this.recordFailure(full, newId(), cause, null, this.howOf(r, 'policy'));
      }
      return { applied: false, reasons: verdict.reasons, analysis, sync: null };
    }
    const sync = await this.applyAny({ id, fingerprint: analysis.fingerprint }, 'policy');
    return { applied: true, reasons: [], analysis, sync };
  }

  /* ------------------------------------------------------------------------------ Connexions */

  private analyseFull(id: string, choices: SyncChoices, snap?: Snapshot, account?: WriteAccount): Analysis {
    const conn = this.row(id);
    // Règle d'usage refaite à chaque analyse, donc à chaque application (fichier local compris).
    this.assertUsable(conn);
    const writer = account ?? { accountId: this.s.actor.id, accountName: this.s.actor.name };
    const remote = conn.transport === 'webdav';
    if (remote && !snap) throw new PosError('INTERNAL', 'Connexion réseau : le fichier distant doit être lu avant l’analyse.');
    const snapError = snap && 'error' in snap ? snap.error : null;
    const snapBytes = snap && 'bytes' in snap ? snap.bytes : null;
    // Source d'enregistrements (CF1a) : tableau lu par le module de la source, en lecture seule.
    const isSrc = this.isSource(conn);
    const reading = snap && 'source' in snap ? snap.source : null;
    if (conn.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se synchronise plus.');
    const project = this.s.projects.get(conn.project_id);
    const def = this.s.projects.methodOf(project);
    const items = this.s.items.list({ projectId: project.id, includeDeleted: true });
    const links = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id);
    // Source (CF-Ta) : état du coffre jugé à chaque analyse, avant l'examen de la lecture ; une clé n'est tirée que sur une
    // lecture réussie. Hors des sources, ni clé ni empreinte.
    const fingerprint = isSrc ? this.linkFingerprint(conn, links, reading !== null) : undefined;
    const lastApplied = this.lastSync(id, 'applied');
    const first = !lastApplied;
    const cfg = this.config(conn);
    const incoming = incomingCalendar(cfg);
    if (incoming && remote) throw new PosError('VALIDATION', INCOMING_MANUAL);
    const summary = this.summary(conn);
    const fileName = fileNameOf(conn.file_path);
    const writable = project.status === 'active';
    // Contrôle refait à chaque analyse (donc à chaque application) : le dossier a pu changer depuis la création.
    const insideWorkspace = !remote && isWithinDirectory(this.s.info.directory, conn.file_path)
      ? ['Le fichier d’échange se trouve désormais dans le dossier de l’espace (lien ou dossier déplacé) : rien n’est écrit. Choisissez un fichier hors de l’espace.']
      : [];
    let result: Analysis;

    if ('spreadsheet' in cfg || incoming) {
      const config = incoming ? calendarSheet(incoming) : ('spreadsheet' in cfg ? cfg.spreadsheet : null)!;
      const type = findType(def, config.typeKey);
      if (!type) throw new PosError('VALIDATION', `Le type « ${config.typeKey} » n’existe plus dans la méthode du projet.`);
      let file: ExchangeFile | null = null;
      let agenda: ReturnType<typeof readIncomingCalendar> | null = null;
      const problems: string[] = [];
      const format: ExchangeFormat = exchangeFormat(conn.file_path) ?? 'csv';
      if (incoming) {
        try { agenda = readIncomingCalendar(conn.file_path); problems.push(...agenda.problems); }
        catch (e) { problems.push(...errorMessages(e)); }
      } else if (isSrc) {
        if (snapError) problems.push(snapError);
        else if (!reading) throw new PosError('INTERNAL', 'Source d’enregistrements : elle doit être lue avant l’analyse.');
      } else if (format === 'xlsx' && !config.sheet) {
        problems.push('Choisissez la feuille synchronisée du classeur (« Modifier » la connexion) : sans elle, un changement d’ordre des onglets ferait synchroniser une autre feuille.');
      } else {
        try {
          const expected = [config.idColumn, ...config.fields.map((f) => f.column)];
          if (snapError) problems.push(snapError);
          else file = remote ? readExchangeBytes(snapBytes, format, !first, config.sheet, expected) : readExchange(conn.file_path, !first, config.sheet, expected);
        } catch (e) {
          problems.push(...errorMessages(e));
        }
      }
      const plan = planSheetSync({
        def,
        type,
        config,
        ...(incoming ? { mode: 'calendar-incoming' as const, cancelledKeys: new Set(agenda?.table.rows.filter((r) => r.cells[7]?.toUpperCase() === 'CANCELLED').map((r) => r.cells[0]!) ?? []) } : {}),
        ...(isSrc ? { mode: 'incoming' as const } : {}),
        ...(fingerprint ? { fingerprint } : {}),
        table: problems.length ? { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] } : agenda?.table ?? reading?.table ?? file?.table ?? null,
        unreadable: problems.length > 0,
        items,
        links: links.map((l) => ({ itemId: l.item_id!, rowKey: l.row_key ?? '', base: parseJson<SheetLink['base']>(l.base, {}) })),
        // Outil connecté remplacé (D-310 Q9) : un objet encore suivi par une autre connexion active n'est pas rapproché par titre.
        ...(isSrc ? { followedElsewhere: this.followedElsewhere(conn) } : {}),
        projectLinks: this.s.links.list({ projectId: project.id }),
        first,
        choices,
        projectWritable: writable,
        fileName,
        currentPhase: project.currentPhase,
      });
      const allProblems = [...insideWorkspace, ...problems, ...plan.problems];
      const rows = allProblems.length ? [] : plan.rows;
      const warnings = [...plan.warnings];
      if (incoming) warnings.push('Agenda entrant : fichier conservé à l’identique, seuls les champs associés sont repris. Dates civiles, heures et fuseaux restent distincts ; fin de journée entière exclusive. Récurrences refusées. Annulations et disparitions signalées sans supprimer ni modifier l’objet.');
      if (isSrc) warnings.push('Source entrante, en lecture seule : rien n’est jamais écrit dans l’outil ; seuls les champs associés sont repris. Un enregistrement absent de la source est signalé, jamais supprimé.');
      // Cellules des colonnes reliées coupées à la lecture (relecture 2, défaut 7) : signalées, jamais en silence ; une
      // différence au-delà de la coupure ne se voit pas. L'avertissement reste hors de l'empreinte d'application (relecture
      // 3, défaut 2) : seules les données lues y entrent.
      const cutWarning = isSrc && reading && reading.cut > 0 ? `Source : ${plural(reading.cut, 'valeur de plus de', 'valeurs de plus de')} ${formatCount(SOURCE_CELL_MAX)} caractères ${reading.cut > 1 ? 'coupées' : 'coupée'} à la lecture ; une modification au-delà de cette longueur n’est pas vue.` : null;
      if (cutWarning) warnings.push(cutWarning);
      // Décision d'accès des écritures (D3-3, P31-15) : la simulation des écritures du noyau, au nom du compte de
      // l'opération, présente chaque refus sur sa ligne ; une ligne refusée n'est ni appliquée ni réécrite.
      // CF-E1a (R5 borné) : une seule simulation des écritures du noyau (refus d'accès, références obtenues par les
      // créations) ; le contrôle des créations (R5) puis R4 sont calculés ensuite, sans réécrire en base.
      const made = new Map<string, string>();
      const refused = this.refusals(conn, project, type, rows, writer, made);
      let touched = false;
      // Compte partiel (CONN-S2a) : aucune création par un connecteur dans un type que le compte ne lit pas en entier ;
      // le refus précis de la décision d'accès, s'il existe, garde la priorité.
      const partial = rows.some((r) => r.op?.kind === 'create') && this.partialFor(project.id, type.key, writer);
      for (const row of rows) {
        let why = refused.get(row.id);
        if (why) why = `Écriture refusée pour le compte « ${writer.accountName} » : ${why}`;
        else if (partial && row.op?.kind === 'create') {
          made.delete(row.id);
          why = PARTIAL_CREATE_REFUSED;
        }
        if (!why) continue;
        touched = true;
        row.errors.push(why);
        row.status = 'error';
        row.op = null;
        row.fileOp = null;
        row.linkOp = null;
        row.decisionTaken = false;
      }
      const idIdxNow = file?.table && !incoming ? columnIndex(file.table.headers, config.idColumn) : -1;
      if (file?.table && idIdxNow >= 0) {
        const clashes = settleCreations(file.table, idIdxNow, rows, made);
        if (clashes.length) touched = true;
        if (touched) settleReferences(file.table, idIdxNow, rows);
        explainCreationClashes(rows, clashes);
      }
      const counts = touched ? countRows(rows) : plan.counts;
      const decisionsTaken = touched ? rows.filter((r) => r.decisionTaken).length : plan.decisionsTaken;
      // Blocages dus au classeur (cellule calculée) : les lignes restent affichées, pour changer une décision (NOUVEAU-D-3).
      const fileProblems: string[] = [];
      let encodingNote: string | null = null;
      if (file?.workbook?.blankTail && rows.some((r) => r.fileOp)) {
        // Feuille coupée à fin vide (MC20-M-2) : réécriture refusée, présentée dans le plan (lignes affichées).
        fileProblems.push(truncatedSheetProblem(file.workbook));
      } else if (file && rows.some((r) => r.fileOp)) {
        // Réécritures qui ne tiennent pas à une cellule : montrées avant confirmation (C-J-6). Un objet créé est rendu
        // tel que le noyau le créera (valeurs par défaut, statut, phase ; NOUVEAU-J2-2).
        const byId = new Map(items.map((i) => [i.id, i]));
        const preview = this.renderSheet(def, type, config, format, file, rows, items, (r) => {
          if (r.itemId) return byId.get(r.itemId) ?? null;
          return r.op?.kind === 'create' ? predictedItem(def, type, r.op, project.currentPhase, 'X-0') : null;
        });
        encodingNote = preview.note;
        if (preview.note) warnings.push(`Réécriture de l’encodage : ${preview.note}.`);
        // Classeur (EC-30) : une cellule calculée n'est jamais remplacée ; l'analyse bloque avant toute confirmation.
        const sheetName = file.workbook?.sheet ?? '';
        if (preview.blocked.length) fileProblems.push(formulaProblem(sheetName, preview.blocked));
        for (const b of preview.blockedRows) fileProblems.push(removedRowProblem(sheetName, b.line, b.cells));
        if (format === 'xlsx' && preview.cleared.length) {
          warnings.push(
            `Classeur : ${preview.cleared.length === 1 ? `la ligne ${preview.cleared[0]} sera vidée` : `les lignes ${preview.cleared.join(', ')} seront vidées`} entièrement, colonnes non synchronisées comprises, sans décaler les suivantes.`,
          );
        }
        if (preview.tables > 0 && preview.appended > 0) {
          warnings.push('La feuille contient un tableau mis en forme : les lignes ajoutées le suivent sans l’étendre ; étendez-le depuis votre tableur si besoin.');
        }
      }
      const remoteSource = isSrc ? this.remoteOf(conn)?.source : undefined;
      result = {
        conn,
        project,
        def,
        items,
        // Source : empreinte de la forme canonique (identifiant et colonnes reliées), jamais des octets reçus.
        fileSha: agenda?.sha256 ?? reading?.sha256 ?? file?.sha256 ?? null,
        encodingNote,
        cutWarning,
        sheet: {
          type,
          config,
          file,
          rows,
          ...(incoming ? { incomingUids: agenda?.table.rows.map((r) => r.cells[0]!) ?? [], incomingKind: 'calendar' as const } : {}),
          ...(isSrc ? { incomingUids: reading?.table.rows.map((r) => r.cells[0]!) ?? [], incomingKind: 'source' as const } : {}),
          ...(fingerprint ? { fingerprint } : {}),
        },
        public: {
          connection: summary,
          ...(isSrc && reading
            ? { source: { kind: this.remoteOf(conn)!.kind as NonNullable<ConnectorAnalysis['source']>['kind'], descriptor: remoteSource ? { id: remoteSource.descriptor, version: remoteSource.version } : null, pages: reading.pages, records: reading.records, quotaRemaining: reading.quotaRemaining } }
            : {}),
          first,
          file: isSrc
            ? {
                // Forme tabulaire normalisée de la source : adresse de base, libellé du descripteur, forme canonique.
                path: conn.file_path,
                fileName: this.sourceLabel(conn),
                exists: !!reading,
                format: 'csv',
                sheet: null,
                size: reading?.size ?? null,
                sha256: reading?.sha256 ?? null,
                headers: reading?.table.headers ?? [],
                dataRows: reading?.table.rows.length ?? 0,
                changedOutside: false,
              }
            : {
            path: conn.file_path,
            fileName,
            exists: !!(agenda || file),
            format: incoming ? 'ics' : format,
            sheet: format === 'xlsx' ? (file?.workbook?.sheet ?? config.sheet ?? DEFAULT_SHEET_NAME) : null,
            size: agenda?.bytes.length ?? file?.size ?? null,
            sha256: agenda?.sha256 ?? file?.sha256 ?? null,
            headers: agenda?.table.headers ?? file?.table.headers ?? [],
            dataRows: agenda?.table.rows.length ?? file?.table.rows.length ?? 0,
            changedOutside: !!(lastApplied?.file_after && (agenda || file) && lastApplied.file_after !== (agenda?.sha256 ?? file?.sha256)),
          },
          rows: rows.map(publicRow),
          valueChoices: plan.valueChoices,
          counts: allProblems.length ? EMPTY_COUNTS : counts,
          decisionsTaken: allProblems.length ? 0 : decisionsTaken,
          problems: [...allProblems, ...fileProblems],
          warnings,
          // Un problème bloquant n'est jamais présenté comme « rien à synchroniser » (lignes vidées par le blocage).
          nothingToDo:
            allProblems.length === 0 &&
            fileProblems.length === 0 &&
            !first &&
            (!(incoming || isSrc) || rows.every((r) => r.status === 'unchanged')) &&
            rows.every((r) => !r.op && !r.fileOp && (!r.linkOp || r.linkOp.kind === 'set')) &&
            rows.every((r) => r.status === 'unchanged' || r.status === 'signal' || r.status === 'skip') &&
            rows.every((r) => r.kind !== 'matched' || !r.linkOp),
          fingerprint: '',
        },
      };
    } else {
      const config = cfg.calendar;
      if (config.direction === 'incoming') throw new PosError('INTERNAL', 'Configuration entrante sans plan.');
      const problems: string[] = [...insideWorkspace];
      if (!writable) problems.push('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable, la synchronisation est impossible.');
      let bytes: Uint8Array | null = null;
      try {
        if (snapError) problems.push(snapError);
        else bytes = remote ? snapBytes : readBytes(conn.file_path);
      } catch (e) {
        problems.push(...errorMessages(e));
      }
      const fileSha = bytes ? this.stateSha(conn, bytes) : null;
      const previous = new Map(links.map((l) => [l.entry_key, parseJson<CalendarLinkBase>(l.base, { hash: '', sequence: 0, summary: '', date: '' })]));
      const plan = planCalendar({
        def,
        projectId: project.id,
        projectName: project.name,
        config,
        items,
        phases: def.phases.length ? this.s.phases.overview(project.id).phases : [],
        previous,
        // Mandat D-288, heures : heures des réunions (table du module réunions, lue en SQL, sans import inter-modules).
        meetingHours: new Map(
          this.s.db
            .all<MeetingHoursColumns & { meeting_id: string }>('SELECT meeting_id, start_time, end_time, time_zone FROM meeting_details WHERE project_id = ? AND start_time IS NOT NULL', project.id)
            .flatMap((r): [string, MeetingHours][] => {
              const h = meetingHoursOfRow(r);
              return h ? [[r.meeting_id, h]] : [];
            }),
        ),
      });
      const warnings: string[] = [];
      const changedOutside = !!(bytes && (lastApplied ? lastApplied.file_after !== fileSha : true));
      if (changedOutside) {
        warnings.push(
          lastApplied
            ? `Le fichier « ${fileName} » a été modifié hors de Project OS depuis le dernier export : Project OS est maître de l’agenda, il sera remplacé (la version actuelle est conservée dans l’espace).`
            : `Un fichier « ${fileName} » existe déjà à cet emplacement : il sera remplacé par l’agenda (la version actuelle est conservée dans l’espace).`,
        );
      }
      if (bytes && !problems.length) warnings.push(...this.agendaReport(conn, bytes, previous));
      const rows = problems.length ? [] : plan.rows;
      result = {
        conn,
        project,
        def,
        items,
        fileSha,
        calendar: { config, ics: (stamp) => buildIcs({ calendarName: config.calendarName, events: plan.events, stamp }), links: plan.links },
        public: {
          connection: summary,
          first,
          file: { path: conn.file_path, fileName, exists: !!bytes, format: 'ics', sheet: null, size: bytes?.length ?? null, sha256: fileSha, headers: [], dataRows: plan.events.length, changedOutside },
          rows,
          valueChoices: [],
          counts: {
            ...EMPTY_COUNTS,
            toFile: rows.filter((r) => r.status !== 'unchanged').length,
            unchanged: rows.filter((r) => r.status === 'unchanged').length,
          },
          decisionsTaken: 0,
          problems,
          warnings,
          nothingToDo: problems.length === 0 && !!bytes && !changedOutside && rows.every((r) => r.status === 'unchanged'),
          fingerprint: '',
        },
      };
    }
    // Source (CF1a) : rien n'est envoyé ni écrit vers l'outil ; la première lecture est rappelée avant confirmation.
    if (isSrc && result.public.problems.length === 0 && result.public.first) {
      result.public.warnings.unshift(`Première synchronisation avec l’outil ${hostOf(conn.file_path)} : lecture seule, rien n’y est écrit ; les objets lus ne sont créés dans le projet qu’après votre confirmation.`);
    } else if (remote && !isSrc && result.public.problems.length === 0) {
      // Première synchronisation d'une connexion réseau : l'hôte et l'envoi hors du poste sont rappelés avant confirmation (m3).
      const endpoint = checkEndpoint(conn.file_path, this.remoteOf(conn)?.allowInsecure ?? false);
      const notice = serverNotice({
        host: endpoint.host ?? conn.file_path,
        loopback: endpoint.loopback,
        insecure: endpoint.insecure,
        first: result.public.first,
        lastOrigin: lastApplied ? parseJson<{ origin?: string | null }>(lastApplied.details, {}).origin ?? null : null,
        origin: originOf(conn.file_path),
      });
      if (notice) result.public.warnings.unshift(notice);
    }
    // Empreinte d'application : l'analyse montrée, sauf les champs variables d'une lecture de source (quota restant,
    // nombre de pages), qui changent d'une requête à l'autre sans que les données changent (relecture v13, tour 3,
    // défaut 1) ; les enregistrements lus, eux, y entrent (forme canonique, lignes, nombre d'enregistrements). L'avertissement
    // de coupure n'y entre pas non plus (relecture 3, défaut 2) : il décrit la lecture, pas les données appliquées.
    const { fingerprint: _omit, connection: _c, source: readSource, ...shown } = result.public;
    const cutWarning = result.cutWarning ?? null;
    result.public.fingerprint = checksumOf({
      shown: readSource ? { ...shown, warnings: shown.warnings.filter((w) => w !== cutWarning), source: { kind: readSource.kind, descriptor: readSource.descriptor, records: readSource.records } } : shown,
      connection: [conn.id, conn.rev],
      file: result.fileSha,
      revisions: items.map((i) => [i.id, i.rev, i.deletedAt]),
      project: [project.id, project.rev, project.status],
      links: links.map((l) => [l.entry_key, l.base, l.row_key]),
    });
    return result;
  }

  /** Analyse d'une connexion à un fichier local (synchrone) ; une connexion réseau passe par `analyseAny`. */
  analyse(id: string, choices: SyncChoices = {}): ConnectorAnalysis {
    return this.analyseFull(id, choices).public;
  }

  /* -------------------------------------------------------------------------------- Application */

  /** Application confirmée (défaut) ou par politique, quel que soit le transport. */
  async applyAny(p: ApplyParams, mode: 'confirmed' | 'policy' = 'confirmed'): Promise<ConnectorSyncDetail> {
    const conn = this.row(p.id);
    // Avant toute lecture du serveur (la relecture de `applyRemote`) : règle d'usage (tranche CF0).
    this.assertUsable(conn);
    if (conn.transport !== 'webdav') return this.applyCore(p, { mode });
    return this.applyRemote(p, conn, mode);
  }

  /** Application confirmée d'une connexion à un fichier local. */
  apply(p: ApplyParams): ConnectorSyncDetail {
    return this.applyCore(p, { mode: 'confirmed' });
  }

  /**
   * Application distante en deux temps (voir l'en-tête) : passage à blanc, PUT conditionnel, application refaite et
   * comparée ; un échec après le PUT remet la version précédente sur le serveur (ou trace pourquoi c'est impossible).
   */
  private async applyRemote(p: ApplyParams, conn: ConnectionRow, mode: 'confirmed' | 'policy'): Promise<ConnectorSyncDetail> {
    if (this.inFlight.has(conn.id)) throw new PosError('CONFLICT', 'Une synchronisation de cette connexion est déjà en cours : attendez sa fin, puis relancez l’analyse.');
    this.inFlight.add(conn.id);
    try {
      const remote = this.remoteOf(conn)!;
      const secret = this.secretOf(conn);
      const snap = await this.snapshot(conn);
      // S35-c : la lecture de l'outil a échoué au moment d'appliquer : l'échec est inscrit à l'historique, avec sa cause.
      if (snap && 'error' in snap) this.recordReadFailure(conn, snap, mode);
      let dry: DryRun | null = null;
      try {
        this.applyCore(p, { mode, snapshot: snap!, dryRun: true });
      } catch (e) {
        if (!(e instanceof DryRun)) throw e;
        dry = e;
      }
      if (!dry || !snap || 'error' in snap) throw new PosError('INTERNAL', 'Préparation de la synchronisation distante impossible : rien n’a été modifié.');
      // Source (CF1a) : jamais d'écriture vers l'outil ; le passage à blanc doit rendre « rien à écrire ». L'application
      // se fait alors comme pour un fichier local (rien à remettre en état sur le serveur), sur la source relue.
      if ('source' in snap) {
        if (dry.content !== null) throw new PosError('INTERNAL', 'Écriture vers une source refusée : rien n’a été modifié.');
        return this.applyCore(p, { mode, snapshot: snap, expectContent: null, stamp: dry.stamp });
      }
      let writtenEtag: string | null = null;
      if (dry.content) {
        try {
          writtenEtag = await remotePut(remote, secret, dry.content, snap);
        } catch (e) {
          // Rien n'a été écrit sur le serveur ni dans le projet : l'échec est tracé avec sa cause.
          this.recordFailure(dry.analysis, newId(), errorMessages(e).join(' ; '), null, this.howOf(conn, mode), e);
          throw e;
        }
      }
      try {
        return this.applyCore(p, { mode, snapshot: snap, expectContent: dry.content, stamp: dry.stamp, deferFailure: true });
      } catch (e) {
        // Tout échec après le PUT (analyse changée, écriture du noyau refusée…) : remise en état du fichier distant.
        const deferred = e instanceof DeferredFailure ? e : null;
        const error = deferred ? deferred.error : e;
        const analysis = deferred?.analysis ?? dry.analysis;
        const syncId = deferred?.syncId ?? newId();
        const previousCopy = deferred?.previousCopy ?? null;
        const cause = errorMessages(error).join(' ; ');
        const why = dry.content ? await remoteRestore(remote, secret, snap, dry.content, writtenEtag) : null;
        if (!why) {
          if (previousCopy) rmSync(dirname(previousCopy), { recursive: true, force: true });
          this.recordFailure(analysis, syncId, cause, null, this.howOf(conn, mode), error);
          throw PosError.is(error) ? error : new PosError('INTERNAL', `La synchronisation a échoué : ${cause}. Rien n’a été modifié.`);
        }
        const message = `La synchronisation a échoué après l’écriture du fichier distant : ${cause}. Project OS n’a pas été modifié, mais le fichier « ${fileNameOf(conn.file_path)} » ${'bytes' in snap && snap.bytes ? 'a été réécrit' : 'a été créé'} sur le serveur et ${why}${previousCopy ? ` ; la version précédente est conservée dans l’espace : ${this.relativeCopy(previousCopy)}` : ''}.`;
        this.recordFailure(analysis, syncId, message, { fileAfter: this.stateSha(conn, dry.content!), previousCopy: previousCopy ? this.relativeCopy(previousCopy) : null }, this.howOf(conn, mode), error);
        throw new PosError('INTERNAL', message);
      }
    } finally {
      this.inFlight.delete(conn.id);
    }
  }

  private applyCore(p: ApplyParams, io: ApplyIo): ConnectorSyncDetail {
    if (io.mode !== 'confirmed' && incomingCalendar(this.config(this.row(p.id)))) throw new PosError('VALIDATION', INCOMING_MANUAL);
    if (io.mode !== 'confirmed' && this.isSource(this.row(p.id))) throw new PosError('VALIDATION', SOURCE_MANUAL);
    const a = this.analyseFull(p.id, p.choices ?? {}, io.snapshot, this.writeAccount(this.row(p.id), io.mode));
    const pub = a.public;
    if (pub.problems.length) throw new PosError('VALIDATION', 'La synchronisation ne peut pas être appliquée.', pub.problems.map((message) => ({ message })));
    if (pub.fingerprint !== p.fingerprint) {
      throw new PosError('CONFLICT', 'Le fichier, les objets du projet ou la connexion ont changé depuis l’analyse : rien n’a été modifié. Vérifiez la nouvelle analyse puis confirmez à nouveau.');
    }
    const stored = this.storedPolicy(a.conn);
    if (io.mode === 'policy') {
      // Défense en profondeur : la politique est revérifiée sur l'analyse exactement appliquée.
      const verdict = policyVerdict(pub, stored ?? { mode: 'confirm' }, { network: a.conn.transport === 'webdav', scopeCurrent: !!stored && stored.scope === this.scopeOf(a.conn), ...verdictCounts(a) });
      if (!verdict.allowed) throw new PosError('VALIDATION', 'La politique de la connexion n’autorise pas cette synchronisation : confirmez-la après analyse.', verdict.reasons.map((message) => ({ message })));
    } else if (pub.decisionsTaken > 0 && p.confirmDecisionsTaken !== true) {
      throw new PosError('VALIDATION', `${plural(pub.decisionsTaken, 'décision arrive', 'décisions arrivent')} dans un état terminé : cochez la confirmation distincte avant d’appliquer. Rien n’a été modifié.`);
    }
    const remote = a.conn.transport === 'webdav';
    const stamp = io.stamp ?? this.s.now();
    const syncId = newId();
    const decisionConfirmation = pub.decisionsTaken > 0 ? { count: pub.decisionsTaken, confirmedBy: this.s.actor.name, confirmedAt: this.s.now() } : null;
    const backupAbs = join(this.s.info.directory, 'files', 'connectors', a.conn.id, backupFileName(syncId, pathPart(a.conn.file_path)));
    const policyApplied = io.mode === 'policy' && stored ? { configuredBy: stored.configuredBy, configuredAt: stored.configuredAt } : null;
    let written: ReturnType<typeof writeExchange> | null = null;
    let remoteCopy: string | null = null;
    const account = this.writeAccount(a.conn, io.mode);
    try {
      // Écritures au nom du compte de l'opération (D3-3) : un refus imprévu à l'analyse garde son code FORBIDDEN.
      this.s.runServiceOperation({ kind: 'connector', operationId: syncId, ...account }, () => this.s.tx(() => {
        const rows = a.sheet ? this.applySheet(a, syncId) : this.applyCalendar(a, syncId);
        // CF-E1a (R6, contrôle final) : l'application n'écrit jamais une référence déjà portée par une autre ligne du fichier.
        if (a.sheet && !a.sheet.incomingUids) {
          const dup = writtenDuplicateKeys(a.sheet.file?.table ?? null, a.sheet.config, rows as PlannedSheetRow[]);
          if (dup.length) throw new PosError('CONFLICT', `La référence ${dup.join(', ')} figurerait sur plusieurs lignes du fichier après l’application : rien n’a été modifié. Relancez l’analyse.`);
        }
        const counts = pub.counts;
        const pending = rows.reduce((n, r) => n + r.changes.filter((c) => c.direction === 'conflict' && (c.resolution === null || c.resolution === 'ignore')).length, 0);
        // Le fichier, en dernier.
        let fileAfter: string | null = null;
        let previousCopy: string | null = null;
        const rendered = a.sheet && !a.sheet.incomingUids ? this.sheetContent(a, rows as PlannedSheetRow[], new Date(stamp)) : null;
        if (rendered && (rendered.blocked.length || rendered.blockedRows.length)) {
          const sheetName = a.sheet!.file?.workbook?.sheet ?? '';
          throw new PosError('VALIDATION', 'La synchronisation ne peut pas être appliquée.', [
            ...(rendered.blocked.length ? [{ message: formulaProblem(sheetName, rendered.blocked) }] : []),
            ...rendered.blockedRows.map((b) => ({ message: removedRowProblem(sheetName, b.line, b.cells) })),
          ]);
        }
        if (rendered && rendered.note !== (a.encodingNote ?? null)) {
          throw new PosError('CONFLICT', `L’encodage du fichier réécrit diffère de celui annoncé par l’analyse${rendered.note ? ` (${rendered.note})` : ''} : rien n’a été modifié. Relancez l’analyse.`);
        }
        const content = a.sheet ? (rendered?.bytes ?? null) : new TextEncoder().encode(a.calendar!.ics(stamp));
        const toWrite = content !== null && (a.calendar ? !pub.nothingToDo : true) ? content : null;
        // Une source entrante peut changer pendant les écritures du noyau : le dernier contrôle reste dans la transaction.
        if (a.sheet?.incomingKind === 'calendar' && readIncomingCalendar(a.conn.file_path).sha256 !== a.fileSha) throw new PosError('CONFLICT', 'L’agenda a changé pendant la synchronisation : rien n’a été modifié dans le projet.');
        if (io.dryRun) throw new DryRun(toWrite, a, stamp);
        if (toWrite !== null) {
          if (remote) {
            // Le fichier distant a déjà été écrit (PUT conditionnel) : il doit être exactement ce contenu.
            if (!io.expectContent || !sameBytes(toWrite, io.expectContent)) {
              throw new PosError('CONFLICT', 'Le projet a changé pendant l’écriture du fichier distant : rien n’a été modifié dans le projet. Relancez l’analyse.');
            }
            const before = io.snapshot && 'bytes' in io.snapshot ? io.snapshot.bytes : null;
            if (before) {
              mkdirSync(dirname(backupAbs), { recursive: true });
              writeFileSync(backupAbs, before);
              remoteCopy = backupAbs;
              previousCopy = this.relativeCopy(backupAbs);
            }
            fileAfter = this.stateSha(a.conn, toWrite);
          } else {
            written = writeExchange(a.conn.file_path, toWrite, a.fileSha, backupAbs);
            fileAfter = written.sha256;
            previousCopy = written.previousCopy ? this.relativeCopy(written.previousCopy) : null;
          }
        } else if (remote && io.expectContent) {
          throw new PosError('CONFLICT', 'Le projet a changé pendant l’écriture du fichier distant : rien n’a été modifié dans le projet. Relancez l’analyse.');
        }
        this.insertSync({
          id: syncId,
          connection_id: a.conn.id,
          project_id: a.project.id,
          at: this.s.now(),
          by_name: this.s.actor.name,
          outcome: 'applied',
          error: null,
          file_name: a.public.file.fileName,
          file_before: a.fileSha,
          file_after: fileAfter ?? a.fileSha,
          previous_copy: previousCopy,
          counts: JSON.stringify(counts),
          pending_conflicts: pending,
          details: JSON.stringify(
            a.sheet?.incomingKind === 'source'
              ? { rows: this.withheldRows(rows.map(publicRow), a), warnings: pub.warnings, origin: remote ? originOf(a.conn.file_path) : null, valuesWithheld: true }
              : { rows: rows.map(publicRow), warnings: pub.warnings, origin: remote ? originOf(a.conn.file_path) : null },
          ),
          decision_confirmation: decisionConfirmation ? JSON.stringify(decisionConfirmation) : null,
          mode: io.mode,
          policy: policyApplied ? JSON.stringify(policyApplied) : null,
        });
        this.s.record({
          projectId: a.project.id,
          entityKind: CONNECTOR_SYNC_ENTITY,
          entityId: syncId,
          action: 'created',
          data: {
            ref: 'Connecteur',
            title: a.conn.label,
            summary:
              this.summaryText(a, counts, pending) +
              (decisionConfirmation ? ` — dont ${plural(decisionConfirmation.count, 'décision arrivant', 'décisions arrivant')} dans un état terminé, confirmation distincte de ${decisionConfirmation.confirmedBy}` : '') +
              (policyApplied ? ` — appliquée sans confirmation selon la politique configurée par ${policyApplied.configuredBy} le ${policyApplied.configuredAt.slice(0, 10)}` : ''),
            connectionId: a.conn.id,
            counts,
            fileBefore: a.fileSha,
            fileAfter,
            mode: io.mode,
          },
          correlationId: syncId,
        });
      }));
    } catch (e) {
      if (e instanceof DryRun) throw e;
      if (io.deferFailure) throw new DeferredFailure(e, a, syncId, remoteCopy);
      if (remoteCopy) rmSync(dirname(remoteCopy), { recursive: true, force: true });
      // Le fichier n'a été renommé que si tout le reste a réussi ; si la validation de la transaction échoue ensuite,
      // la version précédente est remise en place.
      const w = written as ReturnType<typeof writeExchange> | null;
      const restoreError = w ? w.restore() : null;
      const cause = errorMessages(e).join(' ; ');
      if (w && restoreError) {
        // Le fichier a été réécrit et n'a pas pu être remis en place (NOUVEAU-J2-3) : le dire exactement, et tracer
        // l'empreinte écrite et la copie de la version précédente.
        const message = `La synchronisation a échoué après l’écriture du fichier : ${cause}. Project OS n’a pas été modifié, mais le fichier « ${fileNameOf(a.conn.file_path)} » ${w.previousCopy ? 'a été réécrit' : 'a été créé'} et ${restoreError}.`;
        this.recordFailure(a, syncId, message, { fileAfter: w.sha256, previousCopy: w.previousCopy ? this.relativeCopy(w.previousCopy) : null }, this.howOf(a.conn, io.mode), e);
        throw new PosError('INTERNAL', message);
      }
      this.recordFailure(a, syncId, cause, null, this.howOf(a.conn, io.mode), e);
      if (PosError.is(e)) throw e;
      throw new PosError('INTERNAL', `La synchronisation a échoué : ${cause}. Rien n’a été modifié.`);
    }
    return this.getSync(syncId);
  }

  /** Écritures d'une synchronisation de tableur par les services du noyau. Rend les lignes (objets créés compris). */
  private applySheet(a: Analysis, syncId: string): PlannedSheetRow[] {
    const { conn, sheet } = a;
    const created = new Map<string, Item>();
    for (const row of sheet!.rows) {
      if (!row.op) continue;
      try {
        // S35-a : identifiant de l'enregistrement dans l'outil, gardé dans la provenance d'un élément créé par une source.
        const uid = this.isSource(conn) && sheet!.incomingUids && row.fileIndex !== null ? sheet!.incomingUids[row.fileIndex] : undefined;
        this.writeSheetRow(conn, a.project, sheet!.type, row, syncId, created, uid);
      } catch (e) {
        const where = `${row.line ? `Ligne ${row.line}` : row.ref ?? row.title}${row.ref ? ` (${row.ref})` : ''}`;
        // Un refus de la décision d'accès garde son code (P31-15) : il n'est pas un conflit de données.
        if (PosError.is(e) && e.code === 'FORBIDDEN') throw new PosError('FORBIDDEN', `${where} : ${errorMessages(e).join(' ; ')}. Rien n’a été modifié ; relancez l’analyse.`, e.details);
        throw new PosError('CONFLICT', `${where} : ${errorMessages(e).join(' ; ')}. Rien n’a été modifié ; relancez l’analyse.`);
      }
    }
    // Dernier état synchronisé.
    const itemsNow = new Map(this.s.items.list({ projectId: a.project.id, includeDeleted: true }).map((i) => [i.id, i]));
    for (const row of sheet!.rows) {
      const link = row.linkOp;
      if (!link) continue;
      const item = created.get(row.id) ?? (row.itemId ? itemsNow.get(row.itemId) : undefined);
      if (!item) continue;
      if (link.kind === 'unlink') {
        this.s.db.run('DELETE FROM connector_links WHERE connection_id = ? AND entry_key = ?', conn.id, item.id);
        continue;
      }
      // Base reprise de l'objet : pour une source, en empreinte comme celle du planificateur.
      const fp = sheet!.fingerprint;
      const base: Record<string, TargetValue> =
        link.kind === 'set'
          ? link.base
          : Object.fromEntries(sheet!.config.fields.map((f) => [f.target, fp ? fp(f.target, itemValue(item, f.target)) : itemValue(item, f.target)]));
      const sourceUid = sheet!.incomingUids && row.fileIndex !== null ? sheet!.incomingUids[row.fileIndex] : undefined;
      if (sheet!.incomingUids && !sourceUid) throw new PosError('INTERNAL', 'UID absent du lien entrant : synchronisation annulée.');
      this.s.db.run(
        `INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (connection_id, entry_key) DO UPDATE SET row_key = excluded.row_key, base = excluded.base, sync_id = excluded.sync_id`,
        conn.id,
        sourceUid ?? item.id,
        item.id,
        sourceUid ?? item.ref,
        JSON.stringify(base),
        syncId,
      );
      if (created.has(row.id)) {
        row.itemId = item.id;
        row.ref = item.ref;
      }
    }
    return sheet!.rows;
  }

  /**
   * Le compte qui écrit est-il partiel pour ce type (CONN-S2a) ? Oui s'il ne lit pas sans condition tous les objets de ce
   * type dans le projet. Même critère que `ImportService.partialAccount` (`allOfType` de `imports/reads.ts`), refait ici
   * parce qu'un module n'importe pas un autre (`lint:boundaries`) : décision à blanc `items.get` au nom du compte qui
   * écrit (celui de la politique pour une application par politique), sans trace ; décision qui échoue : partiel.
   * Mode individuel (aucune décision installée) : tout est lu.
   */
  private partialFor(projectId: string, typeKey: string, account: WriteAccount): boolean {
    const operation = { kind: 'connector' as const, operationId: newId(), ...account };
    const ask = (target: ServiceWriteTarget) => this.s.checkServiceWrite({ operation, action: 'update', method: 'items.get', target }).allowed;
    try {
      return !(ask({ projectId }) || ask({ projectId, typeKey }));
    } catch {
      return true;
    }
  }

  /** Écritures du noyau d'une ligne (création, mise à jour, transitions, suppression). */
  private writeSheetRow(conn: ConnectionRow, project: Project, type: ObjectTypeDef, row: PlannedSheetRow, syncId: string, created: Map<string, Item>, externalKey?: string): void {
    const op = row.op!;
    const label = conn.label;
    const fileName = fileNameOf(conn.file_path);
    if (op.kind === 'create') {
      let item = this.s.items.create({
        projectId: project.id,
        typeKey: type.key,
        title: op.title,
        fields: op.fields,
        ...(op.phase !== undefined ? { phase: op.phase } : {}),
        // S35-a : outil nommé dans la provenance (libellé du descripteur d'une source, sinon nom de la connexion).
        origin: { kind: 'connector', connectionId: conn.id, syncId, sourceLabel: `connexion « ${label} », ${op.sourceLabel}`, tool: this.isSource(conn) ? this.sourceLabel(conn) : label, ...(externalKey ? { externalKey } : {}) },
        correlationId: syncId,
      });
      for (const to of op.path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Synchronisation confirmée de « ${label} » : statut repris de « ${fileName} »`, correlationId: syncId });
      created.set(row.id, item);
    } else if (op.kind === 'update') {
      let item = this.s.items.get(op.itemId);
      if (op.title !== undefined || Object.keys(op.fields).length || op.phase !== undefined) {
        item = this.s.items.update({
          id: item.id,
          rev: op.rev,
          correlationId: syncId,
          ...(op.title !== undefined ? { title: op.title } : {}),
          ...(Object.keys(op.fields).length ? { fields: op.fields } : {}),
          ...(op.phase !== undefined ? { phase: op.phase } : {}),
        });
      } else requireRev(item.rev, op.rev);
      for (const to of op.path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Synchronisation confirmée de « ${label} » : statut repris de « ${fileName} »`, correlationId: syncId });
    } else {
      this.s.items.delete({ id: op.itemId, rev: op.rev, correlationId: syncId });
    }
  }

  /**
   * Simulation des écritures d'une synchronisation, au nom du compte de l'opération, dans une transaction annulée
   * (P31-15) : un point de reprise isole chaque ligne ; seuls les refus de la décision d'accès (`FORBIDDEN`) sont
   * rendus (les autres erreurs restent celles de l'application). Sans décision installée (mode individuel), aucun refus.
   */
  private refusals(conn: ConnectionRow, project: Project, type: ObjectTypeDef, rows: PlannedSheetRow[], account: WriteAccount, made?: Map<string, string>): Map<string, string> {
    const out = new Map<string, string>();
    if (!rows.some((r) => r.op) || this.s.db.inTransaction) return out;
    const syncId = newId();
    try {
      this.s.runServiceOperation({ kind: 'connector', operationId: syncId, ...account }, () =>
        this.s.tx(() => {
          const created = new Map<string, Item>();
          for (const row of rows) {
            if (!row.op) continue;
            this.s.db.exec('SAVEPOINT connector_row');
            try {
              this.writeSheetRow(conn, project, type, row, syncId, created);
              this.s.db.exec('RELEASE connector_row');
              // CF-E1a (R5) : référence obtenue par la création, dans l'ordre d'application.
              const it = row.op.kind === 'create' ? created.get(row.id) : undefined;
              if (made && it) made.set(row.id, it.ref);
            } catch (e) {
              this.s.db.exec('ROLLBACK TO connector_row');
              this.s.db.exec('RELEASE connector_row');
              if (PosError.is(e) && e.code === 'FORBIDDEN') out.set(row.id, errorMessages(e).join(' ; '));
            }
          }
          throw new RollbackSimulation();
        }),
      );
    } catch (e) {
      if (!(e instanceof RollbackSimulation)) throw e;
    }
    return out;
  }

  /** Octets du tableur après application, `null` si le fichier ne change pas. */
  private sheetContent(a: Analysis, rows: PlannedSheetRow[], mtime: Date): RenderedSheet | null {
    const { sheet } = a;
    if (!rows.some((r) => r.fileOp) && sheet!.file) return null;
    const items = this.s.items.list({ projectId: a.project.id, includeDeleted: true });
    const byId = new Map(items.map((i) => [i.id, i]));
    const format = exchangeFormat(a.conn.file_path) ?? 'csv';
    return this.renderSheet(a.def, sheet!.type, sheet!.config, format, sheet!.file, rows, items, (r) => (r.itemId ? byId.get(r.itemId) ?? null : null), mtime);
  }

  /**
   * Rendu du tableur. CSV : séparateur, fins de ligne, encodage et BOM d'origine conservés (nouveau fichier : `;`,
   * CRLF, UTF-8 avec BOM). Classeur XLSX (EC-30) : seules les cellules synchronisées de la feuille changent, le reste du
   * classeur est repris (nouveau fichier : classeur d'une feuille) ; `blocked` : cellules à formule qui devaient changer.
   */
  private renderSheet(
    def: MethodDefinition,
    type: ObjectTypeDef,
    config: SpreadsheetConfig,
    format: ExchangeFormat,
    file: ExchangeFile | null,
    rows: PlannedSheetRow[],
    items: Item[],
    itemFor: (r: PlannedSheetRow) => Item | null,
    mtime: Date = new Date(),
  ): RenderedSheet {
    const out = buildSheetFile({ table: file?.table ?? null, config, ctx: { def, type, items, valueMappings: config.valueMappings }, rows, itemFor, eol: file?.eol ?? '\r\n' });
    if (format === 'xlsx') {
      // Lignes vidées : seulement celles retirées sur choix explicite (NOUVEAU-D-4).
      const removed = rows.filter((r) => r.fileOp?.kind === 'remove' && r.fileIndex !== null).map((r) => file!.table.rows[r.fileIndex!]!.line);
      const w = renderWorkbook(file, out.parts, config.sheet ?? DEFAULT_SHEET_NAME, removed, mtime);
      return { bytes: w.bytes, converted: false, note: null, blocked: w.blocked, blockedRows: w.blockedRows, cleared: w.cleared, tables: w.tables, appended: w.appended };
    }
    return { ...encodeExchange(sheetText(out.parts, file?.delimiter ?? ';'), file), blocked: [], blockedRows: [], cleared: [], tables: 0, appended: 0 };
  }

  private applyCalendar(a: Analysis, syncId: string): ConnectorSyncRow[] {
    const { conn, calendar } = a;
    this.s.db.run('DELETE FROM connector_links WHERE connection_id = ?', conn.id);
    for (const [uid, link] of calendar!.links) {
      const { itemId, ...base } = link;
      this.s.db.run(
        'INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)',
        conn.id,
        uid,
        itemId,
        uid,
        JSON.stringify(base),
        syncId,
      );
    }
    return a.public.rows;
  }

  /**
   * Lecture de l'outil impossible au moment d'appliquer (S35-c) : échec inscrit avec sa cause, rien n'est modifié. Une même
   * cause répétée sans succès entre deux (application par politique relancée) n'est inscrite qu'une fois.
   */
  private recordReadFailure(conn: ConnectionRow, read: { error: string; code?: string }, mode: 'confirmed' | 'policy'): void {
    const error = read.error;
    const last = this.lastSync(conn.id);
    if (mode === 'policy' && last?.outcome === 'failed' && last.error === error) return;
    let analysis: Analysis;
    try {
      analysis = this.analyseFull(conn.id, {}, { error });
    } catch {
      return; // connexion retirée ou projet illisible : le refus est rendu par l'application elle-même
    }
    this.recordFailure(analysis, newId(), error, null, this.howOf(conn, mode), read.code ? new PosError(read.code as ErrorCode, error) : undefined);
  }
}
