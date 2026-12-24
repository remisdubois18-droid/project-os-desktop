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
  /** Réponse d'un administrateur, après avoir comparé le mot de contrôle. */
  'team.answerRequest': z.strictObject({ requestId: idSchema, accept: z.boolean() }),
  /** Refusé sur soi-même, sur quelqu'un nommé administrateur avant soi, et sur la personne qui a créé l'équipe. */
  'team.setAdmin': z.strictObject({ memberId: idSchema, admin: z.boolean() }),
  /**
   * Par un administrateur, quel que soit le rang de l'autre, la personne qui a créé l'équipe comprise (D-545) ; ou par la personne elle-même, qui quitte
   * l'équipe : cela s'écrit, dans les échanges, comme le retrait de tous ses ordinateurs. Refusé pour le dernier administrateur qui a encore un ordinateur
   * (un administrateur parti ne compte pas). Deux personnes qui se retirent l'une l'autre sans le savoir restent toutes deux : voir `TeamDisputeView`.
   */
  'team.removeMember': z.strictObject({ memberId: idSchema }),
  /** Tranche aussi un conflit (`TeamActiveView.conflicts`) : l'ordinateur donné est le perdu, le travail de l'autre revient. */
  'team.removeDevice': z.strictObject({ deviceId: idSchema }),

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
  /** Refusé s'il ne resterait aucun responsable du projet. */
  'team.setAccess': z.strictObject({ projectId: idSchema, memberId: idSchema, access: teamAccessSchema }),

  /* ---- Échanges : lot « dossier partagé » (D-534), puis « petit serveur » (D-541) */
  /** Cette place peut-elle servir à une équipe, et y en a-t-il déjà une ? Bornée dans le temps. */
  'team.checkPlace': withPlace(z.strictObject(place)),
  /** Où en sont les échanges. Lecture locale du dernier passage : ne touche jamais au réseau. */
  'team.exchange': noParams,
  /** « Échanger maintenant » : attend la fin du passage, bornée dans le temps. Une panne se lit dans `problem`, jamais en erreur. */
  'team.exchangeNow': noParams,
  /**
   * L'équipe a changé de place : même équipe, vérifiée avant d'être adoptée. En passant à un serveur, ou d'un serveur à un dossier exporté, ce que
   * l'ancienne place a de plus est repris. Chaque ordinateur de l'équipe fait ce geste.
   */
  'team.movePlace': withPlace(z.strictObject(place)),
};

export interface TeamDeviceView {
  id: string;
  label: string;
  /** Cet ordinateur-ci. */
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
  /** Vide : la personne a quitté l'équipe ; elle reste ici jusqu'à son retrait ou un nouveau code. */
  devices: TeamDeviceView[];
  /** Projets partagés ouverts à cette personne et connus de cet ordinateur. */
  projectCount: number;
}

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
  devices: { id: string; label: string }[];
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

export interface TeamActiveView {
  kind: 'active';
  id: string;
  name: string;
  /** La personne de cet ordinateur est administratrice de l'équipe. */
  admin: boolean;
  members: TeamMemberView[];
  profiles: TeamProfileView[];
  /** Projets partagés connus ici. `here` : déjà reçu sur cet ordinateur. */
  projects: { id: string; name: string; here: boolean; ownerNames: string[]; memberCount: number }[];
  /**
   * Invitations et demandes : toutes pour un administrateur ; pour les autres, celles faites sur cet ordinateur pour leur propre second
   * ordinateur, qu'ils confirment eux-mêmes.
   */
  invitations: TeamInvitationView[];
  requests: TeamRequestView[];
  /** Ordinateurs d'une même personne qui se sont retirés l'un l'autre : tous sont sortis, un administrateur dit lequel est perdu. Vide pour les autres. */
  conflicts: TeamDeviceConflictView[];
  /** Retraits croisés entre administrateurs, montrés à toute l'équipe. */
  disputes: TeamDisputeView[];
}

export type TeamOverview =
  | { kind: 'none' }
  /**
   * `controlWord` nul : l'ordinateur qui a créé l'invitation n'a pas encore répondu, ou la demande est acceptée et l'équipe arrive ; le mot n'existe qu'après, sinon un code intercepté
   * suffirait à le fabriquer. `refused` : un administrateur a dit non, ou le code n'est plus valable.
   */
  | { kind: 'joining'; teamName: string | null; deviceLabel: string; controlWord: string | null; askedAt: string; refused: string | null }
  /** Retiré de l'équipe : ce qui a été reçu reste ici, plus rien ne s'échange. */
  /** `toSettle` : sorti par un conflit entre ses propres ordinateurs ; un administrateur peut encore le faire revenir. Absent : non. */
  /** `removedBy` : la personne qui l'a retiré ; `null` : elle-même, ou inconnue ici. */
  | { kind: 'removed'; teamName: string; removedAt: string; removedBy: string | null; toSettle?: boolean }
  | TeamActiveView;

/** Partage d'un projet, vu de cet ordinateur. */
export interface TeamProjectView {
  projectId: string;
  shared: boolean;
  /** Droit de la personne de cet ordinateur sur chaque rubrique ; `null` : projet non partagé, rien n'est limité. */
  mine: Record<TeamRubric, TeamRight> | null;
  /** La personne peut partager ce projet, ou changer l'accès des personnes qui n'en sont pas responsables. */
  canManage: boolean;
  /** Administrateur, ou celui qui a partagé le projet : nomme et retire aussi un responsable, et peut arrêter le partage. */
  canNameOwners: boolean;
  /** Toutes les personnes de l'équipe, celles sans accès comprises (`{ kind: 'none' }`). Vide sans équipe. */
  access: { memberId: string; access: TeamAccess }[];
}

/** `empty` : la place convient, sans équipe ; `team` : une équipe y échange déjà ; `unusable` : la raison est dans `message`. */
export interface TeamPlaceCheck {
  state: 'empty' | 'team' | 'unusable';
  message: string | null;
}

export type TeamProblemKind = 'unreachable' | 'readOnly' | 'full' | 'otherTeam' | 'needsUpdate' | 'damaged' | 'other';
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
  /** Panne en cours ; les gestes ordinaires n'en dépendent jamais. `message` : phrase entière, lisible. */
  problem: { kind: TeamProblemKind; message: string; since: string } | null;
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
  'team.answerRequest': TeamOverview;
  'team.setAdmin': TeamOverview;
  'team.removeMember': TeamOverview;
  'team.removeDevice': TeamOverview;
  'team.saveProfile': TeamOverview;
  'team.removeProfile': TeamOverview;
  'team.project': TeamProjectView;
  'team.shareProject': TeamProjectView;
  'team.unshareProject': TeamProjectView;
  'team.setAccess': TeamProjectView;
  'team.checkPlace': TeamPlaceCheck;
  'team.exchange': TeamExchangeView;
  'team.exchangeNow': TeamExchangeView;
  'team.movePlace': TeamMoveView;
}

export type TeamApi = ModuleApi<typeof teamParams, TeamResults>;
