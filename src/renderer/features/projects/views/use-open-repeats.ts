/**
 * Cartes qui se répètent, côté écran (T11c, UC-16, UC-37, UC-42) : à l'**affichage** d'un tableau (la première fois dans cette session pour ce projet),
 * cet écran — sur ce poste seulement — crée la carte des répétitions dont une date est venue (`automation-open.ts`). **Rien ne tourne seul** : pas de
 * minuterie, rien application fermée, rien pour un projet non affiché, rien pour ce qu'un autre poste reçoit. Avant d'écrire, tout se lit **sans trace**
 * (`access.status` et `access.myPermissions` d'abord, puis `callFor` sur le compte décidé, D-121) : pause du projet, projet clos ou archivé, projet
 * prêté depuis ce poste (`projectfile.relays`, jamais appelée en espace d'équipe), droits de créer la carte. Dans tous ces cas **aucune écriture, aucune
 * fenêtre de confirmation de prêt**, et le bandeau dit ce qui n'a pas été fait et pourquoi. État propre à chaque projet (L6).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutomationState } from '../../../../core/contracts/api/automations';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { accountOfStatus, call, callFor, toApiError, type AccountPin } from '../../../api/client';
import { capabilitiesFor } from '../../../components/permissions';
import { createMissed, isLentFromHere, LENT_PHRASE, needsDaysBeforePlan, needsDaysForMissed, openBlocker, planOpenings, runOpening, type OpenCall, type OpenCreated, type OpenMissed, type OpenResult, type OpenRights } from './automation-open';
import { readButtonContext, type RunRights } from './automation-run';
import { undoRun } from './automation-undo';
import { blockedAtOpening, countedDateSaid, createdAtOpening, dueSaid, incomplete, missedCreated, missedDates, notApplicable, overCap, undoKept, undoneOpening } from './automation-repeat-messages';
import { loadDueDays, STATION } from './use-automations';
import { readScreenScope } from './use-current-person';

/** Projets dont l'ouverture a déjà été traitée dans cette session d'écran : un tableau rouvert dans la même session ne recommence rien (la clé d'exécution le refuserait de toute façon). */
const opened = new Set<string>();
/** Essais seulement : repartir d'une session neuve. */
export const resetOpenedForTests = (): void => opened.clear();

export interface OpenNote {
  /** Phrases du bandeau, annoncées (une zone `role="status"`). */
  lines: string[];
  created: OpenCreated[];
  missed: OpenMissed[];
}

interface Rights {
  account: AccountPin;
  team: boolean;
  list: boolean;
  open: OpenRights;
  run: RunRights;
  read: { labels: boolean; done: boolean; templates: boolean };
}

/** Droits lus **sans trace** (un seul `access.status`, un seul `access.myPermissions`) ; « selon l'élément » compte pour « non » : jamais appliqué à moitié. */
export async function readOpenRights(projectId: string): Promise<Rights> {
  const status = await call('access.status');
  const account = accountOfStatus(status);
  const decisions = status.team ? await capabilitiesFor(account, projectId) : [];
  const ok = (m: string): boolean => {
    if (!status.team) return true;
    const d = decisions.find((c) => c.method === m)?.decision;
    return d === 'always' || d === 'granted';
  };
  const press = ok('automation.beginRun') && ok('automation.finishRun') && ok('automation.markUndone');
  const placeCard = ok('board.placeCard');
  return {
    account,
    team: status.team === true,
    list: ok('automation.list') && ok('board.getTemplates'),
    open: { create: ok('items.create') && placeCard, placeCard, readLabels: ok('label.get'), attachLabels: ok('label.attach'), addEntries: ok('checklist.add'), edit: ok('items.update'), press },
    run: { place: placeCard, setDone: ok('board.setDone'), labels: ok('label.attach') && ok('label.detach'), edit: ok('items.update'), archive: ok('board.archiveCards'), comment: ok('comment.add'), create: ok('items.create') && placeCard, press, restore: ok('board.restoreCards'), readLabels: ok('label.get'), readDone: ok('board.getDone') },
    read: { labels: ok('label.get'), done: ok('board.getDone'), templates: ok('board.getTemplates') },
  };
}

export interface OpenRepeatsUi {
  note: OpenNote | null;
  busy: boolean;
  undo: () => Promise<void>;
  createMissed: () => Promise<void>;
  close: () => void;
}

