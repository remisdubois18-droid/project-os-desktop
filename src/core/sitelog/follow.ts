/**
 * L'élément qui suit un incident du journal (D-1498) : reconnu par la phrase que « Suivre… » écrit dans sa description, donc encore après un
 * changement de titre, une suite écrite sur la même ligne ou une date de journée corrigée ; par le titre proposé si la méthode n'a pas de
 * description ou si la phrase a été effacée.
 */
import type { Item } from '../contracts/entities';
import { formatDateFr } from '../domain/dates';
import { cutText } from '../domain/text';
import type { SiteDay } from './compute';
import { textLines } from './crew';

/** Un titre d'élément tient 200 signes, date comprise. */
const INCIDENT_CHARS = 185;
const NOTE = 'Incident noté dans le journal de chantier';
/** La référence de la journée manque dans les phrases écrites par la 0.10.12. */
const PHRASE = new RegExp(`^${NOTE}(?: le (\\d\\d/\\d\\d/\\d{4}))?(?: \\(([^()]+)\\))? : (.*)$`);
type Day = Pick<SiteDay, 'date' | 'ref'> & Partial<Pick<SiteDay, 'incidents'>>;

/** La date distingue deux incidents décrits pareil. */
export const incidentTitle = (d: Day, incident: string): string => `${cutText(incident, INCIDENT_CHARS).trim()} (${d.date ? formatDateFr(d.date) : d.ref})`;
export const incidentNote = (d: Day, incident: string): string => `${NOTE}${d.date ? ` le ${formatDateFr(d.date)}` : ''} (${d.ref}) : ${incident}`;

/** « Fuite » se lit au début de « Fuite. Plombier appelé », pas de « Fuites ». */
const begins = (text: string, incident: string): boolean => text.startsWith(incident) && !/^[\p{L}\p{N}]/u.test(text.slice(incident.length));

export function incidentFollower(items: readonly Item[], typeKey: string | undefined, descriptionField: string | undefined): (d: Day, incident: string) => Item | undefined {
  const byTitle = new Map<string, Item>();
  const notes: { date: string | undefined; ref: string | undefined; text: string; item: Item }[] = [];
  for (const i of items) {
    if (i.deletedAt || i.typeKey !== typeKey) continue;
    if (!byTitle.has(i.title)) byTitle.set(i.title, i);
    for (const line of textLines(descriptionField ? i.fields[descriptionField] : null)) {
      const said = PHRASE.exec(line);
      if (said) notes.push({ date: said[1], ref: said[2], text: said[3]!, item: i });
    }
  }
  return (d, incident) => {
    const date = d.date ? formatDateFr(d.date) : null;
    // Deux incidents du même jour peuvent commencer pareil (« Fuite », « Fuite au sous-sol ») : la phrase est celle du plus long.
    const longer = (d.incidents ?? []).filter((x) => x.length > incident.length && x.startsWith(incident));
    return (
      notes.find((n) => (n.ref === d.ref || n.date === date) && begins(n.text, incident) && !longer.some((x) => begins(n.text, x)))?.item ?? byTitle.get(incidentTitle(d, incident))
    );
  };
}
