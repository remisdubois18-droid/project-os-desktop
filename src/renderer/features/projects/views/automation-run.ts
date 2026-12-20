/**
 * Suite d'exécution d'un bouton du Kanban (T11a, UC-16, UC-37, UC-42) : une suite d'opérations **existantes**, pilotée ici, sans React, avec
 * `call` injecté (un essai d'intégration la rejoue contre le vrai module ; aucune méthode côté serveur n'enchaîne les gestes : T5 a décidé la
 * même chose pour la copie). Modèle : `card-copy-run.ts`.
 *
 * Ordre fixe : (a) lire le tableau (sans trace, droits **déjà lus**) ; (b) calculer l'aperçu (`planButtonRun`) ; (c) `automation.beginRun`
 * (ligne « réclamée » : un plantage laisse une ligne « démarrée », jamais une exécution silencieuse) ; (d) chaque geste par la méthode
 * existante, carte par carte, l'écriture dite « par la personne » (aucun événement n'est publié : `call` direct, pas de `card.done`) ;
 * (e) `automation.finishRun` avec les valeurs d'avant. Ne lève jamais : tout échec est dans `failures`. S'arrête au premier refus de
 * confirmation de prêt au lieu de le répéter. **Jamais** de changement d’étape ni d’action sur le projet.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { BoardArchiveState, BoardState, BoardTemplatesState } from '../../../../core/contracts/api/boards';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { RunRecord } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { compareFreeColumns } from '../../../../core/domain/board';
import { intakeColumnId } from '../../../../core/domain/board-archive';
import { BUTTON_MAX_CARDS_CREATED } from '../../../../core/domain/automation-limits';
import {
  DUE_DAYS_UNREAD,
  assigneeUnsetNote,
  DUE_NO_FIELD,
  dueCountedNote,
  dueInWorkdays,
  dueNonWorkdayNote,
  dueUnreadFor,
  dueUnsetNote,
  effectsFit,
  planButtonRun,
  serializeEffects,
  type ButtonSpec,
  type EffectCard,
  type EffectChange,
  type DueDaysOf,
  type DueDaysResult,
  type Plan,
  type PlanCard,
  type PlanRights,
  type PlanState,
  type RunEffects,
  type Step,
} from '../../../../core/domain/automation-steps';
import { dueKeyOf } from '../../../../core/domain/automation-dates';
import { DEPARTURE_DAYS } from '../../../../core/domain/workday-words';
import { templateAssigneeOf } from '../../../../core/domain/automation-repeat';
import { findType } from '../../../../core/domain/method-model';
import { calendarFor, normalizeName, sameName, type ResolvedCalendar, type WorkcalCalendars } from '../../../../core/domain/workcal-resolve';
import { runTemplateCard, type CopyCall } from './card-copy-run';
import { UNEXPECTED_FAILURE } from '../../../components/error-messages';

export type RunCall = CopyCall;

/** Droits **déjà lus** sans trace : la suite n'appelle jamais une méthode qu'ils refusent. `partial` compte pour « non » (bouton grisé). */
export interface RunRights extends PlanRights {
  /** `automation.beginRun`, `finishRun` et `markUndone`. */
  press: boolean;
  /** `board.restoreCards` (annuler un archivage). */
  restore: boolean;
  /** Lectures utiles : sans elles l'aperçu ne les affirme pas. */
  readLabels: boolean;
  readDone: boolean;
}

