/**
 * Ce que la boucle d'échange (`exchange.ts`) demande au reste du mode équipe (D-534). Le journal des lots (D-532) et les clés (D-533) le remplissent ;
 * la boucle ne connaît ni la base, ni le chiffrement, ni les droits, et sert pareil au dossier partagé et au petit serveur.
 *
 * Les gestes sont **synchrones**, sauf `prepare` et `tend` : la boucle attend qu'aucune opération en plusieurs étapes ne soit ouverte, puis les appelle
 * d'un trait, hors de tout geste de l'écran. Chacun écrit dans sa propre transaction. L'état de la base fait foi : un passage coupé n'importe où
 * se rejoue en entier, sans double.
 */
import type { TeamFilesLeft } from '../../../../core/contracts/api/team';
import type { TeamHead, TeamSeen, TeamTransport } from '../../../../core/contracts/team';
import type { SameView } from '../changes/same-view';
import type { TeamHeld } from './held';
import type { Incoming } from './incoming';

/** Suite de lots de cet ordinateur, dans une portée. */
export interface OutgoingLots {
  scope: string;
  /** Numéro du premier. */
  from: number;
  /** Octets exacts des enveloppes, tels que gardés : un nouvel essai redépose les mêmes. */
  envelopes: readonly Uint8Array[];
  /** Ceux d'avant ont été effacés pour de bon, et la place ne les a plus : la suite repart après eux (D-546). */
  afterErased?: boolean;
}

/** Ce que la place n'a plus d'un autre ordinateur, et que celui-ci a reçu. */
export interface MissingLots {
  scope: string;
  deviceId: string;
  signKey: string;
  from: number;
  /** Il a quitté l'équipe, ou c'est une ancienne identité d'ici : il ne les redéposera pas. */
  isGone: boolean;
}

/** Ce que cet ordinateur peut remettre si un fichier s'abîme (D-1213) : ses lots, et ceux d'un ordinateur parti. `to` : le dernier. */
export interface MendableLots extends Omit<MissingLots, 'from'> {
  to: number;
  isOwn: boolean;
}

export interface OwnLots {
  /** Dernier lot écrit ici. */
  made: number;
  /** Dernier lot dont le dépôt est noté ; 0 : aucun. Et son empreinte. */
  deposited: number;
  sha256: string | null;
}

/**
 * Mène `fn`, synchrone, dans la base : après toute opération en plusieurs étapes de l'écran, et hors d'elle, sinon son annulation emporterait ce qui a
 * été échangé. Lève si l'Espace de travail est fermé.
 */
export type InBase = <T>(fn: () => T) => Promise<T>;

export interface TeamLedger {
  /**
   * Lots pas encore déposés, une suite par portée, 32 Mo au plus par suite. La boucle redemande jusqu'à une liste vide. La portée « équipe » d'abord,
   * si un lot d'une autre portée dépend de ses actes.
   */
  outgoing(): OutgoingLots[];
  /** Déposés jusqu'à `last` compris, dans cette portée. */
  deposited(scope: string, last: number): void;
  /** Le transport n'a que les lots jusqu'à `last` (dossier restauré) : les suivants sont à redéposer. */
  rewind(scope: string, last: number): void;
  /** Ce que cet ordinateur a écrit, par portée : comparé à chaque passage à ce que le transport en a. Portée sans lot : absente. */
  own(): Record<string, OwnLots>;
  /**
   * Le transport a, sous des numéros de cet ordinateur, autre chose que ce qu'il connaît. `envelopes` : ce qui s'y trouve, à partir de `from`.
   * `forked` : l'une est signée de sa clé et n'est pas la sienne : base restaurée ou copiée ; cette identité ne dépose plus rien (`outgoing` ne
   * rend plus rien) et le journal en reprend une neuve. `foreign` : aucune n'est signée de sa clé, quelqu'un a écrit à sa place dans le dossier ; son
   * identité reste bonne. `same` : rien ne diffère.
   */
  compare(scope: string, from: number, envelopes: readonly Uint8Array[]): 'same' | 'forked' | 'foreign';

