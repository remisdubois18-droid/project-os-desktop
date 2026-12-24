/**
 * Ce que « membres et clés » (D-533) attend des lots voisins : le registre des lots (relevé et application, D-532) et la place de l'équipe
 * (dossier partagé, D-534). Chacun s'attache à l'ouverture de l'Espace de travail (`attachTeamPorts`).
 *
 * Un passage d'échange se mène ainsi, par qui tient la boucle :
 * 1. demande d'entrée en attente (`membership.self()?.status === 'joining'`) : seulement `entrance.pass(transport, signal)` ;
 * 2. `renewal.pass(transport, signal)` avant tout envoi : une base restaurée prend une identité neuve ;
 * 3. envoi et réception des lots ; chaque lot de la portée « équipe » reçu passe par `membership.verify`, puis `membership.receive` dans la
 *    transaction qui le garde. Un lot de lignes de cette portée, reçu ou écrit ici, y passe aussi, sans acte ;
 * 4. `membership.settle()`, puis `entrance.pass(transport, signal)`, puis un envoi s'il reste des lots.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { TeamAct, TeamCut, TeamHead, TeamHeads, TeamScope, TeamTransport } from '../../../../core/contracts/team';
import type { TeamActOp } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import type { DeviceIdentity } from '../keys/identity';
import type { PendingAct, ScopeKey } from '../keys/scope-keys';

/** Registre des lots, fourni par le lot 2. */
export interface TeamLog {
  /**
   * Les lots suivants d'ici sont ceux de cet ordinateur, dans cette équipe. Une autre équipe que la précédente : le registre repart de zéro. La même,
   * même après une demande d'entrée abandonnée, ou sous une identité neuve : il garde tout, et redonne sous elle les saisies mises de côté par `recover`. Dans la transaction de l'appelant.
   */
  begin(at: { teamId: string; deviceId: string }): void;
  /** L'ordinateur d'avant reprend la main dans la même équipe, sans rien avoir à renvoyer de ce que le registre a de lui. Dans la transaction de l'appelant. */
  takeBack(at: { teamId: string; deviceId: string }): void;
  /** Plus d'équipe ici : le registre est vidé, les données restent telles que l'écran les montre. Dans la transaction de l'appelant. */
  end(): void;
  /** Numéro, date et lots reçus du prochain lot de la portée « équipe » ; ne réserve rien. `seen` : liste entière, hors ses propres lots. */
  draft(): Pick<TeamActOp, 'seq' | 'stamp' | 'seen'>;
  /** Écrit, dans la transaction de l'appelant, le lot annoncé par `draft`, fermé avec `key` (`sealOp`) et prêt à partir. */
  write(lot: { method: string; acts: readonly TeamAct[]; memberId: string; identity: DeviceIdentity; key: ScopeKey }): TeamActOp;
  /** Empreinte d'un lot de cet ordinateur ; `null` : le registre ne l'a pas. */
  ownDigest(scope: string, seq: number): string | null;
  /** Base en retard sur ce que cet ordinateur a déjà déposé : reprend ces lots, et met de côté les siens, jamais partis, qui portent les mêmes numéros. */
  recover(heads: readonly TeamHead[], transport: TeamTransport, signal: AbortSignal): Promise<void>;
  /** Dépose tout ce qui attend sous l'identité d'ici, dans toutes les portées ; lève si tout n'est pas parti. */
  send(transport: TeamTransport, signal: AbortSignal): Promise<void>;
  /** Reste-t-il un lot numéroté sous l'identité d'ici, pas encore déposé ? */
  waiting(): boolean;
  /** Portées où des lots de cet ordinateur ont été refusés ici, sans dépasser le numéro `until`. */
  refusedFrom(deviceId: string, until: (scope: string) => number): TeamScope[];
  /**
   * Dernier lot reçu ici de chaque ordinateur dans cette portée, signature et suite contrôlées, refusés compris ; `null` : portée non suivie ici. Jamais
   * ce que le transport annonce : un retrait cite ces lots, et une annonce fausse laisserait la personne retirée continuer à écrire.
   */
  received(scope: string): TeamHeads | null;
  /** Dernier lot tenu ici de cet ordinateur, projet par projet, que la portée soit lue, contrôlée ou pas encore parcourue en entier. */
  heldFrom(deviceId: string): TeamCut;
  /** Empreinte du lot tenu ici sous ce numéro ; `null` : il n'y est pas. */
  digestOf(scope: string, head: { deviceId: string; seq: number }): string | null;
  /**
   * Actes des lots de l'équipe reçus et contrôlés, mais pas encore jugés, ou encore fermés si `keyOf` a leur clé. Ils ne changent pas l'équipe ; une clé
   * remise ou la preuve d'un double s'y contrôle pourtant seule, et peut lever ce qui les retient. `mark` : change avec eux.
   */
  pending(): { mark: string; acts(keyOf: (keyId: string) => Uint8Array | null): PendingAct[] };
  /** Clés qui ont fermé les lots des autres reçus dans cette portée. */
  closers(scope: string): readonly string[];
}

