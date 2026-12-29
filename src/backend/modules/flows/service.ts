/**
 * Service du module « flows » (D-603).
 *
 * - Un automatisme agit dans la transaction du geste, dans un sous-`tx` : s'il échoue, tout ce qu'il a commencé est annulé, le geste de la
 *   personne reste, et l'échec est écrit dans l'historique des exécutions et au Journal.
 * - Ce que fait un automatisme n'en réveille aucun autre (`running`) : pas de boucle possible. Celui qui crée n'agit pas non plus sur ce qui vient de
 *   lui (`comesFrom`) : la vérification qu'il a créée n'en demande pas une autre quand la personne la termine.
 * - Annuler un geste défait ce qu'il avait réveillé (`undo.ts`) ; l'annulation n'en réveille aucun.
 * - Projet partagé : un geste réveille les automatismes sur l'ordinateur où il est fait, jamais à l'arrivée d'un lot ; échéances et heures fixes, par
 *   un seul ordinateur (`device`). Un automatisme n'écrit que ce que la personne peut écrire : sinon l'équipe refuserait tout son geste.
 * - À heure fixe (D-705) : seul le dernier moment venu compte. Un échec n'est pas retenté avant le suivant ; arrêté par le plafond, il reprend.
 * - Plafond de `FLOW_CAP` exécutions par heure et par projet ; pause du projet commune aux autres automatisations (`automation_settings`).
 */
import type { ApiParsedParams } from '../../../core/contracts/api';
import { FLOWS_PER_PROJECT_MAX, FlowSpecSchema, type FlowAction, type FlowDuty, type FlowRecord, type FlowRun, type FlowSpec, type FlowsState, type FlowTrial, type FlowTrigger } from '../../../core/contracts/api/flows';
import type { FieldValues, Item, Project } from '../../../core/contracts/entities';
import { neutralizeBraces } from '../../../core/communications';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { COMMENT_TEXT_MAX } from '../../../core/domain/card-notes';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { addDays, formatDateFr } from '../../../core/domain/dates';
import { actionsOf, actsOnce, conditionHolds, dueOf, dueReached, fillText, FLOW_CAP, flowProblem, flowSentence, isTimed, NO_ITEM, subItemsDone, type StoppedFlows, type SubItem } from '../../../core/domain/flows';
import { lastTime, localMinute, nextTime } from '../../../core/domain/flow-times';
import { newId } from '../../../core/domain/ids';
import { findType, findWorkflow, roleField, stateCategory } from '../../../core/domain/method-model';
import { hasItemRight, hasTeamRight, itemRightNote, teamRightNote, writesSomething } from '../../../core/domain/project-writable';
import { cutText } from '../../../core/domain/text';
import { dueField, isClosedItem, isSetAside, dueOr } from '../../../core/domain/work-due';
import { sameName } from '../../../core/domain/workcal-resolve';
import { workdayFrom } from '../../../core/domain/workdays';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, settlePersonName, type PeopleRegistry, type PersonNameHolder, type ProjectFilter } from '../../../core/people/fields';
import { NO_TEAM_PLACES, placeInCharge, TEAM_PLACES_SERVICE, type TeamPlace, type TeamPlaces, type TeamPlacesOf } from '../../../core/team/places';
import { localDay } from '../../../core/reminders/personal';
import { assigneeOf } from '../../../core/reminders/work';
import { boardMarks, isMarkedDone } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';
import type { UndoTarget } from '../types';
import { readCalendarOf } from '../workcal/read';
import { tryFlow, type Heard } from './trial';
import { changedKeys, FlowMemory, pickFields, revert, STATE_KEY, type Effect, type Fired } from './undo';

interface FlowRow {
  id: string;
  project_id: string;
  name: string;
  spec: string;
  enabled: number;
  /** Rien d'avant n'est rattrapé : un jour, ou un moment (AAAA-MM-JJTHH:MM) pour une heure fixe. */
  since: string;
  rev: number;
  updated_at: string;
  removed_at: string | null;
  /** Ordinateur de l'équipe qui se charge des échéances et des heures fixes : celui du dernier réglage. */
  device: string | null;
}
/** Automatisme lu, prêt à agir. */
interface Ready {
  row: FlowRow;
  spec: FlowSpec;
}

/** Bilan d'une vérification ; `next` : prochain moment programmé. */
type DueCount = { done: number; failed: number; waiting: boolean; next?: string };
/** Un geste compté ; refusé à la validation, c'est un échec, et les suivants sont traités quand même. */
function counted(count: DueCount, act: () => FlowRun['status'] | 'skipped'): FlowRun['status'] | 'skipped' {
  let status: FlowRun['status'] | 'skipped';
  try {
    status = act();
  } catch {
    status = 'failed';
  }
  if (status === 'done' || status === 'failed') count[status] += 1;
  return status;
}

/** Élément visé : assez pour en écrire la trace, même s'il est illisible. */
type Target = Pick<Item, 'id' | 'ref' | 'projectId'>;

/** Un import, une synchronisation ou son annulation reprend un travail déjà fait ailleurs : il ne réveille aucun automatisme. */
const REPRISE = /^(imports|connectors)\./;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Moments programmés gardés par automatisme. */
const TIMES_KEPT = 20;
const RUNS_LISTED = 50;
/** Exécutions gardées par projet : bien au-delà du plafond de l'heure. */
const RUNS_KEPT = 1000;
const TITLE_MAX = 200;
const RETRY_DAYS = 7;
const UNKNOWN = 'Cet automatisme n’existe plus dans ce projet.';
/** Dits dans « Ce qui s'est passé » quand l'automatisme a un « sinon ». */
const THEN_PLAYED = 'Conditions remplies : « Alors » a joué.';
const OTHERWISE_PLAYED = 'Conditions non remplies : « Sinon » a joué.';
const UNEXPECTED = 'Une erreur inattendue l’a arrêté.';

export class FlowService {
  readonly memory: FlowMemory;
  constructor(private readonly s: WorkspaceSession) {
    this.memory = new FlowMemory(s);
  }

  /** Vrai pendant qu'un automatisme agit, ou est défait : ses propres écritures n'en réveillent aucun. */
  private running = false;
  /** Geste d'une personne en cours : l'élément, si elle change son statut, et ce que cela a réveillé. `null` : une échéance. */
  private cause: { item: string; state: boolean; fired: Fired[] } | null = null;

  /* ------------------------------------------------------------------ Réglage */

