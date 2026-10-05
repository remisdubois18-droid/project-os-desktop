/**
 * Préférences d'interface du compte courant (chantier U, lot U3 ; ADR-U1 v3) : lecture et enregistrement par `ui.*`,
 * appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2 : en espace d'équipe, tant que les précisions
 * d'accès de `ui.*` ne sont pas au catalogue, le modèle par défaut s'affiche sans aucun refus inscrit). Sur un poste
 * synchronisé avec un autre compte, la disposition est gardée sur le poste (`ui.setStationPreferences`, §4.3).
 */
import { createContext, useCallback, useContext } from 'react';
import type { UiResults } from '../../../core/contracts/api/ui';
import type { DashboardOverlay, HomeLayout, MenuLayout, ProvidedTemplate, UiDocument } from '../../../core/ui/layout';
import { providedHome, providedMenu } from '../../../core/ui/templates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, isAllowed } from '../../components/permissions';

/**
 * Modèle par défaut tant que le propriétaire n'a pas choisi (ADR-U1 §6.1, question présentée avec U3) : « Complet »
 * partout, qui garde toutes les rubriques visibles (choix réversible de U, R-42 ; aucune fonction déplacée hors du menu).
 */
export const DEFAULT_TEMPLATE: ProvidedTemplate = 'complet';

/**
 * Écran d'arrivée **sans disposition enregistrée** : « Projets », provisoirement (choix réversible de U, R-42 ; demande
 * U-15). R-50 Q2 veut « Mon travail » à l'ouverture : c'est l'arrivée des modèles fournis dès qu'une disposition est
 * enregistrée ou adoptée ; le défaut passe à « Mon travail » au moment B du lot T, avec l'ajustement des essais des
 * autres chantiers qui attendent « Projets » à l'arrivée (`extensions-panels-droit.spec.ts`, N).
 */
export const DEFAULT_LANDING = 'shell:projects';

export interface Preferences {
  loading: boolean;
  /** Vrai si la personne peut enregistrer sa disposition (droit acquis et compte choisi). */
  canSave: boolean;
  /** Raison affichée si elle ne le peut pas. */
  cannotSaveReason: string | null;
  team: boolean;
  menu: MenuLayout;
  home: HomeLayout;
  /** Surcouche d'un tableau de bord de méthode, s'il y en a une. */
  dashboard(methodKey: string): DashboardOverlay | null;
  savedOn: 'workspace' | 'station' | null;
  localAvailable: boolean;
  save(scope: string, data: UiDocument): Promise<void>;
  reset(scope: string): Promise<void>;
  adopt(from: string): Promise<void>;
  reload(): void;
}

interface Loaded {
  team: boolean;
  prefs: UiResults['ui.getPreferences'] | null;
}

async function load(): Promise<Loaded> {
  const status = await call('access.status');
  const prefs = await callIfAllowed('ui.getPreferences', undefined);
  return { team: status.team, prefs };
}

export function usePreferences(): Preferences {
  const q = useQuery(load, [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace' || x.entityKind.startsWith('ui_')));
  const team = q.data?.team ?? false;
  const prefs = q.data?.prefs ?? null;
  const entry = (scope: string) => prefs?.entries.find((e) => e.scope === scope)?.data;
  const menu = (entry('menu') as MenuLayout | undefined) ?? { ...providedMenu(DEFAULT_TEMPLATE, { team }), landing: DEFAULT_LANDING };
  const home = (entry('home') as HomeLayout | undefined) ?? providedHome(DEFAULT_TEMPLATE);
  const canSave = !!prefs && prefs.accountKey !== null;
  const cannotSaveReason = !q.data
    ? null
    : !prefs
      ? 'Votre compte ne peut pas encore enregistrer une disposition personnelle dans cet espace.'
      : prefs.accountKey === null
        ? 'Choisissez votre compte pour enregistrer votre disposition.'
        : null;
  const reload = q.reload;
  const save = useCallback(
    async (scope: string, data: UiDocument) => {
      if (prefs?.writesTo === 'station') await call('ui.setStationPreferences', { scope, data });
      else await call('ui.setPreferences', { scope, data });
      reload();
    },
    [prefs?.writesTo, reload],
  );
  const reset = useCallback(
    async (scope: string) => {
      await call('ui.resetPreferences', { scope });
      reload();
    },
    [reload],
  );
  const adopt = useCallback(
    async (from: string) => {
      await call('ui.adoptTemplate', { from: from as 'complet' });
      reload();
    },
    [reload],
  );
  return {
    loading: q.loading && !q.data,
    canSave,
    cannotSaveReason,
    team,
    menu,
    home,
    dashboard: (methodKey) => (entry(`dashboard:${methodKey}`) as DashboardOverlay | undefined) ?? null,
    savedOn: prefs?.writesTo ?? null,
    localAvailable: prefs?.localAvailable ?? false,
    save,
    reset,
    adopt,
    reload,
  };
}

/** Peut-on publier un modèle d'équipe ? (lecture sans trace) */
export function canPublishTeamTemplate(): Promise<boolean> {
  return isAllowed('ui.publishTeamTemplate');
}

/** Préférences partagées par le cadre de l'espace et ses écrans (une seule lecture). */
export const PreferencesContext = createContext<Preferences | null>(null);

/** Préférences du compte courant ; `null` hors du cadre de l'espace (essais de composants). */
export function usePrefs(): Preferences | null {
  return useContext(PreferencesContext);
}
