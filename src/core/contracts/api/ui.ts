/**
 * CONTRAT DE MODULE « ui » (R-50, R-51 ; `docs/ergonomie/ADR-U1.md`) : préférences d'interface (menu, « Mon travail », tableaux de
 * bord, favoris) et saisies mises à l'abri avant le verrouillage. Masquer une rubrique n'est pas une protection. Aucun nom
 * `ui.render` ni `ui.panel` : ce sont des capacités du courtier des extensions.
 */
import { z } from 'zod';
import { type AnalysesView, type DashboardOverlay, type HomeLayout, type MenuLayout, type ProjectsMarks, UiDocumentSchema, uiScopeSchema } from '../../ui/layout';
import { idSchema, noParams, type ModuleApi } from './common';

/** Bornes d'une saisie mise à l'abri : au-delà, elle est refusée et l'espace ne se verrouille pas (rien n'est coupé en silence). */
export const UNSAVED_LABEL_MAX = 300;
export const UNSAVED_VALUE_MAX = 2_000_000;
export const UNSAVED_FIELDS_MAX = 1000;
/** Écran d'où vient la saisie, tel que l'interface le nomme (`Route` de `shell/navigation.ts`) : mots courts seulement. */
const unsavedRouteSchema = z.record(z.string().max(32), z.string().max(200)).refine((r) => Object.keys(r).length <= 8, 'Écran inconnu.');

/** Champ d'une saisie mise à l'abri ; `value` nul : mot de passe ou clé, jamais recopié, à retaper. */
export interface UnsavedField {
  label: string;
  value: string | null;
}
export interface UnsavedCopy {
  id: string;
  /** Écran où la saisie était en cours, en clair (« Projet X »). */
  place: string;
  route: Record<string, string> | null;
  fields: UnsavedField[];
  at: string;
}

export const uiParams = {
  /** Préférences, toutes portées ; rien d'enregistré : liste vide (le modèle par défaut s'applique). */
  'ui.getPreferences': noParams,
  /** Remplace le document d'une portée ; couple portée/format contrôlé (ADR-U1 §3.4). */
  'ui.setPreferences': z.strictObject({ scope: uiScopeSchema, data: UiDocumentSchema }),
  /** Efface une portée (retour au modèle). */
  'ui.resetPreferences': z.strictObject({ scope: uiScopeSchema }),
  /**
   * Saisies pas encore enregistrées, mises à l'abri dans la base chiffrée juste avant le verrouillage de l'espace (FDP-04, D-465),
   * puis proposées à la réouverture. Propres au poste : jamais dans le Journal, la réplication, le fichier du projet ni les exports.
   */
  'ui.keepUnsaved': z.strictObject({
    place: z.string().trim().min(1).max(UNSAVED_LABEL_MAX),
    route: unsavedRouteSchema.nullable(),
    projectId: idSchema.nullable(),
    fields: z.array(z.strictObject({ label: z.string().max(UNSAVED_LABEL_MAX), value: z.string().max(UNSAVED_VALUE_MAX).nullable() })).min(1).max(UNSAVED_FIELDS_MAX),
  }),
  /** Saisies mises à l'abri et pas encore écartées, la plus récente en premier. */
  'ui.unsaved': noParams,
  /** Écarte une saisie mise à l'abri (reprise, ou plus utile). Sans effet si elle n'existe plus. */
  'ui.discardUnsaved': z.strictObject({ id: idSchema }),
} as const;

export type UiPreferenceEntry =
  | { scope: 'menu'; data: MenuLayout; rev: number; updatedAt: string }
  | { scope: 'home'; data: HomeLayout; rev: number; updatedAt: string }
  | { scope: 'projects'; data: ProjectsMarks; rev: number; updatedAt: string }
  | { scope: 'analyses'; data: AnalysesView; rev: number; updatedAt: string }
  | { scope: `dashboard:${string}`; data: DashboardOverlay; rev: number; updatedAt: string };

export interface UiResults {
  'ui.getPreferences': {
    entries: UiPreferenceEntry[];
  };
  'ui.setPreferences': { scope: string; rev: number; updatedAt: string };
  'ui.resetPreferences': { scope: string };
  'ui.keepUnsaved': { id: string };
  'ui.unsaved': UnsavedCopy[];
  'ui.discardUnsaved': null;
}

export type UiApi = ModuleApi<typeof uiParams, UiResults>;
