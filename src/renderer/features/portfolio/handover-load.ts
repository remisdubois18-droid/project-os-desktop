/**
 * Relève d'une personne : lectures (mandat D-288, tranche l4-5 ; S12-a), sans React. Les lectures sont **injectées** (`HandoverReads`), comme
 * `slip-load.ts` : l'écran les branche sur l'application (`screenHandoverReads`, droits lus sans trace par `callIfAllowed`), les essais sur un
 * serveur réel ou sur des réponses écrites. Aucune écriture.
 *
 * Tous les projets que le compte liste (actifs, clos, archivés ; copies comprises) : fiche et méthode, éléments lus, parts d'affectation. Un projet
 * dont la lecture est refusée (droit absent : rien n'est appelé) n'est ni nommé ni compté ; un projet dont la lecture échoue est compté, jamais
 * nommé. La règle est celle du noyau (`handoverPlan`) : l'écran ne trie rien lui-même.
 */
import type { ProjectResources } from '../../../core/contracts/api/resources';
import type { PeopleState } from '../../../core/contracts/api/people';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { PROJECT_STATUSES } from '../../../core/contracts/entities';
import { plural } from '../../../core/domain/text';
import { handoverPlan, type HandoverPlan, type HandoverProjectInput } from '../../../core/resources/handover';
import { callIfAllowed } from '../../components/permissions';

/** Lectures d'une relève. `null` : non lue (droit absent, rien d'appelé) ; une exception : lecture en échec. */
export interface HandoverReads {
  projects(): Promise<Project[] | null>;
  project(projectId: string): Promise<{ project: Project; def: MethodDefinition } | null>;
  items(projectId: string): Promise<Item[] | null>;
  /** Parts d'affectation du projet (`resources.project`) ; `null` : non lues. */
  resources(projectId: string): Promise<ProjectResources | null>;
}

/** Lectures de l'écran : droits lus sans trace (`callIfAllowed`), aucun refus inscrit. */
export function screenHandoverReads(): HandoverReads {
  return {
    projects: () => callIfAllowed('projects.list', { status: [...PROJECT_STATUSES] }),
    project: async (id) => {
      const d = await callIfAllowed('projects.get', { id }, id);
      return d ? { project: d.project, def: d.method.definition } : null;
    },
    items: (id) => callIfAllowed('items.list', { projectId: id }, id),
    resources: (id) => callIfAllowed('resources.project', { projectId: id }, id),
  };
}

/** Liste des personnes (`people.list`, droit lu sans trace) : noms, ou `null` si elle ne se lit pas (saisie libre, avec avertissement). */
export async function loadPeopleNames(read: () => Promise<PeopleState | null> = () => callIfAllowed('people.list', undefined)): Promise<string[] | null> {
  try {
    const list = await read();
    return list ? list.people.map((p) => p.name) : null;
  } catch {
    return null;
  }
}

export type HandoverLoad = { kind: 'ok'; plan: HandoverPlan; failed: number } | { kind: 'failed' };

export const LOAD_FAILED = 'La liste des projets ne se lit pas : la relève ne peut pas être préparée.';
export const failedText = (n: number): string | null =>
  n === 0 ? null : `${plural(n, 'projet ne s’est pas lu : ses actions ne sont pas listées.', 'projets ne se sont pas lus : leurs actions ne sont pas listées.')}`;

/** Lit les projets et prépare la relève de `person`. Ne lève jamais. */
export async function loadHandover(reads: HandoverReads, person: string): Promise<HandoverLoad> {
  let list: Project[] | null;
  try {
    list = await reads.projects();
  } catch {
    list = null;
  }
  if (!list) return { kind: 'failed' };
  const inputs: HandoverProjectInput[] = [];
  let failed = 0;
  for (const p of list) {
    if (p.deletedAt) continue;
    try {
      const d = await reads.project(p.id);
      if (!d) continue;
      const items = await reads.items(p.id);
      if (!items) continue;
      let parts: HandoverProjectInput['parts'] = null;
      try {
        const res = await reads.resources(p.id);
        parts = res ? res.items.flatMap((i) => i.parts.filter((x) => x.name === person).map((x) => ({ itemId: i.itemId, percent: x.percent }))) : null;
      } catch {
        parts = null;
      }
      inputs.push({ project: d.project, def: d.def, items, parts });
    } catch {
      failed += 1;
    }
  }
  return { kind: 'ok', plan: handoverPlan(person, inputs), failed };
}
