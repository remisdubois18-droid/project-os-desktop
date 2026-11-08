/**
 * Règles d'échéance, côté écran (T12c, UC-37, UC-42) : sans React, `call` injecté, ne lève jamais. Modèle : `automation-open.ts` (T11c) et `rules-run.ts`
 * (T12a) — **pas de second moteur** : mêmes gestes (`applyAction`), mêmes exécutions (`rule.begin`, `rule.finish`, `rule.skip`), même plafond, même pause.
 *
 * Quand : à l'**ouverture de l'application** pour un projet à tableau, puis si le jour change application ouverte (`use-due-rules.ts`) ; rien application
 * fermée, rien pour ce qu'un autre poste reçoit. Le jour (`today`) est **passé par l'écran** : jamais lu ici, jamais lu sur l'horloge d'un poste qui rejoue.
 *
 * Ordre fixe : (a) tout se lit et se juge **avant d'écrire**, sur l'état des cartes au départ du tour — ce que fait une règle ne réveille donc jamais une
 * autre règle ; (b) si une règle devait agir mais que le projet est en pause, en lecture seule ou **prêté** (modification non confirmée par la personne),
 * **aucune écriture, aucune fenêtre de confirmation** : le saut est dit à l'écran (D-87, jamais confirmé à la place de la personne) ; (c) sinon, par règle
 * puis par carte : plafond de l'heure, `rule.claimFired` (la marque : une seule fois par carte et par échéance), `rule.begin`, les gestes, `rule.finish`.
 * Une carte à étapes, archivée ou supprimée, ou sans échéance, est **ignorée** sans rien écrire. Une règle d'échéance ne change jamais l'échéance, le
 * responsable ni l'étape, et ne publie aucun événement : elle ne réveille aucune règle d'événement.
 */
import type { RuleRecord, RulesFired, RulesState } from '../../../../core/contracts/api/rules';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { Item } from '../../../../core/contracts/entities';
import { dueKeyOf } from '../../../../core/domain/automation-dates';
import {
  byRuleOrder,
  conditionHolds,
  dueFireKey,
  dueMatches,
  isDueTrigger,
  ruleDayOf,
  type RuleSpec,
  type SkipReason,
} from '../../../../core/domain/automation-rules';
import { findType } from '../../../../core/domain/method-model';
import { calendarFor, calendarsOf, type WorkcalCalendars } from '../../../../core/domain/workcal-resolve';
import { calendarsForProject } from '../../../../core/domain/workcal-lent';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import type { WorkcalState } from '../../../../core/contracts/api/workcal';
import { LENT_REASON, planCard, readButtonContext, type ButtonContext } from './automation-run';
import { applyAction, cardViewOf, errOf, needs, pendingActions, reasonOf, type RuleRights, type RunCall } from './rules-run';
import { DUE_CAP, DUE_LENT, DUE_NO_CALENDAR, DUE_PAUSED, DUE_READ_ONLY, DUE_STOPPED, dueActed, dueBlocked, dueDenied, duePartial } from './rules-due-messages';

export interface DueRights extends RuleRights {
  /** `rule.claimFired` : sans lui, rien n'est tenté. */
  claim: boolean;
}

export interface DuePair {
  rule: RuleRecord;
  itemId: string;
  /** Marque : échéance de la carte + seuil. */
  fireKey: string;
}

const firedKey = (ruleId: string, itemId: string, fireKey: string): string => `${ruleId}|${itemId}|${fireKey}`;
export const firedSetOf = (list: RulesFired | null): Set<string> => new Set((list?.fired ?? []).map((f) => firedKey(f.ruleId, f.itemId, f.fireKey)));

/** Règles d'échéance du tableau qui peuvent agir : actives, lisibles, avec un déclencheur d'échéance. */
export function dueRulesOf(state: RulesState, viewKey: string): RuleRecord[] {
  return byRuleOrder(state.rules.filter((r) => r.viewKey === viewKey)).filter((r) => r.archivedAt === null && r.enabled && r.problem === null && r.spec !== null && isDueTrigger(r.spec.when));
}

