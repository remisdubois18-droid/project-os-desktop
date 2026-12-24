/** Tâches datées des autres projets en cours, pour le plan de l'équipe (D-558) : lues seulement quand la personne les demande. */
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { assigneeOf } from '../../../../core/reminders/compute';
import { call } from '../../../api/client';

export interface OtherTask {
  id: string;
  title: string;
  project: string;
  person: string;
  start: string;
  end: string;
}

export async function readOtherTasks(projectId: string): Promise<OtherTask[]> {
  const projects = (await call('projects.list', { status: ['active'] })).filter((p) => p.id !== projectId && p.handedBack === undefined);
  const lists = await Promise.all(
    projects.map(async (p) => {
      const [detail, items] = await Promise.all([call('projects.get', { id: p.id }), call('items.list', { projectId: p.id })]);
      const def = detail.method.definition;
      // Un parent résume ses sous-éléments : le compter en plus d'eux doublerait la charge.
      const parents = new Set(items.map((i) => i.parentId).filter(Boolean));
      return items.flatMap((i): OtherTask[] => {
        if (parents.has(i.id)) return [];
        const person = assigneeOf(def, i);
        const span = planningSpan(def, i);
        const category = stateCategory(def, i.typeKey, i.state);
        if (!person || !span || category === 'done' || category === 'cancelled' || findType(def, i.typeKey)?.roles?.due === undefined) return [];
        return [{ id: i.id, title: i.title, project: p.name, person, ...span }];
      });
    }),
  );
  return lists.flat();
}