  list(projectId: string): FlowsState {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const places = this.places(projectId);
    const runs = this.s.db.all<{ id: string; flow: string; flow_name: string; item: string; status: FlowRun['status']; detail: string; at: string; ref: string | null; title: string | null }>(
      'SELECT r.*, i.ref, i.title FROM flow_runs r LEFT JOIN items i ON i.id = r.item WHERE r.project_id = ? ORDER BY r.at DESC, r.id DESC LIMIT ?',
      projectId, RUNS_LISTED,
    );
    // Une exécution pour tout le projet n'a pas d'élément : elle est dans `flow_times`.
    const whole = this.s.db.all<{ flow: string; at: string; flow_name: string; status: 'done' | 'failed'; detail: string; ran_at: string }>(
      "SELECT * FROM flow_times WHERE project_id = ? AND status <> 'items' ORDER BY ran_at DESC, flow LIMIT ?",
      projectId, RUNS_LISTED,
    );
    return {
      projectId,
      paused: this.paused(projectId),
      usedInHour: this.used(projectId),
      capPerHour: FLOW_CAP,
      flows: this.rows(projectId).map((r) => this.view(r, def, places)),
      runs: [
        ...runs.map((r) => ({ id: r.id, flowId: r.flow, flowName: r.flow_name, itemId: r.item, itemRef: r.ref ?? '', itemTitle: r.title ?? '', status: r.status, detail: r.detail, at: r.at })),
        ...whole.map((r) => ({ id: `${r.flow} ${r.at}`, flowId: r.flow, flowName: r.flow_name, itemId: null, itemRef: '', itemTitle: '', status: r.status, detail: r.detail, at: r.ran_at })),
      ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, RUNS_LISTED),
    };
  }

