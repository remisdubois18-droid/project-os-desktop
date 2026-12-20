/** Composants livrés hors npm (audit du 18/12/2026, chantier S3) : liste datée et comparaison aux versions publiées. */
export type SourceComposant =
  | { type: 'maven'; chemin: string }
  | { type: 'libreoffice' }
  | { type: 'adoptium'; majeure: number }
  | { type: 'crates'; nom: string }
  | { type: 'manuel' };
export interface ComposantSuivi { id: string; version: string; source: SourceComposant | { type: string } }
export const LISTE: string;
export const MAX_JOURS_REVUE: number;
export function composants(): ComposantSuivi[];
export function dateValide(d: string): boolean;
export function aujourdhui(d?: Date): string;
export function ecartsListe(texte: string, options?: { suivis?: ComposantSuivi[]; jour?: string; fichier?: string }): string[];
export function comparer(a: string, b: string): number;
export function versionsMaven(xml: string): string[];
export function versionsLibreOffice(html: string): string[];
export function versionsAdoptium(json: { versions?: Array<{ major: number; minor: number; security: number; build: number }> }): string[];
export function situation(c: ComposantSuivi, publiees: string[]): { etat: 'a-jour' | 'retard' | 'serie-absente' | 'inconnu'; memeSerie?: string | null; nouvelleSerie?: string | null };
export function versionsPubliees(c: ComposantSuivi, lireTexte: (url: string) => Promise<string>): Promise<string[]>;
export function revueEnLigne(options?: { suivis?: ComposantSuivi[]; lireTexte?: (url: string) => Promise<string> }): Promise<{ lignes: string[]; code: number }>;
