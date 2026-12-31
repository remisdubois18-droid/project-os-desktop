/**
 * Deux choses au même moment, avec la même personne : programme d'un événement (D-1111) et sessions de formation (D-1375). Calcul pur ; un
 * horaire qui ne se lit pas n'est jamais deviné.
 */
import { dayNumber } from './dates';
import type { HoursSpan } from './hours-text';
import { CIVILITIES, nameKey } from './person-name';
import { foldText } from './text';

const DAY = 24 * 60;

/** Sans fin écrite, un temps ne tient que sa première minute. */
export const endOf = (s: HoursSpan) => s.end ?? s.start + 1;
const slotsOf = (s: HoursSpan) => s.slots ?? [{ start: s.start, end: endOf(s) }];
/** `days` : jours entre l'un et l'autre. Une séance « 22 h – 2 h » tient encore la salle le lendemain à 1 h (D-1260). */
export const meet = (a: HoursSpan, b: HoursSpan, days: number) => slotsOf(a).some((x) => slotsOf(b).some((y) => x.start < y.end + days * DAY && y.start + days * DAY < x.end));

/** Ce qui se tient plusieurs jours, aux mêmes heures chaque jour. */
export interface Held {
  date: string;
  end: string | null;
  span: HoursSpan | null;
}
/**
 * `time` : les heures se croisent. `day` : au moins un jour commun, mais une heure manque ou ne se lit pas, donc à vérifier. `null` : jamais
 * ensemble (D-1375).
 */
export function together(a: Held, b: Held): 'time' | 'day' | null {
  const [aFrom, aTo, bFrom, bTo] = [a.date, a.end ?? a.date, b.date, b.end ?? b.date].map(dayNumber) as [number, number, number, number];
  // Écart entre un jour de l'un et un jour de l'autre : la veille et le lendemain comptent, à cause de minuit.
  const gaps = [-1, 0, 1].filter((n) => n >= bFrom - aTo && n <= bTo - aFrom);
  if (a.span && b.span && gaps.some((n) => meet(a.span!, b.span!, n))) return 'time';
  if (!gaps.includes(0)) return null;
  // Sans fin écrite, ce qui commence le premier peut encore durer quand l'autre commence.
  const openBefore = (x: HoursSpan, y: HoursSpan) => x.end === null && x.start <= y.start;
  return !a.span || !b.span || openBefore(a.span, b.span) || openBefore(b.span, a.span) ? 'day' : null;
}

/** Une civilité seule (« M. et Mme Roux ») n'est pas un nom. */
const isCivility = (text: string): boolean => CIVILITIES.has(foldText(text).replace(/\.$/, ''));
/**
 * Ce qui est écrit dans un champ, morceau par morceau : « Alix Noir, Bruno », « Alix et Bruno ». `rank` : nombre de virgules ou de barres avant. Le
 * même nom a la même clé dans un sens ou dans l'autre, avec ou sans « M. » (D-1500).
 */
function namesIn(text: string): { name: string; rank: number; alone: boolean; full: boolean }[] {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .split(';')
    .flatMap((part) => {
      const said = part.split(/[,/]/).flatMap((p) => p.replace(/\s+/g, ' ').trim() || []);
      // « Alix Noir, chargée de mission » : sans majuscule, ce qui suit la virgule dit un métier.
      const names = said.flatMap((piece, rank) =>
        piece
          .split(/[&+]|\s(?:et|avec)\s/i)
          .map((p) => p.trim())
          .flatMap((p) => (p && !isCivility(p) && (rank === 0 || /^\p{Lu}/u.test(p)) ? [{ name: nameKey(p), rank, alone: said.length === 1, full: p.includes(' ') }] : [])),
      );
      // « Noir, Alix » : peut-être une seule personne, le nom devant.
      return said.length === 2 && /^\p{Lu}\S*$/u.test(said[1]!) ? [...names, { name: nameKey(said.join(' ')), rank: 0, alone: true, full: true }] : names;
    });
}
/**
 * Une même personne dans les deux champs. Après une virgule vient un autre nom ou un service (« Alix Noir, Service Achats ») : le même
 * morceau n'y compte que s'il est en tête d'un des deux champs. Un mot seul en tête des deux (« Noir, Alix » et « Noir, Bruno ») ne suffit pas.
 */
export const sharePerson = (a: string, b: string): boolean => personSharer()(a, b);

/** `sharePerson` pour comparer beaucoup de champs entre eux : chacun ne se lit qu'une fois (D-1447). Ce qui est lu part avec la fonction rendue. */
export function personSharer(): (a: string, b: string) => boolean {
  const known = new Map<string, { whole: string; names: ReturnType<typeof namesIn> }>();
  const read = (text: string) => {
    let one = known.get(text);
    if (!one) known.set(text, (one = { whole: foldText(text), names: namesIn(text) }));
    return one;
  };
  return (a, b) => {
    const [one, two] = [read(a), read(b)];
    if (one.whole === two.whole) return true;
    return one.names.some((x) => two.names.some((y) => x.name === y.name && (x.rank === 0 || y.rank === 0) && ((x.full && y.full) || x.alone || y.alone || x.rank !== y.rank)));
  };
}
