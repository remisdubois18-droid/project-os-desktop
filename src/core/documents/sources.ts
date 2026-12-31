/**
 * Sources de données des documents (UC-24, UC-25) — logique pure :
 * catalogue des données disponibles, résolution d'un chemin, validation des correspondances,
 * construction du modèle de rendu, conversion d'une valeur relue vers une valeur de champ.
 * Aucune valeur n'est inventée : une source absente ou vide donne `null`, signalé par l'appelant.
 */
import type {
  Binding,
  BindingIssue,
  EmptyChoice,
  ListBinding,
  ListSourceOption,
  MissingValue,
  SourceOption,
  SourcePath,
  TemplateSlot,
  NativeBlock,
  NativeSpan,
} from '../contracts/api/documents';
import type { FieldValue, Item, ModuleCell, PhaseStatus, Project } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef, RollupDef } from '../contracts/method';
import { formatDateFr, localDay } from '../domain/dates';
import { plural } from '../domain/text';
import { writtenMarks } from './written-marks';
import { xmlLineText } from './xml';
import { displayValue, NAME_SEPARATOR, normalizeFieldValue } from '../domain/fields';
import { shownField, shownProjectField } from '../domain/amount-fields';
import { roundDecimal } from '../domain/decimal';
import { isFormattedNumber, isMoney, unitOf, withoutUnit, writtenNumber } from '../domain/number-format';
import { parseBoolean, parseDate, parseNumber } from '../domain/values';
import { findState, findType, findWorkflow, roleField } from '../domain/method-model';
import { isRollupColumn, rollupColumn } from '../domain/rollups';
import { isLinkField, linkedIds } from '../domain/link-fields';
// BAO-13 étape 2 : mise en forme des montants du noyau (lue, jamais recopiée ni modifiée).
import { formatMoney } from '../finance/format';
import { containsRedactionMarker, isRedactionMarker, LIST_EMPTY, REDACTION_LABEL, REDACTION_PREFIX } from './missing-marker';
import type { RenderCell, RenderModel } from './wordml';
import { typedData } from '../spreadsheets/typed-cells';

/* ------------------------------------------------------------------ Catalogue */

const PROJECT_ATTRS: { key: string; label: string }[] = [
  { key: 'name', label: 'Nom' },
  { key: 'code', label: 'Code' },
  { key: 'description', label: 'Description' },
  { key: 'method', label: 'Méthode' },
];
const ITEM_ATTRS: { key: string; label: string }[] = [
  { key: 'ref', label: 'Référence' },
  { key: 'title', label: 'Titre' },
  { key: 'state', label: 'Statut' },
];
const GENERATION_ATTRS: { key: string; label: string }[] = [
  { key: 'date', label: 'Date de génération' },
  { key: 'author', label: 'Auteur de la génération' },
  { key: 'version', label: 'Numéro de version du document' },
];

/*
 * Étapes, nombres d'éléments et totaux du budget (BAO-13 étape 2, UC-22 ; D-274, réponse 6). Données **dérivées**, rendues
 * par le service des documents (`DataContext`), jamais recalculées ici :
 * - liste réservée `@etapes` (« Étapes du projet » : `@` est impossible dans une clé de type, `KEY_PATTERN`), une ligne par
 *   étape de la méthode, clé de ligne = clé de l'étape, aucun élément ; colonnes `label`, `status`, `milestone`,
 *   `plannedEnd`, `exitedAt` ; filtre `open` = à venir et en cours, `closed` = passées ;
 * - valeurs simples `phases.current`, `phases.milestone` (étape en cours et jalon de sortie de celle-ci), `stats.overdue`,
 *   `stats.done`, `stats.open` (nombres d'éléments vivants, `itemCounts`), `budget.totals` (phrase des totaux).
 * Entrées ajoutées **à la fin** du catalogue (catalogue d'avant inchangé) ; étapes seulement si la méthode en a.
 */
export const PHASES_LIST = '@etapes';
const PHASES_LIST_LABEL = 'Étapes du projet';
const PHASE_COLUMNS: { key: string; label: string }[] = [
  { key: 'label', label: 'Étape' },
  { key: 'status', label: 'Statut de l’étape' },
  { key: 'milestone', label: 'Jalon de sortie' },
  { key: 'plannedEnd', label: 'Fin prévue' },
  { key: 'exitedAt', label: 'Date de validation' },
];
const DERIVED_ATTRS: Record<'phases' | 'stats' | 'budget', { group: string; attrs: { key: string; label: string }[] }> = {
  phases: { group: 'Étapes', attrs: [{ key: 'current', label: 'Étape actuelle' }, { key: 'milestone', label: 'Jalon à franchir' }] },
  stats: { group: 'Nombre d’éléments', attrs: [{ key: 'overdue', label: 'En retard' }, { key: 'done', label: 'Terminés' }, { key: 'open', label: 'Ouverts' }] },
  budget: { group: 'Budget', attrs: [{ key: 'totals', label: 'Totaux du budget' }] },
};
const PHASE_STATUS_LABELS: Record<PhaseStatus, string> = { pending: 'À venir', active: 'En cours', passed: 'Passée' };

/*
 * Rédaction dans le document (mandat D-288, tranche Doc-B3 ; L2.3-a, L2.3-l) : une section ou un tableau que la personne
 * rédige elle-même dans le document généré, jamais une donnée du projet. Entrées ajoutées **à la fin** du catalogue (catalogue
 * d'avant inchangé), dans toute méthode :
 * - valeur simple `redaction.texte` (« À rédiger dans le document ») : **toujours absente** (marqueur visible à compléter),
 *   jamais une valeur, jamais une valeur de référence (`values`) : aucun écart ne la vise, rien ne s'écrit vers le projet ;
 * - liste réservée `@a_remplir` (« Tableau à remplir dans le document », `@` impossible dans une clé de type) : **aucune
 *   ligne**, chaque colonne reliée à `redaction.texte` ; la personne remplit le tableau dans le document.
 * Aucune lecture de plus à la génération : ni le projet, ni un élément, ni une étape (chemin inconnu de `parseSource`, type
 * inconnu de la méthode).
 */
export const REDACTION_SOURCE = 'redaction.texte';
const REDACTION_GROUP = 'Rédaction';
export const FILL_LIST = '@a_remplir';
const FILL_LIST_LABEL = 'Tableau à remplir dans le document';

/**
 * Valeur simple remplie par une colonne de liste (publipostage, US-052, D-345) : la colonne du même nom que l'emplacement,
 * à « Générer depuis une liste » (`merge-list.ts`). Hors de ce geste, **toujours absente** (marqueur visible, motif dit), jamais
 * une valeur de référence ; aucune lecture. Jamais reliée par le nom : choisie.
 */
export const LIST_COLUMN_SOURCE = 'liste.colonne';
export const LIST_COLUMN_LABEL = 'Colonne de la liste (Générer depuis une liste)';
const LIST_COLUMN_REASON = 'Remplie par « Générer depuis une liste »';

export function isListColumnSource(source: SourcePath): boolean {
  return source === LIST_COLUMN_SOURCE;
}

/** Vrai pour la source « à rédiger dans le document » (valeur simple ou colonne d'un tableau à remplir). */
export function isRedactionSource(source: SourcePath): boolean {
  return source === REDACTION_SOURCE;
}

/**
 * Libellé d'une section « à rédiger » reliée par « Créer ce livrable » (relecture R2) : il nomme l'emplacement, pour que le
 * marqueur du document, le titre de son contrôle (DOCX) et le compte rendu de génération disent **quelle** section rédiger.
 */
export function redactionLabel(slot: string): string {
  return `${REDACTION_PREFIX}${slot}`;
}

/**
 * Vrai pour une valeur absente du compte rendu qui est une section « à rédiger » (motif posé par `buildRenderModel`) : le
 * compte rendu la range à part des données vraiment manquantes (relecture R2).
 */