  save(p: ApiParsedParams<'flow.save'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const settled = withNames(p.spec, (name) => settleName(this.s, name));
      const problem = flowProblem(settled, this.s.projects.methodOf(project));
      if (problem) throw new PosError('VALIDATION', problem, [{ path: 'spec', message: problem }]);
      const now = this.s.now();
      const who = this.s.actor.name;
      const spec = JSON.stringify(settled);
      let id = p.id;
      if (id === undefined) {
        const { n, last } = this.s.db.get<{ n: number; last: number | null }>('SELECT COUNT(*) AS n, MAX(position) AS last FROM flows WHERE project_id = ? AND removed_at IS NULL', project.id)!;
        if (n >= FLOWS_PER_PROJECT_MAX) throw new PosError('VALIDATION', `Un projet a ${FLOWS_PER_PROJECT_MAX} automatismes au plus : supprimez-en un.`);
        id = this.s.newEntityId();
        this.s.db.run(
          'INSERT INTO flows (id, project_id, name, spec, enabled, position, since, rev, created_at, created_by, updated_at, updated_by, device) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)',
          id, project.id, p.name, spec, p.enabled === false ? 0 : 1, (last ?? 0) + 1, this.since(settled), now, who, now, who, this.device(project.id),
        );
      } else {
        const row = this.expect(project.id, id, p.rev);
        const { rearmed, fresh } = restarts(readSpec(row.spec), settled);
        if (rearmed) this.s.db.run('DELETE FROM flow_due WHERE flow = ?', id);
        this.s.db.run(
          'UPDATE flows SET name = ?, spec = ?, enabled = ?, since = ?, rev = rev + 1, updated_at = ?, updated_by = ?, device = ? WHERE id = ?',
          p.name, spec, p.enabled === undefined ? row.enabled : p.enabled ? 1 : 0, fresh ? this.since(settled) : row.since, now, who, rearmed ? this.device(project.id) : row.device, id,
        );
      }
      this.record(project.id, id, 'flows.saved', 'Automatisme réglé', p.name);
      return this.list(project.id);
    });
  }

  setEnabled(p: ApiParsedParams<'flow.setEnabled'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const row = this.expect(project.id, p.id, p.rev);
      // Remis en service : il ne rattrape ni les échéances ni les heures passées pendant son arrêt.
      this.s.db.run('UPDATE flows SET enabled = ?, since = ?, rev = rev + 1, updated_at = ?, updated_by = ?, device = ? WHERE id = ?', p.enabled ? 1 : 0, p.enabled && !row.enabled ? this.since(readSpec(row.spec)) : row.since, this.s.now(), this.s.actor.name, p.enabled ? this.device(project.id) : row.device, row.id);
      this.record(project.id, row.id, p.enabled ? 'flows.enabled' : 'flows.disabled', p.enabled ? 'Automatisme activé' : 'Automatisme désactivé', row.name);
      return this.list(project.id);
    });
  }

  remove(p: ApiParsedParams<'flow.remove'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const row = this.expect(project.id, p.id, p.rev);
      // Retiré, il reste une heure récupérable ; les plus anciens sont effacés au passage.
      const old = [project.id, this.hourAgo()];
      for (const table of ['flow_due', 'flow_times']) this.s.db.run(`DELETE FROM ${table} WHERE flow IN (SELECT id FROM flows WHERE project_id = ? AND removed_at < ?)`, ...old);
      this.s.db.run('DELETE FROM flows WHERE project_id = ? AND removed_at < ?', ...old);
      this.s.db.run('UPDATE flows SET removed_at = ?, rev = rev + 1 WHERE id = ?', this.s.now(), row.id);
      this.record(project.id, row.id, 'flows.removed', 'Automatisme supprimé', row.name);
      return this.list(project.id);
    });
  }

  /** Sans rejuger la méthode : un automatisme « à corriger » revient tel quel. */
  restore(p: ApiParsedParams<'flow.restore'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const row = this.s.db.get<FlowRow>('SELECT * FROM flows WHERE id = ? AND project_id = ? AND removed_at IS NOT NULL', p.id, project.id);
      if (!row) throw new PosError('NOT_FOUND', 'Cet automatisme n’est plus récupérable.');
      this.s.db.run('UPDATE flows SET removed_at = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, row.id);
      this.record(project.id, row.id, 'flows.restored', 'Automatisme remis', row.name);
      return this.list(project.id);
    });
  }

  /** Cet ordinateur se charge des échéances et des heures fixes, à la place d'un collègue absent par exemple. Celles déjà traitées ne se refont pas. */
  takeOver(p: ApiParsedParams<'flow.takeOver'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const row = this.expect(project.id, p.id, p.rev);
      const spec = readSpec(row.spec);
      const teamRights = this.s.teamRightsOf?.(this.s, project.id);
      const def = this.s.projects.methodOf(project);
      const refusal = teamRights && spec && [...typesWritten(spec).map((t) => itemRightNote({ teamRights }, def, t)), writesMessage(spec) ? teamRightNote({ teamRights }, 'pilotage') : null].find(Boolean);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      this.s.db.run('UPDATE flows SET device = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.device(project.id), this.s.now(), this.s.actor.name, row.id);
      this.record(project.id, row.id, 'flows.saved', spec?.when.kind === 'schedule' ? 'Automatisme à heure fixe lancé par un autre ordinateur' : 'Échéances de l’automatisme vérifiées par un autre ordinateur', row.name);
      return this.list(project.id);
    });
  }

  /**
   * Essai (D-980) : ce que ferait cet automatisme, sans rien garder. Mêmes contrôles qu'à l'enregistrement et mêmes gestes qu'en vrai, tous annulés.
   */
  preview(p: ApiParsedParams<'flow.preview'>): FlowTrial {
    const project = this.writable(p.projectId);
    const def = this.s.projects.methodOf(project);
    const spec = withNames(p.spec, (name) => settleName(this.s, name));
    const problem = flowProblem(spec, def);
    if (problem) throw new PosError('VALIDATION', problem, [{ path: 'spec', message: problem }]);
    const saved = p.id === undefined ? undefined : this.s.db.get<FlowRow>('SELECT * FROM flows WHERE id = ? AND project_id = ? AND removed_at IS NULL', p.id, project.id);
    if (p.id !== undefined && !saved) throw new PosError('NOT_FOUND', UNKNOWN);
    const { rearmed, fresh } = saved ? restarts(readSpec(saved.spec), spec) : { rearmed: true, fresh: true };
    // Arrêté puis relancé, il ne rattrape rien ; ce qu'il a déjà traité ne se refait pas tant que son « Quand » reste le même.
    const since = saved?.enabled && !fresh ? saved.since : this.since(spec);
    const row: FlowRow = saved ?? { id: newId(), project_id: project.id, name: '', spec: '', enabled: 1, since, rev: 1, updated_at: this.s.now(), removed_at: null, device: null };
    const seen = rearmed ? [] : this.s.db.all<{ k: string }>("SELECT item || ' ' || due_on AS k FROM flow_due WHERE flow = ?", row.id).map((r) => r.k);
    const wasRunning = this.running;
    this.running = true;
    try {
      return tryFlow(this.s, project, def, spec, {
        since,
        seen: new Set(seen),
        minute: this.minute(),
        partOf: (item) => (creates(spec) && this.comesFrom(item, row.id) ? null : this.partOf(spec, item, def)),
        act: (a, itemId, heard) => {
          this.heard = heard;
          try {
            return this.gesture(a, { row, spec }, project.id, itemId, def);
          } finally {
            this.heard = null;
          }
        },
        reasonOf,
      });
    } finally {
      this.running = wasRunning;
    }
  }

  /** Pendant un essai : reçoit le texte de chaque commentaire, rappel ou message. */
  private heard: Heard | null = null;

  /* ------------------------------------------------------------------ Ce qui les réveille */

  created(item: Item): void {
    this.because(item, {}, () => this.wake(item, (w) => w.kind === 'created'));
  }

  updated(item: Item, before: Item): void {
    const changed = changedKeys(item.fields, before.fields);
    if (changed.length > 0) this.because(item, pickFields(before, changed), () => this.wake(item, (w) => w.kind === 'field' && changed.includes(w.field)));
  }

  moved(item: Item, before: Item, to: string): void {
    this.because(item, { [STATE_KEY]: before.state, ...pickFields(before, changedKeys(item.fields, before.fields)) }, () => {
      this.wake(item, (w) => w.kind === 'state' && (w.to === null || w.to === to));
      this.childChanged(item, { state: before.state });
    });
  }

  /** Case « Terminé » d'une carte sans statuts, cochée ou décochée. */
  marked(item: Item, done: boolean): void {
    this.because(item, {}, () => this.childChanged(item, { marked: !done }));
  }

  /** `from` : ce que le geste a changé, tel que c'était avant. */
  private because(item: Item, from: FieldValues, run: () => void): void {
    // Une suite se modifie encore après la clôture (D-794) ; les automatismes, eux, s'arrêtent avec le projet.
    if (this.running || projectWriteRefusal(this.s.projects.get(item.projectId)) !== null) return;
    const cause = { item: item.id, state: STATE_KEY in from, fired: [] as Fired[] };
    this.cause = cause;
    try {
      run();
    } finally {
      this.cause = null;
    }
    this.memory.keep(item.id, from, cause.fired);
  }

  /** `was` : ce que le geste a changé sur ce sous-élément, tel que c'était avant. */
  private childChanged(item: Item, was: Partial<SubItem>): void {
    if (!item.parentId || !this.awake(item.projectId, (f) => f.spec.when.kind === 'children')) return;
    try {
      this.lastChildDone(item, item.parentId, was);
    } catch (e) {
      // Élément parent illisible : dit dans l'historique, le geste de la personne reste.
      this.trace(this.ready(item.projectId).find((f) => f.spec.when.kind === 'children')!, item, 'failed', reasonOf(e));
    }
  }

  private lastChildDone(item: Item, parentId: string, was: Partial<SubItem>): void {
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    const parent = this.s.items.get(parentId);
    // La case « Terminé » ne compte que pour un type sans statuts : ailleurs, elle peut rester d'une ancienne méthode.
    const boxed = (typeKey: string) => !findWorkflow(def, typeKey);
    if (parent.deletedAt || isClosedItem(def, parent, isMarkedDone(this.s, parent.id))) return;
    const children = this.s.db
      .all<{ id: string; type_key: string; state: string | null; marked: number }>('SELECT i.id, i.type_key, i.state, d.item_id IS NOT NULL AS marked FROM items i LEFT JOIN board_done d ON d.item_id = i.id WHERE i.parent_id = ? AND i.deleted_at IS NULL', parent.id)
      .map((c) => ({ id: c.id, typeKey: c.type_key, state: c.state, marked: c.marked === 1 && boxed(c.type_key) }));
    // Au geste qui les termine, une seule fois : ils l'étaient déjà tous avant lui, rien ne vient de se terminer.
    if (subItemsDone(def, children) && !subItemsDone(def, children.map((c) => (c.id === item.id ? { ...c, ...was } : c)))) this.wake(parent, (w) => w.kind === 'children', item);
  }

  /**
   * Avant l'annulation d'un geste (`items.update`, `items.transition` ou `items.undoTransition`) : ce qu'il avait réveillé est défait, à rebours.
   */
  undo(item: Item, to: UndoTarget): void {
    if (this.running) return;
    const fired = this.memory.take(item.id, to);
    this.running = true;
    try {
      for (const f of fired.reverse()) this.undoOne(f);
    } finally {
      this.running = false;
    }
  }

  private undoOne(f: Fired): void {
    const total = f.effects.length;
    const kept = f.effects.reverse().filter((e) => {
      const before = e.kind === 'state' ? this.isDone(e.item) : false;
      if (!revert(this.s, e, f.flow)) return true;
      // La répétition qu'il avait fait avancer revient avec lui : c'est l'écran qui la tient.
      if (e.kind === 'state' && before && !this.isDone(e.item)) this.tell(e.item, 'flows.reopened');
      return false;
    }).length;
    if (kept === 0) this.s.db.run('DELETE FROM flow_runs WHERE id = ?', f.run);
    else this.tell(f.item, 'flows.kept');
    if (kept === total || !this.exists(f.item)) return; // rien n'est revenu : rien à écrire
    const item = this.s.items.get(f.item);
    this.s.record({
      projectId: item.projectId,
      entityKind: 'item',
      entityId: item.id,
      action: 'flows.undone',
      data: { summary: kept === 0 ? 'Ce qu’un automatisme avait fait est annulé' : 'Ce qu’un automatisme avait fait est annulé en partie', ref: item.ref, Automatisme: f.name },
      correlationId: f.flow,
    });
  }

  /** Faux une fois l'élément effacé de la corbeille : l'annulation du geste ne doit pas échouer pour lui. */
  private exists(id: string): boolean {
    return !!this.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', id);
  }

  private isDone(id: string): boolean {
    if (!this.exists(id)) return false;
    const item = this.s.items.get(id);
    return stateCategory(this.s.projects.methodOf(this.s.projects.get(item.projectId)), item.typeKey, item.state) === 'done';
  }

  /** Avis à l'écran de cet ordinateur, sans rien écrire au Journal. */
  private tell(itemId: string, what: 'flows.finished' | 'flows.reopened' | 'flows.capped' | 'flows.kept'): void {
    if (!this.exists(itemId)) return;
    this.s.notify({ entityKind: 'item', entityId: itemId, projectId: this.s.items.get(itemId).projectId, action: what });
  }

  /** Un message préparé (D-707) : l'écran le dit, et propose de l'ouvrir. */
  private tellMessages(projectId: string, effects: readonly Effect[]): void {
    const what = 'flows.message';
    for (const e of effects) if (e.kind === 'made' && e.gesture === 'message') this.s.notify({ entityKind: 'communication', entityId: e.id, projectId, action: what });
  }

  /** Automatismes que ce geste peut réveiller, sinon `null` : rien d'autre n'est lu. */
  private awake(projectId: string, keep: (f: Ready) => boolean): Ready[] | null {
    if (this.running || REPRISE.test(this.s.callInfo().method ?? '')) return null;
    const ready = this.ready(projectId).filter(keep);
    return ready.length === 0 || this.paused(projectId) ? null : ready;
  }

  /** `source` : l'élément du geste, quand c'est son parent qui réveille. */
  private wake(item: Item, on: (w: FlowTrigger) => boolean, source?: Item): void {
    const ready = this.awake(item.projectId, (f) => f.spec.typeKey === item.typeKey && on(f.spec.when) && !(source && creates(f.spec) && this.comesFrom(source, f.row.id)));
    if (!ready) return;
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    for (const f of ready) this.act(f, item, def);
  }

  /** Échéances du jour et moments venus, dans tous les projets en cours. Un projet qui ne se modifie pas ici (clos, en copie, prêté) est laissé tel quel. */
  runDue(): DueCount {
    const today = this.s.today();
    const count: DueCount = { done: 0, failed: 0, waiting: false };
    const projects = this.s.db.all<{ id: string }>(
      "SELECT DISTINCT p.id FROM projects p JOIN flows f ON f.project_id = p.id WHERE p.status = 'active' AND p.deleted_at IS NULL AND f.enabled = 1 AND f.removed_at IS NULL",
    );
    for (const { id } of projects) {
      try {
        this.runDueOf(id, today, count);
      } catch {
        count.failed += 1; // projet illisible : les autres agissent quand même, et l'écran dit qu'il y a eu un échec
      }
    }
    return count;
  }

  private runDueOf(projectId: string, today: string, count: DueCount): void {
    const due = this.ready(projectId).filter((f) => isTimed(f.spec));
    if (due.length === 0 || this.paused(projectId) || !this.canWrite(projectId)) return;
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    // Une carte sans statuts, cochée « Terminé » ou archivée, n'attend plus rien.
    const marks = boardMarks(this.s, project);
    const places = this.places(projectId);
    const flows = places ? due.filter((f) => inCharge(places, f.spec, f.row.device, def)?.deviceId === places.here) : due;
    if (places && !places.upToDate) {
      // Un collègue a pu s'en charger entre-temps : rien avant d'avoir reçu ce qu'il a fait.
      if (flows.length > 0) count.waiting = true;
      return;
    }
    for (const { spec: { when } } of flows) {
      const next = when.kind === 'schedule' ? nextTime(when.every, when.at, this.minute()) : null;
      if (next !== null && (count.next === undefined || next < count.next)) count.next = next;
    }
    // Ceux qui agissent une fois pour le projet d'abord : le plafond atteint par un autre ne les retarde pas.
    for (const f of [...flows.filter((x) => actsOnce(x.spec)), ...flows.filter((x) => !actsOnce(x.spec))]) {
      const { when, typeKey } = f.spec;
      if (when.kind === 'schedule') {
        if (this.runTime(f, when, project, def, marks, count) === 'capped') return;
        continue;
      }
      if (when.kind !== 'due') continue;
      const type = findType(def, typeKey);
      const seen = new Set(this.s.db.all<{ k: string }>("SELECT item || ' ' || due_on AS k FROM flow_due WHERE flow = ?", f.row.id).map((r) => r.k));
      // Lecture légère : seuls les éléments dont le jour est venu sont relus en entier.
      const rows = this.s.db.all<{ id: string; ref: string; state: string | null; fields: string; created_at: string }>(
        `SELECT id, ref, state, fields, created_at FROM items WHERE project_id = ? AND type_key = ? AND deleted_at IS NULL ORDER BY seq`,
        projectId, typeKey,
      );
      for (const row of rows) {
        const due = dueOf(type, { fields: readFields(row.fields) });
        if (due === null || !isDate(due) || isClosedItem(def, { typeKey, state: row.state }, false) || isSetAside(def, { id: row.id, typeKey }, marks) || seen.has(`${row.id} ${due}`)) continue;
        // Ce qui était déjà passé au réglage, ou à l'arrivée de l'élément (import compris), n'est pas rattrapé.
        const created = localDay(new Date(row.created_at));
        if (!dueReached(when.days, due, today, created > f.row.since ? created : f.row.since) || this.failedToday(f.row.id, row.id, today)) continue;
        // La marque et l'action ensemble : interrompu, il recommence ; fini, il ne recommence jamais.
        const act = () => this.s.tx(() => {
          const r = this.act(f, { id: row.id, ref: row.ref, projectId }, def);
          // Un échec est retenté le lendemain, une semaine au plus.
          if (r === 'done' || (r === 'failed' && addDays(due, when.days) < addDays(today, -RETRY_DAYS))) this.s.db.run('INSERT OR IGNORE INTO flow_due (project_id, flow, item, due_on) VALUES (?, ?, ?, ?)', projectId, f.row.id, row.id, due);
          return r;
        });
        const status = counted(count, act);
        if (status === 'capped' || count.failed >= FLOW_CAP) return;
      }
    }
  }

  /**
   * Moment programmé (D-705) : le dernier venu, s'il n'est pas traité. Une seule fois pour le projet, ou pour chaque élément alors ouvert ; la
   * marque du moment vient à la fin, celles des éléments déjà faits (`flow_due`) évitent de les refaire après une interruption.
   */
  private runTime(f: Ready, when: Extract<FlowTrigger, { kind: 'schedule' }>, project: Project, def: MethodDefinition, marks: ReturnType<typeof boardMarks>, count: DueCount): 'capped' | null {
    const at = lastTime(when.every, when.at, this.minute());
    if (at === null || at <= f.row.since || flowProblem(f.spec, def) !== null) return null;
    // Une heure reculée (heure d'hiver, voyage) ne refait pas un moment d'avant le dernier traité ; une date fausse, loin devant, ne bloque rien.
    const soon = localMinute(new Date(Date.parse(this.s.now()) + DAY_MS));
    if (this.s.db.get('SELECT 1 AS x FROM flow_times WHERE flow = ? AND (at = ? OR (at > ? AND at <= ?))', f.row.id, at, at, soon)) return null;
    if (actsOnce(f.spec)) {
      counted(count, () => {
        try {
          return this.s.tx(() => this.actForProject(f, project.id, at, def));
        } catch (e) {
          // Refusé à la validation : tout est annulé, et l'échec est écrit à part, sinon il reviendrait à chaque vérification.
          this.s.tx(() => this.markTime(f, project.id, at, 'failed', reasonOf(e)));
          return 'failed';
        }
      });
      return null;
    }
    const { typeKey } = f.spec;
    const seen = new Set(this.s.db.all<{ item: string }>('SELECT item FROM flow_due WHERE flow = ? AND due_on = ?', f.row.id, at).map((r) => r.item));
    const rows = this.s.db.all<{ id: string; ref: string; state: string | null; created_at: string }>('SELECT id, ref, state, created_at FROM items WHERE project_id = ? AND type_key = ? AND deleted_at IS NULL ORDER BY seq', project.id, typeKey);
    for (const row of rows) {
      // Créé après ce moment, clos ou mis de côté : il n'est pas concerné.
      if (seen.has(row.id) || isClosedItem(def, { typeKey, state: row.state }, false) || isSetAside(def, { id: row.id, typeKey }, marks) || localMinute(new Date(row.created_at)) > at) continue;
      const status = counted(count, () =>
        this.s.tx(() => {
          const r = this.act(f, { id: row.id, ref: row.ref, projectId: project.id }, def);
          if (r === 'done' || r === 'failed') this.s.db.run('INSERT OR IGNORE INTO flow_due (project_id, flow, item, due_on) VALUES (?, ?, ?, ?)', project.id, f.row.id, row.id, at);
          return r;
        }),
      );
      if (status === 'capped') return 'capped';
    }
    this.s.tx(() => {
      this.s.db.run('DELETE FROM flow_due WHERE flow = ?', f.row.id);
      this.markTime(f, project.id, at, 'items', '');
    });
    return null;
  }

  private markTime(f: Ready, projectId: string, at: string, status: 'done' | 'failed' | 'items', detail: string): void {
    this.s.db.run('INSERT INTO flow_times (project_id, flow, at, flow_name, status, detail, ran_at) VALUES (?, ?, ?, ?, ?, ?, ?)', projectId, f.row.id, at, labelOf(f.row), status, detail.slice(0, 500), this.s.now());
    this.s.db.run('DELETE FROM flow_times WHERE flow = ?1 AND at NOT IN (SELECT at FROM flow_times WHERE flow = ?1 ORDER BY at DESC LIMIT ?2)', f.row.id, TIMES_KEPT);
  }

  /** Heure du poste, à la minute. */
  private minute(): string {
    return localMinute(new Date(this.s.now()));
  }

  private since(spec: FlowSpec | null): string {
    return spec?.when.kind === 'schedule' ? this.minute() : this.s.today();
  }

  private failedToday(flow: string, item: string, today: string): boolean {
    const last = this.s.db.get<{ at: string | null }>("SELECT MAX(at) AS at FROM flow_runs WHERE flow = ? AND item = ? AND status = 'failed'", flow, item)?.at;
    return !!last && localDay(new Date(last)) === today;
  }

  /* ------------------------------------------------------------------ Exécution */

  private act(f: Ready, on: Target, def: MethodDefinition): FlowRun['status'] | 'skipped' {
    let item: Item;
    try {
      item = this.s.items.get(on.id);
    } catch (e) {
      this.trace(f, on, 'failed', reasonOf(e));
      return 'failed';
    }
    if (item.deletedAt || flowProblem(f.spec, def) !== null) return 'skipped';
    const part = this.partOf(f.spec, item, def);
    if (!part) return 'skipped';
    const todo = f.spec[part]!;
    if (creates(f.spec) && this.comesFrom(item, f.row.id)) return 'skipped';
    if (this.used(item.projectId) >= FLOW_CAP) {
      // Une échéance sera traitée plus tard ; un geste ne se refait pas : l'écran le dit aussitôt.
      if (this.cause) this.tell(item.id, 'flows.capped');
      // Une seule ligne par heure : la suite est tue, la première le dit.
      const told = this.s.db.get("SELECT 1 AS x FROM flow_runs WHERE project_id = ? AND status = 'capped' AND at > ?", item.projectId, this.hourAgo());
      if (!told) this.trace(f, item, 'capped', `Limite de ${FLOW_CAP} par heure atteinte : les suivants n’ont pas agi.`);
      return 'capped';
    }
    let effects: Effect[];
    this.running = true;
    try {
      effects = this.s.tx(() => todo.flatMap((a) => this.gesture(a, f, item.projectId, item.id, def)));
    } catch (e) {
      // Seuls les écrits de l'automatisme sont annulés ; le geste de la personne reste.
      this.trace(f, item, 'failed', reasonOf(e));
      return 'failed';
    } finally {
      this.running = false;
    }
    const run = this.trace(f, item, 'done', !f.spec.otherwise ? '' : part === 'then' ? THEN_PLAYED : OTHERWISE_PLAYED);
    this.tellMessages(item.projectId, effects);
    this.cause?.fired.push({ run, flow: f.row.id, name: labelOf(f.row), item: item.id, effects });
    // Terminé sans que l'écran l'ait demandé : une tâche qui se répète doit avancer quand même (D-564). Après un changement de statut, l'écran lit le statut rendu.
    const byHand = this.cause?.item === item.id && this.cause.state;
    if (!byHand && stateCategory(def, item.typeKey, item.state) !== 'done' && this.isDone(item.id)) this.tell(item.id, 'flows.finished');
    return 'done';
  }

  /** La partie qui joue pour cet élément ; `null` : aucune, une condition n'est pas remplie et il n'y a pas de « sinon ». */
  private partOf(spec: FlowSpec, item: Item, def: MethodDefinition): 'then' | 'otherwise' | null {
    if (spec.only.every((c) => conditionHolds(c, item, () => this.isLate(item, def)))) return 'then';
    return spec.otherwise ? 'otherwise' : null;
  }

  /** Une seule fois pour le projet, sans élément ; sa trace est la ligne du moment. */
  private actForProject(f: Ready, projectId: string, at: string, def: MethodDefinition): 'done' | 'failed' {
    let why: string | null = null;
    this.running = true;
    try {
      this.tellMessages(projectId, this.s.tx(() => f.spec.then.flatMap((a) => this.gesture(a, f, projectId, null, def))));
    } catch (e) {
      why = reasonOf(e);
    } finally {
      this.running = false;
    }
    const done = why === null;
    this.markTime(f, projectId, at, done ? 'done' : 'failed', why ?? '');
    this.record(projectId, f.row.id, done ? 'flows.fired' : 'flows.failed', done ? 'Un automatisme à heure fixe a agi' : 'Un automatisme à heure fixe n’a pas pu agir', labelOf(f.row), f.row.id);
    return done ? 'done' : 'failed';
  }

  private isLate(item: Item, def: MethodDefinition): boolean {
    const due = dueOr(def, item, dueOf(findType(def, item.typeKey), item));
    return due !== null && isDate(due) && due < this.s.today() && !isClosedItem(def, item, isMarkedDone(this.s, item.id));
  }

  /** Vrai si l'élément vient de cet automatisme, même à travers d'autres : agir encore créerait sans fin. */
  private comesFrom(item: Item, flow: string): boolean {
    let id: string | undefined = item.id;
    for (let i = 0; id !== undefined && i < FLOWS_PER_PROJECT_MAX; i += 1) {
      const born: { seq: number; by: string } | undefined = this.s.db.get(
        "SELECT e.seq, f.id AS by FROM events e JOIN flows f ON f.id = e.correlation_id WHERE e.entity_id = ? AND e.entity_kind = 'item' AND e.action = 'created' ORDER BY e.seq LIMIT 1",
        id,
      );
      if (!born || born.by === flow) return born !== undefined;
      // L'élément qui l'a fait créer : la trace de l'automatisme suit la création.
      id = this.s.db.get<{ entity_id: string }>("SELECT entity_id FROM events WHERE project_id = ? AND seq > ? AND correlation_id = ? AND action = 'flows.fired' ORDER BY seq LIMIT 1", item.projectId, born.seq, born.by)?.entity_id;
    }
    return false;
  }

  /** Fait un geste, et rend ce qu'il a écrit. `itemId` `null` : pour le projet, sans élément. */
  private gesture(a: FlowAction, f: Ready, projectId: string, itemId: string | null, def: MethodDefinition): Effect[] {
    const item = itemId === null ? null : this.s.items.get(itemId);
    const teamRights = a.kind === 'remind' ? undefined : this.s.teamRightsOf?.(this.s, projectId); // un rappel reste sur cet ordinateur
    const refusal = !teamRights ? null : a.kind === 'message' ? teamRightNote({ teamRights }, 'pilotage') : itemRightNote({ teamRights }, def, a.kind === 'create' ? a.typeKey : (item?.typeKey ?? ''));
    if (refusal) throw new PosError('FORBIDDEN', refusal);
    const today = this.s.today();
    const due = item && dueOf(findType(def, item.typeKey), item);
    const said = (text: string) => fillText(text, item, due, today);
    const make = (kind: 'comment' | 'remind' | 'message', e: { text: string; title?: string; subject?: string }): Effect[] => {
      this.heard?.(kind, e.subject ?? e.text);
      const gesture = this.s.itemHooks.gestures.get(kind);
      if (!gesture) throw new PosError('UNSUPPORTED', 'Ce geste n’est pas disponible ici.');
      return [{ kind: 'made', gesture: kind, id: gesture.run(this.s, { projectId, itemId, ...e }) }];
    };
    switch (a.kind) {
      case 'remind':
        return make(a.kind, { text: cutText(said(a.text), TITLE_MAX) });
      case 'message': {
        // Le titre d'un élément reste un texte : « {{…}} » n'y appelle aucune valeur du projet.
        const plain = item && { title: neutralizeBraces(item.title), ref: item.ref };
        const filled = (text: string) => fillText(text, plain, due, today);
        return make(a.kind, { title: [f.row.name || 'Message préparé', ...(item ? [item.ref] : []), formatDateFr(today)].join(' · '), subject: filled(a.subject), text: filled(a.body) });
      }
      case 'create': {
        const type = findType(def, a.typeKey);
        const from = item && roleField(findType(def, item.typeKey), 'assignee');
        const to = roleField(type, 'assignee');
        const dueKey = dueField(def, a.typeKey)?.key;
        const person = from ? item.fields[from.key] : undefined;
        const made = this.s.items.create({
          projectId,
          typeKey: a.typeKey,
          title: cutText(said(a.title), TITLE_MAX),
          fields: { ...(a.samePerson && to && typeof person === 'string' ? { [to.key]: person } : {}), ...(a.days !== null && dueKey ? { [dueKey]: this.dueIn(projectId, today, a.days, a.samePerson ? person : undefined) } : {}) },
          ...(a.child && item ? { parentId: item.id } : {}),
          correlationId: f.row.id,
        });
        return [{ kind: 'create', item: made.id, rev: made.rev }];
      }
    }
    if (!item) throw new PosError('UNSUPPORTED', NO_ITEM);
    const set = (field: string, value: unknown): Effect[] => {
      const next = this.s.items.update({ id: item.id, rev: item.rev, fields: { [field]: value } as Item['fields'], correlationId: f.row.id });
      const keys = changedKeys(item.fields, next.fields);
      return keys.length > 0 ? [{ kind: 'fields', item: item.id, before: pickFields(item, keys), after: pickFields(next, keys) }] : [];
    };
    switch (a.kind) {
      case 'state':
        if (item.state === a.to) return [];
        this.s.items.transition({ id: item.id, rev: item.rev, to: a.to, comment: `Par l’automatisme « ${labelOf(f.row)} »`, correlationId: f.row.id });
        return [{ kind: 'state', item: item.id, to: a.to }];
      case 'value':
        return set(a.field, a.value);
      case 'person':
        return set(a.field, a.name);
      case 'date':
        // Seule l'échéance attend un jour de travail (D-868) : une autre date, comme une fin de garantie, tombe où elle tombe.
        return set(a.field, a.field === dueField(def, item.typeKey)?.key ? this.dueIn(projectId, today, a.days, assigneeOf(def, item)) : addDays(today, a.days));
      case 'comment':
        return make(a.kind, { text: cutText(said(a.text), COMMENT_TEXT_MAX) });
    }
  }

  /** Échéance « dans n jours » : le jour même, ou le premier jour de travail qui suit (D-868). « Aujourd'hui » reste aujourd'hui. */
  private dueIn(projectId: string, today: string, days: number, person: unknown): string {
    const day = addDays(today, days);
    if (days <= 0) return day;
    try {
      return workdayFrom(readCalendarOf(this.s.db, typeof person === 'string' ? person : null, { projectId }).calendar, day);
    } catch {
      return day; // jours de travail illisibles, ou plus aucun jour de travail
    }
  }

  /** Rend l'identifiant de la ligne écrite. */
  private trace(f: Ready, item: Target, status: FlowRun['status'], detail: string): string {
    const name = labelOf(f.row);
    const id = newId();
    this.s.db.run('INSERT INTO flow_runs (id, project_id, flow, flow_name, item, status, detail, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, item.projectId, f.row.id, name, item.id, status, detail.slice(0, 500), this.s.now());
    this.s.db.run('DELETE FROM flow_runs WHERE project_id = ? AND id NOT IN (SELECT id FROM flow_runs WHERE project_id = ? ORDER BY at DESC, id DESC LIMIT ?)', item.projectId, item.projectId, RUNS_KEPT);
    if (status === 'capped') return id;
    this.s.record({
      projectId: item.projectId,
      entityKind: 'item',
      entityId: item.id,
      action: status === 'done' ? 'flows.fired' : 'flows.failed',
      data: { summary: status === 'done' ? 'Un automatisme a agi sur cet élément' : 'Un automatisme n’a pas pu agir sur cet élément', ref: item.ref, Automatisme: name },
      correlationId: f.row.id,
    });
    return id;
  }

  /* ------------------------------------------------------------------ Lectures */

  private rows(projectId: string): FlowRow[] {
    return this.s.db.all<FlowRow>('SELECT * FROM flows WHERE project_id = ? AND removed_at IS NULL ORDER BY position, id', projectId);
  }

  private ready(projectId: string): Ready[] {
    return this.rows(projectId).flatMap((row) => {
      const spec = row.enabled ? readSpec(row.spec) : null;
      return spec ? [{ row, spec }] : [];
    });
  }

  /** Voir `STOPPED_FLOWS_SERVICE`. */
  readonly stopped: StoppedFlows = (projectId, from, to) =>
    this.ready(projectId).flatMap(({ row, spec }) => {
      const why = flowProblem(spec, from) === null ? flowProblem(spec, to) : null;
      return why === null ? [] : [{ name: row.name || flowSentence(spec, from).when, why }];
    });

  private places(projectId: string): TeamPlaces | null {
    return this.s.service<TeamPlacesOf>(TEAM_PLACES_SERVICE, () => NO_TEAM_PLACES)(projectId);
  }

  private device(projectId: string): string | null {
    return this.places(projectId)?.here ?? null;
  }

  private view(r: FlowRow, def: MethodDefinition, places: TeamPlaces | null): FlowRecord {
    const spec = readSpec(r.spec);
    const duty = places && spec && isTimed(spec) ? dutyOf(places, inCharge(places, spec, r.device, def)) : null;
    const next = spec?.when.kind === 'schedule' ? nextTime(spec.when.every, spec.when.at, this.minute()) : null;
    return { ...(next === null ? {} : { next }), id: r.id, name: r.name, spec, enabled: r.enabled === 1, problem: spec ? flowProblem(spec, def) : 'Cet automatisme est illisible : supprimez-le, puis recréez-le.', duty, rev: r.rev, updatedAt: r.updated_at };
  }

  private expect(projectId: string, id: string, rev: number | undefined): FlowRow {
    const row = this.s.db.get<FlowRow>('SELECT * FROM flows WHERE id = ? AND project_id = ? AND removed_at IS NULL', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN);
    if (row.rev !== rev) throw new PosError('CONFLICT', 'Cet automatisme a changé entre-temps. Relisez-le, puis recommencez.');
    return row;
  }

  private writable(projectId: string): Project {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses automatismes ne se règlent pas.');
    this.s.projects.assertWritable(project);
    return project;
  }

  private canWrite(projectId: string): boolean {
    try {
      this.writable(projectId);
      return true;
    } catch (e) {
      if (e instanceof PosError) return false;
      throw e;
    }
  }

  private paused(projectId: string): boolean {
    return this.s.db.get<{ paused: number }>('SELECT paused FROM automation_settings WHERE project_id = ?', projectId)?.paused === 1;
  }

  private hourAgo(): string {
    return new Date(Date.parse(this.s.now()) - HOUR_MS).toISOString();
  }

  private used(projectId: string): number {
    return this.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM flow_runs WHERE project_id = ? AND status = 'done' AND at > ?", projectId, this.hourAgo())!.n;
  }

  private record(projectId: string, id: string, action: string, summary: string, name: string, correlationId?: string): void {
    this.s.record({ projectId, entityKind: 'flow', entityId: id, action, data: { summary, Automatisme: name }, ...(correlationId ? { correlationId } : {}) });
  }
}

