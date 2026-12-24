/**
 * Classes de données que la personne peut laisser partir vers un service d'IA (UC-41, tranche T15 ; décision D3 du
 * propriétaire : « par défaut, le minimum ; textes longs, personnes et montants seulement s'ils sont cochés » ; Q-AP-2 :
 * le réglage est celui de l'espace). Données et fonctions pures, sans base ni réseau.
 *
 * - Trois classes à **clé stable** (jamais réutilisée), **décochées par défaut** : `project.long-text`,
 *   `project.people`, `project.amounts`. Le minimum (nom et étape du projet ; référence, type, titre, état, étape et
 *   dates des éléments) n'en dépend pas.
 * - **Refus par défaut** : une valeur enregistrée illisible, ou une liste qui contient une clé inconnue de cette
 *   version, ne donne **aucune** classe, pas même les clés connues de la liste (`readClasses`). Un réglage absent vaut
 *   le plus strict.
 * - **Accord par classe et par connexion** (D6 : « une donnée ajoutée demande un nouvel accord ») : une classe cochée
 *   ne part vers une connexion que si un accord donné pour cette connexion la nomme, pour la même destination et sous
 *   le même accord général de la connexion (`classAccordCovers`). Fonction pure, appelée avant toute lecture de donnée
 *   et relue après la réponse.
 *
 * Portée : l'assistant « Projet — questions et point » lit des champs d'éléments ; « Tous les projets » (D-354) n'en
 * reprend que les textes longs (extraits trouvés) et les montants ; les autres assistants ne sont pas concernés par ces
 * classes (leur accord décrit ce qu'ils envoient).
 *
 * Ce que chaque classe joint et les mots qui le disent sont écrits **une seule fois**, ici (`LONG_TEXT_PARTS`,
 * `PEOPLE_PARTS`, `AMOUNT_PARTS`). Changer ce qu'une classe déjà accordée joint demande de redemander son accord (D6) :
 * une migration retire la classe des accords enregistrés (`providers.0012`).
 */
import { PosError } from '../contracts/errors';
import { SEARCH_SNIPPET_MAX } from '../domain/search-text';

/** Clés des classes, dans l'ordre d'affichage. */
export const DATA_CLASS_KEYS = ['project.long-text', 'project.people', 'project.amounts'] as const;
export type DataClassKey = (typeof DATA_CLASS_KEYS)[number];

export interface DataClassDefinition {
  key: DataClassKey;
  /** Libellé court (écran, aperçu). */
  label: string;
  /** Nom en minuscules pour une phrase (« textes longs »). */
  noun: string;
  /** Tout ce que la classe joint, composé des mentions ci-dessous ; mêmes mots au réglage et dans l'accord. */
  sent: string;
  /** Texte du réglage : ce que la classe joint, puis ce qu'elle ne change pas. */
  description: string;
}

/** Taille maximale d'un texte long envoyé, par champ (caractères ; hypothèse à mesurer, comme les bornes du contexte). */
export const LONG_TEXT_MAX = 1500;
/** Taille maximale d'un extrait trouvé par « Tous les projets » : celle d'un extrait de la recherche (caractères). */
export const EXTRACT_MAX = SEARCH_SNIPPET_MAX;
/** Taille maximale d'un nom de personne envoyé (caractères). */
export const PERSON_MAX = 120;

/**
 * Ce que chaque classe joint et **les mots qui le disent**, au même endroit. Les contextes (`contexts/classes.ts`,
 * `contexts/portfolio.ts`) ne joignent que ce qu'ils lisent dans ces tables, et les textes montrés (réglage, accord) en sont
 * composés : joindre une donnée de plus demande d'écrire ici sa mention. L'essai `assistant-donnees-annoncees` le relit.
 */
export const LONG_TEXT_PARTS = {
  /** Champs `longtext` d'un élément (assistant « Projet »). */
  field: 'le contenu des champs de texte long des éléments envoyés',
  /** Extraits trouvés (« Tous les projets »), par champ de la recherche. */
  extract: { description: 'd’un texte long', note: 'des notes d’une réunion' },
} as const;
export const PEOPLE_PARTS = { field: 'les noms saisis dans les champs « personne » des éléments envoyés' } as const;
export const AMOUNT_PARTS = {
  /** Champs que le bloc `modules.finance` désigne pour une ligne de budget. */
  budget: {
    plannedField: 'prévu',
    committedField: 'commandé',
    actualField: 'payé',
    forecastField: 'coût final estimé',
    quoteAmountField: 'devis',
    overrunCostField: 'coût du dépassement',
    unitPriceField: 'prix unitaire',
    plannedSplitField: 'prévu par année',
  },
  /** Virement entre deux lignes de budget. */
  transfer: { amountField: 'son montant' },
  /** Champs que le bloc `modules.risks` désigne pour un risque. */
  risk: { costField: 'coût ou gain s’il arrive', residualCostField: 'coût ou gain après traitement', treatmentCostField: 'coût du traitement' },
  /** Totaux d'un projet (« Tous les projets »). */
  project: { planned: 'prévu', committed: 'commandé', actual: 'payé' },
} as const;

