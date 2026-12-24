/**
 * Moteur de synchronisation d'un tableur d'échange (UC-39), calcul pur.
 *
 * Comparaison à trois points pour chaque objet relié à une ligne et chaque champ associé : dernier état synchronisé
 * (base), valeur de Project OS, valeur du fichier.
 * - aucun écart → rien ;
 * - un seul côté a changé depuis la base → le **système maître** du champ fait foi : si c'est lui qui a changé, sa
 *   valeur est reportée de l'autre côté ; sinon la modification de l'autre côté est remplacée par la valeur du maître,
 *   ce que l'analyse montre et explique (jamais en silence) ;
 * - les deux côtés ont changé différemment → **conflit**, tranché un à un par un humain (garder Project OS, prendre
 *   le fichier, ignorer). Un conflit non tranché bloque sa ligne seulement ;
 * - sans base (première synchronisation, champ ajouté aux correspondances) → le maître fait foi.
 * Une cellule vide est une valeur : vider une cellule côté maître efface la valeur (sémantique distincte de l'import,
 * où une cellule vide conserve la valeur ; CH-26).
 *
 * Première synchronisation : export des objets du type, ou rapprochement avec un fichier existant par `buildPlan` de
 * l'import (référence puis titre), appliqué à la confirmation, jamais par politique (pour une source entrante : par le
 * titre seul, un titre porté par plusieurs objets ou enregistrements n'étant rapproché de rien, D-310 Q9) ; ensuite, une ligne n'est reconnue
 * que par son lien (référence écrite par cette connexion), jamais par son titre. Rapprochement sûr (tranche CF-E1a,
 * fiche `connecteurs-familles` §2.11) : une clé portée par plusieurs lignes, ou dont le seul lien désigne un objet qui
 * n'est plus sur ce poste, n'est rapprochée de rien ; une ligne sans lien dont la référence est celle d'un objet non
 * relié, ou qui a la forme des références Project OS de la méthode sans objet ici, n'écrit rien par défaut (« Relier la
 * ligne à cet objet » ou « Créer l'objet dans Project OS » sur choix) ; aucune référence n'est écrite si une autre
 * ligne la porte (`settleReferences`, `settleCreations`, `writtenDuplicateKeys`). Aucune suppression automatique : une
 * ligne disparue ou un objet supprimé est signalé, et ne disparaît que sur un choix explicite.
 *
 * Les contrôles du noyau sont expliqués par ses fonctions pures (`applyFieldPatch`, `initialFieldValues`,
 * `missingRequired`, `evaluateRules`, `checkTransition`) ; les écritures sont faites ensuite par les services du noyau,
 * qui refont ces contrôles.
 */
import type {
  ConnectorFieldChange,
  ConnectorResolution,
  ConnectorRowDecision,
  ConnectorSyncCounts,
  ConnectorSyncRow,
  SpreadsheetConfig,
  SyncChoices,
} from '../contracts/api/connectors';
import { CONNECTOR_MAX_ROWS, type ConnectorValueChoice } from '../contracts/api/connectors';
import { formatCount } from '../imports/csv';
import type { ImportWarningCode } from '../contracts/api/imports';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { applyFormulas } from '../domain/expressions';
import { applyFieldPatch, initialFieldValues, missingRequired } from '../domain/fields';
import { dependentIssues } from '../domain/field-rules';
import { findState, findWorkflow } from '../domain/method-model';
import { decideTransition } from '../domain/item-decisions';
import { evaluateRules } from '../domain/rules';
import { linkedResolver, type LinkedLink, type LinkedResolver } from '../domain/conditions';
import { checkTransition } from '../domain/workflow';
import { csvLines, csvVerbatim, type CsvVerbatim } from '../domain/csv';
import { buildPlan, columnValueChoices, isBlankRecord, normalizeLabel, statePath, type CsvRecord, type CsvTable } from '../imports';
import { connectorTargets, fieldOf, itemValue, readTarget, sameValue, showTarget, targetLabel, writeTarget, type TargetValue, type ValueContext } from './values';

/** Nombre lisible dans un message (« 5 000 », « 99 999 ») : l'aide commune de la lecture (`formatCount`, MC17-EC58-6, MC18-M-2, MC19-M-10). */
export const countText = formatCount;

/** Dernier état synchronisé d'un objet relié à une ligne du fichier. */
export interface SheetLink {
  itemId: string;
  /** Référence écrite dans la colonne des identifiants. */
  rowKey: string;
  /** Valeurs synchronisées par cible. */
  base: Record<string, TargetValue>;
}

/**
 * Tableau lu (logique de l'import) et, si le fichier existe, ses enregistrements bruts dans l'ordre du fichier (lignes
 * vides et en-tête compris, cellules telles qu'écrites) : tout ce qui n'est pas modifié est réécrit à l'identique.
 */
export type SheetTable = CsvTable & { raw?: { records: CsvRecord[]; delimiter: string } };

/**
 * Début du tableau d'un tableur d'échange (revue NOUVEAU-D-7) : index de l'enregistrement d'en-tête. Par défaut la
 * première ligne non vide ; si elle ne porte aucune des colonnes attendues (`labels` : colonne des références,
 * colonnes associées) alors qu'une des 20 premières lignes non vides en porte, c'est cette ligne : une ligne de titre
 * au-dessus du tableau reste alors telle quelle, hors du tableau (jamais écrite).
 */
export function headerStart(records: CsvRecord[], labels: string[]): number {
  const wanted = new Set(labels.map(normalizeLabel).filter((l) => l !== ''));
  if (!wanted.size) return 0;
  const matches = (r: CsvRecord) => r.cells.some((c) => wanted.has(normalizeLabel(c)));
  const filled = records.map((r, i) => ({ r, i })).filter((x) => !isBlankRecord(x.r)).slice(0, 20);
  if (!filled.length || matches(filled[0]!.r)) return 0;
  return filled.find((x) => matches(x.r))?.i ?? 0;
}

/** Partie du fichier réécrit : enregistrement inchangé (`raw`, recopié à l'octet près) ou cellules à écrire. */
export interface SheetPart {
  cells: (string | number | CsvVerbatim)[];
  raw?: string;
  /** Enregistrement d'origine (numéro de ligne du fichier) ; absent pour une ligne ajoutée (écriture XLSX, EC-30). */
  line?: number;
  /** Fin de ligne qui termine la partie (`''` : fin de fichier sans fin de ligne). */
  end: string;
}

/**
 * Vrai si réécrire les cellules d'un enregistrement (valeurs identiques, `csvVerbatim`) en changerait le texte :
 * guillemets retirés ou ajoutés, espaces de bord, fin de ligne dans une cellule. Sert à l'annoncer avant confirmation.
 */
export function recordNormalized(rec: CsvRecord, delimiter: string): boolean {
  if (rec.raw === undefined) return false;
  return csvLines([rec.cells.map((c) => csvVerbatim(c))], delimiter).slice(0, -2) !== rec.raw;
}

/** Texte du fichier : enregistrements inchangés recopiés tels quels, les autres écrits par `csvLines` (neutralisés). */
export function sheetText(parts: SheetPart[], delimiter: string): string {
  return parts.map((p) => (p.raw !== undefined ? p.raw : csvLines([p.cells], delimiter).slice(0, -2)) + p.end).join('');
}

/**
 * Marqueur d'une base de lien dont la comparaison a été réinitialisée (`connectors.rekeyLinks`, CF-FINALISATION T1 = CF-Tb ;
 * fiche `connecteurs-familles` §2.20 point 7) : aucune empreinte de l'ancienne clé n'est plus comparable. **Lu seulement quand
 * `fingerprint` est donnée** (source entrante) : un tableur ou un agenda compare des valeurs, et « rekeyed » y est une valeur.
 */
export const REKEYED_BASE = 'rekeyed';

export interface SheetInput {
  /**
   * Tableau entrant (rien n'est jamais écrit dans le fichier ni la source ; identifiant exact, aucun rapprochement par
   * référence ; tous les maîtres valent la source) : `calendar-incoming`, agenda local entrant (clé `UID`, annulations,
   * aucun rapprochement par titre) ; `incoming`, source d'enregistrements entrante (tranche CF1a, fiche
   * `connecteurs-familles` §2.3 : clé donnée par la configuration, l'identifiant distant), rapprochée par le titre au
   * premier échange seulement (outil connecté remplacé, D-310 Q9).
   */
  mode?: 'calendar-incoming' | 'incoming';
  /**
   * Empreinte d'une valeur (source entrante, D-CF-12 ; tranche CF-Ta de la fiche `connecteurs-familles`) : donnée, la base
   * des liens est faite d'empreintes (`hmac1:…`), jamais montrée ; le changement de chaque côté se lit en comparant
   * l'empreinte de la valeur à la base, et la base nouvelle reçoit l'empreinte de la valeur retenue. Absente : comparaison
   * par valeurs, comme toujours pour un tableur ou un agenda.
   */
  fingerprint?: (target: string, value: TargetValue | undefined) => string;
  cancelledKeys?: ReadonlySet<string>;
  def: MethodDefinition;
  type: ObjectTypeDef;
  config: SpreadsheetConfig;
  /** Tableau lu ; `null` si le fichier n'existe pas. */
  table: SheetTable | null;
  /**
   * Le fichier existe mais n'a pas pu être lu (cause déjà expliquée par l'appelant : format, feuille absente, fichier
   * verrouillé…) : aucune conclusion n'est tirée de son contenu (ni « fichier vide », ni colonne absente).
   */
  unreadable?: boolean;
  /** Objets du projet, supprimés compris. */
  items: Item[];
  /**
   * Source entrante (D-310 Q9) : objets reliés à une **autre** connexion active du projet → nom de cette connexion. Un tel
   * objet n'est jamais rapproché par son titre (il serait suivi par deux sources). Absent : aucun.
   */
  followedElsewhere?: ReadonlyMap<string, string>;
  links: SheetLink[];
  /**
   * Liens du projet (table des liens), pour les conditions de transition `linked` par genre de lien. Absents : une
   * telle condition échoue avec un message clair (jamais un passage silencieux) ; la voie par champ `reference`
   * n'en a pas besoin. À fournir par l'appelant (demande au coordinateur, fiche SCR-A1).
   */
  projectLinks?: LinkedLink[];
  /** Aucune synchronisation réussie auparavant. */
  first: boolean;
  choices: SyncChoices;
  projectWritable: boolean;
  fileName: string;
  currentPhase: string | null;
  /** Jour local (AAAA-MM-JJ), pour prévoir les mises à jour automatiques d'un changement de statut (D-596) ; absent : une telle ligne est signalée. */
  today?: string;
}

/** Écriture dans Project OS prévue pour une ligne. */
export type SheetProjectOp =
  | { kind: 'update'; itemId: string; rev: number; title?: string; fields: FieldValues; phase?: string | null; path: string[] }
  | { kind: 'create'; title: string; fields: FieldValues; phase?: string | null; path: string[]; sourceLabel: string }
  | { kind: 'delete'; itemId: string; rev: number };

