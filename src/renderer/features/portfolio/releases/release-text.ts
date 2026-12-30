/** Phrases des mises en production et des périodes interdites, communes à la vue, à la feuille de route et à la fiche (D-1062 à D-1064). */
import type { PortfolioFreeze, PortfolioRelease } from '../../../../core/contracts/api/portfolio-releases';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { lineRef } from '../../../../core/domain/qualified-ref';
import { plural } from '../../../components/text';

/** « 9 h », « 21 h 30 », à l'heure de l'ordinateur. */
function hour(at: string): string {
  const d = new Date(at);
  const minutes = d.getMinutes();
  return `${d.getHours()} h${minutes === 0 ? '' : ` ${String(minutes).padStart(2, '0')}`}`;
}

/** « 12/01/2031 », « 12/01/2031, de 20 h à 23 h 30 », « du 12/01/2031 à 20 h au 13/01/2031 à 2 h ». */
export function releaseWhen(r: Pick<PortfolioRelease, 'start' | 'end' | 'from' | 'to'>): string {
  if (r.from === null || r.to === null) return r.start === r.end ? formatDateFr(r.start) : `du ${formatDateFr(r.start)} au ${formatDateFr(r.end)}`;
  const [first, last] = [toIsoDate(new Date(r.from)), toIsoDate(new Date(r.to))];
  // Un déroulé plus court que l'élément : ses jours d'abord, ses heures ensuite.
  const around = r.start < first || r.end > last ? `du ${formatDateFr(r.start)} au ${formatDateFr(r.end)}, déroulé ` : '';
  if (first !== last) return `${around}du ${formatDateFr(first)} à ${hour(r.from)} au ${formatDateFr(last)} à ${hour(r.to)}`;
  const day = around ? `le ${formatDateFr(first)}` : formatDateFr(first);
  return r.from === r.to ? `${around}${day}, à ${hour(r.from)}` : `${around}${day}, de ${hour(r.from)} à ${hour(r.to)}`;
}

export const freezeWhen = (f: Pick<PortfolioFreeze, 'startsOn' | 'endsOn'>): string => (f.startsOn === f.endsOn ? `le ${formatDateFr(f.startsOn)}` : `du ${formatDateFr(f.startsOn)} au ${formatDateFr(f.endsOn)}`);

/** « Tous les projets », « Portail, Paie », « Portail, Paie et 3 autres projets ». Un projet que la liste n'a pas est compté. */
export function freezeProjects(f: Pick<PortfolioFreeze, 'projectIds'>, nameOf: ReadonlyMap<string, string>): string {
  if (f.projectIds === null) return 'Tous les projets';
  if (f.projectIds.length === 0) return 'Aucun projet';
  const known = f.projectIds.flatMap((id) => nameOf.get(id) ?? []).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const shown = known.length > 4 ? known.slice(0, 3) : known;
  const rest = f.projectIds.length - shown.length;
  if (shown.length === 0) return plural(rest, 'projet absent de cet ordinateur ou dans la corbeille', 'projets absents de cet ordinateur ou dans la corbeille');
  return rest > 0 ? `${shown.join(', ')} et ${plural(rest, 'autre projet', 'autres projets')}` : shown.join(', ');
}

/** « PAIE JAL-2 Bascule » : la référence avec le code ou le nom de son projet. */
export const releaseName = (r: Pick<PortfolioRelease, 'ref' | 'title' | 'projectCode' | 'projectName'>): string => `${lineRef({ projectName: r.projectName, ...(r.projectCode ? { projectCode: r.projectCode } : {}) }, r.ref)} ${r.title}`;

/** Au-delà des premières, les rencontres se comptent. */
export const moreClashesText = (n: number): string[] => (n > 0 ? [`Et ${plural(n, 'autre au même moment', 'autres au même moment')}`] : []);

/** `hours` faux : aucune heure ne départage les deux. */
export const clashText = (name: string, hours: boolean): string => `${hours ? 'En même temps que' : 'Le même jour que'} ${name}`;
