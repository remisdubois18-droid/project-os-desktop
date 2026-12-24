/**
 * Construction du contexte d'une communication : les valeurs réelles des variables, calculées à partir du cockpit
 * du projet (`computeCockpit`, règle unique des retards), des champs du projet et, si fournis, des risques et de
 * la dernière version publiée d'un compte rendu. Une donnée absente reste absente (`null`) : jamais inventée.
 */
import { meetingHoursLabel } from '../contracts/api/meetings';
import type { RiskRow } from '../contracts/api/risks';
import type { Cockpit, CockpitEntry } from '../domain/cockpit';
import { plural } from '../domain/text';
import { calendarFor } from '../domain/workcal-resolve';
import { stationZone } from '../meetings/order';
import { countWorkdays, MAX_DATE, MIN_DATE, type WorkCalendar } from '../domain/workdays';
import type { CommunicationContext, ContextSection } from './model';

/**
 * Valeurs du dernier point d'avancement (BAO-7, D-259), déjà calculées par le serveur (`report.latest`, même forme que
 * `ReportContextValues` du contrat `reports`) : météo dite en mots, « fait depuis le dernier point », écarts.
 */
export interface ContextReport {
  weather: string;
  weatherNote: string | null;
  /** `null` : rien de comparable entre les deux points (variable « à compléter »). */
  since: string[] | null;
  /** Phrase rendue quand `since` est vide (premier point, ou rien de changé). */
  sinceEmpty: string;
  /** `null` : aucune section d'écarts lue (variable absente). */
  gaps: string[] | null;
}

export interface ContextRisk {
  ref: string;
  title: string;
  level: string | null;
  score: number | null;
  /** D-570 : opportunité, dite à part ; absent : menace, ou point enregistré avant cette mention. */
  opportunity?: true | undefined;
}

/** Ligne du registre des risques telle qu'un rapport et une communication la gardent : seule conversion, pour ne pas perdre l'opportunité. */
export const contextRisk = (r: Pick<RiskRow, 'ref' | 'title' | 'level' | 'score' | 'opportunity'>): ContextRisk => ({
  ref: r.ref,
  title: r.title,
  level: r.level?.label ?? null,
  score: r.score,
  ...(r.opportunity ? { opportunity: true } : {}),
});

export interface ContextMinutes {
  meetingTitle: string;
  version: number;
  /** AAAA-MM-JJ (ou horodatage ISO). */
  publishedAt: string;
  sections: ContextSection[];
}

export interface ContextInput {
  projectName: string;
  projectCode?: string | null;
  phase?: string | null;
  /** Jour de la communication, AAAA-MM-JJ. */
  today: string;
  /**
   * Calendrier de travail de la personne nommée responsable (`null` : l'équipe) : « N jours de travail de retard » (CAL-e, Q4 (a)). Absent : le départ
   * (lundi à vendredi) ; `null` : aucun calendrier lu, le retard reste en jours du calendrier.
   */
  calendarOf?: ((assignee: string | null) => WorkCalendar) | null;
  author?: string | null;
  cockpit: Pick<Cockpit, 'progress' | 'overdue' | 'blocked' | 'nextAction' | 'pendingDecisions' | 'nextMeeting'> & Partial<Pick<Cockpit, 'nextActionOnTime'>>;
  /** Responsable choisi pour une relance. */
  assignee?: string | null;
  /** Risques ouverts ; `null` ou absent : module non configuré (variable absente). */
  risks?: ContextRisk[] | null;
  /** Dernière version publiée du compte rendu choisi ; absent : variables du compte rendu absentes. */
  minutes?: ContextMinutes | null;
  /** Dernier point d'avancement (BAO-7) ; absent ou `null` : variables `meteo`, `meteo_commentaire`, `fait_depuis`, `ecarts` absentes. */
  report?: ContextReport | null;
}

const MAX_RISKS = 10;
const NO_OPEN_RISK = 'Aucun risque ouvert.';

