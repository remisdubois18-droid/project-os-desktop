/**
 * La même personne dans deux sessions en même temps (D-1375) : qui forme et qui est inscrit. Une session annulée ou passée ne compte pas.
 * Rien n'est refusé : l'écran le dit, la personne décide.
 */
import { dayNumber } from '../domain/dates';
import { readHours } from '../domain/hours-text';
import { personSharer, sharePerson, together, type Held } from '../domain/same-time';
import type { SessionRow, TrainingOverview } from './compute';

export interface SessionClash {
  id: string;
  ref: string;
  /** Faux : même jour, mais les heures manquent ou ne se lisent pas. */
  sure: boolean;
  /** Qui forme dans les deux ; sinon `null`. */
  trainer: string | null;
  /** Les autres personnes prises des deux côtés. */
  people: string[];
}

const present = (s: SessionRow) => s.registrations.filter((r) => r.status !== 'absent').map((r) => r.person);
const heldOf = (s: SessionRow) => ({ date: s.date!, end: s.end, span: readHours(s.hours) });

/** Une session prête à comparer : son horaire écrit librement et ses présents ne se lisent qu'une fois. */
interface Read {
  s: SessionRow;
  rank: number;
  held: Held;
  from: number;
  to: number;
  people: string[];
}
function readSession(s: SessionRow, rank: number): Read {
  const held = heldOf(s);
  return { s, rank, held, from: dayNumber(held.date), to: dayNumber(held.end ?? held.date), people: present(s) };
}

function clashOf({ s: a, held, people: own }: Read, { s: b, held: otherHeld, people: other }: Read, share: typeof sharePerson): SessionClash | null {
  const when = together(held, otherHeld);
  if (!when) return null;
  const trainer = a.trainer && b.trainer && share(a.trainer, b.trainer) ? a.trainer : null;
  const theirs = new Set(other);
  const people = new Set([...own.filter((p) => theirs.has(p) || (b.trainer !== null && share(b.trainer, p))), ...(a.trainer ? other.filter((p) => share(a.trainer!, p)) : [])]);
  if (!trainer && people.size === 0) return null;
  return { id: b.id, ref: b.ref, sure: when === 'time', trainer, people: [...people].sort((x, y) => x.localeCompare(y, 'fr')) };
}

const open = (o: TrainingOverview) => o.courses.filter((c) => !c.cancelled).flatMap((c) => c.sessions).filter((s) => !s.cancelled && !s.past && s.date !== null);

/**
 * Par session, celles qui prennent une même personne au même moment. Rangées par jour, les sessions ne se comparent qu'à leurs voisines (D-1447) : deux à
 * deux, un catalogue de 1 200 sessions figeait l'écran plusieurs secondes. La veille et le lendemain comptent, à cause de minuit (`together`).
 */
export function sessionClashes(o: TrainingOverview): Map<string, SessionClash[]> {
  const sessions = open(o).map(readSession);
  const share = personSharer();
  const hits = sessions.map((): { rank: number; clash: SessionClash }[] => []);
  const note = (a: Read, b: Read) => {
    const clash = a.s.id === b.s.id ? null : clashOf(a, b, share);
    if (clash) hits[a.rank]!.push({ rank: b.rank, clash });
  };
  let near: Read[] = [];
  for (const next of [...sessions].sort((a, b) => a.from - b.from)) {
    near = near.filter((p) => p.to + 1 >= next.from);
    for (const p of near) {
      note(p, next);
      note(next, p);
    }
    near.push(next);
  }
  return new Map(sessions.flatMap(({ s, rank }) => (hits[rank]!.length > 0 ? [[s.id, hits[rank]!.sort((a, b) => a.rank - b.rank).map((h) => h.clash)] as const] : [])));
}

/** Parmi ces personnes, celles qui suivent ou donnent déjà une session au même moment que celle-ci. `leads` : c'est celle qu'elles donnent. */
export function busyElsewhere(o: TrainingOverview, sessionId: string, names: readonly string[]): { person: string; ref: string; sure: boolean; leads: boolean }[] {
  const target = open(o).find((s) => s.id === sessionId);
  if (!target) return [];
  const at = [target, ...open(o).filter((s) => s.id !== sessionId)].flatMap((s) => {
    // Qui forme dans cette session ne peut pas aussi la suivre.
    if (s.id === sessionId) return [{ s, sure: true, taken: (p: string) => s.trainer !== null && sharePerson(s.trainer, p) }];
    const when = together(heldOf(target), heldOf(s));
    return when ? [{ s, sure: when === 'time', taken: (p: string) => present(s).includes(p) || (s.trainer !== null && sharePerson(s.trainer, p)) }] : [];
  });
  return names.flatMap((person) => {
    const hit = at.find((x) => x.sure && x.taken(person)) ?? at.find((x) => x.taken(person));
    return hit ? [{ person, ref: hit.s.ref, sure: hit.sure, leads: hit.s.id === sessionId }] : [];
  });
}

const SHOWN = 4;
const nameList = (names: readonly string[]) => (names.length > SHOWN + 1 ? `${names.slice(0, SHOWN).join(', ')} et ${names.length - SHOWN} autres` : names.join(', '));

/** « En même temps que SES-2 : Alix Noir (qui forme), Bruno Petit ». */
export function sessionClashText(c: SessionClash): string {
  const who = nameList([...(c.trainer ? [`${c.trainer} (qui forme)`] : []), ...c.people]);
  return c.sure ? `En même temps que ${c.ref} : ${who}` : `Le même jour que ${c.ref}, heures à vérifier : ${who}`;
}