/** État du tableau lu une fois (sans trace) : tout ce que l'aperçu, l'exécution et l'annulation savent des cartes. */
export interface ButtonContext {
  projectId: string;
  viewKey: string;
  def: MethodDefinition;
  me: string;
  /** Colonne qui reçoit les cartes nouvelles (celle où une carte sans rangement s'affiche), `null` : aucune. */
  intakeId: string | null;
  columns: { id: string; label: string; archived: boolean }[];
  placements: Map<string, string>;
  archivedCards: Set<string>;
  doneIds: Set<string>;
  items: Item[];
  labels: { id: string; name: string }[];
  assignments: { itemId: string; labelId: string }[];
  templates: { id: string; typeKey: string; title: string; usable: boolean; archivedAt: string | null; fields: Record<string, unknown>; labelNames: string[]; entries: string[] }[];
  /**
   * Jours de travail de la personne responsable, lus par l'écran (`use-automations.ts`, jamais ici : CAL-f, D-164). **Absent = jours non lus** : l'échéance d'un
   * geste « dans N jours de travail » n'est pas posée et la phrase le dit.
   */
  dueDays?: DueDaysOf;
  /**
   * Le compte ne lit pas chaque élément du projet (EQUIPE-DROITS, relance 1 de 1b, décision (f)) : `items` ne porte alors que les cartes lues, et
   * un bouton de colonne ne s'applique pas (`COLUMN_BUTTON_PARTIAL`). Dit par l'écran, qui a **déjà lu** les droits sans trace (`readRights` de
   * `use-automations.ts`, prédicat unique `wholeProjectReadable`) : la suite n'ajoute aucun appel. Absent ou faux : lu en entier.
   */
  partial?: boolean;
}

/** Phrase d'un bouton de colonne pour un compte qui ne lit pas chaque élément du projet (décision (f)) : rien n'est touché. */
export const COLUMN_BUTTON_PARTIAL = 'Votre compte ne lit pas chaque élément de ce projet : ce bouton de colonne ne s’applique pas (il ne toucherait que les cartes que vous lisez).';

export interface RunFailure {
  ref: string;
  message: string;
  /** Motif technique d'un refus de garde (confirmation de prêt retirée…). */
  reason: string | null;
}

export interface ButtonRunResult {
  /** `false` : rien n'a été écrit (réclamation refusée, droit manquant). */
  started: boolean;
  run: RunRecord | null;
  status: 'done' | 'partial' | null;
  effects: RunEffects;
  failures: RunFailure[];
  /** Phrase prête à afficher quand rien n'a démarré. */
  refusal: string | null;
  touched: number;
  created: number;
  /** Phrases sur l'échéance posée ou non posée (origine des jours, « tombe un jour non travaillé », raison), à dire après l'appui. Facultatif : absent = rien à dire. */
  notes?: string[];
}

const errOf = (e: unknown): { message: string; reason: string | null; code: string | null } => {
  const err = e as { message?: unknown; code?: unknown; details?: { reason?: unknown } | null };
  return { message: typeof err?.message === 'string' ? err.message : UNEXPECTED_FAILURE, reason: typeof err?.details?.reason === 'string' ? err.details.reason : null, code: typeof err?.code === 'string' ? err.code : null };
};
export const LENT_REASON = 'lent_confirmation_required';

/* ------------------------------------------------------------------------------------------------ Jours de travail (CAL-f) : choix, sans lecture */

/** Ce que l'écran a lu des jours de travail : les calendriers, si ce compte lit les jours de toutes les personnes, et son propre nom. */
export interface DueDaysRead {
  calendars: WorkcalCalendars;
  /** Droit `workcal.people` : sans lui, ce compte ne lit que ses propres jours (D-136 Q2). */
  readsPeople: boolean;
  me: string;
}

/** Libellé de l'origine des jours comptés (GANTT-LIENS, règle CH-12 : une seule formulation, aussi employée par le Gantt, `gantt-row-days.ts`). */
export const originWords = (origin: ResolvedCalendar['origin'], person: string | null): string =>
  origin === 'person' ? `jours de ${person ?? ''}` : origin === 'project' ? 'jours du projet' : origin === 'default' ? DEPARTURE_DAYS : 'jours de l’équipe';
const originOf = (r: ResolvedCalendar): string => originWords(r.origin, r.person);

