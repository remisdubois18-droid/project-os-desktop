/**
 * CONTRAT DE MODULE « workcal » — chantier CAL-JOURS-DE-TRAVAIL, lot CAL-b (D-132, D-136, D-142). Les méthodes de ce module sont préfixées
 * par `workcal.`. Seul le responsable du module (ce chantier) modifie ce fichier ; les lots CAL-c à CAL-j **consomment** ce type sans le
 * changer (un seul responsable à la fois).
 *
 * Principes :
 * - **un seul calendrier de départ** : sans réglage, lundi à vendredi et fériés de métropole (Q3, Q7) ; `team.source` le dit (`default`) ;
 * - jours de l'équipe : l'administrateur seul les écrit (`workcal.setTeam`, Q8), tout le monde les lit (`workcal.get`) ; chaque changement
 *   est inscrit au Journal **avec les dates** (rien de personnel) ;
 * - jours des personnes (CAL-c, D-136 Q2, D-150) : `workcal.setPerson`, permise à tout compte ; **le service** refuse tout autre compte que
 *   la personne elle-même (jours rattachés à son compte) et l'Administrateur ; une personne sans compte (prestataire) est rattachée à son
 *   nom, l'Administrateur seul l'écrit ; en espace individuel, la seule personne écrit tout. De portée **espace** comme les jours de l'équipe
 *   (dates copiées sur tous les postes : exception à D-60 (14) et D-114 accordée par le propriétaire pour ces seules dates, jamais à l'écran
 *   d'un compte qui ne lit pas tout l'espace) ; jamais de motif ; Journal : qui a changé les jours de qui, sans les dates ;
 * - calendrier porté par un projet prêté (CAL-i, D-177) : `project` reste `null` dans la réponse (c'est la place que `calendarFor` lit, remplie par les lecteurs pour
 *   un projet nommé) ; le champ facultatif `carried` dit, pour les projets que ce poste tient par un prêt, le calendrier porté (jamais en équipe) ;
 * - retirer une date la marque retirée, elle reste gardée et restaurable (D-64) : ressaisir la même date la rétablit ;
 * - la résolution (personne → projet porté → équipe → départ) est `calendarFor` (`core/domain/workcal-resolve.ts`), jamais refaite ailleurs ;
 * - le serveur résout lui-même le calendrier d'une carte ; il ne fait jamais confiance à un calendrier envoyé par l'écran ;
 * - tous les schémas sont stricts ; les bornes de date (2000 à 2999) et la forme du rythme sont jugées par le noyau avec leur phrase.
 * - demande d'absence et validation (BAO-27, D-259 « Sans motif, sur un poste ») : `workcal.leave*`, **propres au poste** (jamais captées, table jamais répliquée) ; « jamais de motif » gardé ; seule l'absence inscrite par `workcal.setPerson`, inchangée, compte et voyage.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { noParams, type ModuleApi } from './common';

/** Partie de journée : journée entière, matin, après-midi. */
export type WorkcalPart = 'day' | 'am' | 'pm';
/** D'où vient un jour : la personne, le calendrier porté par un projet, l'équipe, ou le départ (rien de réglé). */
export type WorkcalOrigin = 'person' | 'project' | 'team' | 'default';

export interface WorkcalRhythmDay {
  /** 1 = lundi … 7 = dimanche. */
  day: number;
  part: WorkcalPart;
}
/** Rythme d'une ou de deux semaines ; deux semaines : `anchor` est le lundi de la première (jamais la parité ISO). */
export interface WorkcalRhythm {
  weeks: WorkcalRhythmDay[][];
  anchor: string | null;
}
/** Intervalle de dates (bornes comprises) et la partie de journée concernée. */
export interface WorkcalSpan {
  from: string;
  to: string;
  part: WorkcalPart;
}
/** Férié retiré pour une année (clé stable : `lundi-de-pentecote`…). */
export interface WorkcalHolidayOff {
  year: number;
  key: string;
}

/** Rythme d'une personne ou de l'équipe à partir d'une date (le passé garde l'ancien) ; `rhythm` `null` : lundi à vendredi pour l'équipe, celui de l'équipe pour une personne. */
export interface WorkcalRhythmPeriod {
  from: string;
  rhythm: WorkcalRhythm | null;
}

