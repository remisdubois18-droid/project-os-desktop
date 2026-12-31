/**
 * CONTRAT DE MODULE « team » (D-536) : ce que les écrans de l'équipe demandent à la partie locale. Ce que s'échangent les ordinateurs est
 * ailleurs : `src/core/contracts/team.ts`. Aucune clé ni aucune empreinte ne passe ici. Qui répond : voir chaque groupe.
 *
 * Une méthode qui change quelque chose rend l'équipe relue, pour que l'écran montre tout de suite le résultat. Les noms et les mots viennent
 * des personnes ; les refus sont des erreurs ordinaires, avec un message lisible.
 */
import { z } from 'zod';
import { TEAM_CELL_RIGHTS, TEAM_RUBRICS, type TeamProfileCells, type TeamRight, type TeamRubric } from '../../team/profiles';
import type { TeamAccess } from '../team';
import { teamAccessSchema } from '../team';
import { idSchema, noParams, type ModuleApi } from './common';

const name = z.string().trim().min(1).max(200);
/**
 * Par où l'équipe échange : l'un ou l'autre. `folderPath` : dossier partagé, choisi dans la fenêtre du système (`purpose: 'teamFolder'`, voir
 * `path-access.ts`) ; `serverAddress` : adresse du petit serveur (D-541), collée telle que le serveur l'a donnée.
 */
const place = { folderPath: z.string().min(1).max(4096).optional(), serverAddress: z.string().trim().min(1).max(1000).optional() };
const withPlace = <S extends z.ZodType<{ folderPath?: string; serverAddress?: string }>>(shape: S): S =>
  shape.refine((p) => (p.folderPath === undefined) !== (p.serverAddress === undefined), 'Indiquez un dossier partagé ou l’adresse d’un serveur.');

const password = z.string().min(1).max(1024).optional();

