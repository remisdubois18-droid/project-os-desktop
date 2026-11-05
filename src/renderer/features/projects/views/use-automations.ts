/**
 * Boutons du Kanban pour l'écran (T11a, UC-16, UC-37) : lecture des boutons et des exécutions, droits (lus **sans trace** avant toute lecture ou
 * écriture : `permissionFor`, jamais un appel refusé), aperçu, appui, annulation, gestion des boutons. Aucune règle ici : les suites pures sont
 * `automation-run.ts` et `automation-undo.ts`. Rien ne se déclenche seul : chaque appui est un geste de la personne, sur ce poste.
 * État propre à chaque projet (L6) : tout est relu quand `projectId` ou `viewKey` change ; aucune valeur de l'ancien projet n'est gardée.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AutomationState, ButtonRecord, RunRecord } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { newId } from '../../../../core/domain/ids';
import { blockedSentence, DUE_DAYS_UNREAD, dueUnreadFor, needsPreview, STEP_RIGHT, type ButtonScope, type ButtonSpec, type DueDaysOf, type DueDaysResult, type Plan } from '../../../../core/domain/automation-steps';
import { calendarFor, normalizeName, sameName, type ResolvedCalendar, type WorkcalCalendars } from '../../../../core/domain/workcal-resolve';
import { call } from '../../../api/client';
import { loadCalendarsFor } from '../../../api/workcal';
import { decisionFor } from '../../../components/permissions';
import { useQuery } from '../../../api/hooks';
import { readScreenScope } from './use-current-person';
import { previewOf, readButtonContext, runButton, type ButtonContext, type ButtonRunResult, type RunCall, type RunRights } from './automation-run';
import { undoRun, type UndoResult } from './automation-undo';
import { undoDueRun } from './automation-due';
import { wakeAfterPause } from './rules-due';

/** Identifiant opaque de ce poste pour la durée de la session d'écran : sert à n'offrir « Reprendre » qu'à celui qui a démarré l'exécution. */
export const STATION = newId();

const NO_RIGHTS: RunRights = { place: false, setDone: false, labels: false, edit: false, archive: false, comment: false, create: false, press: false, restore: false, readLabels: false, readDone: false };

interface Loaded {
  list: boolean;
  manage: boolean;
  /** T11b : `automation.setDueRepeat` (régler l'échéance qui se répète d'une carte). */
  dueSet: boolean;
  rights: RunRights;
  readTemplates: boolean;
  me: string;
  state: AutomationState | null;
}

/** Droits lus sans trace. Droit partiel = non : un bouton n'est jamais appliqué à moitié (le bouton est grisé avec sa phrase). */
export async function readRights(projectId: string): Promise<{ list: boolean; manage: boolean; dueSet: boolean; rights: RunRights; readTemplates: boolean }> {
  const methods = ['automation.list', 'automation.saveButton', 'board.placeCard', 'board.setDone', 'label.attach', 'label.detach', 'items.update', 'board.archiveCards', 'comment.add', 'items.create', 'automation.beginRun', 'automation.finishRun', 'automation.markUndone', 'board.restoreCards', 'label.get', 'board.getDone', 'board.getTemplates', 'automation.setDueRepeat'];
  // Deux lectures sans trace pour toute la liste (même règle que `permissionFor` : hors équipe tout est permis ; « selon l'élément » compte pour « non »).
  const status = await call('access.status');
  const decisions = status.team ? (await call('access.myPermissions', { projectId })).capabilities : [];
  const ok = (m: string): boolean => {
    if (!status.team) return true;
    const d = decisions.find((c) => c.method === m)?.decision;
    return d === 'always' || d === 'granted';
  };
  return {
    list: ok('automation.list'),
    manage: ok('automation.saveButton'),
    dueSet: ok('automation.setDueRepeat'),
    readTemplates: ok('board.getTemplates'),
    rights: {
      place: ok('board.placeCard'),
      setDone: ok('board.setDone'),
      labels: ok('label.attach') && ok('label.detach'),
      edit: ok('items.update'),
      archive: ok('board.archiveCards'),
      comment: ok('comment.add'),
      create: ok('items.create') && ok('board.placeCard'),
      press: ok('automation.beginRun') && ok('automation.finishRun') && ok('automation.markUndone'),
      restore: ok('board.restoreCards'),
      readLabels: ok('label.get'),
      readDone: ok('board.getDone'),
    },
  };
}