const creates = (spec: FlowSpec): boolean => actionsOf(spec).some((a) => a.kind === 'create');
/** Types d'éléments qu'il change ou crée. */
const typesWritten = (spec: FlowSpec): string[] => actionsOf(spec).flatMap((a) => (a.kind === 'remind' || a.kind === 'message' ? [] : [a.kind === 'create' ? a.typeKey : spec.typeKey]));

const writesMessage = (spec: FlowSpec): boolean => actionsOf(spec).some((a) => a.kind === 'message');

const inCharge = (places: TeamPlaces, spec: FlowSpec, device: string | null, def: MethodDefinition): TeamPlace | null =>
  placeInCharge(places, device, ({ rights: teamRights }) => writesSomething(teamRights) && typesWritten(spec).every((t) => hasItemRight({ teamRights }, def, t)) && (!writesMessage(spec) || hasTeamRight({ teamRights }, 'pilotage')));

function dutyOf(places: TeamPlaces, place: TeamPlace | null): FlowDuty {
  if (!place) return { by: 'nobody' };
  return place.deviceId === places.here ? { by: 'here', waiting: !places.upToDate } : { by: 'other', owner: place.owner, label: place.label };
}

/** Raison lisible d'un échec : le message, puis le détail de chaque champ refusé. */
function reasonOf(e: unknown): string {
  if (!(e instanceof PosError)) return UNEXPECTED;
  const issues = Array.isArray(e.details) ? (e.details as { message?: unknown }[]).flatMap((i) => (typeof i?.message === 'string' ? [i.message] : [])) : [];
  return [e.message, ...issues].join(' ');
}