export const teamParams = {
  /* ---- Membres et ordinateurs : lot « membres et clés » (D-533) */
  /** L'équipe de cet Espace de travail, telle que cet ordinateur la connaît. Lecture locale : ne touche jamais au réseau. */
  'team.overview': noParams,
  /** Aussi permis après un retrait (`removed`) : l'ancienne équipe est alors oubliée ici, les projets reçus restent. */
  'team.create': withPlace(z.strictObject({ name, memberName: name, personId: idSchema.nullable(), deviceLabel: name, ...place })),
  /** Code à usage unique, valable sept jours. `memberId` : un ordinateur de plus pour une personne déjà membre. */
  'team.invite': z.strictObject({ who: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('new'), name, personId: idSchema.nullable(), admin: z.boolean() }),
    z.strictObject({ kind: z.literal('member'), memberId: idSchema }),
  ]) }),
  'team.cancelInvitation': z.strictObject({ invitationId: idSchema }),
  /** Demande d'entrée avec un code reçu. Refusée si l'Espace de travail a déjà une équipe ; permise après un retrait. */
  'team.join': withPlace(z.strictObject({ code: z.string().trim().min(1).max(200), deviceLabel: name, ...place })),
  /** Renonce à une demande d'entrée en attente ou refusée. */
  'team.cancelJoin': noParams,
  /**
   * Ferme l'équipe ici (`closable`), ou garde hors de l'équipe la copie d'un ordinateur à relier (`relink`). Rien n'est écrit pour les autres ; les projets
   * restent, et ne se partagent plus.
   */
  'team.close': noParams,
  /**
   * Feuille de secours d'un administrateur (D-547) : elle fait entrer un ordinateur neuf quand le sien est perdu. `sheetPrepare` rend ses mots, une seule fois ;
   * rien n'est écrit avant `sheetConfirm`, qui cite son repère et remplace la précédente. `password` : celui de l'Espace de travail, s'il en a un.
   */
  'team.sheetPrepare': z.strictObject({ password }),
  'team.sheetConfirm': z.strictObject({ mark: z.string().min(1).max(16) }),
  /** La sienne, ou, pour un administrateur, celle d'un collègue. */
  'team.sheetCancel': z.strictObject({ sheetId: idSchema, password }),
  /** Ordinateur neuf. Les mots recopiés voyagent sous le nom `passphrase`, qui les tient hors de tout journal (`SECRET_PARAM`). */
  'team.sheetUse': withPlace(z.strictObject({ passphrase: z.string().min(1).max(1024), deviceLabel: name, ...place })),
  /** `lost` : ordinateurs perdus, qui sortent. `anyway` : sans attendre les envois que d'autres ont reçus et qui manquent ici. */
  'team.sheetFinish': z.strictObject({ lost: z.array(idSchema).max(1000), anyway: z.boolean() }),
  /** Un administrateur reconnaît la personne revenue avec sa feuille : ce retour ne s'annonce plus sur cet ordinateur. */
  'team.knowReturn': z.strictObject({ deviceId: idSchema }),
  /** Réponse d'un administrateur, après avoir comparé le mot de contrôle. */
  'team.answerRequest': z.strictObject({ requestId: idSchema, accept: z.boolean() }),
  /** Refusé sur soi-même, sur quelqu'un nommé administrateur avant soi, et sur la personne qui a créé l'équipe. */
  'team.setAdmin': z.strictObject({ memberId: idSchema, admin: z.boolean() }),
  /** Droit de tenir l'annuaire des fournisseurs (D-1207). Un administrateur l'a toujours. */
  'team.setSuppliersRight': z.strictObject({ memberId: idSchema, given: z.boolean() }),
  /**
   * Par un administrateur, quel que soit le rang de l'autre, la personne qui a créé l'équipe comprise (D-545) ; ou par la personne elle-même, qui quitte
   * l'équipe : cela s'écrit, dans les échanges, comme le retrait de tous ses ordinateurs. Refusé pour le dernier administrateur qui a encore un ordinateur
   * (un administrateur parti ne compte pas). Deux personnes qui se retirent l'une l'autre sans le savoir restent toutes deux : voir `TeamDisputeView`.
   */
  'team.removeMember': z.strictObject({ memberId: idSchema }),
  /** Tranche aussi un conflit (`TeamActiveView.conflicts`) : l'ordinateur donné est le perdu, le travail de l'autre revient. */
  /** `notStolen` : la personne dit que l'ordinateur, déjà retiré par son autre ordinateur, n'a été ni perdu ni volé ; tout son travail revient. */
  'team.removeDevice': z.strictObject({ deviceId: idSchema, notStolen: z.boolean().optional() }),
  /**
   * D-549. L'équipe et une personne : par un administrateur ; un ordinateur : par la personne à qui il est. Le nom, présent ou passé, d'une autre personne
   * de l'équipe est refusé. Le nouveau nom d'une personne est aussi celui de sa fiche.
   */
  'team.rename': z.strictObject({
    target: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('team') }), z.strictObject({ kind: z.literal('member'), id: idSchema }), z.strictObject({ kind: z.literal('device'), id: idSchema })]),
    name,
  }),

  /* ---- Droits : lot « droits » (D-535) */
  /** `profileId` nul : profil nouveau. */
  'team.saveProfile': z.strictObject({ profileId: idSchema.nullable(), name, cells: z.partialRecord(z.enum(TEAM_RUBRICS), z.enum(TEAM_CELL_RIGHTS)) }),
  /** Refusé tant qu'une personne a ce profil. */
  'team.removeProfile': z.strictObject({ profileId: idSchema }),
  /** Le partage d'un projet, et ce que la personne de cet ordinateur peut y faire. */
  'team.project': z.strictObject({ projectId: idSchema }),
  /** Partage un projet : la personne en devient responsable ; `access` ouvre le projet à d'autres dans le même geste. */
  'team.shareProject': z.strictObject({ projectId: idSchema, access: z.array(z.strictObject({ memberId: idSchema, access: teamAccessSchema })).max(256) }),
  /** Arrête le partage : chacun garde ce qu'il a déjà reçu, plus rien ne s'échange. */
  'team.unshareProject': z.strictObject({ projectId: idSchema }),
  /**
   * Une copie arrivée autrement est déjà sur cet ordinateur (`notice: 'copy'`) : elle devient un projet à part, sous un autre nom, et celle de l'équipe
   * arrive aux échanges suivants. Rien n'en part vers l'équipe.
   */
  'team.takeTeamCopy': z.strictObject({ projectId: idSchema }),
  /** Retire de cet ordinateur la copie d'un projet qui n'est plus ouvert à la personne. Rien ne change pour l'équipe ; refusé pour tout autre projet. */
  'team.dropProjectCopy': z.strictObject({ projectId: idSchema }),
  /** Refusé s'il ne resterait aucun responsable du projet. */
  'team.setAccess': z.strictObject({ projectId: idSchema, memberId: idSchema, access: teamAccessSchema }),
  /** Accès d'une personne à plusieurs projets, en un seul lot : tous, ou aucun si l'un est refusé. Mêmes règles que `team.setAccess`. */
  'team.setMemberAccess': z.strictObject({ memberId: idSchema, access: z.array(z.strictObject({ projectId: idSchema, access: teamAccessSchema })).min(1).max(256) }),

  /* ---- Échanges : lot « dossier partagé » (D-534), puis « petit serveur » (D-541) */
  /** Cette place peut-elle servir à une équipe, et y en a-t-il déjà une ? Bornée dans le temps. */
  'team.checkPlace': withPlace(z.strictObject(place)),
  /** Où en sont les échanges. Lecture locale du dernier passage : ne touche jamais au réseau. */
  'team.exchange': noParams,
  /** « Échanger maintenant » : attend la fin du passage, bornée dans le temps. Une panne se lit dans `problem`, jamais en erreur. */
  'team.exchangeNow': noParams,
  /** Relit tout ce qui a été reçu des portées où un autre ordinateur montre autre chose (`differences`), échange, et compare de nouveau (D-1360). */
  'team.readAgain': noParams,
  /** L'état de l'endroit où l'équipe échange (D-1042), pour ses administrateurs seulement. `measure` : le dossier est mesuré avant de répondre. */
  'team.health': z.strictObject({ measure: z.boolean() }),
  /**
   * L'équipe a changé de place : même équipe, vérifiée avant d'être adoptée. En passant à un serveur, ou d'un serveur à un dossier exporté, ce que
   * l'ancienne place a de plus est repris. Chaque ordinateur de l'équipe fait ce geste. `restart` : le dossier de l'équipe est perdu ou vidé, et un
   * administrateur la fait repartir dans celui-ci (`canRestart`) ; jamais sans une question claire.
   */
  'team.movePlace': withPlace(z.strictObject({ ...place, restart: z.literal(true).optional() })),
};

