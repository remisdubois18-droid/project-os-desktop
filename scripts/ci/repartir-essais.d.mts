export declare const DUREES: string;
export declare const COMPOSANT: RegExp;
export declare const AILLEURS: string[];
export declare function deLaSuite(fichiers: readonly string[], lire?: (fichier: string) => string): string[];
export declare function repartir(fichiers: readonly string[], durees: Readonly<Record<string, unknown>>, nombre: number): { total: number; fichiers: string[] }[];
export declare function tousLesEssais(racine?: string): string[];
