// Types de essais-droits.mjs (utilisés par les tests TypeScript, EFC-04).
export declare const JOUES_AU_MOINS: Readonly<Record<string, number>>;
export declare function releverDroits(
  parFichier: Map<string, { ignores: number; total: number }>,
  plafondLinux: Record<string, number>,
  options?: { partielle?: boolean },
): { texte: string; refus: string[] };
