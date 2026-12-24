/**
 * Combien d'ordinateurs une personne peut inscrire elle-même (D-533). Chaque ordinateur de l'équipe est cité par tous les autres, dont le nombre est
 * borné (`TEAM_LIMITS.devices`) : sans limite, un seul membre remplirait l'équipe, et son retrait lui-même ne pourrait plus s'écrire.
 *
 * Un ordinateur inscrit par un administrateur reçoit une part entière, lui compris. Il la partage avec ceux qu'il inscrit : le premier en prend la moitié,
 * le suivant la moitié du reste. La part d'un ordinateur ne dépend que des lots de ceux dont il vient : ce qui arrive plus tard ne la retire jamais, et tous
 * les postes admettent les mêmes.
 *
 * Un administrateur qui inscrit de nouveau un ordinateur déjà là lui rend une part entière, quand la sienne est épuisée.
 */
import type { TeamDevice } from '../contracts/team';
import type { TeamActOp } from './acts';

/** Assez pour six ordinateurs de suite, ou six inscrits par le même. */
export const DEVICE_SHARE = 64;
/** Ordinateurs que donne une part entière. */
const GIFTS = 6;

/** Parts données tour à tour par un ordinateur qui en tient `share` : 64 donne 32, 16, 8, 4, 2, 1, puis 0. */
export function shareOf(share: number, index: number): number {
  let left = share - 1;
  for (let i = 0; i < index; i++) left -= Math.ceil(left / 2);
  return Math.max(0, Math.ceil(left / 2));
}

export interface Admitted {
  /** Part de chaque ordinateur admis. */
  shares: ReadonlyMap<string, number>;
  /** Ordinateurs dont la part est épuisée, sans qu'ils aient tenté d'aller au-delà : une part de plus leur servirait. */
  spent: ReadonlySet<string>;
}

/**
 * Ordinateurs admis. `isCard` : la fiche est signée par sa propre clé. `isAdminAt` : l'auteur de ce lot était administrateur, d'après ce qu'il avait reçu en
 * l'écrivant.
 */
export function admittedDevices(ops: readonly TeamActOp[], root: string, isCard: (device: TeamDevice) => boolean, isAdminAt: (op: TeamActOp) => boolean): Admitted {
  // Un ordinateur peut signer une fiche pour deux personnes : chacune a sa part, et l'une ne retire rien à l'autre.
  const at = (deviceId: string, memberId: string): string => `${deviceId} ${memberId}`;
  /** Parts entières reçues d'administrateurs, et part reçue d'un autre ordinateur de la même personne. */
  const full = new Map<string, number>();
  const partial = new Map<string, number>();
  const shareAt = (key: string): number => Math.max(full.has(key) ? DEVICE_SHARE : 0, partial.get(key) ?? 0);
  // Une part de plus vient avant la sienne : aucun rang ne donne moins qu'avant.
  const giftOf = (key: string, index: number): number => {
    const whole = GIFTS * (full.get(key) ?? 0);
    return index < whole ? shareOf(DEVICE_SHARE, index % GIFTS) : shareOf(partial.get(key) ?? 0, index - whole);
  };
  const adding: { from: string; to: string; index: number }[] = [];
  const given = new Map<string, number>();
  // Le rang d'une inscription ne dépend que des lots de son auteur, jamais de l'ordre reçu ni des dates.
  for (const op of [...ops].sort((a, b) => a.seq - b.seq)) {
    const cards = op.acts.flatMap((act) => ((act.kind === 'device-add' || (act.kind === 'open' && op.sha256 === root)) && isCard(act.device) ? [act.device] : []));
    if (cards.length === 0) continue;
    const admin = op.sha256 === root || isAdminAt(op);
    for (const { id, memberId } of cards) {
      const to = at(id, memberId);
      if (admin) {
        full.set(to, (full.get(to) ?? 0) + 1);
        continue;
      }
      const from = at(op.deviceId, memberId);
      const index = given.get(from) ?? 0;
      given.set(from, index + 1);
      adding.push({ from, to, index });
    }
  }
  for (let again = true; again; ) {
    again = false;
    for (const { from, to, index } of adding) {
      const share = giftOf(from, index);
      if (share <= (partial.get(to) ?? 0)) continue;
      partial.set(to, share);
      again = true;
    }
  }
  const shares = new Map<string, number>();
  const spent = new Set<string>();
  for (const key of new Set([...full.keys(), ...partial.keys()])) {
    const id = key.split(' ')[0]!;
    shares.set(id, Math.max(shares.get(id) ?? 0, shareAt(key)));
    const next = given.get(key) ?? 0;
    if (giftOf(key, next) === 0 && (next === 0 || giftOf(key, next - 1) > 0)) spent.add(id);
  }
  return { shares, spent };
}
