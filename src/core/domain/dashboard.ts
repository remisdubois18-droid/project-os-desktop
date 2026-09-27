/**
 * Tableau de bord d'un projet composé par la méthode (UC-08, écart EC-13) : catalogue des encarts (fixes et de
 * modules), composition par défaut, libellés, contrôles de cohérence. Le calcul des encarts reste celui du cockpit
 * (`cockpit.ts`) ; ce module ne décide que de ce qui est affiché, et dans quel ordre.
 */
import type { Issue } from '../contracts/errors';
import type { DashboardBuiltinCard, DashboardCardDef, MethodDefinition, StateCategory, Trait } from '../contracts/method';
import { DASHBOARD_BUILTIN_CARDS } from '../contracts/method';

export const BUILTIN_CARD_LABELS: Record<DashboardBuiltinCard, string> = {
  avancement: 'Avancement',
  'prochaine-action': 'Prochaine action',
  'prochaine-reunion': 'Prochaine réunion',
  'prochain-jalon': 'Prochain jalon',
  retards: 'En retard',
  blocages: 'Blocages',
  decisions: 'Décisions attendues',
  alertes: 'À vérifier',
  propositions: 'Propositions à valider',
  activite: 'Dernières modifications',
};

/**
 * Encarts apportés par les modules d'interface, avec le trait de type qui les rend utiles (même condition que leur
 * affichage). Un test vérifie que chaque encart enregistré par un module figure ici.
 */
export const MODULE_DASHBOARD_CARDS: readonly { key: string; label: string; trait: Trait }[] = [
  { key: 'risks', label: 'Risques principaux', trait: 'risk' },
  { key: 'finance', label: 'Budget', trait: 'cost' },
  { key: 'documents', label: 'Documents à examiner', trait: 'document' },
];

/** Catégories d'état d'une liste de vue sans filtre : éléments ouverts (les types sans workflow sont compris). */
export const DEFAULT_VIEW_CARD_CATEGORIES: readonly StateCategory[] = ['todo', 'active'];

/** Nombre d'éléments listés par défaut dans un encart de vue. */
export const DEFAULT_VIEW_CARD_LIMIT = 6;

const hasTrait = (def: MethodDefinition, trait: Trait) => def.objectTypes.some((t) => t.traits.includes(trait));

/** Encarts de modules utiles pour cette méthode (un type porte le trait du module). */
export function moduleCardsFor(def: MethodDefinition): { key: string; label: string; trait: Trait }[] {
  return MODULE_DASHBOARD_CARDS.filter((c) => hasTrait(def, c.trait));
}

/**
 * Composition par défaut, identique au tableau de bord d'une méthode qui n'en compose pas : encarts fixes, encarts des
 * modules utiles insérés avant « À vérifier ». Point de départ de l'éditeur du Studio.
 */
export function defaultDashboard(def: MethodDefinition): DashboardCardDef[] {
  const builtin = (key: DashboardBuiltinCard): DashboardCardDef => ({ kind: 'builtin', key });
  const beforeModules = DASHBOARD_BUILTIN_CARDS.slice(0, DASHBOARD_BUILTIN_CARDS.indexOf('alertes')).map(builtin);
  const afterModules = DASHBOARD_BUILTIN_CARDS.slice(DASHBOARD_BUILTIN_CARDS.indexOf('alertes')).map(builtin);
  return [...beforeModules, ...moduleCardsFor(def).map((c): DashboardCardDef => ({ kind: 'module', key: c.key })), ...afterModules];
}

/** Libellé d'un encart, pour le Studio et la fiche de la méthode. */
export function dashboardCardLabel(def: MethodDefinition, card: DashboardCardDef): string {
  if (card.kind === 'builtin') return BUILTIN_CARD_LABELS[card.key];
  if (card.kind === 'module') return MODULE_DASHBOARD_CARDS.find((c) => c.key === card.key)?.label ?? card.key;
  return card.label ?? def.views.find((v) => v.key === card.view)?.label ?? card.view;
}

/** Contrôles de cohérence du tableau de bord composé (appelés par la validation de la méthode). */
export function checkDashboard(def: MethodDefinition): Issue[] {
  if (!def.dashboard) return [];
  const issues: Issue[] = [];
  const seen = new Set<string>();
  def.dashboard.cards.forEach((card, i) => {
    const path = `dashboard.cards[${i}]`;
    if (card.kind !== 'view') {
      const id = `${card.kind}:${card.key}`;
      if (seen.has(id)) issues.push({ path, message: `Encart en double dans le tableau de bord : « ${dashboardCardLabel(def, card)} ».` });
      seen.add(id);
    }
    if (card.kind === 'module') {
      const known = MODULE_DASHBOARD_CARDS.find((c) => c.key === card.key);
      if (!known) {
        issues.push({ path, message: `Encart de module inconnu : ${card.key} (encarts disponibles : ${MODULE_DASHBOARD_CARDS.map((c) => c.key).join(', ')}).` });
      } else if (!hasTrait(def, known.trait)) {
        issues.push({ path, message: `L’encart « ${known.label} » exige un type d’objet qui porte l’usage « ${known.trait} » : aucun type de la méthode ne le porte.` });
      }
    }
    if (card.kind === 'view' && !def.views.some((v) => v.key === card.view)) {
      issues.push({ path, message: `L’encart de liste cite une vue inconnue : ${card.view}.` });
    }
  });
  return issues;
}
