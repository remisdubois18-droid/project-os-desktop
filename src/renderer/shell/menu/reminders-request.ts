/**
 * D-812 — « Régler les rappels », choisi dans « Rechercher ou demander » ou dans Paramètres : le panneau « Rappels », présent sur
 * tout écran, s'ouvre sur ses réglages. La demande attend que le panneau soit prêt, au plus 15 secondes.
 */
const WAIT_MS = 15_000;
let asked: number | null = null;
const listeners = new Set<() => void>();

export function requestReminderSettings(now = Date.now()): void {
  asked = now;
  for (const l of listeners) l();
}

/** Demande faite depuis moins de 15 secondes ; elle est oubliée une fois rendue. */
export function takeReminderSettings(now = Date.now()): boolean {
  const at = asked;
  asked = null;
  return at !== null && now - at <= WAIT_MS;
}

export function onReminderSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