/**
 * Ce que le bandeau dit de chaque carte créée, à l'ouverture comme pour « Créer aussi les cartes manquées » : l'origine des jours de l'échéance posée et « tombe un jour
 * non travaillé » (CAL-f), puis l'échéance non posée et sa raison. Une seule fonction pour les deux, pour qu'aucune ne perde ce que l'autre dit.
 */
export function createdDetails(created: readonly OpenCreated[]): string[] {
  const lines: string[] = [];
  for (const c of created) if (c.counted) lines.push(countedDateSaid(c.item.title, c.date, c.counted.origin, c.counted.nonWorkday));
  for (const c of created) if (c.due !== null && c.dueDays) lines.push(dueSaid(c.item.title, c.due, c.dueDays.origin, c.dueDays.nonWorkday));
  for (const c of created) if (c.incomplete) lines.push(incomplete(c.item.title, c.incomplete));
  return lines;
}

/** Lignes du bandeau après « Créer aussi les cartes manquées » : la phrase des cartes manquées créées, puis les mêmes détails qu'à l'ouverture. */
export function missedLinesOf(out: OpenResult): string[] {
  return [...(out.created.length > 0 ? [missedCreated(out.created.map((c) => c.item.title))] : []), ...createdDetails(out.created), ...linesOf({ ...out, created: [], missed: [] }, () => '')];
}

export function linesOf(r: OpenResult, titleOf: (id: string) => string): string[] {
  const lines: string[] = [];
  if (r.created.length > 0) lines.push(createdAtOpening(r.created.map((c) => c.item.title)));
  lines.push(...createdDetails(r.created));
  for (const m of r.missed) lines.push(missedDates(m.dates, m.older));
  for (const n of r.notApplicable) lines.push(n.said ? n.why : notApplicable(n.title, n.why));
  if (r.over > 0) lines.push(overCap(r.over));
  const seen = new Set<string>();
  for (const f of r.failures) {
    const k = `${f.title}|${f.message}`;
    if (!seen.has(k)) lines.push(f.reason ? `${f.title || titleOf('')} : ${f.message}` : `${f.title ? `${f.title} : ` : ''}${f.message}`);
    seen.add(k);
  }
  return lines;
}