/**
 * Écriture prévue dans le fichier : `set` (cellules modifiées et, si `id`, la référence), `fill` (toutes les cellules
 * associées reprises de l'objet après écriture, seulement celles qui diffèrent, et la référence ; ligne ajoutée si
 * elle n'existe pas), `remove` (ligne retirée, sur choix explicite).
 */
export type SheetFileOp = { kind: 'set'; values: Record<string, TargetValue>; id: boolean } | { kind: 'fill' } | { kind: 'remove' };

/** Nouveau lien : base donnée, base reprise de l'objet après écriture, ou lien retiré. */
export type SheetLinkOp = { kind: 'set'; base: Record<string, TargetValue> } | { kind: 'fromItem' } | { kind: 'unlink' };

export interface PlannedSheetRow extends ConnectorSyncRow {
  /** Index de la ligne dans `table.rows` (`null` : absente du fichier). */
  fileIndex: number | null;
  op: SheetProjectOp | null;
  fileOp: SheetFileOp | null;
  linkOp: SheetLinkOp | null;
  /**
   * Indicateur interne (CF-E1a, R3 h), jamais publié : création, hors première synchronisation, qui remplacerait dans le
   * fichier un identifiant non vide (autre outil ou autre méthode). Le service en compte les lignes pour la politique.
   */
  replacesId?: boolean;
}

export interface SheetPlan {
  rows: PlannedSheetRow[];
  /** Valeurs lues dans les colonnes de statut, de phase ou d'option, et leur correspondance (C-J-7). */
  valueChoices: ConnectorValueChoice[];
  problems: string[];
  warnings: string[];
  counts: ConnectorSyncCounts;
  decisionsTaken: number;
  /**
   * CF-E1a (R4, R5) : clés (majuscules) des lignes dont la référence n'est pas réécrite par l'application, avec leur
   * ligne. Le service y contrôle la référence d'un objet créé (règle R5).
   */
  fixedKeys: Map<string, number>;
}

const MASTER_LABEL = { project: 'Project OS', file: 'le fichier' } as const;

/** Codes d'avertissement de `buildPlan` montrés tels quels à la première synchronisation. */
const KEPT_PLAN_WARNINGS = new Set<ImportWarningCode>(['other_type_ref', 'same_title_other_ref', 'ambiguous_title']);

/** Index d'une colonne par son intitulé (sans accents ni casse), -1 si absente. */
export function columnIndex(headers: string[], column: string): number {
  const exact = headers.indexOf(column);
  if (exact >= 0) return exact;
  const k = normalizeLabel(column);
  return headers.findIndex((h) => normalizeLabel(h) === k);
}

/** Problèmes de configuration d'un tableur d'échange (cibles inconnues, doublons, titre non associé). */
export function configProblems(def: MethodDefinition, type: ObjectTypeDef, config: SpreadsheetConfig): string[] {
  const problems: string[] = [];
  const targets = new Map(connectorTargets(def, type).map((t) => [t.key, t]));
  const seenTargets = new Set<string>();
  const seenColumns = new Set<string>([normalizeLabel(config.idColumn)]);
  for (const f of config.fields) {
    if (!targets.has(f.target)) problems.push(`« ${f.target} » n’est pas un champ saisissable du type « ${type.label} ».`);
    if (seenTargets.has(f.target)) problems.push(`« ${targetLabel(type, f.target)} » est associé à plusieurs colonnes : gardez-en une seule.`);
    seenTargets.add(f.target);
    const c = normalizeLabel(f.column);
    if (seenColumns.has(c)) problems.push(`La colonne « ${f.column} » est utilisée deux fois (ou porte le nom de la colonne des références).`);
    seenColumns.add(c);
  }
  if (!seenTargets.has('title')) problems.push('Associez une colonne au titre : il identifie les objets pour les personnes et il est obligatoire à la création.');
  return problems;
}

interface CheckResult {
  errors: string[];
  warnings: string[];
  path: string[];
  decisionTaken: boolean;
  state: ConnectorSyncRow['state'];
}

/**
 * Contrôle, par les fonctions pures du noyau, d'une écriture dans Project OS : valeurs, champs obligatoires, contrôles
 * bloquants de la méthode, puis chaque étape du workflow jusqu'au statut visé (conditions de transition).
 */
function checkWrite(
  linked: LinkedResolver,
  today: string | undefined,
  def: MethodDefinition,
  type: ObjectTypeDef,
  current: { title: string; state: string | null; fields: FieldValues } | null,
  patch: Record<string, TargetValue>,
  emptyFieldsExplicit = false,
): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const workflow = findWorkflow(def, type.key);
  const title = 'title' in patch ? String(patch.title ?? '').trim() : current?.title ?? '';
  const fieldPatch = Object.fromEntries(Object.entries(patch).filter(([k]) => k.startsWith('field:')).map(([k, v]) => [k.slice(6), v]));
  const normalized = current
    ? applyFieldPatch(type.fields, current.fields, fieldPatch)
    : initialFieldValues(
        type.fields,
        Object.fromEntries(Object.entries(fieldPatch).filter(([, v]) => emptyFieldsExplicit || v !== null)),
      );
  errors.push(...normalized.issues.map((i) => i.message));
  const values = applyFormulas(type.fields, normalized.values, title);
  if (!title) errors.push(current ? 'Le titre ne peut pas être vidé.' : 'Titre vide : la ligne ne peut pas créer d’objet.');
  const startState = current ? current.state : workflow?.initial ?? null;
  errors.push(...missingRequired(type.fields, values, { title, state: startState }).map((i) => i.message), ...dependentIssues(type.fields, values, Object.keys(fieldPatch)).map((i) => i.message));
  if (errors.length === 0) errors.push(...evaluateRules(type, { title, state: startState, fields: values }).errors.map((e) => e.message));

  let path: string[] = [];
  let finalValues = values;
  let state: CheckResult['state'] = null;
  if ('state' in patch && errors.length === 0 && workflow) {
    const to = patch.state;
    if (to === null) errors.push('Le statut ne peut pas être vidé.');
    else if (to !== startState) {
      const p = statePath(workflow, startState, String(to));
      const label = (k: string | null) => findState(workflow, k)?.label ?? k ?? '';
      if (p === null) errors.push(`Le statut « ${label(String(to))} » n’est pas atteignable depuis « ${label(startState)} » selon les statuts du type.`);
      else {
        let cur = startState;
        for (const step of p) {
          const check = checkTransition(workflow, { title, state: cur, fields: finalValues, category: findState(workflow, cur)?.category ?? null }, step, type.fields, type.key, linked);
          if (!check.allowed) {
            errors.push(`Passage de « ${label(cur)} » à « ${label(step)} » impossible : ${check.reasons.join(' ; ')}`);
            break;
          }
          // Champs demandés, mises à jour automatiques (D-596) et contrôles du type : la décision du service, avec le commentaire de l'import.
          const decision = decideTransition({ workflow, type, item: { title, state: cur, fields: finalValues }, to: step, comment: 'Import', linked, today, me: 'Import' });
          if (!decision.allowed) {
            errors.push(`Passage à « ${label(step)} » impossible : ${decision.reasons.join(' ; ')}`);
            break;
          }
          finalValues = decision.values;
          cur = step;
        }
        if (errors.length === 0) {
          path = p;
          state = { from: label(startState), to: label(String(to)), steps: p.map((k) => label(k)) };
        }
      }
    }
  }
  const finalState = path.length ? path[path.length - 1]! : startState;
  const category = findState(workflow, finalState)?.category ?? null;
  if (errors.length === 0) {
    warnings.push(...evaluateRules(type, { title, state: finalState, fields: finalValues, category }).warnings.map((w) => `Alerte de la méthode : ${w.message}`));
  }
  const decisionTaken = errors.length === 0 && type.traits.includes('decision') && category === 'done' && (current ? path.length > 0 : finalState !== null);
  if (decisionTaken) warnings.push(`Décision qui arrive dans l’état « ${findState(workflow, finalState)?.label ?? finalState} » : confirmation distincte demandée.`);
  return { errors, warnings, path, decisionTaken, state };
}

function chosen(allowed: ConnectorRowDecision[], proposed: ConnectorRowDecision, requested: ConnectorRowDecision | undefined): ConnectorRowDecision {
  return requested && allowed.includes(requested) ? requested : proposed;
}

/** Liens du projet de la synchronisation en cours, par contexte (même règle que `itemLinkedResolver` du service des objets). */
const PROJECT_LINKS = new WeakMap<ValueContext, readonly LinkedLink[] | undefined>();
function linkedOf(ctx: ValueContext, itemId: string | null): LinkedResolver {
  // Un objet à créer n'a encore aucun lien : la voie « lien » est alors évaluée sur une table vide.
  return linkedResolver(ctx.def, itemId, { items: ctx.items, links: itemId === null ? [] : PROJECT_LINKS.get(ctx) });
}

/** Tableau entrant (agenda local ou source d'enregistrements) : rien n'est écrit dans le fichier ni dans la source. */
const isIncoming = (input: Pick<SheetInput, 'mode'>) => input.mode === 'calendar-incoming' || input.mode === 'incoming';

