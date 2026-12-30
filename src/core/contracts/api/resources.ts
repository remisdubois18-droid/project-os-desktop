/**
 * CONTRAT DE MODULE « resources » — responsable : chantier BAO-5 (ressources : taux, affectations multiples, coût prévu ; UC-18).
 * Les méthodes de ce module sont préfixées par `resources.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un **taux** et une **affectation** visent une personne de la liste des personnes (`people.*`), par son identifiant ; les éléments
 *   gardent le nom saisi dans leur champ « personne », rien n'y est réécrit ;
 * - **taux** : un par personne, saisi avec sa devise et son unité de charge (« 450 € par j »), valable pour tous les projets ; il
 *   peut changer à des dates données (D-1335, `later`), chaque travail prenant le taux de son jour ; appliqué à un projet seulement si l'unité de charge de sa méthode et la devise de son budget sont les mêmes, jamais
 *   converti ; deux taux après une fusion : aucun n'est appliqué tant qu'un seul n'est pas choisi (`resources.setRate` le choisit) ;
 * - **affectation** : part (%) de la charge d'un élément donnée à une personne ; total au plus 100 % ; le reste reste sur la personne
 *   du champ « personne » de l'élément, sinon « sans ressource » ; la charge du projet (`finance.workload`) compte par part ;
 * - **données personnelles** : le taux d'une personne et **tout coût** (un coût divisé par une charge donne un taux) ne vont qu'à
 *   l'écran du poste : jamais à une IA, ni dans le journal, ni dans le fichier d'un projet ;
 * - **journal** : l'événement d'un taux dit qui l'a changé et pour qui, jamais le montant ; l'événement d'une affectation dit les
 *   parts, jamais un taux ni un coût ;
 * - **capacité** (D-328, audit US-012) : une seule par personne, par unité de charge et par période (« 4 j par semaine »), saisie ici
 *   et lue telle quelle par l'onglet « Charge » de chaque projet et par la charge du portefeuille ; jamais convertie ; une capacité
 *   saisie dans une autre unité ou pour une autre période ne s'applique pas ;
 * - **équipe** (D-539) : les affectations partent avec un projet partagé, la capacité avec la fiche de la personne ; les taux
 *   d'un projet partagé partent fermés, pour ses seuls responsables (D-544), la liste d'ici jamais. Rien de tout cela n'entre dans le fichier d'un projet.
 */
import { z } from 'zod';
import { WORKLOAD_PERIODS } from './finance';
import { ASSIGNMENT_PARTS_MAX, CAPACITY_MAX, RATE_AMOUNT_MAX, RATE_CURRENCY_MAX, RATE_STEPS_MAX, RATE_UNIT_MAX, type RateStep } from '../../resources';
import type { ResourceCost } from '../../resources/cost';
import { idSchema, noParams, type ModuleApi } from './common';

/** Taux enregistré. */
export interface RateEntry {
  /** Personne sous laquelle le taux est enregistré : la personne elle-même, ou une personne absorbée par une fusion. */
  sourcePersonId: string;
  amount: number;
  currency: string;
  unit: string;
  /** Changements datés, dans l'ordre des dates ; vide : le même taux depuis le début. */
  later: RateStep[];
  updatedAt: string;
  updatedBy: string;
}

/** D-1336 : temps déjà notés dont le coût changerait, par unité et devise : leur quantité, et leur coût avant et après. */
export interface RateEffect {
  unit: string;
  currency: string;
  quantity: number;
  before: number;
  after: number;
}

/** Taux d'une personne de la liste : un seul en usage normal ; plusieurs après une fusion (`conflict`), aucun n'est alors appliqué. */
export interface PersonRate {
  personId: string;
  entries: RateEntry[];
  conflict: boolean;
}

/** Part d'un élément. `personId: null` : personne retirée de la liste (la part reste comptée, sans personne ni coût). */
export interface AssignmentPart {
  personId: string | null;
  name: string | null;
  percent: number;
}

/** Élément d'un type qui porte une charge, avec ses affectations. */
export interface ResourceItem {
  itemId: string;
  ref: string;
  title: string;
  /** Charge saisie ; `null` : aucune. */
  load: number | null;
  /** Valeur du champ « personne » de l'élément (le reste lui revient) ; `null` : vide. */
  person: string | null;
  done: boolean;
  parts: AssignmentPart[];
  /** 100 % − total des parts. */
  rest: number;
}