/** Échéance de la carte, lue comme le serveur la lit (`dueKeyOf`), `null` : le type n'en a pas ou la carte n'en a pas. */
function dueOf(def: MethodDefinition, item: Item): string | null {
  const key = dueKeyOf(findType(def, item.typeKey));
  const v = key ? item.fields[key] : null;
  return typeof v === 'string' && v !== '' ? v : null;
}

/** Personne nommée responsable de la carte (champ du rôle `assignee`, lu comme le serveur le lit) ; `null` : aucune. */
function assigneeOf(def: MethodDefinition, item: Item): string | null {
  const key = findType(def, item.typeKey)?.roles?.assignee;
  const v = key ? item.fields[key] : null;
  return typeof v === 'string' && v.trim() !== '' ? v : null;
}

/**
 * Ce que ferait le tour, **sans rien écrire** : pour chaque règle d'échéance (rang puis identifiant) et chaque carte lisible dont l'échéance correspond,
 * dont les conditions tiennent et dont la marque n'existe pas. Jugé sur l'état de départ : rien de ce qu'une règle fera n'en change une autre. Les cartes
 * à étapes, archivées, supprimées ou sans échéance n'y figurent jamais.
 */
export function planDue(
  ctx: ButtonContext,
  state: RulesState,
  fired: ReadonlySet<string>,
  today: string,
  known: { done: boolean; labels: boolean } = { done: true, labels: true },
  calendarOf: CalendarOf | null = null,
): DuePair[] {
  const pairs: DuePair[] = [];
  const cards = ctx.items
    .map((item) => ({ item, due: dueOf(ctx.def, item) }))
    .filter((c): c is { item: Item; due: string } => c.due !== null)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0));
  for (const rule of dueRulesOf(state, ctx.viewKey)) {
    const spec = rule.spec as RuleSpec;
    if (!isDueTrigger(spec.when)) continue;
    // Une condition que le compte ne peut pas vérifier (il ne lit ni les cases « Terminé » ni les étiquettes) : la règle n'agit pas, au lieu de deviner.
    if ((!known.done && spec.only.some((c) => c.kind === 'notDone')) || (!known.labels && spec.only.some((c) => c.kind === 'label'))) continue;
    for (const { item, due } of cards) {
      const card = planCard(ctx, item);
      if (card.deleted || card.archived || card.onSteps) continue;
      const view = cardViewOf(ctx, item.id);
      // « Dans N jours » compte les jours de travail de la personne nommée responsable de la carte, sinon de l'équipe (CAL-d). Sans calendrier lu,
      // la règle n'agit pas, au lieu de deviner (PD-4). Le serveur refait ce compte avec son propre calendrier : celui-ci ne fait que choisir.
      const cal = spec.when.kind === 'dueIn' && calendarOf ? calendarOf(assigneeOf(ctx.def, item)) : null;
      // PD-2 jugé comme le serveur (jour local de création de la règle, Demande 25) ; une carte qu'on ne sait pas juger est sautée, jamais
      // tout le tour (intégration de CAL-d, D-160).
      let matches: boolean;
      try {
        matches = dueMatches(spec.when, due, today, { cal, ruleFrom: ruleDayOf(rule.createdAt) });
      } catch {
        matches = false;
      }
      if (!matches) continue;
      if (!spec.only.every((c) => conditionHolds(c, view))) continue;
      const key = dueFireKey(spec.when, due);
      if (key === null || fired.has(firedKey(rule.id, item.id, key))) continue;
      pairs.push({ rule, itemId: item.id, fireKey: key });
    }
  }
  return pairs;
}

/** Calendrier de travail d'une personne (`null` : l'équipe), tel que l'écran l'a lu ; mémorisé par nom pendant un tour. */
export type CalendarOf = (who: string | null) => WorkCalendar;

