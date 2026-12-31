/**
 * Plan d'import (UC-06), calcul pur : correspondances, conversion ligne par ligne, rapprochement avec les objets
 * existants, doublons dans le fichier, décisions proposées puis retenues. Le backend complète ce plan en rejouant
 * les écritures du noyau dans une transaction annulée (contrôles bloquants, conditions de transition) avant
 * de le présenter : c'est ce plan, confirmé par un humain, qui est exécuté.
 */
import type {
  ImportColumn,
  ImportDecision,
  ImportRowPreview,
  ImportRowWarning,
  ImportSettings,
  ImportTargetOption,
  ImportValueChoice,
  ImportWarningCode,
} from '../contracts/api/imports';
import { IMPORT_MAX_ROWS } from '../contracts/api/imports';
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { jsonEqual } from '../domain/canonical';
import { currentName, type PersonResolver } from '../people';
import { applyFieldPatch, displayValue } from '../domain/fields';
import { findState, findType, findWorkflow, stateCategory } from '../domain/method-model';
import { columnValueChoices, convertCell, normalizeLabel, readTargetCell } from './convert';
import { formatCount, type CsvTable } from './csv';
import { importTargets, planningRowNumber, statePath, suggestMapping } from './mapping';
import { formatNumber } from '../domain/number-format';
import { isAmbiguousSlashDate, isAmbiguousThousands, parseDate, parseNumber, slashDateOrder } from '../domain/values';
import { isLinkField, linkedIds } from '../domain/link-fields';
import { typeForItem } from '../procurement/credit-notes';
import { dueKeyOf } from '../domain/automation-dates';
import { isMilestoneType } from '../domain/link-timing';
import { hierarchyOf, OUTLINE_LEVEL_HEADER, readOutlineLevel } from './hierarchy';
import { followedPeriods, PLANNING_END_HEADER, PLANNING_PERSON_HEADER, PLANNING_START_HEADER, planningReturn, returnedFields, type Period } from './planning-return';
import { milestoneChoice, sameRoleField, warnWholeDays, type MilestoneChoice } from './planning-marks';
import { assignProgress, SUMMARY_HEADER } from './progress';
import { assignScheduling } from './scheduling';
import { quoteShort } from './mpx';
import { TOOL_PROFILES } from './profiles';
import { assignShares, keepOwner, namesList, peopleReader, withoutUnits, type RowPeople, type ShareRules } from './several-people';

/** Colonne de l'identifiant unique d'une tâche dans la table lue d'un planning (`mspdi.ts`, `mpx.ts`, `mpp.ts`). */
export const PLANNING_UID_HEADER = 'Identificateur unique';

/**
 * Nom court de l'outil d'un profil (« GLPI », « Redmine », « monday.com ») pour la provenance d'un élément importé (S35-a,
 * mandat D-288 x-c-connecteurs) : le libellé du profil sans sa précision entre parenthèses ; `undefined` sans profil connu.
 */
export function toolNameOf(source: string | null | undefined): string | undefined {
  const profile = source ? TOOL_PROFILES.find((p) => p.key === source) : undefined;
  return profile ? profile.label.split(' (')[0]!.trim() : undefined;
}

export interface PlanInput {
  table: CsvTable;
  def: MethodDefinition;
  type: ObjectTypeDef;
  /** Objets non supprimés du projet (tous types : références ; type importé : rapprochement). */
  existing: Item[];
  /** Phase courante du projet (phase par défaut d'un objet créé), `null` sinon. */
  currentPhase: string | null;
  settings: ImportSettings;
  fileName: string;
  /**
   * Numéros retenus par les lots précédents (S28, mandat D-288 x-c-connecteurs) : élément, numéro de ticket et outil d'une
   * ligne déjà appliquée, y compris rapprochée par son titre. Ils rapprochent comme la clé externe de la provenance.
   */
  retainedKeys?: readonly { itemId: string; key: string; source: string | null }[];
  /** D-337 (`keepProgress`) : jour du poste (AAAA-MM-JJ) auquel l'avancement repris est contrôlé ; absent : aucun avancement repris. */
  today?: string;
  /** Liste des personnes : une autre écriture lue dans le fichier vaut le nom de la fiche, comme à l'écriture (D-319). */
  people?: PersonResolver | undefined;
  /** D-1525 : vrai pour le nom d'une personne de la liste. */
  listed?: ((name: string) => boolean) | undefined;
  /** D-1525 : types qui portent une charge et parts d'aujourd'hui ; absent : rien ne se partage. */
  sharing?: ShareRules | undefined;
}

/** Ligne planifiée : aperçu + ce que l'exécution doit écrire. */
export interface PlannedRow extends ImportRowPreview {
  /** Titre à écrire (`null` = inchangé pour une mise à jour). */
  titleValue: string | null;
  /** Champs à écrire (colonnes associées, cellules non vides ; choix « laisser vide » = `null`). */
  patch: FieldValues;
  /** États successifs à parcourir par le workflow (vide = aucun changement de statut). */
  statePath: string[];
  /** Phase à écrire (`undefined` = défaut du noyau à la création, inchangée en mise à jour). */
  phaseValue: string | null | undefined;
  /** Libellé de provenance : fichier, ligne, référence et numéro de ticket d'origine. */
  sourceLabel: string;
  /** Numéro de ticket de l'outil d'origine (cellule non vide de la colonne « Clé externe »), gardé dans la provenance à la création. */
  externalKey: string | null;
  /** Outil d'origine du fichier (clé du profil), gardé avec la clé ; `null` si non précisé. */
  externalSource: string | null;
  /** BAO-2 (`keepHierarchy`) : index de la ligne parent (créée ou rapprochée) pour une création ; absent : à la racine. */
  parentIndex?: number;
  /** D-1236 : type de l'élément à créer, s'il n'est pas celui de l'import (jalon d'un planning). */
  typeKey?: string;
  /** D-1236 : élément placé au soir d'une seule date, comme un jalon. */
  point?: boolean;
  /** D-1525 : personnes lues, par champ « personne ». */
  people?: RowPeople;
}

export interface Plan {
  columns: ImportColumn[];
  targets: ImportTargetOption[];
  valueChoices: ImportValueChoice[];
  rows: PlannedRow[];
  problems: string[];
  /** D-1236 : jalons du planning et leur type. */
  milestones: MilestoneChoice | null;
}

/** Début du texte de l'avertissement de date ambiguë (l'aperçu en tire son bandeau). */
export const AMBIGUOUS_DATES_PREFIX = 'Dates lues jour/mois/année';

