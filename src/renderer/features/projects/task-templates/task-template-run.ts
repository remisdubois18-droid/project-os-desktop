/**
 * Modèles de tâche, côté lectures et écritures (D-716), sans React, avec `call` injecté : un essai d'intégration rejoue ces suites contre les vrais
 * modules. La tâche et ses sous-tâches sont écrites par la suite de la duplication (`runProjectCopy`), dans un projet qui existe : tout, ou rien.
 */
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { Item, Project, ProjectDetail } from '../../../../core/contracts/entities';
import { hasItemRight, projectWritable } from '../../../../core/domain/project-writable';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import type { FromTemplateResult, ProjectTemplateContent } from '../../../../core/project-templates';
import { taskTemplateFrom, type FromTaskResult } from '../../../../core/work-templates';
import type { Atomic } from '../../../api/atomic';
import { copyInOneGo, readProjectSource, runProjectCopy, type CopyCall, type ProjectCopyResult } from '../project-copy/project-copy-run';
import { readOpenProfiles, readTeamCalendar } from '../project-templates/project-template-run';

export const PARTIAL_PROJECT = 'Ce projet est une copie partielle : son contenu est incomplet, il ne peut pas servir de modèle.';

/** Lit la tâche et ce qui est rangé dessous, pour en tirer un modèle (lectures seulement). */
export async function readTaskTemplate(call: CopyCall, projectId: string, itemId: string): Promise<FromTaskResult> {
  const { detail, input } = await readProjectSource(call, projectId);
  const { project, method } = detail;
  if (project.copy) return { ok: false, message: PARTIAL_PROJECT };
  return taskTemplateFrom({ source: input, method: { key: project.methodKey, version: project.methodVersion, name: method.name }, calendar: await readTeamCalendar(call, projectId), profiles: await readOpenProfiles(call), rootId: itemId });
}

export interface TaskTarget {
  project: Project;
  method: ProjectDetail['method'];
  labels: LabelState['labels'];
  calendar: WorkCalendar;
}

/** Projet qui reçoit la tâche. */
export async function readTaskTarget(call: CopyCall, projectId: string): Promise<TaskTarget> {
  const [{ project, method }, { labels }, calendar] = await Promise.all([call('projects.get', { id: projectId }) as Promise<ProjectDetail>, call('label.get', { projectId }) as Promise<LabelState>, readTeamCalendar(call, projectId)]);
  return { project, method, labels, calendar };
}

/** Pourquoi cette personne ne peut pas créer tous les éléments du modèle dans ce projet ; `null` : elle le peut. */
export function targetRefusal({ project, method }: Pick<TaskTarget, 'project' | 'method'>, content: ProjectTemplateContent): string | null {
  if (!projectWritable(project)) return 'Ce projet ne se modifie pas.';
  const barred = method.definition.objectTypes.find((t) => content.items.some((i) => i.typeKey === t.key) && !hasItemRight(project, method.definition, t.key));
  return barred ? `Dans ce projet, vous ne pouvez pas créer : ${barred.label}.` : null;
}

/** Inscrit les profils à pourvoir, puis crée la tâche et ses sous-tâches. Avec `atomic` : tout, ou rien. `rootId` : l'élément du sommet, à ouvrir. */
export async function createTaskFromTemplate(call: CopyCall, target: TaskTarget, planned: Extract<FromTemplateResult, { ok: true }>, atomic?: Atomic<CopyCall>, profiles: readonly string[] = []): Promise<ProjectCopyResult & { rootId: string | null }> {
  const { project, method, labels } = target;
  const top = planned.plan.items.find((i) => i.parentSourceId === null)!.sourceId;
  let rootId: string | null = null;
  const onMade = (sourceId: string, made: Item): void => {
    if (sourceId === top) rootId = made.id;
  };
  const written = await copyInOneGo(call, async (c) => {
    for (const name of profiles) await c('people.ensureProfile', { name });
    return runProjectCopy(c, { name: project.name, methodKey: project.methodKey, methodVersion: project.methodVersion, types: method.definition.objectTypes, projectFields: [], into: { project, labels }, onMade }, planned.plan);
  }, atomic);
  return { ...written, rootId: written.complete ? rootId : null };
}
