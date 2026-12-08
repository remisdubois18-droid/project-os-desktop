/**
 * Relève d'une personne : lectures (mandat D-288, tranche l4-5 ; S12-a), sans React. Les lectures sont **injectées** (`HandoverReads`), comme
 * `slip-load.ts` : l'écran les branche sur l'application (`screenHandoverReads`, droits lus sans trace par `callIfAllowed`), les essais sur un
 * serveur réel ou sur des réponses écrites. Aucune écriture.
 *
 * Tous les projets que le compte liste (actifs, clos, archivés ; copies comprises) : fiche et méthode, éléments lus, parts d'affectation. Un projet
 * dont la lecture est refusée (droit absent : rien n'est appelé) n'est ni nommé ni compté ; un projet que le compte ne lit qu'en partie (droit
 * « selon l'élément » : rien n'est appelé, aucun refus inscrit) est compté, jamais nommé, ses éléments jamais comptés ; un projet dont la lecture
 * échoue est compté, jamais nommé. La règle est celle du noyau (`handoverPlan`) : l'écran ne trie rien lui-même.
 */
import type { ProjectResources } from '../../../core/contracts/api/resources';
import type { PeopleState } from '../../../core/contracts/api/people';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { PROJECT_STATUSES } from '../../../core/contracts/entities';
import { plural } from '../../../core/domain/text';
import { directoryOf } from '../../../core/people';
import { handoverPlan, type HandoverPlan, type HandoverProjectInput } from '../../../core/resources/handover';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import { callFor, type AccountPin } from '../../api/client';
import { callIfAllowed, decisionFor } from '../../components/permissions';

/**
 * Lectures d'une relève. `null` : non lue (droit absent, rien d'appelé) ; `'partial'` : droit « selon l'élément », rien d'appelé ; une exception :
 * lecture en échec.
 */
export interface HandoverReads {
  projects(): Promise<Project[] | null>;
  project(projectId: string): Promise<{ project: Project; def: MethodDefinition } | null | 'partial'>;
  items(projectId: string): Promise<Item[] | null | 'partial'>;
  /** Parts d'affectation du projet (`resources.project`) ; `null` : non lues. */
  resources(projectId: string): Promise<ProjectResources | null>;
  /** Liste des personnes (`people.list`), pour reconnaître les noms approchants comme la charge partagée ; absente ou `null` : non lue. */
  people?(): Promise<PeopleState | null>;
}

/** Comme `callIfAllowed`, mais distingue le droit « selon l'élément » (`'partial'`) du droit absent (`null`) ; rien n'est appelé dans les deux cas. */
async function readIfAllowed<M extends ApiMethod>(method: M, params: ApiParams<M>, projectId: string): Promise<ApiResult<M> | null | 'partial'> {
  const d = await decisionFor(method, projectId);
  if (d.permission === 'partial') return 'partial';
  if (d.permission !== 'yes') return null;
  return (callFor as (a: AccountPin, m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(d.account, method, params);
}

/** Lectures de l'écran : droits lus sans trace (`callIfAllowed`), aucun refus inscrit. */
export function screenHandoverReads(): HandoverReads {
  return {
    projects: () => callIfAllowed('projects.list', { status: [...PROJECT_STATUSES] }),
    project: async (id) => {
      const d = await readIfAllowed('projects.get', { id }, id);
      return d === null || d === 'partial' ? d : { project: d.project, def: d.method.definition };
    },
    items: (id) => readIfAllowed('items.list', { projectId: id }, id),
    resources: (id) => callIfAllowed('resources.project', { projectId: id }, id),
    people: () => callIfAllowed('people.list', undefined),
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

/** `failed` : projets dont la lecture a échoué ; `partial` : projets lus en partie seulement (non listés). Jamais nommés. */
export type HandoverLoad = { kind: 'ok'; plan: HandoverPlan; failed: number; partial: number } | { kind: 'failed' };

export const LOAD_FAILED = 'La liste des projets ne se lit pas : la relève ne peut pas être préparée.';
export const failedText = (n: number): string | null =>
  n === 0 ? null : `${plural(n, 'projet ne s’est pas lu : ses actions ne sont pas listées.', 'projets ne se sont pas lus : leurs actions ne sont pas listées.')}`;

export const partialText = (n: number): string | null =>
  n === 0
    ? null
    : `${plural(n, 'projet que vous ne lisez qu’en partie n’est pas listé : ses actions ne sont pas proposées.', 'projets que vous ne lisez qu’en partie ne sont pas listés : leurs actions ne sont pas proposées.')}`;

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
  let partial = 0;
  for (const p of list) {
    if (p.deletedAt) continue;
    try {
      const d = await reads.project(p.id);
      if (d === 'partial') partial += 1;
      if (!d || d === 'partial') continue;
      const items = await reads.items(p.id);
      if (items === 'partial') partial += 1;
      if (!items || items === 'partial') continue;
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
  let people: PeopleState | null = null;
  try {
    people = reads.people ? await reads.people() : null;
  } catch {
    people = null;
  }
  return { kind: 'ok', plan: handoverPlan(person, inputs, people ? directoryOf(people) : null), failed, partial };
}
