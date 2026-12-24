/**
 * Présence dans l'équipe (D-540), côté écran : un seul endroit dit à la partie locale qu'une personne est là et quelle fiche est ouverte, et garde sa
 * réponse pour tous les écrans. Sans équipe, il ne demande presque rien et ne montre rien.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { TeamPresenceView, TeamPresentView } from '../../../core/contracts/api/team-life';
import { call } from '../../api/client';
import { onOpenSheets, openedNow } from '../../components/open-sheets';

/** Entre deux signes à la partie locale ; plus rarement sans équipe. */
const EVERY_MS = 10_000;
const ALONE_EVERY_MS = 60_000;
/** Sans un geste pendant ce temps, la personne n'est plus tenue pour présente. */
export const AWAY_MS = 10 * 60_000;
export const NOBODY: TeamPresenceView = { team: false, shown: true, present: [], ownMarks: [] };

let view: TeamPresenceView = NOBODY;
const listeners = new Set<() => void>();
let lastInput = Date.now();
let timer: number | null = null;
/** Montages du battement : la dernière demande seule est retenue. */
let running = false;
let asked = 0;

export function keepPresence(next: TeamPresenceView): void {
  if (JSON.stringify(next) === JSON.stringify(view)) return;
  view = next;
  for (const l of [...listeners]) l();
}

function beat(): void {
  if (timer !== null) window.clearTimeout(timer);
  const mine = ++asked;
  const now = Date.now();
  void call('team.here', { active: now - lastInput < AWAY_MS, opened: openedNow(now) }).then(
    (next) => mine === asked && running && keepPresence(next),
    // Espace de travail qui se ferme, par exemple : au prochain battement.
    () => undefined,
  );
  timer = running ? window.setTimeout(beat, view.team ? EVERY_MS : ALONE_EVERY_MS) : null;
}
/** Tout de suite : la page « Équipe » s'ouvre, ou l'équipe vient de changer. */
export const refreshPresence = (): void => void (running && beat());
const soon = (): void => {
  if (!running || !view.team) return;
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(beat, 300);
};

onOpenSheets(soon);

const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
/** Monté une fois, avec le cadre de l'Espace de travail. */
export function PresenceBeat(): null {
  useEffect(() => {
    const touched = () => {
      const back = Date.now() - lastInput >= AWAY_MS;
      lastInput = Date.now();
      if (back) soon();
    };
    for (const name of INPUTS) window.addEventListener(name, touched, { passive: true, capture: true });
    lastInput = Date.now();
    running = true;
    beat();
    return () => {
      for (const name of INPUTS) window.removeEventListener(name, touched, { capture: true });
      running = false;
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      keepPresence(NOBODY);
    };
  }, []);
  return null;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const usePresence = (): TeamPresenceView => useSyncExternalStore(subscribe, () => view);

export interface PresentPerson {
  memberId: string;
  name: string;
  me: boolean;
  computers: TeamPresentView[];
}
/** Une ligne par personne, même présente sur plusieurs ordinateurs ; celle d'ici en dernier. */
export function byPerson(present: readonly TeamPresentView[]): PresentPerson[] {
  const found = new Map<string, PresentPerson>();
  for (const p of present) {
    const person = found.get(p.memberId) ?? { memberId: p.memberId, name: p.name, me: p.me, computers: [] };
    person.computers.push(p);
    found.set(p.memberId, person);
  }
  return [...found.values()].sort((a, b) => Number(a.me) - Number(b.me) || a.name.localeCompare(b.name, 'fr'));
}
