/**
 * Ce que « membres et clés » (D-533) attend des lots voisins : le registre des lots (relevé et application, D-532) et la place de l'équipe
 * (dossier partagé, D-534). Chacun s'attache à l'ouverture de l'Espace de travail (`attachTeamPorts`).
 *
 * Un passage d'échange se mène ainsi, par qui tient la boucle :
 * 1. demande d'entrée en attente (`membership.self()?.status === 'joining'`) : seulement `entrance.pass(transport, signal)` ;
 * 2. `renewal.pass(transport, signal)` avant tout envoi : une base restaurée prend une identité neuve ;
 * 3. envoi et réception des lots ; chaque lot de la portée « équipe » reçu passe par `membership.verify`, puis `membership.receive` dans la
 *    transaction qui le garde ;
 * 4. `membership.settle()`, puis `entrance.pass(transport, signal)`, puis un envoi s'il reste des lots.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { TeamAct, TeamHead, TeamSeen, TeamTransport } from '../../../../core/contracts/team';
import type { TeamActOp } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import type { DeviceIdentity } from '../keys/identity';
import type { ScopeKey } from '../keys/scope-keys';

/** Registre des lots, fourni par le lot 2. */
export interface TeamLog {
  /**
   * Les lots suivants d'ici sont ceux de cet ordinateur, dans cette équipe. Une autre équipe que la précédente : le registre repart de zéro. La même,
   * sous une identité neuve : il garde tout, et redonne sous elle les saisies mises de côté par `recover`. Dans la transaction de l'appelant.
   */
  begin(at: { teamId: string; deviceId: string }): void;
  /** Numéro, date et lots reçus du prochain lot de la portée « équipe » ; ne réserve rien. `seen` : liste entière, hors ses propres lots. */
  draft(): Pick<TeamActOp, 'seq' | 'stamp' | 'seen'>;
  /** Écrit, dans la transaction de l'appelant, le lot annoncé par `draft`, fermé avec `key` (`sealOp`) et prêt à partir. */
  write(lot: { method: string; acts: readonly TeamAct[]; memberId: string; identity: DeviceIdentity; key: ScopeKey }): TeamActOp;
  /** Dernier lot reçu de chaque ordinateur, les siens compris, par clé texte de portée. */
  received(): Record<string, TeamSeen>;
  /** Empreinte d'un lot de cet ordinateur ; `null` : le registre ne l'a pas. */
  ownDigest(scope: string, seq: number): string | null;
  /** Base en retard sur ce que cet ordinateur a déjà déposé : reprend ces lots, et met de côté les siens, jamais partis, qui portent les mêmes numéros. */
  recover(heads: readonly TeamHead[], transport: TeamTransport, signal: AbortSignal): Promise<void>;
  /** Dépose ce qui attend dans la portée « équipe » ; lève si tout n'est pas parti. */
  send(transport: TeamTransport, signal: AbortSignal): Promise<void>;
}

/** Place de l'équipe, fournie par le lot 4 (dossier partagé), puis par le petit serveur. Ses refus sont des `PosError` lisibles. */
export interface TeamPlaces {
  /** Ouvre ce dossier sans rien retenir. `empty` : aucune équipe n'y échange ; `team` : il y en a une, celle de `teamId` s'il est donné. */
  open(folderPath: string, expect: 'empty' | 'team', at: { teamId: string | null; deviceId: string | null }): Promise<TeamTransport>;
  /** Retient ce dossier pour la suite, dans la transaction de l'appelant. */
  adopt(folderPath: string): void;
  /** Oublie la place, dans la transaction de l'appelant. */
  forget(): void;
  /** Demande un passage bientôt ; sans attente. */
  soon(): void;
  /** Dernier signe connu ici d'un ordinateur, sans toucher au réseau. */
  lastSeenAt(deviceId: string): string | null;
}

export interface TeamPorts {
  log: TeamLog;
  places: TeamPlaces;
}

const attached = new WeakMap<WorkspaceSession, Partial<TeamPorts>>();

export function attachTeamPorts(session: WorkspaceSession, ports: Partial<TeamPorts>): void {
  attached.set(session, { ...attached.get(session), ...ports });
}

export function teamPort<K extends keyof TeamPorts>(session: WorkspaceSession, port: K): TeamPorts[K] {
  const found = attached.get(session)?.[port];
  if (!found) throw new PosError('UNSUPPORTED', 'Le travail en équipe n’est pas disponible dans cette version. Rien n’a changé.');
  return found as TeamPorts[K];
}
export const lastSeenAt = (session: WorkspaceSession, deviceId: string): string | null => attached.get(session)?.places?.lastSeenAt(deviceId) ?? null;
