/**
 * Valeurs d'un tableur d'échange (UC-39) : lecture d'une cellule vers la valeur d'une cible (titre, statut, phase,
 * champ) et écriture de la valeur d'une cible dans une cellule. La lecture réutilise les conversions de l'import
 * (`convertCell`, `resolveChoice` de `core/imports`, jamais réécrites) ; l'écriture produit une valeur que ces
 * mêmes conversions relisent à l'identique (aller-retour prouvé par les tests) :
 * - date → `JJ/MM/AAAA` ; booléen → « Oui » / « Non » ; nombre → nombre (jamais préfixé par `csvCell`) ;
 * - option → libellé ; options multiples → libellés séparés par « ; », sauf une option dont le libellé contient
 *   un séparateur (`;`, `,`, `|`) : elle est écrite par sa clé ;
 * - référence à un objet → référence lisible de l'objet (`A-12`).
 */
import type { PassageWho } from '../domain/passage-who';
import type { ImportTargetOption } from '../contracts/api/imports';
import type { FieldValue, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { canonicalJson, jsonEqual } from '../domain/canonical';
import type { LinkedLink } from '../domain/conditions';
import { displayValue, isPersonField } from '../domain/fields';
import { findState, findWorkflow } from '../domain/method-model';
import { receivedTitle } from '../domain/text';
import { isLinkField, linkedIds } from '../domain/link-fields';
import { importTargets, readTargetCell } from '../imports';
import { currentName, type PersonResolver } from '../people';

/** Valeur d'une cible : titre (texte), statut ou phase (clé), champ (valeur du champ) ; `null` = vide. */
export type TargetValue = FieldValue;

/** Cibles d'un type pour un tableur d'échange : celles de l'import, sauf la référence (colonne d'identifiants). */
export function connectorTargets(def: MethodDefinition, type: ObjectTypeDef): ImportTargetOption[] {
  return importTargets(def, type).filter((t) => t.kind !== 'ref');
}

export function fieldOf(type: ObjectTypeDef, target: string): FieldDef | undefined {
  return target.startsWith('field:') ? type.fields.find((f) => f.key === target.slice(6)) : undefined;
}

/** Valeur actuelle d'une cible dans Project OS ; titre nettoyé comme celui qu'on lit (D-851) : un signe invisible n'est pas un écart. */
export function itemValue(item: Pick<Item, 'title' | 'state' | 'phase' | 'fields'>, target: string): TargetValue {
  if (target === 'title') return receivedTitle(item.title);
  if (target === 'state') return item.state;
  if (target === 'phase') return item.phase;
  return item.fields[target.slice(6)] ?? null;
}

/** Forme de comparaison : l'ordre des options multiples ne compte pas ; `undefined` vaut `null`. */
const canon = (v: TargetValue | undefined) => (Array.isArray(v) ? [...v].sort() : v ?? null);

export function sameValue(a: TargetValue | undefined, b: TargetValue | undefined): boolean {
  return jsonEqual(canon(a), canon(b));
}

/**
 * Texte comparé d'une valeur, pour son empreinte (source entrante, D-CF-12 ; tranche CF-Ta de la fiche
 * `connecteurs-familles`) : cible, séparateur nul, puis la **même forme** que `sameValue` en JSON canonique. Deux valeurs
 * égales pour `sameValue` ont le même texte ; la cible entre dans le texte pour qu'une même valeur n'ait pas la même
 * empreinte dans deux champs.
 */
export function comparisonText(target: string, value: TargetValue | undefined): string {
  return `${target}\u0000${canonicalJson(canon(value))}`;
}

export interface ValueContext {
  def: MethodDefinition;
  type: ObjectTypeDef;
  /** Objets du projet (références). */
  items: Item[];
  valueMappings?: Record<string, Record<string, string>> | undefined;
  /** Jour local, pour les mises à jour automatiques d'un changement de statut (D-596). */
  today?: string | undefined;
  /** Passages réservés d'un élément, ou d'un élément à créer (D-631). */
  who?: ((item: Item | null) => PassageWho) | undefined;
  /** Liens du projet, pour les conditions sur un élément relié. */
  links?: readonly LinkedLink[] | undefined;
  /** Liste des personnes : une autre écriture lue vaut le nom de la fiche, comme à l'écriture (D-319). */
  people?: PersonResolver | undefined;
}

/** Index des références des objets non supprimés, construit une fois par liste d'objets (pas à chaque cellule). */
const REF_INDEX = new WeakMap<Item[], Map<string, Item>>();
export function refIndex(items: Item[]): Map<string, Item> {
  let index = REF_INDEX.get(items);
  if (!index) REF_INDEX.set(items, (index = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.ref.toUpperCase(), i]))));
  return index;
}

const ID_INDEX = new WeakMap<Item[], Map<string, Item>>();
function idIndex(items: Item[]): Map<string, Item> {
  let index = ID_INDEX.get(items);
  if (!index) ID_INDEX.set(items, (index = new Map(items.map((i) => [i.id, i]))));
  return index;
}

export type ReadResult = { ok: true; value: TargetValue } | { ok: false; error: string };

