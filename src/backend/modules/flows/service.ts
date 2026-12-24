/**
 * Service du module « flows » (D-603).
 *
 * - Un automatisme agit dans la transaction du geste, dans un sous-`tx` : s'il échoue, tout ce qu'il a commencé est annulé, le geste de la
 *   personne reste, et l'échec est écrit dans l'historique des exécutions et au Journal.
 * - Ce que fait un automatisme n'en réveille aucun autre (`running`) : pas de boucle possible.
 * - Plafond de `FLOW_CAP` exécutions par heure et par projet ; pause du projet commune aux autres automatisations (`automation_settings`).
 */
import type { ApiParsedParams } from '../../../core/contracts/api';
import { FLOWS_PER_PROJECT_MAX, FlowSpecSchema, type FlowAction, type FlowRecord, type FlowRun, type FlowSpec, type FlowsState, type FlowTrigger } from '../../../core/contracts/api/flows';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { addDays } from '../../../core/domain/dates';
import { conditionHolds, dueOf, dueReached, fillText, FLOW_CAP, flowProblem, isClosed } from '../../../core/domain/flows';
import { newId } from '../../../core/domain/ids';
import { findType, roleField } from '../../../core/domain/method-model';
import { sameName } from '../../../core/domain/workcal-resolve';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, settlePersonName, type PeopleRegistry, type PersonNameHolder } from '../../../core/people/fields';
import type { WorkspaceSession } from '../../workspace/session';

interface FlowRow {
  id: string;
  project_id: string;
  name: string;
  spec: string;
  enabled: number;
  since: string;
  rev: number;
  updated_at: string;
}
/** Automatisme lu, prêt à agir. */
interface Ready {
  row: FlowRow;
  spec: FlowSpec;
}

/** Un import, une synchronisation ou son annulation reprend un travail déjà fait ailleurs : il ne réveille aucun automatisme. */
const REPRISE = /^(imports|connectors)\./;
const HOUR_MS = 3_600_000;
const RUNS_LISTED = 50;
/** Exécutions gardées par projet : bien au-delà du plafond de l'heure. */
const RUNS_KEPT = 1000;
const TITLE_MAX = 200;
const UNKNOWN = 'Cet automatisme n’existe plus dans ce projet.';
const UNEXPECTED = 'Une erreur inattendue l’a arrêté.';

export class FlowService {
  constructor(private readonly s: WorkspaceSession) {}

  /** Vrai pendant qu'un automatisme agit : ses propres écritures n'en réveillent aucun. */
  private running = false;

  /* ------------------------------------------------------------------ Réglage */

  list(projectId: string): FlowsState {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const runs = this.s.db.all<{ id: string; flow: string; flow_name: string; item: string; status: FlowRun['status']; detail: string; at: string; ref: string | null; title: string | null }>(
      'SELECT r.*, i.ref, i.title FROM flow_runs r LEFT JOIN items i ON i.id = r.item WHERE r.project_id = ? ORDER BY r.at DESC, r.id DESC LIMIT ?',
      projectId, RUNS_LISTED,
    );
    return {
      projectId,
      paused: this.paused(projectId),
      usedInHour: this.used(projectId),
      capPerHour: FLOW_CAP,
      flows: this.rows(projectId).map((r) => this.view(r, def)),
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
        const { n, last } = this.s.db.get<{ n: number; last: number | null }>('SELECT COUNT(*) AS n, MAX(position) AS last FROM flows WHERE project_id = ?', project.id)!;
        if (n >= FLOWS_PER_PROJECT_MAX) throw new PosError('VALIDATION', `Un projet a ${FLOWS_PER_PROJECT_MAX} automatismes au plus : supprimez-en un.`);
        id = this.s.newEntityId();
        this.s.db.run(
          'INSERT INTO flows (id, project_id, name, spec, enabled, position, since, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
          id, project.id, p.name, spec, p.enabled === false ? 0 : 1, (last ?? 0) + 1, this.s.today(), now, who, now, who,
        );
      } else {
        const row = this.expect(project.id, id, p.rev);
        const before = readSpec(row.spec);
        const rearmed = JSON.stringify([before?.typeKey, before?.when]) !== JSON.stringify([p.spec.typeKey, p.spec.when]);
        if (rearmed) this.s.db.run('DELETE FROM flow_due WHERE flow = ?', id);
        this.s.db.run(
          'UPDATE flows SET name = ?, spec = ?, enabled = ?, since = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
          p.name, spec, p.enabled === undefined ? row.enabled : p.enabled ? 1 : 0, rearmed ? this.s.today() : row.since, now, who, id,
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
      this.s.db.run('UPDATE flows SET enabled = ?, since = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', p.enabled ? 1 : 0, p.enabled && !row.enabled ? this.s.today() : row.since, this.s.now(), this.s.actor.name, row.id);
      this.record(project.id, row.id, p.enabled ? 'flows.enabled' : 'flows.disabled', p.enabled ? 'Automatisme activé' : 'Automatisme désactivé', row.name);
      return this.list(project.id);
    });
  }