export interface TeamDeviceView {
  id: string;
  label: string;
  /** Cet ordinateur-ci. Aucun quand il reste à relier (`relink`). */
  here: boolean;
  addedAt: string;
  /** Dernier signe reçu de lui ; `null` : rien encore. */
  lastSeenAt: string | null;
}

export interface TeamMemberView {
  id: string;
  name: string;
  personId: string | null;
  admin: boolean;
  /** A créé l'équipe. */
  founder: boolean;
  /** Nommé administrateur avant la personne de cet ordinateur, et l'est encore : elle ne change ni son rôle ni ses ordinateurs, sauf pour les retirer. */
  senior: boolean;
  /** La personne de cet ordinateur. */
  me: boolean;
  /** Tient l'annuaire des fournisseurs (D-1207), par ce droit ou comme administrateur. */
  suppliers: boolean;
  /** Vide : la personne a quitté l'équipe ; elle reste ici jusqu'à son retrait ou un nouveau code. */
  devices: TeamDeviceView[];
  /** Projets partagés ouverts à cette personne et connus de cet ordinateur. */
  projectCount: number;
  /** Feuille de secours encore bonne de cette personne ; `null` : aucune, ou pas à montrer ici (seulement la sienne, ou à un administrateur). */
  sheet: TeamSheetView | null;
}

export interface TeamSheetView {
  id: string;
  /** Repère imprimé en haut de la feuille. */
  mark: string;
  printedAt: string;
  /** Faux : ce qui l'attend n'est pas encore à l'endroit où l'équipe échange ; elle ne servirait pas. */
  ready: boolean;
}
export interface TeamSheetDraft {
  words: string[];
  mark: string;
  printedAt: string;
  teamName: string;
  memberName: string;
}

/** Retour en cours avec une feuille de secours. */
export type TeamRescueView = {
  kind: 'rescue';
  teamName: string;
  memberName: string;
  deviceLabel: string;
  printedAt: string;
} & (
  | { step: 'reading' }
  /** Quels ordinateurs sont perdus. `gaps` : ordinateurs de l'équipe qui en savent plus que ce qui se lit ici ; un ordinateur dit perdu ne s'attend pas. */
  | { step: 'choose'; devices: { id: string; label: string; lastSeenAt: string | null }[]; gaps: { id: string; memberName: string; deviceLabel: string }[] }
  /** `signed` : la feuille a peut-être déjà servi, ce retour ne s'annule plus. */
  | { step: 'finishing'; signed: boolean }
  /**
   * La feuille ne fera plus rien. `used` : elle a déjà servi ; `cancelled` : annulée ; `removed` : la personne n'est plus dans l'équipe ; `twice` : elle a servi
   * sur deux ordinateurs ; `crossed` : un autre ordinateur de la personne l'avait annulée, et un administrateur peut encore trancher ; `unknown` : l'équipe lue ici ne la connaît pas.
   */
  | { step: 'spent'; why: 'used' | 'cancelled' | 'removed' | 'twice' | 'crossed' | 'unknown' }
);

