/**
 * « Confié à vous » (D-540) : parmi des éléments, ceux que quelqu'un d'autre a mis au nom de la personne d'ici, avec qui et quand. Même calcul que
 * « Pour vous » (`core/activity`), sur l'historique entier de chaque élément : une désignation ancienne se retrouve aussi.
 */
import { computeForYou } from '../../../../core/activity';
import type { TeamHandedOver } from '../../../../core/contracts/api/team-life';
import type { WorkspaceSession } from '../../../workspace/session';
import { peopleNames } from '../../core/person-names';
import { idMark } from '../changes/register';
import { sharedScope } from '../rights/gate';
import { teamHere } from '../rights/port';
import { pushTo } from '../../../../core/domain/grouping';

/** Derniers gestes lus d'un élément. */
const EVENTS_PER_ITEM = 500;

export function handedOver(s: WorkspaceSession, name: string, itemIds: readonly string[]): TeamHandedOver[] {
  const here = teamHere(s);
  if (here === null) return [];
  const ownMarks = here.state.listDevices().filter(({ device }) => device.memberId === here.memberId).map(({ device }) => idMark(device.id));
  const byProject = new Map<string, string[]>();
  for (const id of new Set(itemIds)) {
    const projectId = s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ? AND deleted_at IS NULL', id)?.project_id;
    if (projectId !== undefined) pushTo(byProject, projectId, id);
  }
  const inputs = [...byProject].filter(([id]) => sharedScope(here, id) !== null).map(([id, ids]) => {
    const project = s.projects.get(id);
    const events = ids.flatMap((entityId) => s.history.list({ projectId: id, entityId, kinds: ['item'], limit: EVENTS_PER_ITEM }));
    return { id, name: project.name, definition: s.projects.methodOf(project), events };
  });
  return computeForYou(inputs, { actorId: s.actor.id, name, otherNames: peopleNames(s).namesOf(name), ownMarks }, null).lines.map(({ itemId, by, at }) => ({ itemId, by, at }));
}
