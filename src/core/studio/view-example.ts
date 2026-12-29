/**
 * Lignes d'exemple d'une vue (D-912) : le Studio montre la vue pendant qu'on la règle, sans projet. Les lignes passent ensuite par les mêmes
 * règles que l'écran du projet (`viewRows`, `viewShows`, `groupList`) : ce que la vue cache, trie ou regroupe se voit. Rien n'est enregistré.
 */
import type { FieldValue, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ViewDef } from '../contracts/method';
import { addDays } from '../domain/dates';
import { numberBounds } from '../domain/number-format';
import { applyFormulas } from '../domain/expressions';
import { findType, findWorkflow } from '../domain/method-model';
import { startFields } from '../domain/view-start';

const PEOPLE = ['Personne 1', 'Personne 2', 'Personne 3'];
/** Assez de lignes pour lire un tri et un regroupement ; pas plus que l'aperçu n'en montre d'un coup d'œil. */
export const EXAMPLE_ROWS = 10;

function valueOf(f: FieldDef, n: number, today: string): FieldValue {
  const options = f.options?.filter((o) => !o.retired) ?? [];
  switch (f.type) {
    case 'enum':
      return options[n % Math.max(1, options.length)]?.key ?? null;
    case 'multienum':
      return options.length > 0 ? [options[n % options.length]!.key] : null;
    case 'number': {
      const { min, max } = numberBounds(f);
      const low = min ?? 0;
      const high = max ?? low + 100;
      return Math.round(low + ((high - low) * ((n * 3) % 8)) / 8);
    }
    case 'boolean':
      return n % 2 === 0;
    case 'date':
      return addDays(today, ((n * 5) % 24) - 6);
    case 'person':
      return PEOPLE[n % PEOPLE.length]!;
    case 'people':
      return [PEOPLE[n % PEOPLE.length]!];
    case 'text':
    case 'longtext':
      return `${f.label} ${n + 1}`;
    case 'url':
      return 'https://exemple.fr';
    default:
      // Un élément lié et un fichier appartiennent à un vrai projet.
      return null;
  }
}

/** Éléments d'exemple des types de la vue, répartis entre les types puis entre leurs statuts. */
export function exampleItems(def: MethodDefinition, view: ViewDef, today: string, count = EXAMPLE_ROWS): Item[] {
  const types = view.typeKeys.flatMap((k) => findType(def, k) ?? []);
  if (types.length === 0) return [];
  return Array.from({ length: Math.max(count, types.length) }, (_, n): Item => {
    const type = types[n % types.length]!;
    const nth = Math.floor(n / types.length);
    const states = findWorkflow(def, type.key)?.states ?? [];
    const fields = Object.fromEntries(type.fields.filter((f) => !f.formula).map((f) => [f.key, valueOf(f, n, today)]));
    const { start, due } = type.roles ?? {};
    // Une tâche finit après avoir commencé.
    if (start && due && typeof fields[start] === 'string') fields[due] = addDays(fields[start], 2 + (n % 4) * 2);
    // Une vue qui filtre garde de quoi montrer : une ligne sur deux répond à ce qu'elle demande.
    if (nth % 2 === 0) Object.assign(fields, startFields(def, view, type.key, today));
    const at = `${today}T08:00:00.000Z`;
    const item: Item = {
      id: `exemple-${n}`,
      projectId: 'exemple',
      typeKey: type.key,
      ref: `${type.refPrefix}-${nth + 1}`,
      title: `${type.label} ${nth + 1}`,
      state: states[nth % Math.max(1, states.length)]?.key ?? null,
      fields: applyFormulas(type.fields, fields),
      phase: def.phases[n % Math.max(1, def.phases.length)]?.key ?? null,
      origin: { kind: 'manual' },
      createdAt: at,
      createdBy: '',
      updatedAt: at,
      updatedBy: '',
      rev: 1,
      deletedAt: null,
    };
    return item;
  });
}
