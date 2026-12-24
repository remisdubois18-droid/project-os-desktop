/**
 * Où un travail qui part tout seul se fait dans un projet partagé (D-603) : sur un seul ordinateur, sinon chacun le ferait avant d'avoir reçu ce
 * que l'autre vient de faire. Le module `team` remplit ce service ; sans lui, ou pour un projet non partagé, le travail se fait ici.
 */
import type { ProjectTeamRights } from '../contracts/entities';

export const TEAM_PLACES_SERVICE = 'team.places';

export interface TeamPlace {
  deviceId: string;
  /** Nom de la personne. */
  owner: string;
  /** Nom de l'ordinateur. */
  label: string;
  /** Ses droits dans ce projet. */
  rights: ProjectTeamRights;
}

export interface TeamPlaces {
  /** Cet ordinateur. */
  here: string;
  /** Il vient d'échanger avec l'équipe : il sait ce que les autres ont déjà fait. */
  upToDate: boolean;
  /** L'ordinateur qui a partagé le projet. */
  sharedBy: string;
  /** Ordinateurs de l'équipe à qui ce projet est ouvert, toujours dans le même ordre. */
  open: readonly TeamPlace[];
}

/** `null` : projet non partagé. */
export type TeamPlacesOf = (projectId: string) => TeamPlaces | null;
export const NO_TEAM_PLACES: TeamPlacesOf = () => null;

/** Âge du dernier échange réussi au-delà duquel un travail automatique attend le suivant ; un passage a lieu toutes les cinq minutes au plus. */
export const UP_TO_DATE_MS = 15 * 60_000;

/**
 * L'ordinateur chargé, le même vu de partout : celui qui s'est inscrit s'il peut faire ce travail, sinon celui qui a partagé le projet, sinon celui
 * d'un responsable. `null` : aucun.
 */
export function placeInCharge({ open, sharedBy }: TeamPlaces, wanted: string | null, can: (place: TeamPlace) => boolean): TeamPlace | null {
  const able = open.filter(can);
  return able.find((p) => p.deviceId === wanted) ?? able.find((p) => p.deviceId === sharedBy) ?? able.find((p) => p.rights.owner) ?? null;
}