/**
 * Jours à compter pour une personne (Q1 : la personne nommée responsable, sinon l'équipe ; chaque jour compté prend le rythme en vigueur ce jour-là, CAL-r). **L'écran ne devine
 * jamais** (PD-4) : jours non lus (`read` nul), ou carte d'une autre personne pour un compte qui ne lit pas les jours de tout l'espace → `{ ok: false, why }`, et l'échéance n'est pas
 * posée. Un compte limité compte avec ses propres jours (ligne à son compte, ou son nom) et, sans personne nommée, avec ceux de l'équipe, que tout compte lit.
 */
export function dueDaysFrom(read: DueDaysRead | null, today: string): DueDaysOf {
  const memo = new Map<string, DueDaysResult>();
  return (who) => {
    const name = normalizeName(who);
    const known = memo.get(name);
    if (known) return known;
    let result: DueDaysResult;
    if (!read) result = { ok: false, why: DUE_DAYS_UNREAD };
    else if (name !== '' && !read.readsPeople && !sameName(name, read.me) && !read.calendars.people.some((p) => sameName(p.name, name))) result = { ok: false, why: dueUnreadFor(name) };
    else {
      try {
        const r = calendarFor(name === '' ? null : name, read.calendars, { asOf: today });
        result = { ok: true, calendar: r.calendar, origin: originOf(r) };
      } catch {
        result = { ok: false, why: DUE_DAYS_UNREAD };
      }
    }
    memo.set(name, result);
    return result;
  };
}


/* ------------------------------------------------------------------------------------------------ Lecture du tableau */

/** Lit le tableau pour un bouton. `read` : lectures permises (sans elles, l'état reste vide et l'aperçu ne l'affirme pas). */
export async function readButtonContext(call: RunCall, a: { projectId: string; viewKey: string; def: MethodDefinition; me: string; read: { labels: boolean; done: boolean; templates: boolean }; dueDays?: DueDaysOf; /** Décision (f) : le compte ne lit pas chaque élément du projet (droits déjà lus par l'écran). */ partial?: boolean }): Promise<ButtonContext> {
  const board = (await call('board.get', { projectId: a.projectId, viewKey: a.viewKey })) as BoardState;
  const archive = (await call('board.getArchive', { projectId: a.projectId, viewKey: a.viewKey })) as BoardArchiveState;
  const sorted = [...board.columns].sort(compareFreeColumns);
  const archivedCols = new Set(archive.columns.map((c) => c.columnId));
  const items = (await call('items.list', { projectId: a.projectId })) as Item[];
  const done = a.read.done ? ((await call('board.getDone', { projectId: a.projectId })) as { done: { itemId: string }[] }).done.map((d) => d.itemId) : [];
  const labelState = a.read.labels ? ((await call('label.get', { projectId: a.projectId })) as LabelState) : { labels: [], assignments: [] };
  const templates = a.read.templates ? ((await call('board.getTemplates', { projectId: a.projectId })) as BoardTemplatesState).templates : [];
  return {
    projectId: a.projectId,
    viewKey: a.viewKey,
    def: a.def,
    me: a.me,
    intakeId: intakeColumnId(sorted, archivedCols, archive.intakeColumnId),
    columns: sorted.map((c) => ({ id: c.id, label: c.label, archived: archivedCols.has(c.id) })),
    placements: new Map(board.placements.map((p) => [p.itemId, p.columnId])),
    archivedCards: new Set(archive.cards.map((c) => c.itemId)),
    doneIds: new Set(done),
    items,
    labels: labelState.labels.map((l) => ({ id: l.id, name: l.name })),
    assignments: labelState.assignments.map((x) => ({ itemId: x.itemId, labelId: x.labelId })),
    templates: templates.map((t) => ({ id: t.id, typeKey: t.typeKey, title: t.title, usable: t.usable, archivedAt: t.archivedAt, fields: t.fields, labelNames: t.labelNames, entries: t.entries })),
    ...(a.dueDays ? { dueDays: a.dueDays } : {}),
    // Décision (f) : `items` ne porte que les cartes lues ; l'écran dit (droits déjà lus sans trace, `readRights`) si le compte ne lit pas chaque élément.
    ...(a.partial ? { partial: true } : {}),
  };
}

