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
 * l'import (référence puis titre) ; ensuite, une ligne n'est reconnue que par sa référence Project OS (colonne des
 * identifiants), jamais par son titre. Aucune suppression automatique : une ligne disparue ou un objet supprimé est
 * signalé, et ne disparaît que sur un choix explicite.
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
import { findState, findWorkflow } from '../domain/method-model';
import { evaluateRules } from '../domain/rules';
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

export interface SheetInput {
  /** Agenda local entrant : UID exact, aucun rapprochement ni écriture du fichier. */
  mode?: 'calendar-incoming';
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
  links: SheetLink[];
  /** Aucune synchronisation réussie auparavant. */
  first: boolean;
  choices: SyncChoices;
  projectWritable: boolean;
  fileName: string;
  currentPhase: string | null;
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
}

export interface SheetPlan {
  rows: PlannedSheetRow[];
  /** Valeurs lues dans les colonnes de statut, de phase ou d'option, et leur correspondance (C-J-7). */
  valueChoices: ConnectorValueChoice[];
  problems: string[];
  warnings: string[];
  counts: ConnectorSyncCounts;
  decisionsTaken: number;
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
  errors.push(...missingRequired(type.fields, values).map((i) => i.message));
  const startState = current ? current.state : workflow?.initial ?? null;
  if (errors.length === 0) errors.push(...evaluateRules(type, { title, state: startState, fields: values }).errors.map((e) => e.message));

  let path: string[] = [];
  let state: CheckResult['state'] = null;
  if ('state' in patch && errors.length === 0 && workflow) {
    const to = patch.state;
    if (to === null) errors.push('Le statut ne peut pas être vidé.');
    else if (to !== startState) {
      const p = statePath(workflow, startState, String(to));
      const label = (k: string | null) => findState(workflow, k)?.label ?? k ?? '';
      if (p === null) errors.push(`Le statut « ${label(String(to))} » n’est pas atteignable depuis « ${label(startState)} » selon le workflow.`);
      else {
        let cur = startState;
        for (const step of p) {
          const check = checkTransition(workflow, { title, state: cur, fields: values, category: findState(workflow, cur)?.category ?? null }, step, type.fields, type.key);
          if (!check.allowed) {
            errors.push(`Passage de « ${label(cur)} » à « ${label(step)} » impossible : ${check.reasons.join(' ; ')}`);
            break;
          }
          const ruleErrors = evaluateRules(type, { title, state: step, fields: values }).errors;
          if (ruleErrors.length) {
            errors.push(`Passage à « ${label(step)} » impossible : ${ruleErrors.map((e) => e.message).join(' ; ')}`);
            break;
          }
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
    warnings.push(...evaluateRules(type, { title, state: finalState, fields: values, category }).warnings.map((w) => `Alerte de la méthode : ${w.message}`));
  }
  const decisionTaken = errors.length === 0 && type.traits.includes('decision') && category === 'done' && (current ? path.length > 0 : finalState !== null);
  if (decisionTaken) warnings.push(`Décision qui arrive dans l’état « ${findState(workflow, finalState)?.label ?? finalState} » : confirmation distincte demandée.`);
  return { errors, warnings, path, decisionTaken, state };
}

function chosen(allowed: ConnectorRowDecision[], proposed: ConnectorRowDecision, requested: ConnectorRowDecision | undefined): ConnectorRowDecision {
  return requested && allowed.includes(requested) ? requested : proposed;
}

export function planSheetSync(input: SheetInput): SheetPlan {
  const { def, type, config, table, items, first, choices } = input;
  const incoming = input.mode === 'calendar-incoming';
  const keyOf = (key: string) => incoming ? key : key.toUpperCase();
  const ctx: ValueContext = { def, type, items, valueMappings: config.valueMappings };
  const problems = [...configProblems(def, type, config)];
  if (incoming && (config.idColumn !== 'UID' || config.fields.some((f) => f.master !== 'file'))) problems.push('Agenda entrant : UID est la clé et le fichier est maître des champs associés.');
  if (incoming && Object.values(choices.conflicts ?? {}).some((choice) => choice === 'project')) problems.push('Agenda entrant : prenez la valeur du fichier ou ignorez le conflit ; le fichier ne peut pas être réécrit.');
  if (incoming && Object.values(choices.rows ?? {}).some((choice) => !['create', 'skip', 'keep'].includes(choice))) problems.push('Agenda entrant : aucune écriture du fichier ni suppression d’objet n’est permise.');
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
  const linkByKey = new Map(input.links.map((l) => [keyOf(l.rowKey), l]));
  const pairs = new Map<number, { item: Item; by: 'link' | 'ref' | 'title' }>();
  const rowNotes = new Map<number, { errors: string[]; warnings: string[]; proposeSkip: boolean }>();
  const note = (i: number) => {
    let n = rowNotes.get(i);
    if (!n) rowNotes.set(i, (n = { errors: [], warnings: [], proposeSkip: false }));
    return n;
  };
  const paired = new Set<string>();
  const cellsOf = (i: number): string[] => table!.rows[i]!.cells;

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
          pairs.set(row.index, { item: itemById.get(row.match.itemId)!, by: row.match.by });
          paired.add(row.match.itemId);
        }
      }
    } else {
      const seen = new Map<string, number>();
      const unlinkedByRef = new Map(typeItems.filter((it) => !it.deletedAt && !linkByItem.has(it.id)).map((it) => [it.ref.toUpperCase(), it]));
      table.rows.forEach((r, i) => {
        const key = idIdx >= 0 ? (incoming ? r.cells[idIdx]! : r.cells[idIdx]!.trim()) : '';
        if (!key) return;
        const k = keyOf(key);
        const firstLine = seen.get(k);
        if (firstLine !== undefined) {
          note(i).errors.push(`Référence « ${key} » en double : déjà présente à la ligne ${firstLine}. Retirez ou corrigez l’une des deux lignes.`);
          return;
        }
        seen.set(k, r.line);
        const link = linkByKey.get(k);
        const linked = link ? itemById.get(link.itemId) : undefined;
        if (linked) {
          pairs.set(i, { item: linked, by: 'link' });
          paired.add(linked.id);
          return;
        }
        const byRef = incoming ? undefined : unlinkedByRef.get(k);
        if (byRef) {
          pairs.set(i, { item: byRef, by: 'ref' });
          paired.add(byRef.id);
          note(i).warnings.push(`Ligne reliée à ${byRef.ref} par sa référence.`);
          return;
        }
        if (!incoming) note(i).warnings.push(`Référence « ${key} » inconnue pour ce type : la ligne est traitée comme une nouvelle ligne.`);
      });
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
  const cancelled = (i: number) => incoming && input.cancelledKeys?.has(cellsOf(i)[idIdx]!);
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
        rows.push(
          cancelled(i) ? cancelledRow(i, pair.item) : pair.item.deletedAt
            ? deletedRow(pair.item, r.line, i, n?.warnings ?? [], choices, incoming)
            : compareRow(ctx, input, pair.item, r.line, i, cellsOf(i), idIdx, colIdx, linkByItem.get(pair.item.id) ?? null, pair.by, n),
        );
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
            incoming ? `L’événement relié à ${item.ref} a disparu de l’agenda : objet conservé, absence signalée à nouveau à la prochaine analyse.` : `La ligne de ${item.ref} a disparu du fichier. Rien n’est supprimé sans votre choix : garder (signalé à nouveau), remettre la ligne, supprimer l’objet ou ne plus le synchroniser.`,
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
        rows.push(cancelled(i) ? cancelledRow(i) : newFileRow(ctx, input, r.line, i, cellsOf(i), idIdx, colIdx, rowNotes.get(i)));
      });
    }
  }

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
  };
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

