/**
 * Formations (D-801, D-802) : places prises par session, et où en est chaque personne pour chaque formation. Calcul pur sur les éléments du
 * projet ; l'écran, l'export, l'encart et les rappels lisent tous ce résultat.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { linkedIds } from '../domain/link-fields';
import { stateCategory } from '../domain/method-model';
import { monthsAfter } from '../domain/validity';
import { normalizeName, sameName } from '../domain/workcal-resolve';
import { linesByAddress, splitAddress } from '../domain/mail-lines';
import { pushTo } from '../domain/grouping';
import type { TrainingConfig } from './config';

/** Une formation à refaire se prépare : la ligne le dit ce nombre de jours avant la fin. */
export const REDO_NOTICE_DAYS = 60;

/** `to_place` : sans session, ou session annulée ou supprimée. `pending` : la session est passée, la présence n'est pas notée. */
export type RegistrationStatus = 'to_place' | 'registered' | 'pending' | 'absent' | 'trained' | 'cancelled';
/** Où en est une personne pour une formation ; `redo` : elle l'a suivie, mais c'est à refaire ; `undated` : on ne sait pas quand, donc pas jusqu'à quand. `null` : pas concernée. */
export type PersonStatus = 'trained' | 'undated' | 'redo' | Exclude<RegistrationStatus, 'trained' | 'cancelled'>;

export interface RegistrationRow {
  id: string;
  ref: string;
  person: string;
  email: string | null;
  calledOn: string | null;
  courseId: string | null;
  sessionId: string | null;
  status: RegistrationStatus;
  trainedOn: string | null;
  /** Dernier jour où la formation compte ; `null` : sans limite, ou pas suivie. */
  validUntil: string | null;
  /** Formation à refaire un jour, suivie à une date inconnue. */
  undated: boolean;
}
export interface SessionRow {
  id: string;
  ref: string;
  title: string;
  courseId: string | null;
  date: string | null;
  end: string | null;
  place: string | null;
  trainer: string | null;
  hours: string | null;
  cancelled: boolean;
  past: boolean;
  seats: number | null;
  /** Places prises : inscriptions rattachées, absences comprises. */
  taken: number;
  left: number | null;
  registrations: RegistrationRow[];
}
export interface CourseRow {
  id: string;
  ref: string;
  title: string;
  cancelled: boolean;
  validityMonths: number | null;
  seats: number | null;
  sessions: SessionRow[];
  /** Personnes concernées, avec leur situation. */
  people: { person: string; cell: PersonCell }[];
}
export interface PersonCell {
  status: PersonStatus;
  registrationId: string;
  /** Date utile : session prévue, formation suivie. */
  date: string | null;
  validUntil: string | null;
  /** Encore valable, mais à refaire bientôt. */
  soon: boolean;
}
export interface TrainingOverview {
  courses: CourseRow[];
  registrations: RegistrationRow[];
  /** Personnes concernées par une formation au moins, par ordre de nom. */
  people: { person: string; cells: Record<string, PersonCell>; missing: number }[];
  counts: { people: number; upToDate: number; trained: number; expected: number; toPlace: number; pending: number; redo: number; soon: number };
}

const dateOf = (v: unknown): string | null => (typeof v === 'string' && isIsoDate(v) ? v : null);
const countOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
const textOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
/** Par date, les sessions sans date à la fin. */
const byDate = (a: SessionRow, b: SessionRow) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || byRef(a, b);
const NO_NAME = 'Sans nom';

/** Rang d'une situation : la plus favorable l'emporte quand une personne a plusieurs inscriptions à la même formation. */
const RANK: Record<PersonStatus, number> = { trained: 0, registered: 1, pending: 2, undated: 3, redo: 4, to_place: 5, absent: 6 };