  remove(p: ApiParsedParams<'flow.remove'>): FlowsState {
    return this.s.tx(() => {
      const project = this.writable(p.projectId);
      const row = this.expect(project.id, p.id, p.rev);
      this.s.db.run('DELETE FROM flow_due WHERE flow = ?', row.id);
      this.s.db.run('DELETE FROM flows WHERE id = ?', row.id);
      this.record(project.id, row.id, 'flows.removed', 'Automatisme supprimé', row.name);
      return this.list(project.id);
    });
  }

  /* ------------------------------------------------------------------ Ce qui les réveille */

  created(item: Item): void {
    this.wake(item, (w) => w.kind === 'created');
  }

  updated(item: Item, before: Item): void {
    const changed = new Set([...Object.keys(item.fields), ...Object.keys(before.fields)].filter((k) => JSON.stringify(item.fields[k]) !== JSON.stringify(before.fields[k])));
    if (changed.size > 0) this.wake(item, (w) => w.kind === 'field' && changed.has(w.field));
  }

  moved(item: Item, to: string): void {
    this.wake(item, (w) => w.kind === 'state' && (w.to === null || w.to === to));
    if (this.running || !item.parentId) return;
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    if (!isClosed(def, item)) return;
    const parent = this.s.items.get(item.parentId);
    if (parent.deletedAt || isClosed(def, parent)) return;
    const children = this.s.db.all<{ type_key: string; state: string | null }>('SELECT type_key, state FROM items WHERE parent_id = ? AND deleted_at IS NULL', parent.id);
    if (children.every((c) => isClosed(def, { typeKey: c.type_key, state: c.state }))) this.wake(parent, (w) => w.kind === 'children');
  }

  private wake(item: Item, on: (w: FlowTrigger) => boolean): void {
    if (this.running || REPRISE.test(this.s.callInfo().method ?? '')) return;
    const ready = this.ready(item.projectId).filter((f) => f.spec.typeKey === item.typeKey && on(f.spec.when));
    if (ready.length === 0 || this.paused(item.projectId)) return;
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    for (const f of ready) this.act(f, item.id, def);
  }

