/**
 * Fiches de personnes uniques (DATA-02, D-319) : les champs « personne » des éléments et des informations du projet portent le nom exact
 * d'une personne de la liste. Ce fichier tient la règle côté noyau :
 * - `settlePersonFields` : appelé par chaque écriture d'éléments ou de projets, il règle les valeurs changées (`settlePersonValues`) et
 *   inscrit les nouvelles fiches par le registre du module `people` (clé de service, sans import du module) ;
 * - `PersonNames.replace` : renommage ou fusion d'une fiche — chaque champ qui porte l'ancien nom est réécrit, dans tous les projets
 *   (y compris clôturés, archivés ou à la corbeille : le nom suit la fiche), avec un événement « modifié » par élément ou projet ;
 * - `PersonNames.usage` : où une fiche est citée (retrait refusé tant qu'elle l'est).
 */
import { PosError } from '../../../core/contracts/errors';
import type { FieldValues } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { diffRecords } from '../../../core/domain/diff';
import { findType } from '../../../core/domain/method-model';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, replacePersonValues, settlePersonValues, usesPerson, type PeopleRegistry, type PersonNamesPort, type PersonUsage } from '../../../core/people/fields';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';

function registryOf(s: WorkspaceSession): PeopleRegistry {
  return s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY);
}

/** Valeurs à écrire, champs « personne » réglés ; nouvelles fiches inscrites. Doit être appelée dans la transaction de l'écriture. */
export function settlePersonFields(s: WorkspaceSession, defs: readonly FieldDef[], before: FieldValues, after: FieldValues): FieldValues {
  if (!defs.some((d) => d.type === 'person')) return after;
  const registry = registryOf(s);
  const plan = settlePersonValues(defs, before, after, registry.directory(), { lenient: s.callInfo().replayed });
  if (!plan.ok) throw new PosError('VALIDATION', 'Certaines valeurs sont invalides.', plan.issues);
  if (plan.register.length) registry.register(plan.register);
  return plan.values;
}

interface ProjectRow {
  id: string;
  method_key: string;
  method_version: string;
  fields: string;
}
interface ItemRow {
  id: string;
  project_id: string;
  ref: string;
  type_key: string;
  fields: string;
  deleted_at: string | null;
}

export class PersonNames implements PersonNamesPort {
  constructor(private readonly s: WorkspaceSession) {}

  private *rows(): Generator<{ project: ProjectRow; projectDefs: readonly FieldDef[]; items: { row: ItemRow; defs: readonly FieldDef[] }[] }> {
    for (const project of this.s.db.all<ProjectRow>('SELECT id, method_key, method_version, fields FROM projects ORDER BY id')) {
      const def = this.s.methods.definition(project.method_key, project.method_version);
      const items = this.s.db
        .all<ItemRow>('SELECT id, project_id, ref, type_key, fields, deleted_at FROM items WHERE project_id = ? ORDER BY type_key, seq', project.id)
        .map((row) => ({ row, defs: findType(def, row.type_key)?.fields ?? [] }));
      yield { project, projectDefs: def.projectFields, items };
    }
  }

  usage(name: string): PersonUsage {
    const out: PersonUsage = { items: 0, projects: 0 };
    for (const { project, projectDefs, items } of this.rows()) {
      if (usesPerson(projectDefs, parseJson<FieldValues>(project.fields, {}), name)) out.projects += 1;
      for (const { row, defs } of items) if (row.deleted_at === null && usesPerson(defs, parseJson<FieldValues>(row.fields, {}), name)) out.items += 1;
    }
    return out;
  }

  /**
   * Réécrit `from` en `to` dans tous les champs « personne » (éléments, supprimés compris, et informations des projets ; une copie
   * rendue, en lecture seule, n'est pas réécrite). Un événement
   * « modifié » par élément ou projet changé, relié par `correlationId`. Rend le nombre d'éléments et de projets réécrits.
   */
  replace(from: string, to: string, correlationId: string): PersonUsage {
    if (!this.s.db.inTransaction) throw new Error('PersonNames.replace doit être appelée dans une transaction.');
    const out: PersonUsage = { items: 0, projects: 0 };
    const now = this.s.now();
    const who = this.s.actor.name;
    for (const { project, projectDefs, items } of this.rows()) {
      const current = parseJson<FieldValues>(project.fields, {});
      const next = replacePersonValues(projectDefs, current, from, to);
      // Copie rendue (F3D) : lecture seule, instantané de ce qui a été rendu ; elle garde le nom de l'époque.
      if (this.s.handedBack(project.id)) continue;
      const touched = items.filter(({ row, defs }) => replacePersonValues(defs, parseJson<FieldValues>(row.fields, {}), from, to) !== null);
      // Projet donné à un autre poste (F3B) : la réécriture demande la même confirmation que toute écriture.
      if (next || touched.length) this.s.projects.assertLentConfirmed({ id: project.id });
      if (next) {
        this.s.db.run('UPDATE projects SET fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(next), now, who, project.id);
        this.s.record({ projectId: project.id, entityKind: 'project', entityId: project.id, action: 'updated', changes: diffRecords(current, next, 'fields.'), correlationId });
        out.projects += 1;
      }
      for (const { row, defs } of touched) {
        const before = parseJson<FieldValues>(row.fields, {});
        const after = replacePersonValues(defs, before, from, to);
        if (!after) continue;
        this.s.db.run('UPDATE items SET fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(after), now, who, row.id);
        this.s.record({ projectId: row.project_id, entityKind: 'item', entityId: row.id, action: 'updated', changes: diffRecords(before, after, 'fields.'), data: { ref: row.ref }, correlationId });
        out.items += 1;
      }
    }
    return out;
  }
}
