/**
 * Réservations trouvées par leur motif, formulaires, rappels de la personne et modèles de projet (D-1380), sondages d'un projet (D-1499) : textes cherchés et lignes rendues.
 * L'index (`text-index.ts`) et le service lisent les mêmes champs. Une réservation, un formulaire ou un rappel suit son projet ; sans projet, il est à
 * l'Espace de travail, comme un modèle de projet.
 */
import type { SearchRawRow } from '../../../core/contracts/api/search';
import { dayOf } from '../../../core/bookings';
import { spanText } from '../../../core/bookings/words';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { localTime } from '../../../core/reminders/personal';
import { SURVEY_STATE_LABELS, type SurveyState } from '../../../core/surveys/model';
import { found, joined, type FieldText } from './shared-rows';

export interface BookingRow {
  id: string;
  start_at: string;
  end_at: string;
  label: string;
  series_id: string | null;
  thing_name: string;
  updated_at: string;
}
export interface FormRow {
  id: string;
  title: string;
  definition: string;
  updated_at: string;
}
export interface SurveyRow {
  id: string;
  title: string;
  intro: string;
  questions: string;
  state: SurveyState;
  updated_at: string;
}
export interface ReminderRow {
  id: string;
  item_id: string | null;
  note: string;
  remind_at: string | null;
  days_before: number | null;
  time_of_day: string | null;
  updated_at: string;
  item_title: string | null;
}
export interface ModelRow {
  id: string;
  title: string;
  method_name: string;
  content: string;
  archived_at: string | null;
  updated_at: string;
}

type Hit = Pick<SearchRawRow, 'kind' | 'id' | 'itemId' | 'title' | 'ref' | 'typeLabel' | 'updatedAt' | 'fields' | 'day'>;

/** Un contenu illisible ne fait pas échouer la recherche : l'objet se trouve encore par son nom. */
function readJson(text: string): Record<string, unknown> {
  try {
    const value = JSON.parse(text) as unknown;
    return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const textIn = (value: unknown): string => (typeof value === 'string' ? value : '');
const listIn = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => v !== null && typeof v === 'object') : []);

export const bookingTexts = (r: Pick<BookingRow, 'label'>): FieldText[] => [['title', r.label], ['type', 'Réservation']];
export const reminderTexts = (r: Pick<ReminderRow, 'note'>): FieldText[] => [['title', r.note], ['type', 'Rappel']];
export function formTexts(r: Pick<FormRow, 'title' | 'definition'>): FieldText[] {
  const asked = readJson(r.definition).questionnaire as Record<string, unknown> | undefined;
  return [['title', r.title], ['type', 'Formulaire'], ['note', textIn(asked?.intro)], ...listIn(asked?.questions).map((q): FieldText => ['field', textIn(q.label)])];
}
/** Le titre et ce qui est demandé ; jamais une réponse : elle peut dire ce qu'une personne a écrit. */
export const surveyTexts = (r: Pick<SurveyRow, 'title' | 'intro' | 'questions'>): FieldText[] => [
  ['title', r.title],
  ['type', 'Sondage'],
  ['note', r.intro],
  ...listIn(readJson(r.questions)).map((q): FieldText => ['field', textIn((q.field as Record<string, unknown> | undefined)?.label)]),
];
export function modelTexts(r: Pick<ModelRow, 'title' | 'method_name' | 'content'>): FieldText[] {
  const content = readJson(r.content);
  return [['title', r.title], ['type', 'Modèle de projet'], ['field', r.method_name], ['description', textIn(content.description)], ...listIn(content.items).map((i): FieldText => ['agenda', textIn(i.title)])];
}

/** Le motif doit porter un mot : « réservation » seul ne fait pas défiler tout le calendrier. */
const byTitle = (fields: SearchRawRow['fields'] | null) => (fields?.some((f) => f.field === 'title') ? fields : null);

/**
 * Réservations trouvées, dans l'ordre des dates ; une réservation qui se répète ne donne qu'une ligne : sa prochaine date, sinon la dernière.
 * `now` : moment présent, à l'heure du lieu.
 */
export function bookingHits(rows: readonly BookingRow[], words: readonly string[], now: string): Hit[] {
  const kept = new Map<string, { row: BookingRow; fields: SearchRawRow['fields']; dates: number }>();
  for (const row of rows) {
    const fields = byTitle(found(bookingTexts(row), words));
    if (!fields) continue;
    const key = row.series_id === null ? row.id : `${row.series_id} ${row.label}`;
    const known = kept.get(key);
    if (!known) kept.set(key, { row, fields, dates: 1 });
    else {
      known.dates += 1;
      if (known.row.end_at <= now) known.row = row;
    }
  }
  return [...kept.values()].map(({ row, fields, dates }) => ({
    kind: 'booking', id: row.id, itemId: null, title: row.label, ref: '', updatedAt: row.updated_at, fields, day: dayOf(row.start_at),
    typeLabel: joined([row.thing_name, spanText({ startAt: row.start_at, endAt: row.end_at }), dates > 1 ? plural(dates, 'date', 'dates') : '']),
  }));
}

export function formHit(r: FormRow, words: readonly string[]): Hit | null {
  const fields = found(formTexts(r), words);
  return fields && { kind: 'form', id: r.id, itemId: null, title: r.title, ref: '', typeLabel: '', updatedAt: r.updated_at, fields };
}

export function surveyHit(r: SurveyRow, words: readonly string[]): Hit | null {
  const fields = found(surveyTexts(r), words);
  return fields && { kind: 'survey', id: r.id, itemId: null, title: r.title, ref: '', typeLabel: SURVEY_STATE_LABELS[r.state], updatedAt: r.updated_at, fields };
}

function reminderWhen(r: ReminderRow): string {
  if (r.remind_at !== null) {
    const at = new Date(r.remind_at);
    return Number.isNaN(at.getTime()) ? '' : `le ${formatDateFr(toIsoDate(at))} à ${localTime(at)}`;
  }
  const days = Number(r.days_before ?? 0);
  return `${days === 0 ? 'le jour de l’échéance' : `${plural(days, 'jour', 'jours')} avant l’échéance`}, à ${r.time_of_day ?? ''}`;
}
/** Rappel de la personne : son texte. Sans texte, l'élément se trouve déjà lui-même. */
export function reminderHit(r: ReminderRow, words: readonly string[]): Hit | null {
  const fields = byTitle(found(reminderTexts(r), words));
  return fields && { kind: 'reminder', id: r.id, itemId: r.item_id, title: r.note, ref: '', typeLabel: joined([reminderWhen(r), r.item_title === null ? '' : `sur « ${r.item_title} »`]), updatedAt: r.updated_at, fields };
}

/** Modèle de projet : son nom, sa méthode, sa description et les éléments qu'il pose. */
export function modelHit(r: ModelRow, words: readonly string[]): (Hit & Pick<SearchRawRow, 'state'>) | null {
  const fields = found(modelTexts(r), words);
  return fields && { kind: 'model', id: r.id, itemId: null, title: r.title, ref: '', typeLabel: r.method_name, state: r.archived_at === null ? null : 'archived', updatedAt: r.updated_at, fields };
}
