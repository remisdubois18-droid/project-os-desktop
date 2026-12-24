/**
 * Boutons du Kanban pour l'écran (T11a, UC-16, UC-37) : lecture des boutons et des exécutions, aperçu, appui, annulation, gestion des boutons. Aucune règle ici : les suites pures sont
 * `automation-run.ts` et `automation-undo.ts`. Rien ne se déclenche seul : chaque appui est un geste de la personne, sur ce poste.
 * État propre à chaque projet (L6) : tout est relu quand `projectId` ou `viewKey` change ; aucune valeur de l'ancien projet n'est gardée.
 */
import { useCallback, useEffect, useState } from 'react';
import type { AutomationState, ButtonRecord, RunRecord } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { RepeatUnit } from '../../../../core/domain/automation-dates';
import { toIsoDate } from '../../../../core/domain/dates';
import { newId } from '../../../../core/domain/ids';
import { needsPreview, type ButtonScope, type ButtonSpec, type DueDaysOf, type Plan } from '../../../../core/domain/automation-steps';
import { call } from '../../../api/client';
import { loadCalendarsFor } from '../../../api/workcal';
import { useQuery } from '../../../api/hooks';
import { readScreenScope } from './use-current-person';
import { dueDaysFrom, previewOf, readButtonContext, runButton, type ButtonContext, type ButtonRunResult, type RunCall } from './automation-run';
import { undoRun, type UndoResult } from './automation-undo';
import { undoDueRun } from './automation-due';
import { inOneLot } from './one-lot';
import { wakeAfterPause } from './rules-due';
import { undoStatusInDialog } from '../status-repeat/status-repeat-dialog';

/** Identifiant opaque de ce poste pour la durée de la session d'écran : sert à n'offrir « Reprendre » qu'à celui qui a démarré l'exécution. */
export const STATION = newId();

interface Loaded {
  me: string;
  state: AutomationState | null;
}

/* ------------------------------------------------------------------------------------------------ Jours de travail (CAL-f) */

/**
 * Lit les jours de travail pour compter une échéance, par le crochet unique. Un
 * échec ne lève jamais : les jours sont « non lus » et l'échéance n'est pas posée, avec sa phrase.
 */
export async function loadDueDays(today: string, projectId?: string): Promise<DueDaysOf> {
  try {
    return dueDaysFrom(await loadCalendarsFor(projectId), today);
  } catch {
    return dueDaysFrom(null, today);
  }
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
  /** Copie partielle, ou carte sans bouton possible : ni section, ni entrée. */
  hidden: boolean;
  state: AutomationState | null;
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
  /** T11c : créer ou modifier une carte qui se répète (valeurs absolues) ; mettre de côté ou remettre en service. */
  saveRepeat: (r: { id?: string; templateId: string; column: string; unit: RepeatUnit; every: number; firstOn: string; dueOffset: number | null; paused?: boolean; modeChangeOn?: string }) => Promise<void>;
  setRepeatAside: (id: string, aside: boolean) => Promise<void>;
  /** Titre du modèle de carte d'une répétition (vide si le modèle n'est pas lisible) et nom d'une colonne (pour dire la répétition). */
  templateTitle: (id: string) => string;
  columnLabel: (id: string) => string | null;
  /** T11b : règle de l'échéance qui se répète d'une carte (valeur absolue ; `null` : la mettre de côté). `modeChange` : marque du geste « Changer la façon de compter… » (CAL-l) ; absent, opération ordinaire. */
  setDueRepeat: (itemId: string, rule: { unit: RepeatUnit; every: number; anchorDay: number } | null, paused?: boolean, modeChange?: true) => Promise<void>;
  /** Colonnes et modèles du tableau, pour l'éditeur. */
  board: () => Promise<ButtonContext>;
}

const callAny: RunCall = (m, p) => (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);