/** Fabrique de `CalendarOf` d'après les jours lus (équipe, personnes que ce compte lit) ; chaque jour compté prend le rythme en vigueur ce jour-là (CAL-r, Demande 21). */
export function calendarOfDay(calendars: WorkcalCalendars, today: string): CalendarOf {
  const memo = new Map<string, WorkCalendar>();
  return (who) => {
    const key = who ?? '';
    let cal = memo.get(key);
    if (!cal) {
      cal = calendarFor(who, calendars, { asOf: today }).calendar;
      memo.set(key, cal);
    }
    return cal;
  };
}

/** Ce qui empêche d'écrire, avant tout appel : pause, projet qui ne se modifie pas, projet prêté sans accord. `null` : on peut écrire. */
export function dueBlocker(a: { paused: boolean; writable: boolean; lent: boolean }): string | null {
  if (a.paused) return DUE_PAUSED;
  if (!a.writable) return DUE_READ_ONLY;
  if (a.lent) return DUE_LENT;
  return null;
}

export type DueOutcomeStatus = 'done' | 'partial' | 'nothing';
export interface DueOutcome {
  ruleId: string;
  itemId: string;
  status: DueOutcomeStatus;
  reason: SkipReason | null;
}

export interface DueRunResult {
  outcomes: DueOutcome[];
  /** Cartes sur lesquelles une règle a agi (entièrement). */
  done: number;
  partial: number;
  /** Cartes que le compte n'a pas le droit de modifier (rien n'est tenté, rien n'est écrit). */
  denied: number;
  /** Marque déjà posée (par ce poste ou un autre) : rien à faire, rien à dire. */
  already: number;
  /** `true` : le plafond de l'heure a coupé le tour ; les cartes restantes seront traitées à la prochaine ouverture (leur marque n'est pas posée). */
  capped: boolean;
  /** `true` : confirmation de prêt retirée, ou pause posée pendant le tour : le tour s'arrête au premier refus au lieu de le répéter. */
  stopped: boolean;
}

const emptyRun = (): DueRunResult => ({ outcomes: [], done: 0, partial: 0, denied: 0, already: 0, capped: false, stopped: false });

/**
 * Exécute le plan. Jamais d'exception. Sans le droit de réclamer la marque ou de laisser une trace, rien n'est tenté.
 * Ordre par carte : plafond → marque → (rien à faire : la marque suffit) → `rule.begin` → gestes → `rule.finish`.
 */
