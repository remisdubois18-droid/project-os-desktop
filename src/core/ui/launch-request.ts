/**
 * Demandes faites à Project OS depuis Windows (D-1105, D-1106) : lien d'une fiche, gestes de la barre des tâches. Une demande ne fait que montrer
 * un écran : aucune ne crée, ne change ni n'efface. N'importe quel logiciel ou page peut en envoyer une, tout est donc relu ici, à l'identique.
 */
import { UUID_PATTERN } from '../domain/ids';

/** Début des liens d'une fiche ; aussi le nom inscrit auprès de Windows (`build/installer.nsh` le retire). */
export const LINK_SCHEME = 'project-os';
const ARG = '--geste=';
const GESTURES = { ajouter: 'add', journee: 'day', rechercher: 'search' } as const;

export type LaunchRequest = { kind: (typeof GESTURES)[keyof typeof GESTURES] } | { kind: 'item'; projectId: string; itemId: string } | BesideRequest;
/** Venue de la fenêtre « à côté » seulement (D-1393) : aucun lien ne la porte. `tab` : la rubrique qu'elle montrait. */
export interface BesideRequest {
  kind: 'project';
  projectId: string;
  tab?: string;
}

/** Lien à coller dans un message ou un document : deux identifiants, ni titre ni nom de projet. */
export const itemLink = (projectId: string, itemId: string): string => `${LINK_SCHEME}://fiche/${projectId}/${itemId}`;

/** Fiche désignée par un lien ; `null` : ce n'en est pas un. */
export function readItemLink(text: string): Extract<LaunchRequest, { kind: 'item' }> | null {
  const m = new RegExp(`^${LINK_SCHEME}://fiche/([^/\\s]{36})/([^/\\s]{36})/?$`, 'i').exec(text.trim());
  return m && UUID_PATTERN.test(m[1]!) && UUID_PATTERN.test(m[2]!) ? { kind: 'item', projectId: m[1]!.toLowerCase(), itemId: m[2]!.toLowerCase() } : null;
}

export const gestureArg = (word: keyof typeof GESTURES): string => ARG + word;

/** Demande portée par un lancement ; un lien, même mal formé, l'emporte sur tout autre mot : lui seul peut venir de l'extérieur. */
export function launchRequestOf(argv: readonly string[]): LaunchRequest | null {
  const link = argv.find((a) => a.toLowerCase().startsWith(`${LINK_SCHEME}:`));
  if (link !== undefined) return readItemLink(link);
  const word = argv.find((a) => a.startsWith(ARG))?.slice(ARG.length);
  return word !== undefined && Object.hasOwn(GESTURES, word) ? { kind: GESTURES[word as keyof typeof GESTURES] } : null;
}

/** Demande de la fenêtre « à côté » : un projet à ouvrir dans la fenêtre principale, sur la rubrique qu'elle montrait. */
export function parseBesideRequest(raw: unknown): BesideRequest | null {
  const m = raw as Partial<Record<'projectId' | 'tab', unknown>> | null;
  if (typeof m !== 'object' || m === null || typeof m.projectId !== 'string' || !UUID_PATTERN.test(m.projectId)) return null;
  return { kind: 'project', projectId: m.projectId, ...(typeof m.tab === 'string' && /^[\w:.-]{1,120}$/.test(m.tab) ? { tab: m.tab } : {}) };
}

/** Message reçu du processus principal. */
export function parseLaunchRequest(raw: unknown): LaunchRequest | null {
  const m = raw as Partial<Record<'kind' | 'projectId' | 'itemId', unknown>> | null;
  if (typeof m !== 'object' || m === null) return null;
  if (m.kind === 'project') return parseBesideRequest(m);
  if (m.kind === 'item') return readItemLink(itemLink(String(m.projectId), String(m.itemId)));
  return m.kind === 'add' || m.kind === 'day' || m.kind === 'search' ? { kind: m.kind } : null;
}