/**
 * Charge prévue d'une personne dans un projet : la même que celle du coût prévu et de l'onglet
 * « Charge » (parts et restes, charge de chaque part arrondie au centième, éléments terminés comptés si la méthode le demande, autre
 * écriture rattachée à sa personne), sans coût ni taux. `personId: null` avec un nom : nom écrit sur un élément, hors de la liste des personnes ; sans nom : charge sans
 * ressource (non attribuée, ou part d'une personne retirée de la liste).
 */
export interface PersonLoad {
  personId: string | null;
  name: string | null;
  load: number;
}

export interface ProjectResources {
  /** Faux : la méthode du projet ne configure pas la charge (rien à affecter). */
  configured: boolean;
  /** Unité de charge de la méthode et devise du budget : celles qu'un taux doit porter pour être appliqué à ce projet. */
  unit: string;
  currency: string;
  /** Éléments des types qui portent une charge (ni supprimés, ni annulés). */
  items: ResourceItem[];
  /** Personnes de la liste, triées par nom : celles qu'on peut affecter. */
  people: { personId: string; name: string }[];
  /**
   * Charge prévue par personne, calculée par le serveur (l'écran ne calcule rien) : personnes de la liste triées
   * par nom, puis noms hors liste, puis la charge sans ressource. Aucun coût.
   */
  loads: PersonLoad[];
  /** Taux des personnes de la liste qui en ont un. */
  rates: PersonRate[];
  /** Coût prévu (par personne, par élément, total) ; `null` : la méthode ne configure pas la charge. */
  cost: ResourceCost | null;
  /** D-544 : projet partagé dont la personne n'est pas responsable ; `rates` est vide et le coût ne compte rien, ce n'est pas un coût de 0. */
  ratesHidden?: true;
}

/** Affectation d'une personne sur un élément d'un projet. */
export interface PersonAssignment {
  itemId: string;
  ref: string;
  title: string;
  percent: number;
  /** Charge de la part ; `null` : l'élément n'a pas de charge saisie. */
  load: number | null;
}

/** Ce qu'une personne porte dans un projet. */
export interface PersonProject {
  projectId: string;
  name: string;
  unit: string;
  currency: string;
  /** Affectations de la personne. */
  assignments: PersonAssignment[];
  /** Charge prévue de la personne dans le projet (parts et restes). */
  load: number;
  /** Coût prévu de cette charge, charge sans taux appliqué, et taux non appliqué dit. */
  cost: { cost: number; unratedLoad: number; rateNote: string | null; hidden?: true };
}

/** Capacité d'une personne de la liste (D-328) : la seule, lue par les projets et le portefeuille. */
export interface PersonCapacity {
  personId: string;
  /** Nom d'aujourd'hui de la personne. */
  name: string;
  unit: string;
  period: (typeof WORKLOAD_PERIODS)[number];
  capacity: number;
  updatedAt: string;
  updatedBy: string;
}

/** Fiche ressource : ce que le module sait d'une personne de la liste. Ni classement, ni note, ni comparaison entre personnes. */
export interface ResourceCard {
  person: { id: string; name: string; aliases: string[] };
  /** Taux de la personne (`entries` vide : aucun). */
  rate: PersonRate;
  /** D-544 : ce taux est celui du projet partagé demandé, commun à ses responsables ; `hidden` : la personne n'en est pas responsable. Absent : la liste d'ici. */
  rateScope?: 'project' | 'hidden';
  /** Capacités de la personne (une par unité et par période), triées par unité puis période. */
  capacities: PersonCapacity[];
  /** Projets où la personne a une charge prévue ou une affectation, triés par nom. */
  projects: PersonProject[];
}

/**
 * D-278, D-539 : travail prévu d'un membre de l'équipe qui n'a pas accès au projet. Ses heures faites restent à son nom ; ce qui lui restait à faire
 * attend que quelqu'un le reprenne.
 */
export interface LeftoverWork {
  personId: string;
  name: string;
  /** Éléments ouverts où cette personne a une part, et ceux dont elle est responsable. */
  assignments: number;
  items: number;
}

const part = z.strictObject({
  personId: idSchema,
  percent: z.number().gt(0, 'Une part est supérieure à 0 %.').max(100, 'Une part ne dépasse pas 100 %.'),
});

