/**
 * Déroulés heure par heure (D-789, D-790). Chaque geste est atomique, passe par `assertWritable` et laisse une ligne au Journal.
 *
 * Les heures réelles sont celles du geste ; seule une personne les écrit. L'élément cité (mise en production, évènement) n'est jamais
 * changé par un déroulé. Les noms des responsables ne sont pas recopiés dans le Journal, sauf au renommage d'une fiche.
 */
import type { ApiParams } from '../../../core/contracts/api';
import type { Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { CASE_ASSIGNEE_MAX } from '../../../core/domain/checklist-cases';
import { formatDateFr } from '../../../core/domain/dates';
import { stateCategory } from '../../../core/domain/method-model';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { rejectsText } from '../../../core/domain/text';
import { sameName } from '../../../core/domain/workcal-resolve';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, settlePersonName, type PeopleRegistry, type PersonNameHolder, type ProjectFilter } from '../../../core/people/fields';
import { itemMove, movedStart, type MovedRunsheet } from '../../../core/runsheets/follow';
import { durationText, launchProblem, runsheetTiming } from '../../../core/runsheets/forecast';
import { localDay } from '../../../core/reminders/personal';
import {
  compareSteps,
  RUNSHEET_DECISION_LABELS,
  RUNSHEET_KIND_LABELS,
  RUNSHEET_OFFSET_MAX,
  RUNSHEET_STEPS_MAX,
  RUNSHEET_TEXT_MAX,
  RUNSHEET_TITLE_MAX,
  RUNSHEETS_PER_PROJECT_MAX,
  runsheetState,
  type Runsheet,
  type RunsheetDecision,
  type RunsheetStep,
  type RunsheetTrack,
} from '../../../core/runsheets/model';
import { toSheet, toStep, type SheetRow, type StepRow } from '../../../core/runsheets/rows';
import { upcomingSteps, type UpcomingStep } from '../../../core/runsheets/upcoming';
import type { WorkspaceSession } from '../../workspace/session';

const SHEETS = 'SELECT r.*, i.ref AS item_ref, i.title AS item_title, i.type_key AS item_type, i.state AS item_state FROM runsheets r LEFT JOIN items i ON i.id = r.item_id AND i.project_id = r.project_id AND i.deleted_at IS NULL';
const STALE = 'Une autre personne vient de changer ce déroulé : relisez-le avant de recommencer.';

const GATE_IN_BACK = 'Un point de décision se place dans le déroulé, pas dans le retour en arrière.';

const refuse = (message: string, path?: string): never => {
  throw new PosError('VALIDATION', message, path ? [{ path, message }] : undefined);
};
/** Secondes et millisecondes retirées : un déroulé se prépare à la minute. */
const toMinute = (iso: string): string => new Date(Math.floor(Date.parse(iso) / 60_000) * 60_000).toISOString();

type StepValues = Partial<{ title: string; details: string; assignee: string | null; offset_min: number; duration_min: number; started_at: string | null; ended_at: string | null; skipped: number; decision: RunsheetDecision | null; decided_by: string | null; note: string }>;
type SheetValues = Partial<{ title: string; notes: string; start_at: string; item_id: string | null; started_at: string | null; back_at: string | null; ended_at: string | null }>;

export class RunsheetsService {
  constructor(private readonly s: WorkspaceSession) {}

  list(projectId: string, itemId?: string): Runsheet[] {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<SheetRow>(`${SHEETS} WHERE r.project_id = ?${itemId === undefined ? '' : ' AND r.item_id = ?'} ORDER BY r.start_at DESC, r.id`, projectId, ...(itemId === undefined ? [] : [itemId]));
    const steps = new Map<string, RunsheetStep[]>(rows.map((r) => [r.id, []]));
    for (const s of this.s.db.all<StepRow>('SELECT * FROM runsheet_steps WHERE project_id = ?', projectId)) steps.get(s.runsheet_id)?.push(toStep(s));
    return rows.map((r) => this.sheet(r, steps.get(r.id)!));
  }

