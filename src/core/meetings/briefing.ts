/**
 * Page à lire avant la réunion (D-1072) : ce que l'animateur veut faire savoir, puis ce qui est déjà prévu (ordre du jour chronométré, décisions
 * à prendre, pièces jointes, suites de la réunion précédente). Même contenu à l'écran et en PDF. Le lien d'accès, qui peut porter un code, et les
 * notes n'y sont jamais.
 */
import type { MeetingDetail, Preparation } from '../contracts/api/meetings';
import type { MethodDefinition } from '../contracts/method';
import type { PrintBodyBlock, PrintDocument } from '../documents/print-html';
import { formatDateFr } from '../domain/dates';
import { findType } from '../domain/method-model';
import { clockLabel, meetingHoursLabel } from '../contracts/api/meetings';
import { agendaPlanWords, agendaTotals, minutesLabel, plannedStarts } from './agenda-plan';
import { notedParticipants } from './noted-participants';
import { meetingPlace } from './place';
import { readableNote } from './note-text';

export interface BriefingPoint {
  title: string;
  /** « 14 h 10, 15 min, Décider, Camille Martin ». */
  plan: string;
}

export interface Briefing {
  title: string;
  facts: { label: string; value: string }[];
  text: string;
  agenda: BriefingPoint[];
  /** Durée prévue de l'ordre du jour ; vide sans durée. */
  length: string;
  decisions: string[];
  files: string[];
  /** Suites de la réunion précédente : « A-12 Relancer le fournisseur (Action · En cours · Responsable : …) ». */
  previous: { title: string; lines: string[] } | null;
}

type Detail = Pick<MeetingDetail, 'meeting' | 'date' | 'hours' | 'agenda' | 'participants' | 'attachments' | 'briefing'>;

export function briefingOf(def: MethodDefinition, d: Detail, prep: Pick<Preparation, 'sections'> | null, decisionItems: ReadonlySet<string>, zone?: string): Briefing {
  const type = findType(def, d.meeting.typeKey);
  const starts = plannedStarts(d.agenda, d.hours);
  const totals = agendaTotals(d.agenda, d.hours);
  const people = d.participants.length > 0 ? d.participants.map((p) => (p.role ? `${p.name} (${p.role})` : p.name)).join(', ') : notedParticipants(type, d.meeting.fields, d.participants);
  const facts = [
    { label: 'Date', value: d.date ? `${formatDateFr(d.date)}${d.hours ? `, ${meetingHoursLabel(d.hours, zone)}` : ''}` : '' },
    { label: 'Lieu', value: meetingPlace(type, d.meeting.fields) },
    { label: 'Participants', value: people },
  ].filter((f) => f.value !== '');
  const outputs = prep?.sections.find((s) => s.key === 'previous_outputs');
  return {
    title: d.meeting.title,
    facts,
    text: (d.briefing ?? '').trim(),
    agenda: d.agenda.map((p, i) => ({ title: p.title, plan: [starts[i] ? clockLabel(starts[i]!) : '', agendaPlanWords(p)].filter(Boolean).join(', ') })),
    length: totals.planned ? minutesLabel(totals.planned) : '',
    decisions: d.agenda.filter((p) => p.purpose === 'decide' || (p.itemId !== null && decisionItems.has(p.itemId))).map((p) => p.title),
    files: d.attachments.map((a) => a.fileName),
    previous: outputs && outputs.entries.length > 0 ? { title: outputs.title, lines: outputs.entries.map((e) => `${e.ref ? `${e.ref} ` : ''}${e.title}${e.detail ? ` (${e.detail})` : ''}`) } : null,
  };
}

export const BRIEFING_HEADINGS = { text: 'À savoir avant la réunion', agenda: 'Ordre du jour', decisions: 'Ce qu’il faudra décider', files: 'À lire avant' } as const;

const spans = (text: string) => [{ kind: 'text' as const, text }];

export function briefingPrintDocument(b: Briefing, project: string, footer: string): PrintDocument {
  const list = (heading: string, lines: readonly string[], numbered = false): PrintBodyBlock[] =>
    lines.length === 0 ? [] : [{ kind: 'heading', text: heading }, ...lines.map((l, i): PrintBodyBlock => ({ kind: 'item', spans: spans(l), mark: numbered ? `${i + 1}.` : '•', depth: 0 }))];
  return {
    title: b.title,
    subtitle: `À lire avant la réunion. Projet « ${project} »`,
    tables: [],
    body: [
      ...b.facts.map((f): PrintBodyBlock => ({ kind: 'paragraph', label: f.label, spans: spans(f.value) })),
      ...(b.text ? [{ kind: 'heading' as const, text: BRIEFING_HEADINGS.text }, ...readableNote(b.text).split('\n').filter((l) => l.trim()).map((l): PrintBodyBlock => ({ kind: 'paragraph', spans: spans(l) }))] : []),
      ...list(`${BRIEFING_HEADINGS.agenda}${b.length ? ` (${b.length})` : ''}`, b.agenda.map((p) => (p.plan ? `${p.title} (${p.plan})` : p.title)), true),
      ...list(BRIEFING_HEADINGS.decisions, b.decisions),
      ...list(BRIEFING_HEADINGS.files, b.files),
      ...(b.previous ? list(b.previous.title, b.previous.lines) : []),
    ],
    footer,
    orientation: 'portrait',
  };
}
