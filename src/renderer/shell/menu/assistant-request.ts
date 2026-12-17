/**
 * S8 (D-444) — question à poser à l'assistant, écrite dans « Rechercher ou demander » : une seule demande en attente, reprise
 * dans le champ de la conversation « Tous mes projets » quand elle s'affiche. Rien n'est envoyé tout seul : la personne relit et
 * envoie (l'aperçu de ce qui part reste exigé). Rien n'est gardé au-delà de l'écran.
 */
let pending: string | null = null;

export function requestAssistantQuestion(question: string): void {
  const q = question.trim();
  pending = q === '' ? null : q;
}

/** Rend la question demandée (et l'oublie), sinon `null`. */
export function takeAssistantQuestion(): string | null {
  const q = pending;
  pending = null;
  return q;
}