/* ------------------------------------------------------------------------------------------------ Jours de travail (CAL-f) */

/** Ce que l'écran a lu des jours de travail : les calendriers, si ce compte lit les jours de toutes les personnes, et son propre nom. */
export interface DueDaysRead {
  calendars: WorkcalCalendars;
  /** Droit `workcal.people` : sans lui, ce compte ne lit que ses propres jours (D-136 Q2). */
  readsPeople: boolean;
  me: string;
}

const originOf = (r: ResolvedCalendar): string => (r.origin === 'person' ? `jours de ${r.person ?? ''}` : r.origin === 'project' ? 'jours du projet' : 'jours de l’équipe');

/**
 * Jours à compter pour une personne (Q1 : la personne nommée responsable, sinon l'équipe ; le rythme en vigueur est celui d'aujourd'hui, Demande 21). **L'écran ne devine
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

/**
 * Lit les jours de travail pour compter une échéance : le droit d'abord, sans trace (`decisionFor`, D-121), puis la lecture par le crochet unique sous le compte décidé. Un refus ou un
 * échec ne lève jamais : les jours sont « non lus » et l'échéance n'est pas posée, avec sa phrase.
 */
export async function loadDueDays(me: string, today: string): Promise<DueDaysOf> {
  try {
    const get = await decisionFor('workcal.get');
    if (get.permission !== 'yes') return dueDaysFrom(null, today);
    const people = await decisionFor('workcal.people');
    const calendars = await loadCalendarsFor(get.account);
    return dueDaysFrom({ calendars, readsPeople: people.permission === 'yes', me }, today);
  } catch {
    return dueDaysFrom(null, today);
  }
}

/** Phrase du bouton grisé (droits manquants), ou `null` : le bouton se presse. Même règle que l'aperçu (`planButtonRun`). */
export function blockedOf(spec: ButtonSpec, rights: RunRights, writable: boolean): string | null {
  if (!writable) return 'Ce projet ne se modifie pas : le bouton ne s’appuie pas.';
  const missing = spec.steps.filter((s) => !rights[STEP_RIGHT[s.kind]]).map((s) => s.kind);
  if (spec.target.kind === 'new' && !rights.create) missing.push('move');
  if (missing.length > 0) return blockedSentence(missing);
  if (!rights.press) return 'Votre compte ne peut pas utiliser ce bouton.';
  return null;
}

export interface PreviewState {
  button: ButtonRecord;
  spec: ButtonSpec;
  pressedId: string | null;
  plan: Plan;
  /** Le bouton attend « Appliquer » (tableau, ou geste qui archive) ; sinon il s'applique tout de suite. */
  ask: boolean;
}

export interface AutomationsUi {
  ready: boolean;
  /** Le compte ne lit pas les boutons : ni section, ni entrée (une fois, sans refus inscrit). */
  hidden: boolean;
  state: AutomationState | null;
  rights: RunRights;
  manage: boolean;
  /** Le compte peut régler l'échéance qui se répète d'une carte (T11b). */
  dueSet: boolean;
  /** Projet modifiable (actif, pas une copie) : sinon les boutons se lisent seulement. */
  writable: boolean;
  me: string;
  /** Identifiant opaque de ce poste (session d'écran). */
  station: string;
  today: () => string;
  reload: () => void;
  /** Aperçu d'un bouton sur le tableau tel qu'il est maintenant. */
  preview: (button: ButtonRecord, pressedId: string | null) => Promise<PreviewState | null>;
  press: (button: ButtonRecord, spec: ButtonSpec, pressedId: string | null) => Promise<ButtonRunResult>;
  resume: (button: ButtonRecord, spec: ButtonSpec, run: RunRecord) => Promise<ButtonRunResult>;
  leave: (run: RunRecord) => Promise<void>;
  undo: (run: RunRecord) => Promise<UndoResult>;
  save: (a: { id?: string; scope: ButtonScope; title: string; spec: ButtonSpec }) => Promise<void>;
  setAside: (id: string, aside: boolean) => Promise<void>;
  setPaused: (buttonId: string | null, paused: boolean) => Promise<void>;
  /** T11b : règle de l'échéance qui se répète d'une carte (valeur absolue ; `null` : la mettre de côté). */
  /** T11c : créer ou modifier une carte qui se répète (valeurs absolues) ; mettre de côté ou remettre en service. */
  saveRepeat: (r: { id?: string; templateId: string; column: string; unit: 'day' | 'week' | 'month'; every: number; firstOn: string; dueOffset: number | null; paused?: boolean }) => Promise<void>;
  setRepeatAside: (id: string, aside: boolean) => Promise<void>;
  /** Titre du modèle de carte d'une répétition (vide si le modèle n'est pas lisible) et nom d'une colonne (pour dire la répétition). */
  templateTitle: (id: string) => string;
  columnLabel: (id: string) => string | null;
  setDueRepeat: (itemId: string, rule: { unit: 'day' | 'week' | 'month'; every: number; anchorDay: number } | null, paused?: boolean) => Promise<void>;
  /** Colonnes et modèles du tableau, pour l'éditeur. */
  board: () => Promise<ButtonContext>;
}

