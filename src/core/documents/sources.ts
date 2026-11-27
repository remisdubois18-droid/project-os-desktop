/**
 * Sources de données des documents (UC-24, UC-25) — logique pure :
 * catalogue des données disponibles, résolution d'un chemin, validation des correspondances,
 * construction du modèle de rendu, conversion d'une valeur relue vers une valeur de champ.
 * Aucune valeur n'est inventée : une source absente ou vide donne `null`, signalé par l'appelant.
 */
import type {
  Binding,
  BindingIssue,
  ListBinding,
  ListFilter,
  ListSourceOption,
  MissingValue,
  SourceOption,
  SourcePath,
  TemplateSlot,
} from '../contracts/api/documents';
import type { FieldValue, Item, Project } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { xmlLineText } from './xml';
import { displayValue } from '../domain/fields';
import { parseBoolean, parseDate, parseNumber } from '../domain/values';
import { findState, findType, findWorkflow } from '../domain/method-model';
import type { RenderCell, RenderModel } from './wordml';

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

function itemAttrLabel(type: ObjectTypeDef, key: string): string {
  if (key === 'title') return type.titleLabel || 'Titre';
  return ITEM_ATTRS.find((a) => a.key === key)!.label;
}

export function itemColumnOptions(type: ObjectTypeDef): SourceOption[] {
  return [
    ...ITEM_ATTRS.map((a) => ({ source: a.key, label: itemAttrLabel(type, a.key), group: type.label })),
    ...type.fields.map((f) => ({ source: `fields.${f.key}`, label: f.label, group: type.label })),
  ];
}

export function sourceCatalog(def: MethodDefinition, docType: ObjectTypeDef): { scalars: SourceOption[]; lists: ListSourceOption[] } {
  const scalars: SourceOption[] = [
    ...PROJECT_ATTRS.map((a) => ({ source: `project.${a.key}`, label: `Projet — ${a.label}`, group: 'Projet' })),
    ...def.projectFields.map((f) => ({ source: `project.fields.${f.key}`, label: `Projet — ${f.label}`, group: 'Projet' })),
    ...ITEM_ATTRS.map((a) => ({ source: `doc.${a.key}`, label: `${docType.label} — ${itemAttrLabel(docType, a.key)}`, group: docType.label })),
    ...docType.fields.map((f) => ({ source: `doc.fields.${f.key}`, label: `${docType.label} — ${f.label}`, group: docType.label })),
    ...GENERATION_ATTRS.map((a) => ({ source: `generation.${a.key}`, label: a.label, group: 'Génération' })),
  ];
  const lists = def.objectTypes.filter((t) => t.key !== docType.key).map((t) => ({ typeKey: t.key, label: t.pluralLabel, columns: itemColumnOptions(t) }));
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

export type ParsedColumn = { attr: string } | { field: string };

export function parseColumn(source: SourcePath): ParsedColumn | null {
  const parts = source.split('.');
  if (parts.length === 2 && parts[0] === 'fields' && parts[1]) return { field: parts[1] };
  if (parts.length === 1 && ITEM_ATTRS.some((a) => a.key === parts[0])) return { attr: parts[0]! };
  return null;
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

export interface ValidationTarget {
  def: MethodDefinition;
  docTypeKey: string;
}

/** Contrôle d'une source simple dans une version de méthode ; `null` si elle est valide. */
function checkScalarSource(b: { slot: string; source: SourcePath; label: string }, def: MethodDefinition, docType: ObjectTypeDef): BindingIssue | null {
  const p = parseSource(b.source);
  if (!p) return { slot: b.slot, severity: 'error', message: `« ${b.slot} » : source inconnue (${b.source}).` };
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
        ? `« ${b.slot} » : le champ ${owner} « ${fieldPartOf(b.label)} » (${p.field}) n’existe plus dans la méthode ${def.key} ${def.version} ; il semble avoir été renommé en « ${renamed.key} ».`
        : `« ${b.slot} » : le champ ${owner} « ${fieldPartOf(b.label)} » (${p.field}) a été supprimé ou renommé dans la méthode ${def.key} ${def.version}.`,
      suggestion: renamed ? { source: `${prefix}${renamed.key}`, label: renamed.label } : undefined,
    };
  }
  return null;
}