  private sheet(r: SheetRow, steps: readonly RunsheetStep[]): Runsheet {
    const cancelled = !!r.item_state && !!r.item_type && stateCategory(this.s.projects.methodOf(this.s.projects.get(r.project_id)), r.item_type, r.item_state) === 'cancelled';
    return toSheet(r, steps, cancelled);
  }

  /** D-819 : projets actifs seulement ; une copie, ou un projet rendu, ne réclame rien ici. */
  upcoming(from: string, until: string): UpcomingStep[] {
    const open = this.s.db.all<{ id: string }>(
      "SELECT DISTINCT p.id FROM projects p JOIN runsheets r ON r.project_id = p.id WHERE p.status = 'active' AND p.deleted_at IS NULL AND r.ended_at IS NULL",
    );
    const sources = open.flatMap(({ id }) => {
      const project = this.s.projects.get(id);
      return project.copy || this.s.handedBack(id) ? [] : this.list(id).map((sheet) => ({ project, sheet }));
    });
    return upcomingSteps(sources, Date.parse(this.s.clockNow()), Date.parse(from), Date.parse(until));
  }

  private get(id: string): Runsheet {
    const row = this.s.db.get<SheetRow>(`${SHEETS} WHERE r.id = ?`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce déroulé n’existe plus.');
    return this.sheet(row, this.s.db.all<StepRow>('SELECT * FROM runsheet_steps WHERE runsheet_id = ?', id).map(toStep));
  }

  /* ------------------------------------------------------------------ Outils */

  /** Un geste sur un déroulé, à un seul instant : projet modifiable, écriture, puis le déroulé relu. */
  private act(id: string, fn: (r: Runsheet, now: string) => void): Runsheet {
    return this.s.atInstant(this.s.now(), () =>
      this.s.tx(() => {
        const r = this.get(id);
        this.s.projects.assertWritable(this.s.projects.get(r.projectId));
        fn(r, this.s.now());
        return this.get(id);
      }),
    );
  }

  private note(r: Pick<Runsheet, 'id' | 'projectId' | 'title'>, action: string, summary: string, data: Record<string, string> = {}): void {
    this.s.record({ projectId: r.projectId, entityKind: 'runsheet', entityId: r.id, action: `runsheet.${action}`, data: { ref: 'Déroulé', title: r.title, summary, ...data } });
  }

  private write(table: 'runsheets' | 'runsheet_steps', id: string, values: SheetValues | StepValues): void {
    const cols = Object.keys(values);
    this.s.db.run(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, ...Object.values(values), this.s.now(), this.s.actor.name, id);
  }

  private step(r: Runsheet, stepId: string): RunsheetStep {
    const s = r.steps.find((x) => x.id === stepId);
    if (!s) throw new PosError('NOT_FOUND', 'Cette étape n’est plus dans le déroulé.');
    return s;
  }

  private title(raw: string, what: string, kept?: string): string {
    const v = raw.trim();
    if (v === '') return refuse(`Donnez un nom ${what}.`, 'title');
    if (v.length > RUNSHEET_TITLE_MAX) return refuse(`Le nom fait ${RUNSHEET_TITLE_MAX} signes au plus.`, 'title');
    if (rejectsText(v, { kept: kept ?? null })) return refuse('Le nom contient un caractère qui ne peut pas s’écrire.', 'title');
    return v;
  }

  private text(raw: string, path: string): string {
    const v = raw.trim();
    return v.length > RUNSHEET_TEXT_MAX ? refuse(`Ce texte fait ${RUNSHEET_TEXT_MAX} signes au plus.`, path) : v;
  }

  /** Responsable : une fiche de la liste des personnes, comme un champ « personne » (D-319). */
  private person(raw: string | null | undefined, kept: string | null): string | null {
    const v = raw?.trim() ?? '';
    if (v === '') return null;
    if (v === kept) return v;
    if (v.length > CASE_ASSIGNEE_MAX) return refuse(`Le nom du responsable fait ${CASE_ASSIGNEE_MAX} signes au plus.`, 'assignee');
    if (rejectsText(v, { kept })) return refuse('Le nom du responsable contient un caractère qui ne peut pas s’écrire.', 'assignee');
    const settled = settlePersonName(this.s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY), v, 'Responsable de l’étape');
    return settled.ok ? settled.name : refuse(settled.message, 'assignee');
  }

