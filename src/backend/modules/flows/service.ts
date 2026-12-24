/**
 * Service du module « flows » (D-603).
 *
 * - Un automatisme agit dans la transaction du geste, dans un sous-`tx` : s'il échoue, tout ce qu'il a commencé est annulé, le geste de la
 *   personne reste, et l'échec est écrit dans l'historique des exécutions et au Journal.
 * - Ce que fait un automatisme n'en réveille aucun autre (`running`) : pas de boucle possible. Celui qui crée n'agit pas non plus sur ce qui vient de
 *   lui (`comesFrom`) : la vérification qu'il a créée n'en demande pas une autre quand la personne la termine.
 * - Annuler un geste défait ce qu'il avait réveillé (`undo.ts`) ; l'annulation n'en réveille aucun.
 * - Projet partagé : un geste réveille les automatismes sur l'ordinateur où il est fait, jamais à l'arrivée d'un lot ; les échéances sont traitées par
 *   un seul ordinateur (`device`). Un automatisme n'écrit que ce que la personne peut écrire : sinon l'équipe refuserait tout son geste.
 * - Plafond de `FLOW_CAP` exécutions par heure et par projet ; pause du projet commune aux autres automatisations (`automation_settings`).
 */
import type { ApiParsedParams } from '../../../core/contracts/api';
import { FLOWS_PER_PROJECT_MAX, FlowSpecSchema, type FlowAction, type FlowDuty, type FlowRecord, type FlowRun, type FlowSpec, type FlowsState, type FlowTrigger } from '../../../core/contracts/api/flows';
import type { FieldValues, Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { COMMENT_TEXT_MAX } from '../../../core/domain/card-notes';
import { addDays } from '../../../core/domain/dates';
import { conditionHolds, dueOf, dueReached, fillText, FLOW_CAP, flowProblem, flowSentence, subItemsDone, type StoppedFlows, type SubItem } from '../../../core/domain/flows';
import { newId } from '../../../core/domain/ids';
import { findType, findWorkflow, roleField, stateCategory } from '../../../core/domain/method-model';
import { hasItemRight, itemRightNote, writesSomething } from '../../../core/domain/project-writable';
import { dueField, isClosedItem, isSetAside } from '../../../core/domain/work-due';
import { sameName } from '../../../core/domain/workcal-resolve';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, settlePersonName, type PeopleRegistry, type PersonNameHolder, type ProjectFilter } from '../../../core/people/fields';
import { NO_TEAM_PLACES, placeInCharge, TEAM_PLACES_SERVICE, type TeamPlace, type TeamPlaces, type TeamPlacesOf } from '../../../core/team/places';
import { localDay } from '../../../core/reminders/personal';
import { boardMarks, isMarkedDone } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';
import type { UndoTarget } from '../types';
import { changedKeys, FlowMemory, pickFields, revert, STATE_KEY, type Effect, type Fired } from './undo';

interface FlowRow {
  id: string;
  project_id: string;
  name: string;
  spec: string;
  enabled: number;
  since: string;
  rev: number;
  updated_at: string;
  removed_at: string | null;
  /** Ordinateur de l'équipe qui se charge des échéances : celui du dernier réglage. */
  device: string | null;
}
/** Automatisme lu, prêt à agir. */
interface Ready {
  row: FlowRow;
  spec: FlowSpec;
}

/** Élément visé : assez pour en écrire la trace, même s'il est illisible. */
type Target = Pick<Item, 'id' | 'ref' | 'projectId'>;