export interface WorkcalTeam {
  /** `default` tant que personne n'a rien réglé (lundi à vendredi, fériés de métropole). */
  source: Extract<WorkcalOrigin, 'team' | 'default'>;
  /**
   * **Rythme de base** (CAL-k, D-172) : celui de tout jour d'avant la première date de `rhythms` (ou de tous les jours, sans date). `null` :
   * lundi à vendredi.
   */
  rhythm: WorkcalRhythm | null;
  /**
   * Rythmes datés de l'équipe (CAL-k, Q3 : un changement de jours ne vaut que pour la suite), rangés par date de début ; chaque jour prend le rythme
   * de la dernière période commencée au plus tard ce jour-là, sinon le rythme de base. Facultatif dans le type (un état d'avant CAL-k n'en a pas) ;
   * toujours rendu par le serveur.
   */
  rhythms?: WorkcalRhythmPeriod[];
  /** Fermetures de l'équipe (valent pour tous sauf jour noté travaillé). */
  closed: WorkcalSpan[];
  /** Jours « travaillés quand même ». */
  worked: WorkcalSpan[];
  /** Case « Alsace-Moselle » [H] : ajoute le Vendredi saint et le 26 décembre. */
  alsaceMoselle: boolean;
  /** Fériés retirés pour une année. */
  holidaysOff: WorkcalHolidayOff[];
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

/**
 * Jours d'une personne, désignée par son nom (le nom libre du champ « Responsable », espaces de bord retirés). `account` : identifiant du
 * compte auquel les jours sont rattachés (le nom suit alors le nom affiché du compte) ; `null` : personne sans compte, rattachée à son nom.
 */
export interface WorkcalPerson {
  name: string;
  account: string | null;
  /** Dernier rythme saisi (le dernier de `rhythms`, même s'il commence plus tard ; compatibilité d'affichage) ; `null` : celui de l'équipe. Ne sert plus à compter dès qu'une période existe : le calcul lit `rhythms` (CAL-r). */
  rhythm: WorkcalRhythm | null;
  /** Rythmes datés, rangés par date de début : le passé garde l'ancien. */
  rhythms: WorkcalRhythmPeriod[];
  /** « Ne travaille pas », sans motif. */
  off: WorkcalSpan[];
  /** « Travaille quand même » un jour fermé par l'équipe ou hors de son rythme. */
  worked: WorkcalSpan[];
}

/** Calendrier porté par un projet prêté : jours de l'équipe du prêteur et jours des personnes nommées (CAL-i, copie en lecture seule). */
export interface WorkcalProjectCalendar {
  team: WorkcalTeam;
  people: WorkcalPerson[];
}

/**
 * Projet que ce poste tient par un prêt (CAL-i, D-177) et le calendrier que le prêt porte pour lui : seuls ces jours comptent pour ce projet.
 * `calendar` vaut `null` quand la copie est illisible (« jours non lus » : jamais un repli sur les jours de l'emprunteur).
 */
export interface WorkcalCarried {
  projectId: string;
  calendar: WorkcalProjectCalendar | null;
}

/** Une date retirée, gardée et restaurable (D-64). */
export interface WorkcalWithdrawn {
  scope: 'team' | 'person';
  /** Nom de la personne (portée `person`), sinon `null`. */
  person: string | null;
  /**
   * Compte auquel la ligne de la personne est rattachée (portée `person`), `null` pour l'équipe et pour une personne sans compte. Les dates
   * retirées se reconnaissent par **l'identité de la ligne** (ce champ, sinon le nom d'une personne sans compte), jamais par le nom affiché
   * (D-156 (e)) : deux lignes de même nom (une à compte, une sans compte) ne se mélangent pas.
   */
  account: string | null;
  kind: 'closed' | 'worked' | 'holiday' | 'off' | 'rhythm';
  from: string;
  to: string;
  part: WorkcalPart;
  /** Clé du férié retiré pour une année (genre `holiday`). */
  key: string;
  removedAt: Timestamp;
  removedBy: string;
  /** Rythme du rythme daté retiré (genre `rhythm`, portée `team`, CAL-k) : pour le rétablir d'un geste ; absent sinon. */
  rhythm?: WorkcalRhythm | null;
}

/** Qui appelle : le compte (en équipe) ou la personne du poste (espace individuel) ; l'Administrateur écrit pour tout le monde. */
export interface WorkcalSelf {
  /** Identifiant du compte courant (équipe), sinon `null`. */
  accountId: string | null;
  /** Nom affiché du compte, ou nom du profil du poste en espace individuel. */
  name: string;
  /** Espace d'équipe (comptes) ou individuel. */
  team: boolean;
  /** Peut écrire les jours de toute personne (l'Administrateur ; en espace individuel, la seule personne). */
  admin: boolean;
}

export interface WorkcalState {
  team: WorkcalTeam;
  /**
   * Jours des personnes que **ce compte lit** : toutes pour qui lit tout l'espace (et en espace individuel), seulement la sienne pour un
   * compte limité à un projet (D-136 Q2 : les dates sont sur son disque, jamais à son écran). Éventuellement vide.
   */
  people: WorkcalPerson[];
  self: WorkcalSelf;
  /** Toujours `null` dans la réponse : la place que `calendarFor` lit, remplie par les lecteurs pour un projet nommé (CAL-i). */
  project: WorkcalProjectCalendar | null;
  /**
   * Projets tenus par un prêt sur ce poste, avec le calendrier porté (CAL-i). **Facultatif** : absent en équipe et quand aucun projet n'est tenu
   * par un prêt, pour que les réponses d'avant restent égales.
   */
  carried?: WorkcalCarried[];
  /** Dates retirées, restaurables. */
  withdrawn: WorkcalWithdrawn[];
  /** Les fériés proposés sont-ils confirmés par le propriétaire ? Faux tant que la liste reste une hypothèse [H]. */
  holidaysConfirmed: boolean;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const part = z.enum(['day', 'am', 'pm']);
const rhythmDay = z.strictObject({ day: z.number().int().min(1).max(7), part });
const rhythm = z.strictObject({ weeks: z.array(z.array(rhythmDay).max(14)).min(1).max(2), anchor: isoDate.nullable() });
const span = z.strictObject({ from: isoDate, to: isoDate, part });
const rhythmPeriod = z.strictObject({ from: isoDate, rhythm: rhythm.nullable() });
const holidayOff = z.strictObject({ year: z.number().int().min(2000).max(2999), key: z.string().min(1).max(64) });

/** Nombre d'entrées au plus par liste (fermetures, jours travaillés, fériés retirés) : borne de transport. */
export const WORKCAL_LIST_MAX = 500;

/* ------------------------------------------------------------------ Copie portée par un prêt (CAL-i) ----------- */

/** Longueur au plus du texte `data` d'une ligne de copie (aussi borne CHECK de la migration `workcal.0004_project_copies`). */
export const LENT_COPY_DATA_MAX = 1_000_000;
/** Longueur au plus du nom d'une personne de la copie. */
export const LENT_COPY_NAME_MAX = 500;

const validDay = (d: string): boolean => {
  if (d < '2000-01-01' || d > '2999-12-31') return false;
  const t = new Date(`${d}T00:00:00.000Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const boundedDate = isoDate.refine(validDay, 'Date hors de 2000 à 2999 ou impossible.');
const copySpan = z.strictObject({ from: boundedDate, to: boundedDate, part });
const copyRhythm = z.strictObject({ weeks: z.array(z.array(rhythmDay).max(14)).min(1).max(2), anchor: boundedDate.nullable() });
const copyPeriod = z.strictObject({ from: boundedDate, rhythm: copyRhythm.nullable() });

/**
 * Ligne « équipe » de la copie : **dates seules** (jamais un compte, un motif, qui ni quand). Schéma strict : un champ inconnu (par exemple un
 * « motif ») rend la copie illisible (« jours non lus »).
 */
export const lentTeamCopySchema = z.strictObject({
  source: z.enum(['team', 'default']),
  rhythm: copyRhythm.nullable(),
  rhythms: z.array(copyPeriod).max(50),
  closed: z.array(copySpan).max(WORKCAL_LIST_MAX),
  worked: z.array(copySpan).max(WORKCAL_LIST_MAX),
  alsaceMoselle: z.boolean(),
  holidaysOff: z.array(z.strictObject({ year: z.number().int().min(2000).max(2999), key: z.string().min(1).max(64) })).max(WORKCAL_LIST_MAX),
});
/** Ligne « personne » de la copie (le nom est dans la colonne `name`). */
export const lentPersonCopySchema = z.strictObject({
  rhythms: z.array(copyPeriod).max(50),
  off: z.array(copySpan).max(WORKCAL_LIST_MAX),
  worked: z.array(copySpan).max(WORKCAL_LIST_MAX),
});

/* ------------------------------------------------------------------ Demande d'absence et validation (BAO-27, D-259) ----------- */

/** État gardé d'une demande : en attente, validée, refusée, retirée par la personne. Rien n'est supprimé (D-64). */
export type WorkcalLeaveStatus = 'pending' | 'approved' | 'refused' | 'withdrawn';

/**
 * Une demande d'absence, **propre au poste** où elle a été faite : dates et partie de journée, **jamais de motif** (ni texte, ni catégorie, ni
 * commentaire de refus). Rendue seulement à la personne elle-même et à qui a, à cet instant, le droit de la valider.
 */
export interface WorkcalLeave {
  id: string;
  /** Compte de la personne qui demande (toujours pour elle-même). */
  account: string;
  /** Nom affiché de ce compte, relu à chaque lecture (jamais recopié dans la demande). */
  accountName: string;
  from: string;
  to: string;
  part: WorkcalPart;
  status: WorkcalLeaveStatus;
  /**
   * L'absence validée est-elle **inscrite** dans les jours de la personne ? Calculé à chaque lecture en relisant ses jours non travaillés actifs
   * (mêmes dates, même partie de journée) ; toujours `false` hors de l'état `approved`. Tant que c'est faux, la demande ne change aucun calcul.
   */
  recorded: boolean;
  /**
   * Des jours sont saisis **par le nom** de la personne, sans ligne de son compte : inscrire l'absence créerait la ligne du compte, qui masquerait
   * ces jours. Le service ne rend que ce oui ou non, **jamais la ligne ni ses dates** (un compte non administrateur ne lit pas cette ligne), et
   * seulement à qui peut inscrire (la personne, l'Administrateur) une demande validée et pas encore inscrite ; `false` sinon. L'écran refuse alors
   * l'inscription et dit quoi faire.
   */
  nameLine: boolean;
  /** Qui a validé ou refusé (identifiant du compte, nom relu), et quand ; `null` tant que la demande n'est pas décidée. */
  decidedBy: string | null;
  decidedByName: string | null;
  decidedAt: Timestamp | null;
  rev: number;
  createdAt: Timestamp;
  /** La demande est celle du compte qui lit. */
  mine: boolean;
  /** Le compte qui lit peut la valider ou la refuser maintenant (en attente, et il en a le droit à cet instant ; jamais la sienne). */
  canDecide: boolean;
}

/** Demandes que le compte courant lit : les siennes, et celles qu'il a le droit de valider à cet instant. Jamais celles d'autrui sinon. */
export interface WorkcalLeaves {
  /** Espace d'équipe ? En espace individuel : ni demande ni validation (`requests` vide). */
  team: boolean;
  /** Compte courant (équipe), sinon `null`. */
  accountId: string | null;
  /** Le compte courant écrit les jours de tout le monde (l'Administrateur) : il inscrit lui-même l'absence qu'il vient de valider. */
  admin: boolean;
  /** Le compte courant a un responsable (N+1) renseigné. */
  hasManager: boolean;
  requests: WorkcalLeave[];
}

const leaveRef = z.strictObject({ id: z.string().min(1).max(100), rev: z.number().int().min(1) });

export const workcalParams = {
  /** Jours de l'équipe (tout compte) et jours des personnes que ce compte lit ; l'identité de l'appelant (`self`). */
  'workcal.get': noParams,
  /** Jours de **toutes** les personnes et dates retirées : réservé à qui lit tout l'espace (catalogue, lecture sur l'espace). */
  'workcal.people': noParams,
  /**
   * Jours d'**une** personne, **valeurs absolues** (comme `workcal.setTeam`) : `account` (jours rattachés à ce compte) **ou** `name`
   * (personne sans compte), jamais les deux. Permise à tout compte au catalogue ; le **service** refuse tout autre compte que la personne
   * elle-même et l'Administrateur ; personne sans compte : l'Administrateur seul. Une date absente est marquée retirée (gardée, D-64).
   * Rythme vide, date hors 2000 à 2999, intervalle à l'envers : refusé en entier, rien n'est écrit.
   */
  'workcal.setPerson': z.strictObject({
    account: z.string().min(1).max(100).nullable(),
    name: z.string().max(500).nullable(),
    rhythms: z.array(rhythmPeriod).max(50),
    off: z.array(span).max(WORKCAL_LIST_MAX),
    worked: z.array(span).max(WORKCAL_LIST_MAX),
  }),
  /**
   * Jours de l'équipe, **valeurs absolues** : l'état complet voulu. Une date absente de la liste est marquée retirée (gardée, D-64), une
   * date ressaisie est rétablie. Administrateur seul (D-136 Q8). Rythme vide, date hors 2000 à 2999, intervalle à l'envers ou férié inconnu :
   * refusé en entier, rien n'est écrit.
   *
   * CAL-k (D-172) : `rhythm` est le **rythme de base** (tout jour d'avant la première date) ; `rhythms` (facultatif), les rythmes datés, remplace la
   * liste quand il est présent (ajout, changement, retrait gardé et rétabli, D-64) ; **absent, la liste ne change pas** et `rhythm` règle le rythme de
   * base comme avant. La date « à partir du » est choisie par l'écran (jour local du poste) et envoyée telle quelle : le serveur ne la calcule jamais.
   */
  'workcal.setTeam': z.strictObject({
    rhythm: rhythm.nullable(),
    rhythms: z.array(rhythmPeriod).max(50).optional(),
    closed: z.array(span).max(WORKCAL_LIST_MAX),
    worked: z.array(span).max(WORKCAL_LIST_MAX),
    alsaceMoselle: z.boolean(),
    holidaysOff: z.array(holidayOff).max(WORKCAL_LIST_MAX),
  }),
  /**
   * BAO-27 (D-259) — demandes que ce compte lit : les siennes et celles qu'il peut valider à cet instant. Permise à tout compte au catalogue ;
   * le **service** filtre (aucun préréglage, aucune lecture de tout l'espace ne donne les demandes d'autrui). Propre au poste, jamais captée.
   */
  'workcal.leaves': noParams,
  /**
   * Demande une absence **pour soi-même** : dates et partie de journée, rien d'autre (schéma strict : un `reason`, `comment` ou `note` est
   * refusé). Espace d'équipe seulement. Ne change aucun calcul. Propre au poste, jamais captée, aucun événement au Journal.
   */
  'workcal.leaveRequest': z.strictObject({ from: isoDate, to: isoDate, part }),
  /** La personne retire sa demande tant qu'elle n'est pas décidée (elle reste gardée, marquée « retirée »). */
  'workcal.leaveWithdraw': leaveRef,
  /**
   * Valide ou refuse la demande d'un **autre** compte, sans texte : un Administrateur, ou le responsable (N+1) direct du compte, droit relu à
   * chaque appel. Change **seulement** l'état de la demande : l'absence n'existe que lorsqu'elle est inscrite ensuite par `workcal.setPerson`,
   * appelée par un compte qui en a déjà le droit. Même refus `FORBIDDEN` pour « n'existe pas » et « pas le droit ».
   */
  'workcal.leaveDecide': z.strictObject({ id: z.string().min(1).max(100), rev: z.number().int().min(1), decision: z.enum(['approve', 'refuse']) }),
};

export interface WorkcalResults {
  'workcal.get': WorkcalState;
  'workcal.people': Pick<WorkcalState, 'people' | 'withdrawn'>;
  'workcal.setPerson': WorkcalState;
  'workcal.setTeam': WorkcalState;
  'workcal.leaves': WorkcalLeaves;
  'workcal.leaveRequest': WorkcalLeaves;
  'workcal.leaveWithdraw': WorkcalLeaves;
  'workcal.leaveDecide': WorkcalLeaves;
}

export type WorkcalApi = ModuleApi<typeof workcalParams, WorkcalResults>;