/** Colonne où la carte s'affiche : son rangement s'il est connu, sinon la colonne des cartes nouvelles. */
export function columnOf(ctx: ButtonContext, itemId: string): string | null {
  const at = ctx.placements.get(itemId);
  return at !== undefined && ctx.columns.some((c) => c.id === at) ? at : ctx.intakeId;
}

const roleKey = (ctx: ButtonContext, typeKey: string, role: 'assignee'): string | null => findType(ctx.def, typeKey)?.roles?.[role] ?? null;
/** Champ d'échéance d'un type, lu comme les règles, les répétitions et l'échéance qui se répète : rôle « échéance », sinon rôle « date » (« Tableau libre »). */
const dueKeyFor = (ctx: ButtonContext, typeKey: string): string | null => dueKeyOf(findType(ctx.def, typeKey));

export function planCard(ctx: ButtonContext, item: Item): PlanCard {
  const type = findType(ctx.def, item.typeKey);
  const due = dueKeyFor(ctx, item.typeKey);
  const assignee = roleKey(ctx, item.typeKey, 'assignee');
  const dueValue = due ? item.fields[due] : null;
  const who = assignee ? item.fields[assignee] : null;
  const labelIds = new Set(ctx.assignments.filter((x) => x.itemId === item.id).map((x) => x.labelId));
  return {
    id: item.id,
    ref: item.ref,
    title: item.title,
    columnId: columnOf(ctx, item.id),
    done: ctx.doneIds.has(item.id),
    hasDoneBox: !!type && !type.workflow,
    onSteps: !!type?.workflow,
    archived: ctx.archivedCards.has(item.id),
    deleted: !!item.deletedAt,
    canEdit: true,
    labelNames: ctx.labels.filter((l) => labelIds.has(l.id)).map((l) => l.name),
    due: typeof dueValue === 'string' ? dueValue : null,
    assignee: typeof who === 'string' && who !== '' ? who : null,
    hasDue: due !== null,
    hasAssignee: assignee !== null,
  };
}

/**
 * Personne que recevra la carte créée d'un modèle (champ du rôle `assignee`) : celle du modèle, sinon la valeur par défaut du champ (la création l'applique,
 * `items.create`) ; `null` : aucune. Sert à l'aperçu ; l'écriture lit la personne sur la carte créée (`assigneeOf`).
 */
export function templateAssignee(ctx: ButtonContext, t: ButtonContext['templates'][number]): string | null {
  return templateAssigneeOf(ctx.def, t.typeKey, t.fields);
}

/** Personne nommée responsable d'une carte **telle qu'elle est écrite** (champ du rôle `assignee`), `null` : aucune ou type sans responsable. */
export function assigneeOf(ctx: ButtonContext, item: Item): string | null {
  const key = roleKey(ctx, item.typeKey, 'assignee');
  const v = key ? item.fields[key] : null;
  return typeof v === 'string' && v.trim() !== '' ? v : null;
}

export const planState = (ctx: ButtonContext): PlanState => ({
  columns: ctx.columns,
  labelNames: ctx.labels.map((l) => l.name),
  me: ctx.me,
  templates: ctx.templates.map((t) => ({ id: t.id, title: t.title, usable: t.usable, archived: t.archivedAt !== null, assignee: templateAssignee(ctx, t), hasDue: dueKeyFor(ctx, t.typeKey) !== null, hasAssignee: roleKey(ctx, t.typeKey, 'assignee') !== null })),
  ...(ctx.dueDays ? { dueDays: ctx.dueDays } : {}),
});