export interface TeamInvitationView {
  id: string;
  /** Personne invitée, ou membre qui ajoute un ordinateur. */
  name: string;
  forMemberId: string | null;
  admin: boolean;
  createdAt: string;
  expiresAt: string;
}

/** Demande d'entrée reçue avec un code valable, à confirmer par un administrateur sur l'ordinateur qui a créé l'invitation. */
export interface TeamRequestView {
  id: string;
  name: string;
  forMemberId: string | null;
  deviceLabel: string;
  /** Mot affiché aussi sur l'ordinateur qui demande. */
  controlWord: string;
  askedAt: string;
}

export interface TeamProfileView {
  id: string;
  name: string;
  cells: TeamProfileCells;
  /** Nombre d'accès qui s'en servent, tous projets connus. */
  usedBy: number;
}

export interface TeamDeviceConflictView {
  memberId: string;
  memberName: string;
  /** `isSheet` : une feuille de secours, qui tient la place de l'ordinateur neuf entré avec elle. */
  devices: { id: string; label: string; isSheet: boolean }[];
}

/** Ordinateur qu'un autre de la même personne a retiré trop tôt : un administrateur peut rendre à l'équipe ce qui y avait été fait. */
export interface TeamRestorableView {
  memberId: string;
  deviceId: string;
  label: string;
  /** Cet ordinateur-ci a appris le retrait en retard : il ne sait pas ce qui a été écrit après, et ne rend le travail qu'avec `notStolen`. */
  late: boolean;
  /** Seulement les projets encore à rendre : ceux dont le partage ou le travail reviendrait. */
  projects: { id: string; name: string }[];
}

export interface TeamDisputeRemovalView {
  by: { memberId: string; name: string };
  target: { memberId: string; name: string };
  /** Cet ordinateur seulement ; `null` : la personne. */
  device: { id: string; label: string } | null;
  /** Seulement le rôle d'administrateur. */
  rankOnly: boolean;
  at: string;
}
/**
 * Des administrateurs se sont retirés l'un l'autre sans le savoir, et ce que les autres avaient reçu ne dit pas qui a commencé (D-545). En attendant, tous
 * restent et lisent encore ; ce qu'ils décident comme administrateurs ne compte pas.
 */
export interface TeamDisputeView {
  /** Personnes en cause. `device` : on ne lui reproche que cet ordinateur. */
  parties: { memberId: string; name: string; device: { id: string; label: string } | null }[];
  /** Qui a retiré qui, les choix déjà faits par d'autres compris ; du plus ancien au plus récent. */
  removals: TeamDisputeRemovalView[];
  /** La personne de cet ordinateur peut départager, en retirant l'une des personnes en cause. */
  canSettle: boolean;
  /** Ceux qui le peuvent ; vide : personne, l'équipe est à refaire. */
  voterNames: string[];
}

/** Qui a accès à un projet partagé, et ce que la personne de cet ordinateur peut y régler. */
export interface TeamProjectRules {
  /** La personne peut partager ce projet, ou changer l'accès des personnes qui n'en sont pas responsables. */
  canManage: boolean;
  /** Administrateur, ou celui qui a partagé le projet : nomme et retire aussi un responsable, et peut arrêter le partage. */
  canNameOwners: boolean;
  /** Toutes les personnes de l'équipe, celles sans accès comprises (`{ kind: 'none' }`). Vide sans équipe. */
  access: { memberId: string; access: TeamAccess }[];
}

