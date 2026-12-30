/**
 * CONTRAT DE MODULE « people » — responsable : chantier RES-PERS (liste des personnes de l'espace ; UC-18, UC-16, UC-20, UC-36).
 * Les méthodes de ce module sont préfixées par `people.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une **personne** : un nom, ses autres écritures (**alias**) ; aucune autre donnée personnelle (minimisation) ;
 * - (avant D-319) les éléments n'étaient jamais réécrits ; voir plus bas. Une fusion pose un alias, les lectures qui regroupent par personne (charge du projet,
 *   charge partagée) le lisent (`core/people`, `personResolver`) ; retirer l'alias rend l'écriture à elle-même (une personne
 *   inscrite absorbée par la fusion n'est pas réinscrite) ;
 * - **aucun alias sans confirmation** : seul `people.merge` pose un alias, et il exige `confirmed: true`, posé par l'écran après la
 *   confirmation d'une personne ; l'alias garde qui a confirmé et quand. `people.add` et `people.rename` n'en posent jamais ;
 * - **une fusion ne déplace que ce que la fenêtre cite** : l'écriture confirmée, et les autres écritures de la personne absorbée ; ni alias gardé, ni alias absorbé ;
 * - la liste n'écrit aucun événement au Journal ; dans une équipe, seules partent les fiches des membres et des personnes citées (D-539). Chaque méthode d'écriture rend la liste à jour.
 *
 * RES-PERS2 (suites de RES-PERS, D-255) :
 * - **refus mémorisé** : `people.markDistinct` enregistre « ce sont deux personnes différentes » pour deux écritures voisines — la fusion
 *   n'est plus proposée pour ces deux noms écrits ainsi ; `people.unmarkDistinct` lève le refus. **Un refus n'est jamais une fusion, sa
 *   levée non plus** : ni alias, ni personne, ni élément touché. Il n'empêche pas une fusion volontaire faite plus tard (`people.merge`,
 *   toujours confirmée), qui ne l'efface pas. `PeopleState.distinct` rend les refus ;
 *
 * Fiches de personnes uniques (audit 2026-12-11, DATA-02, D-319) — ce qui remplace « les éléments ne sont jamais réécrits » :
 * - un champ « personne » (éléments, informations du projet) porte **le nom exact d'une fiche** de la liste : l'écriture d'un élément
 *   ou d'un projet inscrit une nouvelle fiche pour un nom inconnu, remplace une autre écriture confirmée par le nom de sa personne, et
 *   refuse un nom qui ne diffère d'une fiche que par la casse, les accents, la ponctuation ou les espaces (`core/people/fields.ts`) ;
 * - `people.rename` **réécrit** l'ancien nom dans tous les champs « personne » (un événement « modifié » par élément ou projet) et garde
 *   l'ancien nom comme autre écriture de la fiche (capacités et jours de travail notés sous lui restent comptés avec elle) ; une
 *   fusion qui absorbe une fiche inscrite réécrit son nom en celui de la fiche gardée ;
 * - `people.remove` est **refusé** tant qu'un champ « personne » cite la fiche (le message dit combien d'éléments et de projets) ;
 * - **« moi »** : une fiche au plus est la personne de ce poste (`PersonRecord.me`, `people.setMe`) ; « Mon travail » lit ses éléments.
 *   Sans fiche choisie, c'est la fiche qui porte le nom du profil. La marque suit la fiche quand elle est renommée.
 *
 * Profils à pourvoir et compétences (D-728 à D-730, `core/people/profiles.ts`) : un profil est une fiche marquée ; les compétences sont la
 * seule donnée qui s'ajoute au nom. Ni niveau ni note, jamais dans le fichier d'un projet ni dans l'équipe.
 */
import { z } from 'zod';
import { PERSON_NAME_MAX } from '../../people';
import { SKILL_MAX, SKILLS_MAX } from '../../people/profiles';
import { CONTACTS_MAX } from '../../people/contacts';
import type { PersonTraces } from '../../people/everything';
import { backupPassword } from './backup';
import { idSchema, noParams, type ModuleApi } from './common';

/** Autre écriture du nom d'une personne, posée par une fusion confirmée (`people.merge`). */
export interface PersonAliasRecord {
  name: string;
  /** Quand la fusion a été confirmée, et par qui (nom du profil). */
  confirmedAt: string;
  confirmedBy: string;
}

