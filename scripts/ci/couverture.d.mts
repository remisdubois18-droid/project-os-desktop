// Types de couverture.mjs (utilisés par les tests TypeScript, EFC-14).
type Compte = { total: number; covered: number };
type Resume = Record<string, Partial<Record<'lines' | 'statements' | 'functions' | 'branches', Compte>>>;
export declare function dossierDe(fichier: string): string;
export declare function parDossier(resume: Resume, racine?: string): Map<string, Record<string, Compte>>;
export declare function tableau(resume: Resume, racine?: string): string;