export interface TeamSharedProjectView extends TeamProjectRules {
  id: string;
  name: string;
  /** Reçu sur cet ordinateur, et hors de la corbeille. */
  here: boolean;
  /**
   * `copy` : une autre copie de ce projet est déjà ici, rien ne s'échange avec elle ; `trashed` : à la corbeille ; `closed` : la personne n'y a pas
   * accès, elle le voit parce qu'elle est administratrice. Absent : le projet s'échange, ou va arriver.
   */
  notice?: 'copy' | 'trashed' | 'closed';
  /** Responsables qui ont encore un ordinateur dans l'équipe. Vide : plus personne ne peut remettre une clé à qui en a besoin. */
  ownerNames: string[];
  ownerIds: string[];
  /** Personnes qui pourront lire tout le projet même si les autres s'en vont : leur ordinateur en a déjà les clés. */
  holderIds: string[];
  /** Ce qui s'y écrit attend, pour partir, qu'un responsable ou un administrateur ait échangé. */
  held?: true;
  memberCount: number;
}

export interface TeamActiveView {
  kind: 'active';
  id: string;
  name: string;
  /** La personne de cet ordinateur est administratrice de l'équipe. */
  admin: boolean;
  /**
   * Cet ordinateur n'a pas ses clés de l'équipe : jamais (`missing`, base remise d'un autre ordinateur ou coffre vidé), ou illisibles (`damaged`). Rien ne
   * s'échange, aucun geste d'équipe ne passe : un code d'invitation le relie. Coffre seulement verrouillé : `null`.
   */
  relink: 'missing' | 'damaged' | null;
  /** Aucun autre ordinateur dans l'équipe, celui de personne : elle peut se fermer ici (`team.close`). */
  closable: boolean;
  /** L'équipe ne tient qu'à cet ordinateur : le seul de son seul administrateur, alors que d'autres personnes y travaillent. Perdu, plus personne ne pourrait inviter ni retirer. */
  alone: boolean;
  members: TeamMemberView[];
  profiles: TeamProfileView[];
  /** Projets partagés ouverts à la personne ; tous pour un administrateur. */
  projects: TeamSharedProjectView[];
  /**
   * Invitations et demandes : toutes pour un administrateur ; pour les autres, celles faites sur cet ordinateur pour leur propre second
   * ordinateur, qu'ils confirment eux-mêmes.
   */
  invitations: TeamInvitationView[];
  requests: TeamRequestView[];
  /**
   * Ordinateurs entrés avec une feuille de secours, le plus récent d'abord : celui-ci (`here`) trente jours, les autres jusqu'à ce qu'on les reconnaisse
   * (`team.knowReturn`) ou les retire. `waiting` : des envois manquent encore ici, dont peut-être une annulation. Vide pour qui n'est pas administrateur.
   */
  returns: { deviceId: string; memberName: string; deviceLabel: string; at: string; here: boolean; waiting: boolean }[];
  /** Ordinateurs d'une même personne qui se sont retirés l'un l'autre : tous sont sortis, un administrateur dit lequel est perdu. Avec une feuille annulée puis employée
   * (`isSheet`), seul l'ordinateur neuf attend. Vide pour les autres. */
  conflicts: TeamDeviceConflictView[];
  /** Retraits croisés entre administrateurs, montrés à toute l'équipe. */
  disputes: TeamDisputeView[];
  /** Pour un administrateur seulement, jamais ses propres ordinateurs. Rendre : `team.removeDevice`, qui redit le retrait. */
  restorable: TeamRestorableView[];
}

export type TeamOverview =
  | { kind: 'none' }
  /**
   * `controlWord` nul : l'ordinateur qui a créé l'invitation n'a pas encore répondu, ou la demande est acceptée et l'équipe arrive ; le mot n'existe qu'après, sinon un code intercepté
   * suffirait à le fabriquer. `refused` : un administrateur a dit non, ou le code n'est plus valable. `waitingFor` : l'ordinateur qui a créé l'invitation,
   * et sa personne (`me` : la même que celle qui demande), d'après l'invitation ; `null` : pas connu.
   */
  | { kind: 'joining'; teamName: string | null; memberName?: string; deviceLabel: string; waitingFor: { name: string; deviceLabel: string; me: boolean } | null; controlWord: string | null; askedAt: string; refused: string | null }
  | TeamRemovedView
  | TeamRescueView
  | TeamActiveView;

/** Retiré de l'équipe : ce qui a été reçu reste ici, plus rien ne s'échange. */
export interface TeamRemovedView {
  kind: 'removed';
  teamName: string;
  removedAt: string;
  /** La personne qui l'a retiré ; `null` : elle-même, ou inconnue ici. */
  removedBy: string | null;
  /** Sorti par un conflit entre ses propres ordinateurs ; un administrateur peut encore le faire revenir. Absent : non. */
  toSettle?: boolean;
  /** Cet ordinateur seulement : la personne est encore dans l'équipe par un autre. Absent : non. */
  elsewhere?: boolean;
  /** Projets de l'équipe encore ici. `free` : la personne en était responsable, il est de nouveau à elle seule ; les autres sont en lecture. */
  projects: { id: string; name: string; free: boolean; removable: boolean }[];
}

