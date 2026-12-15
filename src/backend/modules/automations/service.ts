/**
 * Service des boutons du Kanban (T11a, UC-16, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par geste (genre
 * `automation`), identifiants de bouton créés par `session.newEntityId()` (imposés au rejeu), identifiant d'exécution **dérivé de sa clé**
 * (`runIdFor`) : deux postes qui réclament la même clé convergent sur une seule ligne.
 *
 * **Aucune méthode ne déclenche de geste** : un bouton pressé chez le poste A produit chez lui des écritures ordinaires (déplacer, cocher…)
 * par les méthodes existantes ; le poste B reçoit ces écritures et la ligne d'exécution, et n'exécute rien.
 *
 * Règles de rejeu. **Toujours** (origine, point, rejeu d'une opération reçue) : le projet existe et n'est pas une copie partielle ; les
 * identifiants désignés (bouton, exécution, carte, colonne, modèle) sont ceux **du projet annoncé** (une opération forgée, acceptée au
 * point, ne doit jamais toucher un autre projet) ; la forme des gestes et du bilan ; la machine d'états d'une exécution. **À l'origine
 * seulement** : projet modifiable (clos, archivé, prêté sans accord → refus), plafonds, bouton pausé ou mis de côté, date du poste.
 * Résumés du Journal : aucune référence quand l'entité est une exécution ou un bouton, aucun titre, aucun nom de bouton, aucun nombre
 * (le nom et les nombres vont dans des clés lisibles de `data`).
 */
import { PosError } from '../../../core/contracts/errors';
import type { AutomationState, ButtonRecord, CardRepeatRecord, DueOccurrenceRecord, DueRepeatRecord, RunRecord } from '../../../core/contracts/api/automations';
import type { Item, Project } from '../../../core/contracts/entities';
import { BUTTONS_PER_BOARD_MAX, CARD_REPEATS_PER_BOARD_MAX, DUE_OCCURRENCES_LISTED_MAX, RUNS_LISTED_MAX, RUNS_WITH_EFFECTS_MAX, TODAY_SKEW_DAYS } from '../../../core/domain/automation-limits';
import {
  canTransitionRun,
  effectsFit,
  isNearDay,
  parseEffects,
  readSpec,
  runIdFor,
  serializeSpec,
  validateButtonName,
  validateSpec,
  type ButtonScope,
  type RunKind,
  type RunStatus,
} from '../../../core/domain/automation-steps';
import { dueKeyOf, readRule, repeatModeOf, validateRule, WORKDAY_BOUNDS_MESSAGE, type RepeatRule } from '../../../core/domain/automation-dates';
import { isOccurrenceOf, isWorkdayOccurrence, judgeModeChange, readRepeat, templateAssigneeOf, validateRepeat, type StoredRepeat } from '../../../core/domain/automation-repeat';
import { readCalendarOf } from '../workcal/read';
import { isIsoDate } from '../../../core/domain/dates';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { ACTION_DELETED, ACTION_DUE_CHANGED, ACTION_NOT_CARRIER, hasDoneState, isStatusType, NO_DONE_STATE, NOT_AT_DONE_STATE, UNKNOWN_TYPE } from '../../../core/domain/status-repeat';
import type { WorkspaceSession } from '../../workspace/session';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, settlePersonName, type PeopleRegistry, type PersonNameHolder } from '../../../core/people/fields';
import { sameName } from '../../../core/domain/workcal-resolve';