function deletedRow(item: Item, line: number, fileIndex: number, warnings: string[], choices: SyncChoices, incoming = false): PlannedSheetRow {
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
    warnings: [...warnings, incoming ? `${item.ref} a été supprimé dans Project OS : l’événement source est conservé, l’objet n’est pas recréé.` : `${item.ref} a été supprimé dans Project OS : sa ligne est conservée dans le fichier, sauf si vous choisissez de la retirer.`],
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
    const shown = { base: baseV === undefined ? null : showTarget(ctx, f.target, baseV), project: showTarget(ctx, f.target, posV), file: idx < 0 ? '' : showTarget(ctx, f.target, fileV) };
    let final: TargetValue | undefined;
    let direction: ConnectorFieldChange['direction'] = 'none';
    let noteText: string | null = null;
    let conflictId: string | null = null;
    let resolution: ConnectorResolution | null = null;
    if (sameValue(posV, fileV)) {
      final = posV;
    } else if (baseV === undefined) {
      final = f.master === 'project' ? posV : fileV;
      direction = f.master === 'project' ? 'to_file' : 'to_project';
      noteText = link
        ? `Champ encore jamais synchronisé : ${MASTER_LABEL[f.master]} est maître.`
        : `Première synchronisation : ${MASTER_LABEL[f.master]} est maître de ce champ.`;
    } else {
      const posChanged = !sameValue(posV, baseV);
      const fileChanged = !sameValue(fileV, baseV);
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
      newBase[f.target] = final;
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
  const needsId = input.mode !== 'calendar-incoming' && (idIdx < 0 || idCell.toUpperCase() !== item.ref.toUpperCase());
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
  if (!link && by !== 'link') warnings.unshift(`Première synchronisation : ligne rapprochée de ${item.ref} par ${by === 'ref' ? 'sa référence' : 'son titre'}.`);
  if (errors.length) {
    row.status = 'error';
    return row;
  }
  if (unresolved) {
    row.status = 'conflict';
    return row;
  }
  if (Object.keys(projectPatch).length) {
    const check = checkWrite(ctx.def, ctx.type, item, projectPatch);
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
  row.status = row.op || row.fileOp ? 'update' : input.mode === 'calendar-incoming' && changes.some((c) => c.direction === 'conflict') ? 'signal' : 'unchanged';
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
    // Tableur : les blancs seront remplis avec les valeurs initiales du noyau. Agenda entrant :
    // rien ne sera réécrit, donc une valeur vide associée doit être respectée dès la création.
    const incoming = input.mode === 'calendar-incoming';
    const patch = Object.fromEntries(Object.entries(values).filter(([k, v]) => incoming || !((k === 'state' || k === 'phase') && v === null)));
    const check = checkWrite(ctx.def, ctx.type, null, patch, incoming);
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
        if (originalId && input.mode !== 'calendar-incoming') {
          row.warnings.push(`Réécriture : l’identifiant « ${originalId} » sera remplacé par la référence Project OS de l’objet créé ; il reste dans la provenance de l’objet.`);
        }
        if (input.mode !== 'calendar-incoming') row.fileOp = { kind: 'fill' };
        // Toutes les valeurs écrites vers le fichier, annoncées avant confirmation (NOUVEAU-J2-1) : état initial,
        // valeurs et phase par défaut du noyau comprises (NOUVEAU-J2-2).
        const written = input.mode === 'calendar-incoming' ? [] : describeFill(fillEntries(ctx, input.config, colIdx, idIdx, cells, predictedItem(ctx.def, ctx.type, row.op, input.currentPhase, 'X-0')));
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
