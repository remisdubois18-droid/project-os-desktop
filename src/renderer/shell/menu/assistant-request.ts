/**
 * S8 (D-444) — question à poser à l'assistant, écrite dans « Rechercher ou demander ». Rien n'est envoyé tout seul : la question est
 * recopiée dans le champ de la conversation « Tous mes projets », la personne la relit et l'envoie (l'aperçu de ce qui part reste
 * exigé). Conversation déjà affichée : elle la reçoit tout de suite. Sinon une seule demande attend, reprise à l'affichage de la
 * conversation dans les 15 secondes, puis oubliée (rien n'est gardé au-delà de l'écran).
 */
const WAIT_MS = 15_000;
let pending: { question: string; at: number } | null = null;
const listeners = new Set<(question: string) => void>();

export function requestAssistantQuestion(question: string, now = Date.now()): void {
  const q = question.trim();
  pending = null;
  if (q === '') return;
  if (listeners.size > 0) for (const l of listeners) l(q);
  else pending = { question: q, at: now };
}

/** Rend la question demandée depuis moins de 15 secondes (et l'oublie), sinon `null`. */
export function takeAssistantQuestion(now = Date.now()): string | null {
  const p = pending;
  pending = null;
  return p && now - p.at <= WAIT_MS ? p.question : null;
}

/** Conversation affichée : reçoit les questions demandées pendant qu'elle est à l'écran. Rend la fonction de retrait. */
export function onAssistantQuestion(listener: (question: string) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
