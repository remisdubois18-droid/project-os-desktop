/** Informations d'un projet sur lesquelles un filtre peut porter (D-920), et leur valeur pour un élément. Fonctions pures. */
import type { Item, ModuleColumnValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { fieldKind, fieldUnit } from './field-kind';
import { displayValue, namesIn } from './fields';
import type { RuleField, RuleValue } from './filter-rules';
import { fileLinks, isLinkField, linkedIds } from './link-fields';
import { findType, findWorkflow } from './method-model';
import { linkChoices } from './reference-choices';
import { renderPlain } from './rich-text';
import { isRollupColumn } from './rollups';
import { isModuleColumn, moduleColumnsFor } from './view-columns';
import { pushTo } from './grouping';

/** Étiquettes : hors des clés de champ, qui ne commencent jamais par ce signe. */
export const LABEL_FIELD = '#label';

export interface FilterFieldsInput {
  def: MethodDefinition;
  typeKeys: readonly string[];
  /** Étiquettes du projet ; `null` : elles ne se lisent pas ici. */
  labels?: readonly { id: string; name: string }[] | null | undefined;
  /** Éléments du projet, pour les champs « lien vers un élément ». */
  items: readonly Item[];
  /** Personnes proposées. */
  people: readonly string[];
  /** Colonnes calculées par les modules : absentes d'une copie partielle. */
  computed?: boolean | undefined;
}

const byLabel = (list: readonly { value: string; label: string }[]) => [...new Map(list.map((o) => [o.value, o])).values()];

/** Les éléments à désigner se trient seulement quand la fenêtre ou une condition les demande : un gros projet en a des milliers. */
function linkField(base: Pick<RuleField, 'key' | 'label' | 'kind'>, read: () => NonNullable<RuleField['options']>): RuleField {
  let options: RuleField['options'];
  return {
    ...base,
    long: true,
    get options() {
      return (options ??= read());
    },
  };
}

/** Dans l'ordre de la fenêtre : titre, statut, étape, étiquette, champs de la méthode, colonnes calculées, référence. */
export function itemFilterFields(a: FilterFieldsInput): RuleField[] {
  const types = a.typeKeys.flatMap((k) => findType(a.def, k) ?? []);
  const states = types.flatMap((t) => findWorkflow(a.def, t.key)?.states ?? []);
  // Une clé portée par plusieurs types : le premier donne son nom et son genre, tous donnent leurs choix.
  const byKey = new Map<string, FieldDef[]>();
  for (const t of types) for (const f of t.fields) pushTo(byKey, f.key, f);
  const people = a.people.map((n) => ({ value: n, label: n }));
  const own = [...byKey].map(([key, defs]): RuleField => {
    const f = defs[0]!;
    const kind = fieldKind(f);
    const base = { key, label: f.label, kind };
    if (isLinkField(f)) return linkField(base, () => linkChoices(a.items, f.refType).map((c) => ({ value: c.id, label: c.label })));
    if (kind === 'choice') return { ...base, options: byLabel(defs.flatMap((d) => d.options ?? []).map((o) => ({ value: o.key, label: o.label }))) };
    if (kind === 'person') return { ...base, long: true, options: people };
    const unit = fieldUnit(f);
    return { ...base, ...(unit ? { unit } : {}) };
  });
  return [
    { key: 'title', label: types[0]?.titleLabel ?? 'Titre', kind: 'text' },
    ...(states.length > 0 ? [{ key: 'state', label: 'Statut', kind: 'choice' as const, options: byLabel(states.map((s) => ({ value: s.label, label: s.label }))) }] : []),
    ...(a.def.phases.length > 0 ? [{ key: 'phase', label: 'Étape', kind: 'choice' as const, options: a.def.phases.map((p) => ({ value: p.key, label: p.label })) }] : []),
    ...(a.labels && a.labels.length > 0 ? [{ key: LABEL_FIELD, label: 'Étiquette', kind: 'choice' as const, options: a.labels.map((l) => ({ value: l.id, label: l.name })) }] : []),
    ...own,
    ...(a.computed === false ? [] : moduleColumnsFor(a.def, a.typeKeys).map((c): RuleField => ({ key: c.key, label: c.label, kind: isRollupColumn(c.key) ? 'number' : 'text' }))),
    { key: 'ref', label: 'Référence', kind: 'text' },
  ];
}

export interface FilterValueReads {
  labelIdsOf: (itemId: string) => readonly string[];
  cells?: ModuleColumnValues | null | undefined;
}

/** Valeur d'une information, dans le genre où la condition la lit (`kind`) : un autre type peut porter la même clé avec un autre genre. */
export function itemFilterValue(def: MethodDefinition, item: Item, field: Pick<RuleField, 'key' | 'kind'>, reads: FilterValueReads): RuleValue {
  const { key, kind } = field;
  if (key === 'title') return item.title;
  if (key === 'ref') return item.ref;
  if (key === 'phase') return item.phase ? [item.phase] : [];
  if (key === LABEL_FIELD) return reads.labelIdsOf(item.id);
  if (key === 'state') {
    const label = findWorkflow(def, item.typeKey)?.states.find((s) => s.key === item.state)?.label;
    return label ? [label] : [];
  }
  if (isModuleColumn(key)) {
    const cell = reads.cells?.[key]?.[item.id];
    return kind === 'number' ? (typeof cell?.sort === 'number' ? cell.sort : null) : (cell?.text ?? null);
  }
  const own = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
  // Ce type n'a pas cette information : vide, comme dans la liste.
  if (!own) return kind === 'flag' ? [] : null;
  const value = item.fields[key] ?? null;
  switch (kind) {
    case 'flag':
      return [String(value === true)];
    case 'file':
      return fileLinks(value);
    case 'choice':
      return isLinkField(own) ? linkedIds(value) : namesIn(value);
    case 'person':
      return namesIn(value);
    case 'number':
      return typeof value === 'number' ? value : null;
    case 'date':
      return typeof value === 'string' ? value : null;
    default:
      return own.type === 'longtext' && typeof value === 'string' ? renderPlain(value) : value === null ? null : displayValue(own, value);
  }
}
