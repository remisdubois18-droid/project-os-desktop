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
 */
import { lstatSync, readdirSync, readFileSync, realpathSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import type {
  DocumentScan,
  ImportBatch,
  ImportBatchDetail,
  ImportDelimiter,
  ImportEncoding,
  ImportOutcome,
  ImportPreview,
  ImportRowResult,
  ImportSettings,
  ImportSource,
  ImportTarget,
} from '../../../core/contracts/api/imports';
import { IMPORT_APPLY_LIMITS, IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, IMPORT_MAX_XLSX_PART_BYTES } from '../../../core/contracts/api/imports';
import type { FieldValues, Item, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { portableFileName } from '../../../core/domain/archive-paths';
import { newId } from '../../../core/domain/ids';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { evaluateRules } from '../../../core/domain/rules';
import { plural } from '../../../core/domain/text';
import {
  assignHierarchy,
  buildPlan,
  countStatuses,
  groupDocumentVersions,
  dateStyles,
  decodeBytes,
  hasNulBytes,
  type DecodedText,
  detectDelimiter,
  normalizeLabel,
  isBlankRecord,
  parseCsv,
  readSheet,
  reportCsv,
  sharedStrings,
  tableFromRecords,
  toPreviewRow,
  workbookSheets,
  type CsvParseResult,
  type CsvTable,
  type Plan,
  type PlanInput,
  type PlannedRow,
  externalMatchNote,
} from '../../../core/imports';
import { removeTreeSync, writeFileAtomic } from '../../util/files';
import { samePlace } from '../../util/place';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { ZipReader } from '../../util/zip';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';
import { icsTable } from '../../../core/imports/ics';
import { toolNameOf } from '../../../core/imports/plan';
import { isMpx, parseMpx, PLANNING_LIMITS } from '../../../core/imports/mpx';
import { isMspdi, mspdiResourceTable, mspdiTaskTable, parseMspdi } from '../../../core/imports/mspdi';
import { type AccessResult } from '../../../core/imports/access';
import { readAccess, WORK_DIRECTORY_LEFT } from './access';
import { readOdb } from './odb';
import { readDecider, type GuestPort, type ReadDecider } from './reads';
import type { OdbResult } from '../../../core/imports/odb';
import { typedCellDisplay, typedMappingDiagnostics, typedTableToCsv } from '../../../core/imports/typed-table';
import { readBoundedFile } from '../../util/bounded-file';
import { toErrorData } from '../../util/errors';
import type { AccessComponentIdentity, OdbComponentIdentity, TypedImportDiagnostic } from '../../../core/contracts/api/imports';
import { parseVCards, vcardTable } from '../../../core/imports/vcard';
import type { ImportApplyParams } from '../../../core/contracts/api/imports';
// IMP-MPP (D-253, passage borné à la branche `.mpp`, annoncé dans docs/chantiers/IMP-MPP-PROJECT.md).
import { mppResourceTable, mppTaskTable, type MppResult } from '../../../core/imports/mpp';
import { readMpp } from './mpp';

export const IMPORT_ENTITY = 'import';

/** Motifs d'une ligne non appliquée au rejeu d'un lot (REP-IMP-3) ; le premier est repris par les essais et le guide. */
const NOT_APPLIED = {
  stale: 'élément modifié depuis l’aperçu (ou supprimé, ou introuvable)',
  duplicate: 'clé externe déjà présente dans le projet',
  partial: 'création refusée à un compte qui ne voit pas tout le projet',
} as const;

const normalizeExternalKey = (key: string): string => key.trim().toUpperCase();

/** Nom rendu pour un projet que le compte ne liste pas (SEC-2e, SEC-9) : même mot que les refus du contrôle d'accès. */
const UNREAD_PROJECT_NAME = '(projet non visible)';

interface BatchRow {
  id: string;
  project_id: string;
  kind: 'items' | 'documents';
  type_key: string;
  file_name: string;
  file_sha256: string | null;
  size: number | null;
  encoding: string | null;
  delimiter: string | null;
  stored_path: string | null;
  settings: string;
  counts: string;
  created_at: string;
  created_by: string;
  reverted_at: string | null;
  reverted_by: string | null;
  revert_reason: string | null;
  decision_confirmation: string | null;
}

interface RowRecord {
  batch_id: string;
  row_index: number;
  line: number;
  outcome: ImportOutcome;
  item_id: string | null;
  item_ref: string | null;
  item_rev: number | null;
  title: string;
  message: string | null;
  before: string | null;
  /** Numéro de ticket et outil de la ligne appliquée (S28, x-c-connecteurs) ; `null` sans numéro, ou au rejeu d'un lot reçu. */
  external_key?: string | null;
  external_source?: string | null;
}

/** État d'un objet avant sa mise à jour par un import (pour l'annulation du lot). */
interface BeforeSnapshot {
  title: string;
  fields: FieldValues;
  state: string | null;
  phase: string | null;
  stateChanged: boolean;
}

type PreparedDatabase = {
  content: Uint8Array;
  size: number;
  /**
   * Avertissements « dossier de travail resté » du lecteur (`WORK_DIRECTORY_LEFT`), mis à part des diagnostics de
   * contenu de `result` : montrés à la personne, jamais dans l'empreinte de l'aperçu ni dans l'historique de l'espace.
   */
  leftover: TypedImportDiagnostic[];
} & (
  { kind: 'access'; result: AccessResult; identity: AccessComponentIdentity } |
  { kind: 'odb'; result: OdbResult; identity: OdbComponentIdentity }
);

interface Analysis {
  preview: ImportPreview;
  plan: PlannedRow[];
  context: { project: Project | null; method: MethodVersionRecord; def: MethodDefinition; type: ObjectTypeDef };
  content: Uint8Array;
  settings: ImportSettings;
}

/** Résultat de l'écriture d'une ligne. */
interface Applied {
  item: Item;
  before: BeforeSnapshot | null;
  warnings: string[];
}

class RollbackSignal extends Error {}

const OUTCOME_OF_STATUS = { create: 'created', update: 'updated', unchanged: 'unchanged', skip: 'skipped', error: 'error' } as const;

/**
 * Refus d'une ligne par un compte partiel (décisions SEC-1 et SEC-3) : un seul message, en langage simple, quelle que
 * soit la raison (référence inexistante, référence cachée, titre caché, titre nouveau) ; il ne conseille jamais de
 * retirer la colonne de référence (la ligne créerait alors un doublon d'un élément caché).
 */
const PARTIAL_IMPORT_REFUSAL =
  'Ce compte ne peut, par import, que mettre à jour des éléments qu’il voit : cette ligne ne correspond à aucun d’eux, elle n’est pas importée (rien n’est créé ni modifié). Créez l’élément à l’écran, ou faites faire l’import complet par un compte qui voit tout le projet.';

/**
 * Fichier d'un dossier de documents refusé à un compte partiel (décision SEC-4, « même règle » que SEC-3) : il créerait
 * un document. Un seul message, quelle que soit la raison (titre d'un document caché, titre nouveau, document créé hors
 * de l'assistant puis présenté au lot).
 */
const PARTIAL_DOCUMENT_REFUSAL =
  'Ce compte ne peut, par import, que rattacher des fichiers aux documents qu’il voit : ce fichier ne correspond à aucun d’eux, il n’est pas importé. Créez le document à l’écran, ou faites faire l’import complet par un compte qui voit tout le projet.';

/**
 * Fichier d'un dossier refusé à un compte qui peut créer des documents sans pouvoir enregistrer le lot (tranche SEC-2b ;
 * REV-DO-3 c, « un dossier = ligne Import ») : l'écran créerait les documents puis verrait le lot refusé (documents sans
 * trace d'import). Un seul message par fichier ; il ne parle que des droits du compte, jamais des données du projet.
 */
const NO_BATCH_DOCUMENT_REFUSAL =
  'Ce compte n’a pas la permission « Enregistrer des documents importés » sur ce projet : l’import d’un dossier lui est fermé, ce fichier n’est pas importé et aucun document n’est créé. Faites faire l’import par un compte qui a ce droit (ligne Import).';

/** Fichier rattaché, pour un compte partiel, au document lu de même titre (SEC-4) : non importé à nouveau. */
const attachedDocument = (m: { ref: string; title: string }): string =>
  `Rattaché au document ${m.ref} « ${m.title} », déjà présent : non importé à nouveau (ce compte ne crée pas de document par import).`;

/**
 * Plan d'un compte partiel (décisions SEC-1 et SEC-3, chantier `sec-fuites-modules`) : l'import ne fait que mettre à
 * jour des objets **lus** ; il ne crée rien. `input.existing` : les seuls objets lus (rapprochement, champs
 * « référence », candidats d'un titre ambigu) — un objet caché est absent, la réponse ne dépend donc que des objets lus,
 * jamais de l'existence d'un objet caché.
 * - Ligne refusée, toutes avec le même message et la même forme : référence (dernière colonne « Référence », règle du
 *   plan) qui ne désigne aucun objet lu, cachée ou inexistante ; ou ligne titrée qui n'est rapprochée d'aucun objet lu
 *   (titre caché, nouveau, ou ambigu entre objets lus) : elle créerait un objet.
 * - Une ligne refusée ne rapproche ni ne « réserve » rien : le plan est recalculé avec ses cellules de titre et de
 *   référence vidées (sinon un objet lu de même titre, rapproché puis refusé, faisait proposer « ignorer » à la ligne
 *   légitime suivante : `already_matched`, `duplicate_title`). Le rapprochement d'une ligne ne dépend pas des autres
 *   lignes : l'ensemble des lignes refusées est le même aux deux passes. Colonnes (échantillons), cibles, valeurs et
 *   problèmes : ceux du fichier tel quel (première passe).
 * - « Créer » n'est jamais une décision permise ni retenue (choix « créer » demandés retirés avant le plan).
 */
function planForPartialAccount(input: PlanInput): Plan {
  const settings: ImportSettings = input.settings.decisions
    ? { ...input.settings, decisions: Object.fromEntries(Object.entries(input.settings.decisions).filter(([, d]) => d !== 'create')) }
    : input.settings;
  const first = buildPlan({ ...input, settings });
  const readRefs = new Set(input.existing.filter((i) => !i.deletedAt).map((i) => i.ref.toUpperCase()));
  const refused = new Set<number>();
  for (const row of first.rows) {
    const ref = row.cells.filter((c) => c.target === 'ref').at(-1)?.display ?? '';
    const title = row.cells.find((c) => c.target === 'title')?.raw.trim() ?? '';
    if ((ref && !readRefs.has(ref.toUpperCase())) || (!row.match && title)) refused.add(row.index);
  }
  let rows = first.rows;
  if (refused.size) {
    const blank = new Set(first.columns.filter((c) => c.target === 'title' || c.target === 'ref' || c.target === 'externalKey').map((c) => c.index));
    const table: CsvTable = { ...input.table, rows: input.table.rows.map((r, i) => (refused.has(i) ? { ...r, cells: r.cells.map((c, ci) => (blank.has(ci) ? '' : c)) } : r)) };
    const second = buildPlan({ ...input, table, settings });
    rows = first.rows.map((r, i) => (refused.has(i) ? r : second.rows[i]!));
  }
  for (const row of rows) {
    if (refused.has(row.index) || row.decision === 'create') refuseRow(row);
    else row.allowed = row.allowed.filter((d) => d !== 'create');
  }
  return { ...first, rows };
}

/** Ligne refusée à un compte partiel : forme unique, sans rien qui dépende d'un objet (ni rapprochement, ni candidat). */
function refuseRow(row: PlannedRow): void {
  Object.assign(row, {
    title: row.cells.find((c) => c.target === 'title')?.display ?? '',
    status: 'error',
    proposed: null,
    decision: null,
    allowed: [],
    match: null,
    ambiguous: [],
    duplicateOf: null,
    state: null,
    statePath: [],
    changes: [],
    errors: [{ column: null, message: PARTIAL_IMPORT_REFUSAL }],
    warnings: [],
    warningDetails: [],
    decisionTaken: false,
    titleValue: null,
    externalKey: null,
    externalSource: null,
    patch: {},
    phaseValue: undefined,
  } satisfies Partial<PlannedRow>);
  // D-337 : même forme pour toute ligne refusée (ni avancement ni référence).
  delete row.progress;
  delete row.reference;
}

/** Nom de la copie du fichier importé : règle unique des noms portables (`portableFileName`, revue NOUVEAU-C-1). */
function safeFileName(name: string): string {
  return portableFileName(name, 'fichier', 150);
}

/**
 * Enregistrements lus au plus dans un CSV ou une feuille (EC-58) : la limite d'un import (5 000 lignes de données) plus
 * l'en-tête, doublée pour laisser place aux lignes vides, qui comptent dans `maxRecords`. Choix réversible, à revoir :
 * un fichier de 5 000 lignes suivies de plus de 5 001 lignes vides est refusé.
 */
const CSV_MAX_RECORDS = 2 * (IMPORT_MAX_ROWS + 1);

/** Nombre d'un message écrit comme ceux de `csv.ts` (« 5 000 », espace fine insécable ; MC18-R-5). */
const fr = (n: number): string => n.toLocaleString('fr-FR');

export class ImportService {
  /**
   * `guests` : port des invitations du poste (`meetingGuests`, fourni par `index.ts` depuis `ctx.app.modules`, comme le
   * portefeuille) ; omis, inconnu — refus prudent dans la règle « projet listé » (`reads.narrow`, `listedProject`).
   */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly assertActive: () => void = () => {},
    private readonly guests?: GuestPort,
  ) {}

  private checkActive(): void {
    if (this.s.isClosed) throw new PosError('CONFLICT', 'L’espace a été fermé pendant la lecture ; relancez l’aperçu.');
    this.assertActive();
  }

  /*
   * IMP-MPP (D-253) : planning `.mpp` lu par le lecteur facultatif (processus Java séparé) AVANT l'analyse synchrone.
   * La lecture est rangée sous l'objet de paramètres de l'appel (`preview`, `execute`), puis désignée par `currentMpp`
   * au début de `analyse` (synchrone : aucun autre appel ne s'intercale) ; `readSource` et `loadTable` la reprennent,
   * de sorte que l'empreinte porte sur les octets mêmes que le lecteur a lus.
   */
  private readonly mppReads = new WeakMap<object, { content: Uint8Array; size: number; result: MppResult }>();
  private currentMpp: { content: Uint8Array; size: number; result: MppResult } | undefined;

  private async prepareMpp(p: { sourcePath: string }): Promise<void> {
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
  private loadMppTable(settings: ImportSettings): ReturnType<ImportService['loadTable']> {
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

  private async prepareDatabase(p: { sourcePath: string; settings?: ImportSettings | undefined }): Promise<PreparedDatabase | undefined> {
    const ext = extname(p.sourcePath).toLowerCase();
    if (ext === '.mpp') { await this.prepareMpp(p); return undefined; } // IMP-MPP
    if (ext !== '.mdb' && ext !== '.accdb' && ext !== '.odb') return undefined;
    const actor = JSON.stringify(this.s.actor);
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
      if (JSON.stringify(this.s.actor) !== actor) throw new PosError('CONFLICT', 'Le compte actif a changé pendant la lecture de la base ; relancez l’aperçu.');
    } catch (e) {
      throw withLeftoverNotice(e, read.leftover);
    }
    return read;
  }

  /* ------------------------------------------------------------------------------ Analyse */

  private readSource(sourcePath: string): { content: Uint8Array; size: number } {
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
    return { content: new Uint8Array(readFileSync(sourcePath)), size };
  }

  /** Tableau lu dans le fichier : CSV (encodage et séparateur) ou feuille simple d'un classeur XLSX. */
  private loadTable(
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
    const table = tableFromRecords(parsed);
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
  private loadSpecialText(sourcePath: string, decoded: DecodedText, settings: ImportSettings): ReturnType<ImportService['loadTable']> | null {
    const ext = extname(sourcePath).toLowerCase();
    const text = decoded.text;
    const head = text.slice(0, 4096).trimStart();
    const format: 'vcf' | 'mpx' | 'mspdi' | 'ics' | null =
      ext === '.ics' || /^BEGIN:VCALENDAR/i.test(head) ? 'ics' : ext === '.vcf' || ext === '.vcard' || /^BEGIN:VCARD/i.test(head) ? 'vcf' : ext === '.mpx' || isMpx(text) ? 'mpx' : isMspdi(text) ? 'mspdi' : null;
    if (!format) return null;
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
      table = { ...table, issues: project.issues };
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

  private loadWorkbook(sourcePath: string, settings: ImportSettings): ReturnType<ImportService['loadTable']> {
    const unreadable = (detail: string) => new PosError('VALIDATION', 'Ce fichier n’est pas un classeur XLSX lisible (archive endommagée, protégée par mot de passe ou d’un autre format).', { detail });
    let zip: ZipReader;
    try {
      zip = ZipReader.open(sourcePath);
    } catch (e) {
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
  private tooManyRows(parsed: CsvParseResult, what: string, of: string, advice: string): { refused: true; table: CsvTable; problems: string[] } | null {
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
  private partialAccount(projectId: string, def: MethodDefinition): { reads: ReadDecider; partial: boolean } {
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
  private listedProject(projectId: string, objects: readonly Item[], reads: ReadDecider): boolean {
    if (reads.project(projectId)) return true;
    if (!reads.lists() || reads.allItems(projectId)) return false;
    for (const i of objects) {
      if (i.deletedAt) continue;
      if (reads.allOfType(projectId, i.typeKey)) return true;
      if (reads.reads(i) && reads.narrow(i)) return true;
    }
    return false;
  }

  private targetContext(target: ImportTarget, typeKey: string): Analysis['context'] {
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

  private analyse(p: { target: ImportTarget; sourcePath: string; typeKey: string; settings?: ImportSettings | undefined }, database?: PreparedDatabase): Analysis {
    this.checkActive();
    this.currentMpp = this.mppReads.get(p); // IMP-MPP : lecture préparée de cet appel, ou aucune
    const settings = p.settings ?? {};
    const { content, size } = database ?? this.readSource(p.sourcePath);
    const context = this.targetContext(p.target, p.typeKey);
    const { project, method, def, type } = context;
    const loaded: ReturnType<ImportService['loadTable']> = database ? {
      table: typedTableToCsv(database.result), problems: database.result.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message),
      source: { format: database.kind === 'access' ? 'accdb' : 'odb', encoding: null, encodingDetected: false, bom: false, delimiter: null, delimiterDetected: false,
        sheets: database.result.tables.filter((t) => t.selectable).map((t) => t.name), sheet: database.result.table,
        ...(database.kind === 'access'
          ? { access: { ...database.identity, fileFormat: database.result.fileFormat, columns: database.result.columns, diagnostics: [...database.result.diagnostics] } }
          : { odb: { ...database.identity, fileFormat: database.result.fileFormat, engine: database.result.engine, databaseVersion: database.result.databaseVersion, columns: database.result.columns, diagnostics: [...database.result.diagnostics] } }) },
    } : this.loadTable(p.sourcePath, content, settings);
    const table = loaded.table;
    const fileName = basename(p.sourcePath);
    // Compte partiel (`partialAccount`) : rapprochement sur les seuls objets lus, aucune création
    // (`planForPartialAccount`), empreinte des seuls objets lus. Mode individuel, lecteur de tout, nouveau projet : tous
    // les objets, réponse inchangée.
    const all = project ? this.s.items.list({ projectId: project.id }) : [];
    const account = project ? this.partialAccount(project.id, def) : null;
    const partial = !!account?.partial;
    const existing = partial ? all.filter((i) => account!.reads.row(i)) : all;
    const planInput: PlanInput = {
      table,
      def,
      type,
      existing,
      currentPhase: project?.currentPhase ?? def.phases[0]?.key ?? null,
      settings,
      fileName,
      retainedKeys: project ? this.retainedKeys(project.id) : [],
      // D-337 : jour local du poste, auquel l'avancement repris est contrôlé (comme `items.setProgress`).
      ...(settings.keepProgress === true ? { today: toIsoDate(new Date(this.s.now())) } : {}),
    };
    const plan = partial ? planForPartialAccount(planInput) : buildPlan(planInput);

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
            row.errors.push({ column: plan.columns[ci]!.header, message: 'Le statut NULL ne peut pas être conservé à la création : les statuts du type exigent un statut. Excluez cette colonne pour accepter son état initial.' });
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

    // Bornes de `imports.apply` (REP-IMP-3, E) : une ligne que le partage avec l'équipe refuserait l'est dès l'aperçu.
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
    while (problems.length === 0) {
      const simulation = this.simulate(context, p.target, plan.rows);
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

    const rows = plan.rows.map(toPreviewRow);
    // Nom du projet (tranches SEC-2e, SEC-2f ; décision SEC-9) : rendu au compte qui voit le projet dans sa liste des
    // projets (`listedProject` : même décision que `projects.list`, plus étroite en cas de doute ; une invitation de
    // réunion n'y entre pas) ; sinon mention neutre, même mot que les refus du contrôle d'accès. Forme du contrat
    // inchangée ; mode individuel, administrateur et lecteur de tout : nom réel, réponse inchangée.
    const projectName = project ? (this.listedProject(project.id, all, account!.reads) ? project.name : UNREAD_PROJECT_NAME) : '';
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
    };
    // Empreinte : l'aperçu tel qu'affiché + l'état des objets du projet (révisions) au moment de l'aperçu ; pour un
    // compte partiel, des seuls objets qu'il lit (SEC-1 : un objet caché modifié ne provoque pas de `CONFLICT`).
    // `decisionsTaken` et `counts` : des lignes de ce plan, donc des seuls objets lus.
    const fingerprint = checksumOf({ preview, target: p.target, revisions: existing.map((i) => [i.id, i.rev]), project: project ? [project.id, project.rev] : null });
    return { preview: { ...preview, fingerprint }, plan: plan.rows, context, content, settings };
  }

  /**
   * Écritures au nom de l'import (pré-câblage P3-2, D3-3, EC-44) : chaque objet créé, modifié ou supprimé est soumis à la
   * décision d'accès pour le compte qui lance l'import. Dans l'aperçu (simulation), un refus apparaît sur sa ligne ; à
   * l'exécution, il annule l'import entier (rien n'est importé).
   */
  private asImport<T>(batchId: string, fn: () => T): T {
    const actor = this.s.actor;
    return this.s.runServiceOperation({ kind: 'import', operationId: batchId, accountId: actor.id, accountName: actor.name }, fn);
  }

  /** Rejoue les écritures dans une transaction annulée ; un point de reprise isole chaque ligne. */
  private simulate(
    context: Analysis['context'],
    target: ImportTarget,
    rows: PlannedRow[],
  ): { projectError: string | null; rows: Map<number, { errors: string[] } | { warnings: string[] }> } {
    const results = new Map<number, { errors: string[] } | { warnings: string[] }>();
    let projectError: string | null = null;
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
        throw new RollbackSignal();
      }));
    } catch (e) {
      if (!(e instanceof RollbackSignal)) throw e;
    }
    return { projectError, rows: results };
  }

  /** Ligne dont la clé externe ou le libellé de provenance dépasserait le schéma de `imports.apply` : refusée avec un message, jamais tronquée. */
  private refuseOverApplyLimits(rows: PlannedRow[]): void {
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
      row.errors.push({ column: null, message: `${reason} : la ligne ne peut pas être partagée avec l’équipe. Raccourcissez la valeur dans le fichier.` });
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

  private ensureProject(context: Analysis['context'], target: ImportTarget): string {
    if ('projectId' in target) {
      this.s.projects.assertWritable(this.s.projects.get(target.projectId));
      return target.projectId;
    }
    return this.s.projects.create({ name: target.newProject.name, methodKey: context.method.key, methodVersion: context.method.version }).id;
  }

  /** Ce que l'écriture d'une ligne planifiée doit contenir (forme transportée par `imports.apply`). */
  private writeOf(row: PlannedRow, rev: number | null): NonNullable<ImportApplyParams['rows'][number]['write']> {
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
  private applyRow(projectId: string, context: Analysis['context'], row: PlannedRow, batchId: string, parentId: string | null = null): Applied {
    return this.applyWrite(projectId, context, this.writeOf(row, null), row.match?.itemId ?? null, batchId, null, parentId);
  }

  /**
   * Écrit une ligne par les services du noyau : création ou mise à jour, puis transitions du workflow. `rev` non nul
   * (application d'un lot reçu) : l'objet doit être à la révision de l'aperçu confirmé, sinon `CONFLICT` ; `expectedRev`
   * le remplace pour un objet déjà écrit plus haut dans le même lot (sa révision a avancé avec le lot : `null`, pas de contrôle).
   */
  private applyWrite(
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

  /* ----------------------------------------------------------------------------- Exécution */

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
    this.s.db.run(
      `INSERT INTO import_batches (id, project_id, kind, type_key, file_name, file_sha256, size, encoding, delimiter, stored_path, settings, counts, created_at, created_by, decision_confirmation)
       VALUES (?, ?, 'items', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          (confirmation ? ` — dont ${plural(confirmation.count, 'décision importée comme prise', 'décisions importées comme prises')}, confirmation distincte de ${confirmation.confirmedBy}` : ''),
        decisionConfirmation: confirmation,
        sha256: p.source.sha256,
        ...(extra?.access ? { access: extra.access, table: p.source.sheet } : {}),
        ...(extra?.odb ? { odb: extra.odb, table: p.source.sheet } : {}),
        counts,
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

  private countOutcomes(outcomes: ImportOutcome[]): Record<ImportOutcome, number> {
    const counts: Record<ImportOutcome, number> = { created: 0, updated: 0, unchanged: 0, skipped: 0, error: 0 };
    for (const o of outcomes) counts[o]++;
    return counts;
  }

  private countsText(c: Record<ImportOutcome, number>): string {
    return `${plural(c.created, 'créé', 'créés')}, ${plural(c.updated, 'mis à jour', 'mis à jour')}, ${plural(c.unchanged, 'inchangé', 'inchangés')}, ${plural(c.skipped, 'ignoré', 'ignorés')}, ${plural(c.error, 'en erreur', 'en erreur')}`;
  }

  /**
   * Numéros retenus (S28, x-c-connecteurs) : numéro de ticket et outil de chaque ligne appliquée par un lot non annulé
   * (créée, mise à jour ou inchangée), du plus ancien au plus récent. Un élément rapproché par son titre est ainsi retrouvé
   * par son numéro au lot suivant, même renommé dans l'outil. Lot reçu d'un autre poste : seules ses lignes créées ou mises à
   * jour portent leur numéro (celui de l'écriture transportée) ; une ligne inchangée n'en transporte pas (limite écrite).
   */
  private retainedKeys(projectId: string): { itemId: string; key: string; source: string | null }[] {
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

  private insertRow(o: RowRecord): void {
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

  private batchRow(id: string): BatchRow {
    const row = this.s.db.get<BatchRow>('SELECT * FROM import_batches WHERE id = ?', id);
    if (!row) throw this.unknownBatch(id);
    return row;
  }

  private rowRecords(batchId: string): RowRecord[] {
    return this.s.db.all<RowRecord>('SELECT * FROM import_rows WHERE batch_id = ? ORDER BY row_index', batchId);
  }

  private typeLabel(projectId: string, typeKey: string): string {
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
  private revertBlockers(b: BatchRow, rows: RowRecord[]): string[] {
    const lot = this.lotBlockers(b);
    if (lot.length) return lot;
    return [...this.projectBlockers(b), ...rows.flatMap((r) => this.rowBlockers(b, r, rows))];
  }

  /**
   * S06 : chaque ligne « créé » du lot de documents désigne, une seule fois, un objet dont la provenance est ce lot
   * (`origin.importId`, posée par `documents.importFile` à la création) ; lu sans filtre de droits, comme `rowBlockers`.
   */
  private documentsFromLot(b: BatchRow): boolean {
    const created = this.s.db.all<{ item_id: string | null }>(`SELECT item_id FROM import_rows WHERE batch_id = ? AND outcome = 'created'`, b.id).map((r) => r.item_id);
    if (created.some((id) => !id) || new Set(created).size !== created.length) return false;
    return created.every((id) => {
      const row = this.s.db.get<{ origin: string | null }>('SELECT origin FROM items WHERE id = ?', id);
      const origin = parseJson<{ kind?: string; importId?: string } | null>(row?.origin ?? 'null', null);
      return origin?.kind === 'import' && origin.importId === b.id;
    });
  }

  /** Nombre de versions rangées d'un document (S06 : annulation d'un lot de documents). */
  private versionCount(documentId: string): number {
    return Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions WHERE document_id = ?', documentId)?.n ?? 0);
  }

  /** Motifs qui concernent tout le lot et dispensent d'examiner les lignes (déjà annulé, documents). */
  private lotBlockers(b: BatchRow): string[] {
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

  private projectBlockers(b: BatchRow): string[] {
    return this.s.projects.get(b.project_id).status !== 'active' ? ['Le projet est clôturé ou archivé.'] : [];
  }

  /** Motifs qui empêchent d'annuler la seule ligne `r` (vide : possible). */
  private rowBlockers(b: BatchRow, r: RowRecord, rows?: readonly RowRecord[]): string[] {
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
  private revertRefusal(b: BatchRow, r: RowRecord, before: BeforeSnapshot | null): string | null {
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

  private toBatch(b: BatchRow, rows: RowRecord[]): ImportBatch {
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
  private readsWholeProject(projectId: string): boolean {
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
            `Import de « ${b.file_name} » annulé : ${plural(deleted, 'élément supprimé', 'éléments supprimés')}, ${plural(restored, 'élément remis à ses valeurs d’avant', 'éléments remis à leurs valeurs d’avant')} — motif : « ${reason.trim()} »` +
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

  private documentTypes(def: MethodDefinition): ObjectTypeDef[] {
    return typesWithTrait(def, 'document');
  }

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

  /**
   * Le compte de l'appel peut-il appeler la méthode d'écriture `method` sur `target` (création) ? Décision à blanc
   * (`checkServiceWrite`, décision ordinaire d'un appel direct), sans trace ni écriture ; mode individuel : oui. Une
   * décision qui échoue vaut refus.
   */
  private mayWrite(method: 'imports.recordDocuments' | 'documents.importFile', target: { projectId: string | null; typeKey?: string }): boolean {
    const actor = this.s.actor;
    const operation = { kind: 'import' as const, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
    try {
      return this.s.checkServiceWrite({ operation, action: 'create', method, target }).allowed;
    } catch {
      return false;
    }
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

const isLeftover = (d: TypedImportDiagnostic): boolean => d.code === WORK_DIRECTORY_LEFT;

/**
 * Refus (aperçu ou exécution) après une lecture dont le dossier de travail est resté : même contrat que
 * `runInWorkDirectory` (util/files.ts), aucun dossier n'est laissé sans avertissement montré à la personne. Une
 * `PosError` garde son code et ses détails, son message suivi de l'avertissement. Toute autre erreur (SQLite, disque)
 * passe par la traduction de la frontière de l'API (`toErrorData`, inchangée : `IMMUTABLE`, `CONFLICT` d'une valeur déjà
 * utilisée, sinon `INTERNAL` « Erreur interne inattendue… » avec le seul code système en détail), message suivi de
 * l'avertissement ; l'erreur d'origine en `cause`, que la frontière consigne au journal du poste pour `INTERNAL`.
 * Relecture croisée du 2026-10-16 (vérifié avant correction par `app.call`) : l'avertissement n'allait alors que sur la
 * console d'un poste sans journal, la personne ne voyait que « Erreur interne inattendue » et ignorait qu'une copie de
 * sa base restait dans le dossier temporaire (tests/integration/imports-access-leftover-interne.test.ts).
 */
function withLeftoverNotice(e: unknown, leftover: readonly TypedImportDiagnostic[]): unknown {
  if (!leftover.length) return e;
  const notice = leftover.map((d) => d.message).join(' ');
  if (PosError.is(e)) return new PosError(e.code, `${e.message} ${notice}`, e.details);
  const translated = toErrorData(e);
  return Object.assign(new PosError(translated.code, `${translated.message} ${notice}`, translated.details), { cause: e });
}

/**
 * Supprime un fichier ou un dossier (fichiers en lecture seule compris), sans lever d'erreur. Relevé sans suivre de lien
 * (`lstat`, D229-COPIES-SANS-LIEN (G)) : un lien (symbolique ou jonction) à cet emplacement est retiré lui-même ; un
 * dossier ou un fichier par `removeTreeSync` (relance 2, décision (2) : retrait sans `rmSync` ni `chmod`, lecture seule
 * comprise sous le Node d'Electron, D-226 TECH.retrait-lecture-seule), qui retire un lien du dossier lui-même et ne
 * parcourt jamais un dossier d'un autre volume (jonction de montage que Node ne voit pas comme un lien).
 */
/**
 * Chemin réel et plate-forme pour le contrôle de place du retrait d'un lot (`removeQuietly`) : ceux de Node pour le produit ;
 * un essai les remplace pour jouer une jonction que Node ne voit pas comme un lien.
 */
export const IMPORT_PLACE: { realpath?: (path: string) => string; platform?: NodeJS.Platform; deviceOf?: (path: string) => number | bigint } = {};

/**
 * `path` est-il à sa place ? Même volume que son dossier parent (revue des corrections d'ORCH, I1-a : un point de montage
 * sous Linux ou macOS, ou une jonction vers un volume sans lettre de lecteur sous Windows, dont le chemin réel ne se relève
 * pas, change de volume), et chemin réel égal à celui du dossier parent suivi de son nom (à la casse près sous Windows, à la
 * casse et à la forme Unicode près sous macOS : `samePlace`, D-231). Volume ou chemin réel qui ne se relève pas : à sa place (retrait comme avant).
 */
function atItsPlace(path: string): boolean {
  const deviceOf = IMPORT_PLACE.deviceOf ?? ((p: string) => lstatSync(p).dev);
  try {
    if (deviceOf(path) !== deviceOf(dirname(path))) return false;
  } catch {
    /* volume illisible : le chemin réel décide */
  }
  const real = IMPORT_PLACE.realpath ?? ((p: string) => realpathSync.native(p));
  let expected: string;
  let actual: string;
  try {
    expected = join(real(dirname(path)), basename(path));
    actual = real(path);
  } catch {
    return true;
  }
  return samePlace(actual, expected, IMPORT_PLACE.platform ?? process.platform);
}

function removeQuietly(path: string): void {
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (!st) return;
    if (st.isSymbolicLink()) {
      unlinkSync(path);
      return;
    }
    // Revue de D229-COPIES-SANS-LIEN (I1) : sous Windows, une jonction vers un chemin de volume (« \\??\\Volume{…}\\… »)
    // n'est pas vue comme un lien par Node ; son chemin réel n'est alors pas celui du dossier parent suivi de son nom. Une
    // telle entrée n'est jamais parcourue : seule l'entrée elle-même est retirée (rmdirSync retire une jonction sans
    // toucher à sa cible ; un vrai dossier non vide refuse et reste, sans conséquence). Chemin réel qui ne se relève pas :
    // retrait comme avant (jamais un reliquat de plus pour un dossier sain).
    if (st.isDirectory() && !atItsPlace(path)) {
      try {
        rmdirSync(path);
      } catch {
        /* l'entrée reste : rien n'est parcouru */
      }
      return;
    }
    removeTreeSync(path);
  } catch {
    /* sans conséquence : le fichier orphelin n'est référencé par aucun lot */
  }
}

/** Numéro de ticket et outil de chaque ligne du plan qui en porte un (S28, x-c-connecteurs), par indice de ligne. */
function planKeysOf(plan: readonly PlannedRow[]): Map<number, { key: string; source: string | null }> {
  return new Map(plan.filter((r) => r.externalKey).map((r) => [r.index, { key: r.externalKey!, source: r.externalSource }]));
}

/** Numéro et outil rangés avec le résultat d'une ligne : ceux du plan (exécution locale), sinon ceux de l'écriture transportée. */
function keyOfRow(
  planned: { key: string; source: string | null } | undefined,
  write: { externalKey: string | null; externalSource: string | null } | null | undefined,
): { external_key?: string; external_source?: string | null } {
  if (planned) return { external_key: planned.key, external_source: planned.source };
  return write?.externalKey ? { external_key: write.externalKey, external_source: write.externalSource } : {};
}

/** D-337 : nombre de lignes gardées qui portent des dates de référence (aperçu) ; rien sans elles. */
function referenceRowsOf(rows: readonly PlannedRow[]): { referenceRows?: number } {
  const n = rows.filter((r) => r.reference && (r.status === 'create' || r.status === 'update' || r.status === 'unchanged')).length;
  return n > 0 ? { referenceRows: n } : {};
}

/** D-337 : référence transportée par le lot (lignes gardées qui ont des dates de référence) ; rien sans elles. */
function referenceOf(rows: readonly PlannedRow[], fileName: string): { reference?: NonNullable<ImportApplyParams['reference']> } {
  const kept = rows.filter((r) => r.reference && (r.status === 'create' || r.status === 'update' || r.status === 'unchanged'));
  if (kept.length === 0) return {};
  const label = `Référence reprise de ${fileName}`.slice(0, 200);
  return { reference: { label, rows: kept.map((r) => ({ index: r.index, start: r.reference!.start, end: r.reference!.end })) } };
}