export function planSheetSync(input: SheetInput): SheetPlan {
  const { def, type, config, table, items, first, choices } = input;
  const calendarIncoming = input.mode === 'calendar-incoming';
  const incoming = calendarIncoming || input.mode === 'incoming';
  const what = calendarIncoming ? 'Agenda entrant' : 'Source entrante';
  const keyOf = (key: string) => incoming ? key : key.toUpperCase();
  const ctx: ValueContext = { def, type, items, valueMappings: config.valueMappings, today: input.today };
  PROJECT_LINKS.set(ctx, input.projectLinks);
  const problems = [...configProblems(def, type, config)];
  if (calendarIncoming && (config.idColumn !== 'UID' || config.fields.some((f) => f.master !== 'file'))) problems.push('Agenda entrant : UID est la clé et le fichier est maître des champs associés.');
  // Source seulement (mode `incoming`) : des liens gardés en empreinte ne se comparent pas sans la clé de la connexion ;
  // jamais une comparaison silencieuse qui verrait « tout a changé ». Hors des sources, le marqueur n'est jamais lu : une
  // valeur qui commence par `hmac1:` y est une valeur.
  if (input.mode === 'incoming' && !input.fingerprint && input.links.some((l) => Object.values(l.base).some((v) => typeof v === 'string' && v.startsWith('hmac1:'))))
    problems.push('Clé de comparaison absente : les liens de cette connexion sont gardés en empreinte.');
  if (input.mode === 'incoming' && config.fields.some((f) => f.master !== 'file')) problems.push('Source entrante : la source est maître de tous les champs associés.');
  if (incoming && Object.values(choices.conflicts ?? {}).some((choice) => choice === 'project')) problems.push(`${what} : prenez la valeur ${calendarIncoming ? 'du fichier' : 'de la source'} ou ignorez le conflit ; ${calendarIncoming ? 'le fichier' : 'la source'} ne peut pas être réécrit${calendarIncoming ? '' : 'e'}.`);
  if (incoming && Object.values(choices.rows ?? {}).some((choice) => !['create', 'skip', 'keep', ...(input.mode === 'incoming' && first ? ['link'] : [])].includes(choice))) problems.push(`${what} : aucune écriture ${calendarIncoming ? 'du fichier' : 'de la source'} ni suppression d’objet n’est permise.`);
  const warnings: string[] = [];
  if (!input.projectWritable) problems.push('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable, la synchronisation est impossible.');

  /* ------------------------------------------------------------------------ Colonnes du fichier */
  const headers = table?.headers ?? [];
  const idIdx = table ? columnIndex(headers, config.idColumn) : -1;
  const colIdx = new Map(config.fields.map((f) => [f.target, table ? columnIndex(headers, f.column) : -1]));
  if (input.unreadable) {
    // Cause déjà rendue par l'appelant : rien d'autre à dire du contenu.
  } else if (!table) {
    if (!first || incoming) problems.push(`Le fichier d’échange « ${input.fileName} » est introuvable (déplacé, renommé ou supprimé ?) : rien n’est écrit. Rétablissez-le ou modifiez le chemin de la connexion.`);
  } else {
    for (const issue of table.issues) problems.push(issue.message);
    if (table.headers.length === 0) {
      if (!first) problems.push('Le fichier d’échange est vide : aucune ligne d’en-tête.');
    }
    if (idIdx < 0 && table.headers.length) {
      if (first) warnings.push(`La colonne des références « ${config.idColumn} » sera ajoutée au fichier.`);
      else problems.push(`La colonne des références « ${config.idColumn} » est absente du fichier : les lignes ne peuvent plus être reconnues. Rétablissez-la.`);
    }
    for (const f of config.fields) {
      if (colIdx.get(f.target)! >= 0 || table.headers.length === 0) continue;
      if (f.master === 'file') problems.push(`La colonne « ${f.column} » est absente du fichier, alors que le fichier est maître de « ${targetLabel(type, f.target)} ».`);
      else warnings.push(`La colonne « ${f.column} » sera ajoutée au fichier (Project OS est maître de « ${targetLabel(type, f.target)} »).`);
    }
    if (table.rows.length > CONNECTOR_MAX_ROWS) problems.push(`Le fichier contient ${countText(table.rows.length)} lignes : la limite est de ${countText(CONNECTOR_MAX_ROWS)}.`);
  }

  /* --------------------------------------------------------------- Rapprochement lignes ↔ objets */
  const typeItems = items.filter((i) => i.typeKey === type.key);
  const itemById = new Map(items.map((i) => [i.id, i]));
  const linkByItem = new Map(input.links.map((l) => [l.itemId, l]));
  const pairs = new Map<number, { item: Item; by: 'link' | 'ref' | 'title' }>();
  const rowNotes = new Map<number, { errors: string[]; warnings: string[]; proposeSkip: boolean }>();
  const note = (i: number) => {
    let n = rowNotes.get(i);
    if (!n) rowNotes.set(i, (n = { errors: [], warnings: [], proposeSkip: false }));
    return n;
  };
  const paired = new Set<string>();
  const cellsOf = (i: number): string[] => table!.rows[i]!.cells;
  // CF-E1a (R2) : clés ambiguës, lignes retenues (aucun rapprochement, aucune écriture) et leur motif.
  const heldKeys = new Map<string, string>();
  const heldLines = new Map<number, { why: string; error: boolean }>();
  // CF-E1a (R3 d) : lignes dont la référence a la forme des références Project OS d'un type de la méthode (préfixe-n),
  // sans objet disponible ici.
  const foreignRefLines = new Map<number, string>();
  const typeOfPrefix = new Map(def.objectTypes.map((t) => [t.refPrefix.toUpperCase(), t.label]));
  const refShape = new RegExp(`^(${[...typeOfPrefix.keys()].join('|')})-[1-9][0-9]*$`, 'i');
  const refShaped = (k: string) => refShape.test(k.trim());
  const otherType = (k: string): string | null => {
    const prefix = k.trim().toUpperCase().replace(/-[0-9]+$/, '');
    return prefix === type.refPrefix.toUpperCase() ? null : typeOfPrefix.get(prefix) ?? null;
  };

  if (table && problems.length === 0) {
    table.rows.forEach((r, i) => {
      if (r.issue) note(i).errors.push(r.issue);
    });
    if (first && !incoming) {
      // Première synchronisation avec un fichier existant : rapprochement de l'import (référence, puis titre).
      const mapping = headers.map((_, ci) => (ci === idIdx ? 'ref' : config.fields.find((f) => colIdx.get(f.target) === ci)?.target ?? ''));
      const plan = buildPlan({
        table,
        def,
        type,
        existing: items.filter((i) => !i.deletedAt),
        currentPhase: input.currentPhase,
        settings: { mapping, ...(config.valueMappings ? { valueMappings: config.valueMappings } : {}) },
        fileName: input.fileName,
      });
      for (const row of plan.rows) {
        const n = note(row.index);
        // Avertissements du plan repris par leur code (NOUVEAU-J-3), jamais par leur texte. Ceux que la synchronisation
        // formule elle-même sont écartés : doublons (ci-dessous), référence inconnue (message de la ligne nouvelle),
        // décision prise et règles de la méthode (contrôlées par la synchronisation).
        for (const w of row.warningDetails) {
          if (KEPT_PLAN_WARNINGS.has(w.code)) n.warnings.push(w.message);
        }
        if (row.duplicateOf !== null) {
          n.proposeSkip = true;
          n.warnings.push(`Doublon probable de la ligne ${row.duplicateOf} : ignorée par défaut.`);
        }
        if (row.match && row.duplicateOf === null && !paired.has(row.match.itemId)) {
          pairs.set(row.index, { item: itemById.get(row.match.itemId)!, by: row.match.by === 'external' ? 'ref' : row.match.by });
          paired.add(row.match.itemId);
        }
      }
    } else {
      // CF-E1a (R1 à R3). Lien orphelin : son objet n'est pas dans les objets du projet sur ce poste (retiré par
      // un réalignement). Clé ambiguë : portée par plusieurs lignes (R2 a), n'ayant qu'un lien orphelin (R2 b) ou
      // plusieurs liens vivants (R2 c) ; aucune ligne de cette clé n'est rapprochée ni recréée.
      const keyAt = (i: number): string => (idIdx >= 0 ? (incoming ? table.rows[i]!.cells[idIdx]! : table.rows[i]!.cells[idIdx]!.trim()) : '');
      const linesByKey = new Map<string, number[]>();
      table.rows.forEach((_, i) => {
        const key = keyAt(i);
        if (!key) return;
        const at = linesByKey.get(keyOf(key));
        if (at) at.push(i);
        else linesByKey.set(keyOf(key), [i]);
      });
      const liveByKey = new Map<string, SheetLink[]>();
      const orphanKeys = new Set<string>();
      for (const l of input.links) {
        const k = keyOf(l.rowKey);
        if (!itemById.has(l.itemId)) {
          orphanKeys.add(k);
          continue;
        }
        const at = liveByKey.get(k);
        if (at) at.push(l);
        else liveByKey.set(k, [l]);
      }
      // Outil connecté remplacé (D-310 Q9, mandat D-288 x-c-titre) : au premier échange d'une source entrante, et à lui
      // seul, un enregistrement sans lien est rapproché par son titre d'un élément déjà repris d'un outil (import ou autre
      // connexion), comme l'import et les tableurs (règle `byTitle` de `buildPlan` : titre normalisé, objets du type non
      // supprimés). Chaque rapprochement se refuse ligne par ligne (« Créer l'objet dans Project OS » : créé à part).
      // Jamais au hasard : un titre porté par plusieurs éléments, ou par plusieurs enregistrements, n'est rapproché de rien ;
      // la ligne le dit et est ignorée par défaut (créée seulement sur choix). Un titre dont un élément est encore suivi par
      // une autre connexion active (sources en parallèle, pas un remplacement) n'est rapproché de rien non plus : la ligne le
      // dit, la création reste proposée. Après le premier échange, rien de tout cela : un enregistrement nouveau est une
      // création ordinaire. Appliqué à la confirmation seulement (première synchronisation, catégorie
      // `first_synchronisation`) ; le lien posé garde ensuite le numéro du nouvel outil (`incomingUids`).
      const sourceTitles = input.mode === 'incoming' && first && (colIdx.get('title') ?? -1) >= 0;
      const unlinkedSource: number[] = [];
      const unlinkedByRef = new Map(typeItems.filter((it) => !it.deletedAt && !linkByItem.has(it.id)).map((it) => [it.ref.toUpperCase(), it]));
      for (const [k, lines] of linesByKey) {
        const live = liveByKey.get(k) ?? [];
        const key = keyAt(lines[0]!);
        let held: { why: string; error: boolean } | null = null;
        if (lines.length > 1) {
          held = { error: true, why: `Référence « ${key} » en double : lignes ${lines.map((i) => table.rows[i]!.line).join(', ')}. Aucune de ces lignes n’est rapprochée d’un objet ; rien n’est écrit pour elles. Retirez ou corrigez les lignes en trop.` };
        } else if (live.length === 0 && orphanKeys.has(k)) {
          held = {
            error: false,
            why: calendarIncoming
              ? 'Événement relié à un objet qui n’est plus sur ce poste (retiré par un réalignement) : il n’est ni rapproché d’un autre objet ni recréé. Rien n’est écrit pour lui.'
              : incoming
              ? 'Enregistrement de la source relié à un objet qui n’est plus sur ce poste (retiré par un réalignement) : il n’est ni rapproché d’un autre objet ni recréé. Rien n’est écrit pour lui.'
              : 'Ligne reliée à un objet qui n’est plus sur ce poste (retiré par un réalignement) : elle n’est ni rapprochée d’un autre objet ni recréée. Rien n’est écrit pour elle. Pour la reprendre, retirez-la du fichier ou videz sa référence.',
          };
        } else if (live.length > 1) {
          held = { error: true, why: `Référence « ${key} » reliée à plusieurs objets : la ligne n’est rapprochée d’aucun d’eux ; rien n’est écrit pour elle.` };
        }
        if (held) {
          heldKeys.set(k, held.error ? `ligne${lines.length > 1 ? 's' : ''} ${lines.map((i) => table.rows[i]!.line).join(', ')}, en erreur` : `ligne ${table.rows[lines[0]!]!.line}, reliée à un objet qui n’est plus sur ce poste`);
          for (const i of lines) heldLines.set(i, held);
          // Objets reliés sous cette clé : ni « disparus du fichier », ni ajoutés.
          for (const l of live) paired.add(l.itemId);
          continue;
        }
        const i = lines[0]!;
        const linked = live[0] ? itemById.get(live[0].itemId) : undefined;
        if (linked) {
          pairs.set(i, { item: linked, by: 'link' });
          paired.add(linked.id);
          continue;
        }
        const byRef = incoming ? undefined : unlinkedByRef.get(k);
        if (byRef) {
          pairs.set(i, { item: byRef, by: 'ref' });
          paired.add(byRef.id);
          continue;
        }
        if (incoming) {
          if (sourceTitles) unlinkedSource.push(i);
          continue;
        }
        // CF-E1a (R3 d) : une référence de la forme des références Project OS de ce type, qu'aucun objet disponible
        // ici ne porte, a pu être écrite depuis un autre poste ou un autre espace : pas de création par défaut.
        if (refShaped(key)) {
          foreignRefLines.set(i, key.trim());
          continue;
        }
        note(i).warnings.push(`Référence « ${key} » inconnue pour ce type : la ligne est traitée comme une nouvelle ligne.`);
      }
      if (unlinkedSource.length) {
        const titleIdx = colIdx.get('title')!;
        const byTitle = new Map<string, Item[]>();
        for (const it of typeItems) {
          // Éléments déjà repris d'un outil (import ou connexion) seulement : un élément saisi dans Project OS reste à part
          // (R-8 des sources, `connectors-rest.test.ts`). Un élément déjà relié à cette connexion n'est jamais repris par
          // titre (garde : au premier échange, aucun lien n'existe encore).
          if (it.deletedAt || paired.has(it.id) || linkByItem.has(it.id) || (it.origin.kind !== 'import' && it.origin.kind !== 'connector')) continue;
          const k = normalizeLabel(it.title);
          byTitle.set(k, [...(byTitle.get(k) ?? []), it]);
        }
        const recordsByTitle = new Map<string, number[]>();
        for (const i of unlinkedSource) {
          const k = normalizeLabel(cellsOf(i)[titleIdx] ?? '');
          if (k) recordsByTitle.set(k, [...(recordsByTitle.get(k) ?? []), i]);
        }
        for (const [k, lines] of recordsByTitle) {
          const same = byTitle.get(k) ?? [];
          if (same.length === 0) continue;
          const refs = same.map((it) => it.ref).join(', ');
          const elsewhere = [...new Set(same.map((it) => input.followedElsewhere?.get(it.id)).filter((label): label is string => label !== undefined))];
          let skip = true;
          let why: string | null = null;
          if (elsewhere.length) {
            // Contrôle d'abord, pour un titre unique, ambigu ou en double : deux sources en parallèle, pas un remplacement.
            skip = false;
            const names = elsewhere.map((l) => `« ${l} »`).join(', ');
            why = `${refs} ${same.length > 1 ? 'portent' : 'porte'} déjà ce titre et ${elsewhere.length > 1 || same.length > 1 ? 'restent suivis' : 'reste suivi'} par la connexion ${names} : aucun rapprochement proposé. Si cette connexion remplace ${names}, retirez ${names} puis analysez à nouveau ; sinon, l’enregistrement est créé à part.`;
          } else if (same.length > 1) why = `${same.length} objets repris d’un outil portent déjà ce titre (${refs}) : aucun rapprochement proposé.`;
          else if (lines.length > 1) why = `${lines.length} enregistrements de la source portent le titre de ${refs} : aucun rapprochement proposé.`;
          if (why) {
            for (const i of lines) {
              const n = note(i);
              n.proposeSkip ||= skip;
              n.warnings.push(skip ? `${why} Ignorée par défaut : créez l’objet seulement s’il s’agit d’un autre élément.` : why);
            }
            continue;
          }
          pairs.set(lines[0]!, { item: same[0]!, by: 'title' });
          paired.add(same[0]!.id);
        }
      }
    }
  }

  /* ---------------------------------------------------------------------------------- Lignes */
  const rows: PlannedSheetRow[] = [];
  const blocked = problems.length > 0;
  const base = (over: Partial<PlannedSheetRow> & Pick<PlannedSheetRow, 'id' | 'kind' | 'title' | 'status'>): PlannedSheetRow => ({
    line: null,
    itemId: null,
    ref: null,
    changes: [],
    state: null,
    decision: null,
    allowed: [],
    errors: [],
    warnings: [],
    decisionTaken: false,
    fileIndex: null,
    op: null,
    fileOp: null,
    linkOp: null,
    ...over,
  });
  const cancelled = (i: number) => calendarIncoming && input.cancelledKeys?.has(cellsOf(i)[idIdx]!);
  const cancelledRow = (i: number, item?: Item) => base({
    id: item ? `item:${item.id}` : `line:${table!.rows[i]!.line}`, kind: 'event',
    title: item?.title ?? cellsOf(i)[columnIndex(headers, 'Titre')] ?? '(sans titre)',
    itemId: item?.id ?? null, ref: item?.ref ?? null, line: table!.rows[i]!.line, fileIndex: i,
    status: 'signal', warnings: ['Événement annulé dans l’agenda : aucun objet créé, modifié ou supprimé. Examinez l’objet dans Project OS.'],
  });

  if (!blocked) {
    // 1. Lignes reliées ou rapprochées.
    if (table) {
      table.rows.forEach((r, i) => {
        const pair = pairs.get(i);
        if (!pair) return;
        const n = rowNotes.get(i);
        if (pair.by === 'title' && input.mode === 'incoming') {
          // Source entrante, premier échange (D-310 Q9) : rapprochement par titre refusable ligne par ligne, sous l'identifiant
          // de la ligne (`line:<n>`), le même que la création à part.
          const titled: ConnectorRowDecision[] = ['link', 'create'];
          const decision = chosen(titled, 'link', choices.rows?.[`line:${r.line}`]);
          if (decision === 'create') {
            const fresh = newFileRow(ctx, input, r.line, i, cellsOf(i), idIdx, colIdx, n);
            fresh.warnings.unshift(`Créée à part par votre choix : non rapprochée de ${pair.item.ref} (« ${pair.item.title} »), qui porte le même titre.`);
            if (fresh.allowed.length) fresh.allowed = ['link', ...fresh.allowed];
            rows.push(fresh);
            return;
          }
          const matched = compareRow(ctx, input, pair.item, r.line, i, cellsOf(i), idIdx, colIdx, null, pair.by, n);
          if (matched.status !== 'error') {
            matched.id = `line:${r.line}`;
            matched.allowed = titled;
            matched.decision = 'link';
            matched.warnings.push('Ce n’est pas le même élément ? Choisissez « Créer l’objet dans Project OS » : l’enregistrement sera créé à part.');
          }
          rows.push(matched);
          return;
        }
        const planned = cancelled(i) ? cancelledRow(i, pair.item) : pair.item.deletedAt
          ? deletedRow(pair.item, r.line, i, n?.warnings ?? [], choices, incoming, calendarIncoming)
          : compareRow(ctx, input, pair.item, r.line, i, cellsOf(i), idIdx, colIdx, linkByItem.get(pair.item.id) ?? null, pair.by, n);
        rows.push(!first && pair.by === 'ref' && planned.kind === 'matched' ? refMatchRow(planned, pair.item, choices) : planned);
      });
    }
    // 2. Objets reliés dont la ligne a disparu du fichier.
    for (const link of input.links) {
      const item = itemById.get(link.itemId);
      if (!item || item.deletedAt || paired.has(item.id)) continue;
      const allowed: ConnectorRowDecision[] = incoming ? ['keep'] : ['keep', 'restore_row', 'delete_item', 'unlink'];
      const decision = chosen(allowed, 'keep', choices.rows?.[`item:${item.id}`]);
      rows.push(
        base({
          id: `item:${item.id}`,
          kind: 'missing_in_file',
          itemId: item.id,
          ref: item.ref,
          title: item.title,
          status: decision === 'restore_row' ? 'create' : decision === 'delete_item' ? 'remove' : 'signal',
          allowed,
          decision,
          warnings: [
            calendarIncoming ? `L’événement relié à ${item.ref} a disparu de l’agenda : objet conservé, absence signalée à nouveau à la prochaine analyse.` : incoming ? `L’enregistrement relié à ${item.ref} n’est plus dans la source : objet conservé, jamais supprimé ; absence signalée à nouveau à la prochaine analyse.` : `La ligne de ${item.ref} a disparu du fichier. Rien n’est supprimé sans votre choix : garder (signalé à nouveau), remettre la ligne, supprimer l’objet ou ne plus le synchroniser.`,
          ],
          op: decision === 'delete_item' ? { kind: 'delete', itemId: item.id, rev: item.rev } : null,
          fileOp: decision === 'restore_row' ? { kind: 'fill' } : null,
          linkOp: decision === 'restore_row' ? { kind: 'fromItem' } : decision === 'delete_item' || decision === 'unlink' ? { kind: 'unlink' } : null,
        }),
      );
    }
    // 3. Objets du type encore jamais synchronisés : ajoutés au fichier.
    for (const item of incoming ? [] : typeItems) {
      if (item.deletedAt || paired.has(item.id) || linkByItem.has(item.id)) continue;
      const heldAt = heldKeys.get(keyOf(item.ref));
      if (heldAt) {
        rows.push(base({ id: `item:${item.id}`, kind: 'new_in_project', itemId: item.id, ref: item.ref, title: item.title, status: 'signal', allowed: ['keep'], decision: 'keep',
          warnings: [`La référence ${item.ref} figure déjà dans le fichier (${heldAt}) : objet non ajouté au fichier.`] }));
        continue;
      }
      const allowed: ConnectorRowDecision[] = ['add', 'skip'];
      const decision = chosen(allowed, 'add', choices.rows?.[`item:${item.id}`]);
      rows.push(
        base({
          id: `item:${item.id}`,
          kind: 'new_in_project',
          itemId: item.id,
          ref: item.ref,
          title: item.title,
          status: decision === 'add' ? 'create' : 'skip',
          allowed,
          decision,
          changes: config.fields
            .map((f) => ({ f, v: itemValue(item, f.target) }))
            .filter(({ v }) => v !== null)
            .map(({ f, v }) => fieldChange(ctx, f, null, showTarget(ctx, f.target, v), '', showTarget(ctx, f.target, v), 'to_file', null, null, null)),
          fileOp: decision === 'add' ? { kind: 'fill' } : null,
          linkOp: decision === 'add' ? { kind: 'fromItem' } : null,
        }),
      );
    }
    // 4. Lignes nouvelles du fichier : création d'objets.
    if (table) {
      table.rows.forEach((r, i) => {
        if (pairs.has(i)) return;
        const held = heldLines.get(i);
        if (held) {
          const ti = colIdx.get('title') ?? -1;
          const errors = [...(rowNotes.get(i)?.errors ?? []), ...(held.error ? [held.why] : [])];
          rows.push(base({ id: `line:${r.line}`, kind: 'new_in_file', line: r.line, fileIndex: i, title: (ti >= 0 ? cellsOf(i)[ti]?.trim() : '') || '(sans titre)',
            status: errors.length ? 'error' : 'signal', allowed: errors.length ? [] : ['keep'], decision: errors.length ? null : 'keep', errors, warnings: held.error ? [] : [held.why] }));
          return;
        }
        const fresh = cancelled(i) ? cancelledRow(i) : newFileRow(ctx, input, r.line, i, cellsOf(i), idIdx, colIdx, rowNotes.get(i));
        const foreign = foreignRefLines.get(i);
        if (foreign !== undefined) {
          rows.push(foreignRefRow(fresh, foreign, choices, otherType(foreign), type.label));
          return;
        }
        if (first && !incoming && fresh.op?.kind === 'create' && idIdx >= 0 && refShaped(cellsOf(i)[idIdx]!)) {
          const k = cellsOf(i)[idIdx]!.trim();
          const other = otherType(k);
          fresh.warnings.unshift(`Première synchronisation : la référence ${k} a la forme des références Project OS ${other ? `du type « ${other} »` : 'de ce type'}, mais aucun objet de ce type ne la porte sur ce poste. Si elle a été écrite depuis un autre poste ou un autre Espace de travail, celui-ci la reliera ensuite à un autre de ses objets.`);
        }
        rows.push(fresh);
      });
    }
  }

  // R4 (CF-E1a : fonction exportée, rejouée par le service après les annulations de la simulation).
  const fixedKeys = !blocked && table && !incoming && idIdx >= 0 ? settleReferences(table, idIdx, rows) : new Map<string, number>();

  rows.sort((a, b) => (a.line ?? Number.MAX_SAFE_INTEGER) - (b.line ?? Number.MAX_SAFE_INTEGER));
  // Normalisations du texte d'un enregistrement modifié (NOUVEAU-J-4) : annoncées avant confirmation. Les
  // enregistrements inchangés sont recopiés tels quels.
  if (table?.raw) {
    const recByLine = new Map(table.raw.records.map((r) => [r.line, r]));
    for (const r of rows) {
      if (r.fileIndex === null || !r.fileOp || r.fileOp.kind === 'remove') continue;
      const rec = recByLine.get(table.rows[r.fileIndex]!.line);
      if (rec && recordNormalized(rec, table.raw.delimiter)) {
        r.warnings.push('Réécriture : les autres cellules de cette ligne gardent leur valeur, mais leur mise en forme sera normalisée (guillemets, espaces de bord ou fin de ligne dans une cellule).');
      }
    }
    const header = recByLine.get(table.headerLine);
    const addsColumns = [config.idColumn, ...config.fields.map((f) => f.column)].some((c) => columnIndex(table.headers, c) < 0);
    if (header && addsColumns && rows.some((r) => r.fileOp) && recordNormalized(header, table.raw.delimiter)) {
      warnings.push('Réécriture : la mise en forme de la ligne d’en-tête sera normalisée (guillemets ou espaces de bord), les intitulés restant identiques.');
    }
  }
  // Même limite à l'écriture qu'à la relecture : le fichier réécrit doit rester relisable.
  const finalRows = (table?.rows.length ?? 0) - rows.filter((r) => r.fileOp?.kind === 'remove').length + rows.filter((r) => r.fileIndex === null && r.fileOp?.kind === 'fill').length;
  if (finalRows > CONNECTOR_MAX_ROWS) problems.push(`Le fichier réécrit compterait ${countText(finalRows)} lignes : la limite est de ${countText(CONNECTOR_MAX_ROWS)}.`);
  return {
    rows,
    valueChoices: sheetValueChoices(ctx, config, table),
    problems,
    warnings,
    counts: countRows(rows),
    decisionsTaken: rows.filter((r) => r.decisionTaken).length,
    fixedKeys,
  };
}

