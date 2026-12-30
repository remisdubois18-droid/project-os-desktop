/**
 * Service de « Ma journée » (D-562, D-563) : plan du jour, tâches personnelles, minuteur. Propre au poste et sans Journal, comme les notes
 * privées : ce qu'une personne prévoit pour elle-même n'est l'historique d'aucun projet. Rien ici ne modifie un élément.
 */
import type { ApiParsedParams } from '../../../core/contracts/api';
import { FOLLOWS_MAX, type DayEntry, type DayKind, type DayPlace, type FollowedItem, type MyDay, type OwnTask, type PlannedItem, type RunningTimer } from '../../../core/contracts/api/myday';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { PosError } from '../../../core/contracts/errors';
import { advanceDates, readRule, type RepeatRule } from '../../../core/domain/automation-dates';
import { newId } from '../../../core/domain/ids';
import { dueDate, isClosedItem, isSetAside, type BoardMarks } from '../../../core/domain/work-due';
import { boardMarks } from '../../workspace/board-marks';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { dayPage } from '../../util/phone-pages/day-page';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { idMark } from '../team/changes/register';
import { teamHere } from '../team/rights/port';

interface TaskRow {
  id: string;
  title: string;
  due_on: string | null;
  high: number;
  done_at: string | null;
  updated_at: string;
  created_at: string;
  repeat_rule: string | null;
  next_id: string | null;
}
interface PlanRow {
  kind: DayKind;
  ref_id: string;
  day: string | null;
  minutes: number | null;
  start_time: string | null;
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

function repeatable(repeat: RepeatRule | null, dueOn: string | null): RepeatRule | null {
  if (repeat && dueOn === null) throw new PosError('VALIDATION', 'Une tâche qui se répète a besoin d’une échéance : c’est elle qui donne la suivante.');
  return repeat;
}
/** Règle gardée en base ; illisible, la tâche reste une tâche ordinaire. */
function readStored(json: string | null): RepeatRule | null {
  if (json === null) return null;
  try {
    const r = JSON.parse(json) as Partial<RepeatRule>;
    return readRule(r.unit, r.every, r.anchorDay);
  } catch {
    return null;
  }
}

export class MyDayService {
  constructor(private readonly s: WorkspaceSession) {}

  get(): MyDay {
    const plan = this.s.db.all<PlanRow>('SELECT kind, ref_id, day, minutes, start_time FROM myday_plan ORDER BY position, ref_id');
    const placeOf = new Map(plan.filter((r) => r.kind === 'own').map((r) => [r.ref_id, r]));
    const rows = [
      ...this.s.db.all<TaskRow>('SELECT * FROM myday_tasks WHERE done_at IS NULL ORDER BY due_on IS NULL, due_on, created_at, id'),
      ...this.s.db.all<TaskRow>('SELECT * FROM myday_tasks WHERE done_at IS NOT NULL ORDER BY done_at DESC, id LIMIT ?', DONE_KEPT),
    ];
    const known = new Set(rows.map((r) => r.id));
    const projects = new Map<string, Home | null>();
    const entries: DayEntry[] = [];
    for (const r of plan) {
      if (r.day === null) continue;
      const line = { kind: r.kind, id: r.ref_id, day: r.day, minutes: r.minutes, start: r.start_time };
      if (r.kind === 'own') {
        if (known.has(r.ref_id)) entries.push(line);
        continue;
      }
      const item = this.plannedItem(r.ref_id, projects);
      // Une carte archivée quitte le plan ; restaurée, elle y revient.
      const home = item && projects.get(item.projectId);
      if (item && home && (item.closed || !isSetAside(home.def, { id: r.ref_id, typeKey: item.typeKey }, home.marks))) entries.push({ ...line, item });
    }
    return { entries, tasks: rows.map((r) => this.task(r, placeOf.get(r.id))), timer: this.timer(), follows: this.follows(projects) };
  }

  addTask(p: { title: string; dueOn: string | null; high: boolean; minutes: number | null; day: string | null; start?: string | null | undefined; repeat?: RepeatRule | null | undefined }): OwnTask {
    return this.s.tx(() => {
      const id = this.insert({ ...p, repeat: repeatable(p.repeat ?? null, p.dueOn) });
      if (p.day !== null || p.minutes !== null || p.start) this.put({ kind: 'own', id }, p.day, p.minutes, p.start);
      return this.ownTask(id);
    });
  }