export async function runDueRules(call: RunCall, ctx: ButtonContext, a: { state: RulesState; pairs: readonly DuePair[]; today: string; rights: DueRights; station: string }): Promise<DueRunResult> {
  const out = emptyRun();
  if (!a.rights.claim || !a.rights.trace || a.state.paused) return out;
  let used = a.state.usedInHour;
  let capLineWritten = false;
  for (let i = 0; i < a.pairs.length; i++) {
    if (out.stopped || out.capped) break;
    const { rule, itemId, fireKey } = a.pairs[i]!;
    const item = ctx.items.find((x) => x.id === itemId);
    if (!item) continue;
    // Une carte archivée ou supprimée depuis le début du tour (par une règle précédente) n'est plus touchée ; sa marque n'est pas posée.
    const card = planCard(ctx, item);
    if (card.deleted || card.archived || card.onSteps) continue;
    const actions = (rule.spec as RuleSpec).then;
    const allowed = actions.filter((x) => needs(x, a.rights));
    if (allowed.length === 0) {
      out.denied += 1;
      continue;
    }
    if (used >= a.state.capPerHour) {
      out.capped = true;
      if (!capLineWritten) {
        capLineWritten = true;
        try {
          await call('rule.skip', { projectId: ctx.projectId, ruleId: rule.id, cardId: itemId, reason: 'cap', station: a.station });
        } catch (e) {
          if (errOf(e).reason === LENT_REASON) out.stopped = true;
        }
      }
      break;
    }
    try {
      await call('rule.claimFired', { projectId: ctx.projectId, ruleId: rule.id, itemId, fireKey, today: a.today });
    } catch (e) {
      const x = errOf(e);
      if (x.code === 'CONFLICT') out.already += 1;
      else if (x.reason === LENT_REASON || x.reason === 'paused') out.stopped = true;
      else if (x.code === 'FORBIDDEN') out.denied += 1;
      continue;
    }
    // La marque est posée : la règle a « agi » sur cette échéance, même s'il n'y avait rien à changer (état déjà celui qui est demandé).
    const todo = pendingActions(ctx, itemId, allowed);
    if (todo.length === 0 && allowed.length === actions.length) {
      out.outcomes.push({ ruleId: rule.id, itemId, status: 'nothing', reason: null });
      continue;
    }
    let run: { id: string } | null = null;
    try {
      run = (await call('rule.begin', { projectId: ctx.projectId, ruleId: rule.id, cardId: itemId, station: a.station })) as { id: string };
    } catch (e) {
      const x = errOf(e);
      if (x.reason === LENT_REASON) out.stopped = true;
      else if (x.reason === 'cap') out.capped = true;
      else if (x.reason === 'paused') out.stopped = true;
      continue;
    }
    used += 1;
    let reason: SkipReason | null = allowed.length < actions.length ? 'rights' : null;
    for (const action of allowed) {
      try {
        const done = await applyAction(call, ctx, itemId, action);
        if (typeof done === 'object') reason ??= done.skip;
        if (action.kind === 'archive' && done === 'changed') break;
      } catch (e) {
        reason = reasonOf(e);
        if (reason === 'lent') out.stopped = true;
        break;
      }
    }
    const status = reason === null ? 'done' : 'partial';
    try {
      await call('rule.finish', { projectId: ctx.projectId, runId: run.id, status, ...(reason !== null ? { reason } : {}) });
    } catch (e) {
      if (errOf(e).reason === LENT_REASON) out.stopped = true;
    }
    if (status === 'done') out.done += 1;
    else out.partial += 1;
    out.outcomes.push({ ruleId: rule.id, itemId, status, reason });
  }
  return out;
}

/** Phrases du tour (écran seulement) : jamais de titre de carte. */
export function dueLines(r: DueRunResult): string[] {
  const lines: string[] = [];
  if (r.done > 0) lines.push(dueActed(r.done));
  if (r.partial > 0) lines.push(duePartial(r.partial));
  if (r.denied > 0) lines.push(dueDenied(r.denied));
  if (r.capped) lines.push(DUE_CAP);
  if (r.stopped) lines.push(DUE_STOPPED);
  return lines;
}

/* ------------------------------------------------------------------------------------------------ Un tour */

export interface DueTourDeps {
  call: RunCall;
  /** Droit **déjà lu** sans trace (« selon l'élément » compte pour « non »). Hors équipe : tout permis. */
  ok: (method: string) => boolean;
  /** `true` : hors équipe. Le prêt (relais) ne se juge que là, jamais en espace d'équipe. */
  solo: boolean;
  /** Le projet est-il prêté ou donné depuis ce poste (relais du poste) ? Appelée seulement hors équipe, et seulement si une règle devait agir. */
  isLent: () => Promise<boolean>;
  projectId: string;
  viewKey: string;
  def: MethodDefinition;
  /** `false` : projet clos, archivé ou reçu en lecture seule. */
  writable: boolean;
  /** AAAA-MM-JJ du poste, passé par l'écran. */
  today: string;
  station: string;
  /**
   * Lecture des jours de travail (crochet unique `api/workcal.ts`, sous le compte décidé : D-121). Absente : `workcal.get` par `call`. Un échec ou un
   * refus de lire : « dans N jours » n'agit pas et le dit (PD-4).
   */
  readCalendars?: () => Promise<WorkcalCalendars>;
  /** Appelée quand le tour n'a pas pu agir à cause de la pause, de la lecture seule ou du prêt (aucune écriture). */
  onBlocked?: () => void;
}

