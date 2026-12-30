/** Mots d'un écart entre deux ordinateurs (D-1360). */
import type { TeamDifferenceView } from '../../../core/contracts/api/team';
import { quoted } from './team-texts';

/** Au-delà, une longue liste ne dirait rien de plus. */
const SAID = 4;

export function differenceTitle(differences: readonly TeamDifferenceView[]): string {
  const [first] = differences;
  const isOne = new Set(differences.map((d) => d.deviceId)).size === 1;
  return isOne && first ? `Cet ordinateur et ${quoted(first.label)} (${first.memberName}) ne montrent pas la même chose` : 'Cet ordinateur et plusieurs autres ne montrent pas la même chose';
}

/** Une ligne par projet et par ordinateur ; le nom de l'ordinateur seulement s'il y en a plusieurs. */
export function differenceLine(d: TeamDifferenceView, isAlone: boolean): string {
  const more = d.what.length - SAID;
  const what = `${d.what.slice(0, SAID).join(', ')}${more > 0 ? ` et ${more} autre${more > 1 ? 's' : ''}` : ''}`;
  return `${isAlone ? '' : `${quoted(d.label)} (${d.memberName}), `}${d.projectName === null ? 'réglages de l’équipe' : `projet ${quoted(d.projectName)}`} : ${what}.`;
}