export function isRedactionMissing(m: Pick<MissingValue, 'reason'>): boolean {
  return m.reason === REDACTION_LABEL;
}

/** Borne de l'aperçu d'un bloc verrouillé (`lockedPreview` de `wordml.ts` : 300 caractères, puis « … »). */
const LOCKED_PREVIEW_MAX = 300;

/**
 * Mandat D-288, tranche j2b (D-291, Q23) — nombre de sections encore « à rédiger » d'une version lue en blocs
 * (`documents.readNative`) : valeurs reliées absentes dont le texte est le marqueur d'une section « à rédiger ». Une autre valeur
 * absente (donnée du projet manquante) ne compte pas. Le nombre informe : il ne bloque rien. Les blocs verrouillés ne sont pas
 * comptés ici : `sectionsToWriteOf` refuse de dire un nombre quand l'un d'eux peut porter un marqueur (relance 1, B1).
 */
export function sectionsToWrite(blocks: readonly NativeBlock[]): number {
  const isSection = (l: { text: string; missing: boolean }) => l.missing && isRedactionMarker(l.text);
  let n = 0;
  for (const b of blocks) {
    if (b.kind === 'locked' || b.kind === 'divider' || b.kind === 'image' || b.kind === 'live') continue;
    if (b.kind === 'table') n += b.rows.reduce((sum, r) => sum + r.links.flat().filter(isSection).length, 0);
    else n += b.links.filter(isSection).length;
  }
  return n;
}

/**
 * Un bloc verrouillé (paragraphe stylé, centré, en retrait, en liste, contrôle de contenu…) peut-il cacher une section « à
 * rédiger » ? Oui si son aperçu en montre le marqueur, ou si l'aperçu est tronqué (coupé à la borne, ou fini par « … ») : ce qui
 * suit n'est pas lisible (relance 1, B1).
 */
function lockedMayHideSection(b: Extract<NativeBlock, { kind: 'locked' }>): boolean {
  return containsRedactionMarker(b.preview) || b.preview.length > LOCKED_PREVIEW_MAX || b.preview.endsWith('…');
}

/**
 * Nombre pour une version lue ; `null` (rien n'est dit, jamais 0 ni un nombre trop bas) si la lecture a échoué, si la version n'est
 * pas lisible en blocs, ou si un bloc verrouillé peut cacher une section « à rédiger » (relance 1, B1).
 */
export function sectionsToWriteOf(doc: { editable: boolean; blocks: readonly NativeBlock[] } | null | undefined): number | null {
  if (!doc || !doc.editable) return null;
  if (doc.blocks.some((b) => b.kind === 'locked' && lockedMayHideSection(b))) return null;
  return sectionsToWrite(doc.blocks);
}

/** « 13 sections à rédiger dans la version 1 » ; rien quand le nombre est inconnu ou nul. */
export function sectionsToWriteText(n: number | null | undefined, version: number): string | null {
  if (n === null || n === undefined || n === 0) return null;
  return `${plural(n, 'section à rédiger', 'sections à rédiger')} dans la version ${version}`;
}
const COUNTS_UNREAD = 'Nombres d’éléments non lus';

function derivedOptions(scope: 'phases' | 'stats' | 'budget'): SourceOption[] {
  const { group, attrs } = DERIVED_ATTRS[scope];
  return attrs.map((a) => ({ source: `${scope}.${a.key}`, label: `${group} — ${a.label}`, group }));
}

function itemAttrLabel(type: ObjectTypeDef, key: string): string {
  if (key === 'title') return type.titleLabel || 'Titre';
  return ITEM_ATTRS.find((a) => a.key === key)!.label;
}

export function itemColumnOptions(type: ObjectTypeDef): SourceOption[] {
  return [
    ...ITEM_ATTRS.map((a) => ({ source: a.key, label: itemAttrLabel(type, a.key), group: type.label })),
    ...type.fields.map((f): SourceOption => ({ source: `fields.${f.key}`, label: f.label, group: type.label, ...(f.type === 'number' ? { measure: true } : {}) })),
  ];
}

/*
 * Colonnes d'élément relié (mandat D-288, tranche x-e, passage P-1) : `lien.<type>.<colonne>`, où `<colonne>` est une colonne
 * d'élément (`title`, `ref`, `state`, `fields.<champ>`) d'un élément du type `<type>` relié à la ligne par un lien simple.
 * Jamais une valeur de référence (aucun écart proposé vers l'élément relié) ; plusieurs éléments reliés : joints par « ; ».
 */
export const RELATED_PREFIX = 'lien';

/**
 * Options « élément relié » d'une liste, ajoutées **à la fin** de ses colonnes : pour chaque autre type d'action (trait
 * `action`) de la méthode, son titre, sa personne responsable et son échéance (rôles `assignee` et `due`, s'il les a).
 */
/**
 * Type relié admis pour une liste (relance 2, règle unique du catalogue et du contrôle) : un autre type, de trait `action`.
 */
function relatableType(def: MethodDefinition, listTypeKey: string, typeKey: string): ObjectTypeDef | undefined {
  const a = findType(def, typeKey);
  return a && a.key !== listTypeKey && a.traits.includes('action') ? a : undefined;
}

/**
 * Colonne d'un élément relié admise : `title`, `ref`, `state`, ou un champ qui n'est pas une **référence** (son texte nommerait
 * un troisième élément).
 */
function relatableColumn(type: ObjectTypeDef, column: ParsedColumn): boolean {
  if (!('field' in column)) return true;
  const f = type.fields.find((x) => x.key === column.field);
  return !!f && !isLinkField(f);
}

export function relatedColumnOptions(def: MethodDefinition, type: ObjectTypeDef): SourceOption[] {
  const out: SourceOption[] = [];
  for (const t of def.objectTypes) {
    const a = relatableType(def, type.key, t.key);
    if (!a) continue;
    const group = `Lié : ${a.label}`;
    out.push({ source: `${RELATED_PREFIX}.${a.key}.title`, label: `${group} — ${itemAttrLabel(a, 'title')}`, group });
    for (const role of ['assignee', 'due'] as const) {
      const f = roleField(a, role);
      if (f && relatableColumn(a, { field: f.key })) out.push({ source: `${RELATED_PREFIX}.${a.key}.fields.${f.key}`, label: `${group} — ${f.label}`, group });
    }
  }
  return out;
}

/*
 * Totaux d'un type (D-611) : `rollup.<clé>`, comme la colonne des listes. Valeur simple : le total du document ; colonne : celui de
 * chaque ligne. Calculés par le noyau (`rollupCells`), lus seulement : rien ne se reporte vers un total. Entrées à la fin.
 */
function rollupOptions(type: ObjectTypeDef, prefix = ''): SourceOption[] {
  return (type.rollups ?? []).map((r) => ({ source: rollupColumn(r.key), label: `${prefix}${r.label}`, group: type.label }));
}

const rollupOf = (type: ObjectTypeDef, source: SourcePath): RollupDef | undefined => type.rollups?.find((r) => rollupColumn(r.key) === source);

/** Vrai pour un total de la méthode : jamais modifiable depuis un document. */
export const isRollupSource = (source: SourcePath): boolean => isRollupColumn(source);

/** Contrôle d'un total : présent dans le type, sinon supprimé (total de même nom proposé). */
function checkRollup(at: string, slot: string, source: SourcePath, label: string, type: ObjectTypeDef, def: MethodDefinition, column?: string): BindingIssue | null {
  if (rollupOf(type, source)) return null;
  const same = type.rollups?.find((r) => norm(r.label) === norm(fieldPartOf(label)));
  return {
    slot,
    severity: 'error',
    message: `« ${at} » : le total « ${fieldPartOf(label)} » du type « ${type.label} » n’existe plus dans la méthode ${methodWords(def)}.${same ? ` Un total de même nom existe : « ${same.label} ».` : ''}`,
    detail: source,
    suggestion: same ? { ...(column ? { column } : {}), source: rollupColumn(same.key), label: same.label } : undefined,
  };
}

