/**
 * Lecture des tâches de tous les projets actifs (D-614). Chaque projet est gardé en mémoire : après une écriture, seul le projet touché est
 * relu. Un projet qui ne se lit pas est compté à part et n'empêche pas les autres. Les droits d'équipe viennent de `projects.list`.
 */
import { useEffect, useState } from 'react';
import type { Item, ProjectSummary } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { columnOfTask, taskDue, taskPerson, tasksOf, typesShown, type CommonColumn, type CommonView } from '../../../core/domain/all-tasks';
import { hiddenIds } from '../../../core/domain/board-archive';
import { cardHasDoneBox } from '../../../core/domain/board-done';
import { computeCockpit } from '../../../core/domain/cockpit';
import { toIsoDate } from '../../../core/domain/dates';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { withProjectBoards } from '../../../core/domain/project-boards';
import { call, onAppEvent } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { ProjectCache } from '../../api/project-cache';

export interface Task {
  item: Item;
  column: CommonColumn;
  person: string | null;
  due: string | null;
  /** Échéance passée, tâche ouverte. */
  late: boolean;
  /** Mot du statut qui bloque. */
  blocked: string | null;
}

export interface ProjectTasks {
  project: ProjectSummary;
  def: MethodDefinition;
  /** Éléments montrés par l'un des trois affichages, puis par le seul affichage ouvert (`forView`). */
  tasks: Task[];
  /** Tous les éléments du projet : une date déplacée regarde aussi les suivantes. */
  items: Item[];
}

/** Ce que montre un affichage : les seuls types qu'il connaît dans chaque projet. */
export function forView(projects: readonly ProjectTasks[], view: CommonView): ProjectTasks[] {
  return projects.map((p) => {
    const types = typesShown(p.def, view);
    return { ...p, tasks: p.tasks.filter((t) => types.has(t.item.typeKey)) };
  });
}

export interface AllTasks {
  projects: ProjectTasks[];
  failed: string[];
}

async function readProject(projectId: string): Promise<Omit<ProjectTasks, 'project'>> {
  const [detail, items] = await Promise.all([call('projects.get', { id: projectId }), call('items.list', { projectId })]);
  // D-606 : avec les tableaux ajoutés au projet, pour l'archive et la case « Terminé ».
  const def = withProjectBoards(detail.method.definition, detail.boards);
  const today = toIsoDate(new Date());
  const archive = def.views.some((v) => v.kind === 'kanban') ? await call('board.getArchive', { projectId }) : null;
  const kept = tasksOf(def, items, archive ? hiddenIds(archive.cards, archive.columns) : new Set(), new Set([...typesShown(def, 'calendar'), ...typesShown(def, 'timeline')]));
  const actions = typesShown(def, 'kanban');
  const boxed = kept.some((i) => cardHasDoneBox(def, i.typeKey));
  const doneIds = new Set(boxed ? (await call('board.getDone', { projectId })).done.map((r) => r.itemId) : []);
  const late = new Set(computeCockpit(def, items, today).overdue.map((e) => e.id));
  const tasks = kept.flatMap((item): Task[] => {
    const column = columnOfTask(def, item, doneIds);
    if (!column) return [];
    const due = taskDue(def, item);
    return [
      {
        item,
        column,
        person: taskPerson(def, item),
        due,
        late: late.has(item.id) || (column === 'none' && actions.has(item.typeKey) && due !== null && due < today),
        blocked: column === 'blocked' ? (findState(findWorkflow(def, item.typeKey), item.state)?.label ?? null) : null,
      },
    ];
  });
  return { def, tasks, items };
}

export function useAllTasks(): QueryState<AllTasks> {
  const [cache] = useState(() => new ProjectCache<Omit<ProjectTasks, 'project'>>());
  // Inscrit avant `useQuery`, et à part : même après une lecture en échec, un changement périme ce qui était gardé.
  useEffect(() => onAppEvent('data.changed', (notices) => cache.changed(notices)), [cache]);
  const q = useQuery(async () => {
    const list = (await call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
    const failed: string[] = [];
    const read = await Promise.all(
      list.map(async (project): Promise<ProjectTasks | null> => {
        try {
          // Le projet et ses droits d'équipe viennent toujours de la liste, relue à chaque fois.
          return { ...(await cache.get(project.id, () => readProject(project.id))), project };
        } catch {
          failed.push(project.name);
          return null;
        }
      }),
    );
    return { projects: read.filter((p) => p !== null).sort((a, b) => a.project.name.localeCompare(b.project.name, 'fr')), failed };
  }, []);
  // Le jour a changé : les retards se recalculent.
  const { reload } = q;
  useEffect(() => {
    let day = toIsoDate(new Date());
    const timer = setInterval(() => {
      const now = toIsoDate(new Date());
      if (now === day) return;
      day = now;
      cache.forgetAll();
      reload();
    }, 60_000);
    return () => clearInterval(timer);
  }, [cache, reload]);
  return q;
}