  updateTask(p: { id: string; title?: string | undefined; dueOn?: string | null | undefined; high?: boolean | undefined; repeat?: RepeatRule | null | undefined }): OwnTask {
    return this.s.tx(() => {
      const before = this.ownTask(p.id);
      const next = { title: p.title ?? before.title, dueOn: p.dueOn === undefined ? before.dueOn : p.dueOn, high: p.high ?? before.high };
      const repeat = repeatable(p.repeat === undefined ? before.repeat : p.repeat, next.dueOn);
      this.s.db.run('UPDATE myday_tasks SET title = ?, due_on = ?, high = ?, repeat_rule = ?, updated_at = ? WHERE id = ?', next.title, next.dueOn, next.high ? 1 : 0, repeat && JSON.stringify(repeat), this.s.now(), p.id);
      return this.ownTask(p.id);
    });
  }

  setTaskDone(id: string, done: boolean): OwnTask {
    return this.s.tx(() => {
      const before = this.ownTask(id);
      if ((before.doneAt !== null) === done) return before;
      const now = this.s.now();
      this.s.db.run('UPDATE myday_tasks SET done_at = ?, updated_at = ? WHERE id = ?', done ? now : null, now, id);
      if (done) this.createNext(before);
      else this.takeNextBack(id);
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
      // La durée prévue reste : elle sert encore si la ligne revient. L'heure était celle de ce jour : elle part. Déjà donnée à la tâche
      // suivante, elle reste : `takeNextBack` compare les deux.
      const isGiven = t.kind === 'own' && this.s.db.get('SELECT 1 AS x FROM myday_tasks WHERE id = ? AND next_id IS NOT NULL', t.id) ? 1 : 0;
      this.s.db.run('DELETE FROM myday_plan WHERE kind = ? AND ref_id = ? AND minutes IS NULL AND (start_time IS NULL OR ? = 0)', t.kind, t.id, isGiven);
      const kept = this.s.db.run('UPDATE myday_plan SET day = NULL, start_time = CASE WHEN ? = 1 THEN start_time END WHERE kind = ? AND ref_id = ? AND day IS NOT NULL', isGiven, t.kind, t.id);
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

  setMinutes(t: Target, minutes: number | null): { minutes: number | null; was: number | null } {
    return this.s.tx(() => {
      this.exists(t);
      const row = this.row(t);
      if (!row && minutes !== null) this.put(t, null, minutes);
      else if (row) this.s.db.run('UPDATE myday_plan SET minutes = ? WHERE kind = ? AND ref_id = ?', minutes, t.kind, t.id);
      return { minutes, was: row?.minutes ?? null };
    });
  }

  setTime(p: Target & { day: string | null; start: string | null; minutes?: number | null | undefined; from?: DayPlace | undefined }): { now: DayPlace; was: DayPlace } {
    return this.s.tx(() => {
      const t = { kind: p.kind, id: p.id };
      this.exists(t);
      const row = this.row(t);
      const was: DayPlace = { day: row?.day ?? null, start: row?.start_time ?? null, minutes: row?.minutes ?? null };
      if (p.from && (p.from.day !== was.day || p.from.start !== was.start || p.from.minutes !== was.minutes)) throw new PosError('CONFLICT', 'Cette ligne a changé depuis dans votre plan : rien n’est modifié.');
      const now: DayPlace = { day: p.day, start: p.start, minutes: p.minutes === undefined ? was.minutes : p.minutes };
      // Une ligne déjà au plan garde sa place dans la liste.
      if (!row) this.put(t, now.day, now.minutes, now.start);
      else if (now.day === null && now.start === null && now.minutes === null) this.s.db.run('DELETE FROM myday_plan WHERE kind = ? AND ref_id = ?', t.kind, t.id);
      else this.s.db.run('UPDATE myday_plan SET day = ?, start_time = ?, minutes = ? WHERE kind = ? AND ref_id = ?', now.day, now.start, now.minutes, t.kind, t.id);
      return { now, was };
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

  /** Suit ou ne suit plus une fiche. Ce qui s'y est fait jusqu'ici est connu : seule la suite compte. */
  follow(itemId: string, on: boolean): { following: boolean; was: boolean } {
    return this.s.tx(() => {
      const was = this.s.db.get('SELECT 1 AS x FROM myday_follows WHERE item_id = ?', itemId) !== undefined;
      if (!on) this.s.db.run('DELETE FROM myday_follows WHERE item_id = ?', itemId);
      else {
        if (!this.plannedItem(itemId, new Map())) throw new PosError('NOT_FOUND', 'Cet élément n’est pas dans un projet actif : il ne peut pas être suivi.');
        // Une fiche à la corbeille ou d'un projet clôturé ne se montre pas : elle ne prend pas de place.
        const projects = new Map<string, Home | null>();
        const others = this.s.db.all<{ item_id: string }>('SELECT item_id FROM myday_follows WHERE item_id <> ?', itemId);
        if (others.length >= FOLLOWS_MAX && others.filter((o) => this.plannedItem(o.item_id, projects)).length >= FOLLOWS_MAX) throw new PosError('VALIDATION', `Vous suivez déjà ${FOLLOWS_MAX} fiches : arrêtez d’en suivre une d’abord.`);
        this.s.db.run('INSERT INTO myday_follows (item_id, created_at, seen_seq) VALUES (?, ?, ?) ON CONFLICT (item_id) DO NOTHING', itemId, this.s.now(), this.lastSeq());
      }
      return { following: on, was };
    });
  }

  /** Page à emporter (D-1130). L'écran donne les textes ; le HTML est écrit ici. */
  exportPage(p: ApiParsedParams<'myday.exportPage'>): { path: string; replaced: boolean } {
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'La page', example: 'C:\\Users\\vous\\Documents\\ma-journee.html', extension: '.html' });
    const { path, replaced } = writeExportFile(target, dayPage(p.page), 'La page n’a pas pu être écrite à cet emplacement.');
    return { path, replaced };
  }

  seen(itemId: string): { seen: boolean } {
    return this.s.tx(() => ({ seen: this.s.db.run('UPDATE myday_follows SET seen_seq = ? WHERE item_id = ? AND seen_seq < ?', this.lastSeq(), itemId, this.lastSeq()).changes > 0 }));
  }

  /* ---------------------------------------------------------------- répétition */

  private insert(t: { title: string; dueOn: string | null; high: boolean; repeat: RepeatRule | null }): string {
    const id = newId();
    const now = this.s.now();
    this.s.db.run(
      'INSERT INTO myday_tasks (id, title, due_on, high, done_at, created_at, updated_at, repeat_rule) VALUES (?, ?, ?, ?, NULL, ?, ?, ?)',
      id, t.title, t.dueOn, t.high ? 1 : 0, now, now, t.repeat && JSON.stringify(t.repeat),
    );
    return id;
  }

  /** Terminer une tâche qui se répète crée la suivante, à la première date à venir ; une seule fois par tâche. */
  private createNext(t: OwnTask): void {
    if (!t.repeat || this.s.db.get<{ next_id: string | null }>('SELECT next_id FROM myday_tasks WHERE id = ?', t.id)?.next_id) return;
    const next = advanceDates(t.repeat, t.dueOn, null, this.s.today());
    if (!next) return;
    const id = this.insert({ title: t.title, dueOn: next.due, high: t.high, repeat: t.repeat });
    // Durée et heure valent aussi pour la suivante : « tous les lundis à 9 h ».
    if (t.minutes !== null || t.start !== null) this.put({ kind: 'own', id }, null, t.minutes, t.start);
    this.s.db.run('UPDATE myday_tasks SET next_id = ? WHERE id = ?', id, t.id);
  }

  /** Revenir sur « terminé » retire la suivante, sauf si la personne y a touché : elle reste alors, sans en créer une autre. */
  private takeNextBack(id: string): void {
    const next = this.s.db.get<TaskRow & { day: string | null; minutes: number | null; start_time: string | null }>(
      "SELECT n.*, p.day, p.minutes, p.start_time FROM myday_tasks t JOIN myday_tasks n ON n.id = t.next_id LEFT JOIN myday_plan p ON p.kind = 'own' AND p.ref_id = n.id WHERE t.id = ?",
      id,
    );
    if (next) {
      const { minutes, start } = this.ownTask(id);
      if (next.done_at !== null || next.updated_at !== next.created_at || next.day !== null || (next.minutes ?? null) !== minutes || (next.start_time ?? null) !== start) return;
      this.removeTask(next.id);
    }
    // Suivante retirée ici, ou déjà supprimée par la personne : la tâche pourra de nouveau en créer une.
    this.s.db.run('UPDATE myday_tasks SET next_id = NULL WHERE id = ?', id);
  }

  /* ---------------------------------------------------------------- lectures internes */

  private lastSeq(): number {
    return Number(this.s.db.get<{ n: number | null }>('SELECT MAX(seq) AS n FROM events')?.n ?? 0);
  }

  /** Un élément mis à la corbeille ou d'un projet qui n'est plus actif ne se montre pas ; il revient avec lui. */
  private follows(projects: Map<string, Home | null>): FollowedItem[] {
    const rows = this.s.db.all<{ item_id: string; seen_seq: number }>('SELECT item_id, seen_seq FROM myday_follows ORDER BY created_at, item_id');
    if (rows.length === 0) return [];
    // Ses propres gestes ne sont jamais des nouvelles, même faits sur un autre de ses ordinateurs (D-540).
    const team = teamHere(this.s);
    const own = team ? team.state.listDevices().filter(({ device }) => device.memberId === team.memberId).map(({ device }) => idMark(device.id)) : [];
    const found = rows.flatMap((r) => {
      const item = this.plannedItem(r.item_id, projects);
      if (!item) return [];
      const events = this.s.db
        .all<{ id: string; at: string; actor_id: string | null; actor_name: string | null; seq: number }>(`SELECT id, at, actor_id, actor_name, seq FROM events WHERE entity_id = ? AND seq > ? AND ${liveEvent(this.s.db, 'events')} ORDER BY seq DESC LIMIT 500`, r.item_id, r.seen_seq)
        .filter((e) => e.actor_id !== this.s.actor.id && !own.some((mark) => e.id.endsWith(mark)));
      const last = events[0];
      return [{ item: { ...item, id: r.item_id, news: last ? { count: events.length, at: last.at, by: last.actor_name } : null }, seq: last ? Number(last.seq) : 0 }];
    });
    return found.sort((a, b) => b.seq - a.seq).map((f) => f.item);
  }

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
    return this.s.db.get<PlanRow>('SELECT kind, ref_id, day, minutes, start_time FROM myday_plan WHERE kind = ? AND ref_id = ?', t.kind, t.id);
  }

  private exists(t: Target): void {
    if (t.kind === 'own') this.ownTask(t.id);
    else if (!this.plannedItem(t.id, new Map())) throw new PosError('NOT_FOUND', 'Cet élément n’est plus dans un projet actif : il ne peut pas entrer dans votre journée.');
  }

  /** Pose une ligne à la fin ; `minutes` ou `start` absent : la durée et l'heure connues restent. L'heure suit donc la ligne d'un jour à l'autre (D-1391). */
  private put(t: Target, day: string | null, minutes?: number | null, start?: string | null): void {
    const last = this.s.db.get<{ n: number | null }>('SELECT MAX(position) AS n FROM myday_plan')?.n ?? 0;
    this.s.db.run(
      `INSERT INTO myday_plan (kind, ref_id, day, position, minutes, start_time) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (kind, ref_id) DO UPDATE SET day = excluded.day, position = excluded.position, minutes = COALESCE(excluded.minutes, minutes), start_time = COALESCE(excluded.start_time, start_time)`,
      t.kind,
      t.id,
      day,
      last + 1,
      minutes ?? null,
      start ?? null,
    );
  }

  private ownTask(id: string): OwnTask {
    const r = this.s.db.get<TaskRow>('SELECT * FROM myday_tasks WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', GONE);
    return this.task(r, this.row({ kind: 'own', id }));
  }

  private task(r: TaskRow, place: PlanRow | undefined): OwnTask {
    return { id: r.id, title: r.title, dueOn: r.due_on, high: Number(r.high) === 1, minutes: place?.minutes ?? null, start: place?.start_time ?? null, repeat: readStored(r.repeat_rule), doneAt: r.done_at };
  }
}