function checkList(b: ListBinding, slot: TemplateSlot | undefined, def: MethodDefinition, docTypeKey: string): BindingIssue[] {
  const issues: BindingIssue[] = [];
  const type = findType(def, b.typeKey);
  if (!type || type.key === docTypeKey) {
    const renamed = def.objectTypes.find((t) => t.key !== docTypeKey && (norm(t.pluralLabel) === norm(b.label) || norm(t.label) === norm(b.label)));
    issues.push({
      slot: b.slot,
      severity: 'error',
      message: renamed
        ? `« ${b.slot} » : le type « ${b.label} » (${b.typeKey}) n’existe plus dans la méthode ${def.key} ${def.version} ; il semble avoir été renommé en « ${renamed.key} ».`
        : `« ${b.slot} » : le type d’élément « ${b.label} » (${b.typeKey}) n’existe pas dans la méthode ${def.key} ${def.version}.`,
      suggestion: renamed ? { typeKey: renamed.key, label: renamed.pluralLabel } : undefined,
    });
    return issues;
  }
  for (const c of b.columns) {
    const p = parseColumn(c.source);
    if (!p) {
      issues.push({ slot: b.slot, severity: 'error', message: `« ${b.slot}.${c.column} » : colonne inconnue (${c.source}).` });
    } else if ('field' in p && !type.fields.some((f) => f.key === p.field)) {
      const renamed = renamedField(type.fields, c.label);
      issues.push({
        slot: b.slot,
        severity: 'error',
        message: renamed
          ? `« ${b.slot}.${c.column} » : le champ « ${c.label} » (${p.field}) du type « ${type.label} » n’existe plus ; il semble avoir été renommé en « ${renamed.key} ».`
          : `« ${b.slot}.${c.column} » : le champ « ${c.label} » (${p.field}) du type « ${type.label} » a été supprimé ou renommé dans la méthode ${def.key} ${def.version}.`,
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
    return [{ slot: null, severity: 'error', message: `Le type de document « ${docTypeKey} » n’existe pas dans la méthode ${def.key} ${def.version}.` }];
  }
  if (!docType.traits.includes('document')) {
    issues.push({ slot: null, severity: 'error', message: `Le type « ${docType.label} » n’est pas un type de document (usage « document ») dans la méthode ${def.key} ${def.version}.` });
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
}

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
}

const projectLabel = (p: Project) => (p.code ? `${p.code} « ${p.name} »` : `« ${p.name} »`);

function itemRefText(items: Item[], id: string): string | null {
  const it = items.find((i) => i.id === id);
  return it ? `${it.ref} — ${it.title}` : null;
}

/** Texte d'une valeur de champ (dates au format français, options par libellé, références par titre). */
export function fieldText(def: FieldDef, value: FieldValue | undefined, items: Item[]): string | null {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) return null;
  if (def.type === 'reference' && typeof value === 'string') return itemRefText(items, value) ?? value;
  if (def.type === 'number' && typeof value === 'number') return String(value).replace('.', ',');
  return displayValue(def, value);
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

export function resolveScalar(source: SourcePath, ctx: DataContext): ResolvedValue {
  const p = parseSource(source);
  if (!p) return absent('Source inconnue', source);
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
      if (!f) return absent(`Champ « ${p.field} » absent de la méthode ${ctx.def.key} ${ctx.def.version}`, `Champ « ${p.field} » ${where}`);
      const raw = ctx.project.fields[f.key] ?? null;
      return present(fieldText(f, raw, ctx.items), raw, `Champ « ${f.label} » ${where}`, null);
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
    if (!f) return absent(`Champ « ${p.field} » absent du type « ${ctx.docType.label} »`, `Champ « ${p.field} » du document ${docLabel}`, doc?.id ?? null);
    const raw = doc?.fields[f.key] ?? null;
    return present(fieldText(f, raw, ctx.items), raw, `Champ « ${f.label} » du document ${docLabel}`, doc?.id ?? null);
  }
  if (!doc) return absent('Document non encore créé', `${itemAttrLabel(ctx.docType, p.attr)} du document`);
  const label = itemAttrLabel(ctx.docType, p.attr);
  if (p.attr === 'ref') return present(doc.ref, doc.ref, `${label} du document ${docLabel}`, doc.id);
  if (p.attr === 'title') return present(doc.title, doc.title, `${label} du document ${docLabel}`, doc.id);
  return present(stateText(ctx.def, doc), doc.state, `${label} du document ${docLabel}`, doc.id);
}

export function resolveColumn(source: SourcePath, item: Item, type: ObjectTypeDef, ctx: DataContext): ResolvedValue {
  const p = parseColumn(source);
  const where = `${item.ref} « ${item.title} »`;
  if (!p) return absent('Colonne inconnue', `${source} de ${where}`, item.id);
  if ('field' in p) {
    const f = type.fields.find((x) => x.key === p.field);
    if (!f) return absent(`Champ « ${p.field} » absent du type « ${type.label} »`, `Champ « ${p.field} » de ${where}`, item.id);
    const raw = item.fields[f.key] ?? null;
    return present(fieldText(f, raw, ctx.items), raw, `Champ « ${f.label} » de ${where}`, item.id);
  }
  const label = itemAttrLabel(type, p.attr);
  if (p.attr === 'ref') return present(item.ref, item.ref, `${label} de ${where}`, item.id);
  if (p.attr === 'title') return present(item.title, item.title, `${label} de ${where}`, item.id);
  return present(stateText(ctx.def, item), item.state, `${label} de ${where}`, item.id);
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

export const LIST_FILTER_LABELS: Record<ListFilter, string> = { all: 'tous', open: 'ouverts', closed: 'terminés ou annulés' };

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

/** Construit le modèle de rendu à partir des correspondances et des données (aucune valeur inventée). */
export function buildRenderModel(bindings: Binding[], ctx: DataContext): BuiltModel {
  const out: BuiltModel = { model: { scalars: {}, lists: {} }, values: {}, rows: {}, missing: [] };
  for (const b of bindings) {
    if (b.kind === 'scalar') {
      const r = resolveScalar(b.source, ctx);
      const label = b.label || b.slot;
      out.model.scalars[b.slot] = { text: r.text, label };
      out.values[b.slot] = { text: r.text, raw: r.raw, source: b.source, provenance: r.provenance, itemId: r.itemId, label, reason: r.reason };
      if (r.text === null) out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: r.reason ?? 'Valeur absente' });
      continue;
    }
    const type = findType(ctx.def, b.typeKey);
    const label = b.label || b.slot;
    if (!type) {
      out.model.lists[b.slot] = { label, rows: [] };
      out.rows[b.slot] = [];
      out.missing.push({ slot: b.slot, rowKey: null, column: null, label, reason: `Type « ${b.typeKey} » absent de la méthode ${ctx.def.key} ${ctx.def.version}` });
      continue;
    }
    const items = listItems(b, ctx);
    out.rows[b.slot] = items.map((i) => i.ref);
    out.model.lists[b.slot] = {
      label,
      rows: items.map((it) => {
        const cells: Record<string, RenderCell> = {};
        for (const c of b.columns) {
          const r = resolveColumn(c.source, it, type, ctx);
          const cellLabel = `${it.ref} — ${c.label}`;
          cells[c.column] = { text: r.text, label: cellLabel };
          out.values[valueKey(b.slot, it.ref, c.column)] = { text: r.text, raw: r.raw, source: c.source, provenance: r.provenance, itemId: r.itemId, label: cellLabel, reason: r.reason };
          if (r.text === null) out.missing.push({ slot: b.slot, rowKey: it.ref, column: c.column, label: cellLabel, reason: r.reason ?? 'Valeur absente' });
        }
        return { key: it.ref, cells };
      }),
    };
  }
  return out;
}

/**
 * Données d'exemple pour l'aperçu d'un modèle : le libellé de chaque source reliée, ou le nom neutre de l'emplacement
 * s'il n'est pas encore relié (modèle de bibliothèque, modèle sans association), entre chevrons.
 */
export function sampleRenderModel(bindings: Binding[], slots: TemplateSlot[]): RenderModel {
  const model: RenderModel = { scalars: {}, lists: {} };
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
 * règle unique du noyau (`src/core/domain/values.ts`, CH-06), la même qu'à l'import.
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
      const p = parseNumber(t);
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
    case 'reference':
      return { issue: `« ${def.label} » référence un élément : modifiez-le depuis sa fiche.` };
  }
}