interface ButtonRow {
  id: string;
  project_id: string;
  view_key: string;
  scope: ButtonScope;
  title: string;
  steps: string;
  paused: number;
  archived_at: string | null;
}
interface DueRepeatRow {
  series: string;
  project_id: string;
  view_key: string;
  target_card: string;
  unit: string;
  every: number;
  anchor_day: number;
  paused: number;
  archived_at: string | null;
}
interface CardRepeatRow {
  id: string;
  project_id: string;
  view_key: string;
  template_id: string;
  target_column: string;
  unit: string;
  every: number;
  first_on: string;
  due_offset: number | null;
  paused: number;
  archived_at: string | null;
}
interface DueOccurrenceRow {
  id: string;
  series: string;
  card: string;
  next_card: string;
  due_on: string;
  undone: number;
  created_at: string;
  created_by: string;
  account: string;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
interface RunRow {
  id: string;
  project_id: string;
  source_kind: RunKind;
  source_id: string;
  target_card: string;
  occurrence_on: string;
  status: RunStatus;
  effects: string;
  started_at: string;
  started_by: string;
  started_account: string;
  started_station: string;
  finished_at: string | null;
  undone_at: string | null;
  undone_by: string | null;
}

const UNKNOWN_BUTTON = 'Ce bouton n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';
const UNKNOWN_REPEAT = 'Cette répétition n’existe pas dans ce projet : rouvrez la carte et recommencez.';
const UNKNOWN_CARD_REPEAT = 'Cette répétition n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';
const UNKNOWN_RUN = 'Cette exécution n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';
const SUMMARY = {
  added: (scope: ButtonScope) => (scope === 'card' ? 'Bouton de carte ajouté' : 'Bouton de tableau ajouté'),
  saved: (scope: ButtonScope) => (scope === 'card' ? 'Bouton de carte modifié' : 'Bouton de tableau modifié'),
  archived: 'Bouton mis de côté',
  restored: 'Bouton remis en service',
  projectPaused: 'Automatisations du projet mises en pause',
  projectResumed: 'Automatisations du projet reprises',
  buttonPaused: 'Bouton mis en pause',
  buttonResumed: 'Bouton remis en marche',
  dueSet: 'Échéance qui se répète réglée',
  dueRemoved: 'Échéance qui se répète mise de côté',
  repeatAdded: 'Carte qui se répète ajoutée',
  repeatSaved: 'Carte qui se répète modifiée',
  repeatArchived: 'Carte qui se répète mise de côté',
  repeatRestored: 'Carte qui se répète remise en service',
  // CAL-l (D-184 QL-3) : changement explicite de la façon de compter, sans date (la prochaine date peut dire un jour de travail d'une personne).
  repeatMode: (unit: string) => `Carte qui se répète : compte désormais en jours ${repeatModeOf(unit as never) === 'workday' ? 'de travail' : 'du calendrier'}`,
  dueMode: (unit: string, ref: string) => `Échéance qui se répète : compte désormais en jours ${repeatModeOf(unit as never) === 'workday' ? 'de travail' : 'du calendrier'} sur ${ref}`,
} as const;
const MODE_CLOCK_MESSAGE = 'La date du poste est invalide ou trop éloignée de l’horloge : vérifiez la date de l’ordinateur.';

export class AutomationService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /**
   * Le point décide, le rejeu reçu applique (règle de `labels/service.ts`, `boards/templates.ts`) : à l'origine et au point on juge ; une opération déjà acceptée
   * par le point et rejouée sur un autre poste (`'received'`) est appliquée telle quelle.
   */
  private get decides(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  /** Répétition de cartes lue pour le contrôle de sa façon de compter. */
  private storedCardRepeat(row: CardRepeatRow | undefined): StoredRepeat {
    if (!row) return null;
    const rule = readRepeat(row.unit, row.every, row.first_on, row.due_offset);
    if (!rule) return 'unreadable';
    return { unit: rule.unit, state: row.archived_at !== null ? 'aside' : row.paused === 1 ? 'paused' : 'active' };
  }

  /** Date la plus récente à laquelle une carte de cette répétition a été faite (toute ligne d'exécution) ; `null` : aucune. */
  private lastDoneOn(repeatId: string): string | null {
    return this.s.db.get<{ last: string | null }>(`SELECT MAX(occurrence_on) AS last FROM automation_runs WHERE source_kind = 'repeat' AND source_id = ?`, repeatId)?.last ?? null;
  }

  /** Projet de l'appel ; copie partielle refusée toujours ; modifiable seulement à l'origine (clos, archivé, prêté sans accord). */
  private project(projectId: string, write: boolean): Project {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses boutons ne se règlent pas.');
    if (write && !this.replayed) this.s.projects.assertWritable(project);
    return project;
  }

  private button(projectId: string, id: string): ButtonRow {
    const row = this.s.db.get<ButtonRow>('SELECT * FROM automation_buttons WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN_BUTTON, { id });
    return row;
  }

  private run(projectId: string, id: string): RunRow {
    const row = this.s.db.get<RunRow>('SELECT * FROM automation_runs WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN_RUN, { id });
    return row;
  }

  private card(projectId: string, id: string): Item {
    const item = this.s.items.get(id);
    if (item.projectId !== projectId) throw new PosError('NOT_FOUND', 'Cette carte n’existe pas dans ce projet.', { id });
    return item;
  }

  private toButton(r: ButtonRow): ButtonRecord {
    return { id: r.id, viewKey: r.view_key, scope: r.scope, title: r.title, spec: readSpec(r.steps, r.scope), paused: r.paused === 1, archivedAt: r.archived_at };
  }

  private toRun(r: RunRow, titles: Map<string, string>, withEffects: boolean): RunRecord {
    return {
      id: r.id,
      sourceKind: r.source_kind,
      sourceId: r.source_id,
      buttonTitle: titles.get(r.source_id) ?? '',
      cardId: r.target_card === '' ? null : r.target_card,
      occurrenceOn: r.occurrence_on,
      status: r.status,
      effects: withEffects && r.effects !== '' ? parseEffects(r.effects) : null,
      startedAt: r.started_at,
      startedBy: r.started_by,
      startedStation: r.started_station,
      mine: r.started_account === this.s.actor.id,
      finishedAt: r.finished_at,
      undoneAt: r.undone_at,
      undoneBy: r.undone_by,
    };
  }

  private state(projectId: string): AutomationState {
    const buttons = this.s.db.all<ButtonRow>('SELECT * FROM automation_buttons WHERE project_id = ? ORDER BY id', projectId);
    const titles = new Map(buttons.map((b) => [b.id, b.title]));
    const runs = this.s.db.all<RunRow>('SELECT * FROM automation_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT ?', projectId, RUNS_LISTED_MAX);
    const keep = new Set(this.s.db.all<{ id: string }>('SELECT id FROM automation_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT ?', projectId, RUNS_WITH_EFFECTS_MAX).map((r) => r.id));
    const paused = this.s.db.get<{ paused: number }>('SELECT paused FROM automation_settings WHERE project_id = ?', projectId)?.paused === 1;
    const repeats = this.s.db.all<DueRepeatRow>('SELECT * FROM automation_due_repeats WHERE project_id = ? ORDER BY series', projectId);
    const occurrences = this.s.db.all<DueOccurrenceRow>('SELECT * FROM automation_due_occurrences WHERE project_id = ? ORDER BY due_on DESC, id DESC LIMIT ?', projectId, DUE_OCCURRENCES_LISTED_MAX);
    return {
      projectId,
      paused,
      buttons: buttons.map((b) => this.toButton(b)),
      runs: runs.map((r) => this.toRun(r, titles, keep.has(r.id))),
      dueRepeats: repeats.flatMap((r) => this.toRepeat(r)),
      cardRepeats: this.s.db.all<CardRepeatRow>('SELECT * FROM automation_card_repeats WHERE project_id = ? ORDER BY id', projectId).map((r) => this.toCardRepeat(r)),
      dueOccurrences: occurrences.map((o): DueOccurrenceRecord => ({ id: o.id, series: o.series, cardId: o.card, nextCardId: o.next_card, dueOn: o.due_on, undone: o.undone === 1, doneAt: o.created_at })),
    };
  }

  private toCardRepeat(r: CardRepeatRow): CardRepeatRecord {
    const rule = readRepeat(r.unit, r.every, r.first_on, r.due_offset);
    return {
      id: r.id,
      viewKey: r.view_key,
      templateId: r.template_id,
      column: r.target_column,
      unit: rule?.unit ?? 'month',
      every: rule?.every ?? 1,
      firstOn: rule?.firstOn ?? '',
      dueOffset: rule?.dueOffset ?? null,
      paused: r.paused === 1,
      archivedAt: r.archived_at,
      readable: rule !== null,
      lastOn: this.s.db.get<{ last: string | null }>(`SELECT MAX(occurrence_on) AS last FROM automation_runs WHERE source_kind = 'repeat' AND source_id = ?`, r.id)?.last ?? null,
    };
  }

  /** Une règle illisible (contenu discordant reçu) n'est pas rendue : elle ne bloque rien (lecture tolérante). */
  private toRepeat(r: DueRepeatRow): DueRepeatRecord[] {
    const rule = readRule(r.unit, r.every, r.anchor_day);
    return rule ? [{ series: r.series, cardId: r.target_card, viewKey: r.view_key, unit: rule.unit, every: rule.every, anchorDay: rule.anchorDay, paused: r.paused === 1, archivedAt: r.archived_at }] : [];
  }

  list(projectId: string): AutomationState {
    this.s.projects.get(projectId);
    return this.state(projectId);
  }

  /** Vue Kanban du projet, et colonne ou modèle désignés par un geste : ceux de **ce** projet (refus en entier sinon). */
  private checkReferences(project: Project, viewKey: string, spec: ReturnType<typeof validateSpec> & { ok: true }): void {
    const def = this.s.projects.methodOf(project);
    if (!def.views.some((v) => v.key === viewKey && v.kind === 'kanban')) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    const { target, steps } = spec.value;
    const columns = new Set<string>();
    if (target.kind === 'column' || target.kind === 'new') columns.add(target.column);
    for (const st of steps) if (st.kind === 'move') columns.add(st.column);
    for (const id of columns) {
      const row = this.s.db.get<{ id: string }>('SELECT id FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', id, project.id, viewKey);
      if (!row) throw new PosError('NOT_FOUND', 'Une colonne choisie n’existe pas dans ce tableau.', { id });
    }
    if (target.kind === 'new') {
      const row = this.s.db.get<{ id: string }>('SELECT id FROM board_card_templates WHERE id = ? AND project_id = ?', target.template, project.id);
      if (!row) throw new PosError('NOT_FOUND', 'Le modèle de carte choisi n’existe pas dans ce projet.', { id: target.template });
    }
  }

  saveButton(p: { projectId: string; id?: string | undefined; viewKey: string; scope: ButtonScope; title: string; spec: unknown }): AutomationState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const name = validateButtonName(p.title);
      if (!name.ok) throw new PosError('VALIDATION', name.message, [{ path: 'title', message: name.message }]);
      const spec = validateSpec(p.spec, p.scope);
      if (!spec.ok) throw new PosError('VALIDATION', spec.message, [{ path: 'spec', message: spec.message }]);
      this.checkReferences(project, p.viewKey, spec);
      // D-328 : la personne d'une étape « responsable » est une fiche de la liste des personnes (comme un champ « personne », D-319).
      const registry = this.s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY);
      const steps = spec.value.steps.map((st) => {
        if (st.kind !== 'assignee' || st.who !== 'person' || st.name === undefined) return st;
        const settled = settlePersonName(registry, st.name, 'Responsable donné par le bouton', { lenient: this.replayed });
        if (!settled.ok) throw new PosError('VALIDATION', settled.message, [{ path: 'spec', message: settled.message }]);
        return { ...st, name: settled.name };
      });
      const text = serializeSpec({ ...spec.value, steps });
      const now = this.s.now();
      const who = this.s.actor.name;
      if (p.id !== undefined) {
        const row = this.button(project.id, p.id);
        if (row.scope !== p.scope || row.view_key !== p.viewKey) throw new PosError('VALIDATION', 'Un bouton garde sa portée et son tableau : créez-en un autre.');
        this.s.db.run('UPDATE automation_buttons SET title = ?, steps = ?, updated_at = ?, updated_by = ? WHERE id = ?', name.value, text, now, who, row.id);
        this.record(project.id, project.id, 'automation.button_saved', SUMMARY.saved(p.scope), { Bouton: name.value });
        return this.state(project.id);
      }
      if (!this.replayed) {
        const active = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM automation_buttons WHERE project_id = ? AND view_key = ? AND archived_at IS NULL', project.id, p.viewKey)?.n ?? 0);
        if (active >= BUTTONS_PER_BOARD_MAX) throw new PosError('VALIDATION', `Un tableau porte ${BUTTONS_PER_BOARD_MAX} boutons au plus : mettez-en un de côté avant d’en ajouter un autre.`);
      }
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO automation_buttons (id, project_id, view_key, scope, title, steps, paused, archived_at, archived_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?, ?)`,
        id, project.id, p.viewKey, p.scope, name.value, text, now, who, now, who,
      );
      this.record(project.id, project.id, 'automation.button_added', SUMMARY.added(p.scope), { Bouton: name.value });
      return this.state(project.id);
    });
  }

  setArchived(projectId: string, id: string, archived: boolean): AutomationState {
    return this.s.tx(() => {
      const project = this.project(projectId, true);
      const row = this.button(project.id, id);
      const now = this.s.now();
      const who = this.s.actor.name;
      // Valeurs absolues : mettre de côté deux fois, ou remettre deux fois, donne le même état.
      if (archived) this.s.db.run('UPDATE automation_buttons SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, row.id);
      else this.s.db.run('UPDATE automation_buttons SET archived_at = NULL, archived_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, row.id);
      this.record(project.id, project.id, archived ? 'automation.button_archived' : 'automation.button_restored', archived ? SUMMARY.archived : SUMMARY.restored, { Bouton: row.title });
      return this.state(project.id);
    });
  }

  setPaused(projectId: string, buttonId: string | null, paused: boolean): AutomationState {
    return this.s.tx(() => {
      const project = this.project(projectId, true);
      const now = this.s.now();
      const who = this.s.actor.name;
      if (buttonId !== null) {
        const row = this.button(project.id, buttonId);
        this.s.db.run('UPDATE automation_buttons SET paused = ?, updated_at = ?, updated_by = ? WHERE id = ?', paused ? 1 : 0, now, who, row.id);
        this.record(project.id, project.id, paused ? 'automation.button_paused' : 'automation.button_resumed', paused ? SUMMARY.buttonPaused : SUMMARY.buttonResumed, { Bouton: row.title });
      } else {
        this.s.db.run(
          `INSERT INTO automation_settings (project_id, paused, updated_at, updated_by) VALUES (?, ?, ?, ?)
           ON CONFLICT (project_id) DO UPDATE SET paused = excluded.paused, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          project.id, paused ? 1 : 0, now, who,
        );
        this.record(project.id, project.id, paused ? 'automation.project_paused' : 'automation.project_resumed', paused ? SUMMARY.projectPaused : SUMMARY.projectResumed, {});
      }
      return this.state(project.id);
    });
  }

  beginRun(p: { projectId: string; sourceKind: 'button' | 'due' | 'repeat'; sourceId: string; cardId?: string | undefined; occurrenceOn: string; today: string; station: string }): RunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      if (p.sourceKind === 'due') return this.beginDueRun(project, p);
      if (p.sourceKind === 'repeat') return this.beginRepeatRun(project, p);
      if (!UUID.test(p.occurrenceOn)) throw new PosError('VALIDATION', 'Identifiant invalide (forme d’un identifiant créé par l’application attendue) : rien n’a été appliqué.');
      const button = this.button(project.id, p.sourceId);
      // Un bouton de carte est pressé sur une carte du projet ; un bouton de tableau, sur aucune carte précise (toujours, même au rejeu).
      if ((button.scope === 'card') !== (p.cardId !== undefined)) throw new PosError('VALIDATION', 'Ce bouton ne se presse pas ainsi : un bouton de carte se presse sur une carte, un bouton de tableau sur le tableau.');
      const card = p.cardId === undefined ? null : this.card(project.id, p.cardId);
      const id = runIdFor('button', button.id, p.occurrenceOn);
      const existing = this.s.db.get<RunRow>('SELECT * FROM automation_runs WHERE id = ?', id);
      if (!this.replayed) {
        if (card?.deletedAt) throw new PosError('IMMUTABLE', 'Cette carte est supprimée : restaurez-la avant d’utiliser un bouton.');
        if (button.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce bouton est mis de côté : remettez-le en service avant de l’utiliser.');
        if (button.paused === 1) throw new PosError('IMMUTABLE', 'Ce bouton est en pause : reprenez-le avant de l’utiliser.');
        if (!isIsoDate(p.today)) throw new PosError('VALIDATION', 'La date du poste est invalide.');
        if (existing) throw new PosError('CONFLICT', 'Cette exécution a déjà été faite.');
      }
      this.claim(project.id, id, existing, { kind: 'button', sourceId: button.id, card: card?.id ?? '', occurrenceOn: p.occurrenceOn, station: p.station });
      const summary = card ? `Bouton utilisé sur ${card.ref}` : 'Bouton du tableau utilisé';
      this.record(project.id, card?.id ?? project.id, 'automation.run_started', summary, { Bouton: button.title, ...(card ? { ref: card.ref } : {}) });
      return this.toRun(this.run(project.id, id), new Map([[button.id, button.title]]), true);
    });
  }

  /** T11b : règle de l'échéance qui se répète d'une carte (valeur absolue). `null` : mise de côté, jamais supprimée. */
  setDueRepeat(p: { projectId: string; itemId: string; rule: unknown; paused?: boolean | undefined; modeChange?: true | undefined }): AutomationState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const item = this.card(project.id, p.itemId);
      const now = this.s.now();
      const who = this.s.actor.name;
      const existing = this.s.db.get<DueRepeatRow>(
        'SELECT * FROM automation_due_repeats WHERE project_id = ? AND target_card = ? ORDER BY (archived_at IS NULL) DESC, created_at DESC LIMIT 1',
        project.id, item.id,
      );
      if (p.rule === null) {
        if (existing && existing.archived_at === null) {
          this.s.db.run('UPDATE automation_due_repeats SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ? WHERE series = ?', now, who, now, who, existing.series);
          this.record(project.id, item.id, 'automation.due_removed', `${SUMMARY.dueRemoved} sur ${item.ref}`, { ref: item.ref });
        }
        return this.state(project.id);
      }
      const rule: RepeatRule | null = (() => {
        const r = validateRule(p.rule);
        if (!r.ok) throw new PosError('VALIDATION', r.message, [{ path: 'rule', message: r.message }]);
        return r.value;
      })();
      const def = this.s.projects.methodOf(project);
      const type = findType(def, item.typeKey);
      const view = def.views.find((v) => v.kind === 'kanban' && v.typeKeys.includes(item.typeKey));
      if (!view) throw new PosError('VALIDATION', 'Cette carte n’est dans aucun tableau : son échéance ne se répète pas.');
      if (!this.replayed) {
        if (item.deletedAt) throw new PosError('IMMUTABLE', 'Cette carte est supprimée : restaurez-la avant de régler sa répétition.');
        if (!type || (type.workflow && !hasDoneState(def, type.key))) throw new PosError('VALIDATION', !type ? UNKNOWN_TYPE : NO_DONE_STATE);
        const key = dueKeyOf(type);
        if (!key || !isIsoDate(item.fields[key])) throw new PosError('VALIDATION', 'Donnez d’abord une échéance à la carte : la répétition part de cette date.');
        // En jours de travail, l'échéance de la carte va de 2000-01-01 à 2999-12-31 (CAL-l).
        if (rule.unit === 'workday' && (String(item.fields[key]) < '2000-01-01' || String(item.fields[key]) > '2999-12-31')) throw new PosError('VALIDATION', WORKDAY_BOUNDS_MESSAGE);
      }
      // Façon de compter (CAL-l, D-184 QL-3) : changement implicite refusé, explicite contrôlé sans calendrier ; à l'origine et au point.
      const stored: StoredRepeat = !existing ? null : readRule(existing.unit, existing.every, existing.anchor_day) === null ? 'unreadable' : { unit: readRule(existing.unit, existing.every, existing.anchor_day)!.unit, state: existing.archived_at !== null ? 'aside' : existing.paused === 1 ? 'paused' : 'active' };
      if (this.decides) {
        const advanced = p.modeChange === true && (!existing || existing.archived_at !== null) && this.s.db.get('SELECT 1 AS x FROM automation_due_occurrences WHERE project_id = ? AND card = ? AND undone = 0', project.id, item.id) !== undefined;
        const judged = judgeModeChange({ kind: 'due', stored, unit: rule.unit, modeChange: p.modeChange === true, advancedFromCard: advanced });
        if (!judged.ok) throw new PosError('VALIDATION', judged.why, [{ path: 'rule', message: judged.why }]);
      }
      const modeChanged = p.modeChange === true && stored !== null && stored !== 'unreadable' && repeatModeOf(stored.unit) !== repeatModeOf(rule.unit);
      if (existing) {
        this.s.db.run(
          'UPDATE automation_due_repeats SET unit = ?, every = ?, anchor_day = ?, paused = ?, archived_at = NULL, archived_by = NULL, view_key = ?, updated_at = ?, updated_by = ? WHERE series = ?',
          rule.unit, rule.every, rule.anchorDay, (p.paused ?? (existing.archived_at === null ? existing.paused === 1 : false)) ? 1 : 0, view.key, now, who, existing.series,
        );
      } else {
        this.s.db.run(
          `INSERT INTO automation_due_repeats (series, project_id, view_key, target_card, unit, every, anchor_day, paused, archived_at, archived_by, created_at, created_by, updated_at, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)`,
          this.s.newEntityId(), project.id, view.key, item.id, rule.unit, rule.every, rule.anchorDay, p.paused ? 1 : 0, now, who, now, who,
        );
      }
      this.record(project.id, item.id, 'automation.due_set', modeChanged ? SUMMARY.dueMode(rule.unit, item.ref) : `${SUMMARY.dueSet} sur ${item.ref}`, { ref: item.ref });
      return this.state(project.id);
    });
  }

  /** T11c : une carte qui se répète est créée à l'ouverture du tableau. La clé est la répétition + la date de l'occurrence : une date ne donne jamais deux cartes. */
  private beginRepeatRun(project: Project, p: { sourceId: string; cardId?: string | undefined; occurrenceOn: string; today: string; station: string }): RunRecord {
    const repeat = this.s.db.get<CardRepeatRow>('SELECT * FROM automation_card_repeats WHERE id = ? AND project_id = ?', p.sourceId, project.id);
    if (!repeat) throw new PosError('NOT_FOUND', UNKNOWN_CARD_REPEAT, { id: p.sourceId });
    if (p.cardId !== undefined) throw new PosError('VALIDATION', 'Une carte qui se répète ne se réclame sur aucune carte : la carte n’existe pas encore.');
    if (!isIsoDate(p.occurrenceOn)) throw new PosError('VALIDATION', 'La date de la carte à créer est invalide : rien n’a été créé.');
    const id = runIdFor('repeat', repeat.id, p.occurrenceOn);
    const existing = this.s.db.get<RunRow>('SELECT * FROM automation_runs WHERE id = ?', id);
    if (!this.replayed) {
      if (!isIsoDate(p.today) || !isNearDay(p.today, this.s.now().slice(0, 10), TODAY_SKEW_DAYS)) throw new PosError('VALIDATION', 'La date du poste est invalide ou trop éloignée de l’horloge : vérifiez la date de l’ordinateur.');
      if (this.s.db.get<{ paused: number }>('SELECT paused FROM automation_settings WHERE project_id = ?', project.id)?.paused === 1) throw new PosError('IMMUTABLE', 'Les automatisations du projet sont en pause : aucune carte n’est créée.');
      if (repeat.archived_at !== null) throw new PosError('IMMUTABLE', 'Cette répétition est mise de côté : aucune carte n’est créée.');
      if (repeat.paused === 1) throw new PosError('IMMUTABLE', 'Cette répétition est en pause : aucune carte n’est créée.');
      const rule = readRepeat(repeat.unit, repeat.every, repeat.first_on, repeat.due_offset);
      if (!rule) throw new PosError('VALIDATION', 'Cette répétition est illisible : mettez-la de côté et recréez-la.');
      // Une date future ou hors de la cadence ne se réclame pas : sinon un compte limité réclamerait d'avance les dates à venir et bloquerait la répétition pour tous.
      if (p.occurrenceOn > p.today) throw new PosError('VALIDATION', 'Cette date n’est pas encore venue : aucune carte n’est créée.');
      if (rule.unit === 'workday') {
        // CAL-l (D-184 QL-1) : le serveur résout lui-même le calendrier de la personne responsable de la carte créée (modèle, sinon valeur par défaut du champ), sinon de
        // l'équipe, et les jours portés pour un projet emprunté ; jamais un calendrier envoyé par l'écran.
        const done = this.s.db.all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' AND source_id = ?`, repeat.id).map((r) => r.occurrence_on);
        const tpl = this.s.db.get<{ type_key: string; fields: string }>('SELECT type_key, fields FROM board_card_templates WHERE id = ? AND project_id = ?', repeat.template_id, project.id);
        let who: string | null = null;
        if (tpl) {
          try {
            const fields = JSON.parse(tpl.fields) as unknown;
            who = templateAssigneeOf(this.s.projects.methodOf(project), tpl.type_key, typeof fields === 'object' && fields !== null ? (fields as Record<string, unknown>) : {});
          } catch {
            who = null;
          }
        }
        let calendar;
        try {
          calendar = readCalendarOf(this.s.db, who, { asOf: p.today, projectId: project.id }).calendar;
        } catch (e) {
          if (e instanceof PosError) throw e; // copie illisible : `carried_unreadable`, rien n'est écrit, jamais les jours de l'emprunteur
          throw new PosError('VALIDATION', 'Les jours de travail n’ont pas pu être lus : aucune carte n’est créée.');
        }
        if (!isWorkdayOccurrence(rule, calendar, p.occurrenceOn, done)) throw new PosError('VALIDATION', 'Cette date n’est pas une date de la répétition : aucune carte n’est créée.');
      } else if (!isOccurrenceOf(rule, p.occurrenceOn)) throw new PosError('VALIDATION', 'Cette date n’est pas une date de la répétition : aucune carte n’est créée.');
      if (!this.s.db.get('SELECT id FROM board_card_templates WHERE id = ? AND project_id = ? AND archived_at IS NULL', repeat.template_id, project.id)) throw new PosError('IMMUTABLE', 'Le modèle de carte de cette répétition n’existe plus ou est mis de côté : aucune carte n’est créée.');
      if (existing) throw new PosError('CONFLICT', 'Cette répétition a déjà été faite pour cette date.');
    }
    this.claim(project.id, id, existing, { kind: 'repeat', sourceId: repeat.id, card: '', occurrenceOn: p.occurrenceOn, station: p.station });
    this.record(project.id, project.id, 'automation.repeat_started', 'Carte qui se répète : création commencée', {});
    return this.toRun(this.run(project.id, id), new Map(), true);
  }

  /** T11c : créer ou modifier une carte qui se répète (valeurs absolues) ; le modèle et la colonne sont ceux de ce projet. */
  saveRepeat(p: { projectId: string; id?: string | undefined; viewKey: string; templateId: string; column: string; unit: string; every: number; firstOn: string; dueOffset: number | null; paused?: boolean | undefined; modeChangeOn?: string | undefined }): AutomationState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const v = validateRepeat({ unit: p.unit, every: p.every, firstOn: p.firstOn, dueOffset: p.dueOffset });
      if (!v.ok) throw new PosError('VALIDATION', v.message, [{ path: 'repeat', message: v.message }]);
      const def = this.s.projects.methodOf(project);
      if (!def.views.some((x) => x.key === p.viewKey && x.kind === 'kanban')) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey: p.viewKey });
      const tpl = this.s.db.get<{ id: string; archived_at: string | null }>('SELECT id, archived_at FROM board_card_templates WHERE id = ? AND project_id = ?', p.templateId, project.id);
      if (!tpl) throw new PosError('NOT_FOUND', 'Le modèle de carte choisi n’existe pas dans ce projet.', { id: p.templateId });
      if (p.column !== '' && !this.s.db.get('SELECT id FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.column, project.id, p.viewKey)) throw new PosError('NOT_FOUND', 'La colonne choisie n’existe pas dans ce tableau.', { id: p.column });
      if (!this.replayed && tpl.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de carte est mis de côté : choisissez-en un autre.');
      const now = this.s.now();
      const who = this.s.actor.name;
      if (p.id !== undefined) {
        const row = this.s.db.get<CardRepeatRow>('SELECT * FROM automation_card_repeats WHERE id = ? AND project_id = ?', p.id, project.id);
        if (!row) throw new PosError('NOT_FOUND', UNKNOWN_CARD_REPEAT, { id: p.id });
        if (row.view_key !== p.viewKey) throw new PosError('VALIDATION', 'Une répétition garde son tableau : créez-en une autre.');
        // Façon de compter (CAL-l, D-184 QL-3) : un changement implicite est refusé, un changement explicite (marque) est contrôlé sans calendrier ; à l'origine et au point.
        const stored = this.storedCardRepeat(row);
        const marked = p.modeChangeOn !== undefined;
        if (this.decides) {
          if (marked && !this.replayed && !isNearDay(p.modeChangeOn!, this.s.now().slice(0, 10), TODAY_SKEW_DAYS)) throw new PosError('VALIDATION', MODE_CLOCK_MESSAGE);
          const judged = judgeModeChange({ kind: 'card', stored, unit: v.value.unit, firstOn: v.value.firstOn, modeChangeOn: p.modeChangeOn ?? null, lastOn: this.lastDoneOn(row.id) });
          if (!judged.ok) throw new PosError('VALIDATION', judged.why, [{ path: 'repeat', message: judged.why }]);
        }
        const modeChanged = marked && stored !== null && stored !== 'unreadable' && repeatModeOf(stored.unit) !== repeatModeOf(v.value.unit);
        this.s.db.run(
          'UPDATE automation_card_repeats SET template_id = ?, target_column = ?, unit = ?, every = ?, first_on = ?, due_offset = ?, paused = ?, updated_at = ?, updated_by = ? WHERE id = ?',
          p.templateId, p.column, v.value.unit, v.value.every, v.value.firstOn, v.value.dueOffset, (p.paused ?? row.paused === 1) ? 1 : 0, now, who, row.id,
        );
        this.record(project.id, project.id, 'automation.repeat_saved', modeChanged ? SUMMARY.repeatMode(v.value.unit) : SUMMARY.repeatSaved, {});
        return this.state(project.id);
      }
      if (!this.replayed) {
        const active = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM automation_card_repeats WHERE project_id = ? AND view_key = ? AND archived_at IS NULL', project.id, p.viewKey)?.n ?? 0);
        if (active >= CARD_REPEATS_PER_BOARD_MAX) throw new PosError('VALIDATION', `Un tableau porte ${CARD_REPEATS_PER_BOARD_MAX} cartes qui se répètent au plus : mettez-en une de côté avant d’en ajouter une autre.`);
      }
      this.s.db.run(
        `INSERT INTO automation_card_repeats (id, project_id, view_key, template_id, target_column, unit, every, first_on, due_offset, paused, archived_at, archived_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)`,
        this.s.newEntityId(), project.id, p.viewKey, p.templateId, p.column, v.value.unit, v.value.every, v.value.firstOn, v.value.dueOffset, p.paused ? 1 : 0, now, who, now, who,
      );
      this.record(project.id, project.id, 'automation.repeat_added', SUMMARY.repeatAdded, {});
      return this.state(project.id);
    });
  }

  setRepeatArchived(projectId: string, id: string, archived: boolean): AutomationState {
    return this.s.tx(() => {
      const project = this.project(projectId, true);
      const row = this.s.db.get<CardRepeatRow>('SELECT * FROM automation_card_repeats WHERE id = ? AND project_id = ?', id, project.id);
      if (!row) throw new PosError('NOT_FOUND', UNKNOWN_CARD_REPEAT, { id });
      const now = this.s.now();
      const who = this.s.actor.name;
      // Valeurs absolues : mettre de côté deux fois, ou remettre deux fois, donne le même état.
      if (archived) this.s.db.run('UPDATE automation_card_repeats SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, row.id);
      else this.s.db.run('UPDATE automation_card_repeats SET archived_at = NULL, archived_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, row.id);
      this.record(project.id, project.id, archived ? 'automation.repeat_archived' : 'automation.repeat_restored', archived ? SUMMARY.repeatArchived : SUMMARY.repeatRestored, {});
      return this.state(project.id);
    });
  }

  /** Écrit la ligne « réclamée », ou, si la même clé existe déjà (rejeu), garde de façon déterministe celle du plus petit (auteur, compte). */
  private claim(projectId: string, id: string, existing: RunRow | undefined, a: { kind: RunKind; sourceId: string; card: string; occurrenceOn: string; station: string }): void {
    const now = this.s.now();
    const who = this.s.actor.name;
    const account = this.s.actor.id;
    if (existing) {
      // Rejeu d'une réclamation déjà connue (même clé chez l'autre poste) : les deux postes convergent sur UNE ligne. Rien d'autre n'est écrit
      // (aucun geste n'est rejoué).
      const keep = `${existing.started_by}\u0000${existing.started_account}` <= `${who}\u0000${account}`;
      if (!keep) this.s.db.run('UPDATE automation_runs SET started_at = ?, started_by = ?, started_account = ?, started_station = ? WHERE id = ?', now, who, account, a.station, id);
      return;
    }
    this.s.db.run(
      `INSERT INTO automation_runs (id, project_id, source_kind, source_id, target_card, occurrence_on, status, effects, started_at, started_by, started_account, started_station, finished_at, undone_at, undone_by)
       VALUES (?, ?, ?, ?, ?, ?, 'started', '', ?, ?, ?, ?, NULL, NULL, NULL)`,
      id, projectId, a.kind, a.sourceId, a.card, a.occurrenceOn, now, who, account, a.station,
    );
  }

  /** T11b : la carte d'une échéance qui se répète vient d'être cochée « Terminé ». La clé est la série + l'ancienne échéance : cocher deux fois la même échéance n'avance qu'une fois. */
  private beginDueRun(project: Project, p: { sourceId: string; cardId?: string | undefined; occurrenceOn: string; today: string; station: string }): RunRecord {
    const repeat = this.s.db.get<DueRepeatRow>('SELECT * FROM automation_due_repeats WHERE series = ? AND project_id = ?', p.sourceId, project.id);
    if (!repeat) throw new PosError('NOT_FOUND', UNKNOWN_REPEAT, { id: p.sourceId });
    if (p.cardId === undefined) throw new PosError('VALIDATION', 'Une échéance qui se répète avance à partir d’une carte : indiquez la carte cochée « Terminé ».');
    const card = this.card(project.id, p.cardId);
    if (!isIsoDate(p.occurrenceOn)) throw new PosError('VALIDATION', 'L’échéance de la carte est invalide : rien n’a avancé.');
    const id = runIdFor('due', repeat.series, p.occurrenceOn);
    const existing = this.s.db.get<RunRow>('SELECT * FROM automation_runs WHERE id = ?', id);
    if (!this.replayed) {
      if (!isIsoDate(p.today)) throw new PosError('VALIDATION', 'La date du poste est invalide.');
      if (this.s.db.get<{ paused: number }>('SELECT paused FROM automation_settings WHERE project_id = ?', project.id)?.paused === 1) throw new PosError('IMMUTABLE', 'Les automatisations du projet sont en pause : l’échéance n’avance pas.');
      if (repeat.archived_at !== null) throw new PosError('IMMUTABLE', 'Cette répétition est mise de côté : l’échéance n’avance pas.');
      if (repeat.paused === 1) throw new PosError('IMMUTABLE', 'Cette répétition est en pause : l’échéance n’avance pas.');
      // BAO-18 : pour une action à statuts, les refus disent « action » ; une carte sans statuts garde les phrases de T11b.
      const type = findType(this.s.projects.methodOf(project), card.typeKey);
      const action = isStatusType(type);
      if (repeat.target_card !== card.id) throw new PosError('CONFLICT', action ? ACTION_NOT_CARRIER : 'Cette carte ne porte plus la répétition : rien n’a avancé.');
      if (card.deletedAt) throw new PosError('IMMUTABLE', action ? ACTION_DELETED : 'Cette carte est supprimée : restaurez-la avant de la cocher.');
      const key = dueKeyOf(type);
      if (!type || !key || card.fields[key] !== p.occurrenceOn) throw new PosError('CONFLICT', action ? ACTION_DUE_CHANGED : 'L’échéance de la carte a changé : rien n’a avancé.');
      if (type.workflow ? stateCategory(this.s.projects.methodOf(project), card.typeKey, card.state) !== 'done' : !this.s.db.get('SELECT item_id FROM board_done WHERE item_id = ?', card.id)) throw new PosError('IMMUTABLE', type.workflow ? NOT_AT_DONE_STATE : 'La carte n’est pas cochée « Terminé » : l’échéance n’avance pas.');
      if (existing) throw new PosError('CONFLICT', 'Cette échéance a déjà avancé.');
    }
    this.claim(project.id, id, existing, { kind: 'due', sourceId: repeat.series, card: card.id, occurrenceOn: p.occurrenceOn, station: p.station });
    this.record(project.id, card.id, 'automation.due_started', `Échéance qui se répète : avance sur ${card.ref}`, { ref: card.ref });
    return this.toRun(this.run(project.id, id), new Map(), true);
  }

  finishRun(p: { projectId: string; runId: string; status: 'done' | 'partial'; effects: string; nextCard?: string | undefined }): RunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.run(project.id, p.runId);
      // Rejeu du bilan d'une avance déjà terminée chez ce poste (l'autre poste l'a terminée avant de nous recevoir) : fusion déterministe, jamais un refus.
      const rival = this.replayed && ((row.source_kind === 'due' && p.nextCard !== undefined) || row.source_kind === 'repeat') && (row.status === 'done' || row.status === 'partial');
      if (!rival && !canTransitionRun(row.status, p.status)) throw new PosError('IMMUTABLE', 'Cette exécution est déjà terminée.');
      const effects = parseEffects(p.effects);
      if (!effects) throw new PosError('VALIDATION', 'Le bilan de cette exécution est invalide ou trop long (16 Ko au plus) : rien n’a été enregistré.');
      if (!effectsFit(effects)) throw new PosError('VALIDATION', 'Le bilan de cette exécution est trop long (16 Ko au plus).');
      // Le bilan ne cite que des cartes de ce projet (une opération forgée ne désigne pas une carte d'un autre projet).
      for (const c of effects.cards) {
        const own = this.s.db.get<{ id: string }>('SELECT id FROM items WHERE id = ? AND project_id = ?', c.id, project.id);
        if (!own) throw new PosError('VALIDATION', 'Le bilan cite une carte qui n’est pas de ce projet : rien n’a été enregistré.');
      }
      if (p.nextCard !== undefined && row.source_kind !== 'due') throw new PosError('VALIDATION', 'Une carte suivante ne se donne que pour une échéance qui se répète.');
      const now = this.s.now();
      if (!rival) this.s.db.run('UPDATE automation_runs SET status = ?, effects = ?, finished_at = ? WHERE id = ?', p.status, JSON.stringify(effects), now, row.id);
      if (row.source_kind === 'due') {
        if (rival) this.mergeRivalFinish(project, row, p.status, JSON.stringify(effects), p.nextCard!);
        else if (p.nextCard !== undefined) this.advanceSeries(project, row, p.nextCard);
        this.recordFinish(project.id, row, 'automation.due_finished', 'Échéance avancée', { 'Cartes touchées': effects.cards.length, ...(p.status === 'partial' ? { Terminé: 'en partie' } : {}) }, true);
        return this.toRun(this.run(project.id, row.id), new Map(), true);
      }
      // Seules les 200 exécutions les plus récentes gardent leur bilan ; les plus anciennes gardent leur ligne.
      this.s.db.run(
        `UPDATE automation_runs SET effects = '' WHERE project_id = ? AND effects <> '' AND id NOT IN (SELECT id FROM automation_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT ?)`,
        project.id, project.id, RUNS_WITH_EFFECTS_MAX,
      );
      if (row.source_kind === 'repeat') {
        // Deux postes ont créé la carte de la même date avant de se recevoir : chacun a terminé SA ligne. À la réception, le bilan le plus petit (texte du
        // bilan, puis état) l'emporte partout, quel que soit l'ordre d'arrivée : les tables convergent. La carte de l'autre poste reste une carte ordinaire.
        if (rival) {
          if (`${row.effects}\u0000${row.status}` > `${JSON.stringify(effects)}\u0000${p.status}`) this.s.db.run('UPDATE automation_runs SET status = ?, effects = ?, finished_at = ? WHERE id = ?', p.status, JSON.stringify(effects), now, row.id);
          return this.toRun(this.run(project.id, row.id), new Map(), true);
        }
        const created = effects.cards.find((c) => c.created);
        const ref = created ? (this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', created.id)?.ref ?? null) : null;
        this.record(project.id, created?.id ?? project.id, 'automation.repeat_finished', ref ? `Carte créée par une répétition : ${ref}` : 'Carte qui se répète : aucune carte créée', {
          ...(ref ? { ref } : {}),
          'Cartes créées': effects.cards.filter((c) => c.created).length,
          ...(p.status === 'partial' ? { Terminé: 'en partie' } : {}),
        });
        return this.toRun(this.run(project.id, row.id), new Map(), true);
      }
      const title = this.s.db.get<{ title: string }>('SELECT title FROM automation_buttons WHERE id = ?', row.source_id)?.title ?? '';
      this.record(project.id, row.target_card === '' ? project.id : row.target_card, 'automation.run_finished', 'Bilan du bouton', { Bouton: title, 'Cartes touchées': effects.cards.length, ...(p.status === 'partial' ? { Terminé: 'en partie' } : {}) });
      return this.toRun(this.run(project.id, row.id), new Map([[row.source_id, title]]), true);
    });
  }

  markUndone(p: { projectId: string; runId: string; status: 'undone' | 'partly_undone'; restored: number }): RunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.run(project.id, p.runId);
      if (!canTransitionRun(row.status, p.status)) throw new PosError('IMMUTABLE', 'Cette exécution ne peut plus être annulée.');
      const now = this.s.now();
      const who = this.s.actor.name;
      if (row.source_kind === 'due') {
        const occ = this.s.db.get<DueOccurrenceRow>('SELECT * FROM automation_due_occurrences WHERE id = ?', row.id);
        const repeat = this.s.db.get<DueRepeatRow>('SELECT * FROM automation_due_repeats WHERE series = ?', row.source_id);
        // Annuler entièrement une avance remet la série sur la carte rangée ; seulement si une occurrence plus récente ne l'a pas déjà fait avancer.
        if (occ && p.status === 'undone') {
          if (!this.replayed && repeat && repeat.target_card !== occ.next_card) throw new PosError('CONFLICT', 'Une occurrence plus récente existe : annulez-la d’abord.');
          this.s.db.run('UPDATE automation_due_occurrences SET undone = 1 WHERE id = ?', occ.id);
          if (repeat && repeat.target_card === occ.next_card) this.s.db.run('UPDATE automation_due_repeats SET target_card = ?, updated_at = ?, updated_by = ? WHERE series = ?', occ.card, now, who, repeat.series);
        }
      }
      this.s.db.run('UPDATE automation_runs SET status = ?, undone_at = ?, undone_by = ? WHERE id = ?', p.status, now, who, row.id);
      if (row.source_kind === 'due') {
        this.recordFinish(project.id, row, 'automation.due_undone', 'Avance de l’échéance annulée', { 'Cartes revenues': p.restored, ...(p.status === 'partly_undone' ? { Annulation: 'en partie' } : {}) }, true);
        return this.toRun(this.run(project.id, row.id), new Map(), true);
      }
      if (row.source_kind === 'repeat') {
        const made = parseEffects(row.effects)?.cards.find((c) => c.created);
        const madeRef = made ? (this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', made.id)?.ref ?? null) : null;
        this.record(project.id, made?.id ?? project.id, 'automation.repeat_undone', madeRef ? `Création annulée : ${madeRef}` : 'Création annulée', {
          ...(madeRef ? { ref: madeRef } : {}),
          'Cartes revenues': p.restored,
          ...(p.status === 'partly_undone' ? { Annulation: 'en partie' } : {}),
        });
        return this.toRun(this.run(project.id, row.id), new Map(), true);
      }
      const title = this.s.db.get<{ title: string }>('SELECT title FROM automation_buttons WHERE id = ?', row.source_id)?.title ?? '';
      const ref = row.target_card === '' ? null : (this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', row.target_card)?.ref ?? null);
      this.record(project.id, row.target_card === '' ? project.id : row.target_card, 'automation.run_undone', ref ? `Exécution annulée sur ${ref}` : 'Exécution annulée', {
        Bouton: title,
        'Cartes revenues': p.restored,
        ...(p.status === 'partly_undone' ? { Annulation: 'en partie' } : {}),
      });
      return this.toRun(this.run(project.id, row.id), new Map([[row.source_id, title]]), true);
    });
  }

  /** La carte propre remplace l'occurrence rangée : la série la porte désormais, et l'occurrence est gardée pour « Mois précédents ». */
  private advanceSeries(project: Project, row: RunRow, nextCardId: string): void {
    const next = this.card(project.id, nextCardId);
    if (next.id === row.target_card) throw new PosError('VALIDATION', 'La carte suivante doit être une autre carte que l’occurrence rangée.');
    const repeat = this.s.db.get<DueRepeatRow>('SELECT * FROM automation_due_repeats WHERE series = ? AND project_id = ?', row.source_id, project.id);
    if (!repeat) throw new PosError('NOT_FOUND', UNKNOWN_REPEAT, { id: row.source_id });
    if (!this.replayed && repeat.target_card !== row.target_card) throw new PosError('CONFLICT', 'Cette carte ne porte plus la répétition : rien n’a avancé.');
    const now = this.s.now();
    const who = this.s.actor.name;
    this.s.db.run(
      `INSERT INTO automation_due_occurrences (id, project_id, series, card, next_card, due_on, undone, created_at, created_by, account) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      row.id, project.id, repeat.series, row.target_card, next.id, row.occurrence_on, now, who, this.s.actor.id,
    );
    this.s.db.run('UPDATE automation_due_repeats SET target_card = ?, updated_at = ?, updated_by = ? WHERE series = ?', next.id, now, who, repeat.series);
  }

  /**
   * Deux postes ont avancé la même échéance avant de se recevoir : chacun a terminé SA ligne. À la réception, le bilan du plus petit (auteur, compte)
   * l'emporte partout (même règle que la réclamation), quel que soit l'ordre d'arrivée : les tables convergent. La carte propre du perdant reste une
   * carte ordinaire du tableau (rien n'est supprimé) ; c'est dit en Limites.
   */
  private mergeRivalFinish(project: Project, row: RunRow, status: 'done' | 'partial', effectsJson: string, nextCardId: string): void {
    const next = this.card(project.id, nextCardId);
    const occ = this.s.db.get<DueOccurrenceRow>('SELECT * FROM automation_due_occurrences WHERE id = ?', row.id);
    const who = this.s.actor.name;
    const account = this.s.actor.id;
    if (occ && `${occ.created_by}\u0000${occ.account}` <= `${who}\u0000${account}`) return; // le bilan déjà en place est celui du plus petit : rien ne change
    const now = this.s.now();
    this.s.db.run('UPDATE automation_runs SET status = ?, effects = ?, finished_at = ? WHERE id = ?', status, effectsJson, now, row.id);
    if (!occ) {
      this.advanceSeries(project, row, next.id);
      return;
    }
    const repeat = this.s.db.get<DueRepeatRow>('SELECT * FROM automation_due_repeats WHERE series = ? AND project_id = ?', occ.series, project.id);
    this.s.db.run('UPDATE automation_due_occurrences SET next_card = ?, created_at = ?, created_by = ?, account = ? WHERE id = ?', next.id, now, who, account, occ.id);
    if (repeat && repeat.target_card === occ.next_card) this.s.db.run('UPDATE automation_due_repeats SET target_card = ?, updated_at = ?, updated_by = ? WHERE series = ?', next.id, now, who, repeat.series);
  }

  private recordFinish(projectId: string, row: RunRow, action: string, summary: string, extra: Record<string, unknown>, withRef: boolean): void {
    const ref = row.target_card === '' ? null : (this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', row.target_card)?.ref ?? null);
    this.record(projectId, row.target_card === '' ? projectId : row.target_card, action, withRef && ref ? `${summary} sur ${ref}` : summary, { ...(withRef && ref ? { ref } : {}), ...extra });
  }

  private record(projectId: string, entityId: string, action: string, summary: string, extra: Record<string, unknown>): void {
    this.s.record({ projectId, entityKind: 'board', entityId, action, data: { summary, ...extra } });
  }
}

/**
 * D-328 : personnes des étapes « responsable » des boutons de tableau — comptées avant le retrait d'une fiche, réécrites au renommage et à
 * la fusion (un événement par projet touché ; une copie rendue garde le nom de l'époque).
 */
export class ButtonPersonNames implements PersonNameHolder {
  readonly what = ['bouton de tableau', 'boutons de tableau'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private rows(): { id: string; project_id: string; scope: ButtonScope; steps: string; title: string }[] {
    return this.s.db.all<{ id: string; project_id: string; scope: ButtonScope; steps: string; title: string }>('SELECT id, project_id, scope, steps, title FROM automation_buttons ORDER BY project_id, id');
  }

  private static rewritten(row: { scope: ButtonScope; steps: string }, from: string, to: string | null): string | null {
    const spec = readSpec(row.steps, row.scope);
    if (!spec) return null;
    let hit = false;
    const steps = spec.steps.map((st) => {
      if (st.kind !== 'assignee' || st.who !== 'person' || st.name === undefined || !sameName(st.name, from)) return st;
      hit = true;
      return to === null ? st : { ...st, name: to };
    });
    return hit ? serializeSpec({ ...spec, steps }) : null;
  }

  usage(name: string): number {
    return this.rows().filter((r) => ButtonPersonNames.rewritten(r, name, null) !== null).length;
  }

  replace(from: string, to: string, correlationId: string): number {
    let n = 0;
    const now = this.s.now();
    for (const r of this.rows()) {
      const text = ButtonPersonNames.rewritten(r, from, to);
      if (text === null || text === r.steps || this.s.handedBack(r.project_id)) continue;
      this.s.projects.assertLentConfirmed({ id: r.project_id });
      this.s.db.run('UPDATE automation_buttons SET steps = ?, updated_at = ?, updated_by = ? WHERE id = ?', text, now, this.s.actor.name, r.id);
      this.s.record({ projectId: r.project_id, entityKind: 'board', entityId: r.project_id, action: 'automation.button_saved', data: { summary: `Bouton « ${r.title} » : « ${from} » renommée « ${to} »`, Bouton: r.title }, correlationId });
      n += 1;
    }
    return n;
  }
}
