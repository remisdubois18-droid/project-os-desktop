/**
 * Fiche de l'Aide à montrer (audit du 21/12/2026, NOV-02) : demandée par « Rechercher ou demander » (résultat « Aide : … »), reprise
 * par l'Aide à son affichage. Aide déjà affichée : elle la reçoit tout de suite. Sinon une seule demande attend, reprise dans les
 * 15 secondes, puis oubliée (même règle que la question passée à l'assistant, `assistant-request.ts`).
 * D-813 : une recherche dans le guide se demande de la même façon ; D-1248 : un chapitre du guide aussi ; D-1288 : les nouveautés aussi ; D-1415 : « Toutes les fonctions » aussi.
 */
const WAIT_MS = 15_000;
export type HelpRequest = { topic: string } | { guide: string } | { chapter: string } | { news: true } | { functions: true };
let pending: { request: HelpRequest; at: number } | null = null;
const listeners = new Set<(request: HelpRequest) => void>();

function ask(request: HelpRequest, now: number): void {
  pending = null;
  if (listeners.size > 0) for (const l of listeners) l(request);
  else pending = { request, at: now };
}

export function requestHelpTopic(topic: string, now = Date.now()): void {
  ask({ topic }, now);
}

export function requestGuideSearch(query: string, now = Date.now()): void {
  ask({ guide: query.trim() }, now);
}

/** `file` : nom du chapitre, sans « .md » (`GUIDE_CHAPTERS`). */
export function requestGuideChapter(file: string, now = Date.now()): void {
  ask({ chapter: file }, now);
}

export function requestHelpNews(now = Date.now()): void {
  ask({ news: true }, now);
}

export function requestHelpFunctions(now = Date.now()): void {
  ask({ functions: true }, now);
}

/** Ce qui est demandé depuis moins de 15 secondes, sans l'oublier (rendu, qui peut recommencer), sinon `null`. */
export function peekHelpRequest(now = Date.now()): HelpRequest | null {
  return pending && now - pending.at <= WAIT_MS ? pending.request : null;
}

/** Rend ce qui est demandé depuis moins de 15 secondes (et l'oublie), sinon `null`. */
export function takeHelpRequest(now = Date.now()): HelpRequest | null {
  const asked = peekHelpRequest(now);
  pending = null;
  return asked;
}

/** Aide affichée : reçoit les demandes faites pendant qu'elle est à l'écran. Rend la fonction de retrait. */
export function onHelpRequest(listener: (request: HelpRequest) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