  /** Échéances du jour, dans tous les projets en cours. Un projet qui ne se modifie pas ici (clos, en copie, prêté) est laissé tel quel. */
  runDue(): { done: number; failed: number } {
    const today = this.s.today();
    const count = { done: 0, failed: 0 };
    const projects = this.s.db.all<{ id: string }>(
      "SELECT DISTINCT p.id FROM projects p JOIN flows f ON f.project_id = p.id WHERE p.status = 'active' AND p.deleted_at IS NULL AND f.enabled = 1",
    );
    for (const { id } of projects) {
      if (this.paused(id) || !this.canWrite(id)) continue;
      const project = this.s.projects.get(id);
      const def = this.s.projects.methodOf(project);
      for (const f of this.ready(id)) {
        const { when, typeKey } = f.spec;
        if (when.kind !== 'due') continue;
        const type = findType(def, typeKey);
        const seen = new Set(this.s.db.all<{ k: string }>("SELECT item || ' ' || due_on AS k FROM flow_due WHERE flow = ?", f.row.id).map((r) => r.k));
        for (const { id: itemId } of this.s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND type_key = ? AND deleted_at IS NULL ORDER BY seq', id, typeKey)) {
          const item = this.s.items.get(itemId);
          const due = dueOf(type, item);
          if (due === null || isClosed(def, item) || seen.has(`${itemId} ${due}`) || !dueReached(when.days, due, today, f.row.since)) continue;
          // La marque et l'action ensemble : interrompu, il recommence ; fini, il ne recommence jamais.
          const status = this.s.tx(() => {
            const r = this.act(f, itemId, def);
            if (r !== 'capped' && r !== 'skipped') this.s.db.run('INSERT OR IGNORE INTO flow_due (project_id, flow, item, due_on) VALUES (?, ?, ?, ?)', id, f.row.id, itemId, due);
            return r;
          });
          if (status === 'done' || status === 'failed') count[status] += 1;
          if (status === 'capped') break;
        }
      }
    }
    return count;
  }

  /* ------------------------------------------------------------------ Exécution */

  private act(f: Ready, itemId: string, def: MethodDefinition): FlowRun['status'] | 'skipped' {
    const item = this.s.items.get(itemId);
    if (item.deletedAt || flowProblem(f.spec, def) !== null || !f.spec.only.every((c) => conditionHolds(c, item))) return 'skipped';
    if (this.used(item.projectId) >= FLOW_CAP) {
      // Une seule ligne par heure : la suite est tue, la première le dit.
      const told = this.s.db.get("SELECT 1 AS x FROM flow_runs WHERE project_id = ? AND status = 'capped' AND at > ?", item.projectId, this.hourAgo());
      if (!told) this.trace(f, item, 'capped', `Limite de ${FLOW_CAP} par heure atteinte : les suivants n’ont pas agi.`);
      return 'capped';
    }
    this.running = true;
    try {
      this.s.tx(() => f.spec.then.forEach((a) => this.gesture(a, f, itemId, def)));
    } catch (e) {
      // Seuls les écrits de l'automatisme sont annulés ; le geste de la personne reste.
      this.trace(f, item, 'failed', reasonOf(e));
      return 'failed';
    } finally {
      this.running = false;
    }
    this.trace(f, item, 'done', '');
    return 'done';
  }

  private gesture(a: FlowAction, f: Ready, itemId: string, def: MethodDefinition): void {
    const item = this.s.items.get(itemId);
    const set = (field: string, value: unknown) => void this.s.items.update({ id: item.id, rev: item.rev, fields: { [field]: value } as Item['fields'], correlationId: f.row.id });
    switch (a.kind) {
      case 'state':
        if (item.state !== a.to) this.s.items.transition({ id: item.id, rev: item.rev, to: a.to, comment: `Par l’automatisme « ${labelOf(f.row)} »`, correlationId: f.row.id });
        return;
      case 'value':
        return set(a.field, a.value);
      case 'person':
        return set(a.field, a.name);
      case 'date':
        return set(a.field, addDays(this.s.today(), a.days));
      case 'comment':
      case 'remind': {
        const run = this.s.itemHooks.gestures.get(a.kind);
        if (!run) throw new PosError('UNSUPPORTED', 'Ce geste n’est pas disponible ici.');
        return run(this.s, { itemId: item.id, text: fillText(a.text, item).slice(0, a.kind === 'remind' ? TITLE_MAX : undefined) });
      }
      case 'create': {
        const type = findType(def, a.typeKey);
        const from = roleField(findType(def, item.typeKey), 'assignee');
        const to = roleField(type, 'assignee');
        const due = roleField(type, 'due');
        const person = from ? item.fields[from.key] : undefined;
        this.s.items.create({
          projectId: item.projectId,
          typeKey: a.typeKey,
          title: fillText(a.title, item).slice(0, TITLE_MAX),
          fields: { ...(a.samePerson && to && typeof person === 'string' ? { [to.key]: person } : {}), ...(a.days !== null && due ? { [due.key]: addDays(this.s.today(), a.days) } : {}) },
          ...(a.child ? { parentId: item.id } : {}),
          correlationId: f.row.id,
        });
      }
    }
  }