/** AAAA-MM-JJ → JJ/MM/AAAA ; toute autre valeur est rendue telle quelle. */
export function frenchDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function dayNumber(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000 : null;
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const nonEmpty = (s: string | null | undefined): string | null => {
  const t = s ? oneLine(s) : '';
  return t === '' ? null : t;
};

let departure: WorkCalendar | null = null;
const departureCalendar = (): WorkCalendar => (departure ??= calendarFor(null, { team: null, people: [], project: null }).calendar);

/**
 * Retard dit en toutes lettres. Jours de travail après l'échéance jusqu'à aujourd'hui compris (aucun nombre avant le premier jour travaillé) ; sans
 * calendrier (`null`) ou hors de la plage 2000 à 2999 : les jours du calendrier, comme avant.
 */
function lateText(due: string, today: string, calendarOf: InputCalendarOf, assignee: string | null): string {
  const calendarDays = (dayNumber(today) ?? NaN) - (dayNumber(due) ?? NaN);
  if (!Number.isFinite(calendarDays) || calendarDays <= 0) return '';
  const cal = calendarOf === undefined ? departureCalendar() : calendarOf === null ? null : calendarOf(assignee);
  const inRange = (d: string) => d >= MIN_DATE && d <= MAX_DATE;
  if (cal && /^\d{4}-\d{2}-\d{2}$/.test(due) && inRange(due) && inRange(today)) {
    const next = new Date((dayNumber(due)! + 1) * 86_400_000).toISOString().slice(0, 10);
    const n = countWorkdays(cal, next, today);
    return n > 0 ? `, ${n} jour${n > 1 ? 's' : ''} de travail de retard` : '';
  }
  return `, ${calendarDays} jour${calendarDays > 1 ? 's' : ''} de retard`;
}
type InputCalendarOf = ContextInput['calendarOf'];

function entryLine(e: CockpitEntry, today: string, kind: 'late' | 'dated', calendarOf: InputCalendarOf): string {
  const parts = [`${e.ref} — ${oneLine(e.title)}`];
  if (e.date) {
    if (kind === 'late') parts.push(`échéance ${frenchDate(e.date)}${lateText(e.date, today, calendarOf, e.assignee ? e.assignee : null)}`);
    else parts.push(`le ${frenchDate(e.date)}`);
  }
  if (e.assignee) parts.push(`responsable : ${oneLine(e.assignee)}`);
  return parts.length > 1 ? `${parts[0]} (${parts.slice(1).join(' ; ')})` : parts[0]!;
}

function singleLine(e: CockpitEntry | null): string | null {
  if (!e) return null;
  return e.date ? `${oneLine(e.title)} (le ${frenchDate(e.date)}${e.hours ? `, ${meetingHoursLabel(e.hours, stationZone())}` : ''})` : oneLine(e.title);
}

/** Responsables distincts des éléments en retard (choix d'une relance), par ordre alphabétique. */
export function overdueAssignees(cockpit: Pick<Cockpit, 'overdue'>): string[] {
  return [...new Set(cockpit.overdue.map((e) => e.assignee).filter((a): a is string => !!a && a.trim() !== ''))].sort((a, b) => a.localeCompare(b, 'fr'));
}

/**
 * Risques ouverts, du plus critique au moins critique. D-570 : une opportunité n'est pas un risque à surveiller (règle de l'encart
 * « Risques principaux ») ; elle suit à part, sans entrer dans le tri ni dans le nombre.
 */
function riskLines(risks: readonly ContextRisk[]): string[] {
  const line = (r: ContextRisk) => `${r.ref} — ${oneLine(r.title)}${r.level ? ` (niveau : ${oneLine(r.level)})` : ''}`;
  const threats = risks.filter((r) => !r.opportunity).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const chances = risks.filter((r) => r.opportunity);
  const lines = threats.slice(0, MAX_RISKS).map(line);
  if (threats.length > MAX_RISKS) lines.push(`… et ${plural(threats.length - MAX_RISKS, 'autre risque ouvert', 'autres risques ouverts')}`);
  if (chances.length === 0) return lines;
  if (threats.length === 0) lines.push(NO_OPEN_RISK);
  lines.push(...chances.slice(0, MAX_RISKS).map((r) => `Opportunité : ${line(r)}`));
  if (chances.length > MAX_RISKS) lines.push(`… et ${plural(chances.length - MAX_RISKS, 'autre opportunité', 'autres opportunités')}`);
  return lines;
}

export function buildCommunicationContext(input: ContextInput): CommunicationContext {
  const { cockpit, today } = input;
  const name = nonEmpty(input.projectName);
  const code = nonEmpty(input.projectCode);
  const done = cockpit.progress.reduce((n, p) => n + p.done, 0);
  const counted = cockpit.progress.reduce((n, p) => n + p.total - p.cancelled, 0);
  const assignee = nonEmpty(input.assignee);
  const list = (entries: CockpitEntry[], kind: 'late' | 'dated') => entries.map((e) => entryLine(e, today, kind, input.calendarOf));
  const minutes = input.minutes ?? null;

  return {
    projet: { kind: 'text', value: name ? (code ? `${code} — ${name}` : name) : null },
    phase: { kind: 'text', value: nonEmpty(input.phase) },
    date: { kind: 'text', value: frenchDate(today) },
    auteur: { kind: 'text', value: nonEmpty(input.author) },
    avancement: {
      kind: 'text',
      value: counted > 0 ? `${Math.round((done / counted) * 100)} % (${done} élément${done > 1 ? 's' : ''} terminé${done > 1 ? 's' : ''} sur ${counted})` : null,
    },
    retards: { kind: 'list', items: list(cockpit.overdue, 'late'), empty: 'Aucun élément en retard.' },
    blocages: { kind: 'list', items: list(cockpit.blocked, 'dated'), empty: 'Aucun élément bloqué.' },
    decisions_attendues: { kind: 'list', items: list(cockpit.pendingDecisions, 'dated'), empty: 'Aucune décision en attente.' },
    prochaine_reunion: { kind: 'text', value: singleLine(cockpit.nextMeeting) },
    prochaine_action: { kind: 'text', value: singleLine(cockpit.nextActionOnTime ?? cockpit.nextAction) },
    responsable: { kind: 'text', value: assignee },
    retards_responsable: {
      kind: 'list',
      items: assignee ? list(cockpit.overdue.filter((e) => e.assignee === assignee), 'late') : null,
      empty: assignee ? `Aucun élément en retard pour ${assignee}.` : '',
    },
    risques: { kind: 'list', items: input.risks ? riskLines(input.risks) : null, empty: NO_OPEN_RISK },
    reunion: { kind: 'text', value: minutes ? nonEmpty(minutes.meetingTitle) : null },
    version_compte_rendu: { kind: 'text', value: minutes ? `version ${minutes.version} publiée le ${frenchDate(minutes.publishedAt)}` : null },
    compte_rendu: { kind: 'sections', sections: minutes ? minutes.sections.map((s) => ({ title: s.title, body: s.body })) : null },
    meteo: { kind: 'text', value: input.report ? nonEmpty(input.report.weather) : null },
    meteo_commentaire: { kind: 'text', value: input.report ? nonEmpty(input.report.weatherNote) : null },
    fait_depuis: { kind: 'list', items: input.report ? input.report.since : null, empty: input.report?.sinceEmpty ?? '' },
    ecarts: { kind: 'list', items: input.report?.gaps ?? null, empty: 'Aucun écart relevé.' },
  };
}
