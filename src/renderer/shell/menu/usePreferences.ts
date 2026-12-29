/**
 * Préférences d'interface de la personne (chantier U, lot U3 ; ADR-U1 v3) : lecture et enregistrement par `ui.*`, dans
 * l'espace ouvert.
 */
import { createContext, useCallback, useContext } from 'react';
import { DEFAULT_LATE_UNIT, type LateUnit } from '../../../core/domain/late-days';
import { dashboardOverlayOf, lateUnitOf, planScope, projectDashboardScope, type DashboardOverlay, type HomeLayout, type ListsLayout, type PlanLayout, type UiDocument } from '../../../core/ui/layout';
import { providedHome } from '../../../core/ui/templates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

/** Dit sous les réglages d'affichage quand ils n'ont pas pu être lus : enregistrer effacerait ce qui existe. */
export const PREFERENCES_UNREAD = 'Vos réglages d’affichage n’ont pas pu être lus : ils ne peuvent pas être enregistrés pour l’instant.';

export interface Preferences {
  /** Vrai une fois les réglages lus. */
  canSave: boolean;
  /** Raison affichée si la lecture a échoué. */
  cannotSaveReason: string | null;
  home: HomeLayout;
  /** Arrangement du tableau de bord commun aux projets d'une méthode, s'il y en a un. */
  dashboard(methodKey: string): DashboardOverlay | null;
  /** Arrangement qui vaut pour ce projet (D-698) : le sien, sinon celui commun aux projets de sa méthode. */
  projectDashboard(projectId: string, methodKey: string): DashboardOverlay | null;
  /** Ce projet a son propre arrangement. */
  hasOwnDashboard(projectId: string): boolean;
  /** Affichage des listes d'un projet (D-561) ; `null` : rien d'enregistré. */
  lists(projectId: string): ListsLayout | null;
  /** Colonnes du planning d'un projet (D-941) ; `null` : rien d'enregistré. */
  plan?(projectId: string): PlanLayout | null;
  /** Comment compter un retard (D-620) ; `undefined` tant que les réglages ne sont pas lus. */
  lateUnit: LateUnit | undefined;
  save(scope: string, data: UiDocument): Promise<void>;
  /** Revient au modèle. */
  reset(scope: string): Promise<void>;
}

export function usePreferences(): Preferences {
  const q = useQuery(() => call('ui.getPreferences', undefined), [], (n) => n.some((x) => x.entityKind === 'workspace' || x.entityKind.startsWith('ui_')));
  const entry = (scope: string) => q.data?.entries.find((e) => e.scope === scope)?.data;
  const reload = q.reload;
  const save = useCallback(
    async (scope: string, data: UiDocument) => {
      await call('ui.setPreferences', { scope, data });
      reload();
    },
    [reload],
  );
  const reset = useCallback(
    async (scope: string) => {
      await call('ui.resetPreferences', { scope });
      reload();
    },
    [reload],
  );
  return {
    canSave: !!q.data,
    cannotSaveReason: q.failed && !q.data ? PREFERENCES_UNREAD : null,
    // Sans disposition enregistrée : modèle « Personne seule », calculé et jamais écrit.
    home: (entry('home') as HomeLayout | undefined) ?? providedHome('personne-seule'),
    dashboard: (methodKey) => (entry(`dashboard:${methodKey}`) as DashboardOverlay | undefined) ?? null,
    projectDashboard: (projectId, methodKey) => dashboardOverlayOf(q.data?.entries, projectId, methodKey),
    hasOwnDashboard: (projectId) => entry(projectDashboardScope(projectId)) !== undefined,
    lists: (projectId) => (entry(`lists:${projectId}`) as ListsLayout | undefined) ?? null,
    plan: (projectId) => (entry(planScope(projectId)) as PlanLayout | undefined) ?? null,
    lateUnit: q.data ? lateUnitOf(q.data.entries) : q.failed ? DEFAULT_LATE_UNIT : undefined,
    save,
    reset,
  };
}

/** Préférences partagées par le cadre de l'espace et ses écrans (une seule lecture). */
export const PreferencesContext = createContext<Preferences | null>(null);

/** Préférences de la personne ; `null` hors du cadre de l'espace (essais de composants). */
export function usePrefs(): Preferences | null {
  return useContext(PreferencesContext);
}