  private item(projectId: string, itemId: string | null | undefined): string | null {
    if (!itemId) return null;
    const found = this.s.db.get('SELECT 1 FROM items WHERE id = ? AND project_id = ? AND deleted_at IS NULL', itemId, projectId);
    return found ? itemId : refuse('L’élément choisi n’est plus dans ce projet.', 'itemId');
  }

  private open(r: Runsheet): void {
    if (r.endedAt !== null) refuse('Ce déroulé est terminé : rouvrez-le pour le changer.');
  }

  /* ------------------------------------------------------------------ Préparer */

  create(p: ApiParams<'runsheet.create'>): Runsheet {
    return this.s.atInstant(this.s.now(), () =>
      this.s.tx(() => {
        const r = { ...this.insert(p.projectId, p.title, p.startAt, p.itemId, p.notes ?? '') };
        const steps = p.steps ?? [];
        if (steps.some((s) => s.track === 'back' && s.kind === 'gate')) refuse(GATE_IN_BACK);
        for (const s of steps) this.insertStep(r, { ...s, track: s.track ?? 'main', kind: s.kind ?? 'step', title: this.title(s.title, 'à l’étape'), details: this.text(s.details ?? '', 'details'), assignee: this.person(s.assignee, null) });
        this.note(r, 'created', steps.length === 0 ? 'Déroulé créé' : `Déroulé créé avec ${steps.length} étape${steps.length > 1 ? 's' : ''}`);
        return this.get(r.id);
      }),
    );
  }

  private insert(projectId: string, rawTitle: string, startAt: string, itemId: string | null | undefined, notes: string): Pick<Runsheet, 'id' | 'projectId' | 'title'> {
    this.s.projects.assertWritable(this.s.projects.get(projectId));
    const title = this.title(rawTitle, 'au déroulé');
    const n = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM runsheets WHERE project_id = ?', projectId)?.n ?? 0);
    if (n >= RUNSHEETS_PER_PROJECT_MAX) refuse(`Un projet porte au plus ${RUNSHEETS_PER_PROJECT_MAX} déroulés.`);
    const id = this.s.newEntityId();
    const [now, who] = [this.s.now(), this.s.actor.name];
    this.s.db.run(
      'INSERT INTO runsheets (id, project_id, item_id, title, notes, start_at, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
      id, projectId, this.item(projectId, itemId), title, this.text(notes, 'notes'), toMinute(startAt), now, who, now, who,
    );
    return { id, projectId, title };
  }

  private insertStep(r: Pick<Runsheet, 'id' | 'projectId'>, s: Pick<RunsheetStep, 'track' | 'kind' | 'title' | 'details' | 'assignee' | 'offsetMin' | 'durationMin'>): void {
    const [now, who] = [this.s.now(), this.s.actor.name];
    this.s.db.run(
      `INSERT INTO runsheet_steps (id, runsheet_id, project_id, track, kind, title, details, assignee, offset_min, duration_min, note, rev, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?, ?, ?, ?)`,
      this.s.newEntityId(), r.id, r.projectId, s.track, s.kind, s.title, s.details, s.assignee, s.offsetMin, s.durationMin, now, who, now, who,
    );
  }