export interface DueTourResult {
  /** Phrases à dire (vide : rien à dire). */
  lines: string[];
  /** `true` : au moins une écriture a été tentée. */
  wrote: boolean;
}

/** Méthodes dont les droits sont lus avant le tour. */
export const DUE_METHODS = ['workcal.get', 'rule.list', 'rule.listFired', 'rule.claimFired', 'rule.begin', 'rule.finish', 'rule.skip', 'board.get', 'board.getArchive', 'items.list', 'board.placeCard', 'board.setDone', 'label.attach', 'label.detach', 'board.archiveCards', 'comment.add', 'label.get', 'board.getDone'] as const;

/**
 * Un tour complet pour un projet et un jour. Ne lève jamais. **Lecture d'abord** : sans règle d'échéance active, sans carte concernée, sans les droits de
 * lire ou de réclamer, il ne dit rien et n'écrit rien (un compte sans droit ne laisse aucune ligne de refus). Si des cartes étaient concernées mais que la
 * pause, la lecture seule ou le prêt l'interdit : une phrase, aucune écriture, aucune fenêtre.
 */
export async function runDueTour(d: DueTourDeps): Promise<DueTourResult> {
  const quiet: DueTourResult = { lines: [], wrote: false };
  try {
    if (!d.ok('rule.list') || !d.ok('board.get') || !d.ok('items.list')) return quiet;
    const state = (await d.call('rule.list', { projectId: d.projectId })) as RulesState;
    if (dueRulesOf(state, d.viewKey).length === 0) return quiet;
    const ctx = await readButtonContext(d.call, { projectId: d.projectId, viewKey: d.viewKey, def: d.def, me: '', read: { labels: d.ok('label.get'), done: d.ok('board.getDone'), templates: false } });
    // Les jours de travail ne sont lus que si une règle « dans N jours » existe ; illisibles, elle n'agit pas et le dit (PD-4).
    const needsCalendar = dueRulesOf(state, d.viewKey).some((r) => (r.spec as RuleSpec).when.kind === 'dueIn');
    let calendarOf: CalendarOf | null = null;
    if (needsCalendar && d.ok('workcal.get')) {
      try {
        calendarOf = calendarOfDay(d.readCalendars ? await d.readCalendars() : calendarsForProject((await d.call('workcal.get', {})) as WorkcalState, d.projectId), d.today);
      } catch {
        calendarOf = null;
      }
    }
    const noCalendar: string[] = needsCalendar && calendarOf === null ? [DUE_NO_CALENDAR] : [];
    const fired = d.ok('rule.listFired') ? ((await d.call('rule.listFired', { projectId: d.projectId })) as RulesFired) : null;
    const pairs = planDue(ctx, state, firedSetOf(fired), d.today, { done: d.ok('board.getDone'), labels: d.ok('label.get') }, calendarOf);
    if (pairs.length === 0) return noCalendar.length > 0 ? { lines: noCalendar, wrote: false } : quiet;
    const rights: DueRights = {
      place: d.ok('board.placeCard'),
      setDone: d.ok('board.setDone'),
      labels: d.ok('label.attach') && d.ok('label.detach'),
      archive: d.ok('board.archiveCards'),
      comment: d.ok('comment.add'),
      trace: d.ok('rule.begin') && d.ok('rule.finish') && d.ok('rule.skip'),
      claim: d.ok('rule.claimFired'),
    };
    if (!rights.claim || !rights.trace) return noCalendar.length > 0 ? { lines: noCalendar, wrote: false } : quiet; // pas le droit d'écrire : rien n'est tenté, rien n'est dit
    const lent = d.solo && state.paused === false && d.writable ? await d.isLent() : false;
    const why = dueBlocker({ paused: state.paused, writable: d.writable, lent });
    if (why !== null) {
      d.onBlocked?.(); // la pause, la lecture seule ou le prêt a empêché d'agir : l'écran ne compte pas ce tour pour le jour (CORR-T12-REPRISE)
      return { lines: [dueBlocked(pairs.length, why), ...noCalendar], wrote: false };
    }
    const run = await runDueRules(d.call, ctx, { state, pairs, today: d.today, rights, station: d.station });
    // Une réclamation que le serveur refuse parce que la carte n'est pas concernée (règle créée après l'échéance, PD-2) n'écrit rien.
    const wrote = run.outcomes.length > 0 || run.already > 0 || run.denied > 0 || run.capped || run.stopped;
    return { lines: [...dueLines(run), ...noCalendar], wrote };
  } catch {
    return quiet; // un échec des règles d'échéance n'empêche jamais d'ouvrir le projet
  }
}