export function useOpenRepeats(a: { projectId: string; viewKey: string; def: MethodDefinition; skip: boolean; writable: boolean }): OpenRepeatsUi {
  const { projectId, viewKey, def, skip, writable } = a;
  const [note, setNote] = useState<OpenNote | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef({ projectId, viewKey, def, skip, writable });
  live.current = { projectId, viewKey, def, skip, writable };
  // État propre à chaque projet (L6) : rien de l'ancien projet ne reste affiché.
  useEffect(() => {
    setNote(null);
    setBusy(false);
  }, [projectId, viewKey]);

  const open = useCallback(async (): Promise<void> => {
    const cur = live.current;
    try {
      const r = await readOpenRights(cur.projectId);
      if (!r.list) return; // le compte ne lit pas les répétitions : rien à faire, rien à dire (aucun appel refusé)
      const pinned: OpenCall = (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(r.account, m, p);
      const state = (await callFor(r.account, 'automation.list', { projectId: cur.projectId })) as AutomationState;
      if (live.current.projectId !== cur.projectId) return;
      const today = toIsoDate(new Date());
      const scope = await readScreenScope();
      const ctx = await readButtonContext(pinned, { projectId: cur.projectId, viewKey: cur.viewKey, def: cur.def, me: scope.me ?? '', read: r.read });
      // Jours de travail (CAL-l) : lus AVANT le plan quand une répétition compte en jours de travail (le plan en dépend), et seulement alors.
      const readDays = () => loadDueDays(scope.me ?? '', today, cur.projectId);
      if (needsDaysBeforePlan(state.cardRepeats)) ctx.dueDays = await readDays();
      const planned = planOpenings(ctx, state.cardRepeats, today);
      if (planned.length === 0) return; // rien n'est dû : aucun bandeau
      const due = planned.filter((p) => p.notApplicable === null).length;
      // Sinon, lus seulement s'il y a une échéance « N jours après » à poser (sans trace, par le crochet unique) ; non lus = échéance non posée, phrase dite.
      if (!ctx.dueDays && planned.some((p) => p.notApplicable === null && p.rule.dueOffset !== null)) ctx.dueDays = await readDays();
      // Rien n'est écrit, aucune fenêtre n'est montrée, et le bandeau dit pourquoi.
      const blocked = async (): Promise<string | null> => {
        const first = openBlocker({ projectPaused: state.paused, writable: cur.writable, canCreate: r.open.create, canPress: r.open.press });
        if (first !== null) return first;
        // Projet donné ou prêté depuis ce poste : l'écriture demanderait une confirmation que personne n'a demandée. Jamais appelée en espace d'équipe.
        if (!r.team) {
          const relays = (await callFor(r.account, 'projectfile.relays', {})) as { projectId: string; role: string; state: string }[];
          if (isLentFromHere(relays, cur.projectId)) return LENT_PHRASE;
        }
        return null;
      };
      const why = due > 0 ? await blocked() : null;
      if (why !== null) {
        setNote({ lines: [blockedAtOpening(due, why)], created: [], missed: [] });
        return;
      }
      const result = await runOpening(pinned, { ctx, repeats: state.cardRepeats, today, station: STATION, rights: r.open });
      if (live.current.projectId !== cur.projectId) return;
      const lines = linesOf(result, () => '');
      if (lines.length > 0) setNote({ lines, created: result.created, missed: result.missed });
    } catch (e) {
      setNote({ lines: [toApiError(e).message], created: [], missed: [] });
    }
  }, []);

  useEffect(() => {
    if (skip || opened.has(projectId)) return;
    opened.add(projectId);
    void open();
  }, [skip, projectId, viewKey, open]);

  const undo = useCallback(async (): Promise<void> => {
    const cur = live.current;
    const made = note?.created ?? [];
    if (made.length === 0) return;
    setBusy(true);
    try {
      const r = await readOpenRights(cur.projectId);
      const pinned: OpenCall = (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(r.account, m, p);
      const scope = await readScreenScope();
      const ctx = await readButtonContext(pinned, { projectId: cur.projectId, viewKey: cur.viewKey, def: cur.def, me: scope.me ?? '', read: r.read });
      let restored = 0;
      const kept: string[] = [];
      for (const c of made) {
        if (!c.run) continue;
        const out = await undoRun(pinned, { ctx, runId: c.run.id, effects: { cards: [{ id: c.item.id, created: true, changes: [] }] }, rights: r.run, read: r.read });
        restored += out.restored;
        for (const k of out.kept) kept.push(`${k.ref} : ${k.why}`);
        if (out.failure) kept.push(out.failure);
      }
      setNote({ lines: [undoneOpening(restored), ...(kept.length > 0 ? [undoKept(kept.length, kept.join(' ; '))] : [])], created: [], missed: note?.missed ?? [] });
    } catch (e) {
      setNote({ lines: [toApiError(e).message], created: [], missed: note?.missed ?? [] });
    } finally {
      setBusy(false);
    }
  }, [note]);

  const makeMissed = useCallback(async (): Promise<void> => {
    const cur = live.current;
    const wanted = note?.missed ?? [];
    if (wanted.length === 0) return;
    setBusy(true);
    try {
      const r = await readOpenRights(cur.projectId);
      const pinned: OpenCall = (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(r.account, m, p);
      const state = (await callFor(r.account, 'automation.list', { projectId: cur.projectId })) as AutomationState;
      const scope = await readScreenScope();
      const ctx = await readButtonContext(pinned, { projectId: cur.projectId, viewKey: cur.viewKey, def: cur.def, me: scope.me ?? '', read: r.read });
      const today = toIsoDate(new Date());
      if (needsDaysForMissed(state.cardRepeats, wanted)) ctx.dueDays = await loadDueDays(scope.me ?? '', today, cur.projectId);
      const out = await createMissed(pinned, { ctx, repeats: state.cardRepeats, today, station: STATION, rights: r.open, missed: wanted });
      const lines = missedLinesOf(out);
      setNote({ lines: lines.length > 0 ? lines : [missedCreated([])], created: [...(note?.created ?? []), ...out.created], missed: [] });
    } catch (e) {
      setNote({ lines: [toApiError(e).message], created: note?.created ?? [], missed: [] });
    } finally {
      setBusy(false);
    }
  }, [note]);

  return { note, busy, undo, createMissed: makeMissed, close: () => setNote(null) };
}