  update(p: ApiParams<'runsheet.update'>): Runsheet {
    return this.act(p.id, (r) => {
      if (p.rev !== r.rev) throw new PosError('CONFLICT', STALE, { currentRev: r.rev });
      const startAt = toMinute(p.startAt);
      if (startAt !== r.startAt && r.startedAt !== null) refuse('Ce déroulé est lancé : son heure de début ne change plus.', 'startAt');
      const next = { title: this.title(p.title, 'au déroulé', r.title), notes: this.text(p.notes, 'notes'), start_at: startAt, item_id: p.itemId === r.itemId ? r.itemId : this.item(r.projectId, p.itemId) };
      const what = [next.title !== r.title && 'nom', next.start_at !== r.startAt && 'heure de début', next.item_id !== r.itemId && 'élément', next.notes !== r.notes && 'notes'].filter(Boolean);
      if (what.length === 0) return;
      this.write('runsheets', r.id, next);
      this.note({ ...r, title: next.title }, 'updated', `Déroulé modifié : ${what.join(', ')}`);
    });
  }

  remove(id: string): { removed: true } {
    return this.s.atInstant(this.s.now(), () =>
      this.s.tx(() => {
        const r = this.get(id);
        this.s.projects.assertWritable(this.s.projects.get(r.projectId));
        // Les étapes d'abord : le mode équipe relève chaque ligne effacée.
        this.s.db.run('DELETE FROM runsheet_steps WHERE runsheet_id = ?', id);
        this.s.db.run('DELETE FROM runsheets WHERE id = ?', id);
        this.note(r, 'removed', `Déroulé supprimé, avec ses ${r.steps.length} étape${r.steps.length > 1 ? 's' : ''}`);
        return { removed: true as const };
      }),
    );
  }

  duplicate(p: ApiParams<'runsheet.duplicate'>): Runsheet {
    return this.s.atInstant(this.s.now(), () =>
      this.s.tx(() => {
        const from = this.get(p.id);
        const copy = this.insert(from.projectId, p.title, p.startAt, from.itemLabel === null ? null : from.itemId, from.notes);
        for (const s of from.steps) this.insertStep(copy, s);
        this.note(copy, 'created', 'Déroulé créé par copie', { 'Copié de': from.title });
        return this.get(copy.id);
      }),
    );
  }

  addStep(p: ApiParams<'runsheet.addStep'>): Runsheet {
    return this.act(p.id, (r) => {
      this.open(r);
      if (p.track === 'main' && r.backAt !== null) refuse('Le retour en arrière est décidé : ajoutez l’étape au retour en arrière.');
      if (p.track === 'back' && p.kind === 'gate') refuse(GATE_IN_BACK);
      if (r.steps.length >= RUNSHEET_STEPS_MAX) refuse(`Un déroulé porte au plus ${RUNSHEET_STEPS_MAX} étapes.`);
      const title = this.title(p.title, 'à l’étape');
      this.insertStep(r, { ...p, title, details: this.text(p.details ?? '', 'details'), assignee: this.person(p.assignee, null) });
      this.note(r, 'step_added', `${RUNSHEET_KIND_LABELS[p.kind]} ajouté${p.kind === 'gate' ? '' : 'e'}`, { Étape: title });
    });
  }

  updateStep(p: ApiParams<'runsheet.updateStep'>): Runsheet {
    return this.act(p.id, (r) => {
      this.open(r);
      const s = this.step(r, p.stepId);
      if (p.rev !== s.rev) throw new PosError('CONFLICT', STALE, { currentRev: s.rev });
      if (p.offsetMin !== s.offsetMin && (s.startedAt !== null || s.endedAt !== null)) refuse('Cette étape est commencée : son heure prévue ne change plus.', 'offsetMin');
      const next = { title: this.title(p.title, 'à l’étape', s.title), details: this.text(p.details ?? s.details, 'details'), assignee: p.assignee === undefined ? s.assignee : this.person(p.assignee, s.assignee), offset_min: p.offsetMin, duration_min: p.durationMin };
      const what = [
        next.title !== s.title && 'nom',
        next.offset_min !== s.offsetMin && 'heure prévue',
        next.duration_min !== s.durationMin && 'durée',
        next.assignee !== s.assignee && 'responsable',
        next.details !== s.details && 'consignes',
      ].filter(Boolean);
      if (what.length === 0) return;
      this.write('runsheet_steps', s.id, next);
      this.note(r, 'step_updated', `Étape modifiée : ${what.join(', ')}`, { Étape: next.title });
    });
  }

