/**
 * Échéance qui se répète, côté écran (T11b, UC-16, UC-37) : quand la personne coche « Terminé » sur une carte d'une série (`card.done`, origine
 * `person`, publié par `use-done-state.ts`), cet écran — et lui seul, sur ce poste — range l'occurrence telle quelle et laisse une carte propre
 * (`automation-due.ts`). **Rien ne tourne seul** : pas de minuterie, rien application fermée, rien pour ce qu'un autre poste reçoit ; l'abonnement ne vit
 * que tant que le tableau est affiché. Droits et pause se lisent **avant** d'écrire, sans trace (`decisionFor`, puis `callFor` sur le même compte, D-121) ;
 * aucune fenêtre n'est ouverte sans qu'une écriture de la personne (la case) l'ait déjà demandée. Un état propre à chaque projet (L6).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutomationState, RunRecord } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import type { Item } from '../../../../core/contracts/entities';
import { accountOfStatus, call, callFor, toApiError, type AccountPin } from '../../../api/client';
import { capabilitiesFor } from '../../../components/permissions';
import { subscribeCardEvents } from './automation-events';
import { runDueRepeat, undoDueRun, type DueCall, type DueRights } from './automation-due';
import { readButtonContext, LENT_REASON, type RunRights } from './automation-run';
import { dueAdvanced, dueLentRefused, dueOffNote, duePartial, dueRefused, dueUndone, dueUndoPartial, DUE_PAUSED_NOTE, DUE_PROJECT_PAUSED_NOTE } from './automation-due-messages';
import { loadDueDays, STATION } from './use-automations';
import { readScreenScope } from './use-current-person';

export interface DueNote {
  text: string;
  /** Exécution qu'on peut annuler tout de suite. */
  run: RunRecord | null;
}

interface Rights {
  account: AccountPin;
  list: boolean;
  due: DueRights;
  run: RunRights;
  read: { labels: boolean; done: boolean; templates: boolean };
}

/** Droits lus **sans trace** (un seul `access.status`, un seul `access.myPermissions`) ; « selon l'élément » compte pour « non » : jamais appliqué à moitié. */
export async function readDueRights(projectId: string): Promise<Rights> {
  const status = await call('access.status');
  const account = accountOfStatus(status);
  const decisions = status.team ? await capabilitiesFor(account, projectId) : [];
  const ok = (m: string): boolean => {
    if (!status.team) return true;
    const d = decisions.find((c) => c.method === m)?.decision;
    return d === 'always' || d === 'granted';
  };
  const press = ok('automation.beginRun') && ok('automation.finishRun') && ok('automation.markUndone');
  const archive = ok('board.archiveCards');
  const create = ok('items.create') && ok('board.placeCard');
  return {
    account,
    list: ok('automation.list'),
    due: { readLabels: ok('label.get'), readChecklist: ok('checklist.list'), attachLabels: ok('label.attach'), addEntries: ok('checklist.add'), addLists: ok('checklist.addList'), placeCard: ok('board.placeCard'), reorder: ok('items.reorder'), create, archive, press },
    run: { place: ok('board.placeCard'), setDone: ok('board.setDone'), labels: ok('label.attach') && ok('label.detach'), edit: ok('items.update'), archive, comment: ok('comment.add'), create, press, restore: ok('board.restoreCards'), readLabels: ok('label.get'), readDone: ok('board.getDone') },
    read: { labels: ok('label.get'), done: ok('board.getDone'), templates: false },
  };
}

export interface DueRepeatUi {
  note: DueNote | null;
  busy: boolean;
  undo: () => Promise<void>;
  close: () => void;
}

/**
 * Fait l'avance d'une carte cochée « Terminé » et rend le message à montrer (ou `null` : rien à dire, comme une répétition que ce compte ne lit pas). Ordre fixe (a) de
 * `automation-due.ts` : **tout se lit avant d'écrire** — droits, répétition, carte, puis les jours de travail (`loadDueDays`, CAL-h, pour ce projet : reprise H1, un projet
 * emprunté compte avec les jours portés) passés à `readButtonContext` ; la phrase « tombe un jour non travaillé » vient de la carte créée (`dueOffNote`). `stillHere` : l'écran est resté sur
 * ce projet.
 */