/* ------------------------------------------------------------------------------------------------ Un tour par projet, par personne et par jour */

/**
 * Registre des tours : **un seul tour utile par projet, par compte et par jour**, jamais doublé (deux ouvertures rapprochées, deux fenêtres du même poste). Le jour
 * est celui que l'écran passe ; rien n'est lu sur une horloge ici. `enter` protège un tour en cours ; `once` réclame le tour du jour pour ce compte (un autre compte,
 * dans la même session d'écran, a le sien : ses droits ne sont pas ceux du précédent). Un tour qui échoue, qui a agi, qui n'avait rien à faire ou que le plafond a
 * coupé reste compté pour le jour ; la marque d'échéance empêche de toute façon d'agir deux fois. **Un tour bloqué** (pause, lecture seule, prêt : aucune écriture)
 * est rendu par `release` : le tour suivant du même jour peut agir. `saidOnce` : la phrase de blocage n'est dite qu'une fois par projet, par compte et par jour.
 */
export function createDueTourGate(): {
  enter: (projectId: string) => boolean;
  leave: (projectId: string) => void;
  once: (projectId: string, who: string, day: string) => boolean;
  release: (projectId: string, who: string, day: string) => void;
  saidOnce: (projectId: string, who: string, day: string) => boolean;
  reset: () => void;
} {
  const doneOn = new Map<string, string>();
  const saidOn = new Map<string, string>();
  const running = new Set<string>();
  return {
    enter(projectId) {
      if (running.has(projectId)) return false;
      running.add(projectId);
      return true;
    },
    leave(projectId) {
      running.delete(projectId);
    },
    once(projectId, who, day) {
      const key = `${projectId}|${who}`;
      if (doneOn.get(key) === day) return false;
      doneOn.set(key, day);
      return true;
    },
    release(projectId, who, day) {
      const key = `${projectId}|${who}`;
      if (doneOn.get(key) === day) doneOn.delete(key);
    },
    saidOnce(projectId, who, day) {
      const key = `${projectId}|${who}`;
      if (saidOn.get(key) === day) return false;
      saidOn.set(key, day);
      return true;
    },
    reset() {
      doneOn.clear();
      saidOn.clear();
      running.clear();
    },
  };
}

/* ------------------------------------------------------------------------------------------------ Réveil à la levée de la pause */

const wakers = new Map<string, Set<() => void>>();

/** Le pilote d'échéance d'un projet affiché s'inscrit ici ; renvoie le désabonnement. Signal d'écran en mémoire : aucun appel du noyau. */
export function onDueWake(projectId: string, fn: () => void): () => void {
  const set = wakers.get(projectId) ?? new Set<() => void>();
  set.add(fn);
  wakers.set(projectId, set);
  return () => {
    set.delete(fn);
    if (set.size === 0 && wakers.get(projectId) === set) wakers.delete(projectId);
  };
}

/** Levée de la pause **du projet** (jamais d'un seul bouton, jamais une pose) réussie : réveille le pilote d'échéance du même projet, qui fait son tour aussitôt. */
export function wakeAfterPause(a: { projectId: string; buttonId?: string | null; paused: boolean }): void {
  if (a.paused || a.buttonId) return;
  for (const fn of [...(wakers.get(a.projectId) ?? [])]) fn();
}
