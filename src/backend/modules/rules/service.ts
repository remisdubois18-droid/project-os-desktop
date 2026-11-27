/**
 * Service des règles automatiques du Kanban (T12a, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par geste, identifiants
 * créés par `session.newEntityId()` (imposés au rejeu).
 *
 * **Aucune méthode ne déclenche de geste** : une règle agit à l'écran, à l'occasion d'un geste de la personne ; le poste B reçoit les
 * écritures ordinaires et les lignes d'exécution, et n'exécute rien. La pause est celle de T11 (`automation_settings`, lue ici sans l'écrire).
 *
 * Règles de rejeu. **Toujours** (origine, point, rejeu) : le projet existe et n'est pas une copie partielle ; la colonne, l'étiquette, la règle,
 * l'exécution et la carte désignées sont **de ce projet** (une opération forgée, acceptée au point, ne touche jamais un autre projet, et la
 * réponse est la même qu'un identifiant inexistant) ; la forme de la règle. **À l'origine seulement** : projet modifiable (clos, archivé, prêté
 * sans accord → refus), pause, plafond, bornes de nombre, règle active. Résumés du Journal : liste fermée (`RULE_SUMMARY`, `skippedSummary`),
 * jamais de titre, de nom ni de nombre ; le nom de la règle va dans la clé lisible `Règle` de `data`.
 */
import { PosError } from '../../../core/contracts/errors';
import type { RuleFiredRecord, RuleProblem, RuleRecord, RuleRunRecord, RuleRunStatus, RulesFired, RulesState } from '../../../core/contracts/api/rules';
import type { Item, Project } from '../../../core/contracts/entities';
import {
  RULES_PER_BOARD_MAX,
  RULE_CAP_DEFAULT,
  RULE_FIRED_LISTED_MAX,
  RULE_RUNS_LISTED_MAX,
  RULE_TODAY_SKEW_DAYS,
  cleanRuleName,
  dueFireKey,
  dueMatches,
  inLastHour,
  isDueTrigger,
  isNearDay,
  validateDay,
  validateFireKey,
  readRuleSpec,
  referencesOf,
  ruleDayOf,
  serializeRuleSpec,
  validateCap,
  validateRuleSpec,
  type SkipReason,
} from '../../../core/domain/automation-rules';
import { RULE_SUMMARY, skippedSummary } from '../../../core/domain/automation-rule-text';
import { dueKeyOf } from '../../../core/domain/automation-dates';
import { readCalendarOf } from '../workcal/read';
import { findType } from '../../../core/domain/method-model';
import type { WorkspaceSession } from '../../workspace/session';

interface RuleRow {
  id: string;
  project_id: string;
  view_key: string;
  name: string;
  spec: string;
  position: number;
  enabled: number;
  archived_at: string | null;
  created_at: string;
}
interface RunRow {
  id: string;
  project_id: string;
  rule: string;
  card: string;
  status: RuleRunStatus;
  reason: string;
  started_at: string;
  started_by: string;
  started_station: string;
  finished_at: string | null;
}

const UNKNOWN_RULE = 'Cette règle n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';
const UNKNOWN_RUN = 'Cette exécution n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';
const UNKNOWN_REF = 'Une colonne ou une étiquette choisie n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';

