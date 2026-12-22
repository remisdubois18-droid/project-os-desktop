// Types de essais-ignores.mjs (utilisés par les tests TypeScript, EFC-04).
type Rapport = { testResults?: { name: string; assertionResults: { status: string }[] }[] };
type Compte = { ignores: number; total: number };
export declare const PLAFOND: string;
export declare const COMPOSANTS: [string, RegExp][];
export declare function composant(fichier: string): string;
export declare function ignoresParFichier(rapport: Rapport, racine?: string): Map<string, Compte>;
export declare function tableau(parFichier: Map<string, Compte>): string;
export declare function comparer(parFichier: Map<string, Compte>, plafond: Record<string, number>): { trop: string[]; aBaisser: string[] };