const rateValue = {
  currency: z.string().trim().min(1, 'La devise du taux est obligatoire.').max(RATE_CURRENCY_MAX),
  unit: z.string().trim().min(1, 'L’unité de charge du taux est obligatoire.').max(RATE_UNIT_MAX),
};
const rateAmount = z.number().min(0, 'Un taux est positif ou nul.').max(RATE_AMOUNT_MAX, 'Ce montant dépasse la borne d’un taux.');
const wantedRate = z.strictObject({
  personId: idSchema,
  /** Taux du début ; `null` : aucun taux, ni daté ni autre. */
  amount: rateAmount.nullable(),
  ...rateValue,
  /** Changements datés, en valeurs absolues (`stepsFit` les borne, avec une phrase claire) : la liste remplace celle d'avant (absente : aucun). */
  later: z.array(z.strictObject({ from: z.string().max(10), amount: rateAmount, ...rateValue })).max(10 * RATE_STEPS_MAX).optional(),
  /** Projet d'où le taux est saisi. Partagé avec l'équipe : c'est le taux de ce projet, réservé à ses responsables (D-544). */
  projectId: idSchema.optional(),
});

export const resourcesParams = {
  /** Ressources d'un projet : éléments affectables, affectations, personnes, taux et coût prévu. `cancelled` : `items` a aussi les éléments annulés, dont le partage est gardé (D-1230). */
  'resources.project': z.strictObject({ projectId: idSchema, cancelled: z.literal(true).optional() }),
  /** Fiche ressource d'une personne de la liste, avec son taux et ses coûts. */
  'resources.person': z.strictObject({ personId: idSchema, projectId: idSchema.optional() }),
  /**
   * Enregistre le taux d'une personne de la liste (`amount: null` le retire). Il remplace tout taux de la personne : après une
   * fusion qui en laisse deux, c'est ainsi qu'un seul est choisi. Journal : qui, pour qui, jamais le montant.
   */
  'resources.setRate': wantedRate,
  /** D-1336 : ce que ce taux changerait au coût des temps déjà notés, sans rien écrire ; vide : rien. */
  'resources.rateEffect': wantedRate,
  /**
   * Affectations d'un élément, en valeurs absolues : la liste remplace les parts de l'élément (vide : plus aucune affectation).
   * Refusée en entier, sans rien écrire : total au-delà de 100 %, personne absente de la liste, élément d'un type sans charge,
   * projet clos, archivé, supprimé ou prêté.
   */
  'resources.assign': z.strictObject({ projectId: idSchema, itemId: idSchema, parts: z.array(part).max(ASSIGNMENT_PARTS_MAX) }),
  /** D-278 : travail prévu laissé par des membres de l'équipe sans accès au projet ; vide pour un projet non partagé. */
  'resources.leftovers': z.strictObject({ projectId: idSchema }),
  /**
   * D-278 : une personne reprend ce travail, en un seul geste : les parts et la responsabilité des éléments ouverts passent de `from` à `to`. Les éléments
   * terminés ou annulés et les temps passés ne changent pas.
   */
  'resources.takeOver': z.strictObject({ projectId: idSchema, from: idSchema, to: idSchema }),
  /** D-328 : capacités de toutes les personnes de la liste, triées par nom, unité et période. */
  'resources.capacities': noParams,
  /**
   * D-328 : saisit (ou retire avec `null`) la capacité d'une personne de la liste, dans une unité de charge et par période. La même valeur
   * vaut pour tous les projets et pour le portefeuille. Même valeur que l'existante : rien n'est inscrit au journal.
   */
  'resources.setCapacity': z.strictObject({
    personId: idSchema,
    unit: z.string().trim().min(1, 'Unité obligatoire.').max(RATE_UNIT_MAX),
    period: z.enum(WORKLOAD_PERIODS),
    capacity: z.number().finite().min(0, 'La capacité ne peut pas être négative.').max(CAPACITY_MAX).nullable(),
  }),
};

export interface ResourcesResults {
  'resources.project': ProjectResources;
  'resources.person': ResourceCard;
  'resources.setRate': PersonRate;
  'resources.rateEffect': RateEffect[];
  'resources.assign': ResourceItem;
  'resources.leftovers': LeftoverWork[];
  'resources.takeOver': LeftoverWork[];
  'resources.capacities': PersonCapacity[];
  'resources.setCapacity': PersonCapacity[];
}

export type ResourcesApi = ModuleApi<typeof resourcesParams, ResourcesResults>;
