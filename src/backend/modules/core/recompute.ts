/**
 * Champs calculés refaits une fois à l'ouverture : les arrondis d'avant pouvaient être faux d'un centime (D-876), un texte calculé
 * écrivait des valeurs internes (D-1275). Seuls les champs calculés changent ; un projet clôturé ou archivé et une copie rendue gardent ce qui y était écrit. Aucun événement : personne n'a rien modifié.
 * Écrit avant que le mode équipe ne relève les changements : chaque ordinateur refait le même calcul de son côté.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { jsonEqual } from '../../../core/domain/canonical';
import { outOfLimits } from '../../../core/domain/computed-limits';
import { applyFormulas } from '../../../core/domain/expressions';
import { toolFields } from '../../../core/domain/tool-fields';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';

/** Règle de calcul en vigueur : l'augmenter refait les calculs à l'ouverture suivante. */
const RULE = '3';
export const COMPUTED_RULE_META = 'computed_fields_rule';

/** Valeurs avec leurs calculs refaits ; `null` : rien ne change. */
export function recomputed(defs: readonly FieldDef[], values: FieldValues, title: string): FieldValues | null {
  const computed = defs.filter((d) => d.formula && d.key in values);
  if (computed.length === 0) return null;
  const now = applyFormulas([...defs], values, title);
  const over = new Set(outOfLimits([...defs], now).map((i) => i.field));
  const next = { ...values };
  let changed = false;
  for (const d of computed) {
    const v = now[d.key];
    // Seul reste de calculs impossibles (des divisions par zéro) écrits autrefois dans un texte : il redevient vide (D-1275).
    if (v === undefined && /^(NaN)+$/.test(String(values[d.key]))) {
      delete next[d.key];
      changed = true;
    }
    if (v === undefined || jsonEqual(v, values[d.key]) || over.has(d.key)) continue;
    next[d.key] = v;
    changed = true;
  }
  return changed ? next : null;
}

export function recomputeOnce(s: WorkspaceSession): void {
  if (s.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', COMPUTED_RULE_META)?.value === RULE) return;
  s.db.transaction(() => {
    for (const project of s.db.all<{ id: string; name: string; fields: string; method_key: string; method_version: string }>("SELECT id, name, fields, method_key, method_version FROM projects WHERE status = 'active'")) {
      if (s.handedBack(project.id)) continue;
      let def;
      try {
        def = s.methods.definition(project.method_key, project.method_version);
      } catch {
        continue; // Méthode absente de cet Espace de travail : rien à refaire, et l'ouverture ne doit pas échouer pour cela.
      }
      const fields = recomputed(def.projectFields, parseJson<FieldValues>(project.fields, {}), project.name);
      if (fields) s.db.run('UPDATE projects SET fields = ? WHERE id = ?', JSON.stringify(fields), project.id);
      for (const type of def.objectTypes) {
        const defs = [...type.fields, ...toolFields(def, type.key)];
        if (!defs.some((d) => d.formula)) continue;
        for (const row of s.db.all<{ id: string; title: string; fields: string }>('SELECT id, title, fields FROM items WHERE project_id = ? AND type_key = ?', project.id, type.key)) {
          const next = recomputed(defs, parseJson<FieldValues>(row.fields, {}), row.title);
          if (next) s.db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify(next), row.id);
        }
      }
    }
    s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', COMPUTED_RULE_META, RULE);
  });
}
