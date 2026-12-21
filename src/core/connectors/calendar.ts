/**
 * Connecteur d'agenda sortant (UC-39), calcul pur : Project OS est maître de tout l'agenda.
 * Événements « journée entière » :
 * - échéances des objets de trait `action` (rôle `due`) ;
 * - dates prévues des jalons de sortie de phase (`PhaseState.plannedEnd`) ;
 * - dates des objets de trait `meeting` (rôle `date`, sinon `start`).
 * La date d'un objet est lue par `roleDate` du noyau (règle unique, CH-25). Un objet supprimé, annulé (catégorie
 * `cancelled`) ou sans date n'est pas exporté ; l'analyse le signale s'il l'était auparavant. Identifiants stables :
 * `<id de l'objet>@project-os`, `<id du projet>-<phase>@project-os` ; `SEQUENCE` augmente à chaque changement.
 * Mandat D-288, heures : une réunion qui a des heures (`meetingHours`) est exportée de son début à sa fin, dans le fuseau où
 * elles ont été posées ; la déplacer (jour ou heures) garde l'`UID` et monte la `SEQUENCE`. Sans heures : journée entière.
 */
import type { OutgoingCalendarConfig, ConnectorSyncRow } from '../contracts/api/connectors';
import type { Item, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { canonicalJson } from '../domain/canonical';
import { formatDateFr } from '../domain/dates';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { meetingHoursLabel, type MeetingHours } from '../contracts/api/meetings';
import { isKnownTimeZone, zoneOffsetMinutes, type CalendarEvent } from './ics';
import { type MeetingRhythm, rhythmLabel, SERIES_READ_LIMIT, seriesDates } from '../meetings/recurrence';
import { seriesRule } from '../meetings/recurrence-ics';

/** Dernier état exporté d'un événement. */
export interface CalendarLinkBase {
  hash: string;
  sequence: number;
  summary: string;
  date: string;
  /** Mandat D-288, heures : horaire exporté (« 14:00-15:30 Europe/Paris ») ; absent ou `null` : journée entière. */
  hours?: string | null;
}

export interface CalendarInput {
  def: MethodDefinition;
  projectId: string;
  projectName: string;
  config: OutgoingCalendarConfig;
  /** Objets du projet (supprimés compris : ils sont ignorés). */
  items: Item[];
  phases: PhaseState[];
  /** Événements exportés lors de la dernière synchronisation réussie (clé : UID). */
  previous: Map<string, CalendarLinkBase>;
  /** Mandat D-288, heures : heures des réunions (clé : identifiant de la réunion) ; absentes : journée entière. */
  meetingHours?: ReadonlyMap<string, MeetingHours>;
  /**
   * R2 (D-480) : réunions qui se répètent, lues seulement quand la configuration exporte une série comme une règle de répétition
   * (`meetingSeries: 'rule'`). `sessions` : série et date prévue de chaque séance (clé : identifiant de la réunion).
   */
  meetingSeries?: { sessions: ReadonlyMap<string, { seriesId: string; seriesDate: string | null }>; series: ReadonlyMap<string, CalendarSeries> };
}

/** R2 (D-480) : réglages communs d'une série, pour l'écrire comme une règle de répétition. */
export interface CalendarSeries {
  id: string;
  title: string;
  rhythm: MeetingRhythm;
  /** Première séance du rythme en cours (première séance de la série, ou date du dernier changement de rythme). */
  anchor: string;
  untilDate: string;
  /** Série sans fin et non arrêtée : la règle n'a pas de date de fin. */
  endless: boolean;
  hours: MeetingHours | null;
}

export interface CalendarPlan {
  events: CalendarEvent[];
  rows: ConnectorSyncRow[];
  /** Nouveau dernier état exporté (clé : UID). */
  links: Map<string, CalendarLinkBase & { itemId: string | null }>;
}

interface Draft {
  uid: string;
  itemId: string | null;
  ref: string | null;
  /** Titre de l'objet (sans sa référence) : comparé au titre d'une série (R2). */
  title: string;
  date: string;
  summary: string;
  description: string;
  categories: string[];
  lastModified: string | null;
  hours: MeetingHours | null;
  /** R2 (D-480) : série écrite comme une règle de répétition (événement principal), et ses séances modifiées seules. */
  repeat?: { rule: string; exceptDates: string[]; lastYear: number };
  overrides?: { date: string; plannedDate: string; summary: string; hours: MeetingHours | null; lastModified: string | null }[];
}

/** Horaire gardé dans le dernier état exporté et comparé d'un export à l'autre. */
const hoursKey = (h: MeetingHours | null): string | null => (h ? `${h.start}-${h.end} ${h.timeZone}` : null);
/** Libellé d'une date, avec son horaire s'il existe (lignes de l'analyse, description de l'événement). */
const whenLabel = (date: string, h: MeetingHours | null): string => (h ? `${formatDateFr(date)}, ${meetingHoursLabel(h)} (${h.timeZone})` : formatDateFr(date));
const whenOfBase = (b: CalendarLinkBase): string => {
  const m = b.hours ? /^(\d\d:\d\d)-(\d\d:\d\d) (.+)$/.exec(b.hours) : null;
  return whenLabel(b.date, m ? { start: m[1]!, end: m[2]!, timeZone: m[3]! } : null);
};

/** Instant UTC (`AAAAMMJJTHHMMSSZ`) d'une heure d'horloge d'un fuseau (fin d'une règle de répétition à heures). */
function utcStampOf(date: string, time: string, zone: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const utcZone = zone === 'UTC' || zone === 'Etc/UTC';
  const guess = utcZone ? wall : wall - zoneOffsetMinutes(zone, wall) * 60_000;
  const at = utcZone ? wall : wall - zoneOffsetMinutes(zone, guess) * 60_000;
  return new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * R2 (D-480) : séances d'une série écrites comme une seule règle de répétition. Une séance sur la règle sans changement n'a pas
 * d'événement à elle ; une séance déplacée, à d'autres heures ou d'un autre titre devient une séance modifiée seule
 * (`RECURRENCE-ID`) ; une date prévue sans séance (retirée, annulée, sans date) est une date retirée (`EXDATE`). Une séance qui n'est
 * pas sur la règle (avant un changement de rythme) reste un événement à part.
 */
function seriesDrafts(input: CalendarInput, sessions: Draft[]): { drafts: Draft[]; alone: Draft[] } {
  const info = input.meetingSeries;
  if (!info) return { drafts: [], alone: sessions };
  const bySeries = new Map<string, { draft: Draft; planned: string }[]>();
  const alone: Draft[] = [];
  const onRule = new Map<string, Set<string>>();
  for (const d of sessions) {
    const link = d.itemId ? info.sessions.get(d.itemId) : undefined;
    const series = link ? info.series.get(link.seriesId) : undefined;
    if (!link || !series || !link.seriesDate) {
      alone.push(d);
      continue;
    }
    let dates = onRule.get(series.id);
    if (!dates) {
      dates = new Set(seriesDates(series.anchor, series.rhythm, series.untilDate, SERIES_READ_LIMIT));
      onRule.set(series.id, dates);
    }
    if (!dates.has(link.seriesDate)) {
      alone.push(d);
      continue;
    }
    bySeries.set(series.id, [...(bySeries.get(series.id) ?? []), { draft: d, planned: link.seriesDate }]);
  }
  const out: Draft[] = [];
  for (const [seriesId, members] of bySeries) {
    const series = info.series.get(seriesId)!;
    const hours = series.hours && isKnownTimeZone(series.hours.timeZone) ? series.hours : null;
    const planned = [...onRule.get(seriesId)!];
    const live = new Set(members.map((m) => m.planned));
    const until = !series.endless ? (hours ? `;UNTIL=${utcStampOf(series.untilDate, hours.start, hours.timeZone)}` : `;UNTIL=${series.untilDate.replace(/-/g, '')}`) : '';
    const first = members[0]!.draft;
    out.push({
      uid: `${series.id}-serie@project-os`,
      itemId: null,
      ref: null,
      title: series.title,
      date: series.anchor,
      summary: series.title,
      description: [`Projet : ${input.projectName}`, `Réunion qui se répète : ${rhythmLabel(series.rhythm, series.anchor)}${series.endless ? ', sans fin' : `, jusqu’au ${formatDateFr(series.untilDate)}`}`].join('\n'),
      categories: first.categories,
      lastModified: members.map((m) => m.draft.lastModified ?? '').sort().at(-1) || null,
      hours,
      repeat: { rule: seriesRule(series.rhythm, series.anchor) + until, exceptDates: planned.filter((p) => !live.has(p)), lastYear: Number((series.untilDate > first.date ? series.untilDate : first.date).slice(0, 4)) + (series.endless ? 2 : 0) },
      overrides: members
        .filter((m) => m.draft.date !== m.planned || hoursKey(m.draft.hours) !== hoursKey(hours) || m.draft.title !== series.title)
        .map((m) => ({ date: m.draft.date, plannedDate: m.planned, summary: m.draft.title, hours: m.draft.hours, lastModified: m.draft.lastModified })),
    });
  }
  return { drafts: out, alone };
}

function drafts(input: CalendarInput): Draft[] {
  const { def, config } = input;
  const out: Draft[] = [];
  const meetings: Draft[] = [];
  for (const item of input.items) {
    if (item.deletedAt) continue;
    const type = findType(def, item.typeKey);
    if (!type) continue;
    const isAction = config.include.actions && type.traits.includes('action');
    const isMeeting = config.include.meetings && type.traits.includes('meeting');
    if (!isAction && !isMeeting) continue;
    const workflow = findWorkflow(def, type.key);
    const state = findState(workflow, item.state);
    if (state?.category === 'cancelled') continue;
    const date = isAction ? roleDate(type, item.fields, 'due') : roleDate(type, item.fields, 'date', 'start');
    if (!date) continue;
    const what = isAction ? 'Échéance' : 'Date';
    // Heures d'une réunion seulement ; un fuseau inconnu de ce poste n'est jamais deviné : la réunion reste en journée entière.
    const set = isMeeting && !isAction ? (input.meetingHours?.get(item.id) ?? null) : null;
    const hours = set && isKnownTimeZone(set.timeZone) ? set : null;
    (isMeeting && !isAction ? meetings : out).push({
      uid: `${item.id}@project-os`,
      itemId: item.id,
      ref: item.ref,
      title: item.title,
      date,
      summary: `${item.ref} — ${item.title}`,
      description: [`Projet : ${input.projectName}`, `${type.label}${state ? ` (${state.label})` : ''}`, `${what} : ${whenLabel(date, hours)}`].join('\n'),
      categories: [type.label],
      lastModified: item.updatedAt,
      hours,
    });
  }
  if (config.meetingSeries === 'rule') {
    const grouped = seriesDrafts(input, meetings);
    out.push(...grouped.alone, ...grouped.drafts);
  } else out.push(...meetings);
  if (config.include.milestones) {
    for (const phase of input.phases) {
      if (!phase.plannedEnd) continue;
      const exit = def.phases.find((p) => p.key === phase.key)?.exit?.label;
      out.push({
        uid: `${input.projectId}-${phase.key}@project-os`,
        itemId: null,
        ref: null,
        title: phase.label,
        date: phase.plannedEnd,
        summary: exit ? `Jalon : ${exit} (fin de l’étape « ${phase.label} »)` : `Jalon : fin de l’étape « ${phase.label} »`,
        description: [`Projet : ${input.projectName}`, `Date prévue du jalon : ${formatDateFr(phase.plannedEnd)}`].join('\n'),
        categories: ['Jalon'],
        lastModified: null,
        hours: null,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.uid.localeCompare(b.uid));
}

export function planCalendar(input: CalendarInput): CalendarPlan {
  const events: CalendarEvent[] = [];
  const rows: ConnectorSyncRow[] = [];
  const links: CalendarPlan['links'] = new Map();
  const row = (d: { uid: string; itemId: string | null; ref: string | null; title: string }, over: Partial<ConnectorSyncRow>): ConnectorSyncRow => ({
    id: `event:${d.uid}`,
    kind: 'event',
    line: null,
    itemId: d.itemId,
    ref: d.ref,
    title: d.title,
    status: 'unchanged',
    changes: [],
    state: null,
    decision: null,
    allowed: [],
    errors: [],
    warnings: [],
    decisionTaken: false,
    ...over,
  });
  const change = (label: string, before: string | null, after: string) => ({
    target: label === 'Date' ? 'date' : 'summary',
    label,
    master: 'project' as const,
    base: before,
    project: after,
    file: before ?? '',
    result: after,
    direction: 'to_file' as const,
    conflictId: null,
    resolution: null,
    note: null,
  });
  for (const d of drafts(input)) {
    const hours = hoursKey(d.hours);
    // Les heures n'entrent dans l'empreinte que si elles existent : une journée entière garde l'empreinte d'avant cette tranche.
    // Série (R2) : la règle, les dates retirées et les séances modifiées seules entrent dans l'empreinte.
    const overrides = d.overrides?.map((o) => ({ date: o.date, planned: o.plannedDate, summary: o.summary, hours: hoursKey(o.hours) }));
    const hash = canonicalJson({ date: d.date, summary: d.summary, description: d.description, categories: d.categories, ...(hours ? { hours } : {}), ...(d.repeat ? { repeat: { rule: d.repeat.rule, except: d.repeat.exceptDates, overrides } } : {}) });
    const prev = input.previous.get(d.uid);
    const sequence = !prev ? 0 : prev.hash === hash ? prev.sequence : prev.sequence + 1;
    events.push({ uid: d.uid, date: d.date, summary: d.summary, description: d.description, categories: d.categories, sequence, lastModified: d.lastModified, ...(d.hours ? { hours: d.hours } : {}), ...(d.repeat ? { repeat: d.repeat } : {}) });
    const start = d.hours ? { time: d.hours.start, timeZone: d.hours.timeZone } : null;
    for (const o of d.overrides ?? []) {
      events.push({
        uid: d.uid,
        date: o.date,
        summary: o.summary,
        description: [`Projet : ${input.projectName}`, `Séance prévue le ${whenLabel(o.plannedDate, d.hours)}, déplacée ou modifiée seule`, `Date : ${whenLabel(o.date, o.hours)}`].join('\n'),
        categories: d.categories,
        sequence,
        lastModified: o.lastModified,
        ...(o.hours ? { hours: o.hours } : {}),
        recurrenceOf: { date: o.plannedDate, start },
      });
    }
    links.set(d.uid, { hash, sequence, summary: d.summary, date: d.date, ...(hours ? { hours } : {}), itemId: d.itemId });
    const info = { uid: d.uid, itemId: d.itemId, ref: d.ref, title: d.summary };
    if (!prev) {
      rows.push(row(info, { status: 'create', changes: [change('Date', null, whenLabel(d.date, d.hours))] }));
    } else if (prev.hash !== hash) {
      const changes = [];
      if (prev.date !== d.date || (prev.hours ?? null) !== hours) changes.push(change('Date', whenOfBase(prev), whenLabel(d.date, d.hours)));
      if (prev.summary !== d.summary) changes.push(change('Intitulé', prev.summary, d.summary));
      if (changes.length === 0) changes.push(change('Intitulé', 'description modifiée', d.summary));
      rows.push(row(info, { status: 'update', changes }));
    } else {
      rows.push(row(info, {}));
    }
  }
  for (const [uid, prev] of input.previous) {
    if (links.has(uid)) continue;
    rows.push(
      row(
        { uid, itemId: null, ref: null, title: prev.summary },
        {
          status: 'remove',
          warnings: ['Événement retiré du fichier : l’objet ou le jalon n’a plus de date, a été annulé ou supprimé. Aucun objet n’est modifié.'],
        },
      ),
    );
  }
  return { events, rows, links };
}
