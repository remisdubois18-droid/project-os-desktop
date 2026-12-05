/**
 * Chantier Q — génération de paramètres **valides** pour une méthode de l'API, à partir de son schéma zod (contrat
 * `API_PARAM_SCHEMAS`, lecture seule). Sert au balayage des droits : le contrôle d'accès s'exécute après la
 * validation des paramètres, il faut donc des paramètres acceptés pour atteindre le contrôle.
 * Les identifiants sont pris dans `ids` (selon le nom de la clé), pour viser un projet ou un objet réel.
 */
import type { z } from 'zod';

type Schema = z.ZodType;
interface Def {
  type: string;
  [k: string]: unknown;
}
const defOf = (s: Schema): Def => (s as unknown as { _zod: { def: Def } })._zod.def;
const ok = (s: Schema, v: unknown): boolean => s.safeParse(v).success;

const STRINGS = ['x', 'abc', 'a.b', 'fr', 'action', 'builtin.simple', '2026-10-01', '2026-10-01T10:00:00.000Z', '10:00', '#336699', 'https://exemple.invalid/', 'a'.repeat(8), 'a'.repeat(16), 'a'.repeat(32), 'a'.repeat(64), 'abc.def', 'a-b', 'A', 'x.y.z', 'ok', 'csv', 'md'];

function idFor(key: string, ids: Record<string, string>): string[] {
  const out: string[] = [];
  if (ids[key]) out.push(ids[key]!);
  // Chemins : toujours dans le bac à sable du test (jamais le dossier de travail du processus).
  if (/path|destination|directory|dir$|folder|file$/i.test(key) && ids.__path) out.push(ids.__path);
  if (/project/i.test(key) && ids.projectId) out.push(ids.projectId);
  if (/Id$|^id$|Ids$/.test(key) && ids.itemId) out.push(ids.itemId);
  return out;
}

export function sample(schema: Schema, ids: Record<string, string>, key = ''): { value: unknown } | null {
  const d = defOf(schema);
  const pick = (cands: unknown[]): { value: unknown } | null => {
    for (const c of cands) if (ok(schema, c)) return { value: c };
    return null;
  };
  switch (d.type) {
    case 'optional':
    case 'nullable':
    case 'default':
    case 'prefault':
    case 'readonly':
    case 'catch':
    case 'nonoptional':
      return sample(d.innerType as Schema, ids, key) ?? pick([undefined, null]);
    case 'pipe':
      return sample(d.in as Schema, ids, key);
    case 'lazy':
      return sample((d.getter as () => Schema)(), ids, key);
    case 'string':
      return pick([...idFor(key, ids), ...STRINGS]);
    case 'number':
    case 'int':
      return pick([1, 0, 2, 10, 0.5, 100, 1000]);
    case 'bigint':
      return pick([1n]);
    case 'boolean':
      return pick([true, false]);
    case 'literal':
      return pick([...(d.values as unknown[])]);
    case 'enum':
      return pick(Object.values(d.entries as Record<string, unknown>));
    case 'null':
      return { value: null };
    case 'undefined':
    case 'void':
      return { value: undefined };
    case 'any':
    case 'unknown':
      return { value: {} };
    case 'date':
      return null;
    case 'array': {
      if (ok(schema, [])) return { value: [] };
      const el = sample(d.element as Schema, ids, key);
      return el ? pick([[el.value], [el.value, el.value]]) : null;
    }
    case 'tuple': {
      const items = (d.items as Schema[]).map((s) => sample(s, ids, key));
      return items.every(Boolean) ? pick([items.map((i) => i!.value)]) : null;
    }
    case 'record':
      return pick([{}]);
    case 'union': {
      for (const o of d.options as Schema[]) {
        const v = sample(o, ids, key);
        if (v && ok(schema, v.value)) return v;
      }
      return null;
    }
    case 'intersection': {
      const l = sample(d.left as Schema, ids, key);
      const r = sample(d.right as Schema, ids, key);
      return l && r ? pick([{ ...(l.value as object), ...(r.value as object) }]) : null;
    }
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const [k, s] of Object.entries(d.shape as Record<string, Schema>)) {
        if (ok(s, undefined) && !idFor(k, ids).length) continue;
        const v = sample(s, ids, k);
        if (!v) {
          if (ok(s, undefined)) continue;
          return null;
        }
        if (v.value !== undefined) out[k] = v.value;
      }
      if (ok(schema, out)) return { value: out };
      // Règle croisée (`refine`) : une clé facultative remplie d'office (identifiant, chemin) peut en exiger une autre
      // (ex. `templateId` exige `format`, CR-MODELE). On retire une clé facultative à la fois, sans jamais rien inventer, en
      // commençant par la dernière (les clés ajoutées le plus tard : `meetingId` de l'aperçu, et la portée projet reste sondée).
      for (const k of Object.keys(out).reverse()) {
        if (!ok((d.shape as Record<string, Schema>)[k]!, undefined)) continue;
        const rest: Record<string, unknown> = {};
        for (const [k2, v2] of Object.entries(out)) if (k2 !== k) rest[k2] = v2;
        if (ok(schema, rest)) return { value: rest };
      }
      return null;
    }
    default:
      return null;
  }
}
