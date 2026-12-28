/**
 * Disposition personnelle du tableau de bord, reprise quand un projet passe à une copie de sa méthode (stu-T4-c, D-783). Copiée, jamais
 * déplacée : l'ancienne sert encore aux autres projets de la méthode quittée. La version vue est marquée « reprise » : jamais égale à une
 * version, la mention « La méthode a changé… » invite donc à revoir la disposition.
 */
import { uiScopeSchema, type DashboardOverlay } from '../../../core/ui/layout';
import type { Preferences } from '../../shell/menu/usePreferences';

const scopeOf = (methodKey: string) => `dashboard:${methodKey}`;

/** Disposition à reprendre ; `null` : aucune, déjà réglée pour la copie, ou portée non enregistrable (clé trop longue). */
export function dashboardToCarry(prefs: Preferences | null, fromKey: string, toKey: string): DashboardOverlay | null {
  if (!prefs?.canSave || !uiScopeSchema.safeParse(scopeOf(toKey)).success || prefs.dashboard(toKey)) return null;
  return prefs.dashboard(fromKey);
}

export function carryDashboard(prefs: Preferences, layout: DashboardOverlay, toKey: string): Promise<void> {
  return prefs.save(scopeOf(toKey), { ...layout, methodKey: toKey, seenMethodVersion: `${layout.seenMethodVersion}+reprise`.slice(0, 40) });
}

/** Le passage est fait : un échec ici ne l'annule pas, il est seulement signalé. */
export const CARRY_FAILED = {
  title: 'Votre disposition du tableau de bord n’a pas pu être reprise',
  detail: 'Le projet a bien changé de méthode ; refaites la disposition depuis son tableau de bord.',
};