export class RuleService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Projet de l'appel ; copie partielle refusée toujours ; modifiable seulement à l'origine (clos, archivé, prêté sans accord). */
  private project(projectId: string, write: boolean): Project {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses règles ne se règlent pas.');
    if (write && !this.replayed) this.s.projects.assertWritable(project);
    return project;
  }

  private rule(projectId: string, id: string): RuleRow {
    const row = this.s.db.get<RuleRow>('SELECT * FROM automation_rules WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN_RULE, { id });
    return row;
  }

  private run(projectId: string, id: string): RunRow {
    const row = this.s.db.get<RunRow>('SELECT * FROM rule_runs WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN_RUN, { id });
    return row;
  }

  private card(projectId: string, id: string): Item {
    const item = this.s.items.get(id);
    if (item.projectId !== projectId) throw new PosError('NOT_FOUND', 'Élément introuvable.', { id }); // même réponse qu'une carte inexistante
    return item;
  }

  private columnExists(projectId: string, viewKey: string, id: string): boolean {
    return !!this.s.db.get('SELECT id FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', id, projectId, viewKey);
  }
  private columnArchived(projectId: string, id: string): boolean {
    return !!this.s.db.get('SELECT 1 AS x FROM board_archived_columns WHERE column_id = ? AND project_id = ?', id, projectId);
  }
  private labelExists(projectId: string, id: string): boolean {
    return !!this.s.db.get('SELECT id FROM labels WHERE id = ? AND project_id = ?', id, projectId);
  }

  /** Pourquoi une règle est « à corriger », sinon `null`. Relu à chaque lecture : un fichier reçu peut citer ce qui n'existe pas ici. */
  private problemOf(row: RuleRow): RuleProblem | null {
    const spec = readRuleSpec(row.spec);
    if (!spec) return 'illegible';
    const refs = referencesOf(spec);
    if (refs.columns.some((c) => !this.columnExists(row.project_id, row.view_key, c) || this.columnArchived(row.project_id, c))) return 'column';
    if (refs.labels.some((l) => !this.labelExists(row.project_id, l))) return 'label';
    return null;
  }

  private toRule(r: RuleRow): RuleRecord {
    const problem = this.problemOf(r);
    return { id: r.id, viewKey: r.view_key, name: r.name, spec: readRuleSpec(r.spec), enabled: r.enabled === 1, position: r.position, archivedAt: r.archived_at, createdAt: r.created_at, problem };
  }

  private paused(projectId: string): boolean {
    return this.s.db.get<{ paused: number }>('SELECT paused FROM automation_settings WHERE project_id = ?', projectId)?.paused === 1;
  }

  /** Plafond du projet : celui qui a été réglé, sinon 100. Lecture tolérante : une valeur hors bornes reçue d'un fichier se lit comme la valeur par défaut. */
  private cap(projectId: string): number {
    const row = this.s.db.get<{ max_runs_per_hour: number }>('SELECT max_runs_per_hour FROM rule_settings WHERE project_id = ?', projectId);
    if (!row) return RULE_CAP_DEFAULT;
    const checked = validateCap(row.max_runs_per_hour);
    return checked.ok ? checked.value : RULE_CAP_DEFAULT;
  }

  /** Exécutions de l'heure glissante : celles qui ont commencé (démarrées, faites, partielles) comptent pour le plafond. */
  private hourRows(projectId: string, now: string): RunRow[] {
    return this.s.db.all<RunRow>('SELECT * FROM rule_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT 2000', projectId).filter((r) => inLastHour(r.started_at, now));
  }

  private state(projectId: string): RulesState {
    const now = this.s.now();
    const rows = this.s.db.all<RuleRow>('SELECT * FROM automation_rules WHERE project_id = ? ORDER BY position, id', projectId);
    const names = new Map(rows.map((r) => [r.id, r.name]));
    const recent = this.s.db.all<RunRow>('SELECT * FROM rule_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT ?', projectId, RULE_RUNS_LISTED_MAX);
    const hour = this.hourRows(projectId, now);
    return {
      projectId,
      paused: this.paused(projectId),
      capPerHour: this.cap(projectId),
      usedInHour: hour.filter((r) => r.status !== 'skipped').length,
      skippedInHour: hour.filter((r) => r.status === 'skipped').length,
      asOf: now,
      rules: rows.map((r) => this.toRule(r)),
      runs: recent.map((r) => this.toRun(r, names)),
    };
  }

  private toRun(r: RunRow, names: Map<string, string>): RuleRunRecord {
    return { id: r.id, ruleId: r.rule, ruleName: names.get(r.rule) ?? '', cardId: r.card, status: r.status, reason: (r.reason === '' ? null : r.reason) as SkipReason | null, startedAt: r.started_at, startedBy: r.started_by };
  }

  list(projectId: string): RulesState {
    this.s.projects.get(projectId);
    return this.state(projectId);
  }

  /** Tableau Kanban du projet, colonnes et étiquettes citées : **de ce projet** (refus en entier sinon, même réponse qu'un identifiant inexistant). */
  private checkReferences(project: Project, viewKey: string, spec: NonNullable<ReturnType<typeof readRuleSpec>>): void {
    const def = this.s.projects.methodOf(project);
    if (!def.views.some((v) => v.key === viewKey && v.kind === 'kanban')) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    const refs = referencesOf(spec);
    for (const c of refs.columns) if (!this.columnExists(project.id, viewKey, c)) throw new PosError('NOT_FOUND', UNKNOWN_REF);
    for (const l of refs.labels) if (!this.labelExists(project.id, l)) throw new PosError('NOT_FOUND', UNKNOWN_REF);
  }

  private record(projectId: string, entityId: string, action: string, summary: string, extra: Record<string, unknown>): void {
    this.s.record({ projectId, entityKind: 'board', entityId, action, data: { summary, ...extra } });
  }

  create(p: { projectId: string; viewKey: string; name?: string | undefined; spec: unknown; enabled?: boolean | undefined }): RulesState {
    // Un seul instant pour la ligne et l'opération transmise : `createdAt` (PD-2, Demande 25) est le même sur tous les postes (intégration de
    // CAL-d, D-160 ; même mécanisme que les modèles de tableaux et les documents).
    return this.s.atInstant(this.s.now(), () => this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const name = cleanRuleName(p.name, { replayed: this.replayed });
      if (!name.ok) throw new PosError('VALIDATION', name.message, [{ path: 'name', message: name.message }]);
      const spec = validateRuleSpec(p.spec);
      if (!spec.ok) throw new PosError('VALIDATION', spec.message, [{ path: 'spec', message: spec.message }]);
      this.checkReferences(project, p.viewKey, spec.value);
      if (!this.replayed) {
        const active = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM automation_rules WHERE project_id = ? AND view_key = ? AND archived_at IS NULL', project.id, p.viewKey)?.n ?? 0);
        if (active >= RULES_PER_BOARD_MAX) throw new PosError('VALIDATION', `Un tableau porte ${RULES_PER_BOARD_MAX} règles au plus : mettez-en une de côté avant d’en ajouter une autre.`);
      }
      const now = this.s.now();
      const who = this.s.actor.name;
      const position = Number(this.s.db.get<{ m: number | null }>('SELECT MAX(position) AS m FROM automation_rules WHERE project_id = ?', project.id)?.m ?? 0) + 1;
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO automation_rules (id, project_id, view_key, name, spec, position, enabled, archived_at, archived_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)`,
        id, project.id, p.viewKey, name.value, serializeRuleSpec(spec.value), position, p.enabled === false ? 0 : 1, now, who, now, who,
      );
      this.record(project.id, id, 'rules.created', RULE_SUMMARY.created, { Règle: name.value });
      return this.state(project.id);
    }));
  }

  update(p: { projectId: string; id: string; name?: string | undefined; spec?: unknown; enabled?: boolean | undefined }): RulesState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.rule(project.id, p.id);
      const now = this.s.now();
      const who = this.s.actor.name;
      let name = row.name;
      let text = row.spec;
      if (p.name !== undefined) {
        const n = cleanRuleName(p.name, { replayed: this.replayed, kept: row.name });
        if (!n.ok) throw new PosError('VALIDATION', n.message, [{ path: 'name', message: n.message }]);
        name = n.value;
      }
      if (p.spec !== undefined) {
        const spec = validateRuleSpec(p.spec);
        if (!spec.ok) throw new PosError('VALIDATION', spec.message, [{ path: 'spec', message: spec.message }]);
        this.checkReferences(project, row.view_key, spec.value);
        text = serializeRuleSpec(spec.value);
      }
      const enabled = p.enabled === undefined ? row.enabled : p.enabled ? 1 : 0;
      this.s.db.run('UPDATE automation_rules SET name = ?, spec = ?, enabled = ?, updated_at = ?, updated_by = ? WHERE id = ?', name, text, enabled, now, who, row.id);
      const onlySwitch = p.name === undefined && p.spec === undefined && p.enabled !== undefined;
      const summary = onlySwitch ? (enabled === 1 ? RULE_SUMMARY.enabled : RULE_SUMMARY.disabled) : RULE_SUMMARY.changed;
      this.record(project.id, row.id, onlySwitch ? (enabled === 1 ? 'rules.enabled' : 'rules.disabled') : 'rules.changed', summary, { Règle: name });
      return this.state(project.id);
    });
  }

  setArchived(projectId: string, id: string, archived: boolean): RulesState {
    return this.s.tx(() => {
      const project = this.project(projectId, true);
      const row = this.rule(project.id, id);
      const now = this.s.now();
      const who = this.s.actor.name;
      // Valeurs absolues : mettre de côté deux fois, ou remettre deux fois, donne le même état.
      if (archived) this.s.db.run('UPDATE automation_rules SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, row.id);
      else this.s.db.run('UPDATE automation_rules SET archived_at = NULL, archived_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, row.id);
      this.record(project.id, row.id, archived ? 'rules.archived' : 'rules.restored', archived ? RULE_SUMMARY.archived : RULE_SUMMARY.restored, { Règle: row.name });
      return this.state(project.id);
    });
  }

  /** T12b : régler le plafond d'actions de règles par heure (valeur absolue, 10 à 500). Une ligne au Journal (sans nombre). */
  setCap(projectId: string, maxPerHour: number): RulesState {
    return this.s.tx(() => {
      const project = this.project(projectId, true);
      const checked = validateCap(maxPerHour);
      if (!checked.ok) throw new PosError('VALIDATION', checked.message, [{ path: 'maxPerHour', message: checked.message }]);
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO rule_settings (project_id, max_runs_per_hour, updated_at, updated_by) VALUES (?, ?, ?, ?)
         ON CONFLICT (project_id) DO UPDATE SET max_runs_per_hour = excluded.max_runs_per_hour, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        project.id, checked.value, now, who,
      );
      this.record(project.id, project.id, 'rules.cap_set', RULE_SUMMARY.capSet, {});
      return this.state(project.id);
    });
  }

  /**
   * Une règle commence d'agir sur une carte : ligne « démarrée » qui compte pour le plafond de l'heure. Refusée (rien d'écrit) si la pause est
   * posée, si la règle est mise de côté, désactivée ou à corriger, si la carte est supprimée ou si le plafond est atteint. Au rejeu : la ligne
   * est posée telle qu'elle a été faite à l'origine, rien d'autre (aucun geste n'est rejoué).
   */
  begin(p: { projectId: string; ruleId: string; cardId: string; station: string }): RuleRunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.rule(project.id, p.ruleId);
      const card = this.card(project.id, p.cardId);
      const now = this.s.now();
      if (!this.replayed) {
        if (this.paused(project.id)) throw new PosError('IMMUTABLE', 'Les automatisations du projet sont en pause : aucune règle n’agit.', { why: 'paused' });
        if (row.archived_at !== null || row.enabled !== 1 || this.problemOf(row) !== null) throw new PosError('IMMUTABLE', 'Cette règle est désactivée, mise de côté ou à corriger : elle n’agit pas.', { why: 'rule' });
        if (card.deletedAt) throw new PosError('IMMUTABLE', 'Cette carte est supprimée : aucune règle n’agit.', { why: 'card' });
        const used = this.hourRows(project.id, now).filter((r) => r.status !== 'skipped').length;
        if (used >= this.cap(project.id)) throw new PosError('CONFLICT', 'Le plafond de règles de l’heure est atteint.', { why: 'cap' });
      }
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO rule_runs (id, project_id, rule, card, status, reason, started_at, started_by, started_station, finished_at) VALUES (?, ?, ?, ?, 'started', '', ?, ?, ?, NULL)`,
        id, project.id, row.id, card.id, now, this.s.actor.name, p.station,
      );
      return this.toRun(this.run(project.id, id), new Map([[row.id, row.name]]));
    });
  }

  /** Bilan d'une exécution : « faite » ou « partielle » (une raison de la liste fermée si une action a été sautée). Une ligne au Journal sur la carte. */
  finish(p: { projectId: string; runId: string; status: 'done' | 'partial'; reason?: SkipReason | undefined }): RuleRunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.run(project.id, p.runId);
      if (row.status !== 'started') throw new PosError('IMMUTABLE', 'Cette exécution est déjà terminée.');
      const rule = this.s.db.get<RuleRow>('SELECT * FROM automation_rules WHERE id = ? AND project_id = ?', row.rule, project.id);
      this.s.db.run('UPDATE rule_runs SET status = ?, reason = ?, finished_at = ? WHERE id = ?', p.status, p.status === 'partial' ? (p.reason ?? '') : '', this.s.now(), row.id);
      const summary = p.status === 'partial' && p.reason ? skippedSummary(p.reason) : RULE_SUMMARY.fired;
      // Deux lignes : celle de la carte ne dit **ni le nom ni l'identifiant de la règle** (lue par qui lit la carte : « par une règle ») ; celle de la règle
      // porte son nom (lue seulement par qui lit le projet entier : « par la règle … »).
      this.record(project.id, row.card, 'rules.fired', summary, p.status === 'partial' ? { Terminé: 'en partie' } : {});
      if (rule) this.record(project.id, rule.id, 'rules.applied', RULE_SUMMARY.applied, { Règle: rule.name });
      return this.toRun(this.run(project.id, row.id), new Map(rule ? [[rule.id, rule.name]] : []));
    });
  }

  /**
   * Une règle n'a pas pu agir sur une carte : ligne « sautée » avec sa raison de la liste fermée et une ligne au Journal. Le plafond atteint n'écrit qu'**une**
   * ligne de Journal par heure (« Plafond de règles atteint »), les autres sauts du plafond n'écrivent que leur ligne d'exécution. Ne compte pas pour le plafond.
   */
  skip(p: { projectId: string; ruleId: string; cardId: string; reason: SkipReason; station: string }): RuleRunRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const rule = this.rule(project.id, p.ruleId);
      const card = this.card(project.id, p.cardId);
      const now = this.s.now();
      // Décidé AVANT d'écrire la ligne : le rejeu retrouve l'état d'origine (même ordre, même heure) et décide de même.
      const capLineWritten = p.reason === 'cap' ? this.hourRows(project.id, now).some((r) => r.status === 'skipped' && r.reason === 'cap') : false;
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO rule_runs (id, project_id, rule, card, status, reason, started_at, started_by, started_station, finished_at) VALUES (?, ?, ?, ?, 'skipped', ?, ?, ?, ?, ?)`,
        id, project.id, rule.id, card.id, p.reason, now, this.s.actor.name, p.station, now,
      );
      if (p.reason === 'cap') {
        if (!capLineWritten) this.record(project.id, project.id, 'rules.cap', RULE_SUMMARY.cap, {});
      } else {
        this.record(project.id, card.id, 'rules.skipped', skippedSummary(p.reason), {});
        this.record(project.id, rule.id, 'rules.applied', RULE_SUMMARY.skippedRule, { Règle: rule.name });
      }
      return this.toRun(this.run(project.id, id), new Map([[rule.id, rule.name]]));
    });
  }

  /** T12c — marques déjà posées (les plus récentes d'abord) : sert à ne pas réclamer deux fois ce qui l'est déjà. Lecture seule. */
  listFired(projectId: string): RulesFired {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ rule: string; card: string; fire_key: string }>('SELECT rule, card, fire_key FROM rule_fired WHERE project_id = ? ORDER BY rowid DESC LIMIT ?', projectId, RULE_FIRED_LISTED_MAX);
    return { projectId, fired: rows.map((r) => ({ ruleId: r.rule, itemId: r.card, fireKey: r.fire_key })) };
  }

  /**
   * T12c — la règle d'échéance va agir sur la carte pour cette échéance : réclame la marque, **refusée si elle existe déjà** (`CONFLICT`, ici comme chez un
   * autre poste : la clé primaire est la règle, la carte et la clé). Il n'y a **ni moteur serveur ni exécution** ici : l'écran enchaîne ensuite `rule.begin`,
   * les gestes et `rule.finish`.
   *
   * **Toujours** (origine et rejeu) : le projet existe et n'est pas une copie partielle ; la règle et la carte sont **de ce projet** (même réponse qu'un
   * identifiant inexistant) ; la clé est de forme `AAAA-MM-JJ:in3|today|overdue` et le jour envoyé est une date réelle. **À l'origine seulement** : projet
   * modifiable (clos, archivé, prêté sans accord → refus), pause, règle d'échéance active et lisible, carte non supprimée, jour à moins d'un jour civil de
   * l'horloge qui écrit, clé conforme au déclencheur de la règle, à l'échéance de la carte et au jour. **Au rejeu, tout est pris tel quel** (valeur absolue,
   * `now` d'origine) : jamais l'horloge du poste qui rejoue.
   */
  claimFired(p: { projectId: string; ruleId: string; itemId: string; fireKey: string; today: string }): RuleFiredRecord {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const day = validateDay(p.today);
      if (!day.ok) throw new PosError('VALIDATION', day.message, [{ path: 'today', message: day.message }]);
      const key = validateFireKey(p.fireKey);
      if (!key.ok) throw new PosError('VALIDATION', key.message, [{ path: 'fireKey', message: key.message }]);
      const row = this.rule(project.id, p.ruleId);
      const card = this.card(project.id, p.itemId);
      const now = this.s.now();
      if (!this.replayed) {
        if (!isNearDay(day.value, now.slice(0, 10), RULE_TODAY_SKEW_DAYS)) throw new PosError('VALIDATION', 'Le jour du poste est trop éloigné de l’horloge : vérifiez la date de l’ordinateur.', [{ path: 'today', message: 'trop éloigné' }]);
        if (this.paused(project.id)) throw new PosError('IMMUTABLE', 'Les automatisations du projet sont en pause : aucune règle n’agit.', { why: 'paused' });
        const spec = readRuleSpec(row.spec);
        if (row.archived_at !== null || row.enabled !== 1 || !spec || !isDueTrigger(spec.when) || this.problemOf(row) !== null) throw new PosError('IMMUTABLE', 'Cette règle n’est pas une règle d’échéance active : elle n’agit pas.', { why: 'rule' });
        if (card.deletedAt) throw new PosError('IMMUTABLE', 'Cette carte est supprimée : aucune règle n’agit.', { why: 'card' });
        const type = findType(this.s.projects.methodOf(project), card.typeKey);
        const dueKey = dueKeyOf(type);
        const due = dueKey ? card.fields[dueKey] : null;
        // CAL-d (D-132 (1), D-136 Q1) : « dans N jours » compte en jours de travail, selon le calendrier de la personne nommée responsable de la carte, sinon
        // celui de l'équipe. **Le serveur le résout lui-même** (`workcal/read.ts`) : l'écran n'envoie aucun calendrier. La règle devait exister avant
        // l'échéance pour agir après elle (PD-2, `created_at`).
        const assigneeKey = type?.roles?.assignee;
        const who = assigneeKey ? card.fields[assigneeKey] : null;
        const cal = spec.when.kind === 'dueIn' ? readCalendarOf(this.s.db, typeof who === 'string' ? who : null, { asOf: day.value, projectId: project.id }).calendar : null;
        // La marque dit la vérité : l'échéance de la carte, le seuil de la règle et le jour envoyé s'accordent, sinon rien n'est marqué.
        if (type?.workflow || typeof due !== 'string' || !dueMatches(spec.when, due, day.value, { cal, ruleFrom: ruleDayOf(row.created_at) }) || dueFireKey(spec.when, due) !== key.value) throw new PosError('IMMUTABLE', 'Cette carte n’est pas concernée par cette règle ce jour-là.', { why: 'card' });
      }
      const exists = this.s.db.get('SELECT 1 AS x FROM rule_fired WHERE rule = ? AND card = ? AND fire_key = ?', row.id, card.id, key.value);
      if (exists) {
        if (this.replayed) return { ruleId: row.id, itemId: card.id, fireKey: key.value }; // rejeu : la marque est déjà là, même état
        throw new PosError('CONFLICT', 'Cette règle a déjà agi sur cette carte pour cette échéance.', { why: 'fired' });
      }
      this.s.db.run('INSERT INTO rule_fired (project_id, rule, card, fire_key) VALUES (?, ?, ?, ?)', project.id, row.id, card.id, key.value);
      return { ruleId: row.id, itemId: card.id, fireKey: key.value };
    });
  }
}