export interface PersonRecord {
  id: string;
  name: string;
  aliases: PersonAliasRecord[];
  /** La personne de ce poste (« moi », D-319) : celle dont « Mon travail » lit les éléments. Une fiche au plus. */
  me: boolean;
  /** Profil à pourvoir (D-728) : la fiche n'est encore personne. Absent : une personne. */
  profile?: true;
  /** Compétences (D-729), triées : demandées par un profil, notées pour une personne. Absent : aucune. Gardées sur ce poste. */
  skills?: string[];
}

/** Un profil à pourvoir et les projets qui le citent (D-730). */
export interface OpenProfile {
  personId: string;
  /** Projets non supprimés, triés par nom. */
  projects: {
    projectId: string;
    name: string;
    /** Éléments cités, terminés compris ; informations et rôles du projet ; parts de charge affectées. */
    items: number;
    elsewhere: number;
    assignments: number;
    /** Faux : projet clos, archivé, rendu ou en lecture ; le profil n'y change pas. */
    writable: boolean;
  }[];
}

/** Refus mémorisé (RES-PERS2) : deux écritures dites « deux personnes différentes », pour lesquelles la fusion n'est plus proposée. */
export interface PersonDistinctRecord {
  /** Les deux noms, dans l'ordre des propositions de fusion (alphabétique français). */
  names: [string, string];
  /** Quand le refus a été enregistré, et par qui (nom du profil). */
  decidedAt: string;
  decidedBy: string;
}

/** La liste des personnes de l'espace sur ce poste, triée par nom, et les refus mémorisés (triés par noms). */
export interface PeopleState {
  people: PersonRecord[];
  distinct: PersonDistinctRecord[];
}

const name = z.string().trim().min(1, 'Le nom de la personne est obligatoire.').max(PERSON_NAME_MAX, `Le nom d’une personne tient en ${PERSON_NAME_MAX} signes au plus.`);

const exportPath = z.string().min(1).max(4096);
/** Personne d'une demande d'accès : sa fiche, ou un nom hors de la liste (D-1245) ; l'un ou l'autre. */
const personWanted = {
  id: idSchema.optional(),
  name: name.optional(),
  /** D-1432 : courriels et téléphones à chercher, ceux-là seulement ; absent, ceux des fiches qui décrivent la personne. */
  contacts: z.array(z.string().trim().min(1).max(200)).max(CONTACTS_MAX, `${CONTACTS_MAX} courriels ou téléphones au plus.`).optional(),
};
const onePerson = (p: { id?: string | undefined; name?: string | undefined }) => (p.id === undefined) !== (p.name === undefined);
const ONE_PERSON = { message: 'Indiquez une fiche de la liste, ou un nom.' };