/** Ce qu'un nouveau réglage remet à zéro. `rearmed` : le « Quand » change. `fresh` : il ne vaut que pour la suite. */
function restarts(before: FlowSpec | null, next: FlowSpec): { rearmed: boolean; fresh: boolean } {
  const rearmed = JSON.stringify([before?.typeKey, before?.when]) !== JSON.stringify([next.typeKey, next.when]);
  // Un « sinon » ajouté à une échéance ne vaut que pour la suite : tout ce qui attendait encore une condition serait traité d'un coup.
  return { rearmed, fresh: rearmed || (next.when.kind === 'due' && !!next.otherwise && !before?.otherwise) };
}

const labelOf = (r: FlowRow): string => r.name || 'sans nom';

const isDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Champs d'une ligne, sans contrôle : `act` relit l'élément en entier avant d'agir. */
function readFields(text: string): Item['fields'] {
  try {
    return (JSON.parse(text) ?? {}) as Item['fields'];
  } catch {
    return {}; // ligne abîmée : sans échéance ici, dite illisible par les écrans qui la lisent
  }
}

function readSpec(text: string): FlowSpec | null {
  try {
    const parsed = FlowSpecSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null; // texte abîmé : « à corriger », jamais exécuté
  }
}

/** La même forme, chaque nom de personne passé par `rename`. */
function withNames(spec: FlowSpec, rename: (name: string) => string): FlowSpec {
  const named = <T extends { kind: string }>(x: T): T => (x.kind === 'person' && 'name' in x && typeof x.name === 'string' ? { ...x, name: rename(x.name) } : x);
  return { ...spec, only: spec.only.map(named), then: spec.then.map(named), ...(spec.otherwise ? { otherwise: spec.otherwise.map(named) } : {}) };
}

