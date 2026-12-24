/**
 * Service de « Ma journée » (D-562, D-563) : plan du jour, tâches personnelles, minuteur. Propre au poste et sans Journal, comme les notes
 * privées : ce qu'une personne prévoit pour elle-même n'est l'historique d'aucun projet. Rien ici ne modifie un élément.
 */
import type { DayEntry, DayKind, MyDay, OwnTask, PlannedItem, RunningTimer } from '../../../core/contracts/api/myday';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { dueDate, isClosedItem, isSetAside, type BoardMarks } from '../../../core/domain/work-due';
import { boardMarks } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';

interface TaskRow {
  id: string;
  title: string;
  due_on: string | null;
  high: number;
  done_at: string | null;
}
interface PlanRow {
  kind: DayKind;
  ref_id: string;
  day: string | null;
  minutes: number | null;
}
interface Target {
  kind: DayKind;
  id: string;
}
/** Projet actif d'un élément prévu, avec les repères de son tableau. */
interface Home {
  project: Project;
  def: MethodDefinition;
  marks: BoardMarks;
}
const DONE_KEPT = 50;
const GONE = 'Cette tâche n’existe plus. Rechargez la page.';

export class MyDayService {
  constructor(private readonly s: WorkspaceSession) {}

  get(): MyDay {
    const plan = this.s.db.all<PlanRow>('SELECT kind, ref_id, day, minutes FROM myday_plan ORDER BY position, ref_id');
    const minutesOf = new Map(plan.filter((r) => r.kind === 'own').map((r) => [r.ref_id, r.minutes]));
    const rows = [
      ...this.s.db.all<TaskRow>('SELECT * FROM myday_tasks WHERE done_at IS NULL ORDER BY due_on IS NULL, due_on, created_at, id'),
      ...this.s.db.all<TaskRow>('SELECT * FROM myday_tasks WHERE done_at IS NOT NULL ORDER BY done_at DESC, id LIMIT ?', DONE_KEPT),
    ];
    const known = new Set(rows.map((r) => r.id));
    const projects = new Map<string, Home | null>();
    const entries: DayEntry[] = [];
    for (const r of plan) {
      if (r.day === null) continue;
      const line = { kind: r.kind, id: r.ref_id, day: r.day, minutes: r.minutes };
      if (r.kind === 'own') {
        if (known.has(r.ref_id)) entries.push(line);
        continue;
      }
      const item = this.plannedItem(r.ref_id, projects);
      // Une carte archivée quitte le plan ; restaurée, elle y revient.
      const home = item && projects.get(item.projectId);
      if (item && home && (item.closed || !isSetAside(home.def, { id: r.ref_id, typeKey: item.typeKey }, home.marks))) entries.push({ ...line, item });
    }
    return { entries, tasks: rows.map((r) => this.task(r, minutesOf.get(r.id) ?? null)), timer: this.timer() };
  }

  addTask(p: { title: string; dueOn: string | null; high: boolean; minutes: number | null; day: string | null }): OwnTask {
    return this.s.tx(() => {
      const id = newId();
      const now = this.s.now();
      this.s.db.run('INSERT INTO myday_tasks (id, title, due_on, high, done_at, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?)', id, p.title, p.dueOn, p.high ? 1 : 0, now, now);
      if (p.day !== null || p.minutes !== null) this.put({ kind: 'own', id }, p.day, p.minutes);
      return this.ownTask(id);
    });
  }

  updateTask(p: { id: string; title?: string | undefined; dueOn?: string | null | undefined; high?: boolean | undefined }): OwnTask {
    return this.s.tx(() => {
      const before = this.ownTask(p.id);
      const next = { title: p.title ?? before.title, dueOn: p.dueOn === undefined ? before.dueOn : p.dueOn, high: p.high ?? before.high };
      this.s.db.run('UPDATE myday_tasks SET title = ?, due_on = ?, high = ?, updated_at = ? WHERE id = ?', next.title, next.dueOn, next.high ? 1 : 0, this.s.now(), p.id);
      return this.ownTask(p.id);
    });
  }

  setTaskDone(id: string, done: boolean): OwnTask {
    return this.s.tx(() => {
      const before = this.ownTask(id);
      if ((before.doneAt !== null) === done) return before;
      const now = this.s.now();
      this.s.db.run('UPDATE myday_tasks SET done_at = ?, updated_at = ? WHERE id = ?', done ? now : null, now, id);
      return this.ownTask(id);
    });
  }

  removeTask(id: string): OwnTask {
    return this.s.tx(() => {
      const task = this.ownTask(id);
      this.s.db.run('DELETE FROM myday_tasks WHERE id = ?', id);
      this.s.db.run("DELETE FROM myday_plan WHERE kind = 'own' AND ref_id = ?", id);
      return task;
    });
  }

  plan(day: string, targets: readonly Target[]): { planned: number } {
    return this.s.tx(() => {
      for (const t of targets) {
        this.exists(t);
        this.put(t, day);
      }
      return { planned: targets.length };
    });
  }

  unplan(t: Target): { removed: boolean } {
    return this.s.tx(() => {
      // La durée prévue reste : elle sert encore si la ligne revient.
      this.s.db.run('DELETE FROM myday_plan WHERE kind = ? AND ref_id = ? AND minutes IS NULL', t.kind, t.id);
      const kept = this.s.db.run('UPDATE myday_plan SET day = NULL WHERE kind = ? AND ref_id = ? AND day IS NOT NULL', t.kind, t.id);
      return { removed: kept.changes > 0 || !this.row(t) };
    });
  }

