/**
 * Méthode tirée d'un projet (D-598, UC-07) : la méthode du projet, plus ses éléments comme éléments de départ. Un élément de départ ne
 * porte ni personne, ni date, ni référence (`starterBlockIssues`) : ces valeurs restent dans le projet. Logique pure ; l'écriture est
 * faite par `methods.createDraft`.
 */
import type { FieldValue, Item } from '../contracts/entities';
import type { MethodDefinition, StarterItemDef } from '../contracts/method';
import { isRequiredNow } from '../domain/field-rules';
import { isEmpty } from '../domain/fields';
import { compareItemsByRank } from '../domain/rank';
import { starterBlockIssues, starterExampleFields, starterIdentity, starterItems, withStarterItems } from './starter-items';

/** Borne du bloc des éléments de départ (`StarterBlockSchema`). */
export const STARTERS_MAX = 50;

export interface FromProjectChoice {
  /** Types d'éléments repris. */
  typeKeys: readonly string[];
  /** Reprendre aussi les textes, choix et nombres des fiches ; sinon, seulement ce que la méthode exige. */
  withValues: boolean;
}

export interface FromProjectResult {
  definition: MethodDefinition;
  kept: StarterItemDef[];
  /** Éléments laissés de côté, avec la raison en clair. */
  left: { title: string; reason: string }[];
}

type SourceItem = Pick<Item, 'id' | 'ref' | 'typeKey' | 'title' | 'fields' | 'phase' | 'deletedAt' | 'rank'>;

export function methodFromProject(def: MethodDefinition, items: readonly SourceItem[], choice: FromProjectChoice): FromProjectResult {
  const kept: StarterItemDef[] = [];
  const left: FromProjectResult['left'] = [];
  const seen = new Set<string>();
  const before = new Map(starterItems(def).map((s) => [starterIdentity(s.typeKey, s.title), s]));
  const usedKeys = new Set([...before.values()].map((s) => s.key));
  const nextKey = () => {
    let n = kept.length + 1;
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
    if (kept.length >= STARTERS_MAX) {
      left.push({ title, reason: `une méthode propose ${STARTERS_MAX} éléments au plus` });
      continue;
    }
    const state = def.workflows.find((w) => w.key === type.workflow)?.initial ?? null;
    const fields: Record<string, FieldValue> = {};
    for (const f of starterExampleFields(def, type.key)) {
      const value = item.fields[f.key];
      if (value === undefined || isEmpty(value)) continue;
      if (typeof value === 'string' && /^mailto:/i.test(value.trim())) continue;
      if (choice.withValues || isRequiredNow(f, type.fields, item.fields, { title, state })) fields[f.key] = value;
    }
    // Un élément déjà proposé par la méthode garde son identité et son explication.
    const known = before.get(identity);
    const starter: StarterItemDef = {
      key: known?.key ?? 'projet_essai',
      typeKey: item.typeKey,
      title,
      ...(item.phase === null || def.phases.some((p) => p.key === item.phase) ? { phase: item.phase } : {}),
      ...(Object.keys(fields).length > 0 ? { fields } : {}),
      ...(known?.checked !== undefined ? { checked: known.checked } : {}),
      ...(known?.meetingType !== undefined ? { meetingType: known.meetingType } : {}),
      ...(known?.description !== undefined ? { description: known.description } : {}),
    };
    const problem = starterBlockIssues(withStarterItems(def, null, [starter]))[0];
    if (problem) {
      left.push({ title, reason: problem.message });
      continue;
    }
    if (!known) starter.key = nextKey();
    seen.add(identity);
    kept.push(starter);
  }
  return { definition: withStarterItems(def, null, kept), kept, left };
}
