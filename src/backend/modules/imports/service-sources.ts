/**
 * Imports — lecture des sources (classeur, texte, base Access, projet MS Project) et analyse simulée sans écriture (US-053).
 */
import { statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { parseTrelloText } from '../../../core/imports/board-trello';
import type { ImportDelimiter, ImportLinksSummary, ImportPreview, ImportSettings, ImportSource, ImportTarget } from '../../../core/contracts/api/imports';
import { IMPORT_APPLY_LIMITS, IMPORT_LINK_DETAILS_MAX, IMPORT_MAX_BYTES, IMPORT_MAX_LINKS, IMPORT_MAX_ROWS, IMPORT_MAX_XLSX_PART_BYTES } from '../../../core/contracts/api/imports';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { readCsvCell } from '../../../core/domain/csv';
import { toIsoDate } from '../../../core/domain/dates';
import { assignHierarchy, buildPlan, countStatuses, dateStyles, decodeBytes, hasNulBytes, type DecodedText, detectDelimiter, isBlankRecord, parseCsv, readSheet, sharedStrings, tableFromRecords, toPreviewRow, workbookSheets, type CsvParseResult, type CsvTable, type PlanInput, type PlannedRow } from '../../../core/imports';
import { ZipReader } from '../../util/zip';
import { checksumOf, sha256 } from '../../util/hash';
import { icsTable } from '../../../core/imports/ics';
import { isMpx, parseMpx, PLANNING_LIMITS } from '../../../core/imports/mpx';
import { followsThatDay, mpxMarks } from '../../../core/imports/planning-marks';
import { mpxPeople, nameKey } from '../../../core/imports/several-people';
import { MPX_NO_PREDECESSORS, mpxTaskLinks, planImportLinks, workTimeOf } from '../../../core/imports/planning-links';
import { type ImportLinksParams, pushDetail, writeImportLinks } from './links';
import { isMspdi, mspdiResourceTable, mspdiTaskTable, parseMspdi } from '../../../core/imports/mspdi';
import { readAccess } from './access';
import { readOdb } from './odb';
import { typedCellDisplay, typedMappingDiagnostics, typedTableToCsv } from '../../../core/imports/typed-table';
import { readBoundedFile } from '../../util/bounded-file';
import { officePassword, passwordRefusal } from '../../util/file-password';
import { parseVCards, vcardTable } from '../../../core/imports/vcard';
import { mppResourceTable, mppTaskTable, type MppResult } from '../../../core/imports/mpp';
import { readMpp } from './mpp';
import { type Analysis, CSV_MAX_RECORDS, type PreparedDatabase, RollbackSignal, fr, isLeftover, referenceRowsOf, withLeftoverNotice } from './service-support';
import { ImportServiceBase } from './service-base';
import { listedNames, peopleNames } from '../core/person-names';

/** Couche de la lecture et de l'analyse du service des imports (voir `service.ts`). */
export abstract class ImportSources extends ImportServiceBase {
  /*
   * IMP-MPP (D-253) : planning `.mpp` lu par le lecteur facultatif (processus Java séparé) AVANT l'analyse synchrone.
   * La lecture est rangée sous l'objet de paramètres de l'appel (`preview`, `execute`), puis désignée par `currentMpp`
   * au début de `analyse` (synchrone : aucun autre appel ne s'intercale) ; `readSource` et `loadTable` la reprennent,
   * de sorte que l'empreinte porte sur les octets mêmes que le lecteur a lus.
   */
  protected readonly mppReads = new WeakMap<object, { content: Uint8Array; size: number; result: MppResult }>();
  protected currentMpp: { content: Uint8Array; size: number; result: MppResult } | undefined;

  protected async prepareMpp(p: { sourcePath: string }): Promise<void> {
    this.currentMpp = undefined;
    const source = this.readSource(p.sourcePath);
    // Une ligne de plus que la limite d'un import : le dépassement est refusé avec le message commun.
    const { result, leftover, replacement } = await readMpp(source.content, IMPORT_MAX_ROWS + 1);
    if (leftover) console.error(`[imports] ${leftover}`);
    // MPXJ déposé par la personne (D-341) : chaque lecture qui l'emploie est notée au journal technique.
    if (replacement) console.error(`[imports] lecteur .mpp : MPXJ de remplacement du poste employé (mpxj.jar, sha256 ${replacement}).`);
    this.mppReads.set(p, { ...source, result });
  }

  /** Table d'un planning `.mpp` déjà lu (`prepareMpp`) : tâches ou ressources, au format du tableau CSV. */
  protected loadMppTable(settings: ImportSettings): ReturnType<ImportSources['loadTable']> {
    const mpp = this.currentMpp;
    if (!mpp) throw new PosError('UNSUPPORTED', 'Le planning .mpp n’a pas été lu par le lecteur facultatif ; relancez l’aperçu.');
    const TABLES = ['Tâches', 'Ressources'];
    const sheet = settings.sheet ?? 'Tâches';
    const problems: string[] = [];
    if (!TABLES.includes(sheet)) problems.push(`Table inconnue : « ${sheet} » (tables : ${TABLES.join(', ')}).`);
    if (settings.delimiter && settings.delimiter !== 'auto') problems.push('Le choix d’un séparateur ne s’applique qu’à un fichier CSV.');
    // Format déclaré : `mspdi` en attendant la valeur `mpp` du contrat `ImportSource.format` (demande au coordinateur
    // IMP-MPP-1) ; le nom du fichier source garde son extension `.mpp`.
    const base = { format: 'mspdi' as const, encoding: null, encodingDetected: false, bom: false, delimiter: null, delimiterDetected: false, sheets: TABLES, sheet };
    const limits = { ...PLANNING_LIMITS, maxRows: IMPORT_MAX_ROWS + 1 };
    const table = sheet === 'Ressources' ? mppResourceTable(mpp.result) : mppTaskTable(mpp.result, limits);
    const more = sheet === 'Ressources' ? mpp.result.more.resources : mpp.result.more.tasks;
    if (table.rows.length > IMPORT_MAX_ROWS || more) {
      return {
        refused: true,
        table: { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] },
        problems: [`Ce fichier contient plus de ${fr(IMPORT_MAX_ROWS)} lignes dans la table « ${sheet} » : la limite est de ${fr(IMPORT_MAX_ROWS)} par import (lecture arrêtée après ${fr(table.rows.length)} lignes).`],
        source: base,
      };
    }
    if (table.rows.length === 0) problems.push(sheet === 'Ressources' ? 'Aucune ressource dans ce planning .mpp.' : 'Aucune tâche dans ce planning .mpp.');
    return { table, problems, source: base };
  }

  protected async prepareDatabase(p: { sourcePath: string; settings?: ImportSettings | undefined }): Promise<PreparedDatabase | undefined> {
    const ext = extname(p.sourcePath).toLowerCase();
    if (ext === '.mpp') { await this.prepareMpp(p); return undefined; } // IMP-MPP
    if (ext !== '.mdb' && ext !== '.accdb' && ext !== '.odb') return undefined;
    const source = this.readSource(p.sourcePath);
    const read: PreparedDatabase = ext === '.odb'
      ? { ...source, kind: 'odb', leftover: [], ...await readOdb(source.content, p.settings ?? {}) }
      : { ...source, kind: 'access', leftover: [], ...await readAccess(source.content, ext, p.settings ?? {}) };
    // Un dossier de travail resté n'est pas une caractéristique de la base : l'aperçu et l'exécution relisent chacun la
    // base dans leur propre dossier, et un retrait impossible à une seule des deux étapes ne doit pas changer l'empreinte
    // (relecture du correctif cleanup-readonly : refus CONFLICT pour une raison fausse, reproduit par app.call).
    read.leftover = read.result.diagnostics.filter(isLeftover);
    read.result.diagnostics = read.result.diagnostics.filter((d) => !isLeftover(d));
    try {
      this.checkActive();
    } catch (e) {
      throw withLeftoverNotice(e, read.leftover);
    }
    return read;
  }

  /* ------------------------------------------------------------------------------ Analyse */

  protected readSource(sourcePath: string): { content: Uint8Array; size: number } {
    let size: number;
    try {
      const st = statSync(sourcePath);
      if (!st.isFile()) throw new Error('not a file');
      size = st.size;
    } catch {
      throw new PosError('NOT_FOUND', `Fichier introuvable ou illisible : ${sourcePath}`);
    }
    if (size > IMPORT_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${IMPORT_MAX_BYTES / 1024 / 1024} Mo pour un import.`);
    const ext = extname(sourcePath).toLowerCase();
    if (ext === '.xls' || ext === '.ods' || ext === '.xlsm' || ext === '.xlsb') {
      throw new PosError('UNSUPPORTED', 'Ce format de classeur n’est pas lu directement : enregistrez la feuille au format XLSX ou CSV depuis votre tableur, puis importez ce fichier.');
    }
    // IMP-MPP (D-253) : .mpp lu par le lecteur facultatif ; octets bornés, puis ceux de la lecture préparée pendant
    // l'analyse (`currentMpp`). Composant absent : refus clair de `readMpp`, avec la conduite (XML de projet ou MPX).
    if (ext === '.mpp') {
      if (this.currentMpp) return { content: this.currentMpp.content, size: this.currentMpp.size };
      const content = readBoundedFile(sourcePath, IMPORT_MAX_BYTES, 'Le fichier .mpp');
      return { content, size: content.byteLength };
    }
    if (ext === '.mdb' || ext === '.accdb' || ext === '.odb') {
      const content = readBoundedFile(sourcePath, IMPORT_MAX_BYTES, ext === '.odb' ? 'Le fichier ODB' : 'Le fichier Access');
      return { content, size: content.byteLength };
    }
    const content = new Uint8Array(readBoundedFile(sourcePath, IMPORT_MAX_BYTES));
    return { content, size: content.byteLength };
  }

  /** Tableau lu dans le fichier : CSV (encodage et séparateur) ou feuille simple d'un classeur XLSX. */
  protected loadTable(
    sourcePath: string,
    content: Uint8Array,
    settings: ImportSettings,
  ): { table: CsvTable; problems: string[]; refused?: boolean; source: Omit<ImportSource, 'fileName' | 'size' | 'sha256' | 'headerLine' | 'dataRows' | 'emptyLines'> } {
    if (extname(sourcePath).toLowerCase() === '.mpp') return this.loadMppTable(settings); // IMP-MPP
    const isZip = content.length >= 4 && content[0] === 0x50 && content[1] === 0x4b && content[2] === 0x03 && content[3] === 0x04;
    if (extname(sourcePath).toLowerCase() === '.xlsx' || isZip) return this.loadWorkbook(sourcePath, settings);
    const decoded = decodeBytes(content, settings.encoding ?? 'auto');
    // Octets nuls hors UTF-16 reconnu (motif ambigu, encodage imposé, fichier binaire) : refus avant toute lecture, sans
    // encodage « détecté » ni lignes affichées qui contrediraient le refus (QA-01, QA-02, QA-05).
    if (!decoded.encoding.startsWith('utf-16') && hasNulBytes(content)) {
      return {
        refused: true,
        table: { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] },
        problems: [
          // Détail technique : octets nuls, texte UTF-16 non reconnu avec certitude ou fichier qui n’est pas du texte.
          'Ce fichier ne peut pas être lu : son contenu ne ressemble pas à du texte ordinaire (peut-être un autre format de fichier). Il n’est pas importé. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 ».',
        ],
        source: { format: 'csv', encoding: null, encodingDetected: false, bom: false, delimiter: null, delimiterDetected: false, sheets: [], sheet: null },
      };
    }
    const special = this.loadSpecialText(sourcePath, decoded, settings);
    if (special) return special;
    const detected = settings.delimiter && settings.delimiter !== 'auto' ? null : detectDelimiter(decoded.text);
    const delimiter: ImportDelimiter = detected ? detected.delimiter : (settings.delimiter as ImportDelimiter);
    const problems: string[] = [];
    if (decoded.text.includes('\uFFFD')) problems.push('Des caractères sont illisibles avec l’encodage choisi (UTF-8) : essayez « Windows-1252 ».');
    if (settings.sheet) problems.push('Le choix d’une feuille ne s’applique qu’à un classeur XLSX.');
    // EC-58, MC17-EC58-1 : lecture bornée, refus avant le plan et l'aperçu (comme MPX et XML de projet).
    // MC18-R-6 : borne de lignes contrôlée sur les enregistrements lus, avant la borne de cellules de `tableFromRecords`.
    const read = parseCsv(decoded.text, delimiter, { maxRecords: CSV_MAX_RECORDS });
    // MC19-R-1, MC20-R-1 : lecture arrêtée, mais le reste du texte n'a aucune valeur selon les règles de `parseCsv`
    // (`blankTail` : fins de ligne et guillemets comme la lecture) : fichier complet, comme une feuille à fin vide.
    const parsed: CsvParseResult = read.truncated && read.blankTail ? { records: read.records, issues: read.issues } : read;
    const tooLong = this.tooManyRows(parsed, 'Le fichier', 'du fichier', 'Retirez les lignes vides du fichier ou découpez-le.');
    if (tooLong) return { ...tooLong, source: { format: 'csv', encoding: decoded.encoding, encodingDetected: decoded.detected, bom: decoded.bom, delimiter, delimiterDetected: !!detected, sheets: [], sheet: null } };
    // Fichier exporté par Project OS : l'apostrophe posée devant « = », « + », « - » ou « @ » n'est pas dans la valeur (D-656).
    for (const r of parsed.records) r.cells = r.cells.map(readCsvCell);
    const table: CsvTable = { ...tableFromRecords(parsed), typedAsText: true };
    return {
      table,
      problems,
      source: {
        format: 'csv',
        encoding: decoded.encoding,
        encodingDetected: decoded.detected,
        bom: decoded.bom,
        delimiter,
        delimiterDetected: !!detected,
        sheets: [],
        sheet: null,
      },
    };
  }

  /**
   * Contacts vCard, planification MPX et XML de projet MSPDI (lot R6, EC-45) : lectures communes
   * (`core/imports/{vcard,mpx,mspdi}.ts`) rendues au format du tableau CSV (mêmes correspondances, contrôles et plan).
   * Reconnus à l'extension ou au contenu ; `null` pour un texte délimité ordinaire.
   */
  protected loadSpecialText(sourcePath: string, decoded: DecodedText, settings: ImportSettings): ReturnType<ImportSources['loadTable']> | null {
    const ext = extname(sourcePath).toLowerCase();
    const text = decoded.text;
    const head = text.slice(0, 4096).trimStart();
    const format: 'vcf' | 'mpx' | 'mspdi' | 'ics' | null =
      ext === '.ics' || /^BEGIN:VCALENDAR/i.test(head) ? 'ics' : ext === '.vcf' || ext === '.vcard' || /^BEGIN:VCARD/i.test(head) ? 'vcf' : ext === '.mpx' || isMpx(text) ? 'mpx' : isMspdi(text) ? 'mspdi' : null;
    if (!format) {
      // MC-13 : un JSON lu comme un tableur donnait un tableau vide, sans un mot.
      if (parseTrelloText(text)) {
        throw new PosError('VALIDATION', 'Ce fichier est un tableau Trello entier : il se reprend avec « Reprendre un tableau Planner ou Trello », avec ses colonnes, étiquettes, cases, personnes et commentaires.', { board: 'trello' });
      }
      if (ext === '.json') throw new PosError('VALIDATION', 'Ce fichier JSON ne peut pas être importé ici. Seul l’export JSON d’un tableau Trello se reprend ; pour un autre outil, exportez en CSV ou en classeur Excel.');
      return null;
    }
    const problems: string[] = [];
    if (decoded.text.includes('\uFFFD')) problems.push('Des caractères sont illisibles avec l’encodage choisi (UTF-8) : essayez « Windows-1252 ».');
    if (settings.delimiter && settings.delimiter !== 'auto') problems.push('Le choix d’un séparateur ne s’applique qu’à un fichier CSV.');
    const base = { encoding: decoded.encoding, encodingDetected: decoded.detected, bom: decoded.bom, delimiter: null, delimiterDetected: false };
    if (format === 'ics') {
      if (settings.sheet) problems.push('Le choix d’une table ne s’applique pas à un agenda iCalendar.');
      const parsed = icsTable(text);
      problems.push(...parsed.problems);
      if (parsed.table.rows.length === 0) problems.push('Aucun événement lisible dans cet agenda iCalendar.');
      return { table: parsed.table, problems, source: { format, ...base, sheets: [], sheet: null } };
    }
    if (format === 'vcf') {
      if (settings.sheet) problems.push('Le choix d’une table ne s’applique pas à un fichier de contacts.');
      const table = vcardTable(parseVCards(text));
      if (table.rows.length === 0) problems.push('Aucune fiche de contact (BEGIN:VCARD … END:VCARD) dans ce fichier.');
      return { table, problems, source: { format, ...base, sheets: [], sheet: null } };
    }
    const TABLES = ['Tâches', 'Ressources'];
    const sheet = settings.sheet ?? 'Tâches';
    if (!TABLES.includes(sheet)) problems.push(`Table inconnue : « ${sheet} » (tables : ${TABLES.join(', ')}).`);
    let table: CsvTable;
    // Lecture bornée (MC14-R-1) : au plus une ligne de plus que la limite d'un import, jamais toute la table.
    const limits = { ...PLANNING_LIMITS, maxRows: IMPORT_MAX_ROWS + 1 };
    if (format === 'mpx') {
      const project = parseMpx(text, limits);
      table = sheet === 'Ressources' ? project.resources.table : project.tasks.table;
      // D-424 : identifiants et prédécesseurs des tâches (champs 90 et 70), à côté de la colonne de texte.
      // Heures et minutes de décalage converties avec les heures par jour et par semaine du fichier (enregistrement 11 ; 8 h et 40 h sinon).
      const work = workTimeOf(project.hoursPerDay === undefined ? null : project.hoursPerDay * 60, project.hoursPerWeek === undefined ? null : project.hoursPerWeek * 60);
      const read = sheet === 'Ressources' ? undefined : mpxTaskLinks(project.tasks, work);
      // Sans colonne de prédécesseurs (champ 70) : bilan « 0 lien » qui le dit, plutôt qu'aucun bilan.
      const planningLinks = sheet === 'Ressources' ? undefined : (read ?? table.rows.map(() => ({ key: '', predecessors: [] })));
      table = { ...table, issues: project.issues, ...(planningLinks ? { planningLinks } : {}), ...(sheet !== 'Ressources' && !read ? { planningLinksNote: MPX_NO_PREDECESSORS } : {}) };
      const planningMarks = sheet === 'Ressources' ? undefined : mpxMarks(project.tasks);
      if (planningMarks?.some(Boolean)) table = { ...table, planningMarks };
      const planningPeople = sheet === 'Ressources' ? undefined : mpxPeople(project.tasks, project.resources);
      if (planningPeople) table = { ...table, planningPeople };
      if (table.headers.length === 0) problems.push(project.issues[0]?.message ?? 'Aucune table lisible dans ce fichier MPX.');
    } else {
      const project = parseMspdi(text, limits);
      table = sheet === 'Ressources' ? mspdiResourceTable(project) : mspdiTaskTable(project, limits);
      const fatal = project.issues.find((i) => i.line === 0);
      if (fatal) {
        problems.push(fatal.message);
        // Message fatal repris une seule fois (revue MC11-R-5).
        table = { ...table, issues: table.issues.filter((i) => i !== fatal) };
      }
    }
    if (table.rows.length > IMPORT_MAX_ROWS) {
      return {
        refused: true,
        table: { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] },
        problems: [`Ce fichier contient plus de ${fr(IMPORT_MAX_ROWS)} lignes dans la table « ${sheet} » : la limite est de ${fr(IMPORT_MAX_ROWS)} par import (lecture arrêtée après ${fr(table.rows.length)} lignes).`],
        source: { format, ...base, sheets: TABLES, sheet },
      };
    }
    return { table, problems, source: { format, ...base, sheets: TABLES, sheet } };
  }

  protected loadWorkbook(sourcePath: string, settings: ImportSettings): ReturnType<ImportSources['loadTable']> {
    const unreadable = (detail: string) => new PosError('VALIDATION', 'Ce fichier n’est pas un classeur XLSX lisible (archive endommagée, protégée par mot de passe ou d’un autre format).', { detail });
    let zip: ZipReader;
    try {
      zip = ZipReader.open(sourcePath);
    } catch (e) {
      if (officePassword(sourcePath)) throw passwordRefusal(sourcePath);
      throw unreadable(e instanceof Error ? e.message : String(e));
    }
    try {
      const part = (name: string, optional = false): string | null => {
        const entry = zip.find(name);
        if (!entry) {
          if (optional) return null;
          throw unreadable(`partie absente : ${name}`);
        }
        if (entry.size > IMPORT_MAX_XLSX_PART_BYTES) throw new PosError('VALIDATION', `La feuille est trop volumineuse pour être importée (${name}).`);
        try {
          return new TextDecoder('utf-8').decode(zip.read(entry));
        } catch (e) {
          throw unreadable(e instanceof Error ? e.message : String(e));
        }
      };
      const settingsProblems: string[] = [];
      if (settings.encoding && settings.encoding !== 'auto') settingsProblems.push('L’encodage ne s’applique qu’à un fichier CSV.');
      if (settings.delimiter && settings.delimiter !== 'auto') settingsProblems.push('Le séparateur ne s’applique qu’à un fichier CSV.');
      try {
        const { sheets, date1904 } = workbookSheets(part('xl/workbook.xml')!, part('xl/_rels/workbook.xml.rels')!);
        if (sheets.length === 0) throw unreadable('aucune feuille');
        const chosen = settings.sheet ? sheets.find((x) => x.name === settings.sheet) : sheets[0];
        if (!chosen) settingsProblems.push(`La feuille « ${settings.sheet} » n’existe pas dans ce classeur.`);
        const sheet = chosen ?? sheets[0]!;
        const strings = part('xl/sharedStrings.xml', true);
        const styles = part('xl/styles.xml', true);
        // EC-58, MC18-R-1 : même borne que le CSV, la feuille est coupée avant son analyse (`maxRows`, `truncated`).
        const read = readSheet(part(sheet.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904, {
          maxRows: CSV_MAX_RECORDS,
        });
        // MC19-R-1 : coupe suivie seulement de lignes sans valeur (mise en forme sous le tableau) : feuille complète.
        const parsed: CsvParseResult = read.truncated && read.blankTail ? { records: read.records, issues: read.issues } : read;
        const sheetSource = { format: 'xlsx' as const, encoding: null, encodingDetected: false, bom: false, delimiter: null, delimiterDetected: false, sheets: sheets.map((x) => x.name), sheet: sheet.name };
        const tooLong = this.tooManyRows(parsed, `La feuille « ${sheet.name} »`, 'de la feuille', 'Retirez la mise en forme ou les formules sous le tableau, ou copiez le tableau dans un nouveau classeur.');
        if (tooLong) return { ...tooLong, source: sheetSource };
        return { table: tableFromRecords(parsed), problems: settingsProblems, source: sheetSource };
      } catch (e) {
        if (PosError.is(e)) throw e;
        throw unreadable(e instanceof Error ? e.message : String(e));
      }
    } finally {
      zip.close();
    }
  }

  /**
   * Refus d'un tableau trop long (EC-58) : lecture arrêtée à la borne (`truncated`) ou plus de `IMPORT_MAX_ROWS` lignes
   * de données (enregistrements non vides après l'en-tête) ; contrôlé sur les enregistrements lus, avant la borne de
   * cellules de `tableFromRecords` (MC18-R-6) ; seul ce refus est montré (`refused`), sans plan ni aperçu. Message exact
   * (MC19-R-1) : lecture arrêtée alors que les lignes de données lues ne dépassent pas la limite : le fichier compte plus
   * de lignes écrites (vides comprises) que la borne, avec des valeurs au-delà ; jamais « plus de 5 000 lignes ».
   */
  protected tooManyRows(parsed: CsvParseResult, what: string, of: string, advice: string): { refused: true; table: CsvTable; problems: string[] } | null {
    let dataRows = -1; // l'en-tête : premier enregistrement non vide
    for (const r of parsed.records) if (!isBlankRecord(r)) dataRows++;
    if (!parsed.truncated && dataRows <= IMPORT_MAX_ROWS) return null;
    const message =
      dataRows > IMPORT_MAX_ROWS
        ? `${what} contient plus de ${fr(IMPORT_MAX_ROWS)} lignes : la limite est de ${fr(IMPORT_MAX_ROWS)} par import (${
            parsed.truncated ? `lecture arrêtée après ${fr(CSV_MAX_RECORDS)} lignes ${of}` : `${fr(dataRows)} lignes de données`
          }).`
        : `${what} compte plus de ${fr(CSV_MAX_RECORDS)} lignes écrites (lignes vides comprises), avec des valeurs au-delà : la lecture s’arrête là (${fr(Math.max(dataRows, 0))} lignes de données lues ; limite de ${fr(IMPORT_MAX_ROWS)} lignes de données par import). ${advice}`;
    return { refused: true, table: { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] }, problems: [message] };
  }

  protected analyse(p: { target: ImportTarget; sourcePath: string; typeKey: string; settings?: ImportSettings | undefined }, database?: PreparedDatabase): Analysis {
    this.checkActive();
    this.currentMpp = this.mppReads.get(p); // IMP-MPP : lecture préparée de cet appel, ou aucune
    const settings = p.settings ?? {};
    const { content, size } = database ?? this.readSource(p.sourcePath);
    const context = this.targetContext(p.target, p.typeKey);
    const { project, method, def, type } = context;
    const loaded: ReturnType<ImportSources['loadTable']> = database ? {
      table: typedTableToCsv(database.result), problems: database.result.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message),
      source: { format: database.kind === 'access' ? 'accdb' : 'odb', encoding: null, encodingDetected: false, bom: false, delimiter: null, delimiterDetected: false,
        sheets: database.result.tables.filter((t) => t.selectable).map((t) => t.name), sheet: database.result.table,
        ...(database.kind === 'access'
          ? { access: { ...database.identity, fileFormat: database.result.fileFormat, columns: database.result.columns, diagnostics: [...database.result.diagnostics] } }
          : { odb: { ...database.identity, fileFormat: database.result.fileFormat, engine: database.result.engine, databaseVersion: database.result.databaseVersion, columns: database.result.columns, diagnostics: [...database.result.diagnostics] } }) },
    } : this.loadTable(p.sourcePath, content, settings);
    const table = loaded.table;
    const fileName = basename(p.sourcePath);
    const existing = project ? this.s.items.list({ projectId: project.id }) : [];
    const people = peopleNames(this.s);
    const listed = new Set(listedNames(this.s).map(nameKey));
    const planInput: PlanInput = {
      table,
      def,
      type,
      existing,
      currentPhase: project?.currentPhase ?? def.phases[0]?.key ?? null,
      settings,
      fileName,
      retainedKeys: project ? this.retainedKeys(project.id) : [],
      people,
      listed: (name) => listed.has(nameKey(people.canonical(name))),
      sharing: this.shareRules(def, project?.id ?? null),
      // D-337 : jour local du poste, auquel l'avancement repris est contrôlé (comme `items.setProgress`).
      ...(settings.keepProgress === true ? { today: toIsoDate(new Date(this.s.now())) } : {}),
    };
    const plan = buildPlan(planInput);

    if (database) {
      const diagnostics = typedMappingDiagnostics(database.result, plan.columns, plan.targets, settings);
      (database.kind === 'access' ? loaded.source.access! : loaded.source.odb!).diagnostics.push(...diagnostics);
      loaded.problems.push(...diagnostics.map((d) => d.message));
      for (const column of plan.columns) {
        column.sourceType = database.result.columns[column.index]!.dataType;
        column.sourceDiagnostics = diagnostics.filter((d) => d.columnIndex === column.index);
        column.samples = database.result.rows.slice(0, 3).map((r) => {
          const sample = typedCellDisplay(r.cells[column.index]!);
          return sample.length > 200 ? `${sample.slice(0, 200)}…` : sample;
        });
      }
      for (const row of plan.rows) for (const cell of row.cells) {
        const ci = plan.columns.findIndex((c) => c.target === cell.target);
        const source = database.result.rows[row.index]?.cells[ci];
        if (source !== undefined) cell.sourceKind = source?.kind ?? 'null';
        // A mapped NULL is an explicit absence on creation, including when the method has a default.
        // Updates retain the existing value; excluded columns retain the method's normal defaults.
        if (row.decision === 'create' && source === null) {
          if (cell.target.startsWith('field:')) row.patch[cell.target.slice('field:'.length)] = null;
          else if (cell.target === 'phase') row.phaseValue = null;
          else if (cell.target === 'state') {
            row.errors.push({ column: plan.columns[ci]!.header, message: 'La case du statut est sans valeur, et un élément créé doit avoir un statut. Choisissez « Ne pas importer » pour cette colonne : l’élément prendra le statut de départ.' });
            row.status = 'error';
            row.proposed = null;
            row.decision = null;
            row.allowed = [];
            row.state = null;
            row.statePath = [];
            row.decisionTaken = false;
            row.warningDetails = row.warningDetails.filter((w) => w.code !== 'decision_taken');
            row.warnings = row.warningDetails.map((w) => w.message);
          }
        }
      }
    }

    // Bornes du lot (`IMPORT_APPLY_LIMITS`, REP-IMP-3, E) : une ligne qui les dépasse est refusée dès l'aperçu.
    if (!loaded.refused) this.refuseOverApplyLimits(plan.rows);

    // Fichier refusé au chargement (QA-05, MC12-R-3) : seul le refus est montré, sans les problèmes du plan d'une table vide.
    const problems = loaded.refused ? [...loaded.problems] : [...loaded.problems, ...plan.problems];
    if (!loaded.refused) for (const issue of table.issues) problems.push(issue.message);
    if (project && project.status !== 'active') problems.push('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable, l’import est impossible.');

    // BAO-2 (relance 1) : la hiérarchie est refaite après les passages qui mettent des lignes en erreur (NULL, bornes du
    // partage) : une ligne en erreur n'est jamais parent ; son enfant est rattaché à l'ancêtre importé, avec un avertissement.
    assignHierarchy(plan.rows, table, settings);

    // Contrôle par le noyau, dans une transaction annulée. BAO-2 : refait tant qu'une ligne en erreur change le parent d'une
    // autre (chaque tour ajoute au moins une erreur : il finit). Relance 2 : les avertissements du noyau sont ceux du dernier
    // tour (ceux du tour précédent sont retirés, par identité ; une ligne refusée à un tour suivant n'en garde aucun).
    const simulated = new Map<number, ReadonlyArray<PlannedRow['warningDetails'][number]>>();
    // D-424 (`keepLinks`) : liens entre tâches, rejoués par le noyau avec les lignes ; bilan du dernier tour.
    const wantsLinks = settings.keepLinks === true && !loaded.refused && table.planningLinks !== undefined;
    let linksSummary: ImportLinksSummary | undefined;
    while (problems.length === 0) {
      const simulation = this.simulate(context, p.target, plan.rows, wantsLinks ? this.linksOf(plan.rows, table) : undefined);
      linksSummary = simulation.links;
      if (simulation.projectError) problems.push(simulation.projectError);
      for (const row of plan.rows) {
        const r = simulation.rows.get(row.index);
        if (!r) continue;
        const previous = simulated.get(row.index);
        if (previous) row.warningDetails = row.warningDetails.filter((w) => !previous.includes(w));
        simulated.delete(row.index);
        if ('errors' in r) {
          row.errors.push(...r.errors.map((message) => ({ column: null, message })));
          row.status = 'error';
          row.decisionTaken = false;
          row.warningDetails = row.warningDetails.filter((w) => w.code !== 'decision_taken');
          row.warnings = row.warningDetails.map((w) => w.message);
          row.decision = null;
          row.allowed = [];
        } else {
          const added = r.warnings.map((message) => ({ code: 'method_rule' as const, message }));
          row.warningDetails.push(...added);
          simulated.set(row.index, added);
          row.warnings = row.warningDetails.map((w) => w.message);
        }
      }
      if (!assignHierarchy(plan.rows, table, settings)) break;
    }

    // D-424 : liens prévus d'après l'état final des lignes (ceux que l'exécution créera) ; sans simulation (problème bloquant), le bilan
    // est celui du calcul seul.
    const links = wantsLinks ? this.linksOf(plan.rows, table) : undefined;
    if (links && !linksSummary) linksSummary = { created: links.create.length, existing: 0, ignored: links.ignored, adjusted: links.create.filter((c) => c.adjusted).length, details: [...links.details, ...links.create.flatMap((c) => (c.adjusted ? [c.adjusted] : []))].slice(0, IMPORT_LINK_DETAILS_MAX) };
    const rows = plan.rows.map(toPreviewRow);
    const projectName = project ? project.name : '';
    const preview: Omit<ImportPreview, 'fingerprint'> = {
      project: project
        ? { id: project.id, name: projectName, methodKey: method.key, methodVersion: method.version, isNew: false }
        : { id: null, name: 'newProject' in p.target ? p.target.newProject.name : '', methodKey: method.key, methodVersion: method.version, isNew: true },
      type: { key: type.key, label: type.label },
      source: {
        fileName,
        size,
        sha256: sha256(content),
        ...loaded.source,
        headerLine: table.headerLine,
        dataRows: table.rows.length,
        emptyLines: table.emptyLines,
      },
      columns: plan.columns,
      targets: plan.targets,
      valueChoices: plan.valueChoices,
      rows,
      counts: countStatuses(rows),
      decisionsTaken: rows.filter((r) => r.decisionTaken).length,
      problems,
      ...referenceRowsOf(plan.rows),
      ...(linksSummary ? { links: linksSummary } : {}),
      ...(plan.milestones
        ? {
            milestones: {
              count: plan.milestones.count,
              typeKey: plan.milestones.type?.key ?? '',
              proposed: plan.milestones.proposed?.key ?? '',
              types: plan.milestones.types.map((t) => ({ key: t.key, label: t.label })),
            },
          }
        : {}),
    };
    // Empreinte : l'aperçu tel qu'affiché + l'état des objets du projet (révisions) au moment de l'aperçu.
    const fingerprint = checksumOf({ preview, target: p.target, revisions: existing.map((i) => [i.id, i.rev]), project: project ? [project.id, project.rev] : null });
    return { preview: { ...preview, fingerprint }, plan: plan.rows, context, content, settings, ...(links ? { links } : {}) };
  }

  /**
   * D-424 : liens à créer entre les lignes gardées (calcul pur `planImportLinks`), bornés à `IMPORT_MAX_LINKS` ; au-delà, écartés et comptés.
   */
  protected linksOf(rows: PlannedRow[], table: CsvTable): ImportLinksParams {
    const plan = planImportLinks(rows, table.planningLinks ?? [], followsThatDay(rows, table));
    const details: string[] = [];
    if (table.planningLinksNote) pushDetail(details, table.planningLinksNote);
    for (const d of plan.ignored) pushDetail(details, d);
    const over = Math.max(0, plan.candidates.length - IMPORT_MAX_LINKS);
    if (over > 0) pushDetail(details, `Plus de ${fr(IMPORT_MAX_LINKS)} liens dans le fichier : les ${fr(over)} derniers ne sont pas créés.`);
    return { create: plan.candidates.slice(0, IMPORT_MAX_LINKS), ignored: plan.ignored.length + over, details };
  }

  /** Rejoue les écritures dans une transaction annulée ; un point de reprise isole chaque ligne. D-424 : puis les liens, s'il y en a. */
  protected simulate(
    context: Analysis['context'],
    target: ImportTarget,
    rows: PlannedRow[],
    links?: ImportLinksParams,
  ): { projectError: string | null; rows: Map<number, { errors: string[] } | { warnings: string[] }>; links?: ImportLinksSummary } {
    const results = new Map<number, { errors: string[] } | { warnings: string[] }>();
    let projectError: string | null = null;
    let linksSummary: ImportLinksSummary | undefined;
    const batchId = newId();
    try {
      this.asImport(batchId, () => this.s.tx(() => {
        let projectId: string;
        try {
          projectId = this.ensureProject(context, target);
        } catch (e) {
          projectError = `Le projet ne peut pas être créé : ${errorMessages(e).join(' ; ')}`;
          throw new RollbackSignal();
        }
        // BAO-2 : index de ligne → élément écrit ou rapproché, pour ranger une création sous sa ligne parent.
        const itemOfRow = new Map<number, string>(rows.flatMap((r) => (r.match ? [[r.index, r.match.itemId] as [number, string]] : [])));
        for (const row of rows) {
          if (row.status !== 'create' && row.status !== 'update') continue;
          this.s.db.exec('SAVEPOINT import_row');
          try {
            const applied = this.applyRow(projectId, context, row, batchId, row.parentIndex !== undefined ? (itemOfRow.get(row.parentIndex) ?? null) : null);
            itemOfRow.set(row.index, applied.item.id);
            results.set(row.index, { warnings: applied.warnings });
            this.s.db.exec('RELEASE import_row');
          } catch (e) {
            this.s.db.exec('ROLLBACK TO import_row');
            this.s.db.exec('RELEASE import_row');
            results.set(row.index, { errors: errorMessages(e) });
          }
        }
        if (links) {
          // Élément de chaque ligne gardée à ce tour : écrite sans erreur, ou inchangée (rapprochée) ; une ligne en erreur n'en a pas.
          const kept = new Map<number, string>();
          for (const row of rows) {
            const r = results.get(row.index);
            const id = itemOfRow.get(row.index);
            if (id && ((r && !('errors' in r)) || (row.status === 'unchanged' && row.match))) kept.set(row.index, id);
          }
          linksSummary = writeImportLinks(this.s, projectId, links, (i) => kept.get(i) ?? null).summary;
        }
        throw new RollbackSignal();
      }));
    } catch (e) {
      if (!(e instanceof RollbackSignal)) throw e;
    }
    return { projectError, rows: results, ...(linksSummary ? { links: linksSummary } : {}) };
  }

  /** Ligne dont la clé externe ou le libellé de provenance dépasserait les bornes du lot (`IMPORT_APPLY_LIMITS`) : refusée avec un message, jamais tronquée. */
  protected refuseOverApplyLimits(rows: PlannedRow[]): void {
    for (const row of rows) {
      if (row.status !== 'create' && row.status !== 'update') continue;
      const key = row.externalKey?.length ?? 0;
      const reason =
        key > IMPORT_APPLY_LIMITS.externalKey
          ? `Le numéro de ticket est trop long (${key} caractères, ${IMPORT_APPLY_LIMITS.externalKey} au plus)`
          : row.sourceLabel.length > IMPORT_APPLY_LIMITS.sourceLabel
            ? `Le libellé de provenance (fichier, ligne, référence d’origine, numéro de ticket) est trop long (${row.sourceLabel.length} caractères, ${IMPORT_APPLY_LIMITS.sourceLabel} au plus)`
            : null;
      if (!reason) continue;
      row.errors.push({ column: null, message: `${reason} : la ligne n’est pas importée. Raccourcissez la valeur dans le fichier.` });
      row.status = 'error';
      row.proposed = null;
      row.decision = null;
      row.allowed = [];
      row.state = null;
      row.statePath = [];
      row.decisionTaken = false;
      row.warningDetails = row.warningDetails.filter((w) => w.code !== 'decision_taken');
      row.warnings = row.warningDetails.map((w) => w.message);
    }
  }

  async preview(p: { target: ImportTarget; sourcePath: string; typeKey: string; settings?: ImportSettings | undefined }): Promise<ImportPreview> {
    const database = await this.prepareDatabase(p);
    const leftover = database?.leftover ?? [];
    let preview: ImportPreview;
    try {
      preview = this.analyse(p, database).preview;
    } catch (e) {
      throw withLeftoverNotice(e, leftover);
    }
    if (!leftover.length) return preview;
    // Avertissement montré avec ceux de la base (ImportWizard), ajouté APRÈS le calcul de l'empreinte : celle-ci reste
    // celle du contenu, la même qu'un aperçu sans dossier resté.
    const { access, odb } = preview.source;
    return {
      ...preview,
      source: {
        ...preview.source,
        ...(access ? { access: { ...access, diagnostics: [...access.diagnostics, ...leftover] } } : {}),
        ...(odb ? { odb: { ...odb, diagnostics: [...odb.diagnostics, ...leftover] } } : {}),
      },
    };
  }
}