  order(targets: readonly Target[]): { moved: number } {
    return this.s.tx(() => {
      const keyOf = (t: Target) => `${t.kind} ${t.id}`;
      const rows = this.s.db.all<{ kind: DayKind; ref_id: string; position: number }>('SELECT kind, ref_id, position FROM myday_plan ORDER BY position, ref_id').map((r) => ({ kind: r.kind, id: r.ref_id }));
      const wanted = new Map(targets.map((t) => [keyOf(t), t]));
      // Les lignes nommées se partagent leurs propres places, dans l'ordre voulu ; les autres gardent la leur.
      const queue = [...wanted.values()].filter((t) => rows.some((r) => keyOf(r) === keyOf(t)));
      const moved = queue.length;
      const next = rows.map((r) => (wanted.has(keyOf(r)) ? queue.shift()! : r));
      next.forEach((r, i) => this.s.db.run('UPDATE myday_plan SET position = ? WHERE kind = ? AND ref_id = ?', i + 1, r.kind, r.id));
      return { moved };
    });
  }

  setMinutes(t: Target, minutes: number | null): { minutes: number | null } {
    return this.s.tx(() => {
      this.exists(t);
      const row = this.row(t);
      if (!row && minutes !== null) this.put(t, null, minutes);
      else if (row) this.s.db.run('UPDATE myday_plan SET minutes = ? WHERE kind = ? AND ref_id = ?', minutes, t.kind, t.id);
      return { minutes };
    });
  }

  startTimer(itemId: string): RunningTimer {
    return this.s.tx(() => {
      const running = this.timer();
      if (running?.itemId === itemId) return running;
      if (running) throw new PosError('CONFLICT', `Le minuteur tourne déjà pour « ${running.title} » (${running.ref}). Arrêtez-le d’abord.`);
      if (!this.plannedItem(itemId, new Map())) throw new PosError('NOT_FOUND', 'Cet élément n’est pas dans un projet actif : le minuteur ne peut pas démarrer.');
      this.s.db.run('DELETE FROM myday_timer');
      this.s.db.run('INSERT INTO myday_timer (id, item_id, started_at) VALUES (1, ?, ?)', itemId, this.s.now());
      return this.timer()!;
    });
  }

  clearTimer(itemId: string): { cleared: boolean } {
    return this.s.tx(() => ({ cleared: this.s.db.run('DELETE FROM myday_timer WHERE item_id = ?', itemId).changes > 0 }));
  }

  /* ---------------------------------------------------------------- lectures internes */

  private timer(): RunningTimer | null {
    const row = this.s.db.get<{ item_id: string; started_at: string; project_id: string; ref: string; title: string; deleted_at: string | null }>(
      'SELECT t.item_id, t.started_at, i.project_id, i.ref, i.title, i.deleted_at FROM myday_timer t JOIN items i ON i.id = t.item_id',
    );
    if (!row) return null;
    const project = this.s.projects.get(row.project_id);
    // Le projet d'abord : tant qu'il est arrêté, son élément ne se restaure pas.
    const blocked = project.deletedAt ? 'project-trashed' : project.status !== 'active' ? 'project-closed' : row.deleted_at !== null ? 'item-trashed' : null;
    return { itemId: row.item_id, projectId: row.project_id, projectName: project.name, ref: row.ref, title: row.title, startedAt: row.started_at, blocked };
  }

  private plannedItem(id: string, projects: Map<string, Home | null>): PlannedItem | null {
    const row = this.s.db.get<{ project_id: string; deleted_at: string | null }>('SELECT project_id, deleted_at FROM items WHERE id = ?', id);
    if (!row || row.deleted_at !== null) return null;
    if (!projects.has(row.project_id)) {
      const project = this.s.projects.get(row.project_id);
      projects.set(row.project_id, project.status === 'active' && !project.deletedAt ? { project, def: this.s.projects.methodOf(project), marks: boardMarks(this.s, project) } : null);
    }
    const home = projects.get(row.project_id);
    if (!home) return null;
    const item = this.s.items.get(id);
    return {
      projectId: home.project.id,
      projectName: home.project.name,
      projectCode: home.project.code ?? null,
      ref: item.ref,
      title: item.title,
      typeKey: item.typeKey,
      dueOn: dueDate(home.def, item),
      closed: isClosedItem(home.def, item, home.marks.done.has(id)),
    };
  }

  private row(t: Target): PlanRow | undefined {
    return this.s.db.get<PlanRow>('SELECT kind, ref_id, day, minutes FROM myday_plan WHERE kind = ? AND ref_id = ?', t.kind, t.id);
  }

  private exists(t: Target): void {
    if (t.kind === 'own') this.ownTask(t.id);
    else if (!this.plannedItem(t.id, new Map())) throw new PosError('NOT_FOUND', 'Cet élément n’est plus dans un projet actif : il ne peut pas entrer dans votre journée.');
  }

  /** Pose une ligne à la fin ; `minutes` absent : la durée connue reste. */
  private put(t: Target, day: string | null, minutes?: number | null): void {
    const last = this.s.db.get<{ n: number | null }>('SELECT MAX(position) AS n FROM myday_plan')?.n ?? 0;
    this.s.db.run(
      `INSERT INTO myday_plan (kind, ref_id, day, position, minutes) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (kind, ref_id) DO UPDATE SET day = excluded.day, position = excluded.position, minutes = COALESCE(excluded.minutes, minutes)`,
      t.kind,
      t.id,
      day,
      last + 1,
      minutes ?? null,
    );
  }

  private ownTask(id: string): OwnTask {
    const r = this.s.db.get<TaskRow>('SELECT * FROM myday_tasks WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', GONE);
    return this.task(r, this.row({ kind: 'own', id })?.minutes ?? null);
  }

  private task(r: TaskRow, minutes: number | null): OwnTask {
    return { id: r.id, title: r.title, dueOn: r.due_on, high: Number(r.high) === 1, minutes, doneAt: r.done_at };
  }
}
