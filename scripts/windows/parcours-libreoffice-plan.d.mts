export const EXCLUS: ReadonlyArray<{ titre: string; motif: string }>;
export const AUTO_IGNORES: ReadonlyArray<{ titre: string; annotation: string; situation: 'installee'; motif: string }>;
export const ANNOTATION_LIBREOFFICE: 'libreoffice';
export const A_BRANCHE: ReadonlyArray<{ titre: string }>;
export function fichiersLibreOffice(racine: string): string[];
export interface PlanParcours {
  jouer: string[];
  attendus: Array<{ location: string; titre: string }>;
  exclus: Array<{ location: string; titre: string; motif: string }>;
  manquants: string[];
  anomalies: string[];
}
export function planParcours(liste: unknown, exclus?: ReadonlyArray<{ titre: string; motif: string }>, aBranche?: ReadonlyArray<{ titre: string }>): PlanParcours;
export function controlerRapport(
  rapport: unknown,
  plan: Pick<PlanParcours, 'attendus'>,
  options?: {
    installee?: boolean;
    autoIgnores?: ReadonlyArray<{ titre: string; annotation: string; situation: 'installee'; motif: string }>;
    aBranche?: ReadonlyArray<{ titre: string }>;
  },
): {
  joues: Array<{ location: string; titre: string; statut: string; libreoffice: boolean }>;
  admis: Array<{ location: string; titre: string; motif: string }>;
  ignores: Array<{ location: string; titre: string; motif: string }>;
  refus: string[];
};
export interface TemoinVitest { variable: 'PROJECT_OS_REQUIRE_LIBREOFFICE' | 'PROJECT_OS_REQUIRE_ONE_WASM'; composant: string; fichiers: ReadonlyArray<string> }
export const TEMOINS_VITEST: ReadonlyArray<TemoinVitest>;
export function controlerTemoinsVitest(
  rapport: unknown,
  options: { racine: string; env?: Readonly<Record<string, string | undefined>>; enParts?: boolean; temoins?: ReadonlyArray<TemoinVitest> },
): { lignes: string[]; refus: string[] };
export function temoinsVitestEnLigne(options?: { env?: Readonly<Record<string, string | undefined>>; racine?: string; ecrire?: (ligne: string) => void }): 0 | 1;