  removeStep(id: string, stepId: string): Runsheet {
    return this.act(id, (r) => {
      this.open(r);
      const s = this.step(r, stepId);
      if (s.startedAt !== null || s.endedAt !== null) refuse('Cette étape est commencée : passez-la, ou annulez d’abord son heure réelle.');
      this.s.db.run('DELETE FROM runsheet_steps WHERE id = ?', s.id);
      this.note(r, 'step_removed', 'Étape supprimée', { Étape: s.title });
    });
  }

  shift(id: string, stepId: string, minutes: number): Runsheet {
    return this.act(id, (r) => {
      this.open(r);
      const from = this.step(r, stepId);
      const moved = r.steps.filter((s) => s.track === from.track && compareSteps(s, from) >= 0 && s.startedAt === null && s.endedAt === null);
      if (minutes === 0 || moved.length === 0) return refuse('Aucune étape à décaler.', 'minutes');
      if (moved.some((s) => s.offsetMin + minutes < 0)) return refuse('Une étape passerait avant le début du déroulé.', 'minutes');
      if (moved.some((s) => s.offsetMin + minutes > RUNSHEET_OFFSET_MAX)) return refuse('Une étape passerait plus de 30 jours après le début.', 'minutes');
      for (const s of moved) this.write('runsheet_steps', s.id, { offset_min: s.offsetMin + minutes });
      this.note(r, 'shifted', `${moved.length} étape${moved.length > 1 ? 's' : ''} ${minutes > 0 ? 'reculée' : 'avancée'}${moved.length > 1 ? 's' : ''} de ${durationText(minutes)}`, { 'À partir de': from.title });
    });
  }

  /* ------------------------------------------------------------------ Suivre la vague (D-833) ou l'élément préparé (D-862) */

  /** Déroulés déplacés ici et pas encore dits à l'écran, avec le début reçu. */
  private moved = new Map<string, string>();

  /**
   * L'élément change de date : ses déroulés pas encore lancés se décalent d'autant de jours, à la même heure. Dans la transaction de son écriture.
   * Un droit de modifier l'élément sans celui du pilotage laisse les déroulés à leur date.
   */
  followItem(item: Item, before: Item, undo: boolean): void {
    const rows = this.s.db.all<Pick<SheetRow, 'id' | 'project_id' | 'title' | 'start_at'>>(
      'SELECT id, project_id, title, start_at FROM runsheets WHERE item_id = ? AND project_id = ? AND started_at IS NULL AND ended_at IS NULL ORDER BY start_at, id',
      item.id, item.projectId,
    );
    if (rows.length === 0) return;
    const move = itemMove(this.s.projects.methodOf(this.s.projects.get(item.projectId)), before, item);
    if (!move || !hasTeamRight({ teamRights: this.s.teamRightsOf?.(this.s, item.projectId) ?? undefined }, 'pilotage')) return;
    for (const row of rows) {
      const startAt = movedStart(row.start_at, move);
      // « Annuler » ne ramène que ce que le déplacement avait emmené.
      if (startAt === null || (undo && !this.cameFrom(row.id, move.to, move.from))) continue;
      this.write('runsheets', row.id, { start_at: startAt });
      this.note({ id: row.id, projectId: row.project_id, title: row.title }, 'moved', `Déroulé déplacé avec ce qu’il prépare, au ${formatDateFr(localDay(new Date(startAt)))}`, move);
      if (this.s.rehearsing) continue; // un essai d'automatisme : rien à dire à l'écran
      if (undo) this.moved.delete(row.id);
      else this.moved.set(row.id, startAt);
    }
  }