/**
 * CF-E1a, R4 : aucune écriture ne donne à une ligne une référence que porte une autre ligne après l'application (ligne
 * orpheline, en erreur, ignorée, retenue ou annulée comprise). Calcul linéaire ; quand une ligne retenue l'est à cause
 * d'une autre elle-même retenue, le message nomme la ligne d'origine, à corriger. Rend les clés fixes (clé
 * actuelle des lignes dont la référence n'est pas réécrite), contre lesquelles le service contrôle les créations (R5).
 * Appelée par `planSheetSync`, puis par le service après chaque annulation de la simulation (une ligne annulée garde sa
 * clé actuelle).
 */
export function settleReferences(table: SheetTable, idIdx: number, rows: PlannedSheetRow[]): Map<string, number> {
  // Liste de travail : une clé devient fixe une fois, chaque réécriture est retenue au plus une fois (calcul linéaire).
  const upper = (k: string) => k.toUpperCase();
  const fixedKeys = new Map<string, number>();
  const originOf = new Map<number, number>();
  const byIndex = new Map(rows.filter((r) => r.fileIndex !== null).map((r) => [r.fileIndex!, r]));
  const rewrites = (r: PlannedSheetRow | undefined) => !!r?.fileOp && (r.fileOp.kind === 'remove' || r.fileOp.kind === 'fill' || (r.fileOp.kind === 'set' && r.fileOp.id));
  const target = (r: PlannedSheetRow): string | null => {
    if (!r.fileOp || !r.ref) return null; // création : référence connue à l'écriture seulement (R5)
    if (r.fileOp.kind === 'set' && r.fileOp.id) return upper(r.ref);
    if (r.fileOp.kind === 'fill' && r.itemId && r.fileIndex === null) return upper(r.ref); // ligne ajoutée ou remise
    return null;
  };
  const withhold = (r: PlannedSheetRow, at: number, origin: number) => {
    r.op = null;
    r.fileOp = null;
    r.linkOp = null;
    r.decisionTaken = false;
    r.state = null;
    r.changes = [];
    r.warnings = r.warnings.filter((w) => !w.startsWith('Réécriture'));
    const fix = origin === at ? `Retirez ou corrigez la ligne ${at}.` : `La ligne ${at} ne peut pas non plus être réécrite : la ligne à corriger est la ligne ${origin}.`;
    if (r.kind === 'missing_in_file') {
      r.allowed = r.allowed.filter((d) => d !== 'restore_row');
      r.decision = 'keep';
      r.status = 'signal';
      r.warnings.push(`Ligne non remise : la référence ${r.ref} figure déjà à la ligne ${at} du fichier.${origin === at ? '' : ` ${fix}`}`);
      return;
    }
    r.status = 'signal';
    r.allowed = ['keep'];
    r.decision = 'keep';
    r.warnings.push(
      r.kind === 'new_in_project'
        ? `La référence ${r.ref} figure déjà à la ligne ${at} du fichier : objet non ajouté au fichier.${origin === at ? '' : ` ${fix}`}`
        : `La référence de cet objet est ${r.ref}, différente de celle de la ligne, et ${r.ref} figure déjà à la ligne ${at} du fichier : rien n’est écrit pour cette ligne (ni l’objet, ni le fichier, ni le lien). ${fix}`,
    );
  };
  table.rows.forEach((row, i) => {
    if (rewrites(byIndex.get(i))) return;
    const key = row.cells[idIdx]!.trim();
    if (key && !fixedKeys.has(upper(key))) {
      fixedKeys.set(upper(key), row.line);
      originOf.set(row.line, row.line);
    }
  });
  const byTarget = new Map<string, PlannedSheetRow[]>();
  for (const r of rows) {
    const t = target(r);
    if (t === null) continue;
    const at = byTarget.get(t);
    if (at) at.push(r);
    else byTarget.set(t, [r]);
  }
  const queue = [...fixedKeys.keys()].filter((k) => byTarget.has(k));
  const done = new Set<PlannedSheetRow>();
  while (queue.length) {
    const k = queue.pop()!;
    const at = fixedKeys.get(k)!;
    for (const r of byTarget.get(k) ?? []) {
      if (done.has(r)) continue;
      done.add(r);
      const origin = originOf.get(at) ?? at;
      withhold(r, at, origin);
      if (r.fileIndex === null) continue;
      const row = table.rows[r.fileIndex]!;
      const cur = row.cells[idIdx]!.trim();
      if (!cur || fixedKeys.has(upper(cur))) continue;
      fixedKeys.set(upper(cur), row.line);
      originOf.set(row.line, origin);
      if (byTarget.has(upper(cur))) queue.push(upper(cur));
    }
  }
  for (const r of rows) {
    const at = r.kind === 'missing_in_file' && r.ref ? fixedKeys.get(upper(r.ref)) : undefined;
    if (at === undefined || !r.allowed.includes('restore_row')) continue;
    r.allowed = r.allowed.filter((d) => d !== 'restore_row');
    r.warnings.push(`Ligne non remise possible : la référence ${r.ref} figure déjà à la ligne ${at} du fichier.`);
  }
  return fixedKeys;
}

