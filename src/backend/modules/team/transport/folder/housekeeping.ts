/**
 * Ménage du dossier d'équipe (D-534) : quels lots peuvent partir, et quand faire un instantané. Fonctions pures. Toutes les dates viennent de
 * l'horloge du serveur (`DeviceSigns.lastSign`), jamais de celle d'un poste.
 */
import type { TeamHead } from '../../../../../core/contracts/team';
import type { DeviceSigns } from './transport';

/** Un ordinateur sans signe depuis ce délai ne retient plus rien : il repartira d'un instantané. */
export const ABSENT_AFTER_MS = 90 * 24 * 3600_000;
/** Lots reçus depuis le dernier instantané : un ordinateur désigné en fait un ; au double, n'importe lequel. */
export const SNAPSHOT_EVERY = 500;

export interface Situation {
  scope: string;
  /** Ordinateurs qui ont droit à cette portée aujourd'hui. */
  devices: ReadonlySet<string>;
  signs: readonly DeviceSigns[];
}

const latest = (signs: readonly DeviceSigns[]): number => Math.max(0, ...signs.map((s) => s.lastSign ?? 0));
const present = ({ devices, signs }: Situation): DeviceSigns[] => signs.filter((s) => devices.has(s.deviceId) && s.lastSign !== null && latest(signs) - s.lastSign <= ABSENT_AFTER_MS);

/** Lots de tous qu'un instantané contient : plus il en a, plus il est récent. */
const reach = (seen: Readonly<Record<string, number>>): number => Object.values(seen).reduce((n, v) => n + v, 0);
const snapshotsOf = (at: Situation) => at.signs.filter((s) => at.devices.has(s.deviceId)).flatMap((s) => s.scopes[at.scope]?.snapshots ?? []).sort((a, b) => reach(b.seen) - reach(a.seen));

/**
 * Dernier lot de `me` qui peut partir ; 0 : aucun. Il faut que tous les ordinateurs présents l'aient appliqué, et que les deux instantanés les
 * plus récents le contiennent : si l'un est abîmé, l'autre et les lots restants suffisent encore.
 */
export function retirableUpTo(at: Situation, me: string): number {
  const kept = snapshotsOf(at).slice(0, 2);
  if (kept.length < 2) return 0;
  const others = present(at).filter((s) => s.deviceId !== me);
  return Math.min(...kept.map((s) => s.seen[me] ?? 0), ...others.map((s) => s.received[at.scope]?.[me] ?? 0));
}

/** Cet ordinateur doit-il faire un instantané de la portée ? */
export function snapshotDue(at: Situation, heads: readonly TeamHead[], me: string): boolean {
  const seen = snapshotsOf(at)[0]?.seen ?? {};
  const since = heads.filter((h) => h.scope === at.scope).reduce((n, h) => n + Math.max(0, h.seq - (seen[h.deviceId] ?? 0)), 0);
  if (since < SNAPSHOT_EVERY) return false;
  const first = present(at).map((s) => s.deviceId).sort()[0];
  return first === undefined || first === me || since >= 2 * SNAPSHOT_EVERY;
}