/** Partage d'un projet, vu de cet ordinateur. */
export interface TeamProjectView extends TeamProjectRules {
  projectId: string;
  shared: boolean;
  /** Droit de la personne de cet ordinateur sur chaque rubrique ; `null` : projet non partagé, rien n'est limité. */
  mine: Record<TeamRubric, TeamRight> | null;
  /** Seulement quand le projet n'est plus ouvert à la personne : ce que retirer la copie d'ici ferait perdre, ou laisserait en place. */
  copy?: TeamProjectCopy;
}
export interface TeamProjectCopy {
  /** Modifications faites ici, jamais arrivées dans l'équipe. */
  unsent: number;
  /** Dossier des documents du projet : il a pu servir à d'autres, il n'est pas effacé. */
  folder: string | null;
}

/** `empty` : la place convient, sans équipe ; `team` : une équipe y échange déjà ; `unusable` : la raison est dans `message`. */
export interface TeamPlaceCheck {
  state: 'empty' | 'team' | 'unusable';
  message: string | null;
  /** Dossier sans équipe, quand il y en a une ici : peut-elle y repartir (`team.movePlace`, `restart`) ? Sinon, `message` dit pourquoi. */
  canRestart?: boolean;
  /** L'équipe qui y échange n'est pas celle d'ici. */
  isOther?: boolean;
}

/** `toSend` : d'ici vers l'équipe ; `toReceive` : déposés, à prendre ; `expected` : aucun ordinateur ne les a encore déposés. */
export interface TeamFilesLeft {
  toSend: number;
  toReceive: number;
  expected: number;
}

export type TeamProblemKind = 'unreachable' | 'readOnly' | 'full' | 'otherTeam' | 'needsUpdate' | 'clock' | 'damaged' | 'other';
export interface TeamExchangeView {
  /** `null` : pas d'équipe. */
  place: { kind: 'folder'; folderPath: string } | { kind: 'server'; address: string } | null;
  running: boolean;
  /** Dernier passage réussi, dans les deux sens. */
  lastOkAt: string | null;
  /** Enregistrements faits ici, pas encore déposés. */
  toSend: number;
  /** Reçus mais pas encore appliqués, parce qu'il manque un envoi d'un autre ordinateur. */
  waiting: number;
  /** Des fichiers joints sont encore en route : le passage suivant continue. */
  filesLeft?: boolean;
  /** Fichiers des projets partagés qui restent, au dernier passage ; absent : aucun. */
  files?: TeamFilesLeft;
  /** Panne en cours ; les gestes ordinaires n'en dépendent jamais. `message` : phrase entière, lisible. */
  problem: { kind: TeamProblemKind; message: string; since: string } | null;
  /** Longue réception en cours : modifications reçues, sur celles qui étaient à recevoir. */
  incoming?: { done: number; total: number } | undefined;
  /** Taille du dossier partagé à la dernière mesure, en octets. */
  placeBytes?: number;
  /** Ordinateurs qui ont reçu les mêmes envois que celui-ci et ne montrent pas la même chose (D-1360) ; absent : aucun connu. */
  differences?: TeamDifferenceView[];
}

/** Un autre ordinateur, et ce qu'il ne montre pas comme celui-ci (D-1360). */
export interface TeamDifferenceView {
  deviceId: string;
  label: string;
  memberName: string;
  /** `null` : ce que toute l'équipe partage, hors des projets. */
  projectName: string | null;
  /** Ce qui diffère, en mots : « Tâche ou fiche ». */
  what: string[];
  /** Constaté pour la première fois. */
  since: string;
  /** `found` : à relire ; `reread` : relu ici, et la comparaison attend un échange de l'autre ordinateur ; `still` : relu, comparé, et toujours là. */
  step: 'found' | 'reread' | 'still';
}