  /** Place perdue ou vidée (D-546) : ce qui y manque des autres, et que cet ordinateur peut remettre. */
  missing?(heads: readonly TeamHead[]): MissingLots[];
  /** Ces lots, tels que leur auteur les a signés, 32 Mo au plus ; vide : plus rien à remettre. */
  resend?(lots: Pick<MissingLots, 'scope' | 'deviceId' | 'from'>): readonly Uint8Array[];
  /** Lots déposés que cet ordinateur saurait remettre à l'identique avec `resend`, hors de tout passage. */
  mendable?(): MendableLots[];

  /**
   * Premier numéro à lire chez cet ordinateur ; `null` : rien (tout est reçu, portée inconnue ou sans clé, ordinateur retiré, cet ordinateur-ci).
   * Demandé de nouveau après chaque remise.
   */
  next(head: TeamHead): number | null;
  /** Tout ce qui compte de cet ordinateur écarté est reçu : un lot suivant, absent ou abîmé, ne se signale pas et ne s'attend pas. */
  isPast?(head: TeamHead): boolean;
  /**
   * Juge et applique des lots lus, dans l'ordre, à partir de `from`. Un lot fautif est refusé et **compté comme reçu** ; un lot qui attend un autre
   * ordinateur est gardé, et compté aussi. Si `next` n'avance pas après cela, la boucle laisse cet ordinateur jusqu'au passage suivant.
   */
  receive(scope: string, deviceId: string, from: number, envelopes: readonly Uint8Array[]): void;
  /** Les lots attendus ont été retirés par le ménage : il faut un instantané, à prendre dans `tend`. */
  needsSnapshot(head: TeamHead): void;

  /**
   * Ce que cet ordinateur a reçu et jugé, par portée : dit aux autres après chaque passage qui a apporté quelque chose. `null` : pas encore admis, il ne
   * dit rien. Son premier signe apprend à qui l'a invité que la réponse est arrivée.
   */
  received(): Record<string, TeamSeen> | null;
  /**
   * Pour l'écran, sans calcul long : lots faits ici et pas déposés ; lots reçus qui en attendent un autre ; fichiers qui restent, s'il y en a.
   * `filesLeft` : le passage des fichiers n'est pas fini.
   */
  counts(): { toSend: number; waiting: number; filesLeft?: boolean; files?: TeamFilesLeft };
  /** Ce qui attend pour une raison certaine ; `null` : rien. */
  held?(): TeamHeld | null;

  /**
   * Avant les dépôts : les contenus que citent les lots à déposer (`putBlob`). Un lot ne cite ainsi jamais un contenu absent. Toute lecture
   * ou écriture de la base y passe par `local`. `incoming` : à qui dire où en est ce qui s'y lit encore, comme un projet qui vient de s'ouvrir ici.
   */
  prepare?(transport: TeamTransport, signal: AbortSignal, local: InBase, incoming?: Incoming): Promise<void>;
  /** Cet ordinateur échange désormais ailleurs : il le laisse écrit à cette place. */
  leave?(transport: TeamTransport, signal: AbortSignal): Promise<void>;
  /** Noms sous lesquels un tel mot se pose, par n'importe quel ordinateur : ils ne suivent pas l'équipe à une autre place. */
  localNames?(): ReadonlySet<string>;
  /** Personne qui a laissé un tel mot à la place d'ici ; `null` : aucune. */
  gone?(): string | null;
  /** La personne demande un échange : le prochain passage relit ces mots, sans attendre leur heure. */
  lookAgain?(): void;
  /** Ce que les ordinateurs montrent, comparé, et la version de chacun (D-1360, D-1361). */
  readonly same?: Pick<SameView, 'seen' | 'readAgain'>;
  /** Après un passage : contenus reçus à prendre, demandes d'entrée, instantanés, ménage (`housekeeping.ts`). Mêmes règles. */
  tend?(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void>;
}