/** Début du texte de l'avertissement d'un nombre à trois décimales, peut-être des milliers (l'aperçu en tire son bandeau). */
export const AMBIGUOUS_NUMBERS_PREFIX = 'Nombres à trois décimales';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Colonnes de dates à barre oblique lisibles dans les deux sens (D-47) : texte d'avertissement par cible. La règle JJ/MM ne change pas. */
function ambiguousDateMessages(table: CsvTable, mapping: string[], targetByKey: Map<string, ImportTargetOption>): Map<string, string> {
  const out = new Map<string, string>();
  mapping.forEach((key, ci) => {
    const t = key ? targetByKey.get(key) : undefined;
    if (!t || t.kind !== 'field' || t.fieldType !== 'date') return;
    // Une date de la colonne qui ne se lit que jour en tête lève le doute, sauf si une autre dit l'inverse (D-639).
    const orders = new Set(table.rows.map((r) => slashDateOrder(r.cells[ci]!)));
    if (orders.has('day-first') && !orders.has('month-first')) return;
    let count = 0;
    let example: string | null = null;
    for (const r of table.rows) {
      const v = r.cells[ci]!.trim();
      if (!isAmbiguousSlashDate(v)) continue;
      count++;
      example ??= v;
    }
    if (!example) return;
    const parsed = parseDate(example);
    if (!parsed.ok) return;
    const [y, m, d] = parsed.value.split('-').map(Number);
    out.set(
      key,
      `${AMBIGUOUS_DATES_PREFIX} : ${count} ${count > 1 ? 'dates' : 'date'} de la colonne « ${table.headers[ci]!} » (par exemple « ${example} » = ${d} ${MONTHS[m! - 1]} ${y}) pourraient être mois/jour dans votre export. Vérifiez avant d’appliquer ; au besoin, corrigez le fichier en AAAA-MM-JJ.`,
    );
  });
  return out;
}

/**
 * Colonnes de nombres où « 1.500 » peut vouloir dire mille cinq cents (D-656) : texte d'avertissement par cible. La règle de lecture ne
 * change pas. Une autre cellule de la colonne qui montre que ce signe est bien la virgule décimale (« 12.5 ») lève le doute.
 */
function ambiguousNumberMessages(table: CsvTable, mapping: string[], targetByKey: Map<string, ImportTargetOption>): Map<string, string> {
  const out = new Map<string, string>();
  // Classeur : un vrai nombre n'a qu'une lecture, seule une cellule de texte est douteuse (D-1317).
  if (!table.typedAsText && !table.rows.some((r) => r.doubtful)) return out;
  mapping.forEach((key, ci) => {
    const t = key ? targetByKey.get(key) : undefined;
    if (!t || t.kind !== 'field' || t.fieldType !== 'number') return;
    const cells = table.rows.map((r) => r.cells[ci]!.trim());
    const doubtful = cells.filter((v, ri) => isDoubtfulNumber(table, ri, ci, v));
    const example = doubtful[0];
    if (!example) return;
    // Dans un classeur, « 12.5 » peut être un vrai nombre : il ne dit rien du texte « 1.500 » d'à côté.
    const signs = new Set(doubtful.map((v) => /[.,]/.exec(v)![0]));
    if (table.typedAsText && signs.size === 1 && cells.some((v) => !isAmbiguousThousands(v) && isDecimalWith([...signs][0]!, v))) return;
    const parsed = parseNumber(example);
    if (!parsed.ok) return;
    const n = doubtful.length;
    out.set(
      key,
      `${AMBIGUOUS_NUMBERS_PREFIX} : ${n} ${n > 1 ? 'nombres' : 'nombre'} de la colonne « ${table.headers[ci]!} » (par exemple « ${example} », lu ${formatNumber({}, parsed.value)}) ${n > 1 ? 'pourraient' : 'pourrait'} compter des milliers dans votre export. Vérifiez avant d’appliquer ; au besoin, écrivez les nombres sans séparateur de milliers.`,
    );
  });
  return out;
}

/** Nombre à deux lectures écrit en texte : tout un fichier CSV, ou la cellule de texte d'un classeur. */
const isDoubtfulNumber = (table: CsvTable, row: number, column: number, value: string): boolean =>
  isAmbiguousThousands(value) && (table.typedAsText === true || table.rows[row]?.doubtful?.includes(column) === true);

/** « 12.5 » pour le signe « . » : un seul séparateur, le dernier, suivi d'autre chose que trois chiffres. */
const isDecimalWith = (sign: string, raw: string): boolean => {
  const parts = raw.replace(/[\s€]/g, '').split(sign);
  return parts.length === 2 && /^\d+$/.test(parts[1]!) && parts[1]!.length !== 3;
};

const CHOICE_KINDS = new Set(['state', 'phase']);

function targetValues(t: ImportTargetOption): { key: string; label: string }[] {
  return t.values;
}

function isChoiceTarget(t: ImportTargetOption): boolean {
  return CHOICE_KINDS.has(t.kind) || t.fieldType === 'enum' || t.fieldType === 'multienum';
}

/** Clé externe comparée sans casse ni espaces de bord. */
const normalizeKey = (key: string): string => key.trim().toUpperCase();