  /** Ce déroulé est-il allé de `from` à `to` avec son élément, en une ou plusieurs fois ? Une annulation peut en défaire plusieurs d'un coup. */
  private cameFrom(id: string, from: string, to: string): boolean {
    const moves = this.s.db.all<{ a: string; b: string }>("SELECT json_extract(data, '$.from') AS a, json_extract(data, '$.to') AS b FROM events WHERE entity_kind = 'runsheet' AND entity_id = ? AND action = 'runsheet.moved' ORDER BY seq DESC", id);
    let day = to;
    for (const { a, b } of moves) {
      if (b !== day) continue;
      if (a === from) return true;
      day = a;
    }
    return false;
  }

  takeMoved(): MovedRunsheet[] {
    const moved = this.moved;
    this.moved = new Map();
    // Un geste annulé en entier, ou un déroulé changé depuis : il n'y a plus rien à dire.
    return [...moved]
      .flatMap(([id, startAt]) => this.s.db.all<SheetRow>('SELECT * FROM runsheets WHERE id = ? AND start_at = ?', id, startAt))
      .map((r) => ({ id: r.id, projectId: r.project_id, title: r.title, startAt: r.start_at }))
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  }

  /* ------------------------------------------------------------------ Dérouler */

  start(id: string): Runsheet {
    return this.act(id, (r, now) => {
      const problem = launchProblem(r);
      if (problem) refuse(problem);
      this.write('runsheets', r.id, { started_at: now });
      this.note(r, 'started', 'Déroulé lancé');
    });
  }

  /** L'étape peut recevoir une heure réelle : sa suite est en cours, et aucun point de décision d'avant n'attend. */
  private live(r: Runsheet, stepId: string): RunsheetStep {
    this.open(r);
    const s = this.step(r, stepId);
    if (r.startedAt === null) refuse('Lancez d’abord le déroulé.');
    if (s.track === 'back' && r.backAt === null) refuse('Le retour en arrière n’est pas décidé.');
    if (s.track === 'main' && r.backAt !== null) refuse('Le retour en arrière est décidé : suivez ses étapes.');
    if (s.endedAt !== null) refuse(s.skipped ? 'Cette étape est déjà passée.' : 'Cette étape est déjà faite.');
    return s;
  }

  private gateBefore(r: Runsheet, s: RunsheetStep): void {
    const gate = r.steps.find((g) => g.track === s.track && g.kind === 'gate' && g.id !== s.id && g.endedAt === null && compareSteps(g, s) < 0);
    if (gate) refuse(`Décidez d’abord au point « ${gate.title} ».`);
  }

  startStep(id: string, stepId: string): Runsheet {
    return this.act(id, (r, now) => {
      const s = this.live(r, stepId);
      if (s.kind === 'gate') refuse('Un point de décision se tranche : on continue, ou on revient en arrière.');
      if (s.startedAt !== null) refuse('Cette étape est déjà commencée.');
      this.gateBefore(r, s);
      this.write('runsheet_steps', s.id, { started_at: now });
      this.note(r, 'step_started', 'Étape commencée', { Étape: s.title });
    });
  }

  endStep(id: string, stepId: string): Runsheet {
    return this.act(id, (r, now) => {
      const s = this.live(r, stepId);
      if (s.kind === 'gate') refuse('Un point de décision se tranche : on continue, ou on revient en arrière.');
      if (s.startedAt === null) this.gateBefore(r, s);
      this.write('runsheet_steps', s.id, { started_at: s.startedAt ?? now, ended_at: now });
      this.note(r, 'step_ended', 'Étape faite', { Étape: s.title });
    });
  }

