/** Raisons pour lesquelles le serveur d'équipe ne sert pas, avec la phrase à montrer. Aucune n'empêche de travailler : les envois attendent. */
import type { TeamProblemKind } from '../../../../../core/contracts/api/team';
import { PosError } from '../../../../../core/contracts/errors';
import { TeamTransportError } from '../../../../../core/contracts/team';

export const TEAM_SERVER_CAUSES = {
  address: 'Cette adresse n’est pas celle d’un serveur d’équipe. Collez-la en entier, telle que le serveur l’a donnée.',
  unreachable: 'Le serveur de l’équipe ne répond pas. Vérifiez votre connexion au réseau, et que le serveur est allumé.',
  pin: 'Ce serveur n’est pas celui de l’équipe. Rien ne lui a été envoyé. Demandez la bonne adresse à la personne qui le gère.',
  certificate: 'Project OS ne peut pas vérifier le serveur de l’équipe. Rien ne lui a été envoyé. Prévenez la personne qui le gère.',
  cut: 'Cette adresse semble incomplète : elle se termine par une longue suite de lettres et de chiffres. Copiez-la de nouveau en entier.',
  notServer: 'À cette adresse, ce n’est pas un serveur d’équipe de Project OS qui répond.',
  newer: 'Le serveur de l’équipe est d’une version plus récente. Mettez Project OS à jour pour l’utiliser.',
  noTeam: 'Aucune équipe n’échange encore par ce serveur. Vérifiez l’adresse.',
  otherTeam: 'Ce serveur sert déjà à une autre équipe. Choisissez-en un autre.',
  codeNeeded: 'Ce serveur est neuf : collez l’adresse entière, avec son code d’installation.',
  code: 'Le code d’installation de cette adresse n’est pas le bon, ou il a déjà servi. Demandez-en un autre à la personne qui gère le serveur.',
  onlyAdmin: 'Ce serveur est neuf. Un administrateur de l’équipe doit y passer en premier.',
  notAdmitted: 'Le serveur de l’équipe ne connaît pas encore cet ordinateur. Un administrateur doit d’abord ouvrir Project OS et échanger.',
  gone: 'Le serveur de l’équipe n’accepte plus d’envoi de cet ordinateur : il a été retiré de l’équipe.',
  doorClosed: 'L’invitation n’est plus sur le serveur de l’équipe. Demandez un nouveau code à un administrateur.',
  denied: 'Le serveur de l’équipe a refusé cet envoi.',
  locked: 'Ouvrez le coffre à mots de passe de cet ordinateur pour reprendre les échanges de l’équipe.',
  full: 'Le serveur de l’équipe n’a plus assez de place. Prévenez la personne qui le gère.',
  relay: 'Le relais placé devant le serveur de l’équipe refuse les gros envois. Prévenez la personne qui le gère : il doit accepter 512 Mo.',
  renamed: 'Le serveur de l’équipe ne se reconnaît pas à cette adresse : elle a sans doute changé. Demandez la nouvelle à la personne qui le gère.',
  broken: 'Le serveur de l’équipe a rencontré une erreur. Project OS réessaiera.',
} as const;
export type TeamServerCause = keyof typeof TEAM_SERVER_CAUSES;

const KINDS: Partial<Record<TeamServerCause, TeamProblemKind>> = { unreachable: 'unreachable', newer: 'needsUpdate', noTeam: 'unreachable', otherTeam: 'otherTeam', gone: 'readOnly', denied: 'readOnly', full: 'full' };
export const serverProblem = (why: TeamServerCause): { kind: TeamProblemKind; message: string } => ({ kind: KINDS[why] ?? 'other', message: TEAM_SERVER_CAUSES[why] });

/** Le serveur ne sert pas pour l'instant : le contrat dit `away`, `why` dit pourquoi. */
export class TeamServerAway extends TeamTransportError {
  constructor(readonly why: TeamServerCause) {
    super('away', TEAM_SERVER_CAUSES[why]);
  }
}
/** La même raison, pour un geste de la personne. */
export const teamServerRefusal = (cause: TeamServerCause): PosError => new PosError(cause === 'address' ? 'VALIDATION' : 'NOT_FOUND', TEAM_SERVER_CAUSES[cause], { reason: 'teamServer', cause });