/**
 * CF-E1a, R5 borné : contrôle des créations sans réécrire en base. `made` : référence obtenue par chaque création
 * dans l'unique simulation des écritures du noyau, dans l'ordre d'application. La t-ième création retenue recevra la
 * t-ième de ces références. Une création dont la référence prévue est portée aujourd'hui par une autre ligne du fichier
 * (ligne non retirée), ou par la clé finale d'une réécriture, est annulée ; sa ligne garde sa clé actuelle, déjà
 * comptée : aucune cascade, un seul passage. Rend les créations annulées ; leur motif est écrit par
 * `explainCreationClashes`, appelée après le recalcul de R4 (le motif dépend de l'état final de la ligne nommée).
 */
export type CreationClash = { row: PlannedSheetRow; ref: string; line: number };
export function settleCreations(table: SheetTable, idIdx: number, rows: PlannedSheetRow[], made: Map<string, string>): CreationClash[] {
  const upper = (k: string) => k.toUpperCase();
  const byIndex = new Map(rows.filter((r) => r.fileIndex !== null).map((r) => [r.fileIndex!, r]));
  const holders = new Map<string, number>();
  table.rows.forEach((row, i) => {
    const r = byIndex.get(i);
    if (r?.fileOp?.kind === 'remove') return;
    const key = row.cells[idIdx]!.trim();
    if (!key || holders.has(upper(key))) return;
    holders.set(upper(key), row.line);
  });
  for (const r of rows) {
    const t = r.fileOp && r.ref && ((r.fileOp.kind === 'set' && r.fileOp.id) || (r.fileOp.kind === 'fill' && r.itemId && r.fileIndex === null)) ? upper(r.ref) : null;
    if (t && !holders.has(t)) holders.set(t, r.line ?? 0);
  }
  const seq = [...made.values()];
  let n = 0;
  const clashes: CreationClash[] = [];
  for (const r of rows) {
    if (r.op?.kind !== 'create' || !made.has(r.id)) continue;
    const ref = seq[n];
    if (ref === undefined) break;
    const own = r.fileIndex !== null ? upper(table.rows[r.fileIndex]!.cells[idIdx]!.trim()) : '';
    const h = holders.get(upper(ref));
    if (h !== undefined && upper(ref) !== own) {
      r.op = null;
      r.fileOp = null;
      r.linkOp = null;
      r.decisionTaken = false;
      r.status = 'error';
      r.warnings = r.warnings.filter((w) => !w.startsWith('Réécriture') && !w.startsWith('Écriture dans le fichier'));
      clashes.push({ row: r, ref, line: h });
      continue;
    }
    holders.set(upper(ref), r.line ?? 0);
    // R3 h : l'objet reçoit justement la référence de la cellule, qui ne change donc pas.
    if (upper(ref) === own) r.replacesId = false;
    n++;
  }
  return clashes;
}

/**
 * CF-E1a, R5 : motif d'une création annulée, selon l'état final de la ligne qui porte la référence : « à revoir »
 * (décider d'abord), créée ou réécrite par cette même application (relancer après), sinon à corriger. Règle R9 : le motif
 * cite la ligne qui porte la référence par son numéro et la valeur de sa cellule, sans rien dire de l'objet de cette
 * ligne ; les choix possibles sont dans le message de cette ligne.
 */
