/**
 * La même personne dans deux sessions en même temps (D-1375) : qui forme et qui est inscrit. Une session annulée ou passée ne compte pas.
 * Rien n'est refusé : l'écran le dit, la personne décide.
 */
import { readHours } from '../domain/hours-text';
import { sharePerson, together } from '../domain/same-time';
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

function clashOf(a: SessionRow, b: SessionRow): SessionClash | null {
  const when = together(heldOf(a), heldOf(b));
  if (!when) return null;
  const trainer = a.trainer && b.trainer && sharePerson(a.trainer, b.trainer) ? a.trainer : null;
  const [own, other] = [present(a), present(b)];
  const theirs = new Set(other);
  const people = new Set([...own.filter((p) => theirs.has(p) || (b.trainer !== null && sharePerson(b.trainer, p))), ...(a.trainer ? other.filter((p) => sharePerson(a.trainer!, p)) : [])]);
  if (!trainer && people.size === 0) return null;
  return { id: b.id, ref: b.ref, sure: when === 'time', trainer, people: [...people].sort((x, y) => x.localeCompare(y, 'fr')) };
}

const open = (o: TrainingOverview) => o.courses.filter((c) => !c.cancelled).flatMap((c) => c.sessions).filter((s) => !s.cancelled && !s.past && s.date !== null);

/** Par session, celles qui prennent une même personne au même moment. */
export function sessionClashes(o: TrainingOverview): Map<string, SessionClash[]> {
  const sessions = open(o);
  const found = new Map<string, SessionClash[]>();
  for (const s of sessions) {
    const own = sessions.flatMap((other) => (other.id === s.id ? [] : (clashOf(s, other) ?? [])));
    if (own.length > 0) found.set(s.id, own);
  }
  return found;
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