/** Une personne citée est une fiche de la liste, comme dans un champ « personne » (D-319). */
function settleName(s: WorkspaceSession, raw: string): string {
  const registry = s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY);
  const plan = settlePersonName(registry, raw, 'Personne');
  if (!plan.ok) throw new PosError('VALIDATION', plan.message, [{ path: 'spec', message: plan.message }]);
  return plan.name;
}

/** Personnes citées par les automatismes : comptées avant le retrait d'une fiche, réécrites au renommage et à la fusion (D-328). */
export class FlowPersonNames implements PersonNameHolder {
  readonly what = ['automatisme', 'automatismes'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private citing(name: string): { row: FlowRow; spec: FlowSpec }[] {
    return this.s.db.all<FlowRow>('SELECT * FROM flows ORDER BY project_id, position').flatMap((row) => {
      const spec = readSpec(row.spec);
      return spec && [...spec.only, ...actionsOf(spec)].some((x) => x.kind === 'person' && sameName(x.name, name)) ? [{ row, spec }] : [];
    });
  }

  usage(name: string): number {
    return this.citing(name).filter(({ row }) => row.removed_at === null && !this.s.handedBack(row.project_id)).length;
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    for (const { row, spec } of this.citing(from)) {
      if (this.s.handedBack(row.project_id) || within?.(row.project_id) === false) continue; // copie rendue : elle garde le nom de l'époque
      const next = JSON.stringify(withNames(spec, (name) => (sameName(name, from) ? to : name)));
      if (next === row.spec) continue;
      this.s.projects.assertLentConfirmed({ id: row.project_id });
      this.s.db.run('UPDATE flows SET spec = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', next, this.s.now(), this.s.actor.name, row.id);
      this.s.record({ projectId: row.project_id, entityKind: 'flow', entityId: row.id, action: 'flows.saved', data: { summary: 'Automatisme réglé', Automatisme: labelOf(row) }, correlationId });
      n += 1;
    }
    return n;
  }
}