export function useAutomations(a: { projectId: string; viewKey: string; def: MethodDefinition; skip: boolean; writable: boolean }): AutomationsUi {
  const { projectId, viewKey, def, skip, writable } = a;
  const q = useQuery<Loaded>(
    async () => {
      if (skip) return { me: '', state: null };
      const [state, scope] = await Promise.all([call('automation.list', { projectId }), readScreenScope()]);
      return { me: scope.me ?? '', state };
    },
    [projectId, viewKey, skip],
    (notices) => notices.some((n) => (n.entityKind === 'board' && n.projectId === projectId) || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  const [dead, setDead] = useState(false);
  useEffect(() => setDead(false), [projectId]);
  const d = q.data;
  const me = d?.me ?? '';
  const today = useCallback(() => toIsoDate(new Date()), []);
  // `at` : tableau du bouton ; la fiche montre aussi les boutons des autres tableaux de la carte (D-606).
  const boardAt = useCallback((at: string) => readButtonContext(callAny, { projectId, viewKey: at, def, me }), [projectId, def, me]);
  const board = useCallback(() => boardAt(viewKey), [boardAt, viewKey]);
  // Aperçu et appui : le tableau avec les jours de travail (lus seulement si le bouton pose une échéance en jours de travail).
  const boardWithDays = useCallback(
    async (spec: ButtonSpec, at: string) => {
      const ctx = await boardAt(at);
      if (spec.steps.some((st) => st.kind === 'due' && st.days !== null)) ctx.dueDays = await loadDueDays(toIsoDate(new Date()), projectId);
      return ctx;
    },
    [boardAt, projectId],
  );

  const preview = useCallback(
    async (button: ButtonRecord, pressedId: string | null): Promise<PreviewState | null> => {
      if (!button.spec) return null;
      const ctx = await boardWithDays(button.spec, button.viewKey);
      const plan = previewOf(ctx, button.spec, pressedId, today());
      return { button, spec: button.spec, pressedId, plan, ask: needsPreview(button.spec) };
    },
    [boardWithDays, today],
  );
  const press = useCallback(
    async (button: ButtonRecord, spec: ButtonSpec, pressedId: string | null) => {
      const ctx = await boardWithDays(spec, button.viewKey);
      const result = await runButton(callAny, ctx, { buttonId: button.id, scope: button.scope, spec, pressedId, today: today(), station: STATION, pressId: newId() });
      q.reload();
      return result;
    },
    [boardWithDays, today, q],
  );
  const resume = useCallback(
    async (button: ButtonRecord, spec: ButtonSpec, run: RunRecord) => {
      const ctx = await boardWithDays(spec, button.viewKey);
      const result = await runButton(callAny, ctx, { buttonId: button.id, scope: button.scope, spec, pressedId: run.cardId, today: today(), station: STATION, pressId: run.occurrenceOn, resume: run });
      q.reload();
      return result;
    },
    [boardWithDays, today, q],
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
      const ctx = await boardAt(d?.state?.buttons.find((b) => b.id === run.sourceId)?.viewKey ?? viewKey);
      // T11b : l'avance d'une échéance qui se répète s'annule par sa propre suite (refusée sans rien écrire si une occurrence plus récente existe).
      // BAO-18 : sur une action à statuts, l'annulation de la fiche (action suivante à la corbeille, jamais archivée) ; sinon celle de T11b ou de T11a.
      const state = run.sourceKind === 'due' ? await call('automation.list', { projectId }) : null;
      const out = (await undoStatusInDialog({ projectId, def, items: ctx.items, run })) ?? (state
        ? await inOneLot((c) => undoDueRun(c, { ctx, run, state }))
        : await undoRun(callAny, { ctx, runId: run.id, effects: run.effects ?? { cards: [] } }));
      q.reload();
      return out;
    },
    [boardAt, viewKey, d, q, projectId, def],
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
    async (itemId: string, rule: { unit: RepeatUnit; every: number; anchorDay: number } | null, paused?: boolean, modeChange?: true) => {
      await call('automation.setDueRepeat', { projectId, itemId, rule, ...(paused === undefined ? {} : { paused }), ...(modeChange ? { modeChange: true as const } : {}) });
      q.reload();
    },
    [projectId, q],
  );
  const saveRepeat = useCallback(
    async (x: { id?: string; templateId: string; column: string; unit: RepeatUnit; every: number; firstOn: string; dueOffset: number | null; paused?: boolean; modeChangeOn?: string }) => {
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
    hidden: skip,
    state: d?.state ?? null,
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