function cellOf(regs: readonly RegistrationRow[], sessions: ReadonlyMap<string, SessionRow>, today: string): PersonCell | null {
  let best: PersonCell | null = null;
  // Déjà réinscrite : rien n'est plus à préparer.
  const booked = regs.some((r) => r.status === 'registered' || r.status === 'pending');
  for (const r of regs) {
    if (r.status === 'cancelled') continue;
    const over = r.status === 'trained' && r.validUntil !== null && r.validUntil < today;
    const cell: PersonCell = {
      status: over ? 'redo' : r.undated ? 'undated' : r.status,
      registrationId: r.id,
      date: r.status === 'trained' ? r.trainedOn : ((r.sessionId && sessions.get(r.sessionId)?.date) || null),
      validUntil: r.validUntil,
      soon: r.status === 'trained' && !over && !booked && r.validUntil !== null && dayNumber(r.validUntil) - dayNumber(today) <= REDO_NOTICE_DAYS,
    };
    const better = !best || RANK[cell.status] < RANK[best.status];
    // Deux fois la même situation : la validité la plus longue, puis la date la plus récente.
    const same = best && cell.status === best.status;
    const later = same && (cell.status === 'trained' || cell.status === 'redo' ? best!.validUntil !== null && (cell.validUntil === null || cell.validUntil > best!.validUntil) : (cell.date ?? '') > (best!.date ?? ''));
    if (better || later) best = cell;
  }
  return best;
}

export function trainingOverview(def: MethodDefinition, config: TrainingConfig, items: readonly Item[], today: string): TrainingOverview {
  const { courses: cc, sessions: sc, registrations: rc } = config;
  const live = items.filter((i) => !i.deletedAt);
  const of = (typeKey: string) => live.filter((i) => i.typeKey === typeKey);
  const cancelled = (i: Item) => stateCategory(def, i.typeKey, i.state) === 'cancelled';
  const courseItems = of(cc.typeKey);
  const courseIds = new Set(courseItems.map((i) => i.id));
  const courseOf = (v: unknown): string | null => linkedIds(v).find((id) => courseIds.has(id)) ?? null;
  const defaults = new Map(courseItems.map((i) => [i.id, { seats: cc.seatsField ? countOf(i.fields[cc.seatsField]) : null, months: (cc.validityMonthsField && countOf(i.fields[cc.validityMonthsField])) || null }]));

  const sessions = of(sc.typeKey).map((i): SessionRow => {
    const date = dateOf(i.fields[sc.dateField]);
    const end = sc.endField ? dateOf(i.fields[sc.endField]) : null;
    const last = end && date && end > date ? end : date;
    const courseId = courseOf(i.fields[sc.courseField]);
    return {
      id: i.id,
      ref: i.ref,
      title: i.title,
      courseId,
      date,
      end: last === date ? null : last,
      place: sc.placeField ? textOf(i.fields[sc.placeField]) : null,
      trainer: sc.trainerField ? textOf(i.fields[sc.trainerField]) : null,
      hours: sc.hoursField ? textOf(i.fields[sc.hoursField]) : null,
      cancelled: cancelled(i),
      past: last !== null && last < today,
      seats: (sc.seatsField ? countOf(i.fields[sc.seatsField]) : null) ?? (courseId ? defaults.get(courseId)!.seats : null),
      taken: 0,
      left: null,
      registrations: [],
    };
  });
  const sessionById = new Map(sessions.map((s) => [s.id, s]));

  const registrations = of(rc.typeKey)
    .map((i): RegistrationRow => {
      const named = sessionById.get(linkedIds(i.fields[rc.sessionField])[0] ?? '');
      const category = stateCategory(def, i.typeKey, i.state);
      const trained = category === 'done';
      // Une formation suivie, ou une absence, reste rattachée à sa session même annulée ensuite.
      const absent = i.state === rc.absentState;
      const session = named && (!named.cancelled || trained || absent) ? named : undefined;
      const courseId = session?.courseId ?? courseOf(i.fields[rc.courseField]);
      const trainedOn = trained ? ((rc.trainedOnField ? dateOf(i.fields[rc.trainedOnField]) : null) ?? session?.end ?? session?.date ?? null) : null;
      const months = courseId ? defaults.get(courseId)!.months : null;
      return {
        id: i.id,
        ref: i.ref,
        person: normalizeName(textOf(i.fields[rc.personField])) || `${NO_NAME} (${i.ref})`,
        email: rc.emailField ? textOf(i.fields[rc.emailField]) : null,
        calledOn: rc.calledField ? dateOf(i.fields[rc.calledField]) : null,
        courseId,
        sessionId: session?.id ?? null,
        status: category === 'cancelled' ? 'cancelled' : trained ? 'trained' : absent ? 'absent' : !session ? 'to_place' : session.past ? 'pending' : 'registered',
        trainedOn,
        validUntil: trainedOn && months ? monthsAfter(trainedOn, months) : null,
        undated: trained && !trainedOn && months !== null,
      };
    })
    .sort((a, b) => a.person.localeCompare(b.person, 'fr') || byRef(a, b));
  for (const r of registrations) {
    const s = r.status !== 'cancelled' && r.sessionId ? sessionById.get(r.sessionId) : undefined;
    if (!s) continue;
    s.registrations.push(r);
    s.taken += 1;
  }
  for (const s of sessions) s.left = s.seats === null ? null : s.seats - s.taken;

  const byCourse = new Map<string, Map<string, RegistrationRow[]>>();
  for (const r of registrations) {
    if (!r.courseId) continue;
    const people = byCourse.get(r.courseId) ?? new Map<string, RegistrationRow[]>();
    pushTo(people, r.person, r);
    byCourse.set(r.courseId, people);
  }
  const courses = courseItems
    .map((i): CourseRow => {
      const d = defaults.get(i.id)!;
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        cancelled: cancelled(i),
        validityMonths: d.months,
        seats: d.seats,
        sessions: sessions.filter((s) => s.courseId === i.id).sort(byDate),
        people: [...(byCourse.get(i.id) ?? [])].flatMap(([person, regs]) => {
          const cell = cellOf(regs, sessionById, today);
          return cell ? [{ person, cell }] : [];
        }),
      };
    })
    .sort(byRef);

  const people = new Map<string, Record<string, PersonCell>>();
  for (const c of courses) if (!c.cancelled) for (const p of c.people) people.set(p.person, { ...people.get(p.person), [c.id]: p.cell });
  const rows = [...people].map(([person, cells]) => ({ person, cells, missing: Object.values(cells).filter((c) => c.status !== 'trained').length })).sort((a, b) => a.person.localeCompare(b.person, 'fr'));
  const cells = rows.flatMap((r) => Object.values(r.cells));
  const n = (status: PersonStatus) => cells.filter((c) => c.status === status).length;
  return {
    courses,
    registrations,
    people: rows,
    counts: { people: rows.length, upToDate: rows.filter((r) => r.missing === 0).length, trained: n('trained'), expected: cells.length, toPlace: n('to_place') + n('absent'), pending: n('pending'), redo: n('redo'), soon: cells.filter((c) => c.soon).length },
  };
}

