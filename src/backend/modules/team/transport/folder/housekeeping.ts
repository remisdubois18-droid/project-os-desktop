/**
 * Ménage d'une portée (D-534) : quels lots peuvent partir, et quand faire un instantané. Fonctions pures, pour tout transport. Les dates viennent
 * toutes de l'horloge du transport (`TeamSign.at`), jamais de celle d'un poste.
 */
import type { TeamHead, TeamSeen, TeamSign } from '../../../../../core/contracts/team';

/** Un ordinateur sans signe depuis ce délai ne retient plus rien : il repartira d'un instantané. */
export const ABSENT_AFTER_MS = 90 * 24 * 3600_000;
/** Lots reçus depuis le dernier instantané : un ordinateur désigné en fait un ; au double, n'importe lequel. */
export const SNAPSHOT_EVERY = 500;
/** Instantanés gardés : si l'un est abîmé, l'autre et les lots restants suffisent encore. */
export const SNAPSHOTS_KEPT = 2;

export interface Situation {
  scope: string;
  /** Ordinateurs qui ont droit à cette portée aujourd'hui. */
  devices: ReadonlySet<string>;
  signs: readonly TeamSign[];
  /** Instantanés contrôlés (signature et droit de leur auteur) : dernier lot de chaque ordinateur qu'ils contiennent. */
  snapshots: readonly TeamSeen[];
}

const time = (s: TeamSign): number => Date.parse(s.at);
/**
 * Ordinateurs admis qui ont donné signe récemment. L'heure de référence est le dernier signe de `me` : il vient de l'écrire, et la date d'un autre
 * fichier se choisit librement. Sans lui, personne n'est tenu pour absent.
 */
function present({ devices, signs }: Situation, me: string): TeamSign[] {
  const mine = signs.find((s) => s.deviceId === me);
  return signs.filter((s) => devices.has(s.deviceId) && (mine === undefined || time(mine) - time(s) <= ABSENT_AFTER_MS));
}
/** Lots de tous qu'un instantané contient : plus il en a, plus il est récent. */
const reach = (seen: TeamSeen): number => Object.values(seen).reduce((n, v) => n + v, 0);
const newestFirst = ({ snapshots }: Situation): TeamSeen[] => [...snapshots].sort((a, b) => reach(b) - reach(a));

/** Dernier lot de `me` qui peut partir ; 0 : aucun. Tous les ordinateurs présents l'ont reçu, et les deux instantanés les plus récents le contiennent. */
export function retirableUpTo(at: Situation, me: string): number {
  const kept = newestFirst(at).slice(0, SNAPSHOTS_KEPT);
  if (kept.length < SNAPSHOTS_KEPT) return 0;
  const others = present(at, me).filter((s) => s.deviceId !== me);
  return Math.min(...kept.map((seen) => seen[me] ?? 0), ...others.map((s) => s.received[at.scope]?.[me] ?? 0));
}

/** Cet ordinateur doit-il faire un instantané de la portée ? À ne demander que s'il a le droit d'en signer un ; `makers` : ceux qui l'ont. */
export function snapshotDue(at: Situation, heads: readonly TeamHead[], me: string, makers: ReadonlySet<string>): boolean {
  const seen = newestFirst(at)[0] ?? {};
  const since = heads.filter((h) => h.scope === at.scope).reduce((n, h) => n + Math.max(0, h.seq - (seen[h.deviceId] ?? 0)), 0);
  if (since < SNAPSHOT_EVERY) return false;
  const first = present(at, me).map((s) => s.deviceId).filter((id) => makers.has(id)).sort()[0];
  return first === undefined || first === me || since >= 2 * SNAPSHOT_EVERY;
}