/** Cibles d'un type indexées par clé, calculées une fois par type (pas à chaque cellule). */
const TARGETS = new WeakMap<ObjectTypeDef, Map<string, ImportTargetOption>>();
function targetOf(ctx: ValueContext, target: string): ImportTargetOption | undefined {
  let byKey = TARGETS.get(ctx.type);
  if (!byKey) TARGETS.set(ctx.type, (byKey = new Map(connectorTargets(ctx.def, ctx.type).map((t) => [t.key, t]))));
  return byKey.get(target);
}

/**
 * Lecture d'une cellule (déjà relue par `readCsvCell` pour un fichier écrit par Project OS) : règle de lecture de
 * l'import (`readTargetCell`, CH-31), sans copie. `asWritten` : une personne garde l'écriture du fichier, pour y porter son nouveau nom.
 */
export function readTarget(ctx: ValueContext, target: string, raw: string, asWritten = false): ReadResult {
  const t = targetOf(ctx, target);
  if (!t) return { ok: false, error: `Champ inconnu : ${target}.` };
  const byRef = refIndex(ctx.items);
  const read = readTargetCell(t, fieldOf(ctx.type, target), raw, {
    valueMap: ctx.valueMappings?.[target],
    lookupRef: (ref) => {
      const it = byRef.get(ref.trim().toUpperCase());
      return it ? { id: it.id, typeKey: it.typeKey } : null;
    },
    personName: asWritten ? undefined : currentName(ctx.people),
  });
  return read.error ? { ok: false, error: read.error } : { ok: true, value: read.value };
}

/** La valeur et ses écritures d'avant : une personne renommée ou fusionnée depuis la dernière synchronisation n'est pas une modification. */
export function spellings(ctx: ValueContext, target: string, value: TargetValue): TargetValue[] {
  const def = fieldOf(ctx.type, target);
  const { people } = ctx;
  if (!def || !isPersonField(def) || !people?.hasAliases || value === null) return [value];
  if (!Array.isArray(value)) return [...new Set([value, ...people.namesOf(String(value))])];
  // Liste : chaque personne sous une même position de ses écritures (ancien nom d'une seule, ou de toutes).
  const names = value.map((n) => people.namesOf(n));
  const each = names.flatMap((own, i) => own.slice(1).map((other) => value.map((n, k) => (k === i ? other : n))));
  return [value, ...each, names.map((own) => own.at(-1)!)];
}

/** Écritures d'une valeur à comparer à une base ; `raw` : titre tel qu'il est écrit, que la base d'avant D-851 garde avec ses signes invisibles. */
export const writings = (ctx: ValueContext, target: string, value: TargetValue, raw?: string): TargetValue[] =>
  target === 'title' && raw !== undefined ? [value, raw] : spellings(ctx, target, value);

const SEPARATOR = /[;,|]/;

/** Valeur écrite dans une cellule (chaîne, ou nombre laissé tel quel pour le tableur). */
export function writeTarget(ctx: ValueContext, target: string, value: TargetValue): string | number {
  if (value === null || value === undefined) return '';
  if (target === 'title') return String(value);
  if (target === 'state') return findState(findWorkflow(ctx.def, ctx.type.key), String(value))?.label ?? String(value);
  if (target === 'phase') return ctx.def.phases.find((p) => p.key === value)?.label ?? String(value);
  const f = fieldOf(ctx.type, target);
  if (!f) return String(value);
  switch (f.type) {
    case 'number':
      return typeof value === 'number' ? value : String(value);
    case 'date':
    case 'boolean':
    case 'enum':
      return displayValue(f, value);
    case 'multienum':
      return (Array.isArray(value) ? value : [String(value)])
        .map((k) => {
          const label = f.options?.find((o) => o.key === k)?.label ?? k;
          return SEPARATOR.test(label) ? k : label;
        })
        .join('; ');
    case 'reference':
      return idIndex(ctx.items).get(String(value))?.ref ?? '';
    case 'references': {
      const byId = idIndex(ctx.items);
      return linkedIds(value).flatMap((id) => byId.get(id)?.ref ?? []).join('; ');
    }
    case 'file':
      return displayValue(f, value);
    default:
      return Array.isArray(value) ? value.join('; ') : String(value);
  }
}

/** Libellé d'affichage d'une valeur de cible (analyse, historique). */
export function showTarget(ctx: ValueContext, target: string, value: TargetValue | undefined): string {
  if (value === null || value === undefined) return '';
  if (target === 'state' || target === 'phase' || target === 'title') return String(writeTarget(ctx, target, value));
  const f = fieldOf(ctx.type, target);
  if (f && isLinkField(f)) {
    const byId = idIndex(ctx.items);
    return linkedIds(value).map((id) => byId.get(id)?.ref ?? id).join(', ');
  }
  return displayValue(f, value);
}

/** Libellé d'une cible (« Titre », « Statut », libellé du champ). */
export function targetLabel(type: ObjectTypeDef, target: string): string {
  if (target === 'title') return 'Titre';
  if (target === 'state') return 'Statut';
  if (target === 'phase') return 'Étape';
  return fieldOf(type, target)?.label ?? target;
}
