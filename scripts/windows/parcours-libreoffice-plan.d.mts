export const EXCLUS: ReadonlyArray<{ titre: string; motif: string }>;
export function fichiersLibreOffice(racine: string): string[];
export function planParcours(liste: unknown, exclus?: ReadonlyArray<{ titre: string; motif: string }>): {
  jouer: string[];
  exclus: Array<{ location: string; titre: string; motif: string }>;
  manquants: string[];
  anomalies: string[];
};
