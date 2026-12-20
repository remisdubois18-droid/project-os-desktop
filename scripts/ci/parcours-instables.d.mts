// Types de parcours-instables.mjs (utilisés par les tests TypeScript, ESS-02).
export interface ParcoursInstable {
  lieu: string;
  titre: string;
  erreur: string;
}
export declare function instables(releve: unknown, dossier?: string): ParcoursInstable[];
export declare function rapport(liste: ParcoursInstable[]): { journal: string[]; resume: string };