export const PERSON_STATUS_LABELS: Record<PersonStatus, string> = {
  trained: 'Formation suivie',
  undated: 'Date à noter',
  redo: 'À refaire',
  to_place: 'À placer',
  registered: 'Session prévue',
  pending: 'Présence à noter',
  absent: 'Absence à la session',
};

/* ------------------------------------------------------------------ Gestes */

/** Noms collés ou choisis : une personne par ligne, puces et doublons retirés. Une virgule ne sépare pas : « Durand, Alix » est un nom.
 *  Un nom déjà connu (`known`) garde son écriture : « alix martin » collé ne crée pas une seconde personne. */
export function namesFrom(text: string, known: readonly string[] = []): string[] {
  const fold = (n: string) => n.normalize('NFC').toLocaleLowerCase('fr');
  const written = new Map([...known].reverse().map((n) => [fold(n.trim()), n.trim()]));
  const names = text.split(/[\r\n;\t]+/).map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim());
  for (const n of names) if (!written.has(fold(n))) written.set(fold(n), n);
  return [...new Set(names.filter((n) => n !== '').map((n) => written.get(fold(n))!))];
}

/** Les mêmes, avec l'adresse écrite à côté du nom (« Alix Martin <alix@exemple.test> », ou séparés par « ; ») (D-1114). Une adresse sans nom est laissée. */
export function peopleFrom(text: string, known: readonly string[] = []): { names: string[]; emails: Map<string, string>; unnamed: string[] } {
  const emails = new Map<string, string>();
  const names: string[] = [];
  const unnamed: string[] = [];
  for (const line of linesByAddress(text)) {
    let last: string | null = null;
    for (const part of line.split(/[;\t]+/)) {
      const { text: rest, email } = splitAddress(part);
      const name = namesFrom(rest, [...names, ...known])[0] ?? null;
      if (name && !names.includes(name)) names.push(name);
      const whose: string | null = name ?? last;
      if (email && whose) emails.set(whose, email);
      else if (email) unnamed.push(email);
      last = name ?? last;
    }
  }
  return { names, emails, unnamed };
}

