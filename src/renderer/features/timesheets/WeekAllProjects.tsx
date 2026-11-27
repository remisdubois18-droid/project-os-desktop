/**
 * Panneau « Mes temps de la semaine, tous projets » (BAO-4 étape 3, UC-18, D-274) — déclaré par `modulePanels` à l'emplacement
 * `workspace` existant, rendu **seulement** sur la route « Mon travail ». Le même emplacement est rendu par la liste des projets : là,
 * et partout ailleurs, ce composant ne rend rien et **n'appelle rien** (relecture R3-1).
 *
 * La garde de route est la première instruction : aucun appel d'API, aucun effet, aucun abonnement ici ; tout chargement vit dans
 * `WeekAllLoader`, monté seulement sur « Mon travail ». La route est lue par `useContext(NavigationContext)` — jamais `useNavigation()`,
 * qui lève une erreur sans fournisseur (relecture R3-2) : sans contexte, rien n'est rendu.
 */
import { useContext } from 'react';
import { NavigationContext } from '../../shell/navigation';
import type { ModulePanelContext } from '../types';
import { WeekAllLoader } from './WeekAllLoader';

export function WeekAllProjectsPanel({ ctx }: { ctx: ModulePanelContext }) {
  if (useContext(NavigationContext)?.route.kind !== 'my-work') return null;
  return <WeekAllLoader openItem={ctx.openItem} />;
}
