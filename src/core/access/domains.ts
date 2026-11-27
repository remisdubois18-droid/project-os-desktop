/**
 * Sujets de la grille fine des droits (G0 ; D-274 (1) du propriétaire : « Aucun / Voir / Modifier / Valider, sujet par
 * sujet »). Les clés, les bornes et le format sont au contrat (`src/core/contracts/api/access.ts`) ; ce fichier dit ce que
 * chaque sujet **veut dire** : son libellé, les types d'éléments qui lui sont rattachés, ce que « Valider » y ajoute. La
 * place de chaque méthode du catalogue (une seule ligne, un seul niveau) s'y ajoute à la tranche G1a, avec son instantané.
 * Logique pure : aucune dépendance au backend ni à l'interface.
 */
import type { AccessGridLineKey, AccessLevel } from '../contracts/api/access';
import { ACCESS_GRID_LINES } from '../contracts/api/access';
import type { Trait } from '../contracts/method';

/** Mots montrés à l'écran pour les quatre niveaux (ceux de la décision D-274 (1)). */
export const ACCESS_LEVEL_LABELS: Readonly<Record<AccessLevel, string>> = { none: 'Aucun', view: 'Voir', edit: 'Modifier', validate: 'Valider' };

export interface GridLineDomain {
  label: string;
  /** Ce que le sujet recouvre, en une phrase montrée sous le libellé. */
  summary: string;
  /** Trait des types d'éléments rattachés à cette ligne par la méthode du projet ; absent : ligne sans type d'élément propre. */
  trait?: Trait;
  /** Ce que « Valider » ajoute à « Modifier » sur cette ligne ; absent : la ligne s'arrête plus bas. */
  validates?: string;
}

export const GRID_LINE_DOMAINS: Readonly<Record<AccessGridLineKey, GridLineDomain>> = {
  projet: { label: 'Fiche et pilotage du projet', summary: 'La fiche du projet, sa météo et ses points d’avancement, ses communications, ses analyses, ses sondages, les réglages de son tableau.' },
  phases: { label: 'Étapes, jalons et références', summary: 'Les étapes, les jalons et les références du projet.', trait: 'milestone', validates: 'décider un jalon, prendre une référence, clôturer ou rouvrir le projet' },
  actions: { label: 'Actions et tâches', summary: 'Les actions et les tâches, leurs cartes, commentaires, listes à cocher et pièces jointes.', trait: 'action', validates: 'accepter ou rejeter une proposition' },
  decisions: { label: 'Décisions', summary: 'Le registre des décisions.', trait: 'decision', validates: 'accepter ou rejeter une proposition' },
  risques: { label: 'Risques', summary: 'Le registre des risques.', trait: 'risk', validates: 'accepter ou rejeter une proposition' },
  changements: { label: 'Demandes de changement', summary: 'Les demandes de changement.', trait: 'change', validates: 'accepter ou rejeter une proposition' },
  livrables: { label: 'Livrables', summary: 'Les livrables et leur recette.', trait: 'deliverable', validates: 'accepter ou rejeter une proposition' },
  budget: { label: 'Budget et achats', summary: 'Les lignes du budget, les achats, les totaux et leur export.', trait: 'cost', validates: 'accepter ou rejeter une proposition' },
  temps: { label: 'Temps passés et charge', summary: 'Les temps saisis par l’équipe, les affectations, la charge et les capacités.', validates: 'viser ou refuser les temps d’une autre personne, régler la validation des temps' },
  reunions: { label: 'Réunions', summary: 'Les réunions, leur ordre du jour et leurs comptes rendus.', trait: 'meeting', validates: 'publier un compte rendu, accepter ou rejeter une proposition de réunion' },
  enregistrements: { label: 'Enregistrements et transcriptions', summary: 'Les enregistrements des réunions et leurs transcriptions ; ne dépasse jamais le niveau des réunions.' },
  documents: { label: 'Documents', summary: 'Les documents du projet, leurs versions et leurs exports.', trait: 'document', validates: 'accepter ou rejeter une proposition' },
  autres: { label: 'Autres éléments', summary: 'Les éléments dont le type ne relève d’aucun autre sujet.', validates: 'accepter ou rejeter une proposition' },
  historique: { label: 'Historique', summary: 'L’historique du projet, réduit à ce que le compte lit.' },
  import: { label: 'Importer et connecteurs', summary: 'Les imports de fichiers et les connexions du projet.' },
  ia: { label: 'Utilisation de l’IA', summary: 'Les demandes à un assistant sur ce projet.' },
};

/**
 * Un type, une ligne : la première ligne de cet ordre dont le type porte le trait ; sinon « Autres éléments ». L'ordre est
 * celui de la conception validée en octobre (réunions, documents, décisions, actions, risques, budget), complété par les
 * traits apparus depuis.
 */
export const GRID_ELEMENT_LINE_ORDER = ['reunions', 'documents', 'decisions', 'actions', 'risques', 'budget', 'changements', 'livrables', 'phases'] as const satisfies readonly AccessGridLineKey[];

/** Ligne de la grille d'un type d'élément, d'après ses traits. */
export function gridLineOfTraits(traits: readonly string[]): AccessGridLineKey {
  for (const key of GRID_ELEMENT_LINE_ORDER) {
    const trait = GRID_LINE_DOMAINS[key].trait;
    if (trait && traits.includes(trait)) return key;
  }
  return 'autres';
}

/** Lignes dans l'ordre d'affichage, avec leurs bornes et leur sens. */
export const GRID_LINES = ACCESS_GRID_LINES.map((line) => ({ ...line, ...GRID_LINE_DOMAINS[line.key] }));
