/**
 * Ce qui attend pour une raison déjà certaine (D-618) : une heure fausse ou un Project OS plus récent se disent dès le premier passage, avec
 * l'ordinateur en cause. Les autres attentes, elles, finissent le plus souvent seules.
 */
import type { TeamProblemKind } from '../../../../core/contracts/api/team';
import type { TeamState } from '../../../../core/team/acts';

export interface TeamHeld {
  /** Ordinateurs dont les envois viennent d'un Project OS plus récent. */
  newer: string[];
  /** Ordinateurs dont les envois portent une heure en avance sur celle d'ici. */
  ahead: string[];
  /** Les dernières saisies d'ici portent une heure à venir : elles ne partiront pas avant (ISO). */
  until: string | null;
}

/** « l'ordinateur « Portable » (Ana) » ; `null` : pas encore connu ici. */
export function deviceNamed(state: TeamState | null | undefined, deviceId: string): string | null {
  const device = state?.listDevices().find((d) => d.device.id === deviceId)?.device;
  const member = device && state?.listMembers().find((m) => m.id === device.memberId);
  return device && member ? `l’ordinateur « ${device.label} » (${member.name})` : null;
}

export function heldProblem({ newer, ahead, until }: TeamHeld, state: TeamState | null | undefined): { kind: TeamProblemKind; message: string } | null {
  const named = (ids: string[]): string => deviceNamed(state, ids[0]!) ?? 'un autre ordinateur de l’équipe';
  if (newer.length > 0)
    return { kind: 'needsUpdate', message: `Des envois de ${named(newer)} viennent d’une version plus récente de Project OS. Mettez Project OS à jour sur cet ordinateur : ils arriveront ensuite.` };
  // En retard sur plusieurs, ou sur ses propres dates : c'est l'heure d'ici qui est fausse.
  if (ahead.length > 1 || (ahead.length > 0 && until !== null))
    return { kind: 'clock', message: `L’heure de cet ordinateur est en retard sur celle de ${named(ahead)}. Réglez-la dans Windows : les envois de l’équipe arriveront ensuite.` };
  if (ahead.length > 0)
    return { kind: 'clock', message: `L’heure de ${named(ahead)} est en avance sur celle de cet ordinateur. Vérifiez les deux, puis réglez dans Windows celle qui est fausse. Ses envois attendent.` };
  if (until === null) return null;
  const at = new Date(until);
  const when = `le ${at.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })} à ${at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  return { kind: 'clock', message: `L’heure de cet ordinateur a reculé. Si elle est juste maintenant, vos dernières modifications partiront toutes seules ${when}. Sinon, réglez-la dans Windows.` };
}