export const peopleParams = {
  'people.list': noParams,
  /** Inscrit une personne. Aucun alias. Une fiche du même nom exact existe déjà (D-319) : rien ne change. */
  'people.add': z.strictObject({ name }),
  /**
   * Renomme une personne. D-319 : l'ancien nom devient une autre écriture de la fiche (alias signé par qui renomme ; « défaire la fusion »
   * le libère) et tous les champs « personne » qui le citent prennent le nouveau nom. Reprendre comme nom une écriture déjà fusionnée
   * avec la personne échange les deux écritures, en gardant la confirmation d'origine.
   */
  'people.rename': z.strictObject({ id: idSchema, name }),
  /**
   * Retire la personne et ses alias de la liste, avec son taux et sa capacité ; aucun élément, aucun jour de travail n'est touché. Refusé tant qu'un
   * champ « personne » d'un élément non supprimé ou d'un projet cite la fiche (D-319).
   */
  'people.remove': z.strictObject({ id: idSchema }),
  /**
   * Fusion **confirmée** : l'écriture `absorb` (nom saisi hors liste, ou nom d'une personne inscrite, qui quitte alors la liste avec ses
   * autres écritures) devient un alias de la personne nommée `keep` (créée si `keep` n'est pas dans la liste). Un alias en `keep` ou en
   * `absorb` est refusé. `confirmed` doit valoir `true` : il dit qu'une personne a confirmé à l'écran ; sans lui, rien n'est écrit.
   */
  'people.merge': z.strictObject({
    keep: name,
    absorb: name,
    confirmed: z.literal(true, 'Une fusion de personnes se confirme : rien n’a été fusionné.'),
  }),
  /** Défait une fusion : l'alias est retiré, l'écriture redevient un nom à part, hors liste (une personne absorbée n'est pas réinscrite). */
  'people.unmerge': z.strictObject({ id: idSchema, alias: name }),
  /**
   * RES-PERS2 — refus mémorisé : « ce sont deux personnes différentes ». La fusion n'est plus proposée pour ces deux noms écrits ainsi
   * (charge du projet, charge partagée, liste). Refusée si les deux écritures sont la même, ne sont pas voisines, sont déjà fusionnées,
   * ou si l'une est l'autre écriture d'une personne. Redite : rien ne change (date et auteur d'origine gardés). N'écrit ni alias ni personne.
   */
  'people.markDistinct': z.strictObject({ names: z.tuple([name, name]) }),
  /** RES-PERS2 — lève un refus mémorisé (« Proposer à nouveau ») : la proposition peut revenir ; rien n'est fusionné. */
  'people.unmarkDistinct': z.strictObject({ names: z.tuple([name, name]) }),
  /** D-319 — désigne la fiche « moi » de ce poste (la marque quitte l'ancienne). */
  'people.setMe': z.strictObject({ id: idSchema }),
  /**
   * D-728 — inscrit un profil à pourvoir. Il existe déjà : rien ne change. Le nom est celui d'une personne : refusé.
   * Appelable dans un lot (création d'un projet depuis un modèle).
   */
  'people.ensureProfile': z.strictObject({ name }),
  /** D-728 — dit qu'une fiche est un profil à pourvoir, ou une personne. Refusé pour « moi » et pour un membre de l'équipe. */
  'people.setProfile': z.strictObject({ id: idSchema, profile: z.boolean() }),
  /** D-729 — remplace les compétences d'une fiche (liste vide : aucune). Une compétence déjà écrite ailleurs garde son écriture. */
  'people.setSkills': z.strictObject({ id: idSchema, skills: z.array(z.string().trim().min(1).max(SKILL_MAX, `Une compétence tient en ${SKILL_MAX} signes au plus.`)).max(SKILLS_MAX, `Une fiche garde ${SKILLS_MAX} compétences au plus.`) }),
  /** D-730 — les profils à pourvoir et les projets qui les citent. Lecture seule. */
  'people.openProfiles': noParams,
  /**
   * D-730 — confie un profil à une personne dans un projet : partout où ce projet citait le profil, le nom de la personne le remplace, en une fois.
   * Les autres projets et le profil lui-même ne changent pas.
   */
  'people.fillProfile': z.strictObject({ projectId: idSchema, from: idSchema, to: idSchema }),
  /**
   * FDP-08 (D-469) — « Tout ce qui la concerne » : données de l'espace qui citent la personne (nom et autres écritures), rattachées à sa
   * fiche ou écrites par elle. Lecture seule ; `EVERYTHING_SHOWN_MAX` lignes rendues par famille, totaux entiers. `name` (D-1245) : une
   * personne qui n'est pas dans la liste, comme un invité ; prénom et nom.
   */
  'people.everything': z.strictObject(personWanted).refine(onePerson, ONE_PERSON),
  /**
   * FDP-08 — le même résultat, entier, écrit dans un fichier **chiffré** par mot de passe (`.posexport`, page lisible). Les données propres
   * au poste (notes privées…) n'y sont pas. Inscrit au Journal sans le nom de la personne.
   */
  'people.exportEverything': z.strictObject({ ...personWanted, destination: exportPath, password: backupPassword, overwrite: z.boolean().optional() }).refine(onePerson, ONE_PERSON),
  /** FDP-08 — ouvre un fichier écrit par `people.exportEverything` et en écrit la page lisible, **en clair**, à l'emplacement choisi. */
  'people.openEverything': z.strictObject({ path: exportPath, password: z.string().min(1).max(1024), destination: exportPath, overwrite: z.boolean().optional() }),
};

/** Lignes rendues à l'écran par famille de « Tout ce qui la concerne » : au-delà, l'écran dit combien restent, l'export les a toutes. */
export const EVERYTHING_SHOWN_MAX = 200;

export interface PeopleResults {
  'people.list': PeopleState;
  'people.add': PeopleState;
  'people.rename': PeopleState;
  'people.remove': PeopleState;
  'people.merge': PeopleState;
  'people.unmerge': PeopleState;
  'people.markDistinct': PeopleState;
  'people.unmarkDistinct': PeopleState;
  'people.setMe': PeopleState;
  'people.ensureProfile': PeopleState;
  'people.setProfile': PeopleState;
  'people.setSkills': PeopleState;
  'people.openProfiles': OpenProfile[];
  'people.fillProfile': OpenProfile[];
  'people.everything': PersonTraces;
  'people.exportEverything': { path: string; total: number; privateCount: number; replaced: boolean };
  'people.openEverything': { path: string; replaced: boolean };
}

export type PeopleApi = ModuleApi<typeof peopleParams, PeopleResults>;