export function explainCreationClashes(rows: PlannedSheetRow[], clashes: CreationClash[]): void {
  const byLine = new Map(rows.filter((r) => r.line !== null).map((r) => [r.line!, r]));
  for (const c of clashes) {
    const h = byLine.get(c.line);
    const review = !!h && h.status === 'signal' && (h.allowed.includes('create') || h.allowed.includes('link'));
    const rewritten = !!h && (h.op?.kind === 'create' || (h.fileOp?.kind === 'set' && !!h.fileOp.id));
    c.row.errors.push(
      review
        ? `La référence ${c.ref} que recevrait l’objet créé figure déjà à la ligne ${c.line} du fichier, qui attend votre choix : rien n’est créé pour cette ligne. Décidez d’abord de la ligne ${c.line} (voir son message), ou retirez-la, ou corrigez sa référence, puis relancez l’analyse.`
        : rewritten
          ? `La référence ${c.ref} que recevrait l’objet créé figure aujourd’hui à la ligne ${c.line} du fichier, que cette application crée ou réécrit : rien n’est créé pour cette ligne cette fois. Relancez l’analyse après l’application.`
          : `La référence ${c.ref} que recevrait l’objet créé figure déjà à la ligne ${c.line} du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne ${c.line}, puis relancez l’analyse.`,
    );
  }
}

/**
 * CF-E1a, R3 d : ligne dont la référence a la forme des références Project OS du type, sans objet disponible sur ce
 * poste (hors première synchronisation). Rien n'est écrit par défaut ; « create » crée l'objet, sur choix.
 * Règle R9 : la ligne n'a pas d'objet (`itemId` nul) ; un seul texte, qu'aucun objet ne porte la référence, qu'il
 * soit supprimé ou déjà relié à une autre ligne.
 */
function foreignRefRow(row: PlannedSheetRow, key: string, choices: SyncChoices, other: string | null, own: string): PlannedSheetRow {
  const why = other
    ? `La ligne ${row.line} porte la référence ${key} : elle a la forme des références du type « ${other} », pas de ce type (« ${own} »). Elle a pu être écrite par une connexion d’un autre type, depuis un autre poste ou un autre Espace de travail. Rien n’est écrit par défaut.`
    : `La ligne ${row.line} porte la référence ${key}, de la forme des références Project OS de ce type, mais aucun objet disponible de ce type ne la porte sur ce poste. Elle a pu être écrite depuis un autre poste ou un autre Espace de travail. Rien n’est écrit par défaut.`;
  const then = `« Créer l’objet dans Project OS » crée un objet ici et remplace ${key} dans le fichier par sa référence, si elle diffère. Le poste ou l’Espace de travail qui a écrit ${key} reliera ensuite cette ligne à un autre de ses objets.`;
  if (row.status === 'error' || row.status === 'conflict') return { ...row, warnings: [why, ...row.warnings] };
  const allowed: ConnectorRowDecision[] = ['keep', 'create'];
  const decision = chosen(allowed, 'keep', choices.rows?.[row.id]);
  if (decision === 'create' && row.op?.kind === 'create') return { ...row, allowed, decision, warnings: [`Ligne ${row.line} créée par votre choix. ${then}`, ...row.warnings] };
  return { ...row, status: 'signal', allowed, decision: 'keep', changes: [], state: null, decisionTaken: false, op: null, fileOp: null, linkOp: null, replacesId: false, warnings: [why, then] };
}

/**
 * CF-E1a, R3 b : hors première synchronisation, une ligne sans lien dont la référence est celle d'un objet non relié
 * n'écrit rien par défaut (« à revoir ») ; « Relier la ligne à cet objet » (décision `link`) applique la comparaison.
 */
function refMatchRow(row: PlannedSheetRow, item: Item, choices: SyncChoices): PlannedSheetRow {
  const why = `La ligne ${row.line} n’est reliée à aucun objet par cette connexion. Sa référence ${item.ref} est celle de l’objet « ${item.title} »${item.createdBy ? ` (créé par ${item.createdBy})` : ''}. Rien n’est écrit par défaut : choisissez « Relier la ligne à cet objet » seulement si la ligne le désigne. Une référence écrite depuis un autre poste ou un autre Espace de travail peut désigner un autre objet.`;
  if (row.status === 'error' || row.status === 'conflict') return { ...row, warnings: [why, ...row.warnings] };
  const allowed: ConnectorRowDecision[] = ['keep', 'link'];
  const decision = chosen(allowed, 'keep', choices.rows?.[row.id]);
  const by = item.createdBy ? ` (créé par ${item.createdBy})` : '';
  if (decision === 'link') return { ...row, allowed, decision, warnings: [`La ligne ${row.line} est reliée par votre choix à l’objet « ${item.title} » (${item.ref})${by}. Vérifiez qu’elle le désigne : une référence écrite depuis un autre poste ou un autre Espace de travail peut désigner un autre objet.`, ...row.warnings] };
  const preview = row.changes
    .filter((c) => c.direction === 'to_project' || c.direction === 'to_file')
    .map((c) => (c.direction === 'to_project' ? `${c.label} de l’objet « ${c.project} » → « ${c.result} »` : `${c.label} dans le fichier « ${c.file} » → « ${c.result} »`));
  return {
    ...row,
    status: 'signal',
    allowed,
    decision,
    changes: [],
    state: null,
    decisionTaken: false,
    op: null,
    fileOp: null,
    linkOp: null,
    warnings: [why, ...(preview.length ? [`Si vous la reliez : ${preview.join(' ; ')}.`] : [])],
  };
}

/**
 * CF-E1a, R6 : clés portées par plusieurs lignes du fichier après l'application, plus souvent qu'avant (un
 * doublon déjà présent dans le fichier lu, que l'application ne touche pas, n'est pas compté). `rows` : lignes après les
 * écritures du noyau (référence des objets créés connue).
 */
export function writtenDuplicateKeys(table: SheetTable | null, config: SpreadsheetConfig, rows: PlannedSheetRow[]): string[] {
  const idIdx = table ? columnIndex(table.headers, config.idColumn) : -1;
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => {
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  };
  const byIndex = new Map(rows.filter((r) => r.fileIndex !== null).map((r) => [r.fileIndex!, r]));
  table?.rows.forEach((row, i) => {
    const cur = idIdx >= 0 ? (row.cells[idIdx] ?? '').trim().toUpperCase() : '';
    bump(before, cur);
    const r = byIndex.get(i);
    if (r?.fileOp?.kind === 'remove') return;
    const rewritten = !!r?.fileOp && (r.fileOp.kind === 'fill' || (r.fileOp.kind === 'set' && r.fileOp.id));
    bump(after, rewritten ? (r!.ref ?? '').toUpperCase() : cur);
  });
  for (const r of rows) if (r.fileIndex === null && r.fileOp?.kind === 'fill' && r.ref) bump(after, r.ref.toUpperCase());
  return [...after].filter(([k, n]) => n > 1 && n > (before.get(k) ?? 0)).map(([k]) => k);
}

function fieldChange(
  ctx: ValueContext,
  f: SpreadsheetConfig['fields'][number],
  baseShown: string | null,
  project: string,
  file: string,
  result: string,
  direction: ConnectorFieldChange['direction'],
  conflictId: string | null,
  resolution: ConnectorResolution | null,
  noteText: string | null,
): ConnectorFieldChange {
  return { target: f.target, label: targetLabel(ctx.type, f.target), master: f.master, base: baseShown, project, file, result, direction, conflictId, resolution, note: noteText };
}

function deletedRow(item: Item, line: number, fileIndex: number, warnings: string[], choices: SyncChoices, incoming = false, calendarIncoming = incoming): PlannedSheetRow {
  const allowed: ConnectorRowDecision[] = incoming ? ['keep'] : ['keep', 'remove_row'];
  const id = `item:${item.id}`;
  const decision = chosen(allowed, 'keep', choices.rows?.[id]);
  return {
    id,
    kind: 'deleted_in_project',
    line,
    itemId: item.id,
    ref: item.ref,
    title: item.title,
    status: decision === 'remove_row' ? 'remove' : 'signal',
    changes: [],
    state: null,
    decision,
    allowed,
    errors: [],
    warnings: [...warnings, calendarIncoming ? `${item.ref} a été supprimé dans Project OS : l’événement source est conservé, l’objet n’est pas recréé.` : incoming ? `${item.ref} a été supprimé dans Project OS : l’enregistrement de la source est conservé, l’objet n’est pas recréé.` : `${item.ref} a été supprimé dans Project OS : sa ligne est conservée dans le fichier, sauf si vous choisissez de la retirer.`],
    decisionTaken: false,
    fileIndex,
    op: null,
    fileOp: decision === 'remove_row' ? { kind: 'remove' } : null,
    linkOp: decision === 'remove_row' ? { kind: 'unlink' } : null,
  };
}