/** Cartes que vise un bouton : la carte pressée, ou les cartes affichées d'une colonne (terminées seulement pour « column+done »), dans l'ordre d'affichage. */
export function targetCards(ctx: ButtonContext, spec: ButtonSpec, pressedId: string | null): PlanCard[] {
  const shown = (i: Item) => !ctx.archivedCards.has(i.id);
  if (spec.target.kind === 'card') {
    const item = ctx.items.find((i) => i.id === pressedId);
    return item ? [planCard(ctx, item)] : [];
  }
  if (spec.target.kind === 'new') return [];
  const col = spec.target.column;
  const doneOnly = spec.target.doneOnly;
  const cards = ctx.items
    .filter((i) => !i.deletedAt && shown(i) && columnOf(ctx, i.id) === col)
    .sort((a, b) => ((a.rank ?? '￿') < (b.rank ?? '￿') ? -1 : (a.rank ?? '￿') > (b.rank ?? '￿') ? 1 : a.ref.localeCompare(b.ref, 'fr', { numeric: true })));
  return cards.map((i) => planCard(ctx, i)).filter((c) => !doneOnly || c.done);
}

/** Aperçu d'un bouton sur l'état lu. */
export function previewOf(ctx: ButtonContext, spec: ButtonSpec, pressedId: string | null, rights: RunRights, today: string): Plan {
  // Décision (f) : un bouton de colonne vise « toutes » les cartes d'une colonne ; un lecteur partiel n'en connaît qu'une partie — bloqué, avec sa phrase.
  if (spec.target.kind === 'column' && ctx.partial) return { willDo: [], notTouched: [], overflow: 0, blocked: COLUMN_BUTTON_PARTIAL, archives: spec.steps.some((s) => s.kind === 'archive'), creates: 0 };
  return planButtonRun(spec, targetCards(ctx, spec, pressedId), planState(ctx), rights, today);
}

/* ------------------------------------------------------------------------------------------------ Gestes */

async function freshItem(call: RunCall, id: string): Promise<Item> {
  return (await call('items.get', { id })) as Item;
}