export function buildPlan(input: PlanInput): Plan {
  const { table, def, type, settings } = input;
  const targets = importTargets(def, type, { externalKey: true });
  const targetByKey = new Map(targets.map((t) => [t.key, t]));
  const suggested = suggestMapping(table.headers, targets, type.titleLabel);
  const problems: string[] = [];

  let mapping = suggested;
  if (settings.mapping) {
    if (settings.mapping.length !== table.headers.length) {
      problems.push(`Les correspondances fournies (${settings.mapping.length}) ne correspondent pas aux ${table.headers.length} colonnes du fichier : elles ont été proposées à nouveau.`);
    } else {
      mapping = settings.mapping;
    }
  }
  mapping = mapping.map((m) => {
    if (m !== '' && !targetByKey.has(m)) {
      problems.push(`Cible inconnue pour le type « ${type.label} » : ${m}.`);
      return '';
    }
    return m;
  });
  const counts = new Map<string, number>();
  for (const m of mapping) if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  for (const [m, n] of counts) if (n > 1) problems.push(`« ${targetByKey.get(m)!.label} » est associé à ${n} colonnes : gardez-en une seule.`);
  if (!mapping.includes('title') && !mapping.includes('ref')) {
    problems.push('Associez une colonne au titre (ou, pour des mises à jour seulement, à la référence).');
  }
  if (table.headers.length === 0) problems.push('Le fichier est vide : aucune ligne d’en-tête.');
  else if (table.rows.length === 0) problems.push('Le fichier ne contient aucune ligne de données après l’en-tête.');
  if (table.rows.length > IMPORT_MAX_ROWS) problems.push(`Le fichier contient ${formatCount(table.rows.length)} lignes : la limite est de ${formatCount(IMPORT_MAX_ROWS)} par import.`);

  const columns: ImportColumn[] = table.headers.map((header, index) => ({
    index,
    header,
    target: mapping[index] ?? '',
    suggested: suggested[index] ?? '',
    samples: table.rows
      .map((r) => r.cells[index]!.trim())
      .filter((v) => v !== '')
      .slice(0, 3),
  }));

  /* ---------------------------------------------- Correspondances de valeurs (états, phases, options) */
  const valueChoices: ImportValueChoice[] = [];
  mapping.forEach((key, index) => {
    const t = targetByKey.get(key);
    if (!t || !isChoiceTarget(t)) return;
    const found = columnValueChoices(
      table.rows.map((r) => r.cells[index]!),
      targetValues(t),
      { multi: t.fieldType === 'multienum', human: settings.valueMappings?.[key] },
    );
    for (const c of found) {
      if (valueChoices.length >= 1000) break;
      valueChoices.push({ target: key, targetLabel: t.label, raw: c.raw, count: c.count, mappedTo: c.resolved === undefined ? null : (c.resolved ?? ''), automatic: c.automatic, candidates: targetValues(t) });
    }
  });

  /* ------------------------------------------------------------------------------ Objets existants */
  const typeItems = input.existing.filter((i) => i.typeKey === type.key && !i.deletedAt);
  // D-559 : planning exporté par Project OS depuis ce projet : chaque tâche retrouve son élément par son identifiant, quel que soit le type importé.
  const titleColumn = mapping.indexOf('title');
  const back = planningReturn(table.planningOrigins, input.existing, (row) => (titleColumn < 0 ? '' : (table.rows[row]?.cells[titleColumn] ?? '')));
  const follows = back.ids.size ? followedPeriods(def, input.existing) : new Map<string, Period>();
  const parentIds = new Set(input.existing.filter((i) => !i.deletedAt && i.parentId).map((i) => i.parentId!));
  /** Colonne d'un planning reconnu, sauf si la personne l'a écartée ; un type importé sans champ pour elle ne l'écarte pas. */
  const planningColumn = (header: string): number => {
    const at = table.headers.indexOf(header);
    return at >= 0 && mapping[at] === '' && suggested[at] !== '' ? -1 : at;
  };
  const periodColumns = [PLANNING_START_HEADER, PLANNING_END_HEADER, PLANNING_PERSON_HEADER].map(planningColumn);
  const [startColumn, endColumn, personColumn] = periodColumns as [number, number, number];
  const summaryColumn = table.headers.indexOf(SUMMARY_HEADER);
  const rowNumber = planningRowNumber(table.headers);
  const byRef = new Map(input.existing.filter((i) => !i.deletedAt).map((i) => [i.ref.toUpperCase(), i]));
  const byTitle = new Map<string, Item[]>();
  // D-1236 : jalons d'un planning, créés sous leur propre type ; un planning importé une seconde fois les retrouve, quel que soit le choix d'aujourd'hui.
  const milestones = milestoneChoice(def, type, table.planningMarks, settings);
  const milestoneKeys = new Set((milestones?.types ?? []).map((t) => t.key));
  const milestoneItems = input.existing.filter((i) => milestoneKeys.has(i.typeKey) && !i.deletedAt);
  const matchItems = [...typeItems, ...milestoneItems];
  const milestoneByTitle = new Map<string, Item[]>();
  const groupByTitle = (into: Map<string, Item[]>, items: readonly Item[]) => {
    for (const it of items) {
      const k = normalizeLabel(it.title);
      into.set(k, [...(into.get(k) ?? []), it]);
    }
  };
  groupByTitle(byTitle, typeItems);
  groupByTitle(milestoneByTitle, milestoneItems.filter((i) => i.typeKey === milestones?.type?.key));
  // Clé externe (D-41) : seuls les objets de ce type, déjà lus (`existing`), qui en portent une. Une clé
  // d'un autre outil (profil différent, quand les deux sont connus) ne rapproche rien.
  // Numéros connus de chaque élément (S28) : celui de sa provenance, puis ceux retenus par les lots précédents ; un numéro
  // d'un autre outil (profil différent, quand les deux sont connus) ne compte pas.
  // D-379 (DATA-N09) : un planning (Microsoft Project, MPX, MPP) dont l'« Identificateur unique » n'est relié à rien est
  // rapproché par cet identifiant, propre au fichier : sa provenance est le nom du fichier, jamais confondue avec un autre
  // planning qui réutilise les mêmes numéros. Deux tâches de même nom restent deux tâches.
  const uidColumn = table.headers.indexOf(PLANNING_UID_HEADER);
  const planningUid = uidColumn >= 0 && table.headers.includes(OUTLINE_LEVEL_HEADER) && !mapping.includes('externalKey') ? uidColumn : -1;
  const toolSource = settings.externalSource ?? (planningUid >= 0 ? `Planning « ${input.fileName} »`.slice(0, 80) : undefined);
  const sameTool = (source: string | null | undefined) => !(toolSource && source && source !== toolSource);
  const keysOf = new Map<string, Set<string>>();
  const addKey = (itemId: string, key: string) => keysOf.set(itemId, (keysOf.get(itemId) ?? new Set()).add(normalizeKey(key)));
  for (const it of matchItems) if (it.origin.kind === 'import' && it.origin.externalKey && sameTool(it.origin.externalSource)) addKey(it.id, it.origin.externalKey);
  const typeIds = new Set(matchItems.map((i) => i.id));
  for (const r of input.retainedKeys ?? []) if (typeIds.has(r.itemId) && sameTool(r.source)) addKey(r.itemId, r.key);
  const byExternal = new Map<string, Item[]>();
  for (const it of matchItems) {
    for (const k of keysOf.get(it.id) ?? []) byExternal.set(k, [...(byExternal.get(k) ?? []), it]);
  }
  // Garde-fou (relecture D-379) : un autre planning portant le même nom de fichier réutilise les mêmes identifiants (Microsoft
  // Project numérote depuis 1). Si la plupart des tâches retrouvées par identifiant ont un autre titre, ce n'est pas le même
  // planning : aucun rapprochement par identifiant, et les identifiants de ce fichier ne sont pas retenus.
  let uidTrusted = planningUid >= 0;
  if (uidTrusted) {
    let found = 0;
    let differ = 0;
    for (const [i, r] of table.rows.entries()) {
      if (back.items[i]) continue;
      const key = r.cells[planningUid]?.trim();
      const same = key ? (byExternal.get(normalizeKey(key)) ?? []) : [];
      if (same.length !== 1) continue;
      found++;
      if (titleColumn < 0 || normalizeLabel(r.cells[titleColumn] ?? '') !== normalizeLabel(same[0]!.title)) differ++;
    }
    if (found > 0 && differ * 2 > found) uidTrusted = false;
  }
  let otherPlanningWarned = false;
  const hasOtherKey = (it: Item, key: string): boolean => {
    const known = keysOf.get(it.id);
    return !!known && known.size > 0 && !known.has(normalizeKey(key));
  };
  /** D-1236 : jalon déjà importé d'une ligne (identifiant du fichier, sinon même titre), sous un autre type que celui de l'import. */
  const knownMilestone = (index: number): { item: Item; by: 'external' | 'title' } | null => {
    if (milestoneItems.length === 0) return null;
    const cells = table.rows[index]!.cells;
    const key = planningUid >= 0 ? cells[planningUid]!.trim() : '';
    const same = key && uidTrusted ? (byExternal.get(normalizeKey(key)) ?? []).filter((i) => !back.ids.has(i.id)) : [];
    if (same.length > 0) return same.length === 1 && same[0]!.typeKey !== type.key ? { item: same[0]!, by: 'external' } : null;
    if (!table.planningMarks?.[index]?.milestone || titleColumn < 0) return null;
    const titled = (milestoneByTitle.get(normalizeLabel(cells[titleColumn] ?? '')) ?? []).filter((i) => !back.ids.has(i.id) && (!key || !hasOtherKey(i, key)));
    return titled.length === 1 ? { item: titled[0]!, by: 'title' } : null;
  };
  /** Jalon déjà importé comme élément ordinaire, avant d'avoir un type à lui : il garde son type, donc ses colonnes de dates. */
  const keepsType = (index: number): boolean => {
    const cells = table.rows[index]!.cells;
    const key = planningUid >= 0 ? cells[planningUid]!.trim() : '';
    if (key && uidTrusted && (byExternal.get(normalizeKey(key)) ?? []).filter((i) => !back.ids.has(i.id)).length === 1) return true;
    if (titleColumn < 0) return false;
    return (byTitle.get(normalizeLabel(cells[titleColumn] ?? '')) ?? []).filter((i) => !back.ids.has(i.id) && (!key || !hasOtherKey(i, key))).length === 1;
  };
  const personName = currentName(input.people);
  const lookupRef = (ref: string) => {
    const it = byRef.get(ref.trim().toUpperCase());
    return it ? { id: it.id, typeKey: it.typeKey } : null;
  };
  const refLabel = (id: FieldValue | undefined): string => {
    return linkedIds(id).map((x) => input.existing.find((i) => i.id === x)?.ref ?? x).join(', ');
  };

  const peopleAt = peopleReader(table, input.listed ?? (() => false), personName);
  /** Dit une fois par fichier. */
  const toldOnce = new Set<string>();
  const doubted = new Set<number>();
  const guessed = new Set<number>();

  const dateMessages = ambiguousDateMessages(table, mapping, targetByKey);
  const numberMessages = ambiguousNumberMessages(table, mapping, targetByKey);
  const refSeen = new Map<string, number>(); // référence → première ligne
  const keySeen = new Map<string, number>(); // clé externe → première ligne
  const titleSeen = new Map<string, { line: number; ref: string | null; key: string | null; number: string | null }>(); // titre → première ligne
  const claimed = new Map<string, number>(); // objet rapproché → ligne

  const rows: PlannedRow[] = table.rows.map((r, index) => {
    const errors: { column: string | null; message: string }[] = [];
    const warnings: string[] = [];
    const warningDetails: ImportRowWarning[] = [];
    const warn = (code: ImportWarningCode, message: string) => {
      warningDetails.push({ code, message });
      warnings.push(message);
    };
    if (r.issue) errors.push({ column: null, message: r.issue });
    /** Élément reconnu par son identifiant ; mis à jour (`updates`), la ligne s'écrit selon le type de cet élément. */
    const known = back.items[index] ?? null;
    const requested = settings.decisions?.[String(index)];
    const mark = table.planningMarks?.[index] ?? null;
    const reached = known ? null : knownMilestone(index);
    const updates = requested === 'create' ? null : (known ?? reached?.item ?? null);
    /** Jalon à créer sous son propre type. */
    const milestoneType = !updates && mark?.milestone && milestones?.type && (requested === 'create' || !keepsType(index)) ? milestones.type : null;
    const rowType = (updates && findType(def, updates.typeKey)) ?? milestoneType ?? type;
    const workflow = findWorkflow(def, rowType.key);
    const cells: ImportRowPreview['cells'] = [];
    const patch: FieldValues = {};
    let titleValue: string | null = null;
    let refValue: string | null = null;
    let externalKey: string | null = planningUid >= 0 ? r.cells[planningUid]!.trim() || null : null;
    let stateKey: string | null | undefined;
    let phaseValue: string | null | undefined;

    const people: RowPeople = new Map();
    const once = (message: string) => {
      if (!toldOnce.has(message)) warn('method_rule', message);
      toldOnce.add(message);
    };
    /** Case de personnes (D-1525) : la première est rendue, toutes sont gardées sous le champ. */
    const firstPerson = (ci: number, field: string | undefined): string => {
      const read = peopleAt(index, ci);
      if (read.things.length) once(`Le fichier affecte aussi ${namesList(read.things.map((x) => `« ${x} »`))} : c’est un matériel ou un coût, pas une personne. Il n’est pas repris.`);
      if (read.doubt && !doubted.has(ci)) {
        doubted.add(ci);
        warn('method_rule', `« ${quoteShort(r.cells[ci]!.trim(), 200)} » est repris comme une seule personne, comme les autres cases écrites ainsi. S’il y en a plusieurs, séparez leurs noms par un point-virgule dans le fichier.`);
      }
      if (read.guess && !guessed.has(ci)) {
        guessed.add(ci);
        warn('method_rule', `« ${quoteShort(r.cells[ci]!.trim(), 200)} » est lu comme ${read.people.length} personnes, comme les autres cases écrites ainsi : ${namesList(read.people.map((x) => x.name))}. Si ce n’est pas juste, corrigez le fichier : un point-virgule entre deux personnes, jamais dans un nom.`);
      }
      if (field && read.people.length) people.set(field, read.people);
      return read.people[0]?.name ?? '';
    };

    mapping.forEach((key, ci) => {
      if (!key) return;
      const t = targetByKey.get(key)!;
      const raw = r.cells[ci]!;
      const trimmed = raw.trim();
      const header = table.headers[ci]!;
      // Clé externe : texte libre de l'outil d'origine, sans conversion (hors de la règle commune `readTargetCell`).
      if (key === 'externalKey') {
        externalKey = trimmed || null;
        cells.push({ target: key, label: t.label, raw, display: trimmed });
        return;
      }
      // Dates et personne d'un élément reconnu : écrites plus bas, d'après la période du fichier.
      const fromPeriod = (updates !== null || milestoneType !== null) && periodColumns.includes(ci);
      const own = t.kind === 'field' ? (fromPeriod ? type : rowType).fields.find((x) => !x.formula && `field:${x.key}` === key) : undefined;
      const f = own ?? (t.kind === 'field' && rowType !== type ? sameRoleField(type, rowType, key.slice('field:'.length)) : undefined);
      if (t.kind === 'field' ? !f : t.kind === 'state' && rowType.key !== type.key) {
        if (trimmed) warn('method_rule', `« ${t.label} » non repris : ${updates ? updates.ref : 'ce jalon'} est de type « ${rowType.label} ».`);
        return;
      }
      // Lecture de la cellule : règle commune de l'import et des connecteurs (CH-31).
      // Une case de personnes se découpe d'abord ; « Plusieurs personnes » les prend toutes.
      const several = f?.type === 'people' && ci === table.planningPeople?.column;
      const person = f?.type === 'person' || several ? firstPerson(ci, several || fromPeriod ? undefined : f.key) : null;
      // Un planning donne ses personnes une par une : un nom qui contient une virgule reste entier.
      const names = several ? peopleAt(index, ci).people.map((p) => p.name) : null;
      const value = person ?? (f?.type === 'people' ? withoutUnits(raw) : raw);
      const read = names ? { value: names.length ? names : null, display: names.join(', '), error: null, unknown: [] } : readTargetCell(t, f, value, { valueMap: settings.valueMappings?.[key], lookupRef, personName });
      if (t.kind === 'title') {
        if (read.error) errors.push({ column: header, message: read.error });
        else if (read.value !== null) titleValue = read.value as string;
        cells.push({ target: key, label: t.label, raw, display: read.display });
      } else if (t.kind === 'ref') {
        refValue = read.value as string | null;
        cells.push({ target: key, label: t.label, raw, display: read.display });
      } else if (t.kind === 'state' || t.kind === 'phase') {
        if (read.error) errors.push({ column: header, message: `${read.error.replace(`${t.label} : `, '')} Choisissez une correspondance.` });
        else if (trimmed && t.kind === 'state') stateKey = read.value as string | null;
        else if (trimmed) phaseValue = read.value as string | null;
        cells.push({ target: key, label: t.label, raw, display: read.display });
      } else {
        const fd = f!;
        if (fromPeriod) {
          cells.push({ target: key, label: t.label, raw, display: read.display });
          return;
        }
        // La colonne est indiquée à part : le libellé du champ en tête du message serait redondant.
        if (read.error) errors.push({ column: header, message: read.error.replace(`« ${fd.label} » : `, '') });
        else if (read.value !== null) patch[fd.key] = read.value;
        else if (trimmed && (fd.type === 'enum' || fd.type === 'multienum')) patch[fd.key] = null; // « laisser vide » choisi
        // Date lisible dans les deux sens : lue jour/mois comme toujours, mais visible (canal d'avertissements existant ; non bloquant).
        if (!read.error && dateMessages.has(key) && isAmbiguousSlashDate(trimmed)) warn('method_rule', dateMessages.get(key)!);
        if (!read.error && numberMessages.has(key) && isDoubtfulNumber(table, index, ci, trimmed)) warn('method_rule', numberMessages.get(key)!);
        cells.push({ target: key, label: t.label, raw, display: isLinkField(fd) ? refLabel(read.value) : read.display });
      }
    });

    /* --------------------------------------------------------------------------- Rapprochement */
    const found = known ?? reached?.item ?? null;
    let match: ImportRowPreview['match'] = found ? { itemId: found.id, ref: found.ref, title: found.title, by: reached?.by ?? 'ref' } : null;
    if (updates || milestoneType) {
      const cell = (ci: number) => (ci < 0 ? null : r.cells[ci]!.trim() || null);
      const person = personColumn < 0 ? null : firstPerson(personColumn, rowType.roles?.assignee) || null;
      const returned = updates
        ? returnedFields(def, updates, { start: cell(startColumn), end: cell(endColumn), person, summary: cell(summaryColumn) === 'Oui', filledActuals: table.planningOrigins?.[index]?.filledActuals }, { hasChildren: parentIds.has(updates.id), computed: follows.get(updates.id) ?? null })
        : { values: milestoneFields(milestoneType!, cell(endColumn) ?? cell(startColumn), person), note: null };
      if (returned.note) warn('method_rule', returned.note);
      for (const [key, value] of Object.entries(returned.values)) {
        const f = rowType.fields.find((x) => x.key === key && !x.formula);
        if (!f) continue;
        const c = convertCell(f, value, { personName });
        if (c.error) errors.push({ column: null, message: c.error });
        else patch[key] = c.value;
      }
    }
    let ambiguous: ImportRowPreview['ambiguous'] = [];
    const rv = refValue as string | null;
    const tv = titleValue as string | null;
    const ek = externalKey as string | null;
    const sameKey = !found && ek && (planningUid < 0 || uidTrusted) ? (byExternal.get(normalizeKey(ek)) ?? []).filter((i) => !back.ids.has(i.id)) : [];
    if (planningUid >= 0 && !uidTrusted && !otherPlanningWarned && back.ids.size === 0) {
      otherPlanningWarned = true;
      warn('other_planning', `Les identifiants de ce planning désignent des tâches de titres différents déjà importées depuis un fichier de même nom : autre planning probable, rapprochement par titre seulement.`);
    }
    // Clé externe d'abord ; plusieurs objets de même clé : aucun rapprochement par clé (jamais un choix au hasard).
    if (sameKey.length === 1) match = { itemId: sameKey[0]!.id, ref: sameKey[0]!.ref, title: sameKey[0]!.title, by: 'external' };
    else if (sameKey.length > 1) warn('duplicate_external_key', `${sameKey.length} objets portent déjà ce numéro de ticket (${sameKey.map((i) => i.ref).join(', ')}) : pas de rapprochement par numéro de ticket.`);
    if (!match && rv) {
      const it = byRef.get(rv.toUpperCase());
      if (it && it.typeKey === type.key) match = { itemId: it.id, ref: it.ref, title: it.title, by: 'ref' };
      else if (it) warn('other_type_ref', `La référence « ${rv} » désigne un élément d’un autre type (${it.ref} « ${it.title} ») : pas de rapprochement par référence.`);
    }
    if (!match && tv) {
      // Un objet qui porte le numéro de ticket d'un autre ticket n'est pas celui-ci, même sous le même titre.
      const same = (byTitle.get(normalizeLabel(tv)) ?? []).filter((i) => !back.ids.has(i.id) && (!ek || !hasOtherKey(i, ek)));
      if (same.length === 1) match = { itemId: same[0]!.id, ref: same[0]!.ref, title: same[0]!.title, by: 'title' };
      else if (same.length > 1) {
        ambiguous = same.map((i) => ({ itemId: i.id, ref: i.ref, title: i.title }));
        warn('ambiguous_title', `${same.length} objets portent déjà ce titre (${same.map((i) => i.ref).join(', ')}) : aucun rapprochement proposé.`);
      }
    }
    // Un avoir reconnu (D-1215) : son montant se relit avec le signe moins, que la facture refuse.
    const own = match && requested !== 'create' ? (known ?? typeItems.find((i) => i.id === match!.itemId)) : undefined;
    const signed = own ? typeForItem(def, rowType, own.fields) : rowType;
    if (signed !== rowType) {
      mapping.forEach((key, ci) => {
        const at = rowType.fields.findIndex((x) => !x.formula && `field:${x.key}` === key);
        const [was, now, header] = [rowType.fields[at], signed.fields[at], table.headers[ci]!];
        if (!was || !now || (was.min === now.min && was.max === now.max)) return;
        const read = readTargetCell(targetByKey.get(key!)!, now, r.cells[ci]!, { lookupRef, personName });
        errors.splice(0, errors.length, ...errors.filter((e) => e.column !== header), ...(read.error ? [{ column: header, message: read.error.replace(`« ${now.label} » : `, '') }] : []));
        delete patch[now.key];
        if (!read.error && read.value !== null) patch[now.key] = read.value;
        const cell = cells.find((c) => c.target === key);
        if (cell) cell.display = read.display;
      });
    }
    const note = match ? undefined : back.notes.get(index);
    if (note) warn('unknown_ref', note);
    if (rv && !match) {
      warn('unknown_ref', `Référence « ${rv} » absente du projet : l’objet reçoit une référence du projet, « ${rv} » est gardée dans sa provenance.`);
    }

    /* --------------------------------------------------------------------------------- Doublons */
    // Même référence ; ou même titre, sauf si les deux lignes portent des références différentes (simple alerte).
    let duplicateOf: number | null = null;
    if (rv) {
      const first = refSeen.get(normalizeLabel(rv));
      if (first !== undefined) {
        duplicateOf = first;
        warn('duplicate_ref', `Doublon de la ligne ${first} (même référence).`);
      } else refSeen.set(normalizeLabel(rv), r.line);
    }
    if (ek) {
      const first = keySeen.get(normalizeKey(ek));
      if (first !== undefined) warn('duplicate_external_key', `Même numéro de ticket que la ligne ${first} : les deux lignes ne sont pas fusionnées, vérifiez qu’il ne s’agit pas d’un doublon.`);
      else keySeen.set(normalizeKey(ek), r.line);
    }
    if (duplicateOf === null && tv) {
      const first = titleSeen.get(normalizeLabel(tv));
      const number = rowNumber >= 0 ? r.cells[rowNumber]!.trim() || null : null;
      if (!first) titleSeen.set(normalizeLabel(tv), { line: r.line, ref: rv ? normalizeLabel(rv) : null, key: ek ? normalizeKey(ek) : null, number });
      else if (known) {
        // Reconnue par son identifiant : le même titre qu'une autre ligne n'en fait pas un doublon.
      } else if (first.ref && rv && first.ref !== normalizeLabel(rv)) {
        warn('same_title_other_ref', `Même titre que la ligne ${first.line}, avec une autre référence : vérifiez qu’il ne s’agit pas d’un doublon.`);
      } else if (first.key && ek && first.key !== normalizeKey(ek)) {
        // D-379 : deux lignes du fichier qui portent des identifiants différents sont deux objets ; l'avertissement reste.
        warn('same_title_other_ref', `Même titre que la ligne ${first.line}, avec un autre ${planningUid >= 0 ? 'identifiant' : 'numéro de ticket'} : les deux sont gardées, vérifiez qu’il ne s’agit pas d’un doublon.`);
      } else if (first.number && number && first.number !== number) {
        warn('same_title_other_ref', `Même titre que la ligne ${first.line}, avec un autre numéro : les deux sont gardées, vérifiez qu’il ne s’agit pas d’un doublon.`);
      } else {
        duplicateOf = first.line;
        warn('duplicate_title', `Doublon de la ligne ${first.line} (même titre).`);
      }
    }
    if (match && duplicateOf === null) {
      const other = claimed.get(match.itemId);
      if (other !== undefined) {
        duplicateOf = other;
        warn('already_matched', `La ligne ${other} est déjà rapprochée de ${match.ref} : doublon probable.`);
      } else claimed.set(match.itemId, r.line);
    }

    /* ------------------------------------------------------------------------------- Décisions */
    const allowed: ImportDecision[] = [];
    if (errors.length === 0) {
      if (match) allowed.push('update');
      if (tv) allowed.push('create');
      if (allowed.length === 0) errors.push({ column: null, message: rv ? 'Titre vide et référence introuvable : la ligne ne peut ni créer ni mettre à jour un objet.' : 'Titre vide : la ligne ne peut pas créer d’objet.' });
      else allowed.push('skip');
    }
    const proposed: ImportDecision | null = errors.length ? null : duplicateOf !== null || mark?.inactive ? 'skip' : match ? 'update' : 'create';
    const decision: ImportDecision | null = errors.length ? null : requested && allowed.includes(requested) ? requested : proposed;

    /* -------------------------------------------------------- Statut visé et changements prévus */
    let path: string[] = [];
    let state: ImportRowPreview['state'] = null;
    const changes: ImportRowPreview['changes'] = [];
    const current = known ?? (match ? matchItems.find((i) => i.id === match!.itemId) ?? null : null);
    // D-1236 : une tâche désactivée ne compte pas dans le planning du fichier ; la personne peut la reprendre quand même.
    if (mark?.inactive) {
      const gone = !!current && stateCategory(def, current.typeKey, current.state) === 'cancelled';
      warn('method_rule', match ? `Tâche désactivée dans le fichier : ${match.ref} garde ses valeurs.${gone ? '' : ' Annulez cet élément s’il n’a plus lieu d’être.'}` : 'Tâche désactivée dans le fichier : elle n’est pas importée. Choisissez « Créer » pour la reprendre.');
    }
    if (workflow && decision && decision !== 'skip') {
      const from = decision === 'update' && current ? current.state : workflow.initial;
      const to = stateKey ?? (decision === 'create' ? workflow.initial : from);
      if (to) {
        const p = statePath(workflow, from, to);
        if (p === null) {
          errors.push({
            column: null,
            message: `Le statut « ${findState(workflow, to)?.label ?? to} » n’est pas atteignable depuis « ${findState(workflow, from)?.label ?? from} » selon les statuts du type.`,
          });
        } else {
          path = p;
          state = { key: to, label: findState(workflow, to)?.label ?? to, steps: p.map((k) => findState(workflow, k)?.label ?? k) };
        }
      }
    }
    // Option retirée du choix (D-595) : le fichier peut encore la porter, la personne le voit avant d'importer.
    for (const [k, v] of Object.entries(patch)) {
      const f = rowType.fields.find((x) => x.key === k);
      const chosen = Array.isArray(v) ? v : [v];
      for (const o of f?.options ?? []) if (o.retired && chosen.includes(o.key) && !jsonEqual(current?.fields[k] ?? null, v)) warn('method_rule', `« ${f!.label} » : l’option « ${o.label} » n’est plus proposée.`);
    }
    if (decision === 'update' && current) {
      // Rapprochement par titre : titres identiques après normalisation, le titre existant est conservé.
      if (match!.by === 'title') titleValue = null;
      keepOwner(people, patch, current, input.sharing, updates !== null);
      if (titleValue !== null && titleValue !== current.title) changes.push({ label: 'Titre', before: current.title, after: titleValue });
      for (const [k, v] of Object.entries(patch)) {
        if (jsonEqual(current.fields[k] ?? null, v)) {
          delete patch[k];
          continue;
        }
        const f = rowType.fields.find((x) => x.key === k);
        const show = (x: FieldValue | undefined) => (f && isLinkField(f) ? refLabel(x) : displayValue(f, x ?? null));
        changes.push({ label: f?.label ?? k, before: show(current.fields[k]), after: show(v) });
      }
      // Choix qui ne va plus avec la liste dont il dépend (D-595) : l'écriture le videra, l'aperçu le dit.
      const after = applyFieldPatch(rowType.fields, current.fields, patch).values;
      for (const f of rowType.fields) if (f.optionsFrom && !(f.key in patch) && !jsonEqual(current.fields[f.key] ?? null, after[f.key] ?? null)) changes.push({ label: f.label, before: displayValue(f, current.fields[f.key] ?? null), after: displayValue(f, after[f.key] ?? null) });
      if (path.length) changes.push({ label: 'Statut', before: findState(workflow, current.state)?.label ?? '', after: state?.label ?? '' });
      if (phaseValue !== undefined && phaseValue !== current.phase) {
        changes.push({ label: 'Étape', before: def.phases.find((p) => p.key === current.phase)?.label ?? '', after: def.phases.find((p) => p.key === phaseValue)?.label ?? '' });
      } else if (phaseValue === current.phase) phaseValue = undefined;
    }

    const finalDecision = errors.length ? null : decision;
    const status: ImportRowPreview['status'] = errors.length
      ? 'error'
      : finalDecision === 'skip'
        ? 'skip'
        : finalDecision === 'create'
          ? 'create'
          : changes.length
            ? 'update'
            : 'unchanged';
    // Réponse H-5 : une décision qui arrive dans un état terminé est signalée et demandera une confirmation distincte.
    const decisionTaken =
      (status === 'create' || (status === 'update' && path.length > 0)) &&
      type.traits.includes('decision') &&
      !!state &&
      findState(workflow, state.key)?.category === 'done';
    if (decisionTaken) warn('decision_taken', `Décision importée comme prise (statut « ${state!.label} ») : confirmation distincte demandée avant l’import.`);
    const sourceLabel = `${input.fileName}, ligne ${r.line}${rv && !(match && match.by === 'ref') ? ` (référence d’origine « ${rv} »)` : ''}${ek ? (planningUid >= 0 ? ` (identifiant unique « ${ek} »)` : ` (numéro de ticket « ${ek} »)`) : ''}`;
    return {
      index,
      line: r.line,
      title: titleValue ?? current?.title ?? '',
      status,
      proposed: errors.length ? null : proposed,
      decision: finalDecision,
      allowed: errors.length ? [] : allowed,
      match,
      ambiguous,
      duplicateOf,
      cells,
      state,
      changes,
      errors,
      warnings,
      warningDetails,
      decisionTaken,
      titleValue: finalDecision === 'update' && titleValue === current?.title ? null : titleValue,
      patch,
      statePath: path,
      phaseValue,
      sourceLabel,
      externalKey: known || (planningUid >= 0 && !uidTrusted) ? null : ek,
      externalSource: !known && ek && (planningUid < 0 || uidTrusted) ? (toolSource ?? null) : null,
      ...(milestoneType && finalDecision === 'create' ? { typeKey: milestoneType.key } : {}),
      ...(mark && rowType !== type && finalDecision !== 'skip' ? { typeLabel: rowType.label } : {}),
      ...(people.size ? { people } : {}),
      point: isMilestoneType(def, finalDecision === 'create' ? rowType.key : (current?.typeKey ?? rowType.key)),
    };
  });

  // BAO-2 : hiérarchie gardée (réglage explicite seulement ; sans lui, rien ne change, ni le plan ni l'empreinte).
  assignHierarchy(rows, table, settings);
  // D-337 : avancement réel et référence (réglage explicite seulement ; sans lui, rien ne change, ni le plan ni l'empreinte).
  const byId = new Map(input.existing.map((i) => [i.id, i]));
  if (settings.keepProgress === true && input.today) {
    const hasChildren = (id: string) => parentIds.has(id);
    assignProgress(rows, table, (id) => byId.get(id), input.today, hasChildren);
    // Des demi-journées ne valent que pour les dates qui viennent du même fichier (D-1368).
    const mapped = [startColumn, endColumn].every((c) => c >= 0 && mapping[c] !== '');
    const dated = (i: number) => startColumn >= 0 && endColumn >= 0 && (mapped || !!rows[i]?.point || !!back.items[i]);
    assignScheduling(rows, table, (id) => byId.get(id), hasChildren, (i) => table.planningOrigins?.[i]?.heldStart ?? null, dated);
  }

  assignShares(rows, def, type.key, input.sharing, (id) => byId.get(id), table.planningPeople !== undefined);
  warnWholeDays(rows, table, settings.keepLinks === true);

  return { columns, targets, valueChoices, rows, problems, milestones };
}