export async function advanceDue(cur: { projectId: string; def: MethodDefinition }, itemId: string, stillHere: () => boolean): Promise<DueNote | null> {
  try {
    const r = await readDueRights(cur.projectId);
    if (!r.list) return null; // le compte ne lit pas les répétitions : rien à faire, rien à dire (aucun appel refusé)
    const state = await callFor(r.account, 'automation.list', { projectId: cur.projectId });
    if (!stillHere()) return null;
    const repeat = state.dueRepeats.find((x) => x.cardId === itemId && x.archivedAt === null);
    if (!repeat) return null;
    if (state.paused) return { text: DUE_PROJECT_PAUSED_NOTE, run: null };
    if (repeat.paused) return { text: DUE_PAUSED_NOTE, run: null };
    const pinned: DueCall = (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(r.account, m, p);
    const scope = await readScreenScope();
    const item = (await pinned('items.get', { id: itemId })) as Item;
    const today = toIsoDate(new Date());
    const dueDays = await loadDueDays(scope.me ?? '', today, cur.projectId);
    const ctx = await readButtonContext(pinned, { projectId: cur.projectId, viewKey: repeat.viewKey, def: cur.def, me: scope.me ?? '', read: r.read, dueDays });
    const out = await runDueRepeat(pinned, { ctx, item, series: repeat.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today, station: STATION, rights: r.due });
    if (!stillHere()) return null;
    if (!out.started) return { text: dueRefused(out.refusal ?? 'l’avance n’a pas pu démarrer.'), run: null };
    const lent = out.failures.some((f) => f.reason === LENT_REASON);
    const off = dueOffNote(ctx, out.next, out.nextDue);
    if (out.status === 'done') return { text: dueAdvanced(out.nextDue!, out.skipped, out.archived, off, out.counted ? { every: repeat.every, origin: out.counted.origin } : undefined), run: out.run };
    return { text: lent ? dueLentRefused : duePartial(out.next ? out.nextDue : null, out.failures[0]?.message ?? 'une étape a échoué.', out.archived, off), run: out.run && out.next ? out.run : null };
  } catch (e) {
    return { text: dueRefused(toApiError(e).message), run: null };
  }
}

export function useDueRepeat(a: { projectId: string; viewKey: string; def: MethodDefinition; skip: boolean; writable: boolean }): DueRepeatUi {
  const { projectId, viewKey, def, skip, writable } = a;
  const [note, setNote] = useState<DueNote | null>(null);
  const [busy, setBusy] = useState(false);
  // État propre à chaque projet (L6) : rien de l'ancien projet ne reste affiché.
  useEffect(() => {
    setNote(null);
    setBusy(false);
  }, [projectId, viewKey]);
  const live = useRef({ projectId, viewKey, def, skip, writable });
  live.current = { projectId, viewKey, def, skip, writable };
  // Une avance à la fois par carte (un double événement ne démarre rien de plus : la clé d'exécution le refuserait de toute façon).
  const running = useRef(new Set<string>());

  const handle = useCallback(async (itemId: string): Promise<void> => {
    const cur = live.current;
    if (cur.skip || !cur.writable || running.current.has(itemId)) return;
    running.current.add(itemId);
    try {
      const shown = await advanceDue(cur, itemId, () => live.current.projectId === cur.projectId);
      if (shown) setNote(shown);
    } finally {
      running.current.delete(itemId);
    }
  }, []);

  useEffect(() => {
    if (skip) return undefined;
    return subscribeCardEvents((ev) => {
      if (ev.kind === 'card.done' && ev.projectId === live.current.projectId) void handle(ev.itemId);
    });
  }, [skip, handle, projectId]);

  const undo = useCallback(async (): Promise<void> => {
    const cur = live.current;
    const run = note?.run;
    if (!run) return;
    setBusy(true);
    try {
      const r = await readDueRights(cur.projectId);
      const pinned: DueCall = (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(r.account, m, p);
      const scope = await readScreenScope();
      const state = (await callFor(r.account, 'automation.list', { projectId: cur.projectId })) as AutomationState;
      const fresh = state.runs.find((x) => x.id === run.id) ?? run;
      const ctx = await readButtonContext(pinned, { projectId: cur.projectId, viewKey: cur.viewKey, def: cur.def, me: scope.me ?? '', read: r.read });
      const out = await undoDueRun(pinned, { ctx, run: fresh, state, rights: r.run, read: r.read });
      if (out.failure) setNote({ text: out.failure, run: null });
      else setNote({ text: out.kept.length === 0 ? dueUndone(out.restored) : dueUndoPartial(out.restored, out.kept.map((k) => `${k.ref} : ${k.why}`).join(' ; ')), run: null });
    } catch (e) {
      setNote({ text: toApiError(e).message, run: null });
    } finally {
      setBusy(false);
    }
  }, [note]);

  return { note, busy, undo, close: () => setNote(null) };
}