export function sourceCatalog(def: MethodDefinition, docType: ObjectTypeDef): { scalars: SourceOption[]; lists: ListSourceOption[] } {
  const scalars: SourceOption[] = [
    ...PROJECT_ATTRS.map((a) => ({ source: `project.${a.key}`, label: `Projet — ${a.label}`, group: 'Projet' })),
    ...def.projectFields.map((f) => ({ source: `project.fields.${f.key}`, label: `Projet — ${f.label}`, group: 'Projet' })),
    ...ITEM_ATTRS.map((a) => ({ source: `doc.${a.key}`, label: `${docType.label} — ${itemAttrLabel(docType, a.key)}`, group: docType.label })),
    ...docType.fields.map((f) => ({ source: `doc.fields.${f.key}`, label: `${docType.label} — ${f.label}`, group: docType.label })),
    ...GENERATION_ATTRS.map((a) => ({ source: `generation.${a.key}`, label: a.label, group: 'Génération' })),
    // BAO-13 étape 2 : à la fin, après le catalogue d'avant.
    ...(def.phases.length > 0 ? derivedOptions('phases') : []),
    ...derivedOptions('stats'),
    ...derivedOptions('budget'),
    // Doc-B3 : à la fin, après le catalogue d'avant.
    { source: REDACTION_SOURCE, label: REDACTION_LABEL, group: REDACTION_GROUP },
    // D-345 : à la fin, après le catalogue d'avant ; seulement pour un type de document (seul servi par « Générer depuis une liste »).
    ...(docType.traits.includes('document') ? [{ source: LIST_COLUMN_SOURCE, label: LIST_COLUMN_LABEL, group: 'Liste' }] : []),
    // D-611 : à la fin, après le catalogue d'avant.
    ...rollupOptions(docType, `${docType.label} — `),
  ];
  // x-e (P-1) : colonnes d'élément relié à la fin des colonnes de chaque liste, après celles d'avant.
  const lists: ListSourceOption[] = def.objectTypes
    .filter((t) => t.key !== docType.key)
    .map((t) => ({ typeKey: t.key, label: t.pluralLabel, columns: [...itemColumnOptions(t), ...relatedColumnOptions(def, t), ...rollupOptions(t)] }));
  if (def.phases.length > 0) {
    lists.push({ typeKey: PHASES_LIST, label: PHASES_LIST_LABEL, columns: PHASE_COLUMNS.map((c) => ({ source: c.key, label: c.label, group: PHASES_LIST_LABEL })) });
  }
  lists.push({ typeKey: FILL_LIST, label: FILL_LIST_LABEL, columns: [{ source: REDACTION_SOURCE, label: REDACTION_LABEL, group: FILL_LIST_LABEL }] });
  return { scalars, lists };
}

/* ------------------------------------------------------------------ Analyse d'un chemin */

export type ParsedSource =
  | { scope: 'project' | 'doc'; attr: string }
  | { scope: 'project' | 'doc'; field: string }
  | { scope: 'generation'; attr: string };

export function parseSource(source: SourcePath): ParsedSource | null {
  const parts = source.split('.');
  const [scope, a, b] = parts;
  if (scope === 'project' || scope === 'doc') {
    if (parts.length === 3 && a === 'fields' && b) return { scope, field: b };
    const attrs = scope === 'project' ? PROJECT_ATTRS : ITEM_ATTRS;
    if (parts.length === 2 && attrs.some((x) => x.key === a)) return { scope, attr: a! };
    return null;
  }
  if (scope === 'generation' && parts.length === 2 && GENERATION_ATTRS.some((x) => x.key === a)) return { scope, attr: a! };
  return null;
}

/**
 * Chemin d'une donnée dérivée (BAO-13 étape 2) : `phases.*`, `stats.*`, `budget.totals` ; `null` sinon. Séparé de
 * `parseSource`, qui ne change pas : un appelant d'avant ne prend jamais une donnée dérivée pour une donnée du projet.
 */
export type DerivedSource = { scope: 'phases' | 'stats' | 'budget'; attr: string };

export function parseDerivedSource(source: SourcePath): DerivedSource | null {
  const parts = source.split('.');
  const [scope, a] = parts;
  if (parts.length !== 2 || (scope !== 'phases' && scope !== 'stats' && scope !== 'budget')) return null;
  return DERIVED_ATTRS[scope].attrs.some((x) => x.key === a) ? { scope, attr: a! } : null;
}

/** Colonne de la liste des étapes (`@etapes`) ; `null` si inconnue. */
export function parsePhaseColumn(source: SourcePath): string | null {
  return PHASE_COLUMNS.some((c) => c.key === source) ? source : null;
}

export type ParsedColumn = { attr: string } | { field: string };

export function parseColumn(source: SourcePath): ParsedColumn | null {
  const parts = source.split('.');
  if (parts.length === 2 && parts[0] === 'fields' && parts[1]) return { field: parts[1] };
  if (parts.length === 1 && ITEM_ATTRS.some((a) => a.key === parts[0])) return { attr: parts[0]! };
  return null;
}

/** Colonne d'élément relié (`lien.<type>.<colonne>`, x-e) ; `null` sinon. Séparée de `parseColumn`, qui ne change pas. */
export type RelatedColumn = { typeKey: string; column: ParsedColumn; inner: SourcePath };

export function parseRelatedColumn(source: SourcePath): RelatedColumn | null {
  const parts = source.split('.');
  if (parts.length < 3 || parts[0] !== RELATED_PREFIX || !parts[1]) return null;
  const inner = parts.slice(2).join('.');
  const column = parseColumn(inner);
  return column ? { typeKey: parts[1], column, inner } : null;
}

/* ------------------------------------------------------------------ Validation des correspondances */

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Libellé de la partie « champ » d'un libellé de source (`Projet — Objectif` → `Objectif`). */
function fieldPartOf(label: string): string {
  const i = label.lastIndexOf(' — ');
  return i >= 0 ? label.slice(i + 3) : label;
}

function renamedField(fields: FieldDef[], label: string): FieldDef | undefined {
  const wanted = norm(fieldPartOf(label));
  return wanted ? fields.find((f) => norm(f.label) === wanted) : undefined;
}

/** Méthode dite par son nom et sa version (STU-12, audit du 21/12/2026) : jamais son nom court dans un message. */
export function methodWords(def: Pick<MethodDefinition, 'name' | 'version'>): string {
  return `« ${def.name} » (version ${def.version})`;
}

export interface ValidationTarget {
  def: MethodDefinition;
  docTypeKey: string;
}

/** Contrôle d'une source simple dans une version de méthode ; `null` si elle est valide. */
function checkScalarSource(b: { slot: string; source: SourcePath; label: string }, def: MethodDefinition, docType: ObjectTypeDef): BindingIssue | null {
  if (isRedactionSource(b.source) || isListColumnSource(b.source)) return null;
  if (isRollupSource(b.source)) return checkRollup(b.slot, b.slot, b.source, b.label, docType, def);
  const d = parseDerivedSource(b.source);
  if (d) {
    if (d.scope === 'phases' && def.phases.length === 0) return { slot: b.slot, severity: 'error', message: `« ${b.slot} » : la méthode ${methodWords(def)} n’a aucune étape.`, detail: b.source };
    return null;
  }
  const p = parseSource(b.source);
  if (!p) return { slot: b.slot, severity: 'error', message: `« ${b.slot} » : la donnée « ${b.label || b.slot} » n’est pas connue de Project OS.`, detail: b.source };
  if ('field' in p) {
    const fields = p.scope === 'project' ? def.projectFields : docType.fields;
    if (fields.some((f) => f.key === p.field)) return null;
    const owner = p.scope === 'project' ? 'du projet' : `du type « ${docType.label} »`;
    const renamed = renamedField(fields, b.label);
    const prefix = p.scope === 'project' ? 'project.fields.' : 'doc.fields.';
    return {
      slot: b.slot,
      severity: 'error',
      message: renamed
        ? `« ${b.slot} » : le champ ${owner} « ${fieldPartOf(b.label)} » n’existe plus dans la méthode ${methodWords(def)}. Un champ de même nom existe : « ${renamed.label} ».`
        : `« ${b.slot} » : le champ ${owner} « ${fieldPartOf(b.label)} » a été supprimé ou renommé dans la méthode ${methodWords(def)}.`,
      detail: renamed ? `${p.field} → ${renamed.key}` : p.field,
      suggestion: renamed ? { source: `${prefix}${renamed.key}`, label: renamed.label } : undefined,
    };
  }
  return null;
}