/** D-1236 : date et personne d'un jalon à créer, sous les champs de son type. */
function milestoneFields(type: ObjectTypeDef, day: string | null, person: string | null): Record<string, string> {
  const dateKey = dueKeyOf(type);
  const personKey = type.roles?.assignee;
  return { ...(dateKey && day ? { [dateKey]: day } : {}), ...(personKey && person ? { [personKey]: person } : {}) };
}

/** Avertissement de hiérarchie posé sur chaque ligne (pour le retirer quand la hiérarchie est refaite). */
const hierarchyWarningOf = new WeakMap<PlannedRow, string>();

/**
 * BAO-2 (D-259) : parent de chaque création d'après le niveau hiérarchique, quand `keepHierarchy` est vrai. Refaite par le
 * service après chaque passage qui met des lignes en erreur (NULL d'Access/ODB, bornes du partage, simulation du noyau) :
 * une ligne en erreur n'est jamais parent, son enfant est rattaché à l'ancêtre importé le plus proche, avec un avertissement.
 * Rend vrai si le parent d'une ligne écrite a changé (le service refait alors la simulation). Sans le réglage : aucun effet.
 */
export function assignHierarchy(rows: PlannedRow[], table: CsvTable, settings: ImportSettings): boolean {
  const levelColumn = table.headers.indexOf(OUTLINE_LEVEL_HEADER);
  if (settings.keepHierarchy !== true || levelColumn < 0) return false;
  const h = hierarchyOf(
    rows.map((row, i) => ({ level: readOutlineLevel(table.rows[i]!.cells[levelColumn]), kept: row.status !== 'error' && row.status !== 'skip', line: row.line })),
  );
  let changed = false;
  rows.forEach((row, i) => {
    const previous = row.parentIndex;
    delete row.parentIndex;
    delete row.parentLine;
    // Ligne en erreur ou ignorée : jamais parent ni enfant ; son dernier avertissement de hiérarchie reste (il dit à quoi
    // elle aurait été rattachée).
    if (row.status === 'error' || row.status === 'skip') return;
    const old = hierarchyWarningOf.get(row);
    if (old !== undefined) {
      hierarchyWarningOf.delete(row);
      const k = row.warningDetails.findIndex((w) => w.code === 'method_rule' && w.message === old);
      if (k >= 0) row.warningDetails.splice(k, 1);
      row.warnings = row.warningDetails.map((w) => w.message);
    }
    const parent = h.parentIndex[i];
    const warning = h.warnings[i];
    if (row.status === 'create' && parent !== null && parent !== undefined) {
      row.parentIndex = parent;
      row.parentLine = rows[parent]!.line;
    }
    if (row.parentIndex !== previous) changed = true;
    // Avertissement non bloquant, par le canal existant (code générique `method_rule`, comme les dates ambiguës ; demande 11).
    if (row.status === 'create' && warning) {
      row.warningDetails.push({ code: 'method_rule', message: warning });
      row.warnings = row.warningDetails.map((w) => w.message);
      hierarchyWarningOf.set(row, warning);
    }
  });
  return changed;
}