/** Applique un geste sur une carte ; rend le changement à noter (valeurs d'avant et d'après), ou `null` si rien n'a changé. Lève en cas d'échec. */
async function applyStep(call: RunCall, ctx: ButtonContext, item: Item, step: Step, today: string, notes: string[]): Promise<EffectChange | null> {
  switch (step.kind) {
    case 'move': {
      const col = ctx.columns.find((c) => c.id === step.column);
      const from = columnOf(ctx, item.id);
      if (!col || col.archived || from === step.column) return null;
      await call('board.placeCard', { itemId: item.id, viewKey: ctx.viewKey, columnId: step.column });
      ctx.placements.set(item.id, step.column);
      return { kind: 'move', before: { column: from, rank: item.rank ?? null }, after: { column: step.column, rank: null } };
    }
    case 'done': {
      const before = ctx.doneIds.has(item.id);
      if (before === step.done) return null;
      await call('board.setDone', { itemId: item.id, done: step.done });
      if (step.done) ctx.doneIds.add(item.id);
      else ctx.doneIds.delete(item.id);
      return { kind: 'done', before, after: step.done };
    }
    case 'label': {
      const label = ctx.labels.find((l) => l.name === step.name);
      if (!label) return null;
      const has = ctx.assignments.some((x) => x.itemId === item.id && x.labelId === label.id);
      if ((step.mode === 'add') === has) return null;
      await call(step.mode === 'add' ? 'label.attach' : 'label.detach', { itemId: item.id, labelId: label.id });
      if (step.mode === 'add') ctx.assignments.push({ itemId: item.id, labelId: label.id });
      else ctx.assignments = ctx.assignments.filter((x) => !(x.itemId === item.id && x.labelId === label.id));
      return { kind: 'label', before: has, after: !has, labelId: label.id };
    }
    case 'due': {
      const key = dueKeyFor(ctx, item.typeKey);
      if (!key) {
        // Aucun champ où l'écrire : rien n'est écrit, et la phrase le dit (l'aperçu ne l'a pas annoncée).
        if (step.days !== null) notes.push(dueUnsetNote(item.ref, DUE_NO_FIELD));
        return null;
      }
      const fresh = await freshItem(call, item.id);
      const now = fresh.fields[key];
      const before = typeof now === 'string' ? now : null;
      let to: string | null = null;
      let said: string[] = [];
      if (step.days !== null) {
        // Les jours de la personne nommée responsable de la carte **maintenant** (un geste « responsable » qui précède est déjà écrit), sinon ceux de l'équipe.
        const akey = roleKey(ctx, item.typeKey, 'assignee');
        const who = akey ? fresh.fields[akey] : null;
        const out = dueInWorkdays(today, step.days, typeof who === 'string' && who.trim() !== '' ? who : null, ctx.dueDays);
        if (out.due === null) {
          notes.push(dueUnsetNote(item.ref, out.why));
          return null;
        }
        to = out.due;
        said = [dueCountedNote(out.origin), ...(out.nonWorkday ? [dueNonWorkdayNote(item.ref, out.due)] : [])];
      }
      if (before === to) return null;
      const rev = (await freshItem(call, item.id)).rev;
      await call('items.update', { id: item.id, rev, fields: { [key]: to } });
      notes.push(...said);
      return { kind: 'due', before, after: to };
    }
    case 'assignee': {
      const key = roleKey(ctx, item.typeKey, 'assignee');
      if (!key) {
        notes.push(assigneeUnsetNote(item.ref));
        return null;
      }
      const to = step.who === 'me' ? ctx.me : step.who === 'none' ? null : (step.name ?? null);
      const fresh = await freshItem(call, item.id);
      const now = fresh.fields[key];
      const before = typeof now === 'string' && now !== '' ? now : null;
      if (before === to) return null;
      await call('items.update', { id: item.id, rev: fresh.rev, fields: { [key]: to } });
      return { kind: 'assignee', before, after: to };
    }
    case 'archive': {
      await call('board.archiveCards', { projectId: ctx.projectId, viewKey: ctx.viewKey, itemIds: [item.id] });
      ctx.archivedCards.add(item.id);
      return { kind: 'archive', before: false, after: true };
    }
    case 'comment': {
      await call('comment.add', { itemId: item.id, text: step.text });
      return { kind: 'comment', before: null, after: true };
    }
  }
}