/** Comparaison à trois points d'une ligne reliée (ou rapprochée à la première synchronisation). */
function compareRow(
  ctx: ValueContext,
  input: SheetInput,
  item: Item,
  line: number,
  fileIndex: number,
  cells: string[],
  idIdx: number,
  colIdx: Map<string, number>,
  link: SheetLink | null,
  by: 'link' | 'ref' | 'title',
  notes: { errors: string[]; warnings: string[] } | undefined,
): PlannedSheetRow {
  const id = `item:${item.id}`;
  const errors = [...(notes?.errors ?? [])];
  const warnings = [...(notes?.warnings ?? [])];
  const changes: ConnectorFieldChange[] = [];
  const projectPatch: Record<string, TargetValue> = {};
  const filePatch: Record<string, TargetValue> = {};
  const newBase: Record<string, TargetValue> = { ...(link?.base ?? {}) };
  let unresolved = false;

  for (const f of input.config.fields) {
    const idx = colIdx.get(f.target)!;
    const posV = itemValue(item, f.target);
    let fileV: TargetValue;
    if (idx < 0) {
      fileV = null; // colonne ajoutée au fichier (Project OS maître, voir les avertissements)
    } else {
      const read = readTarget(ctx, f.target, cells[idx]!);
      if (!read.ok) {
        errors.push(`${targetLabel(ctx.type, f.target)} : ${read.error.replace(`« ${targetLabel(ctx.type, f.target)} » : `, '')}`);
        changes.push(fieldChange(ctx, f, null, showTarget(ctx, f.target, posV), cells[idx]!.trim(), '', 'error', null, null, read.error));
        continue;
      }
      fileV = read.value;
    }
    const baseV = link && Object.prototype.hasOwnProperty.call(link.base, f.target) ? link.base[f.target] : undefined;
    const fp = input.fingerprint;
    // Avec des empreintes, la base n'est jamais montrée et chaque côté se compare par l'empreinte de sa valeur.
    const changedSince = (v: TargetValue, b: TargetValue | undefined) => (fp ? fp(f.target, v) !== b : !sameValue(v, b));
    const shown = { base: baseV === undefined || fp ? null : showTarget(ctx, f.target, baseV), project: showTarget(ctx, f.target, posV), file: idx < 0 ? '' : showTarget(ctx, f.target, fileV) };
    let final: TargetValue | undefined;
    let direction: ConnectorFieldChange['direction'] = 'none';
    let noteText: string | null = null;
    let conflictId: string | null = null;
    let resolution: ConnectorResolution | null = null;
    if (sameValue(posV, fileV)) {
      // Base `rekeyed` comprise (CF-Tb) : valeurs égales, la base est refaite sous la clé neuve.
      final = posV;
    } else if (fp && baseV === REKEYED_BASE) {
      // Comparaison réinitialisée (CF-Tb) et valeurs différentes : conflit à arbitrer, jamais « le maître l'emporte »
      // (branche suivante), qui écraserait une modification sans le dire.
      direction = 'conflict';
      conflictId = `${id}|${f.target}`;
      resolution = input.choices.conflicts?.[conflictId] ?? null;
      noteText = 'Comparaison réinitialisée : le dernier état n’est plus connu et les deux valeurs diffèrent ; à arbitrer.';
      if (resolution === 'project') final = posV;
      else if (resolution === 'file') final = fileV;
      else if (resolution === null) unresolved = true;
    } else if (baseV === undefined) {
      final = f.master === 'project' ? posV : fileV;
      direction = f.master === 'project' ? 'to_file' : 'to_project';
      noteText = link
        ? `Champ encore jamais synchronisé : ${MASTER_LABEL[f.master]} est maître.`
        : input.first
          ? `Première synchronisation : ${MASTER_LABEL[f.master]} est maître de ce champ.`
          : `Ligne encore jamais synchronisée par cette connexion : ${MASTER_LABEL[f.master]} est maître de ce champ.`;
    } else {
      const posChanged = changedSince(posV, baseV);
      const fileChanged = changedSince(fileV, baseV);
      if (posChanged && fileChanged) {
        direction = 'conflict';
        conflictId = `${id}|${f.target}`;
        resolution = input.choices.conflicts?.[conflictId] ?? null;
        noteText = 'Les deux côtés ont changé depuis la dernière synchronisation.';
        if (resolution === 'project') final = posV;
        else if (resolution === 'file') final = fileV;
        else if (resolution === null) unresolved = true;
      } else if (posChanged) {
        final = f.master === 'project' ? posV : fileV;
        direction = f.master === 'project' ? 'to_file' : 'to_project';
        if (f.master === 'file') noteText = 'Modification faite dans Project OS remplacée par la valeur du fichier : le fichier est maître de ce champ.';
      } else {
        final = f.master === 'file' ? fileV : posV;
        direction = f.master === 'file' ? 'to_project' : 'to_file';
        if (f.master === 'project') noteText = 'Modification du fichier remplacée par la valeur de Project OS : Project OS est maître de ce champ.';
      }
    }
    if (final !== undefined) {
      newBase[f.target] = fp ? fp(f.target, final) : final;
      if (!sameValue(final, posV)) projectPatch[f.target] = final;
      if (idx < 0 || !sameValue(final, fileV)) filePatch[f.target] = final;
    }
    if (direction !== 'none') {
      const result = final === undefined ? (resolution === 'ignore' ? 'inchangé des deux côtés' : 'à trancher') : showTarget(ctx, f.target, final);
      changes.push(fieldChange(ctx, f, shown.base, shown.project, shown.file, result, direction, conflictId, resolution, noteText));
    }
    if (noteText && direction !== 'conflict' && direction !== 'none' && link) warnings.push(`${targetLabel(ctx.type, f.target)} : ${noteText}`);
  }

  const idCell = idIdx >= 0 ? cells[idIdx]!.trim() : '';
  const needsId = !isIncoming(input) && (idIdx < 0 || idCell.toUpperCase() !== item.ref.toUpperCase());
  if (needsId && !idCell) warnings.push(`La référence ${item.ref} sera écrite dans la colonne « ${input.config.idColumn} ».`);
  if (needsId && idCell) {
    warnings.push(`Réécriture : l’identifiant « ${idCell} » de la colonne « ${input.config.idColumn} » sera remplacé par la référence ${item.ref}.`);
  }
  const row: PlannedSheetRow = {
    id,
    kind: link ? 'linked' : 'matched',
    line,
    itemId: item.id,
    ref: item.ref,
    title: item.title,
    status: 'unchanged',
    changes,
    state: null,
    decision: null,
    allowed: [],
    errors,
    warnings,
    decisionTaken: false,
    fileIndex,
    op: null,
    fileOp: null,
    linkOp: null,
  };
  if (input.first && !link && by !== 'link') warnings.unshift(`Première synchronisation : ligne rapprochée de ${item.ref} (« ${item.title} »${item.createdBy ? `, créé par ${item.createdBy}` : ''}) par ${by === 'ref' ? 'sa référence' : 'son titre'}.`);
  if (errors.length) {
    row.status = 'error';
    return row;
  }
  if (unresolved) {
    row.status = 'conflict';
    return row;
  }
  if (Object.keys(projectPatch).length) {
    const check = checkWrite(linkedOf(ctx, item.id), ctx.today, ctx.def, ctx.type, item, projectPatch);
    row.warnings.push(...check.warnings);
    if (check.errors.length) {
      row.errors.push(...check.errors);
      row.status = 'error';
      return row;
    }
    row.state = check.state;
    row.decisionTaken = check.decisionTaken;
    const fields = Object.fromEntries(Object.entries(projectPatch).filter(([k]) => k.startsWith('field:')).map(([k, v]) => [k.slice(6), v]));
    row.op = {
      kind: 'update',
      itemId: item.id,
      rev: item.rev,
      ...('title' in projectPatch ? { title: String(projectPatch.title ?? '') } : {}),
      fields,
      ...('phase' in projectPatch ? { phase: (projectPatch.phase as string | null) ?? null } : {}),
      path: check.path,
    };
  }
  if (Object.keys(filePatch).length || needsId) row.fileOp = { kind: 'set', values: filePatch, id: needsId };
  row.linkOp = { kind: 'set', base: newBase };
  row.status = row.op || row.fileOp ? 'update' : isIncoming(input) && changes.some((c) => c.direction === 'conflict') ? 'signal' : 'unchanged';
  return row;
}

/** Ligne du fichier sans objet relié : création proposée. */
function newFileRow(
  ctx: ValueContext,
  input: SheetInput,
  line: number,
  fileIndex: number,
  cells: string[],
  idIdx: number,
  colIdx: Map<string, number>,
  notes: { errors: string[]; warnings: string[]; proposeSkip: boolean } | undefined,
): PlannedSheetRow {
  const id = `line:${line}`;
  const originalId = idIdx >= 0 ? cells[idIdx]!.trim() : '';
  const errors = [...(notes?.errors ?? [])];
  const warnings = [...(notes?.warnings ?? [])];
  const values: Record<string, TargetValue> = {};
  const changes: ConnectorFieldChange[] = [];
  for (const f of input.config.fields) {
    const idx = colIdx.get(f.target)!;
    if (idx < 0) continue;
    const read = readTarget(ctx, f.target, cells[idx]!);
    if (!read.ok) {
      errors.push(`${targetLabel(ctx.type, f.target)} : ${read.error.replace(`« ${targetLabel(ctx.type, f.target)} » : `, '')}`);
      changes.push(fieldChange(ctx, f, null, '', cells[idx]!.trim(), '', 'error', null, null, read.error));
      continue;
    }
    values[f.target] = read.value;
    if (read.value !== null) {
      const shown = showTarget(ctx, f.target, read.value);
      changes.push(fieldChange(ctx, f, null, '', shown, shown, 'to_project', null, null, null));
    }
  }
  const title = typeof values.title === 'string' ? values.title : '';
  const row: PlannedSheetRow = {
    id,
    kind: 'new_in_file',
    line,
    itemId: null,
    ref: null,
    title: title || '(sans titre)',
    status: 'error',
    changes,
    state: null,
    decision: null,
    allowed: [],
    errors,
    warnings,
    decisionTaken: false,
    fileIndex,
    op: null,
    fileOp: null,
    linkOp: null,
  };
  if (cells.every((c) => c.trim() === '')) return { ...row, status: 'skip' };
  if (errors.length === 0) {
    // Tableur : les blancs seront remplis avec les valeurs initiales du noyau. Agenda ou source entrants :
    // rien ne sera réécrit, donc une valeur vide associée doit être respectée dès la création.
    const incoming = isIncoming(input);
    const patch = Object.fromEntries(Object.entries(values).filter(([k, v]) => incoming || !((k === 'state' || k === 'phase') && v === null)));
    const check = checkWrite(linkedOf(ctx, null), ctx.today, ctx.def, ctx.type, null, patch, incoming);
    row.warnings.push(...check.warnings);
    row.errors.push(...check.errors);
    row.state = check.state;
    if (check.errors.length === 0) {
      const allowed: ConnectorRowDecision[] = ['create', 'skip'];
      const decision = chosen(allowed, notes?.proposeSkip ? 'skip' : 'create', input.choices.rows?.[id]);
      row.allowed = allowed;
      row.decision = decision;
      row.status = decision === 'create' ? 'create' : 'skip';
      row.decisionTaken = decision === 'create' && check.decisionTaken;
      if (decision === 'create') {
        const fields = Object.fromEntries(Object.entries(values).filter(([k, v]) => k.startsWith('field:') && (incoming || v !== null)).map(([k, v]) => [k.slice(6), v]));
        row.op = {
          kind: 'create',
          title,
          fields,
          ...('phase' in values && (incoming || values.phase !== null) ? { phase: values.phase as string | null } : {}),
          path: check.path,
          // Référence d'origine d'un autre outil : conservée dans la provenance (comme l'import).
          sourceLabel: `${input.fileName}, ligne ${line}${originalId ? ` (référence d’origine « ${originalId} »)` : ''}`,
        };
        if (originalId && !incoming) {
          row.warnings.push(`Réécriture : l’identifiant « ${originalId} » sera remplacé par la référence Project OS de l’objet créé ; il reste dans la provenance de l’objet.`);
          // CF-E1a, R3 h : hors première synchronisation, la politique n'applique jamais cette création (à confirmer).
          if (!input.first) row.replacesId = true;
        }
        if (!incoming) row.fileOp = { kind: 'fill' };
        // Toutes les valeurs écrites vers le fichier, annoncées avant confirmation (NOUVEAU-J2-1) : état initial,
        // valeurs et phase par défaut du noyau comprises (NOUVEAU-J2-2).
        const written = incoming ? [] : describeFill(fillEntries(ctx, input.config, colIdx, idIdx, cells, predictedItem(ctx.def, ctx.type, row.op, input.currentPhase, 'X-0')));
        if (written.length) row.warnings.push(`Écriture dans le fichier (cellules de la ligne) : ${written.join(' ; ')}.`);
        row.linkOp = { kind: 'fromItem' };
      } else {
        row.warnings.push('Ligne ignorée : elle sera proposée à nouveau à la prochaine synchronisation.');
      }
    }
  }
  return row;
}

export function countRows(rows: (ConnectorSyncRow & { op?: unknown; fileOp?: unknown })[]): ConnectorSyncCounts {
  const counts: ConnectorSyncCounts = { toProject: 0, toFile: 0, unchanged: 0, conflicts: 0, unresolved: 0, errors: 0, signals: 0 };
  for (const r of rows) {
    if (r.op) counts.toProject++;
    if (r.fileOp) counts.toFile++;
    if (r.status === 'unchanged') counts.unchanged++;
    if (r.status === 'error') counts.errors++;
    if (r.status === 'signal' || r.status === 'skip') counts.signals++;
    for (const c of r.changes) {
      if (c.direction !== 'conflict') continue;
      counts.conflicts++;
      if (c.resolution === null) counts.unresolved++;
    }
  }
  return counts;
}