const callAny: RunCall = (m, p) => (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);

export function useAutomations(a: { projectId: string; viewKey: string; def: MethodDefinition; skip: boolean; writable: boolean }): AutomationsUi {
  const { projectId, viewKey, def, skip, writable } = a;
  const q = useQuery<Loaded>(
    async () => {
      const empty: Loaded = { list: false, manage: false, dueSet: false, rights: NO_RIGHTS, readTemplates: false, me: '', state: null };
      if (skip) return empty;
      const r = await readRights(projectId);
      if (!r.list) return { ...empty, ...r, state: null };
      const [state, scope] = await Promise.all([call('automation.list', { projectId }), readScreenScope()]);
      return { ...r, me: scope.me ?? '', state };
    },
    [projectId, viewKey, skip],
    (notices) => notices.some((n) => (n.entityKind === 'board' && n.projectId === projectId) || n.entityKind.startsWith('access') || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  const [dead, setDead] = useState(false);
  useEffect(() => setDead(false), [projectId]);
  const d = q.data;
  const read = useMemo(() => ({ labels: d?.rights.readLabels ?? false, done: d?.rights.readDone ?? false, templates: d?.readTemplates ?? false }), [d]);
  const rights = d?.rights ?? NO_RIGHTS;
  const me = d?.me ?? '';
  const today = useCallback(() => toIsoDate(new Date()), []);
  const board = useCallback(() => readButtonContext(callAny, { projectId, viewKey, def, me, read }), [projectId, viewKey, def, me, read]);
  // Aperçu et appui : le tableau avec les jours de travail (lus seulement si le bouton pose une échéance en jours de travail).
  const boardWithDays = useCallback(
    async (spec: ButtonSpec) => {
      const ctx = await board();
      if (spec.steps.some((st) => st.kind === 'due' && st.days !== null)) ctx.dueDays = await loadDueDays(me, toIsoDate(new Date()));
      return ctx;
    },
    [board, me],
  );
  const effective: RunRights = useMemo(() => (writable ? rights : NO_RIGHTS), [rights, writable]);

  const preview = useCallback(
    async (button: ButtonRecord, pressedId: string | null): Promise<PreviewState | null> => {
      if (!button.spec) return null;
      const ctx = await boardWithDays(button.spec);
      const plan = previewOf(ctx, button.spec, pressedId, effective, today());
      return { button, spec: button.spec, pressedId, plan, ask: needsPreview(button.spec) };
    },
    [boardWithDays, effective, today],
  );
  const press = useCallback(
    async (button: ButtonRecord, spec: ButtonSpec, pressedId: string | null) => {
      const ctx = await boardWithDays(spec);
      const result = await runButton(callAny, ctx, { buttonId: button.id, scope: button.scope, spec, pressedId, today: today(), station: STATION, pressId: newId(), rights: effective });
      q.reload();
      return result;
    },
    [boardWithDays, effective, today, q],
  );
  const resume = useCallback(
    async (button: ButtonRecord, spec: ButtonSpec, run: RunRecord) => {
      const ctx = await boardWithDays(spec);
      const result = await runButton(callAny, ctx, { buttonId: button.id, scope: button.scope, spec, pressedId: run.cardId, today: today(), station: STATION, pressId: run.occurrenceOn, rights: effective, resume: run });
      q.reload();
      return result;
    },
    [boardWithDays, effective, today, q],
  );
  const leave = useCallback(
    async (run: RunRecord) => {
      await call('automation.finishRun', { projectId, runId: run.id, status: 'partial', effects: '{"cards":[]}' });
      q.reload();
    },
    [projectId, q],
  );
  const undo = useCallback(
    async (run: RunRecord) => {
      const ctx = await board();
      // T11b : l'avance d'une échéance qui se répète s'annule par sa propre suite (refusée sans rien écrire si une occurrence plus récente existe).
      const out = run.sourceKind === 'due'
        ? await undoDueRun(callAny, { ctx, run, state: await call('automation.list', { projectId }), rights: effective, read })
        : await undoRun(callAny, { ctx, runId: run.id, effects: run.effects ?? { cards: [] }, rights: effective, read });
      q.reload();
      return out;
    },
    [board, effective, read, q, projectId],
  );
  const save = useCallback(
    async (x: { id?: string; scope: ButtonScope; title: string; spec: ButtonSpec }) => {
      await call('automation.saveButton', { projectId, ...(x.id ? { id: x.id } : {}), viewKey, scope: x.scope, title: x.title, spec: x.spec as never });
      q.reload();
    },
    [projectId, viewKey, q],
  );
  const setAside = useCallback(
    async (id: string, aside: boolean) => {
      await call(aside ? 'automation.archiveButton' : 'automation.restoreButton', { projectId, id });
      q.reload();
    },
    [projectId, q],
  );
  const setPaused = useCallback(
    async (buttonId: string | null, paused: boolean) => {
      await call('automation.setPaused', { projectId, ...(buttonId ? { buttonId } : {}), paused });
      q.reload();
      wakeAfterPause({ projectId, buttonId, paused });
    },
    [projectId, q],
  );
  const setDueRepeat = useCallback(
    async (itemId: string, rule: { unit: 'day' | 'week' | 'month'; every: number; anchorDay: number } | null, paused?: boolean) => {
      await call('automation.setDueRepeat', { projectId, itemId, rule, ...(paused === undefined ? {} : { paused }) });
      q.reload();
    },
    [projectId, q],
  );
  const saveRepeat = useCallback(
    async (x: { id?: string; templateId: string; column: string; unit: 'day' | 'week' | 'month'; every: number; firstOn: string; dueOffset: number | null; paused?: boolean }) => {
      await call('automation.saveRepeat', { projectId, viewKey, ...x });
      q.reload();
    },
    [projectId, viewKey, q],
  );
  const setRepeatAside = useCallback(
    async (id: string, aside: boolean) => {
      await call(aside ? 'automation.archiveRepeat' : 'automation.restoreRepeat', { projectId, id });
      q.reload();
    },
    [projectId, q],
  );
  // Noms des modèles et des colonnes pour dire une répétition : relus avec la fenêtre (le tableau est lu une fois à son ouverture).
  const [names, setNames] = useState<{ templates: Map<string, string>; columns: Map<string, string> }>({ templates: new Map(), columns: new Map() });
  const hasRepeats = (d?.state?.cardRepeats.length ?? 0) > 0;
  useEffect(() => {
    if (skip || !hasRepeats) return;
    let live = true;
    void board().then((ctx) => live && setNames({ templates: new Map(ctx.templates.map((t) => [t.id, t.title])), columns: new Map(ctx.columns.map((c) => [c.id, c.label])) })).catch(() => undefined);
    return () => void (live = false);
  }, [skip, hasRepeats, board, d?.state]);
  return {
    ready: d !== undefined && !dead,
    hidden: skip || (d !== undefined && !d.list),
    state: d?.state ?? null,
    rights: effective,
    manage: writable && (d?.manage ?? false),
    dueSet: writable && (d?.dueSet ?? false),
    writable,
    me,
    station: STATION,
    today,
    reload: q.reload,
    preview,
    press,
    resume,
    leave,
    undo,
    save,
    setAside,
    setPaused,
    saveRepeat,
    setRepeatAside,
    templateTitle: (id) => names.templates.get(id) ?? '',
    columnLabel: (id) => names.columns.get(id) ?? null,
    setDueRepeat,
    board,
  };
}