/** Suite complète d'un bouton. `pressId` : identifiant de cet appui (forme d'un identifiant de l'application). */
export async function runButton(
  call: RunCall,
  ctx: ButtonContext,
  a: { buttonId: string; scope: 'card' | 'board'; spec: ButtonSpec; pressedId: string | null; today: string; station: string; pressId: string; rights: RunRights; /** Reprise d'une ligne « interrompue » de la même personne et du même poste : pas de nouvelle réclamation. */ resume?: RunRecord | undefined },
): Promise<ButtonRunResult> {
  const result: ButtonRunResult = { started: false, run: null, status: null, effects: { cards: [] }, failures: [], refusal: null, touched: 0, created: 0 };
  const plan = previewOf(ctx, a.spec, a.pressedId, a.rights, a.today);
  if (plan.blocked !== null) {
    result.refusal = plan.blocked;
    return result;
  }
  if (!a.rights.press) {
    result.refusal = 'Votre compte ne peut pas utiliser ce bouton.';
    return result;
  }
  if (plan.willDo.length === 0) {
    result.refusal = plan.notTouched[0] ? `Rien à faire : ${plan.notTouched[0].why}.` : 'Rien à faire : aucune carte n’est visée.';
    return result;
  }
  if (a.resume) {
    result.run = a.resume;
  } else {
    try {
      result.run = (await call('automation.beginRun', {
        projectId: ctx.projectId,
        sourceKind: 'button',
        sourceId: a.buttonId,
        ...(a.scope === 'card' && a.pressedId ? { cardId: a.pressedId } : {}),
        occurrenceOn: a.pressId,
        today: a.today,
        station: a.station,
      })) as RunRecord;
    } catch (e) {
      result.refusal = errOf(e).message;
      return result;
    }
  }
  result.started = true;
  let stopped = false;
  const notes: string[] = [];
  const note = (card: EffectCard, change: EffectChange | null): void => {
    if (change) card.changes.push(change);
  };
  const fail = (ref: string, e: unknown): void => {
    const x = errOf(e);
    result.failures.push({ ref, message: x.message, reason: x.reason });
    if (x.reason === LENT_REASON) stopped = true;
  };
  if (a.spec.target.kind === 'new') {
    const t = ctx.templates.find((x) => x.id === (a.spec.target as { template: string }).template);
    if (t && result.created < BUTTON_MAX_CARDS_CREATED) {
      const first = a.spec.target.column === ctx.intakeId;
      const r = await runTemplateCard(
        call,
        ctx.projectId,
        { typeKey: t.typeKey, fields: t.fields, labelNames: t.labelNames, entries: t.entries },
        t.title,
        { viewKey: ctx.viewKey, columnId: first ? null : a.spec.target.column },
        { readLabels: a.rights.readLabels, attachLabels: a.rights.labels, addEntries: a.rights.comment, placeCard: a.rights.place },
      );
      if (!r.item) {
        const f = r.failures[0];
        result.failures.push({ ref: '', message: f?.message ?? 'La carte n’a pas pu être créée.', reason: f?.reason ?? null });
      } else {
        result.created += 1;
        const card: EffectCard = { id: r.item.id, created: true, changes: [] };
        result.effects.cards.push(card);
        for (const f of r.failures) result.failures.push({ ref: r.item.ref, message: f.message, reason: f.reason });
        let item = r.item;
        for (const step of a.spec.steps) {
          if (stopped) break;
          try {
            if (!ctx.items.some((i) => i.id === item.id)) ctx.items.push(item);
            item = await freshItem(call, item.id);
            note(card, await applyStep(call, ctx, item, step, a.today, notes));
          } catch (e) {
            fail(item.ref, e);
            break;
          }
        }
      }
    }
  } else {
    for (const w of plan.willDo) {
      if (stopped) break;
      const item = ctx.items.find((i) => i.id === w.cardId);
      if (!item) continue;
      const card: EffectCard = { id: item.id, changes: [] };
      for (const step of a.spec.steps) {
        try {
          note(card, await applyStep(call, ctx, item, step, a.today, notes));
        } catch (e) {
          fail(item.ref, e);
          break; // les gestes suivants de cette carte ne sont pas tentés ; on passe à la carte suivante
        }
        if (stopped) break;
      }
      if (card.changes.length > 0) {
        result.effects.cards.push(card);
        result.touched += 1;
      }
    }
  }
  // Bilan : 16 Ko au plus ; au-delà, l'annulation ne couvre que les premières cartes (dit).
  while (!effectsFit(result.effects) && result.effects.cards.length > 0) {
    result.effects.cards.pop();
    if (!result.failures.some((f) => f.message.startsWith('Le bilan'))) result.failures.push({ ref: '', message: 'Le bilan est trop long : l’annulation ne couvrira pas toutes les cartes.', reason: null });
  }
  if (notes.length > 0) result.notes = [...new Set(notes)];
  result.status = result.failures.length === 0 ? 'done' : 'partial';
  try {
    result.run = (await call('automation.finishRun', { projectId: ctx.projectId, runId: result.run!.id, status: result.status, effects: serializeEffects(result.effects) })) as RunRecord;
  } catch (e) {
    result.failures.push({ ref: '', message: errOf(e).message, reason: errOf(e).reason });
  }
  return result;
}