/** Place de l'équipe, fournie par le lot 4 (dossier partagé), puis par le petit serveur. Ses refus sont des `PosError` lisibles. */
export interface TeamPlaces {
  /** `folderPath` : dossier partagé, ou adresse d'un petit serveur (`openTeamPlace`). Ouvre cette place sans rien retenir. `empty` : aucune équipe n'y échange ; `team` : il y en a une, celle de `teamId` s'il est donné. */
  open(folderPath: string, expect: 'empty' | 'team', at: { teamId: string | null; deviceId: string | null }): Promise<TeamTransport>;
  /** Équipe dont cette place a été marquée d'ici sans que la création aboutisse : la reprendre, sinon la place serait celle d'une autre. */
  unfinished(folderPath: string): string | null;
  /** Retient cette place pour la suite, dans la transaction de l'appelant. */
  adopt(folderPath: string): void;
  /** Oublie la place, dans la transaction de l'appelant, sauf si c'est celle de l'équipe que cet ordinateur garde. */
  forget(): void;
  /** Premier lot d'équipe de chacun de ces ordinateurs, si la place en annonce un : `null`, annoncé mais illisible pour le moment. Rien si la place ne répond pas. */
  firstLots(of: readonly string[]): Promise<ReadonlyMap<string, Uint8Array | null> | null>;
  /** Demande un passage bientôt ; sans attente. */
  soon(): void;
  /** Un mot de plus à la place réglée, si elle répond : au plus quelques secondes, et sans jamais lever. */
  aside(work: (transport: TeamTransport, signal: AbortSignal) => Promise<unknown>): Promise<void>;
  /** Dernier signe connu ici d'un ordinateur, sans toucher au réseau. */
  lastSeenAt(deviceId: string): string | null;
}

/** Fiches de personnes des membres (D-539). Dans la transaction de l'appelant. */
export interface TeamCards {
  /** Fiche de cette personne dans la liste d'ici, ajoutée au besoin ; `null` : pas de liste. */
  cardOf(name: string, personId: string | null): string | null;
  /** La donne à toute l'équipe. */
  share(personId: string): void;
  /** Change le nom de cette fiche (D-549) ; pas dans la liste d'ici : sans effet. */
  rename(personId: string, name: string): void;
}

/** Noms des membres (D-549), pour « À vérifier ». */
export interface TeamNaming {
  /** Nomme la personne et sa fiche, avec les mêmes contrôles que depuis la page Équipe. Dans la transaction de l'appelant. */
  rename(memberId: string, name: string): void;
}

export interface TeamPorts {
  naming: TeamNaming;
  log: TeamLog;
  cards: TeamCards;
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
export const teamCards = (session: WorkspaceSession): TeamCards | null => attached.get(session)?.cards ?? null;
export const lastSeenAt = (session: WorkspaceSession, deviceId: string): string | null => attached.get(session)?.places?.lastSeenAt(deviceId) ?? null;
