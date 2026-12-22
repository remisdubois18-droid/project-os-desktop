/**
 * Relève d'une personne : lectures (mandat D-288, tranche l4-5 ; S12-a), sans React. Les lectures sont **injectées** (`HandoverReads`), comme
 * `slip-load.ts` : l'écran les branche sur l'application (`screenHandoverReads`, appels directs), les essais sur un
 * serveur réel ou sur des réponses écrites. Aucune écriture.
 *
 * Tous les projets listés (actifs, clos, archivés ; copies comprises) : fiche et méthode, éléments, parts d'affectation. Un projet dont la
 * lecture échoue est compté, jamais nommé. La règle est celle du noyau (`handoverPlan`) : l'écran ne trie rien lui-même.
 */
import type { ProjectResources } from '../../../core/contracts/api/resources';
import type { PeopleState } from '../../../core/contracts/api/people';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { PROJECT_STATUSES } from '../../../core/contracts/entities';
import { plural } from '../../../core/domain/text';
import { directoryOf } from '../../../core/people';
import { handoverPlan, type HandoverPlan, type HandoverProjectInput } from '../../../core/resources/handover';
import { call } from '../../api/client';

/** Lectures d'une relève ; une exception : lecture en échec. */
export interface HandoverReads {
  projects(): Promise<Project[]>;
  project(projectId: string): Promise<{ project: Project; def: MethodDefinition }>;
  items(projectId: string): Promise<Item[]>;
  /** Parts d'affectation du projet (`resources.project`). */
  resources(projectId: string): Promise<ProjectResources>;
  /** Liste des personnes (`people.list`), pour reconnaître les noms approchants comme la charge partagée ; absente : non lue. */
  people?(): Promise<PeopleState>;
}

/** Lectures de l'écran : appels directs. */
export function screenHandoverReads(): HandoverReads {
  return {
    projects: () => call('projects.list', { status: [...PROJECT_STATUSES] }),
    project: async (id) => {
      const d = await call('projects.get', { id });
      return { project: d.project, def: d.method.definition };
    },
    items: (id) => call('items.list', { projectId: id }),
    resources: (id) => call('resources.project', { projectId: id }),
    people: () => call('people.list', undefined),
  };
}

/** Liste des personnes (`people.list`) : noms, ou `null` si elle ne se lit pas (saisie libre, avec avertissement). */
export async function loadPeopleNames(read: () => Promise<PeopleState> = () => call('people.list', undefined)): Promise<string[] | null> {
  try {
    return (await read()).people.map((p) => p.name);
  } catch {
    return null;
  }
}

/** `failed` : projets dont la lecture a échoué, jamais nommés. */
export type HandoverLoad = { kind: 'ok'; plan: HandoverPlan; failed: number } | { kind: 'failed' };

export const LOAD_FAILED = 'La liste des projets ne se lit pas : la relève ne peut pas être préparée.';
export const failedText = (n: number): string | null =>
  n === 0 ? null : `${plural(n, 'projet ne s’est pas lu : ses actions ne sont pas listées.', 'projets ne se sont pas lus : leurs actions ne sont pas listées.')}`;

/** Lit les projets et prépare la relève de `person`. Ne lève jamais. */
export async function loadHandover(reads: HandoverReads, person: string): Promise<HandoverLoad> {
  let list: Project[];
  try {
    list = await reads.projects();
  } catch {
    return { kind: 'failed' };
  }
  const inputs: HandoverProjectInput[] = [];
  let failed = 0;
  for (const p of list) {
    if (p.deletedAt) continue;
    try {
      const d = await reads.project(p.id);
      const items = await reads.items(p.id);
      let parts: HandoverProjectInput['parts'] = null;
      try {
        const res = await reads.resources(p.id);
        parts = res.items.flatMap((i) => i.parts.filter((x) => x.name === person).map((x) => ({ itemId: i.itemId, percent: x.percent })));
      } catch {
        parts = null;
      }
      inputs.push({ project: d.project, def: d.def, items, parts });
    } catch {
      failed += 1;
    }
  }
  let people: PeopleState | null = null;
  try {
    people = reads.people ? await reads.people() : null;
  } catch {
    people = null;
  }
  return { kind: 'ok', plan: handoverPlan(person, inputs, people ? directoryOf(people) : null), failed };
}
