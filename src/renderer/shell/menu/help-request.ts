/**
 * Fiche de l'Aide à montrer (audit du 21/12/2026, NOV-02) : demandée par « Rechercher ou demander » (résultat « Aide : … »), reprise
 * par l'Aide à son affichage. Aide déjà affichée : elle la reçoit tout de suite. Sinon une seule demande attend, reprise dans les
 * 15 secondes, puis oubliée (même règle que la question passée à l'assistant, `assistant-request.ts`).
 */
const WAIT_MS = 15_000;
let pending: { topic: string; at: number } | null = null;
const listeners = new Set<(topic: string) => void>();

export function requestHelpTopic(topic: string, now = Date.now()): void {
  pending = null;
  if (listeners.size > 0) for (const l of listeners) l(topic);
  else pending = { topic, at: now };
}

/** Rend la fiche demandée depuis moins de 15 secondes (et l'oublie), sinon `null`. */
export function takeHelpTopic(now = Date.now()): string | null {
  const p = pending;
  pending = null;
  return p && now - p.at <= WAIT_MS ? p.topic : null;
}

/** Aide affichée : reçoit les fiches demandées pendant qu'elle est à l'écran. Rend la fonction de retrait. */
export function onHelpTopic(listener: (topic: string) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
