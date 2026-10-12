/**
 * Connecteur d'agenda sortant (UC-39), calcul pur : Project OS est maître de tout l'agenda.
 * Événements « journée entière » :
 * - échéances des objets de trait `action` (rôle `due`) ;
 * - dates prévues des jalons de sortie de phase (`PhaseState.plannedEnd`) ;
 * - dates des objets de trait `meeting` (rôle `date`, sinon `start`).
 * La date d'un objet est lue par `roleDate` du noyau (règle unique, CH-25). Un objet supprimé, annulé (catégorie
 * `cancelled`) ou sans date n'est pas exporté ; l'analyse le signale s'il l'était auparavant. Identifiants stables :
 * `<id de l'objet>@project-os`, `<id du projet>-<phase>@project-os` ; `SEQUENCE` augmente à chaque changement.
 */
import type { OutgoingCalendarConfig, ConnectorSyncRow } from '../contracts/api/connectors';
import type { Item, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { canonicalJson } from '../domain/canonical';
import { formatDateFr } from '../domain/dates';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import type { CalendarEvent } from './ics';

/** Dernier état exporté d'un événement. */
export interface CalendarLinkBase {
  hash: string;
  sequence: number;
  summary: string;
  date: string;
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
  date: string;
  summary: string;
  description: string;
  categories: string[];
  lastModified: string | null;
}

function drafts(input: CalendarInput): Draft[] {
  const { def, config } = input;
  const out: Draft[] = [];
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
    out.push({
      uid: `${item.id}@project-os`,
      itemId: item.id,
      ref: item.ref,
      date,
      summary: `${item.ref} — ${item.title}`,
      description: [`Projet : ${input.projectName}`, `${type.label}${state ? ` (${state.label})` : ''}`, `${what} : ${formatDateFr(date)}`].join('\n'),
      categories: [type.label],
      lastModified: item.updatedAt,
    });
  }
  if (config.include.milestones) {
    for (const phase of input.phases) {
      if (!phase.plannedEnd) continue;
      const exit = def.phases.find((p) => p.key === phase.key)?.exit?.label;
      out.push({
        uid: `${input.projectId}-${phase.key}@project-os`,
        itemId: null,
        ref: null,
        date: phase.plannedEnd,
        summary: exit ? `Jalon : ${exit} (fin de la phase « ${phase.label} »)` : `Jalon : fin de la phase « ${phase.label} »`,
        description: [`Projet : ${input.projectName}`, `Date prévue du jalon : ${formatDateFr(phase.plannedEnd)}`].join('\n'),
        categories: ['Jalon'],
        lastModified: null,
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
    const hash = canonicalJson({ date: d.date, summary: d.summary, description: d.description, categories: d.categories });
    const prev = input.previous.get(d.uid);
    const sequence = !prev ? 0 : prev.hash === hash ? prev.sequence : prev.sequence + 1;
    events.push({ uid: d.uid, date: d.date, summary: d.summary, description: d.description, categories: d.categories, sequence, lastModified: d.lastModified });
    links.set(d.uid, { hash, sequence, summary: d.summary, date: d.date, itemId: d.itemId });
    const info = { uid: d.uid, itemId: d.itemId, ref: d.ref, title: d.summary };
    if (!prev) {
      rows.push(row(info, { status: 'create', changes: [change('Date', null, formatDateFr(d.date))] }));
    } else if (prev.hash !== hash) {
      const changes = [];
      if (prev.date !== d.date) changes.push(change('Date', formatDateFr(prev.date), formatDateFr(d.date)));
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