/** Contrôle d'une correspondance vers la liste des étapes : méthode sans étape = type absent ; colonne inconnue = erreur. */
function checkPhasesList(b: ListBinding, slot: TemplateSlot | undefined, def: MethodDefinition): BindingIssue[] {
  if (def.phases.length === 0) {
    return [{ slot: b.slot, severity: 'error', message: `« ${b.slot} » : le type d’élément « ${PHASES_LIST_LABEL} » n’existe pas dans la méthode ${methodWords(def)}.`, detail: PHASES_LIST }];
  }
  return checkReservedColumns(b, slot, (source) => parsePhaseColumn(source) !== null);
}

/**
 * Colonnes d'une liste réservée (`@etapes`, `@a_remplir`) : colonne inconnue = erreur ; colonne du modèle sans correspondance =
 * erreur ; correspondance sans colonne dans le modèle = avertissement. Une seule règle pour les deux listes.
 */
function checkReservedColumns(b: ListBinding, slot: TemplateSlot | undefined, known: (source: SourcePath) => boolean): BindingIssue[] {
  const issues: BindingIssue[] = [];
  for (const c of b.columns) {
    if (!known(c.source)) issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot}.${c.column} » : la donnée « ${c.label || c.column} » n’est pas connue pour cette liste.`, detail: c.source });
  }
  for (const col of slot?.columns ?? []) {
    if (!b.columns.some((c) => c.column === col)) issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot}.${col} » : colonne du modèle sans correspondance.` });
  }
  for (const c of b.columns) {
    if (slot && !slot.columns.includes(c.column)) issues.push({ slot: b.slot, severity: 'warning', message: `« ${b.slot}.${c.column} » : correspondance sans colonne dans le modèle (ignorée).` });
  }
  return issues;
}

/**
 * Colonne d'élément relié (x-e) : type relié admis par le catalogue (autre type, trait `action`), champ présent et non
 * « référence » (relance 2) ; `null` si elle est valide.
 */
function checkRelatedColumn(b: ListBinding, c: ListBinding['columns'][number], def: MethodDefinition): BindingIssue | null {
  const r = parseRelatedColumn(c.source);
  const type = r ? relatableType(def, b.typeKey, r.typeKey) : undefined;
  if (!r || !type) return { slot: b.slot, severity: 'error', message: `« ${b.slot}.${c.column} » : la donnée « ${c.label || c.column} » n’est pas connue pour cette liste.`, detail: c.source };
  if ('field' in r.column && !type.fields.some((f) => 'field' in r.column && f.key === r.column.field)) {
    return {
      slot: b.slot,
      severity: 'error',
      message: `« ${b.slot}.${c.column} » : le champ « ${c.label} » du type relié « ${type.label} » a été supprimé ou renommé dans la méthode ${methodWords(def)}.`,
      detail: c.source,
    };
  }
  if (!relatableColumn(type, r.column)) {
    return { slot: b.slot, severity: 'error', message: `« ${b.slot}.${c.column} » : un champ « référence » d’un élément relié ne peut pas être repris.`, detail: c.source };
  }
  return null;
}

function checkList(b: ListBinding, slot: TemplateSlot | undefined, def: MethodDefinition, docTypeKey: string): BindingIssue[] {
  if (b.typeKey === PHASES_LIST) return checkPhasesList(b, slot, def);
  // Doc-B3 : tableau à remplir dans le document, dans toute méthode ; chaque colonne « à rédiger ».
  if (b.typeKey === FILL_LIST) return checkReservedColumns(b, slot, isRedactionSource);
  const issues: BindingIssue[] = [];
  const type = findType(def, b.typeKey);
  if (!type || type.key === docTypeKey) {
    const renamed = def.objectTypes.find((t) => t.key !== docTypeKey && (norm(t.pluralLabel) === norm(b.label) || norm(t.label) === norm(b.label)));
    issues.push({
      slot: b.slot,
      severity: 'error',
      message: renamed
        ? `« ${b.slot} » : le type « ${b.label} » n’existe plus dans la méthode ${methodWords(def)}. Un type de même nom existe : « ${renamed.pluralLabel} ».`
        : `« ${b.slot} » : le type d’élément « ${b.label} » n’existe pas dans la méthode ${methodWords(def)}.`,
      detail: renamed ? `${b.typeKey} → ${renamed.key}` : b.typeKey,
      suggestion: renamed ? { typeKey: renamed.key, label: renamed.pluralLabel } : undefined,
    });
    return issues;
  }
  for (const c of b.columns) {
    if (c.source.startsWith(`${RELATED_PREFIX}.`)) {
      const issue = checkRelatedColumn(b, c, def);
      if (issue) issues.push(issue);
      continue;
    }
    if (isRollupSource(c.source)) {
      const issue = checkRollup(`${b.slot}.${c.column}`, b.slot, c.source, c.label, type, def, c.column);
      if (issue) issues.push(issue);
      continue;
    }
    const p = parseColumn(c.source);
    if (!p) {
      issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot}.${c.column} » : la donnée « ${c.label || c.column} » n’est pas connue pour cette liste.`, detail: c.source });
    } else if ('field' in p && !type.fields.some((f) => f.key === p.field)) {
      const renamed = renamedField(type.fields, c.label);
      issues.push({
        slot: b.slot,
        severity: 'error',
        message: renamed
          ? `« ${b.slot}.${c.column} » : le champ « ${c.label} » du type « ${type.label} » n’existe plus. Un champ de même nom existe : « ${renamed.label} ».`
          : `« ${b.slot}.${c.column} » : le champ « ${c.label} » du type « ${type.label} » a été supprimé ou renommé dans la méthode ${methodWords(def)}.`,
        detail: renamed ? `${p.field} → ${renamed.key}` : p.field,
        suggestion: renamed ? { column: c.column, source: `fields.${renamed.key}`, label: renamed.label } : undefined,
      });
    }
  }
  for (const col of slot?.columns ?? []) {
    if (!b.columns.some((c) => c.column === col)) {
      issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot}.${col} » : colonne du modèle sans correspondance.` });
    }
  }
  for (const c of b.columns) {
    if (slot && !slot.columns.includes(c.column)) {
      issues.push({ slot: b.slot, severity: 'warning', message: `« ${b.slot}.${c.column} » : correspondance sans colonne dans le modèle (ignorée).` });
    }
  }
  return issues;
}

/**
 * Valide les correspondances d'un modèle contre une version de méthode : type de document, emplacements sans
 * correspondance, champs supprimés ou renommés (avec suggestion), colonnes. Les erreurs bloquent la publication.
 */
