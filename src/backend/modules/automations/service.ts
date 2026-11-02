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
import type { AutomationState, ButtonRecord, RunRecord } from '../../../core/contracts/api/automations';
import type { Item, Project } from '../../../core/contracts/entities';
import { BUTTONS_PER_BOARD_MAX, RUNS_LISTED_MAX, RUNS_WITH_EFFECTS_MAX } from '../../../core/domain/automation-limits';
import {
  canTransitionRun,
  effectsFit,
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
import { isIsoDate } from '../../../core/domain/dates';
import type { WorkspaceSession } from '../../workspace/session';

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
} as const;

export class AutomationService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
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
    return { projectId, paused, buttons: buttons.map((b) => this.toButton(b)), runs: runs.map((r) => this.toRun(r, titles, keep.has(r.id))) };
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
      const text = serializeSpec(spec.value);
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

  beginRun(p: { projectId: string; sourceKind: 'button'; sourceId: string; cardId?: string | undefined; occurrenceOn: string; today: string; station: string }): RunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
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
      const now = this.s.now();
      const who = this.s.actor.name;
      const account = this.s.actor.id;
      if (existing) {
        // Rejeu d'une réclamation déjà connue (même clé chez l'autre poste) : on garde, de façon déterministe, celle du plus petit
        // (auteur, compte) ; les deux postes convergent sur UNE ligne. Rien d'autre n'est écrit (aucun geste n'est rejoué).
        const keep = `${existing.started_by}\u0000${existing.started_account}` <= `${who}\u0000${account}`;
        if (!keep) {
          this.s.db.run('UPDATE automation_runs SET started_at = ?, started_by = ?, started_account = ?, started_station = ? WHERE id = ?', now, who, account, p.station, id);
        }
      } else {
        this.s.db.run(
          `INSERT INTO automation_runs (id, project_id, source_kind, source_id, target_card, occurrence_on, status, effects, started_at, started_by, started_account, started_station, finished_at, undone_at, undone_by)
           VALUES (?, ?, 'button', ?, ?, ?, 'started', '', ?, ?, ?, ?, NULL, NULL, NULL)`,
          id, project.id, button.id, card?.id ?? '', p.occurrenceOn, now, who, account, p.station,
        );
      }
      const summary = card ? `Bouton utilisé sur ${card.ref}` : 'Bouton du tableau utilisé';
      this.record(project.id, card?.id ?? project.id, 'automation.run_started', summary, { Bouton: button.title, ...(card ? { ref: card.ref } : {}) });
      return this.toRun(this.run(project.id, id), new Map([[button.id, button.title]]), true);
    });
  }

  finishRun(p: { projectId: string; runId: string; status: 'done' | 'partial'; effects: string }): RunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.run(project.id, p.runId);
      if (!canTransitionRun(row.status, p.status)) throw new PosError('IMMUTABLE', 'Cette exécution est déjà terminée.');
      const effects = parseEffects(p.effects);
      if (!effects) throw new PosError('VALIDATION', 'Le bilan de cette exécution est invalide ou trop long (16 Ko au plus) : rien n’a été enregistré.');
      if (!effectsFit(effects)) throw new PosError('VALIDATION', 'Le bilan de cette exécution est trop long (16 Ko au plus).');
      // Le bilan ne cite que des cartes de ce projet (une opération forgée ne désigne pas une carte d'un autre projet).
      for (const c of effects.cards) {
        const own = this.s.db.get<{ id: string }>('SELECT id FROM items WHERE id = ? AND project_id = ?', c.id, project.id);
        if (!own) throw new PosError('VALIDATION', 'Le bilan cite une carte qui n’est pas de ce projet : rien n’a été enregistré.');
      }
      const now = this.s.now();
      this.s.db.run('UPDATE automation_runs SET status = ?, effects = ?, finished_at = ? WHERE id = ?', p.status, JSON.stringify(effects), now, row.id);
      // Seules les 200 exécutions les plus récentes gardent leur bilan ; les plus anciennes gardent leur ligne.
      this.s.db.run(
        `UPDATE automation_runs SET effects = '' WHERE project_id = ? AND effects <> '' AND id NOT IN (SELECT id FROM automation_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT ?)`,
        project.id, project.id, RUNS_WITH_EFFECTS_MAX,
      );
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
      this.s.db.run('UPDATE automation_runs SET status = ?, undone_at = ?, undone_by = ? WHERE id = ?', p.status, now, who, row.id);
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

  private record(projectId: string, entityId: string, action: string, summary: string, extra: Record<string, unknown>): void {
    this.s.record({ projectId, entityKind: 'automation', entityId, action, data: { summary, ...extra } });
  }
}
