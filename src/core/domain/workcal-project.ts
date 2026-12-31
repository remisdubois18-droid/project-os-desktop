/**
 * Jours de travail propres à un projet (D-1367, UC-16) : posés par-dessus ceux de l'équipe, jamais à leur place. Domaine pur ; les écrans et le serveur
 * passent par `calendarsForProject` et `readCalendars`, qui appellent `withProjectDays`.
 */
import { projectDaysSchema, type WorkcalProjectDays, type WorkcalSpan } from '../contracts/api/workcal';
import { PART_TEXT, rhythmSummary } from '../journal/rhythm-text';
import { formatDateFr } from './dates';
import { calendarFor, canonicalSpans, normalizeRhythm, subtractOff, type PersonCalendarData, type TeamCalendarData, type WorkcalCalendars } from './workcal-resolve';

export const NO_PROJECT_DAYS: WorkcalProjectDays = { rhythm: null, closed: [], worked: [], openOnClosures: false, openOnHolidays: false, everyone: false };
const UNREADABLE = 'Les jours de travail propres à ce projet ne se lisent pas : rien ne se compte avec d’autres jours à leur place.';
export const PROJECT_DAYS_UNREADABLE = `${UNREADABLE} Pour débloquer le planning, réglez-les de nouveau : ouvrez le Gantt du projet, puis le bouton « … », « Jours de travail du projet… ».`;
/** Dans la fenêtre même où ils se règlent. */
export const PROJECT_DAYS_TO_SET = `${UNREADABLE} Réglez-les de nouveau ici, ou suivez de nouveau l’équipe.`;

/** Forme gardée : jours rangés, sans doublon ; « pour tous » n'a de sens qu'avec une semaine propre. Valeur impossible : `RangeError`. */
export function canonicalProjectDays(d: WorkcalProjectDays): WorkcalProjectDays {
  const rhythm = normalizeRhythm(d.rhythm);
  const out = { rhythm, closed: canonicalSpans(d.closed), worked: canonicalSpans(d.worked), openOnClosures: d.openOnClosures, openOnHolidays: d.openOnHolidays, everyone: d.everyone && rhythm !== null };
  calendarFor(null, withProjectDays({ team: null, people: [], project: null }, out));
  return out;
}

/** Rien de propre au projet : il suit l'équipe. */
export const followsTeam = (d: WorkcalProjectDays): boolean => d.rhythm === null && d.closed.length + d.worked.length === 0 && !d.openOnClosures && !d.openOnHolidays;

/** Jours gardés en base ou reçus ; `null` : illisibles, jamais devinés. */
export function readProjectDays(value: unknown): WorkcalProjectDays | null {
  const parsed = projectDaysSchema.safeParse(value);
  if (!parsed.success) return null;
  try {
    return canonicalProjectDays(parsed.data);
  } catch {
    return null;
  }
}

const OTHER_HALF = { am: 'pm', pm: 'am' } as const;
/** Ce que le projet garde d'un jour que l'équipe travaille « quand même » : rien sous une fermeture d'une journée, l'autre moitié sous une demi-journée. */
function workedLeft(worked: readonly WorkcalSpan[], closed: readonly WorkcalSpan[]): WorkcalSpan[] {
  const without = (spans: readonly WorkcalSpan[], off: readonly WorkcalSpan[]): WorkcalSpan[] => subtractOff(spans, off).map((s) => ({ from: s.from, to: s.to, part: s.part ?? 'day' }));
  let left = without(worked, closed);
  for (const c of closed) {
    if (c.part === 'day') continue;
    const other = OTHER_HALF[c.part];
    left = left.flatMap((w) => {
      const both = { from: w.from > c.from ? w.from : c.from, to: w.to < c.to ? w.to : c.to };
      if (both.from > both.to || w.part === other) return [w];
      return [...without([w], [{ ...both, part: 'day' }]), ...(w.part === 'day' ? [{ ...both, part: other }] : [])];
    });
  }
  return left;
}

function teamOfProject(team: TeamCalendarData | null, d: WorkcalProjectDays): TeamCalendarData {
  return {
    rhythm: d.rhythm ?? team?.rhythm ?? null,
    rhythms: d.rhythm ? [] : (team?.rhythms ?? []),
    closed: [...(d.openOnClosures ? [] : (team?.closed ?? [])), ...d.closed],
    // Un jour que l'équipe travaille « quand même » cède devant une fermeture du projet.
    worked: [...workedLeft(team?.worked ?? [], d.closed), ...d.worked],
    alsaceMoselle: team?.alsaceMoselle ?? false,
    holidaysOff: team?.holidaysOff ?? [],
    openOnHolidays: d.openOnHolidays,
  };
}

/**
 * Calendriers d'un projet qui a ses propres jours. Une personne garde son rythme et ses absences ; avec `everyone`, elle ne garde que ses absences et ses
 * jours travaillés. Un projet reçu en prêt pose les siens sur les jours portés par le prêt.
 */
export function withProjectDays(base: WorkcalCalendars, d: WorkcalProjectDays): WorkcalCalendars {
  if (followsTeam(d)) return base;
  const people = (list: readonly PersonCalendarData[]) => (d.everyone && d.rhythm ? list.map((p) => ({ ...p, rhythm: null, rhythms: [] })) : list);
  return {
    team: base.team,
    people: people(base.people),
    project: { team: teamOfProject(base.project?.team ?? base.team, d), people: people(base.project?.people ?? []) },
  };
}

const spanWords = (s: WorkcalSpan): string => `${s.from === s.to ? `le ${formatDateFr(s.from)}` : `du ${formatDateFr(s.from)} au ${formatDateFr(s.to)}`}${PART_TEXT[s.part]}`;

/** Ces jours, une ligne par réglage : écran et Journal. */
export function projectDayLines(d: WorkcalProjectDays): string[] {
  return [
    ...(d.rhythm ? [`semaine : ${rhythmSummary(d.rhythm).replace(/\d{4}-\d{2}-\d{2}/g, formatDateFr)}${d.everyone ? ', pour tous' : ''}`] : []),
    ...(d.openOnClosures ? ['travaille pendant les fermetures de l’équipe'] : []),
    ...(d.openOnHolidays ? ['travaille les jours fériés'] : []),
    ...d.closed.map((s) => `fermeture ${spanWords(s)}`),
    ...d.worked.map((s) => `jour travaillé ${spanWords(s)}`),
  ];
}
