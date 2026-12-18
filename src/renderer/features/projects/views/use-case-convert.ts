/**
 * Droits de la conversion d'une case en carte (T7b) : tous accordés sur le poste (V1 sans comptes ni droits, D-428), aucun quand `skip`
 * est vrai. Le bouton n'est montré qu'à qui peut tout faire ; sinon la phrase dit ce qui manque.
 */
import type { ConvertRights } from './case-convert-run';

export interface ConvertRightsState {
  ready: boolean;
  rights: ConvertRights;
}

const NONE: ConvertRightsState = { ready: false, rights: { create: false, placeCard: false, reorder: false, markConverted: false } };
const ALL: ConvertRightsState = { ready: true, rights: { create: true, placeCard: true, reorder: true, markConverted: true } };

export function useConvertRights(_projectId: string, skip: boolean): ConvertRightsState {
  return skip ? { ...NONE, ready: true } : ALL;
}
