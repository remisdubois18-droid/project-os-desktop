/**
 * Méthode tirée d'un projet (D-598, UC-07) : la méthode du projet, plus ses éléments comme éléments de départ. Un élément de départ ne
 * porte ni personne, ni date, ni référence (`starterBlockIssues`) : ces valeurs restent dans le projet. Logique pure ; l'écriture est
 * faite par `methods.createDraft`. Les éléments de départ que la méthode avait déjà restent les siens : le projet les complète, il ne les retire pas.
 */
import type { FieldValue, Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, StarterItemDef } from '../contracts/method';
import { withAnalysesTabOnCopy } from '../analyses/config';
import { isRequiredNow } from '../domain/field-rules';
import { initialFieldValues, isEmpty } from '../domain/fields';
import { compareItemsByRank } from '../domain/rank';
import { starterBlockIssues, starterExampleFields, starterIdentity, starterRows, withStarterItems } from './starter-items';

/** Borne du bloc des éléments de départ (`StarterBlockSchema`). */
export const STARTERS_MAX = 50;

export interface FromProjectChoice {
  /** Types d'éléments repris du projet. */
  typeKeys: readonly string[];
  /** Reprendre aussi les textes, choix et nombres des fiches ; sinon, seulement ce que la méthode exige. */
  withValues: boolean;
}

export interface FromProjectResult {
  definition: MethodDefinition;
  /** Éléments repris du projet. */
  kept: StarterItemDef[];
  /** Éléments de départ que la méthode avait déjà et que le projet ne porte pas, ou plus : gardés tels quels. */
  already: number;
  /** Éléments laissés de côté, avec la raison en clair. */
  left: { title: string; reason: string }[];
}

type SourceItem = Pick<Item, 'id' | 'ref' | 'typeKey' | 'title' | 'fields' | 'phase' | 'deletedAt' | 'rank'>;

/** Valeurs qu'un élément de départ peut reprendre : ni personne, ni date, ni lien (`starterExampleFields`), ni adresse ou téléphone. */
function takeable(def: MethodDefinition, type: ObjectTypeDef, item: SourceItem): Map<string, FieldValue> {
  const out = new Map<string, FieldValue>();
  for (const f of starterExampleFields(def, type.key)) {
    const value = item.fields[f.key];
    if (value === undefined || isEmpty(value) || f.format === 'email' || f.format === 'phone') continue;
    if (typeof value === 'string' && /^mailto:/i.test(value.trim())) continue;
    out.set(f.key, value);
  }
  return out;
}

/**
 * Seulement ce que la méthode exige de l'élément de départ lui-même : l'obligation est lue sur les valeurs gardées, pas sur celles du
 * projet, jusqu'à ce que plus rien ne s'ajoute. Un choix qui dépend d'une autre liste vient avec elle.
 */
function requiredOnly(type: ObjectTypeDef, values: ReadonlyMap<string, FieldValue>, ctx: { title: string; state: string | null }): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (let added = true; added; ) {
    added = false;
    const now = initialFieldValues(type.fields, out).values;
    for (const f of type.fields) {
      const wanted = isRequiredNow(f, type.fields, now, ctx) || type.fields.some((d) => d.optionsFrom === f.key && d.key in out);
      if (f.key in out || !values.has(f.key) || !wanted) continue;
      out[f.key] = values.get(f.key)!;
      added = true;
    }
  }
  return out;
}

export function methodFromProject(def: MethodDefinition, items: readonly SourceItem[], choice: FromProjectChoice): FromProjectResult {
  const kept: StarterItemDef[] = [];
  const left: FromProjectResult['left'] = [];
  const seen = new Set<string>();
  const { block, rows } = starterRows(def);
  // Bloc d'origine, réécrit sur place : un élément illisible ou une propriété inconnue restent tels quels.
  const own: unknown[] = rows.map((r) => r.raw);
  const before = new Map(rows.flatMap((r, index) => (r.ok ? [[starterIdentity(r.item.typeKey, r.item.title), { item: r.item, index }] as const] : [])));
  const usedKeys = new Set(rows.flatMap((r) => (r.ok ? [r.item.key] : [])));
  const added: StarterItemDef[] = [];
  const nextKey = () => {
    let n = added.length + 1;
    while (usedKeys.has(`projet_${n}`)) n += 1;
    usedKeys.add(`projet_${n}`);
    return `projet_${n}`;
  };
  const wanted = items.filter((i) => !i.deletedAt && choice.typeKeys.includes(i.typeKey)).sort(compareItemsByRank);
  for (const item of wanted) {
    const type = def.objectTypes.find((t) => t.key === item.typeKey);
    if (!type) continue;
    const title = item.title.trim().slice(0, 200);
    const identity = starterIdentity(item.typeKey, title);
    if (seen.has(identity)) {
      left.push({ title, reason: 'un autre élément de même sorte porte ce titre' });
      continue;
    }
    const known = before.get(identity);
    if (known && !choice.withValues) {
      // Déjà proposé par la méthode : gardé avec ses propres valeurs d'exemple.
      seen.add(identity);
      kept.push(known.item);
      continue;
    }
    if (!known && own.length + added.length >= STARTERS_MAX) {
      left.push({ title, reason: `une méthode propose ${STARTERS_MAX} éléments au plus` });
      continue;
    }
    const state = def.workflows.find((w) => w.key === type.workflow)?.initial ?? null;
    const values = takeable(def, type, item);
    const fields = choice.withValues ? Object.fromEntries(values) : requiredOnly(type, values, { title, state });
    const starter: StarterItemDef = {
      ...(known ? known.item : { key: 'projet_essai', typeKey: item.typeKey, title }),
      ...(item.phase === null || def.phases.some((p) => p.key === item.phase) ? { phase: item.phase } : {}),
    };
    if (Object.keys(fields).length > 0) starter.fields = fields;
    const problem = starterBlockIssues(withStarterItems(def, null, [starter]))[0];
    if (problem) {
      left.push({ title, reason: problem.message });
      continue;
    }
    seen.add(identity);
    kept.push(starter);
    if (known) own[known.index] = starter;
    else {
      starter.key = nextKey();
      added.push(starter);
    }
  }
  const definition = withStarterItems(def, block, [...own, ...added]);
  return { definition: withAnalysesTabOnCopy(definition, def.key), kept, already: own.length - (kept.length - added.length), left };
}