export interface RegistrationPlan {
  /** Inscriptions à créer ; `placed` faux : plus de place, la personne attend une session. */
  create: { person: string; placed: boolean }[];
  /** Adresses collées avec les noms (D-1114) ; gardées seulement si la méthode a un champ pour elles. */
  emails?: ReadonlyMap<string, string>;
  /** Personnes qui attendaient une place : leur inscription reçoit la session. */
  place: { person: string; registrationId: string }[];
  /** Déjà inscrites, ou formation déjà suivie et toujours valable. */
  skipped: string[];
}

/** Ce que « Inscrire » va écrire. Sans session, toutes les personnes attendent une place. */
export function planRegistrations(o: TrainingOverview, courseId: string, sessionId: string | null, names: readonly string[]): RegistrationPlan {
  const course = o.courses.find((c) => c.id === courseId);
  const session = course?.sessions.find((s) => s.id === sessionId) ?? null;
  let left = session ? (session.left ?? Number.POSITIVE_INFINITY) : 0;
  const plan: RegistrationPlan = { create: [], place: [], skipped: [] };
  for (const person of names) {
    const cell = course?.people.find((p) => sameName(p.person, person))?.cell;
    const open = o.registrations.filter((r) => r.courseId === courseId && sameName(r.person, person));
    const waiting = open.find((r) => r.status === 'to_place');
    if ((cell?.status === 'trained' && !cell.soon) || open.some((r) => r.status === 'registered' || r.status === 'pending')) plan.skipped.push(person);
    else if (waiting) {
      if (left > 0) {
        plan.place.push({ person, registrationId: waiting.id });
        left -= 1;
      } else plan.skipped.push(person);
    } else {
      plan.create.push({ person, placed: left > 0 });
      left = Math.max(0, left - 1);
    }
  }
  return plan;
}

/** Titre d'une inscription : la formation, jamais le nom de la personne, qui change ou s'efface dans son champ. */
export const registrationTitle = (courseTitle: string): string => `Inscription : ${courseTitle}`.slice(0, 300);

/** Champs d'une inscription neuve. */
export function registrationFields(config: TrainingConfig, courseId: string, sessionId: string | null, person: string, email?: string): Record<string, string> {
  const rc = config.registrations;
  return { [rc.courseField]: courseId, [rc.personField]: person, ...(sessionId ? { [rc.sessionField]: sessionId } : {}), ...(email && rc.emailField ? { [rc.emailField]: email } : {}) };
}

/** Sessions passées dont la présence n'est pas encore notée. */
export const sessionsToClose = (o: TrainingOverview): SessionRow[] => o.courses.filter((c) => !c.cancelled).flatMap((c) => c.sessions).filter((s) => !s.cancelled && s.past && s.registrations.some((r) => r.status === 'pending'));

/* ------------------------------------------------------------------ Chiffres de tête, de l'encart et du fichier */

export function trainingFigures(o: TrainingOverview): { key: string; label: string; value: string | number; tone?: 'warning' | 'danger' }[] {
  const c = o.counts;
  return [
    { key: 'up-to-date', label: 'Personnes à jour', value: `${c.upToDate} sur ${c.people}` },
    { key: 'to-place', label: 'À placer', value: c.toPlace, ...(c.toPlace > 0 ? { tone: 'warning' as const } : {}) },
    ...(c.pending > 0 ? [{ key: 'pending', label: 'Présences à noter', value: c.pending, tone: 'warning' as const }] : []),
    { key: 'redo', label: 'À refaire', value: c.redo + c.soon, ...(c.redo > 0 ? { tone: 'danger' as const } : c.soon > 0 ? { tone: 'warning' as const } : {}) },
  ];
}