  skipStep(id: string, stepId: string, rawNote: string): Runsheet {
    return this.act(id, (r, now) => {
      const s = this.live(r, stepId);
      const note = this.text(rawNote, 'note');
      if (note === '') refuse('Écrivez pourquoi cette étape est passée.', 'note');
      this.write('runsheet_steps', s.id, { ended_at: now, skipped: 1, note });
      this.note(r, 'step_skipped', 'Étape passée', { Étape: s.title });
    });
  }

  decide(p: ApiParams<'runsheet.decide'>): Runsheet {
    return this.act(p.id, (r, now) => {
      const s = this.live(r, p.stepId);
      if (s.kind !== 'gate') refuse('Cette étape n’est pas un point de décision.');
      this.gateBefore(r, s);
      const note = p.note === undefined ? s.note : this.text(p.note, 'note');
      this.write('runsheet_steps', s.id, { started_at: now, ended_at: now, decision: p.decision, decided_by: this.s.actor.name, note });
      this.note(r, 'decided', `Décision : ${RUNSHEET_DECISION_LABELS[p.decision].toLowerCase()}`, { 'Point de décision': s.title });
    });
  }

  goBack(id: string): Runsheet {
    return this.act(id, (r, now) => {
      this.open(r);
      if (r.startedAt === null) refuse('Lancez d’abord le déroulé.');
      if (r.backAt !== null) refuse('Le retour en arrière est déjà décidé.');
      this.write('runsheets', r.id, { back_at: now });
      this.note(r, 'decided', 'Décision : on revient en arrière');
    });
  }

  close(id: string): Runsheet {
    return this.act(id, (r, now) => {
      this.open(r);
      if (r.startedAt === null) refuse('Lancez d’abord le déroulé.');
      const running = runsheetTiming(r, Date.parse(now)).running[0];
      if (running) refuse(`L’étape « ${running.title} » est en cours : terminez-la ou passez-la.`);
      this.write('runsheets', r.id, { ended_at: now });
      this.note(r, 'closed', r.backAt === null ? 'Déroulé terminé' : 'Déroulé terminé après un retour en arrière');
    });
  }

  /* ------------------------------------------------------------------ Se reprendre */

  reopenStep(id: string, stepId: string): Runsheet {
    return this.act(id, (r) => {
      this.open(r);
      const s = this.step(r, stepId);
      if (s.startedAt === null && s.endedAt === null) refuse('Cette étape n’est pas commencée.');
      const back = s.decision === 'back';
      if (r.backAt !== null && s.track === 'main' && !back) refuse('Le retour en arrière est décidé : corrigez plutôt les heures de cette étape.');
      if (back && r.steps.some((x) => x.track === 'back' && (x.startedAt !== null || x.endedAt !== null))) refuse('Le retour en arrière est commencé : cette décision ne s’annule plus.');
      this.write('runsheet_steps', s.id, { started_at: null, ended_at: null, skipped: 0, decision: null, decided_by: null });
      this.note(r, 'step_reopened', s.kind === 'gate' ? 'Décision annulée' : 'Étape remise à faire', { Étape: s.title });
    });
  }

