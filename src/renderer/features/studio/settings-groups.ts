/**
 * Parties des réglages avancés de l'éditeur de méthode (ERG-01, STU-11) : les dix parties gardent leurs noms et sont rangées
 * en trois familles toujours visibles (« Contenu », « Règles et contrôles », « Affichage »). Un clic mène à une partie ; rien
 * n'est replié. Affichées par `TabGroups` (une seule liste d'onglets, comme dans les projets).
 */
import { MOTS } from './mots-methodes';
import type { EditorTab } from './paths';

export interface SettingsGroup {
  key: string;
  label: string;
  tabs: { key: EditorTab; label: string }[];
}

/** Familles et parties, dans l'ordre d'affichage. Les noms des parties sont ceux d'avant la refonte. */
export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    key: 'content',
    label: 'Contenu',
    tabs: [
      { key: 'general', label: 'Général' },
      { key: 'phases', label: 'Étapes' },
      { key: 'projectFields', label: 'Champs du projet' },
      { key: 'types', label: MOTS.elementTypes },
      { key: 'workflows', label: MOTS.steps },
      { key: 'modules', label: 'Modules' },
    ],
  },
  {
    key: 'rules',
    label: 'Règles et contrôles',
    tabs: [
      { key: 'rules', label: 'Règles de la méthode' },
      { key: 'simulation', label: 'Simulation' },
    ],
  },
  {
    key: 'display',
    label: 'Affichage',
    tabs: [
      { key: 'views', label: 'Vues' },
      { key: 'dashboard', label: 'Tableau de bord' },
    ],
  },
];

export const SETTINGS_TABS: { key: EditorTab; label: string }[] = SETTINGS_GROUPS.flatMap((g) => g.tabs);

/** Vue de l'éditeur : le schéma de la méthode et la case choisie (`simple`, D-763) ou les réglages avancés (les dix parties). */
export type EditorMode = 'simple' | 'advanced';
export const MODE_LABELS: Record<EditorMode, string> = { simple: 'Schéma', advanced: 'Réglages avancés' };