/**
 * Objet tel que le noyau le créera pour une ligne nouvelle (aperçu) : valeurs par défaut de la définition, champs
 * calculés, statut final, phase par défaut (phase courante du projet). `ref` : référence provisoire affichée.
 */
export function predictedItem(
  def: MethodDefinition,
  type: ObjectTypeDef,
  op: Extract<SheetProjectOp, { kind: 'create' }>,
  currentPhase: string | null,
  ref: string,
): Item {
  const fields = applyFormulas(type.fields, initialFieldValues(type.fields, Object.fromEntries(Object.entries(op.fields).filter(([, v]) => v !== null))).values, op.title);
  return {
    id: `apercu:${ref}`,
    projectId: '',
    typeKey: type.key,
    ref,
    title: op.title,
    state: op.path.at(-1) ?? findWorkflow(def, type.key)?.initial ?? null,
    fields,
    phase: op.phase !== undefined ? op.phase : def.phases.length ? currentPhase : null,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 0,
    deletedAt: null,
  };
}

/**
 * Cellules qu'écrit le remplissage d'une ligne à partir d'un objet (NOUVEAU-J3-4) : fonction unique, utilisée pour
 * l'annonce de l'analyse et pour l'écriture. Une cellule n'est écrite que si sa valeur relue diffère de celle de l'objet ;
 * la référence est écrite si la cellule ne la porte pas déjà. `colIdx` et `idIdx` : colonnes dans la ligne (-1 : absente).
 */
export function fillEntries(
  ctx: ValueContext,
  config: SpreadsheetConfig,
  colIdx: Map<string, number>,
  idIdx: number,
  current: string[],
  item: Item,
): { idx: number; column: string; value: string | number; isRef: boolean }[] {
  const out: { idx: number; column: string; value: string | number; isRef: boolean }[] = [];
  for (const f of config.fields) {
    const idx = colIdx.get(f.target)!;
    const read = readTarget(ctx, f.target, idx >= 0 ? current[idx] ?? '' : '');
    const value = itemValue(item, f.target);
    if (!(read.ok && sameValue(read.value, value))) out.push({ idx, column: f.column, value: writeTarget(ctx, f.target, value), isRef: false });
  }
  if ((idIdx >= 0 ? current[idIdx] ?? '' : '').trim() !== item.ref) out.push({ idx: idIdx, column: config.idColumn, value: item.ref, isRef: true });
  return out;
}

/** Texte de l'annonce des écritures d'une ligne créée (la référence n'est connue qu'à la création). */
function describeFill(entries: ReturnType<typeof fillEntries>): string[] {
  return entries.map((e) => (e.isRef ? `${e.column} « référence Project OS de l’objet créé »` : `${e.column} « ${String(e.value)} »`));
}

/**
 * Contenu du fichier après application. Rien de ce qui n'est pas modifié ne change (C-J-6) : les enregistrements du
 * fichier sont repris dans leur ordre (lignes vides, en-tête et colonnes libres compris) et chaque cellule conservée est
 * réécrite à l'identique (`csvVerbatim` de `core/domain/csv.ts`) ; seules changent les cellules dont la valeur change
 * (écrites par `csvCell`, neutralisées), les colonnes ajoutées (à la fin), les lignes retirées sur choix explicite et les
 * lignes ajoutées (à la fin). Nouveau fichier : références puis colonnes associées. `itemFor` rend l'objet après
 * écriture (ligne créée ou remplie). Le résultat s'écrit avec `csvLines`.
 */
export function buildSheetFile(p: {
  table: SheetTable | null;
  config: SpreadsheetConfig;
  ctx: ValueContext;
  rows: PlannedSheetRow[];
  itemFor: (row: PlannedSheetRow) => Item | null;
  /** Fin de ligne des lignes ajoutées (celle du fichier ; nouveau fichier : CRLF). */
  eol?: string;
}): { rows: (string | number | CsvVerbatim)[][]; parts: SheetPart[] } {
  const eol = p.eol ?? '\r\n';
  const { config, ctx, table } = p;
  const hasHeader = !!table && table.headers.length > 0;
  const headers = hasHeader ? [...table!.headers] : [config.idColumn, ...config.fields.map((f) => f.column)];
  // Sans enregistrements bruts (tableau construit ailleurs), l'en-tête et les lignes du tableau en tiennent lieu.
  const records = hasHeader
    ? table!.raw?.records ?? [{ line: table!.headerLine, cells: table!.headers }, ...table!.rows.map((r) => ({ line: r.line, cells: r.cells }))]
    : null;
  const headerRecord = records?.find((r) => r.line === table!.headerLine) ?? null;
  // Largeur d'origine : en-tête brut (colonnes vides de fin comprises), pour ajouter les colonnes après lui.
  // Colonnes ajoutées après l'enregistrement le plus large (NOUVEAU-J3-5) : jamais sur une valeur existante hors en-tête.
  const baseWidth = Math.max(headers.length, headerRecord?.cells.length ?? 0, ...(records ?? []).map((r) => r.cells.length));
  const added: string[] = [];
  const indexOf = (column: string): number => {
    const i = columnIndex(headers, column);
    if (i >= 0) return i;
    const j = added.findIndex((a) => normalizeLabel(a) === normalizeLabel(column));
    if (j >= 0) return baseWidth + j;
    added.push(column);
    return baseWidth + added.length - 1;
  };
  const idIdx = indexOf(config.idColumn);
  const colIdx = new Map(config.fields.map((f) => [f.target, indexOf(f.column)]));
  const width = baseWidth + added.length;

  type Cell = string | number | CsvVerbatim;
  const set = (cells: Cell[], i: number, v: Cell) => {
    while (cells.length <= i) cells.push('');
    cells[i] = v;
  };
  const fill = (cells: Cell[], current: string[], item: Item) => {
    for (const e of fillEntries(ctx, config, colIdx, idIdx, current, item)) set(cells, e.idx, e.value);
  };

  const byFileIndex = new Map(p.rows.filter((r) => r.fileIndex !== null && r.fileOp).map((r) => [r.fileIndex!, r]));
  const lineToIndex = new Map((table?.rows ?? []).map((r, i) => [r.line, i]));
  const out: SheetPart[] = [];
  // Enregistrement sans texte brut (tableau construit ailleurs) : fin de ligne par défaut.
  const endOf = (rec: CsvRecord) => rec.end ?? eol;
  const keep = (rec: CsvRecord, cells: Cell[]): SheetPart =>
    rec.raw !== undefined ? { cells, raw: rec.raw, end: endOf(rec), line: rec.line } : { cells, end: endOf(rec), line: rec.line };
  if (records) {
    for (const rec of records) {
      const cells: Cell[] = rec.cells.map((c) => csvVerbatim(c));
      if (rec.line === table!.headerLine) {
        if (!added.length) {
          out.push(keep(rec, cells));
          continue;
        }
        added.forEach((a, k) => set(cells, baseWidth + k, a));
        out.push({ cells, end: endOf(rec), line: rec.line });
        continue;
      }
      const index = lineToIndex.get(rec.line);
      const row = index === undefined ? undefined : byFileIndex.get(index);
      if (!row || isBlankRecord(rec)) {
        out.push(keep(rec, cells));
        continue;
      }
      const op = row.fileOp!;
      if (op.kind === 'remove') continue;
      // Colonnes ajoutées (annoncées par l'analyse) : la ligne modifiée reçoit leurs cellules.
      if (added.length) while (cells.length < width) cells.push('');
      const current = table!.rows[index!]!.cells;
      if (op.kind === 'set') {
        for (const [target, value] of Object.entries(op.values)) set(cells, colIdx.get(target)!, writeTarget(ctx, target, value));
        if (op.id && row.ref) set(cells, idIdx, row.ref);
      } else {
        const item = p.itemFor(row);
        if (item) fill(cells, current, item);
      }
      out.push({ cells, end: endOf(rec), line: rec.line });
    }
  } else {
    out.push({ cells: [...headers, ...added], end: eol });
  }
  const appended: SheetPart[] = [];
  for (const row of p.rows) {
    if (row.fileIndex !== null || row.fileOp?.kind !== 'fill') continue;
    const item = p.itemFor(row);
    if (!item) continue;
    const cells: Cell[] = new Array<Cell>(width).fill('');
    fill(cells, [], item);
    appended.push({ cells, end: eol });
  }
  // Dernier enregistrement retiré d'un fichier sans fin de ligne finale : la nouvelle dernière ligne n'en a pas non plus.
  const lastRecord = records?.[records.length - 1];
  if (lastRecord?.end === '' && out.length && out[out.length - 1]!.end !== '' && !appended.length) out[out.length - 1]!.end = '';
  if (appended.length) {
    // Fichier sans fin de ligne finale : la dernière ligne en reçoit une, et la dernière ligne ajoutée n'en a pas.
    const last = out[out.length - 1];
    if (last && last.end === '') {
      last.end = eol;
      appended[appended.length - 1]!.end = '';
    }
    out.push(...appended);
  }
  return { rows: out.map((part) => part.cells), parts: out };
}

/**
 * Valeurs lues dans les colonnes de statut, de phase ou d'option (options multiples découpées comme à l'import), avec
 * leur correspondance : automatique (libellé ou clé identiques), choisie par l'humain (`valueMappings`), ou aucune
 * (les lignes concernées sont en erreur tant qu'une correspondance n'est pas choisie).
 */
export function sheetValueChoices(ctx: ValueContext, config: SpreadsheetConfig, table: CsvTable | null): ConnectorValueChoice[] {
  if (!table) return [];
  const out: ConnectorValueChoice[] = [];
  for (const f of config.fields) {
    const field = fieldOf(ctx.type, f.target);
    const candidates =
      f.target === 'state'
        ? (findWorkflow(ctx.def, ctx.type.key)?.states ?? []).map((st) => ({ key: st.key, label: st.label }))
        : f.target === 'phase'
          ? ctx.def.phases.map((ph) => ({ key: ph.key, label: ph.label }))
          : field && (field.type === 'enum' || field.type === 'multienum')
            ? (field.options ?? []).map((o) => ({ key: o.key, label: o.label }))
            : null;
    const idx = columnIndex(table.headers, f.column);
    if (!candidates || idx < 0) continue;
    // Règle unique de l'import (NOUVEAU-J-1) : valeurs lues, correspondance automatique, choix humain, valeur retenue.
    const choices = columnValueChoices(
      table.rows.map((r) => r.cells[idx] ?? ''),
      candidates,
      { multi: field?.type === 'multienum', human: config.valueMappings?.[f.target] },
    );
    for (const c of choices) {
      if (out.length >= 1000) return out;
      out.push({
        target: f.target,
        targetLabel: targetLabel(ctx.type, f.target),
        raw: c.raw,
        count: c.count,
        automatic: c.automatic,
        mappedTo: c.chosen,
        resolved: c.resolved !== undefined,
        candidates,
      });
    }
  }
  return out;
}