/** Un import, une synchronisation ou son annulation reprend un travail déjà fait ailleurs : il ne réveille aucun automatisme. */
const REPRISE = /^(imports|connectors)\./;
const HOUR_MS = 3_600_000;
const RUNS_LISTED = 50;
/** Exécutions gardées par projet : bien au-delà du plafond de l'heure. */
const RUNS_KEPT = 1000;
const TITLE_MAX = 200;
const RETRY_DAYS = 7;
const UNKNOWN = 'Cet automatisme n’existe plus dans ce projet.';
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
    return {
      projectId,
      paused: this.paused(projectId),
      usedInHour: this.used(projectId),
      capPerHour: FLOW_CAP,
      flows: this.rows(projectId).map((r) => this.view(r, def, places)),
      runs: runs.map((r) => ({ id: r.id, flowId: r.flow, flowName: r.flow_name, itemId: r.item, itemRef: r.ref ?? '', itemTitle: r.title ?? '', status: r.status, detail: r.detail, at: r.at })),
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
          id, project.id, p.name, spec, p.enabled === false ? 0 : 1, (last ?? 0) + 1, this.s.today(), now, who, now, who, this.device(project.id),
        );
      } else {
        const row = this.expect(project.id, id, p.rev);
        const before = readSpec(row.spec);
        const rearmed = JSON.stringify([before?.typeKey, before?.when]) !== JSON.stringify([p.spec.typeKey, p.spec.when]);
        if (rearmed) this.s.db.run('DELETE FROM flow_due WHERE flow = ?', id);
        this.s.db.run(
          'UPDATE flows SET name = ?, spec = ?, enabled = ?, since = ?, rev = rev + 1, updated_at = ?, updated_by = ?, device = ? WHERE id = ?',
          p.name, spec, p.enabled === undefined ? row.enabled : p.enabled ? 1 : 0, rearmed ? this.s.today() : row.since, now, who, rearmed ? this.device(project.id) : row.device, id,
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
      // Remis en service : il ne rattrape pas les échéances passées pendant son arrêt.
      this.s.db.run('UPDATE flows SET enabled = ?, since = ?, rev = rev + 1, updated_at = ?, updated_by = ?, device = ? WHERE id = ?', p.enabled ? 1 : 0, p.enabled && !row.enabled ? this.s.today() : row.since, this.s.now(), this.s.actor.name, p.enabled ? this.device(project.id) : row.device, row.id);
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
      this.s.db.run('DELETE FROM flow_due WHERE flow IN (SELECT id FROM flows WHERE project_id = ? AND removed_at < ?)', ...old);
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

  /** Cet ordinateur se charge des échéances, à la place d'un collègue absent par exemple. Celles déjà traitées ne se refont pas. */
  takeOver(p: ApiParsedParams<'flow.takeOver'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const row = this.expect(project.id, p.id, p.rev);
      const spec = readSpec(row.spec);
      const teamRights = this.s.teamRightsOf?.(this.s, project.id);
      const def = this.s.projects.methodOf(project);
      const refusal = teamRights && spec && typesWritten(spec).map((t) => itemRightNote({ teamRights }, def, t)).find(Boolean);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      this.s.db.run('UPDATE flows SET device = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.device(project.id), this.s.now(), this.s.actor.name, row.id);
      this.record(project.id, row.id, 'flows.saved', 'Échéances de l’automatisme vérifiées par un autre ordinateur', row.name);
      return this.list(project.id);
    });
  }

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
    if (this.running) return;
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

  /** Échéances du jour, dans tous les projets en cours. Un projet qui ne se modifie pas ici (clos, en copie, prêté) est laissé tel quel. */
  runDue(): { done: number; failed: number; waiting: boolean } {
    const today = this.s.today();
    const count = { done: 0, failed: 0, waiting: false };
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

  private runDueOf(projectId: string, today: string, count: { done: number; failed: number; waiting: boolean }): void {
    const due = this.ready(projectId).filter((f) => f.spec.when.kind === 'due');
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
    for (const f of flows) {
      const { when, typeKey } = f.spec;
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
        let status: ReturnType<typeof act>;
        try {
          status = act();
        } catch {
          status = 'failed'; // refusé à la validation : les éléments suivants sont traités quand même
        }
        if (status === 'done' || status === 'failed') count[status] += 1;
        if (status === 'capped' || count.failed >= FLOW_CAP) return;
      }
    }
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
    if (item.deletedAt || flowProblem(f.spec, def) !== null || !f.spec.only.every((c) => conditionHolds(c, item))) return 'skipped';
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
      effects = this.s.tx(() => f.spec.then.flatMap((a) => this.gesture(a, f, item.id, def)));
    } catch (e) {
      // Seuls les écrits de l'automatisme sont annulés ; le geste de la personne reste.
      this.trace(f, item, 'failed', reasonOf(e));
      return 'failed';
    } finally {
      this.running = false;
    }
    const run = this.trace(f, item, 'done', '');
    this.cause?.fired.push({ run, flow: f.row.id, name: labelOf(f.row), item: item.id, effects });
    // Terminé sans que l'écran l'ait demandé : une tâche qui se répète doit avancer quand même (D-564). Après un changement de statut, l'écran lit le statut rendu.
    const byHand = this.cause?.item === item.id && this.cause.state;
    if (!byHand && stateCategory(def, item.typeKey, item.state) !== 'done' && this.isDone(item.id)) this.tell(item.id, 'flows.finished');
    return 'done';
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

  /** Fait un geste, et rend ce qu'il a écrit. */
  private gesture(a: FlowAction, f: Ready, itemId: string, def: MethodDefinition): Effect[] {
    const item = this.s.items.get(itemId);
    const teamRights = a.kind === 'remind' ? undefined : this.s.teamRightsOf?.(this.s, item.projectId); // un rappel reste sur cet ordinateur
    const refusal = teamRights ? itemRightNote({ teamRights }, def, a.kind === 'create' ? a.typeKey : item.typeKey) : null;
    if (refusal) throw new PosError('FORBIDDEN', refusal);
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
        return set(a.field, addDays(this.s.today(), a.days));
      case 'comment':
      case 'remind': {
        const gesture = this.s.itemHooks.gestures.get(a.kind);
        if (!gesture) throw new PosError('UNSUPPORTED', 'Ce geste n’est pas disponible ici.');
        const id = gesture.run(this.s, { itemId: item.id, text: cut(fillText(a.text, item, dueOf(findType(def, item.typeKey), item)), a.kind === 'remind' ? TITLE_MAX : COMMENT_TEXT_MAX) });
        return [{ kind: 'made', gesture: a.kind, id }];
      }
      case 'create': {
        const type = findType(def, a.typeKey);
        const from = roleField(findType(def, item.typeKey), 'assignee');
        const to = roleField(type, 'assignee');
        const due = dueField(def, a.typeKey);
        const person = from ? item.fields[from.key] : undefined;
        const made = this.s.items.create({
          projectId: item.projectId,
          typeKey: a.typeKey,
          title: cut(fillText(a.title, item, dueOf(findType(def, item.typeKey), item)), TITLE_MAX),
          fields: { ...(a.samePerson && to && typeof person === 'string' ? { [to.key]: person } : {}), ...(a.days !== null && due ? { [due.key]: addDays(this.s.today(), a.days) } : {}) },
          ...(a.child ? { parentId: item.id } : {}),
          correlationId: f.row.id,
        });
        return [{ kind: 'create', item: made.id, rev: made.rev }];
      }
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
    const duty = places && spec?.when.kind === 'due' ? dutyOf(places, inCharge(places, spec, r.device, def)) : null;
    return { id: r.id, name: r.name, spec, enabled: r.enabled === 1, problem: spec ? flowProblem(spec, def) : 'Cet automatisme est illisible : supprimez-le, puis recréez-le.', duty, rev: r.rev, updatedAt: r.updated_at };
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

  private record(projectId: string, id: string, action: string, summary: string, name: string): void {
    this.s.record({ projectId, entityKind: 'flow', entityId: id, action, data: { summary, Automatisme: name } });
  }
}

const creates = (spec: FlowSpec): boolean => spec.then.some((a) => a.kind === 'create');
/** Types d'éléments qu'il change ou crée. */
const typesWritten = (spec: FlowSpec): string[] => spec.then.flatMap((a) => (a.kind === 'remind' ? [] : [a.kind === 'create' ? a.typeKey : spec.typeKey]));

const inCharge = (places: TeamPlaces, spec: FlowSpec, device: string | null, def: MethodDefinition): TeamPlace | null =>
  placeInCharge(places, device, ({ rights: teamRights }) => writesSomething(teamRights) && typesWritten(spec).every((t) => hasItemRight({ teamRights }, def, t)));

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

/** Coupé sans séparer un caractère écrit sur deux unités. */
const cut = (text: string, max: number): string => (text.length <= max ? text : [...text].slice(0, max).join('').slice(0, max));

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
  return { ...spec, only: spec.only.map(named), then: spec.then.map(named) };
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
      return spec && [...spec.only, ...spec.then].some((x) => x.kind === 'person' && sameName(x.name, name)) ? [{ row, spec }] : [];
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