  private trace(f: Ready, item: Item, status: FlowRun['status'], detail: string): void {
    const name = labelOf(f.row);
    this.s.db.run('INSERT INTO flow_runs (id, project_id, flow, flow_name, item, status, detail, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', newId(), item.projectId, f.row.id, name, item.id, status, detail.slice(0, 500), this.s.now());
    this.s.db.run('DELETE FROM flow_runs WHERE project_id = ? AND id NOT IN (SELECT id FROM flow_runs WHERE project_id = ? ORDER BY at DESC, id DESC LIMIT ?)', item.projectId, item.projectId, RUNS_KEPT);
    if (status === 'capped') return;
    this.s.record({
      projectId: item.projectId,
      entityKind: 'item',
      entityId: item.id,
      action: status === 'done' ? 'flows.fired' : 'flows.failed',
      data: { summary: status === 'done' ? 'Un automatisme a agi sur cet élément' : 'Un automatisme n’a pas pu agir sur cet élément', ref: item.ref, Automatisme: name },
      correlationId: f.row.id,
    });
  }

  /* ------------------------------------------------------------------ Lectures */

  private rows(projectId: string): FlowRow[] {
    return this.s.db.all<FlowRow>('SELECT * FROM flows WHERE project_id = ? ORDER BY position, id', projectId);
  }

  private ready(projectId: string): Ready[] {
    return this.rows(projectId).flatMap((row) => {
      const spec = row.enabled ? readSpec(row.spec) : null;
      return spec ? [{ row, spec }] : [];
    });
  }

  private view(r: FlowRow, def: MethodDefinition): FlowRecord {
    const spec = readSpec(r.spec);
    return { id: r.id, name: r.name, spec, enabled: r.enabled === 1, problem: spec ? flowProblem(spec, def) : 'Cet automatisme est illisible : supprimez-le, puis recréez-le.', rev: r.rev, updatedAt: r.updated_at };
  }

  private expect(projectId: string, id: string, rev: number | undefined): FlowRow {
    const row = this.s.db.get<FlowRow>('SELECT * FROM flows WHERE id = ? AND project_id = ?', id, projectId);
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
    return this.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM flow_runs WHERE project_id = ? AND status <> 'capped' AND at > ?", projectId, this.hourAgo())!.n;
  }

  private record(projectId: string, id: string, action: string, summary: string, name: string): void {
    this.s.record({ projectId, entityKind: 'flow', entityId: id, action, data: { summary, Automatisme: name } });
  }
}

/** Raison lisible d'un échec : le message, puis le détail de chaque champ refusé. */
function reasonOf(e: unknown): string {
  if (!(e instanceof PosError)) return UNEXPECTED;
  const issues = Array.isArray(e.details) ? (e.details as { message?: unknown }[]).flatMap((i) => (typeof i?.message === 'string' ? [i.message] : [])) : [];
  return [e.message, ...issues].join(' ');
}

const labelOf = (r: FlowRow): string => r.name || 'sans nom';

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
    return this.citing(name).length;
  }

  replace(from: string, to: string, correlationId: string): number {
    let n = 0;
    for (const { row, spec } of this.citing(from)) {
      if (this.s.handedBack(row.project_id)) continue; // copie rendue : elle garde le nom de l'époque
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
