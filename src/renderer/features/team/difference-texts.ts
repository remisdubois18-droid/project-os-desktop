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

/** L'annonce en tête de tout écran s'arrête dès que la personne a relu : la page « Équipe » dit la suite. */
export const isToAnnounce = (differences: readonly TeamDifferenceView[] | undefined): boolean => differences?.some((d) => d.step === 'found') ?? false;

/** Que faire, selon ce qui a déjà été fait ici. */
export function differenceAdvice(differences: readonly TeamDifferenceView[]): string {
  if (differences.some((d) => d.step === 'found')) return 'Ils ont pourtant reçu les mêmes envois. Cet ordinateur peut tout relire, puis comparer de nouveau. Rien n’est perdu.';
  if (differences.some((d) => d.step === 'still')) return 'Cet ordinateur a tout relu, et l’écart est toujours là. Faites la même chose sur l’autre ordinateur. S’il reste encore, modifiez l’élément en cause : la saisie la plus récente vaudra pour tous.';
  return 'Cet ordinateur a tout relu. La comparaison se refera toute seule quand l’autre ordinateur aura échangé à son tour.';
}

/** Une ligne par projet et par ordinateur ; le nom de l'ordinateur seulement s'il y en a plusieurs. */
export function differenceLine(d: TeamDifferenceView, isAlone: boolean): string {
  const more = d.what.length - SAID;
  const what = `${d.what.slice(0, SAID).join(', ')}${more > 0 ? ` et ${more} autre${more > 1 ? 's' : ''}` : ''}`;
  return `${isAlone ? '' : `${quoted(d.label)} (${d.memberName}), `}${d.projectName === null ? 'réglages de l’équipe' : `projet ${quoted(d.projectName)}`} : ${what}.`;
}
