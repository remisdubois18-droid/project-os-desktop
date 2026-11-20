/**
 * ONGLETS-PLUS, étape 2 (D-260) — règle de place de la barre d'onglets du projet, pure et sans DOM.
 *
 * Elle **reçoit** les familles rangées par `projectNavGroups` (une seule règle de rangement) et les largeurs mesurées ;
 * elle rend les onglets gardés dans la barre (par famille, dans l'ordre des familles) et ceux rangés dans « Plus ».
 *
 * Réponses du propriétaire (2026-11-20) appliquées :
 * - Q3, ordre de priorité : (1) l'onglet ouvert ; (2) « Tableau de bord » ; (3) les vues de travail (famille Travail :
 *   Liste, Kanban…) ; (4) « Réunions » ; (5) « Documents » ; (6) « Fiche projet » ; (7) « Étapes et jalons » ;
 *   (8) « Historique » ; (9) le reste dans l'ordre d'affichage — « tant que ça tient sur la ligne ».
 * - Q2, trait à la place des intitulés : si, avec les intitulés, un onglet reste dehors, le calcul est refait avec un
 *   trait pour **toutes** les familles (pas de mélange).
 *
 * Choix écrit dans la fiche : la règle est gloutonne et **s'arrête au premier onglet qui ne tient pas** (elle ne le saute
 * pas) ; aucun onglet moins prioritaire n'est visible quand un plus prioritaire est rangé.
 */

export interface OngletRegle {
  key: string;
  label: string;
}

export interface FamilleRegle {
  key: string;
  label: string;
  tabs: readonly OngletRegle[];
}

export interface MesuresBarre {
  /** Largeur de chaque onglet (écart de la liste compris), par clé. */
  onglets: Readonly<Record<string, number>>;
  /** Largeur de l'intitulé de chaque famille, sans séparateur, par clé de famille. */
  intitules: Readonly<Record<string, number>>;
  /** Séparateur ajouté devant l'intitulé d'une famille qui n'est pas la première visible. */
  separateur: number;
  /** Largeur d'un trait (mode « trait ») : il sépare deux familles visibles ; la première n'en porte pas. */
  trait: number;
  /** Place réservée au bouton « Plus » dès qu'un onglet reste dehors. */
  plus: number;
  /** Place disponible sur la ligne. */
  place: number;
}

export type EnteteFamille = 'intitule' | 'trait';

export interface FamilleBarre {
  key: string;
  label: string;
  entete: EnteteFamille;
  tabs: OngletRegle[];
}

export interface OngletRange {
  familleKey: string;
  familleLabel: string;
  tab: OngletRegle;
}

export interface RangementBarre {
  entete: EnteteFamille;
  /** Familles ayant au moins un onglet visible, dans l'ordre des familles ; onglets dans leur ordre d'affichage. */
  barre: FamilleBarre[];
  /** Onglets rangés dans « Plus », dans l'ordre des familles puis d'affichage ; vide quand tout tient. */
  plus: OngletRange[];
}

/** Clés de l'écran du projet nommées par la réponse Q3 après les vues de travail, dans l'ordre. */
const RANG_TABLEAU = 'cockpit';
const RANGS_NOMMES = ['tab:meetings', 'tab:documents', 'sheet', 'phases', 'history'] as const;

/**
 * Onglets dans l'ordre de priorité (Q3). « Vues de travail » : les onglets de la famille Travail, dans leur ordre ;
 * « Réunions » et « Documents » : les onglets des modules du même nom (clés `tab:meetings`, `tab:documents`).
 */
export function ordrePriorite(groupes: readonly FamilleRegle[], actif: string): string[] {
  const affichage = groupes.flatMap((g) => g.tabs.map((t) => t.key));
  const ordre: string[] = [];
  const ajouter = (k: string) => {
    if (affichage.includes(k) && !ordre.includes(k)) ordre.push(k);
  };
  ajouter(actif);
  ajouter(RANG_TABLEAU);
  for (const g of groupes) if (g.key === 'travail') for (const t of g.tabs) ajouter(t.key);
  for (const k of RANGS_NOMMES) ajouter(k);
  for (const k of affichage) ajouter(k);
  return ordre;
}

/** Coût d'un ensemble d'onglets visibles avec l'en-tête donné. */
function cout(groupes: readonly FamilleRegle[], visibles: ReadonlySet<string>, entete: EnteteFamille, m: MesuresBarre): number {
  let total = 0;
  let familles = 0;
  for (const g of groupes) {
    const gardes = g.tabs.filter((t) => visibles.has(t.key));
    if (gardes.length === 0) continue;
    familles += 1;
    for (const t of gardes) total += m.onglets[t.key] ?? 0;
    if (entete === 'intitule') total += (m.intitules[g.key] ?? 0) + (familles > 1 ? m.separateur : 0);
    else if (familles > 1) total += m.trait;
  }
  return total;
}

function essayer(groupes: readonly FamilleRegle[], ordre: readonly string[], entete: EnteteFamille, m: MesuresBarre): Set<string> {
  const tous = new Set(ordre);
  if (cout(groupes, tous, entete, m) <= m.place) return tous;
  // Un onglet au moins reste dehors : la place de « Plus » est réservée. L'onglet ouvert est toujours gardé.
  const visibles = new Set<string>();
  for (const k of ordre) {
    visibles.add(k);
    if (visibles.size > 1 && cout(groupes, visibles, entete, m) + m.plus > m.place) {
      visibles.delete(k);
      break; // s'arrête au premier onglet qui ne tient pas
    }
  }
  return visibles;
}

function rendre(groupes: readonly FamilleRegle[], visibles: ReadonlySet<string>, entete: EnteteFamille): RangementBarre {
  const barre: FamilleBarre[] = [];
  const plus: OngletRange[] = [];
  for (const g of groupes) {
    const gardes = g.tabs.filter((t) => visibles.has(t.key));
    if (gardes.length > 0) barre.push({ key: g.key, label: g.label, entete, tabs: [...gardes] });
    for (const t of g.tabs) if (!visibles.has(t.key)) plus.push({ familleKey: g.key, familleLabel: g.label, tab: t });
  }
  return { entete, barre, plus };
}

/**
 * Range les onglets : intitulés d'abord ; si un onglet reste dehors, trait pour toutes les familles. Les familles vides
 * sont ignorées ; un `actif` absent des groupes est sans effet (aucun onglet n'est inventé).
 */
export function rangerBarre(groupes: readonly FamilleRegle[], actif: string, mesures: MesuresBarre): RangementBarre {
  const ordre = ordrePriorite(groupes, actif);
  const avecIntitules = essayer(groupes, ordre, 'intitule', mesures);
  if (avecIntitules.size === ordre.length) return rendre(groupes, avecIntitules, 'intitule');
  return rendre(groupes, essayer(groupes, ordre, 'trait', mesures), 'trait');
}

/** Rendu sans mesure (rendu statique, premier rendu) : tous les onglets dans la barre, intitulés, aucun « Plus ». */
export function sansMesure(groupes: readonly FamilleRegle[]): RangementBarre {
  return rendre(groupes, new Set(groupes.flatMap((g) => g.tabs.map((t) => t.key))), 'intitule');
}