/** Compte des lignes par statut. */
export function countStatuses(rows: { status: ImportRowPreview['status'] }[]): Record<ImportRowPreview['status'], number> {
  const counts = { create: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
  for (const r of rows) counts[r.status]++;
  return counts;
}

/** Aperçu public d'une ligne planifiée (sans les données d'exécution). */
export function toPreviewRow(r: PlannedRow): ImportRowPreview {
  const { titleValue: _t, patch: _p, statePath: _s, phaseValue: _ph, sourceLabel: _l, externalKey: _k, externalSource: _o, parentIndex: _pi, typeKey: _t2, point: _pt, people: _pp, ...preview } = r;
  return preview;
}

/* ------------------------------------------------------------------------------------------------------------------------
 * S06 (tranche s06-versions, mandat D-288) : versions d'un même document dans un dossier importé. Règle pure, seule de son
 * espèce : l'examen du dossier (`imports.scanDocuments`) la joue pour proposer les groupes, l'écran du plan d'import la rejoue
 * sur l'ordre que Claire corrige (`versionOrderNotes`). Aucune fusion silencieuse : deux fichiers ne sont proposés comme
 * versions d'un même document que s'ils portent le même nom, une fois la marque de version retirée, et la même extension ; le
 * plan les montre, et Claire peut corriger l'ordre ou séparer.
 * ---------------------------------------------------------------------------------------------------------------------- */

/** Fichier vu par la règle : nom (avec extension) et date de modification (ISO). */
export interface VersionFile {
  fileName: string;
  modifiedAt: string;
}

/** Groupe proposé : titre du document, fichiers dans l'ordre des versions, remarques (conflit de date, nom ambigu). */
export interface VersionGroup {
  title: string;
  files: string[];
  notes: string[];
}

/** Marque lue en fin de nom : nom commun, numéro (parties d'un « v1.2 »), ou version finale. */
export interface VersionMarker {
  base: string;
  rank: number[];
  final: boolean;
}

const SEPARATOR = String.raw`[\s_.\-–—]+`;
const NUMBERED = new RegExp(String.raw`^(.*?)${SEPARATOR}[([]?(?:v|ver|version)\s*(\d{1,4}(?:[.,_]\d{1,4})*)[)\]]?$`, 'iu');
const FINAL = new RegExp(String.raw`^(.*?)${SEPARATOR}[([]?(?:finale?|d[ée]finitif|d[ée]finitive|vf)[)\]]?$`, 'iu');

/** Marque de version d'un nom de fichier sans extension ; `null` sans marque, ou si rien ne reste devant elle. */
export function versionMarker(stem: string): VersionMarker | null {
  const name = stem.trim();
  const numbered = NUMBERED.exec(name);
  if (numbered && numbered[1]!.trim()) return { base: numbered[1]!.trim(), rank: numbered[2]!.split(/[.,_]/).map(Number), final: false };
  const final = FINAL.exec(name);
  if (final && final[1]!.trim()) return { base: final[1]!.trim(), rank: [], final: true };
  return null;
}

function splitName(fileName: string): { stem: string; extension: string } {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? { stem: fileName.slice(0, dot), extension: fileName.slice(dot).toLowerCase() } : { stem: fileName, extension: '' };
}

/** Rang d'un fichier : sans marque (0) < numéroté (1, puis le numéro) < final (2). */
function rankOf(marker: VersionMarker | null): [number, number[]] {
  return marker === null ? [0, []] : marker.final ? [2, []] : [1, marker.rank];
}

function compareRanks(a: [number, number[]], b: [number, number[]]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  for (let i = 0; i < Math.max(a[1].length, b[1].length); i++) {
    const d = (a[1][i] ?? 0) - (b[1][i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

const sameRank = (a: [number, number[]], b: [number, number[]]) => compareRanks(a, b) === 0;
const pad = (n: number) => String(n).padStart(2, '0');

/** Date et heure du poste, « JJ/MM/AAAA à HH:MM ». */
function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} à ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Remarques sur un ordre de versions (proposé ou corrigé) : fichier plus ancien qu'une version qui le précède (conflit de date),
 * fichier sans marque, fichiers de même marque. Ne change rien à l'ordre.
 */
export function versionOrderNotes(ordered: readonly VersionFile[]): string[] {
  const notes: string[] = [];
  const ranks = ordered.map((f) => rankOf(versionMarker(splitName(f.fileName).stem)));
  ordered.forEach((f, i) => {
    if (ranks[i]![0] === 0) notes.push(`« ${f.fileName} » ne porte pas de numéro de version : vérifiez sa place dans l’ordre des versions.`);
  });
  const told = new Set<number>();
  ranks.forEach((r, i) => {
    if (r[0] === 0 || told.has(i)) return;
    const same = ranks.map((x, j) => (j !== i && sameRank(x, r) ? j : -1)).filter((j) => j > i);
    if (same.length === 0) return;
    [i, ...same].forEach((j) => told.add(j));
    const names = [i, ...same].map((j) => `« ${ordered[j]!.fileName} »`);
    notes.push(`${names.slice(0, -1).join(', ')} et ${names[names.length - 1]} portent la même marque de version : rangés d’après la date du fichier, vérifiez l’ordre des versions.`);
  });
  let latest: VersionFile | null = null;
  for (const f of ordered) {
    if (latest && f.modifiedAt < latest.modifiedAt) {
      notes.push(`« ${f.fileName} » (modifié le ${when(f.modifiedAt)}) est plus ancien que « ${latest.fileName} » (modifié le ${when(latest.modifiedAt)}) : vérifiez l’ordre des versions.`);
    }
    if (!latest || f.modifiedAt > latest.modifiedAt) latest = f;
  }
  return notes;
}

/**
 * Groupes de versions d'un dossier : fichiers de même nom commun (sans casse ni accents) et de même extension, dont au moins un
 * porte une marque de version, deux fichiers au moins. Ordre : marque (sans marque, puis numéros, puis finale), puis date du
 * fichier, puis nom. Titre proposé : nom commun du premier fichier. Groupes rangés par titre.
 */
export function groupDocumentVersions(files: readonly VersionFile[]): VersionGroup[] {
  const byKey = new Map<string, { file: VersionFile; marker: VersionMarker | null; base: string }[]>();
  for (const file of files) {
    const { stem, extension } = splitName(file.fileName);
    const marker = versionMarker(stem);
    const base = marker?.base ?? stem.trim();
    const key = `${normalizeLabel(base)}\u0000${extension}`;
    byKey.set(key, [...(byKey.get(key) ?? []), { file, marker, base }]);
  }
  const groups: VersionGroup[] = [];
  for (const members of byKey.values()) {
    if (members.length < 2 || members.every((m) => m.marker === null)) continue;
    const sorted = [...members].sort(
      (a, b) => compareRanks(rankOf(a.marker), rankOf(b.marker)) || (a.file.modifiedAt < b.file.modifiedAt ? -1 : a.file.modifiedAt > b.file.modifiedAt ? 1 : 0) || a.file.fileName.localeCompare(b.file.fileName, 'fr'),
    );
    const ordered = sorted.map((m) => m.file);
    groups.push({ title: sorted[0]!.base, files: ordered.map((f) => f.fileName), notes: versionOrderNotes(ordered) });
  }
  return groups.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
}
