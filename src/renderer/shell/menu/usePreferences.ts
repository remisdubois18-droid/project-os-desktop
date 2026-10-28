/**
 * Préférences d'interface du compte courant (chantier U, lot U3 ; ADR-U1 v3) : lecture et enregistrement par `ui.*`,
 * appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2 : en espace d'équipe, tant que les précisions
 * d'accès de `ui.*` ne sont pas au catalogue, le modèle par défaut s'affiche sans aucun refus inscrit). Sur un poste
 * synchronisé avec un autre compte, la disposition est gardée sur le poste (`ui.setStationPreferences`, §4.3) : un modèle
 * fourni ou d'équipe y est adopté en écrivant ses documents sur le poste, et « Revenir au modèle » y écrit le document
 * par défaut (MC73-UA-4) ; la reprise de la disposition de l'espace individuel n'y est pas proposée.
 */
import { createContext, useCallback, useContext } from 'react';
import type { UiResults } from '../../../core/contracts/api/ui';
import type { DashboardOverlay, HomeLayout, MenuLayout, ProvidedTemplate, UiDocument } from '../../../core/ui/layout';
import { providedHome, providedMenu } from '../../../core/ui/templates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, isAllowed } from '../../components/permissions';

/**
 * Modèle par défaut tant que la personne n'a pas choisi (ADR-U1 §6.1 ; A1, D-59) : **calculé, jamais écrit**. Espace
 * individuel : « Personne seule » (tout reste à un clic, sous « Plus » et dans « Toutes les rubriques ») ; espace
 * d'équipe : « Complet », inchangé. Une disposition enregistrée, quel que soit son modèle, n'est pas touchée.
 */
export const defaultTemplateFor = (team: boolean): ProvidedTemplate => (team ? 'complet' : 'personne-seule');

/**
 * Écran d'arrivée **sans disposition enregistrée** : « Mon travail » (choix du propriétaire, R-50 Q2), depuis
 * l'intégration de la correction de N (`10dd4d6`, REP-20261005-1630-U, U-15 ; MC74). Une disposition choisit le sien.
 */
export const DEFAULT_LANDING = 'shell:my-work';

export interface Preferences {
  loading: boolean;
  /** Vrai si la personne peut enregistrer sa disposition (droit acquis et compte choisi). */
  canSave: boolean;
  /** Raison affichée si elle ne le peut pas. */
  cannotSaveReason: string | null;
  /** Clé du compte courant (`local` en espace individuel) ; `null` sans compte choisi ou lecture refusée. */
  accountKey: string | null;
  /** Vrai si une disposition est enregistrée pour la portée (ex. `menu`) ; sinon le modèle par défaut s'applique. */
  saved(scope: string): boolean;
  team: boolean;
  menu: MenuLayout;
  home: HomeLayout;
  /** Surcouche d'un tableau de bord de méthode, s'il y en a une. */
  dashboard(methodKey: string): DashboardOverlay | null;
  savedOn: 'workspace' | 'station' | null;
  localAvailable: boolean;
  save(scope: string, data: UiDocument): Promise<void>;
  /**
   * Revient au modèle. Sur un poste en mode « poste », écrit `neutral` (ou, pour le menu et « Mon travail », le
   * modèle par défaut) dans la table du poste : effacer la ligne du poste ferait revenir l'ancienne ligne de l'espace.
   */
  reset(scope: string, neutral?: UiDocument): Promise<void>;
  adopt(from: string): Promise<void>;
  reload(): void;
}

/** Menu sans disposition enregistrée. */
export const defaultMenuFor = (team: boolean): MenuLayout => ({ ...providedMenu(defaultTemplateFor(team), { team }), landing: DEFAULT_LANDING });

/** « Mon travail » sans disposition enregistrée. */
export const defaultHomeFor = (team: boolean): HomeLayout => providedHome(defaultTemplateFor(team));

/** Documents d'un modèle fourni ou d'équipe, tels que `ui.adoptTemplate` les écrit (service du module `ui`). */
async function templateDocuments(from: string, team: boolean): Promise<[string, UiDocument][]> {
  if (from === 'personne-seule' || from === 'essentiel' || from === 'complet') return [['menu', providedMenu(from, { team })], ['home', providedHome(from)]];
  const t = (await call('ui.listTemplates')).templates.find((x) => x.ref === from);
  if (!t || t.kind !== 'team') throw new Error('Ce modèle n’est plus proposé.');
  const docs: [string, UiDocument][] = [];
  if (t.menu) docs.push(['menu', { ...t.menu, base: from }]);
  if (t.home) docs.push(['home', { ...t.home, base: from }]);
  return docs;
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
  const menu = (entry('menu') as MenuLayout | undefined) ?? defaultMenuFor(team);
  const home = (entry('home') as HomeLayout | undefined) ?? defaultHomeFor(team);
  const canSave = !!prefs && prefs.accountKey !== null;
  const cannotSaveReason = !q.data
    ? null
    : !prefs
      ? 'Votre compte ne peut pas encore enregistrer vos réglages d’affichage dans cet espace.'
      : prefs.accountKey === null
        ? 'Choisissez votre compte pour enregistrer vos réglages d’affichage.'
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
  const station = prefs?.writesTo === 'station';
  const reset = useCallback(
    async (scope: string, neutral?: UiDocument) => {
      const fallback = neutral ?? (scope === 'menu' ? defaultMenuFor(team) : scope === 'home' ? defaultHomeFor(team) : undefined);
      if (station && fallback) await call('ui.setStationPreferences', { scope, data: fallback });
      else await call('ui.resetPreferences', { scope });
      reload();
    },
    [station, team, reload],
  );
  const adopt = useCallback(
    async (from: string) => {
      if (station) {
        // `ui.adoptTemplate` écrit dans l'espace : refusé sur ce poste ; mêmes documents, écrits sur le poste.
        for (const [scope, data] of await templateDocuments(from, team)) await call('ui.setStationPreferences', { scope, data });
      } else await call('ui.adoptTemplate', { from: from as 'complet' });
      reload();
    },
    [station, team, reload],
  );
  return {
    loading: q.loading && !q.data,
    canSave,
    cannotSaveReason,
    accountKey: prefs?.accountKey ?? null,
    saved: (scope) => !!prefs && prefs.entries.some((e) => e.scope === scope),
    team,
    menu,
    home,
    dashboard: (methodKey) => (entry(`dashboard:${methodKey}`) as DashboardOverlay | undefined) ?? null,
    savedOn: prefs?.writesTo ?? null,
    localAvailable: !station && (prefs?.localAvailable ?? false),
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