export function validateBindings(bindings: Binding[], slots: TemplateSlot[], target: ValidationTarget): BindingIssue[] {
  const { def, docTypeKey } = target;
  const issues: BindingIssue[] = [];
  const docType = findType(def, docTypeKey);
  if (!docType) {
    return [{ slot: null, severity: 'error', message: `Le type de document de ce modèle n’existe pas dans la méthode ${methodWords(def)}.`, detail: docTypeKey }];
  }
  if (!docType.traits.includes('document')) {
    issues.push({ slot: null, severity: 'error', message: `Le type « ${docType.label} » n’est pas un type de document (usage « document ») dans la méthode ${methodWords(def)}.` });
  }
  const seen = new Set<string>();
  for (const b of bindings) {
    if (seen.has(b.slot)) issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot} » a plusieurs correspondances.` });
    seen.add(b.slot);
    const slot = slots.find((s) => s.slot === b.slot);
    if (!slot) {
      issues.push({ slot: b.slot, severity: 'warning', message: `« ${b.slot} » : correspondance sans emplacement dans le modèle (ignorée).` });
      continue;
    }
    if (slot.kind !== b.kind) {
      issues.push({
        slot: b.slot,
        severity: 'error',
        message: slot.kind === 'list' ? `« ${b.slot} » est une liste dans le modèle : choisissez un type d’élément.` : `« ${b.slot} » est une valeur simple dans le modèle : choisissez une donnée.`,
      });
      continue;
    }
    if (b.kind === 'scalar') {
      const issue = checkScalarSource(b, def, docType);
      if (issue) issues.push(issue);
    } else {
      issues.push(...checkList(b, slot, def, docTypeKey));
    }
  }
  for (const s of slots) {
    if (!bindings.some((b) => b.slot === s.slot)) {
      issues.push({ slot: s.slot, severity: 'error', message: `L’emplacement « ${s.slot} » n’a pas de correspondance : reliez-le explicitement à une donnée.` });
    }
  }
  return issues;
}

/* ------------------------------------------------------------------ Résolution des valeurs */

export interface DataContext {
  def: MethodDefinition;
  project: Project;
  methodName: string;
  /** Objet document (absent pour un aperçu). */
  doc: Item | null;
  docType: ObjectTypeDef;
  /** Objets non supprimés du projet. */
  items: Item[];
  generation: { date: string; author: string; version: number | null };
  /**
   * Restriction des listes (BAO-14 étape 4) : par type, les seuls identifiants qu'une liste de ce type peut garder. Absente
   * (ou type absent de la carte) : liste complète, comme avant. Ne touche que les listes, jamais les valeurs simples ni le
   * texte d'une référence.
   */
  restrict?: ReadonlyMap<string, ReadonlySet<string>> | undefined;
  /**
   * Données dérivées (BAO-13 étape 2), lues **à la demande** par le service, jamais calculées ici. Absente : aucune donnée
   * fournie (méthode sans étape, contexte qui ne les lit pas).
   */
  phases?: (() => PhasesData) | undefined;
  counts?: (() => ItemCounts) | undefined;
  /** Totaux du budget (D-274, réponse 6). */
  budget?: (() => BudgetTotals) | undefined;
  /**
   * Éléments reliés (x-e, P-1) : pour un élément listé, les éléments non supprimés du type donné reliés par un lien simple
   * (`relates`, dans les deux sens). Absente : aucun lien fourni (la cellule reliée est vide et le motif dit).
   */
  related?: ((itemId: string, typeKey: string) => Item[]) | undefined;
  /** Totaux d'une colonne `rollup.<clé>` (D-611), par élément. Absente : aucun total fourni. */
  totals?: ((column: string) => Record<string, ModuleCell>) | undefined;
}

export interface PhaseRow {
  key: string;
  label: string;
  status: PhaseStatus;
  /** Libellé du jalon de sortie de l'étape. */
  milestone: string;
  /** AAAA-MM-JJ, ou null. */
  plannedEnd: string | null;
  /** Horodatage de la validation, ou null. */
  exitedAt: string | null;
}

export interface PhasesData {
  rows: PhaseRow[];
  /** Libellé de l'étape en cours, ou null. */
  current: string | null;
  /** Libellé du jalon de sortie de l'étape en cours, ou null. */
  milestone: string | null;
}

export interface ItemCounts {
  overdue: number;
  done: number;
  open: number;
}

export type BudgetTotals = { configured: false } | { configured: true; currency: string; amounts: { label: string; value: number }[] };

export interface ResolvedValue {
  /** Texte affiché ; `null` si la valeur est absente. */
  text: string | null;
  /** Valeur brute (champ), pour la conversion inverse. */
  raw: FieldValue;
  /** Pourquoi la valeur est absente. */
  reason: string | null;
  provenance: string;
  /** Objet de référence (document ou objet listé). */
  itemId: string | null;
  /** Passages mis en forme de `text` (description). */
  spans?: NativeSpan[];
}

const projectLabel = (p: Project) => (p.code ? `${p.code} « ${p.name} »` : `« ${p.name} »`);

function itemRefText(items: Item[], id: string): string | null {
  const it = items.find((i) => i.id === id);
  return it ? `${it.ref} — ${it.title}` : null;
}

/** Texte d'une valeur de champ, comme à l'écran (dates au format français, nombres selon leur présentation, options par libellé, références par titre). */
export function fieldText(def: FieldDef, value: FieldValue | undefined, items: Item[]): string | null {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) return null;
  if (def.type === 'reference' && typeof value === 'string') return itemRefText(items, value) ?? value;
  if (def.type === 'references') return linkedIds(value).map((id) => itemRefText(items, id) ?? 'élément introuvable').join(', ');
  return displayValue(def, value);
}

/** Description d'un élément, que sa fiche montre mise en forme (D-1493) : le document l'écrit de même, sans ses signes. */
export const isMarkedField = (type: ObjectTypeDef, f: FieldDef): boolean => type.roles?.description === f.key && f.type === 'longtext' && !f.formula;

/** Valeur d'un champ de la fiche d'un élément. */
function resolveField(def: MethodDefinition, type: ObjectTypeDef, f: FieldDef, raw: FieldValue, items: Item[], provenance: string, itemId: string | null): ResolvedValue {
  if (typeof raw !== 'string' || !isMarkedField(type, f)) return present(fieldText(shownField(def, type.key, f), raw, items), raw, provenance, itemId);
  const { text, spans } = writtenMarks(raw);
  const value = present(text, raw, provenance, itemId);
  return spans && value.text !== null ? { ...value, spans } : value;
}

function stateText(def: MethodDefinition, item: Item): string | null {
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  return state?.label ?? item.state ?? null;
}

function absent(reason: string, provenance: string, itemId: string | null = null): ResolvedValue {
  return { text: null, raw: null, reason, provenance, itemId };
}

function present(text: string | null, raw: FieldValue, provenance: string, itemId: string | null, emptyReason = 'Donnée non renseignée'): ResolvedValue {
  return text === null || text.trim() === '' ? absent(emptyReason, provenance, itemId) : { text, raw, reason: null, provenance, itemId };
}

/** Total d'un élément (D-611), tel que la fiche et les listes l'écrivent ; aucun élément à compter : absent, avec son motif. */
function resolveRollup(source: SourcePath, item: Item, type: ObjectTypeDef, ctx: DataContext): ResolvedValue {
  const where = `${item.ref} « ${item.title} »`;
  const r = rollupOf(type, source);
  if (!r) return absent(`Ce total n’existe pas dans le type « ${type.label} »`, `Total introuvable de ${where}`, item.id);
  const cell = ctx.totals?.(source)[item.id];
  const prov = `Total « ${r.label} » de ${where}, au ${formatDateFr(ctx.generation.date)}`;
  // Part terminée : son texte dit plus que son nombre (« 50 % (1 sur 2) »).
  return present(cell?.text ?? null, r.op === 'done' ? (cell?.text ?? null) : (cell?.sort ?? null), prov, item.id, 'Aucune valeur à compter');
}

function resolveDerived(d: DerivedSource, ctx: DataContext): ResolvedValue {
  if (d.scope === 'phases') {
    const prov = `Étapes du projet ${projectLabel(ctx.project)}`;
    if (ctx.def.phases.length === 0 || !ctx.phases) return absent(`Aucune étape dans la méthode ${methodWords(ctx.def)}`, prov);
    const data = ctx.phases();
    const text = d.attr === 'current' ? data.current : data.milestone;
    return text === null ? absent('Aucune étape en cours', prov) : present(text, text, prov, null);
  }
  if (d.scope === 'stats') {
    const prov = `Éléments du projet ${projectLabel(ctx.project)} au ${formatDateFr(ctx.generation.date)}`;
    const data = ctx.counts?.() ?? null;
    if (!data) return absent(COUNTS_UNREAD, prov);
    const n = d.attr === 'overdue' ? data.overdue : d.attr === 'done' ? data.done : data.open;
    return present(String(n), n, prov, null);
  }
  const prov = `Budget du projet ${projectLabel(ctx.project)} au ${formatDateFr(ctx.generation.date)}`;
  if (!ctx.budget) return absent('Budget non lu', prov);
  const b = ctx.budget();
  if (!b.configured) return absent('Budget non configuré dans la méthode du projet', prov);
  const text = `Budget : ${b.amounts.map((a) => `${a.label} ${formatMoney(a.value)}\u00a0${b.currency}`).join(', ')}`;
  return present(text, text, prov, null);
}

export function resolveScalar(source: SourcePath, ctx: DataContext): ResolvedValue {
  // Doc-B3 : toujours absente (la personne rédige dans le document) ; aucune lecture.
  if (isRedactionSource(source)) return absent(REDACTION_LABEL, REDACTION_LABEL);
  if (isListColumnSource(source)) return absent(LIST_COLUMN_REASON, LIST_COLUMN_LABEL);
  const d = parseDerivedSource(source);
  if (d) return resolveDerived(d, ctx);
  if (isRollupSource(source)) return ctx.doc ? resolveRollup(source, ctx.doc, ctx.docType, ctx) : absent('Document non encore créé', 'Total du document');
  const p = parseSource(source);
  if (!p) return absent('Donnée inconnue de Project OS', 'Donnée introuvable');
  if (p.scope === 'generation') {
    const prov = 'Génération du document';
    if (p.attr === 'date') return present(formatDateFr(ctx.generation.date), ctx.generation.date, prov, null);
    if (p.attr === 'author') return present(ctx.generation.author, ctx.generation.author, prov, null);
    return ctx.generation.version === null ? absent('Numéro de version connu à la génération', prov) : present(`${ctx.generation.version}`, ctx.generation.version, prov, null);
  }
  if (p.scope === 'project') {
    const where = `du projet ${projectLabel(ctx.project)}`;
    if ('field' in p) {
      const f = ctx.def.projectFields.find((x) => x.key === p.field);
      if (!f) return absent(`Ce champ n’existe pas dans la méthode ${methodWords(ctx.def)}`, `Champ introuvable ${where}`);
      const raw = ctx.project.fields[f.key] ?? null;
      return present(fieldText(shownProjectField(ctx.def, f), raw, ctx.items), raw, `Champ « ${f.label} » ${where}`, null);
    }
    const label = PROJECT_ATTRS.find((a) => a.key === p.attr)!.label;
    const raw = p.attr === 'name' ? ctx.project.name : p.attr === 'code' ? ctx.project.code : p.attr === 'description' ? ctx.project.description : ctx.methodName;
    return present(raw ?? null, raw ?? null, `${label} ${where}`, null);
  }
  // Objet document.
  const doc = ctx.doc;
  const docLabel = doc ? `${doc.ref} « ${doc.title} »` : `(${ctx.docType.label} à créer)`;
  if ('field' in p) {
    const f = ctx.docType.fields.find((x) => x.key === p.field);
    if (!f) return absent(`Ce champ n’existe pas dans le type « ${ctx.docType.label} »`, `Champ introuvable du document ${docLabel}`, doc?.id ?? null);
    const raw = doc?.fields[f.key] ?? null;
    return resolveField(ctx.def, ctx.docType, f, raw, ctx.items, `Champ « ${f.label} » du document ${docLabel}`, doc?.id ?? null);
  }
  if (!doc) return absent('Document non encore créé', `${itemAttrLabel(ctx.docType, p.attr)} du document`);
  const label = itemAttrLabel(ctx.docType, p.attr);
  if (p.attr === 'ref') return present(doc.ref, doc.ref, `${label} du document ${docLabel}`, doc.id);
  if (p.attr === 'title') return present(doc.title, doc.title, `${label} du document ${docLabel}`, doc.id);
  return present(stateText(ctx.def, doc), doc.state, `${label} du document ${docLabel}`, doc.id);
}

/** Motif d'une cellule d'élément relié vide (x-e) : aucun élément de ce type n'est relié à la ligne. */
export const relatedNoneReason = (typeLabel: string): string => `Aucun élément « ${typeLabel} » relié à reprendre`;

function resolveRelated(r: RelatedColumn, item: Item, ctx: DataContext): ResolvedValue {
  const where = `${item.ref} « ${item.title} »`;
  const type = findType(ctx.def, r.typeKey);
  if (!type) return absent(`Ce type d’élément n’existe pas dans la méthode ${methodWords(ctx.def)}`, `Élément relié de ${where}`, item.id);
  const prov = `« ${type.label} » relié à ${where}`;
  if (!ctx.related || !relatableColumn(type, r.column)) return absent(relatedNoneReason(type.label), prov, item.id);
  const seq = (ref: string) => Number(ref.slice(ref.lastIndexOf('-') + 1)) || 0;
  const linked = ctx.related(item.id, r.typeKey).filter((x) => x.typeKey === r.typeKey && !x.deletedAt).sort((a, z) => seq(a.ref) - seq(z.ref));
  if (linked.length === 0) return absent(relatedNoneReason(type.label), prov, item.id);
  const texts = linked.map((x) => resolveColumn(r.inner, x, type, ctx).text).filter((t): t is string => t !== null);
  const text = texts.length > 0 ? texts.join(' ; ') : null;
  return present(text, text, prov, item.id);
}

export function resolveColumn(source: SourcePath, item: Item, type: ObjectTypeDef, ctx: DataContext): ResolvedValue {
  const rel = parseRelatedColumn(source);
  if (rel) return resolveRelated(rel, item, ctx);
  if (isRollupSource(source)) return resolveRollup(source, item, type, ctx);
  const p = parseColumn(source);
  const where = `${item.ref} « ${item.title} »`;
  if (!p) return absent('Donnée inconnue de Project OS', `Colonne introuvable de ${where}`, item.id);
  if ('field' in p) {
    const f = type.fields.find((x) => x.key === p.field);
    if (!f) return absent(`Ce champ n’existe pas dans le type « ${type.label} »`, `Champ introuvable de ${where}`, item.id);
    const raw = item.fields[f.key] ?? null;
    return resolveField(ctx.def, type, f, raw, ctx.items, `Champ « ${f.label} » de ${where}`, item.id);
  }
  const label = itemAttrLabel(type, p.attr);
  if (p.attr === 'ref') return present(item.ref, item.ref, `${label} de ${where}`, item.id);
  if (p.attr === 'title') return present(item.title, item.title, `${label} de ${where}`, item.id);
  return present(stateText(ctx.def, item), item.state, `${label} de ${where}`, item.id);
}

/** Cellule d'une ligne de la liste des étapes (`@etapes`). */
export function resolvePhaseColumn(source: SourcePath, row: PhaseRow): ResolvedValue {
  const col = parsePhaseColumn(source);
  const where = `l’étape « ${row.label} »`;
  if (!col) return absent('Donnée inconnue de Project OS', `Colonne introuvable de ${where}`);
  const label = PHASE_COLUMNS.find((c) => c.key === col)!.label;
  const prov = `${label} de ${where}`;
  if (col === 'label') return present(row.label, row.label, prov, null);
  if (col === 'status') return present(PHASE_STATUS_LABELS[row.status], row.status, prov, null);
  if (col === 'milestone') return present(row.milestone, row.milestone, prov, null);
  if (col === 'plannedEnd') return row.plannedEnd ? present(formatDateFr(row.plannedEnd), row.plannedEnd, prov, null) : absent('Fin non planifiée', prov);
  return row.exitedAt ? present(formatDateFr(localDay(row.exitedAt)), row.exitedAt, prov, null) : absent('Étape non validée', prov);
}

/** Lignes de la liste des étapes selon le filtre : `open` = à venir et en cours, `closed` = passées. */
export function phaseRows(b: ListBinding, data: PhasesData): PhaseRow[] {
  return data.rows.filter((r) => b.filter === 'all' || (b.filter === 'open' ? r.status !== 'passed' : r.status === 'passed'));
}

/** Objets d'une liste, dans l'ordre des références, selon le filtre (et la restriction de son type, s'il y en a une). */
export function listItems(b: ListBinding, ctx: DataContext): Item[] {
  const matches = (it: Item) => {
    if (b.filter === 'all') return true;
    const cat = findState(findWorkflow(ctx.def, it.typeKey), it.state)?.category ?? null;
    const open = cat === null || cat === 'todo' || cat === 'active';
    return b.filter === 'open' ? open : !open;
  };
  const seq = (ref: string) => Number(ref.slice(ref.lastIndexOf('-') + 1)) || 0;
  const kept = ctx.restrict?.get(b.typeKey);
  return ctx.items.filter((i) => i.typeKey === b.typeKey && !i.deletedAt && (!kept || kept.has(i.id)) && matches(i)).sort((a, z) => seq(a.ref) - seq(z.ref));
}

/* ------------------------------------------------------------------ Modèle de rendu */

export interface BuiltModel {
  model: RenderModel;
  /** Valeurs de référence résolues, par clé de divergence (`slot` ou `slot[REF].colonne`). */
  values: Record<string, { text: string | null; raw: FieldValue; source: SourcePath; provenance: string; itemId: string | null; label: string; reason: string | null }>;
  /** Lignes par liste (références), pour détecter les lignes ajoutées ou retirées. */
  rows: Record<string, string[]>;
  missing: MissingValue[];
}

export function valueKey(slot: string, rowKey: string | null, column: string | null): string {
  return rowKey === null ? slot : `${slot}[${rowKey}].${column}`;
}

/** Valeur à écrire ; un nombre ou une date l'est aussi pour un classeur. */
function renderCell(r: ResolvedValue, label: string, empty?: EmptyChoice): RenderCell {
  const typed = typedData(r.raw, r.text);
  return { text: r.text, label, ...(r.spans ? { spans: r.spans } : {}), ...(typed ? { typed } : {}), ...(r.text === null && empty ? { empty } : {}) };
}

/** Colonne de montants dont un seul a des centimes : tous en montrent, pour qu'elle se lise d'un trait (« 120,00 € », « 9,49 € »). */
function centsOf(def: MethodDefinition, source: SourcePath, type: ObjectTypeDef, items: readonly Item[]): [SourcePath, FieldDef][] {
  const p = isRollupSource(source) || parseRelatedColumn(source) ? null : parseColumn(source);
  const own = p && 'field' in p ? type.fields.find((x) => x.key === p.field) : undefined;
  const f = own && shownField(def, type.key, own);
  if (f?.type !== 'number' || !isMoney(f)) return [];
  const amounts = items.map((it) => it.fields[f.key]).filter((v): v is number => typeof v === 'number');
  // Un prix plus précis que le centime (« 0,1234 €/kWh ») garde ses décimales.
  if (f.format !== 'amount' && amounts.some((v) => roundDecimal(v, 2) !== v)) return [];
  return amounts.some((v) => !Number.isInteger(v)) ? [[source, { ...f, decimals: 2 }]] : [];
}

/** Construit le modèle de rendu à partir des correspondances et des données (aucune valeur inventée). */
export function buildRenderModel(bindings: Binding[], ctx: DataContext): BuiltModel {
  const out: BuiltModel = { model: { scalars: {}, lists: {} }, values: {}, rows: {}, missing: [] };
  for (const b of bindings) {
    if (b.kind === 'scalar') {
      const r = resolveScalar(b.source, ctx);
      const label = b.label || b.slot;
      const bare = typeof r.raw === 'number' ? writtenNumber({ type: 'number' }, r.raw) : null;
      out.model.scalars[b.slot] = { ...renderCell(r, label, isRedactionSource(b.source) || isListColumnSource(b.source) ? 'mark' : b.empty), ...(bare !== null && bare !== r.text ? { bare } : {}) };
      // Doc-B3 : « à rédiger » est signalée à compléter, jamais une valeur de référence (aucun écart, aucune écriture vers le projet).
      if (isRedactionSource(b.source)) {
        out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: r.reason ?? REDACTION_LABEL });
        continue;
      }
      // D-345 : colonne de liste hors « Générer depuis une liste » : absente, jamais une valeur de référence.
      if (isListColumnSource(b.source)) {
        out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: r.reason ?? LIST_COLUMN_REASON });
        continue;
      }
      out.values[b.slot] = { text: r.text, raw: r.raw, source: b.source, provenance: r.provenance, itemId: r.itemId, label, reason: r.reason };
      if (r.text === null) out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: r.reason ?? 'Valeur absente' });
      continue;
    }
    const label = b.label || b.slot;
    if (b.typeKey === PHASES_LIST) {
      buildPhasesList(out, b, label, ctx);
      continue;
    }
    // Doc-B3 : tableau à remplir dans le document, sans ligne ni valeur de référence.
    if (b.typeKey === FILL_LIST) {
      out.model.lists[b.slot] = { label, rows: [], toFill: true };
      out.rows[b.slot] = [];
      continue;
    }
    const type = findType(ctx.def, b.typeKey);
    if (!type) {
      out.model.lists[b.slot] = { label, rows: [] };
      out.rows[b.slot] = [];
      out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: `Ce type d’élément n’existe pas dans la méthode ${methodWords(ctx.def)}` });
      continue;
    }
    const items = listItems(b, ctx);
    out.rows[b.slot] = items.map((i) => i.ref);
    const cents = new Map(b.columns.flatMap((c) => centsOf(ctx.def, c.source, type, items)));
    out.model.lists[b.slot] = {
      label,
      rows: items.map((it) => {
        const cells: Record<string, RenderCell> = {};
        for (const c of b.columns) {
          const read = resolveColumn(c.source, it, type, ctx);
          const amount = cents.get(c.source);
          const r = amount && typeof read.raw === 'number' ? { ...read, text: writtenNumber(amount, read.raw) } : read;
          const cellLabel = `${it.ref} — ${c.label}`;
          cells[c.column] = renderCell(r, cellLabel, c.empty ?? LIST_EMPTY);
          // x-e (P-1) : une cellule d'élément relié n'est jamais une valeur de référence (aucun écart vers l'élément relié).
          if (!c.source.startsWith(`${RELATED_PREFIX}.`)) out.values[valueKey(b.slot, it.ref, c.column)] = { text: r.text, raw: r.raw, source: c.source, provenance: r.provenance, itemId: r.itemId, label: cellLabel, reason: r.reason };
          if (r.text === null) out.missing.push({ slot: b.slot, rowKey: it.ref, column: c.column, label: cellLabel, reason: r.reason ?? 'Valeur absente' });
        }
        return { key: it.ref, cells };
      }),
    };
  }
  return out;
}

/** Liste des étapes (BAO-13 étape 2) : une ligne par étape, clé = clé de l'étape, aucun élément (`itemId` nul). */
function buildPhasesList(out: BuiltModel, b: ListBinding, label: string, ctx: DataContext): void {
  out.model.lists[b.slot] = { label, rows: [] };
  out.rows[b.slot] = [];
  if (ctx.def.phases.length === 0 || !ctx.phases) {
    out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: `Ce type d’élément n’existe pas dans la méthode ${methodWords(ctx.def)}` });
    return;
  }
  const data = ctx.phases();
  const rows = phaseRows(b, data);
  out.rows[b.slot] = rows.map((r) => r.key);
  out.model.lists[b.slot]!.rows = rows.map((row) => {
    const cells: Record<string, RenderCell> = {};
    for (const c of b.columns) {
      const r = resolvePhaseColumn(c.source, row);
      const cellLabel = `${row.label} — ${c.label}`;
      cells[c.column] = renderCell(r, cellLabel, c.empty ?? LIST_EMPTY);
      out.values[valueKey(b.slot, row.key, c.column)] = { text: r.text, raw: r.raw, source: c.source, provenance: r.provenance, itemId: null, label: cellLabel, reason: r.reason };
      if (r.text === null) out.missing.push({ slot: b.slot, rowKey: row.key, column: c.column, label: cellLabel, reason: r.reason ?? 'Valeur absente' });
    }
    return { key: row.key, cells };
  });
}

/**
 * Données d'exemple pour l'aperçu d'un modèle : le libellé de chaque source reliée, ou le nom neutre de l'emplacement
 * s'il n'est pas encore relié (modèle de bibliothèque, modèle sans association), entre chevrons.
 */
export function sampleRenderModel(bindings: Binding[], slots: TemplateSlot[]): RenderModel {
  const model: RenderModel = { scalars: {}, lists: {}, sample: true };
  for (const s of slots) {
    const b = bindings.find((x) => x.slot === s.slot);
    if (s.kind === 'scalar') {
      model.scalars[s.slot] = b && b.kind === 'scalar' ? { text: `‹${b.label}›`, label: b.label } : { text: `‹${s.slot}›`, label: s.slot };
    } else {
      const lb = b && b.kind === 'list' ? b : null;
      model.lists[s.slot] = {
        label: lb?.label ?? s.slot,
        rows: [1, 2].map((n) => ({
          key: `EX-${n}`,
          cells: Object.fromEntries(
            s.columns.map((c) => {
              const col = lb?.columns.find((x) => x.column === c);
              return [c, col ? { text: `‹${col.label} ${n}›`, label: col.label } : { text: `‹${s.slot}.${c} ${n}›`, label: `${s.slot}.${c}` }];
            }),
          ),
        })),
      };
    }
  }
  return model;
}

/* ------------------------------------------------------------------ Comparaison et conversion inverse */

/**
 * Normalisation pour la comparaison : espaces, fins de ligne, espaces insécables, et caractères que XML 1.0 interdit
 * (retirés ou changés en fin de ligne à l'écriture du document par `xmlLineText` : la valeur de référence les garde,
 * le document jamais ; sans cela, un document tout juste généré montrerait un écart que personne n'a fait).
 */
export function normalizeForCompare(text: string | null): string | null {
  if (text === null) return null;
  const t = xmlLineText(text).replace(/[  ]/g, ' ').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  return t === '' ? null : t;
}

export function sameText(a: string | null, b: string | null): boolean {
  return normalizeForCompare(a) === normalizeForCompare(b);
}

/**
 * Convertit un texte relu dans un document en valeur de champ, selon le type du champ.
 * Retourne une explication si la conversion n'est pas sûre (jamais de valeur devinée). Nombres, dates et oui/non :
 * règle unique du noyau (`src/core/domain/values.ts`, CH-06), la même qu'à l'import ; un nombre se relit avec l'unité de sa présentation.
 */
export function parseDocumentValue(def: FieldDef, text: string | null): { value: FieldValue } | { issue: string } {
  const t = normalizeForCompare(text);
  if (def.formula) return { issue: `« ${def.label} » est un champ calculé : il ne se saisit pas.` };
  if (t === null) return { value: null };
  switch (def.type) {
    case 'text':
    case 'person':
    case 'url':
      return { value: t };
    case 'longtext':
      return { value: t };
    case 'number': {
      const bare = withoutUnit(def, t);
      // « 12 € » dans un champ en « k€ » ou en « % » : jamais lu comme 12 dans l'unité du champ.
      if (bare.endsWith('€') && isFormattedNumber(def) && unitOf(def)) return { issue: `« ${t} » : la valeur de « ${def.label} » s’écrit avec « ${unitOf(def)} ».` };
      const p = parseNumber(bare);
      return p.ok ? { value: p.value } : { issue: p.error };
    }
    case 'boolean': {
      const p = parseBoolean(t);
      return p.ok ? { value: p.value } : { issue: p.error };
    }
    case 'date': {
      const p = parseDate(t);
      return p.ok ? { value: p.value } : { issue: p.error };
    }
    case 'enum': {
      const o = def.options?.find((x) => norm(x.label) === norm(t) || x.key === t);
      return o ? { value: o.key } : { issue: `« ${t} » ne correspond à aucune option de « ${def.label} ».` };
    }
    case 'multienum': {
      const keys: string[] = [];
      for (const part of t.split(',').map((x) => x.trim()).filter(Boolean)) {
        const o = def.options?.find((x) => norm(x.label) === norm(part) || x.key === part);
        if (!o) return { issue: `« ${part} » ne correspond à aucune option de « ${def.label} ».` };
        keys.push(o.key);
      }
      return { value: keys };
    }
    case 'people':
      return { value: t.split(NAME_SEPARATOR).map((x) => x.trim()).filter(Boolean) };
    case 'reference':
    case 'references':
      return { issue: `« ${def.label} » référence un élément : modifiez-le depuis sa fiche.` };
    case 'file':
      return { issue: `« ${def.label} » désigne un fichier : modifiez-le depuis la fiche de l’élément.` };
  }
}

/** Une écriture d'une donnée : son texte et, pour une donnée du projet, sa valeur exacte (un texte peut l'arrondir). */
export interface WrittenValue {
  text: string | null;
  raw?: FieldValue | undefined;
}

/** Valeurs que dit une écriture : la valeur exacte, et celle que l'on relit dans le texte, telle qu'elle serait enregistrée. */
function valuesSaid(def: FieldDef, w: WrittenValue): string[] {
  const read = parseDocumentValue(def, w.text);
  const stored = 'value' in read ? normalizeFieldValue(def, read.value) : null;
  const said = [w.raw, stored && 'value' in read ? (stored.issue ? read.value : stored.value) : null];
  return said.filter((v) => v !== null && v !== undefined).map((v) => JSON.stringify(v));
}

/**
 * Deux écritures disent-elles la même valeur ? Même texte, ou même valeur du champ : « 20 000,50 € » et « 20000,5 », « A ; B » et
 * « A, B ». Sans définition de champ, ou si un texte ne se relit pas, seuls les textes comptent.
 */
export function sameWritten(def: FieldDef | undefined, a: WrittenValue, b: WrittenValue): boolean {
  if (sameText(a.text, b.text)) return true;
  if (!def || a.text === null || b.text === null) return false;
  const others = valuesSaid(def, b);
  return valuesSaid(def, a).some((v) => others.includes(v));
}

/**
 * La donnée est-elle restée celle de la génération ? Une présentation nouvelle (« 1234,5 » devenu « 1 234,50 € ») n'est pas un
 * changement ; un choix ou un élément se compare par son libellé, qui a pu changer seul.
 */
export function sameData(def: FieldDef | undefined, generated: WrittenValue, current: WrittenValue): boolean {
  const byLabel = def?.type === 'enum' || def?.type === 'multienum' || def?.type === 'reference' || def?.type === 'references' || def?.type === 'file';
  return sameWritten(byLabel ? undefined : def, generated, current);
}