/** « a, b et c ». */
const listed = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`);
const spaced = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00A0');

const LONG_TEXT_SENT =
  `${LONG_TEXT_PARTS.field} (description, plan de traitement…), coupé à ${spaced(LONG_TEXT_MAX)} caractères par champ. ` +
  `Avec « Tous les projets », ce sont des extraits de ${EXTRACT_MAX} caractères au plus ${Object.values(LONG_TEXT_PARTS.extract).join(' ou ')}`;
const PEOPLE_SENT = `${PEOPLE_PARTS.field} (responsable, demandeur…)`;
const AMOUNTS_SENT =
  `les montants des lignes de budget : ${listed(Object.values(AMOUNT_PARTS.budget))}. ` +
  `Pour un virement entre deux lignes : ${listed(Object.values(AMOUNT_PARTS.transfer))}. ` +
  `Pour un risque : ${listed(Object.values(AMOUNT_PARTS.risk))}. ` +
  `Avec « Tous les projets », ce sont seulement les totaux de chaque projet : ${listed(Object.values(AMOUNT_PARTS.project))}`;

export const DATA_CLASSES: readonly DataClassDefinition[] = [
  { key: 'project.long-text', label: 'Textes longs', noun: 'textes longs', sent: LONG_TEXT_SENT, description: LONG_TEXT_SENT },
  {
    key: 'project.people',
    label: 'Personnes',
    noun: 'personnes',
    sent: PEOPLE_SENT,
    description: `${PEOPLE_SENT}. Décochée, cette case ne retire que ces champs. Un nom écrit dans le titre d’un élément part toujours : le titre fait partie du minimum. Un nom écrit dans un texte long part si « Textes longs » est coché`,
  },
  { key: 'project.amounts', label: 'Montants', noun: 'montants', sent: AMOUNTS_SENT, description: `${AMOUNTS_SENT}. Aucun autre champ de nombre ne part` },
];

const KNOWN = new Set<string>(DATA_CLASS_KEYS);

export function dataClass(key: DataClassKey): DataClassDefinition {
  return DATA_CLASSES.find((c) => c.key === key)!;
}

/** Noms des classes pour une phrase, dans l'ordre fixe : « textes longs, personnes ». */
export function classNouns(keys: readonly DataClassKey[]): string {
  return DATA_CLASS_KEYS.filter((k) => keys.includes(k))
    .map((k) => dataClass(k).noun)
    .join(', ');
}

/**
 * Classes demandées par un appel, dans l'ordre fixe et sans doublon. Une clé inconnue de cette version est **refusée**
 * (`VALIDATION`) : on n'enregistre jamais un choix qu'on ne sait pas appliquer.
 */
export function normalizeClasses(input: readonly string[]): DataClassKey[] {
  const unknown = input.filter((k) => !KNOWN.has(k));
  if (unknown.length) throw new PosError('VALIDATION', `Classe de données inconnue de cette version : ${unknown.join(', ')}.`, unknown.map((k) => ({ path: 'classes', message: `Classe inconnue : ${k}` })));
  return DATA_CLASS_KEYS.filter((k) => input.includes(k));
}

/**
 * Classes lues d'une valeur enregistrée (JSON d'une liste de clés). **Refus par défaut**, « inconnu vaut le plus
 * strict » : texte illisible, forme inattendue, ou liste qui contient **une seule** clé inconnue de cette version → la
 * valeur entière ne donne **aucune** classe (les clés connues de la même liste ne sont pas gardées : on ne sait pas ce
 * que la clé inconnue restreignait ou ajoutait). Un doublon de clé connue est toléré.
 */
export function readClasses(stored: unknown): DataClassKey[] {
  let value: unknown = stored;
  if (typeof stored === 'string') {
    try {
      value = JSON.parse(stored);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value) || !value.every((x) => typeof x === 'string' && KNOWN.has(x))) return [];
  return DATA_CLASS_KEYS.filter((k) => (value as string[]).includes(k));
}

/** Vrai si les deux listes nomment les mêmes classes. */
export function sameClasses(a: readonly DataClassKey[], b: readonly DataClassKey[]): boolean {
  return DATA_CLASS_KEYS.every((k) => a.includes(k) === b.includes(k));
}

/** Accord par classe enregistré pour une connexion. */
export interface ClassAccord {
  classes: readonly DataClassKey[];
  /** Destination pour laquelle l'accord a été donné. */
  destination: string;
  /** Date de l'accord général de la connexion sous lequel cet accord a été donné. */
  configConsentAt: string;
}

/** Connexion telle que l'accord par classe la regarde. */
export interface ClassAccordConnection {
  destination: string;
  /** Date de l'accord général actuel de la connexion ; `null` sans accord. */
  consentAt: string | null;
}

/**
 * Classes, parmi `wanted`, que l'accord de cette connexion ne couvre **pas**. Tout est manquant sans accord par classe,
 * sans accord général, si la destination a changé, ou si l'accord général a été retiré ou renouvelé depuis (l'accord par
 * classe est alors à redonner).
 */
export function classAccordMissing(accord: ClassAccord | null | undefined, conn: ClassAccordConnection, wanted: readonly DataClassKey[]): DataClassKey[] {
  const order = DATA_CLASS_KEYS.filter((k) => wanted.includes(k));
  if (!accord || conn.consentAt === null || accord.destination !== conn.destination || accord.configConsentAt !== conn.consentAt) return order;
  return order.filter((k) => !accord.classes.includes(k));
}

export function classAccordCovers(accord: ClassAccord | null | undefined, conn: ClassAccordConnection, wanted: readonly DataClassKey[]): boolean {
  return classAccordMissing(accord, conn, wanted).length === 0;
}

/** Début fixe du refus d'un envoi dont une classe cochée n'a pas l'accord de la connexion. */
export const CLASS_ACCORD_NOT_COVERED = 'L’accord donné pour cette connexion ne couvre pas les données cochées dans le réglage : rien n’a été envoyé.';
/** Fin fixe : ce que la personne peut faire. */
export const CLASS_ACCORD_HOW = 'Donnez cet accord dans « Services d’IA », « Données envoyées à l’IA ».';

/** Refus (`VALIDATION`, raison `consent`) si une classe voulue n'est pas couverte ; ne lit rien et n'envoie rien. */
export function checkClassAccord(accord: ClassAccord | null | undefined, conn: ClassAccordConnection, wanted: readonly DataClassKey[]): void {
  const missing = classAccordMissing(accord, conn, wanted);
  if (!missing.length) return;
  throw new PosError('VALIDATION', `${CLASS_ACCORD_NOT_COVERED} Données non couvertes : ${classNouns(missing)}. ${CLASS_ACCORD_HOW}`, { reason: 'consent', missing });
}

/**
 * Phrases de portée du réglage, montrées par le panneau « Données envoyées à l’IA » et reprises par le guide (ch. 12).
 * Elles parlent de l'assistant « Projet » (et de « Tous les projets », D-354) : les trois autres chemins d'envoi sont nommés, parce qu'ils envoient
 * des données personnelles que ce réglage ne retire pas (une transcription entière, un enregistrement audio).
 */
export const DATA_SETTINGS_NEVER =
  'L’assistant « Projet » n’envoie jamais, quel que soit ce réglage : transcriptions, enregistrements, fichiers, contenu des documents, historique des éléments. Il n’envoie pas non plus les éléments supprimés, les autres projets, les secrets ni la cotation des risques. Un champ de nombre ne part que s’il est cité à « Montants ».';
export const DATA_SETTINGS_SCOPE =
  'Ce réglage concerne l’assistant « Projet » et l’assistant « Tous les projets », qui n’envoie aucun champ « personne ». Il ne retire rien des autres envois. « Réunion — résumé » et « Réunion — actions » envoient la transcription entière (ou le texte) que vous leur donnez, noms et propos compris. La transcription par un service extérieur envoie l’enregistrement audio. Chacun de ces envois a son propre accord, montré avant l’envoi. « Remplir un champ » envoie la valeur actuelle du champ choisi, même si c’est un texte long, une personne ou un montant. Cet envoi suit l’accord de l’assistant « Projet ».';
