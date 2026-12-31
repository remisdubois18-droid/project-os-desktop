/**
 * Réunion à ouvrir à l'arrivée sur l'onglet « Réunions » d'un projet (entrée « Réunions » et « Mon travail », chantier U) :
 * une seule demande en attente, consommée par l'onglet du même projet. Aucune donnée n'est gardée au-delà.
 */
import type { PassageRange } from '../../../core/meetings/proposal-source';

let pending: { projectId: string; meetingId: string } | null = null;

export function requestMeeting(projectId: string, meetingId: string): void {
  pending = { projectId, meetingId };
}

/** Réunion demandée pour ce projet, sans l'oublier (rendu, qui peut recommencer), sinon `null`. */
export function peekRequestedMeeting(projectId: string): string | null {
  return pending?.projectId === projectId ? pending.meetingId : null;
}

/** Rend la réunion demandée pour ce projet (et l'oublie), sinon `null`. */
export function takeRequestedMeeting(projectId: string): string | null {
  const asked = peekRequestedMeeting(projectId);
  if (asked !== null) pending = null;
  return asked;
}

/** « + Réunion » de la page commune (D-1514) : la fenêtre « Planifier une réunion » s'ouvre à l'arrivée dans ce projet. */
let planning: string | null = null;

export function requestPlanning(projectId: string): void {
  planning = projectId;
}
/** Demande pour ce projet, sans l'oublier (rendu, qui peut recommencer), sinon `null`. */
export const peekPlanning = (projectId: string): true | null => (planning === projectId ? true : null);
export function takePlanning(projectId: string): true | null {
  const asked = peekPlanning(projectId);
  if (asked) planning = null;
  return asked;
}

/** Onglet « Réunions » affiché : une demande faite sans changer d'écran (recherche générale) n'y passe pas par un nouvel affichage. */
let shown: (() => void) | null = null;

export function whileMeetingsShown(onAsked: () => void): () => void {
  shown = onAsked;
  return () => {
    if (shown === onAsked) shown = null;
  };
}

/** À appeler après la navigation : l'onglet déjà affiché prend la demande restée en attente. */
export function askShownMeetings(): void {
  shown?.();
}

/** Passage demandé par « Lire le passage » (onglet Propositions) ou par la recherche générale (D-1074), pris une seule fois par le texte parlé de la réunion. */
const passageRequests = new Map<string, { recordingId: string; range: PassageRange }>();

/** Demande l'ouverture du texte parlé de la réunion au passage `range` de l'enregistrement `recordingId`. */
export function requestPassage(meetingId: string, recordingId: string, range: PassageRange): void {
  passageRequests.set(meetingId, { recordingId, range });
}

/** Demande de la réunion si elle vise cet enregistrement, sans la consommer (rendu, y compris rendu double de StrictMode). */
export function peekPassageRequest(meetingId: string, recordingId: string): PassageRange | null {
  const r = passageRequests.get(meetingId);
  return r && r.recordingId === recordingId ? r.range : null;
}

/** Oublie la demande de la réunion (après le montage du texte qui l'a lue). */
export function clearPassageRequest(meetingId: string): void {
  passageRequests.delete(meetingId);
}

/** Prend la demande de la réunion si elle vise cet enregistrement (sinon elle est oubliée). */
export function takePassageRequest(meetingId: string, recordingId: string): PassageRange | null {
  const r = peekPassageRequest(meetingId, recordingId);
  clearPassageRequest(meetingId);
  return r;
}

/** Enregistrement visé par la demande de cette réunion, sinon `null`. */
export const passageRequestOf = (meetingId: string): string | null => passageRequests.get(meetingId)?.recordingId ?? null;
