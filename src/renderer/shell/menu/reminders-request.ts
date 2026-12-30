/**
 * D-812 — « Régler les rappels », choisi dans « Rechercher ou demander » ou dans Paramètres : le panneau « Rappels », présent sur
 * tout écran, s'ouvre sur ses réglages ; sans réglages, sur les rappels (rappel trouvé par la recherche, D-1380). La demande attend que le panneau
 * soit prêt, au plus 15 secondes.
 */
export type RemindersAsked = 'settings' | 'list';
const WAIT_MS = 15_000;
let asked: { what: RemindersAsked; at: number } | null = null;
const listeners = new Set<() => void>();

function request(what: RemindersAsked, at: number): void {
  asked = { what, at };
  for (const l of listeners) l();
}
export const requestReminderSettings = (now = Date.now()): void => request('settings', now);
export const requestReminders = (now = Date.now()): void => request('list', now);

/** Demande faite depuis moins de 15 secondes ; elle est oubliée une fois rendue. */
export function takeRemindersAsked(now = Date.now()): RemindersAsked | null {
  const last = asked;
  asked = null;
  return last !== null && now - last.at <= WAIT_MS ? last.what : null;
}

export function onRemindersAsked(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
