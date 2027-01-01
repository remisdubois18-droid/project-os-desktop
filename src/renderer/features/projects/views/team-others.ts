/** Tâches datées des autres projets en cours, pour le plan de l'équipe (D-558) : lues seulement quand la personne les demande. */
import type { ProjectSummary } from '../../../../core/contracts/entities';
import { hiddenIds, withoutArchived } from '../../../../core/domain/board-archive';
import { toIsoDate } from '../../../../core/domain/dates';
import { planTasks } from '../../../../core/domain/team-plan';
import type { TaskPause } from '../../../../core/domain/task-pauses';
import { scopeFor, viewShows } from '../../../../core/domain/view-start';
import { call, toApiError } from '../../../api/client';
import { isCopy } from '../copy-text';

export interface OtherTask {
  id: string;
  title: string;
  project: string;
  person: string;
  start: string;
  end: string;
  pauses?: readonly TaskPause[] | undefined;
}
export interface OtherTasks {
  tasks: OtherTask[];
  /** Projets qui n'ont pas pu être lus : l'écran le dit, leurs tâches manquent. */
  unread: number;
}

export async function readOtherTasks(projectId: string): Promise<OtherTasks> {
  const projects = (await call('projects.list', { status: ['active'] })).filter((p) => p.id !== projectId && p.handedBack === undefined);
  const today = toIsoDate(new Date());
  const read = await Promise.all(
    projects.map((p) =>
      // Un projet retiré entre les deux lectures n'a plus de tâches ; un autre échec ne cache pas les projets lus.
      tasksOf(p, today).catch((e: unknown) => (toApiError(e).code === 'NOT_FOUND' ? [] : null)),
    ),
  );
  return { tasks: read.flatMap((tasks) => tasks ?? []), unread: read.filter((tasks) => tasks === null).length };
}

/** Tâches ouvertes que le projet montre dans son propre plan : mêmes types, même archive, même condition de vue ; sans le filtre de la personne. */
async function tasksOf(p: ProjectSummary, today: string): Promise<OtherTask[]> {
  const def = (await call('projects.get', { id: p.id })).method.definition;
  const views = def.views.filter((v) => v.kind === 'timeline');
  if (views.length === 0) return [];
  const copy = isCopy(p);
  const [planned, archive] = await Promise.all([
    call('items.list', { projectId: p.id, typeKeys: [...new Set(views.flatMap((v) => v.typeKeys))] }),
    copy ? { cards: [], columns: [] } : call('board.getArchive', { projectId: p.id }),
  ]);
  const shown = withoutArchived(planned, hiddenIds(archive.cards, archive.columns)).filter((i) =>
    views.some((v) => v.typeKeys.includes(i.typeKey) && viewShows(def, scopeFor(v, copy), i, today)),
  );
  return planTasks(def, planned, shown).tasks.flatMap(({ id, person, start, end, closed, pauses, item }) =>
    person && !closed ? [{ id, title: item.title, project: p.name, person, start, end, pauses }] : [],
  );
}
