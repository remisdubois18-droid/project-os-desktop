/** Poser et effacer le projet d'exemple (D-1102), par les appels ordinaires de l'application. */
import type { Project } from '../../../core/contracts/entities';
import { EXAMPLE_CODE, EXAMPLE_METHOD, exampleProject } from '../../../core/domain/example-project';
import type { StartDocument } from '../../../core/ui/layout';
import { call } from '../../api/client';

/** `created` est appelé dès que le projet existe : si la suite échoue, l'exemple incomplet s'efface quand même d'un geste. */
export async function openExample(today: string, me: string | null, created: (projectId: string) => Promise<void>): Promise<string> {
  const x = exampleProject(today, me);
  const project = await call('projects.create', { name: x.name, code: EXAMPLE_CODE, description: x.description, methodKey: EXAMPLE_METHOD });
  await created(project.id);
  for (const { typeKey, title, fields, to } of x.items) {
    const item = await call('items.create', { projectId: project.id, typeKey, title, fields });
    if (to) await call('items.transition', { id: item.id, rev: item.rev, to });
  }
  await call('meetings.schedule', { projectId: project.id, title: x.meeting.title, date: x.meeting.date });
  return project.id;
}

/** Effacement définitif : le projet passe par la corbeille, puis en sort pour de bon. */
export async function eraseExample(project: Pick<Project, 'id' | 'name' | 'rev'>): Promise<void> {
  await call('projects.delete', { id: project.id, rev: project.rev });
  await call('trash.purgeProject', { projectId: project.id, confirmName: project.name });
}

export const withExample = (start: StartDocument, example: string | null): StartDocument => ({ ...start, example });
