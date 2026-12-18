/**
 * Pilote des règles d'échéance (T12c, UC-37) : après l'ouverture d'un projet à tableau, **un seul tour par projet et par jour**, relancé quand le jour du
 * poste change application ouverte — même rythme que les rappels de bureau (`launch-reminder.ts`) : un pilote d'écran, pas un minuteur du processus
 * principal. **Rien ne tourne application fermée**, rien pour un projet non affiché, rien pour ce qu'un autre poste reçoit.
 *
 * Les droits sont lus **sans trace** (`readProjectRights`, jamais un appel refusé au compte courant) et tous les appels partent sous le compte pour lequel
 * ils ont été décidés (`callFor`, D-116/D-121). Le jour est celui du poste, **envoyé comme valeur absolue** (`today`, horloge injectable pour les essais).
 * Projet prêté depuis ce poste (hors équipe) : aucune écriture, aucune fenêtre de confirmation — le saut est dit (D-87).
 */
import { useEffect, useRef } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { callFor } from '../../../api/client';
import { loadCalendarsFor } from '../../../api/workcal';
import { readProjectRights } from '../../../components/permissions';
import { isLentFromHere } from './automation-open';
import { createDueTourGate, DUE_METHODS, onDueWake, runDueTour, wakeAfterPause } from './rules-due';
import type { RunCall } from './rules-run';
import { STATION } from './use-automations';

/** Un tour par projet et par jour pour toute la session d'écran. Essais : `resetDueToursForTests`. */
const gate = createDueTourGate();
export const resetDueToursForTests = (): void => gate.reset();
export { wakeAfterPause };

/** Jour du poste. */
export const localDay = (): string => toIsoDate(new Date());

export interface DueRulesOptions {
  projectId: string;
  viewKey: string;
  def: MethodDefinition;
  /** `false` : copie partielle ou compte non choisi — aucune règle n'agit, aucun appel. */
  active: boolean;
  /** `false` : projet clos, archivé ou reçu en lecture seule — les règles dues sont dites non appliquées, rien n'est écrit. */
  writable: boolean;
  onSay?: (text: string) => void;
  /** Essais : jour du poste et minuteur injectés. */
  today?: () => string;
  every?: (fn: () => void, ms: number) => () => void;
}

/**
 * Tours d'échéance finis dans cette fenêtre, posés sur la racine du document (`data-tours-echeance`) : un parcours d'écran
 * attend la fin d'un tour (état visible) au lieu d'une durée fixe pour vérifier que rien de plus n'est écrit (QA-N06, D-426).
 */
let toursDone = 0;
function markTourDone(): void {
  toursDone += 1;
  const root = (globalThis as { document?: { documentElement?: { dataset: Record<string, string | undefined> } } }).document?.documentElement;
  if (root) root.dataset.toursEcheance = String(toursDone);
}

/** Un tour pour le jour donné, si ce projet n'a pas déjà eu le sien ce jour-là. Exporté pour les essais d'écran. */
export async function dueTourFor(o: DueRulesOptions, day: string): Promise<void> {
  if (!gate.enter(o.projectId)) return; // un tour est déjà en cours pour ce projet
  try {
    const rights = await readProjectRights(DUE_METHODS);
    if (rights.account === null) return; // équipe sans compte choisi
    const who = String(rights.account ?? 'poste');
    if (!gate.once(o.projectId, who, day)) return; // ce compte a déjà eu son tour ce jour-là
    const ok = await rights.forProject(o.projectId);
    const call: RunCall = (m, p) => (callFor as (a: unknown, m: string, p: unknown) => Promise<unknown>)(rights.account, m, p);
    let blocked = false;
    const result = await runDueTour({
      onBlocked: () => {
        blocked = true;
      },
      call,
      readCalendars: () => loadCalendarsFor(rights.account, o.projectId),
      ok,
      solo: rights.account === undefined,
      isLent: async () => isLentFromHere((await call('projectfile.relays', {})) as { projectId: string; role: string; state: string }[], o.projectId),
      projectId: o.projectId,
      viewKey: o.viewKey,
      def: o.def,
      writable: o.writable,
      today: day,
      station: STATION,
    });
    // Un tour bloqué (pause, lecture seule, prêt) n'a rien écrit : le jour n'est pas consommé, et sa phrase n'est dite qu'une fois par jour.
    if (blocked) {
      gate.release(o.projectId, who, day);
      if (!gate.saidOnce(o.projectId, who, day)) return;
    }
    for (const line of result.lines) o.onSay?.(line);
  } catch {
    /* un échec des règles d'échéance n'empêche jamais d'ouvrir le projet */
  } finally {
    gate.leave(o.projectId);
    markTourDone();
  }
}

const everyMinute = (fn: () => void, ms: number): (() => void) => {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
};

/**
 * Pilote hors React (essais) : un tour à l'ouverture, un autre quand le jour change application ouverte. Renvoie l'arrêt.
 * `get` rend les options courantes de l'écran.
 */
export function startDueRules(get: () => DueRulesOptions, env: { every?: (fn: () => void, ms: number) => () => void } = {}): () => void {
  const today = get().today ?? localDay;
  let lastDay = today();
  void dueTourFor(get(), lastDay);
  // La pause du projet est levée depuis un écran : le tour se fait tout de suite (D-132 (5)), avec le jour du poste.
  const unwake = onDueWake(get().projectId, () => {
    const cur = get();
    void dueTourFor(cur, (cur.today ?? localDay)());
  });
  // Le jour change application ouverte : un nouveau tour (un par jour). Le minuteur ne fait que lire l'horloge ; rien n'est appelé tant que le jour est le même.
  const stopTimer = (env.every ?? everyMinute)(() => {
    const cur = get();
    const day = (cur.today ?? localDay)();
    if (day === lastDay) return;
    lastDay = day;
    void dueTourFor(cur, day);
  }, 60_000);
  return () => {
    unwake();
    stopTimer();
  };
}

export function useDueRules(o: DueRulesOptions): void {
  const latest = useRef(o);
  latest.current = o;
  useEffect(() => {
    if (!o.active) return undefined;
    return startDueRules(() => latest.current, { every: o.every });
  }, [o.active, o.projectId, o.viewKey]);
}
