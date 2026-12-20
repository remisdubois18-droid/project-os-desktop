/**
 * Tableau de bord d'un projet composé par la méthode (UC-08, écart EC-13) : catalogue des encarts (fixes et de
 * modules), composition par défaut, libellés, contrôles de cohérence. Le calcul des encarts reste celui du cockpit
 * (`cockpit.ts`) ; ce module ne décide que de ce qui est affiché, et dans quel ordre.
 */
import type { Issue } from '../contracts/errors';
import type { DashboardBuiltinCard, DashboardCardDef, MethodDefinition, StateCategory, Trait } from '../contracts/method';
import { DASHBOARD_BUILTIN_CARDS } from '../contracts/method';
import { TRAIT_LABELS } from './method-model';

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
 * affichage). `anyMethod` : encart possible pour toute méthode, affiché selon le projet (Documents à examiner : un
 * projet peut avoir des documents sans type « document », EC-21 ; revue NOUVEAU-C-9). Un test vérifie que chaque
 * encart enregistré par un module figure ici.
 *
 * BAO-16 (relance D-264, point 2 bis) : `order` est le rang de l'encart à l'écran (`order` de son `cockpitCards`, même
 * valeur, vérifiée par essai) ; la liste est rangée dans cet ordre. `projectData` : dans un projet, l'encart possible pour
 * toute méthode n'est affiché que si un type porte le trait ou si le module dit que le projet a des données
 * (`moduleData[projectData]`, même condition que l'écran, `features/documents/index.tsx`).
 */
export const MODULE_DASHBOARD_CARDS: readonly { key: string; label: string; trait: Trait; order: number; anyMethod?: boolean; block?: string; projectData?: string }[] = [
  // BAO-7 (D-259) : météo posée par une personne sur un point d'avancement ; tout projet peut en avoir (`anyMethod`).
  { key: 'reports', label: 'Météo du projet', trait: 'milestone', order: 5, anyMethod: true },
  { key: 'risks', label: 'Risques principaux', trait: 'risk', order: 20 },
  { key: 'finance', label: 'Budget', trait: 'cost', order: 30 },
  // BAO-10 (D-259, intégration D-260) : marchés et achats ; utile quand la méthode porte le bloc `modules.procurement`
  // (même condition que l'onglet et l'encart du module, `features/procurement/index.tsx`) ; `block` l'emporte sur le trait.
  { key: 'procurement', label: 'Marchés et achats', trait: 'cost', order: 34, block: 'procurement' },
  { key: 'documents', label: 'Documents à examiner', trait: 'document', order: 40, anyMethod: true, projectData: 'documents' },
];

/**
 * Un élément sans catégorie d'état (type sans workflow) est un élément ouvert : il figure dans une liste de vue sans
 * filtre, et dans une liste filtrée dès qu'un état ouvert (« À faire » ou « En cours ») est retenu (revue NOUVEAU-C-10).
 */
export const OPEN_STATE_CATEGORIES: readonly StateCategory[] = ['todo', 'active'];

/** Nombre d'éléments listés par défaut dans un encart de vue. */
export const DEFAULT_VIEW_CARD_LIMIT = 6;

const hasTrait = (def: MethodDefinition, trait: Trait) => def.objectTypes.some((t) => t.traits.includes(trait));

/**
 * Encarts de modules possibles pour cette méthode : un type porte le trait du module, ou la méthode porte le bloc du
 * module (`block`, qui remplace alors le trait), ou encart pour toute méthode.
 */
export function moduleCardsFor(def: MethodDefinition): { key: string; label: string; trait: Trait; anyMethod?: boolean; block?: string }[] {
  return MODULE_DASHBOARD_CARDS.filter((c) =>
    c.anyMethod || (c.block !== undefined ? (def.modules as Record<string, unknown> | undefined)?.[c.block] !== undefined : hasTrait(def, c.trait)),
  );
}

/**
 * Encarts fixes placés avant ceux des modules (audit du 2026-12-16, C5, UX-N06) : ce qui demande d'agir d'abord (retards,
 * blocages, prochain jalon, décisions attendues), puis l'avancement et ce qui vient.
 */
export const DEFAULT_FIRST_CARDS: readonly DashboardBuiltinCard[] = ['retards', 'blocages', 'prochain-jalon', 'decisions', 'avancement', 'prochaine-action', 'prochaine-reunion'];

/**
 * Audit du 18/12/2026 (chantier D2, PIL-02) : encarts de modules remontés juste après « Décisions attendues », dans le premier écran
 * (« Risques principaux », utile chaque semaine) ; les autres encarts de modules restent après « Prochaine réunion ».
 */
export const DEFAULT_EARLY_MODULE_CARDS: readonly string[] = ['risks'];

/**
 * Composition par défaut, identique au tableau de bord d'une méthode qui n'en compose pas : encarts fixes (« Risques principaux »
 * juste après « Décisions attendues », D2), encarts des autres modules utiles insérés avant « À vérifier ». Point de départ de
 * l'éditeur du Studio.
 */
export function defaultDashboard(def: MethodDefinition): DashboardCardDef[] {
  const builtin = (key: DashboardBuiltinCard): DashboardCardDef => ({ kind: 'builtin', key });
  const mod = (key: string): DashboardCardDef => ({ kind: 'module', key });
  const split = DEFAULT_FIRST_CARDS.indexOf('decisions') + 1;
  const modules = moduleCardsFor(def).map((c) => c.key);
  const early = modules.filter((k) => DEFAULT_EARLY_MODULE_CARDS.includes(k));
  const afterModules = DASHBOARD_BUILTIN_CARDS.slice(DASHBOARD_BUILTIN_CARDS.indexOf('alertes')).map(builtin);
  return [
    ...DEFAULT_FIRST_CARDS.slice(0, split).map(builtin),
    ...early.map(mod),
    ...DEFAULT_FIRST_CARDS.slice(split).map(builtin),
    ...modules.filter((k) => !early.includes(k)).map(mod),
    ...afterModules,
  ];
}

/**
 * Composition par défaut du tableau de bord d'un **projet** (BAO-16, relance D-264, point 2 bis) : **seule règle**, appelée
 * par l'écran (`CockpitView.tsx`) et par l'export (`dashboardExportPlan`). Encarts fixes, encarts des modules utiles dans
 * l'ordre de leur rang, puis « À vérifier », « Propositions à valider », « Dernières modifications ». Un encart à
 * `projectData` (Documents à examiner) n'y est que si un type de la méthode porte son trait ou si `moduleData` le dit.
 */
export function projectDefaultDashboard(def: MethodDefinition, moduleData: Readonly<Record<string, boolean>>): DashboardCardDef[] {
  return defaultDashboard(def).filter((c) => {
    if (c.kind !== 'module') return true;
    const known = MODULE_DASHBOARD_CARDS.find((m) => m.key === c.key);
    return !known?.projectData || hasTrait(def, known.trait) || moduleData[known.projectData] === true;
  });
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
      } else if (known.block !== undefined) {
        if ((def.modules as Record<string, unknown> | undefined)?.[known.block] === undefined) {
          issues.push({ path, message: `L’encart « ${known.label} » exige le réglage « ${known.label} » de la méthode (bloc \`modules.${known.block}\`) : la méthode ne le porte pas.` });
        }
      } else if (!known.anyMethod && !hasTrait(def, known.trait)) {
        issues.push({ path, message: `L’encart « ${known.label} » exige un type d’élément qui porte l’usage « ${TRAIT_LABELS[known.trait]} » : aucun type de la méthode ne le porte.` });
      }
    }
    if (card.kind === 'view' && !def.views.some((v) => v.key === card.view)) {
      issues.push({ path, message: `L’encart de liste cite une vue inconnue : ${card.view}.` });
    }
  });
  return issues;
}
