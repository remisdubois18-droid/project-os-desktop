// Types de passages.mjs (utilisés par les tests TypeScript, D-1448).
type Lecture = { ok: boolean; status?: number; json?: unknown; erreur?: string };
type Fx = { fetchJson: (url: string) => Promise<Lecture> };
export type Passage = { conclusion?: string; enCours?: boolean; url?: string; erreur?: string } | null;
export declare const DEPOT: string;
export declare const VERIFICATIONS: string;
export declare const SECURITE: string;
export declare const PARCOURS: string;
export declare const RECETTE_WINDOWS: string;
export declare const EXIGES: { flux: string; nom: string; par: string }[];
export declare function dernierPassage(fx: Fx, workflow: string, commit: string, par?: string): Promise<Passage>;
export declare function etatDe(passage: Passage): string;
export declare function fetchJson(url: string): Promise<Lecture>;
export declare function passagesExiges(fx: Fx, commit: string): Promise<{ verts: string[]; manquants: string[] }>;