/** Un ordinateur, vu par l'état du dossier partagé (D-1042). */
export interface TeamHealthDevice {
  id: string;
  /** `null` : ce dossier n'est celui d'aucun ordinateur connu de l'équipe. */
  label: string | null;
  memberName: string | null;
  here: boolean;
  /** Il n'est plus de l'équipe ; ce qu'il a déposé y reste. */
  removed: boolean;
  lastSeenAt: string | null;
  /** `null` : jamais mesuré, ou l'équipe échange par un serveur. */
  bytes: number | null;
  /** `damaged` : un de ses envois est abîmé et les suivants attendent ; `silent` : plus aucun signe depuis longtemps ; `never` : ajouté depuis longtemps, jamais vu. */
  state: 'ok' | 'damaged' | 'silent' | 'never';
  /** Date de son dernier envoi, s'il vient d'une autre version de Project OS que celle d'ici (D-1206) ; `null` : la même, ou rien reçu. */
  otherVersionAt: string | null;
  /** Version de Project OS qui y tourne, dite par cet ordinateur (D-1361) ; `null` : pas encore connue, ou d'avant la 0.10.12. */
  version: string | null;
  /** Qui doit mettre à jour : `there`, cet ordinateur-là ; `here`, celui où cet écran se lit ; `null` : personne, ou on ne sait pas encore. */
  update: 'there' | 'here' | null;
  /** C'est un ordinateur de la personne qui lit cet écran. */
  mine: boolean;
  /** Depuis quand tout ce qu'il partage avec cet ordinateur a été trouvé pareil (D-1360) ; `null` : pas encore, ou pas partout. */
  comparedAt: string | null;
  /** Il a reçu les mêmes envois et ne montre pas la même chose. */
  differs: boolean;
}
export interface TeamHealthView {
  /** Version de Project OS ici. */
  version: string;
  place: 'folder' | 'server' | null;
  /** Dernière mesure ; `null` : aucune depuis l'ouverture, ou un serveur. `files` : part des fichiers joints et des documents. */
  measure: { at: string; bytes: number; files: number } | null;
  /** Tous les envois du dossier ont été relus depuis, ceux que cet ordinateur avait déjà reçus compris (D-1213) ; `null` : pas tous, ou un serveur. */
  rereadAt: string | null;
  /** À regarder d'abord, puis les autres ; un ordinateur retiré n'y est que s'il occupe de la place. */
  devices: TeamHealthDevice[];
  /** Fichiers que cet ordinateur attend et que personne n'a encore déposés. */
  expected: number;
}

/** Ce qui est passé d'une sorte de place à l'autre. `partly` : des envois d'un ordinateur étaient abîmés ou mal signés ; `nothing` : l'ancienne place ne répondait plus. */
export type TeamCarried = 'whole' | 'partly' | 'nothing';
export interface TeamMoveView extends TeamExchangeView {
  carried: TeamCarried;
}

export interface TeamResults {
  'team.overview': TeamOverview;
  'team.create': TeamOverview;
  /** Le code ne se relit pas ensuite : il est montré une fois. */
  'team.invite': { code: string; invitation: TeamInvitationView };
  'team.cancelInvitation': TeamOverview;
  'team.join': TeamOverview;
  'team.cancelJoin': TeamOverview;
  'team.close': TeamOverview;
  'team.sheetPrepare': TeamSheetDraft;
  'team.sheetConfirm': TeamOverview;
  'team.sheetCancel': TeamOverview;
  'team.sheetUse': TeamOverview;
  'team.sheetFinish': TeamOverview;
  'team.knowReturn': TeamOverview;
  'team.answerRequest': TeamOverview;
  'team.setAdmin': TeamOverview;
  'team.setSuppliersRight': TeamOverview;
  'team.removeMember': TeamOverview;
  'team.removeDevice': TeamOverview;
  'team.rename': TeamOverview;
  'team.saveProfile': TeamOverview;
  'team.removeProfile': TeamOverview;
  'team.project': TeamProjectView;
  'team.shareProject': TeamProjectView;
  'team.unshareProject': TeamProjectView;
  /** Le projet à part. */
  'team.takeTeamCopy': { projectId: string; name: string };
  'team.dropProjectCopy': TeamOverview;
  'team.setAccess': TeamProjectView;
  'team.setMemberAccess': TeamOverview;
  'team.checkPlace': TeamPlaceCheck;
  'team.exchange': TeamExchangeView;
  'team.exchangeNow': TeamExchangeView;
  'team.readAgain': TeamExchangeView;
  'team.health': TeamHealthView;
  'team.movePlace': TeamMoveView;
}

export type TeamApi = ModuleApi<typeof teamParams, TeamResults>;