  correctStep(p: ApiParams<'runsheet.correctStep'>): Runsheet {
    return this.act(p.id, (r, now) => {
      const s = this.step(r, p.stepId);
      if (p.rev !== s.rev) throw new PosError('CONFLICT', STALE, { currentRev: s.rev });
      const note = this.text(p.note, 'note');
      if (s.skipped && note === '') refuse('Écrivez pourquoi cette étape est passée.', 'note');
      const gate = s.kind === 'gate' && s.decision !== null;
      const [started, ended] = [s.startedAt !== p.startedAt, s.endedAt !== p.endedAt];
      if ((started && (s.startedAt === null || p.startedAt === null)) || (ended && (s.endedAt === null || p.endedAt === null))) refuse('Seule une heure déjà écrite se corrige.');
      if ([p.startedAt, p.endedAt].some((at) => at !== null && at > now)) refuse('Une heure réelle ne peut pas être à venir.', 'endedAt');
      const startedAt = gate ? p.endedAt : p.startedAt;
      if (startedAt !== null && p.endedAt !== null && toMinute(startedAt) > toMinute(p.endedAt)) refuse('La fin est avant le début.', 'endedAt');
      // L'écran donne des minutes : une fin dans la minute du début ne passe pas avant lui.
      const endedAt = startedAt !== null && p.endedAt !== null && startedAt > p.endedAt ? startedAt : p.endedAt;
      if (!started && !ended && note === s.note) return;
      this.write('runsheet_steps', s.id, { started_at: startedAt, ended_at: endedAt, note });
      this.note(r, 'step_corrected', started || ended ? 'Heure réelle corrigée' : 'Note écrite', { Étape: s.title });
    });
  }

  reopen(id: string): Runsheet {
    return this.act(id, (r) => {
      const state = runsheetState(r);
      if (state === 'preparation') refuse('Ce déroulé est déjà en préparation.');
      if (r.endedAt !== null) {
        this.write('runsheets', r.id, { ended_at: null });
        this.note(r, 'reopened', 'Déroulé rouvert');
        return;
      }
      const touched = (track: RunsheetTrack) => r.steps.some((s) => s.track === track && (s.startedAt !== null || s.endedAt !== null));
      if (state === 'back') {
        if (r.steps.some((s) => s.decision === 'back')) refuse('Annulez plutôt la décision, à son point de décision.');
        if (touched('back')) refuse('Une étape du retour en arrière est commencée : remettez-la d’abord à faire.');
        this.write('runsheets', r.id, { back_at: null });
        this.note(r, 'reopened', 'Retour en arrière annulé');
        return;
      }
      if (touched('main')) refuse('Une étape est déjà commencée : le déroulé ne revient pas en préparation.');
      this.write('runsheets', r.id, { started_at: null });
      this.note(r, 'reopened', 'Déroulé remis en préparation');
    });
  }
}

/** D-328 : le responsable d'une étape suit sa fiche (renommage, fusion, retrait). */
export class RunsheetAssigneeNames implements PersonNameHolder {
  readonly what = ['étape de déroulé', 'étapes de déroulé'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private rows(name: string): { id: string; runsheet_id: string; project_id: string; assignee: string }[] {
    return this.s.db
      .all<{ id: string; runsheet_id: string; project_id: string; assignee: string }>('SELECT id, runsheet_id, project_id, assignee FROM runsheet_steps WHERE assignee IS NOT NULL ORDER BY runsheet_id, offset_min, id')
      .filter((r) => sameName(r.assignee, name));
  }

  usage(name: string): number {
    return this.rows(name).filter((r) => !this.s.handedBack(r.project_id)).length;
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    const rows = this.rows(from).filter((r) => r.assignee !== to && !this.s.handedBack(r.project_id) && within?.(r.project_id) !== false);
    for (const sheetId of new Set(rows.map((r) => r.runsheet_id))) {
      const mine = rows.filter((r) => r.runsheet_id === sheetId);
      const projectId = mine[0]!.project_id;
      this.s.projects.assertLentConfirmed({ id: projectId });
      for (const r of mine) this.s.db.run('UPDATE runsheet_steps SET assignee = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', to, this.s.now(), this.s.actor.name, r.id);
      const title = this.s.db.get<{ title: string }>('SELECT title FROM runsheets WHERE id = ?', sheetId)?.title ?? '';
      this.s.record({
        projectId,
        entityKind: 'runsheet',
        entityId: sheetId,
        action: 'runsheet.step_updated',
        data: { ref: 'Déroulé', title, summary: `Responsable d’étape : « ${from} » devient « ${to} »`, 'Responsable avant': from, 'Responsable après': to },
        correlationId,
      });
    }
    return rows.length;
  }
}
