/**
 * Journal de chantier rempli sur un téléphone (D-1560, D-1561, UC-16). Une page garde plusieurs journées et rend un fichier : il vient de l'extérieur.
 * Une journée est retrouvée par sa date et complétée, jamais doublée ni écrasée. Ce qui changera est calculé ici, une seule fois, pour la relecture
 * et pour l'écriture.
 */
import { z } from 'zod';
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { missingRequired } from '../domain/field-rules';
import { normalizeFieldValue, startValue } from '../domain/fields';
import { fileLinkName, fileLinks } from '../domain/link-fields';
import { findType } from '../domain/method-model';
import { FIELD_PHOTOS_MAX, FIELD_TEXT_MAX, fieldPhotoName, noteId, noteItemId, noteLine, noteMark, notePhotos, noteText, readNoteFile } from '../domain/phone-notes';
import { MIN_DATE } from '../domain/workdays';
import { crewCompanies, siteDays, siteDayTitle } from './compute';
import type { SitelogConfig, SitelogField } from './config';
import { companyKey, CREW_COMPANY_CHARS, CREW_LINES_MAX, crewFrom, readCrew, writeCrew } from './crew';

export const SITE_NOTES_FORMAT = 'project-os/journal-de-chantier';
export const SITE_NOTES_VERSION = 1;
export const SITE_NOTES_EXTENSION = 'posjournal';
export const SITE_NOTES_DAYS_MAX = 31;
export const SITE_NUMBER_CHARS = 10;
const OPTION_CHARS = 200;
const COMPANIES_MAX = 200;

/** Ce que la page demande pour une journée, et le champ du réglage qui le garde. L'ordre est celui de la page. */
export const DAY_NOTES = {
  morning: 'morningField',
  afternoon: 'afternoonField',
  low: 'lowField',
  high: 'highField',
  lost: 'lostHoursField',
  crew: 'crewField',
  work: 'workField',
  deliveries: 'deliveriesField',
  incidents: 'incidentsField',
} as const satisfies Record<string, SitelogField>;
export type DayNote = keyof typeof DAY_NOTES;
const NOTES = Object.keys(DAY_NOTES) as DayNote[];

const number = z.string().regex(/^(?:-?\d{1,6}(?:[.,]\d{1,3})?)?$/);
const FileSchema = z
  .strictObject({
    format: z.literal(SITE_NOTES_FORMAT),
    version: z.literal(SITE_NOTES_VERSION),
    projectId: noteItemId,
    notesId: noteId,
    days: z
      .array(
        z.strictObject({
          id: noteId,
          date: z.string().refine((d) => isIsoDate(d) && d >= MIN_DATE),
          morning: noteLine(OPTION_CHARS),
          afternoon: noteLine(OPTION_CHARS),
          low: number,
          high: number,
          lost: number,
          crew: z.array(z.strictObject({ company: noteLine(CREW_COMPANY_CHARS), people: noteLine(4) })).max(CREW_LINES_MAX),
          work: noteText(FIELD_TEXT_MAX),
          deliveries: noteText(FIELD_TEXT_MAX),
          incidents: noteText(FIELD_TEXT_MAX),
          photos: notePhotos,
        }),
      )
      .min(1)
      .max(SITE_NOTES_DAYS_MAX),
  })
  .refine((f) => {
    const photos = f.days.flatMap((d) => d.photos.map((p) => p.id));
    return photos.length <= FIELD_PHOTOS_MAX && [photos, f.days.map((d) => d.id), f.days.map((d) => d.date)].every((all) => new Set(all).size === all.length);
  });
export type SiteNotesFile = z.infer<typeof FileSchema>;
type NotedDay = SiteNotesFile['days'][number];

export const parseSiteNotes = (content: string): SiteNotesFile | null => readNoteFile(FileSchema, content);

/* ------------------------------------------------------------------ La page à emporter */

export interface SiteSheet {
  projectId: string;
  projectName: string;
  asks: { note: DayNote; label: string; help: string | null; required: boolean; options: string[]; min: number | null; max: number | null }[];
  photos: boolean;
  companies: string[];
  /** Entreprises de la dernière journée notée, sans leurs nombres : ils sont à compter de nouveau. */
  lastCrew: string[];
}

const fieldOf = (def: MethodDefinition, config: SitelogConfig, note: DayNote): FieldDef | undefined => findType(def, config.typeKey)?.fields.find((f) => f.key === config[DAY_NOTES[note]]);

/** Pourquoi le journal ne se remplit pas sur un téléphone ; `null` : rien ne s'y oppose. */
export function siteNotesProblem(def: MethodDefinition, config: SitelogConfig): string | null {
  const type = findType(def, config.typeKey)!;
  const start = Object.fromEntries(type.fields.map((f) => [f.key, (startValue(f) ?? null) as FieldValue]));
  const asked = Object.fromEntries([config.dateField, ...NOTES.map((n) => config[DAY_NOTES[n]])].flatMap((key) => (key ? [[key, 'x']] : [])));
  const missing = missingRequired(type.fields.filter((f) => !f.formula), { ...start, ...asked }, { title: 'x' });
  return missing.length > 0 ? `La page ne demande pas tout ce que la méthode exige. ${missing.map((i) => i.message).join(' ')}` : null;
}

export function siteSheet(def: MethodDefinition, config: SitelogConfig, items: readonly Item[], project: { id: string; name: string }): SiteSheet {
  const days = siteDays(def, config, items);
  const short = (names: readonly string[]) => names.filter((n) => n.length <= CREW_COMPANY_CHARS);
  return {
    projectId: project.id,
    projectName: project.name,
    asks: NOTES.flatMap((note) => {
      const f = fieldOf(def, config, note);
      if (!f) return [];
      const help = f.type === 'longtext' && note !== 'crew' ? (f.description ?? null) : null;
      return [{ note, label: f.label, help, required: f.required === true, options: (f.options ?? []).filter((o) => !o.retired).map((o) => o.label), min: f.min ?? null, max: f.max ?? null }];
    }),
    photos: !!config.photosField,
    companies: short(crewCompanies(def, days, items)).slice(0, COMPANIES_MAX),
    lastCrew: short(days.find((d) => d.crew.length > 0)?.crew.map((l) => l.company) ?? []).slice(0, CREW_LINES_MAX),
  };
}

/* ------------------------------------------------------------------ Le retour */

/**
 * Ce que les imports de ces notes ont fait d'une journée : des empreintes, jamais les textes. `seen` : dernière valeur du téléphone déjà traitée ;
 * `own` : valeur que ces notes ont elles-mêmes écrite dans le projet, la seule qu'elles peuvent remplacer. Une clé par champ, et par entreprise.
 * `lines` et `ownLines` : la même chose pour chaque ligne d'un texte.
 */
export interface DayMarks {
  seen: Record<string, string>;
  own: Record<string, string>;
  lines: string[];
  ownLines: string[];
}
export interface DayBefore extends DayMarks {
  itemId: string;
}
export interface SiteNotesBefore {
  days: ReadonlyMap<string, DayBefore>;
  /** Toutes les fiches d'une journée : deux si elle est entrée deux fois (D-1562). */
  cards: ReadonlyMap<string, ReadonlySet<string>>;
  photos: ReadonlySet<string>;
}

export interface PlannedDay {
  id: string;
  date: string;
  /** Journée du projet qui reçoit ces notes ; `null` : à créer. */
  itemId: string | null;
  ref: string | null;
  /** Déjà importée, puis supprimée dans le projet : elle ne revient pas. */
  gone: boolean;
  title: string;
  fields: FieldValues;
  /** Ce qui entre, à relire. */
  adds: { label: string; text: string }[];
  /** Ce que le projet dit autrement : gardé tel quel, à reporter à la main. */
  toReport: string[];
  photos: number;
  /** Ce qui empêche cette journée d'entrer. */
  problems: string[];
  marks: DayMarks;
}
export interface SiteNotesPlan {
  days: PlannedDay[];
  /** Ce qui empêche tout l'import. */
  problems: string[];
}

const same = (a: string, b: string): boolean => companyKey(a) === companyKey(b);
const textOf = (v: unknown): string => (v === null || v === undefined ? '' : String(v).replace(/\r\n?/g, '\n').trim());
const lineMark = (note: DayNote, line: string): string => noteMark(`${note}|${line.trim()}`);
const NO_MARKS: DayMarks = { seen: {}, own: {}, lines: [], ownLines: [] };
const LEFT = 'n’est pas dans ces notes du téléphone, gardé dans le projet';

/** Une valeur seule : météo, nombre, effectif d'une entreprise. Une valeur du projet ne change que si ces notes l'ont écrite et que personne n'y a touché. */
function settleValue(key: string, noted: string, now: string, before: DayMarks, marks: DayMarks): 'write' | 'keep' | 'differs' {
  const [mark, here] = [noteMark(noted), noteMark(now)];
  const mine = before.own[key] === here;
  const known = before.seen[key] === mark;
  if (now === noted || known) {
    marks.seen[key] = mark;
    if (mine) marks.own[key] = here;
    return 'keep';
  }
  if (now && !mine) {
    // Garde l'ancien repère : le prochain import redira la différence tant qu'elle existe.
    if (before.seen[key] !== undefined) marks.seen[key] = before.seen[key];
    return 'differs';
  }
  marks.seen[key] = marks.own[key] = mark;
  return 'write';
}

interface Merged {
  /** Valeur à écrire ; absente : le champ ne change pas. */
  value?: string;
  adds: string[];
  toReport: string[];
}

/** Effectifs : chaque entreprise se juge seule. */
function mergeCrew(now: string, noted: string, before: DayMarks, marks: DayMarks): Merged {
  const { lines, other } = readCrew(now);
  const { lines: phone } = readCrew(noted);
  const keyOf = (company: string) => `crew|${noteMark(companyKey(company))}`;
  const adds: string[] = [];
  const toReport = lines.filter((l) => before.own[keyOf(l.company)] === noteMark(String(l.people)) && !phone.some((x) => same(x.company, l.company))).map((l) => `${writeCrew([l])} ${LEFT}`);
  for (const line of phone) {
    const at = lines.findIndex((l) => same(l.company, line.company));
    const here = at < 0 ? '' : String(lines[at]!.people);
    const what = settleValue(keyOf(line.company), String(line.people), here, before, marks);
    const text = writeCrew([line]);
    if (what === 'differs') toReport.push(`${text} sur le téléphone, ${here} dans le projet`);
    if (what !== 'write') continue;
    adds.push(here ? `${text} (remplace ${here})` : text);
    if (at < 0) lines.push(line);
    else lines[at] = line;
  }
  return { ...(adds.length > 0 ? { value: writeCrew(lines, other) } : {}), adds, toReport };
}

/** Texte : les lignes nouvelles s'ajoutent à la fin. Aucune n'est retirée : deux fichiers des mêmes notes se réunissent. */
function mergeText(note: DayNote, now: string, noted: string, before: DayMarks, marks: DayMarks): Merged {
  const here = now ? now.split('\n') : [];
  const phone = noted.split('\n').filter((l) => l.trim());
  const [seen, own] = [new Set(before.lines), new Set(before.ownLines)];
  const [hereMarks, phoneMarks] = [here, phone].map((all) => new Set(all.map((l) => lineMark(note, l)))) as [Set<string>, Set<string>];
  const adds = phone.filter((l) => !hereMarks.has(lineMark(note, l)) && !seen.has(lineMark(note, l)));
  marks.lines.push(...phoneMarks);
  marks.ownLines.push(...[...phoneMarks].filter((m) => own.has(m)), ...adds.map((l) => lineMark(note, l)));
  const gone = here.filter((l) => own.has(lineMark(note, l)) && !phoneMarks.has(lineMark(note, l)));
  return { ...(adds.length > 0 ? { value: [...here, ...adds].join('\n') } : {}), adds, toReport: gone.map((l) => `« ${l.trim()} » ${LEFT}`) };
}

/** Texte à garder pour ce que la page a noté, ou ce qui l'empêche. */
function notedValue(field: FieldDef, note: DayNote, day: NotedDay): { text: string; value: FieldValue; problem?: string } {
  if (note === 'crew') {
    const { lines, problem } = crewFrom(day.crew);
    const text = writeCrew(lines);
    return { text, value: text || null, ...(problem ? { problem } : {}) };
  }
  const text = textOf(day[note]);
  if (field.type === 'enum') {
    const key = field.options?.find((o) => !o.retired && same(o.label, text))?.key;
    return { text, value: key ?? null };
  }
  const { value, issue } = normalizeFieldValue(field, field.type === 'number' && text ? Number(text.replace(',', '.')) : text);
  return { text, value, ...(issue ? { problem: issue } : {}) };
}

function planDay(def: MethodDefinition, config: SitelogConfig, day: NotedDay, item: Item | undefined, before: DayBefore | undefined): Pick<PlannedDay, 'fields' | 'adds' | 'toReport' | 'marks'> & { problems: string[] } {
  const fields: FieldValues = {};
  const adds: PlannedDay['adds'] = [];
  const toReport: string[] = [];
  const problems: string[] = [];
  const done = before ?? NO_MARKS;
  // Une ligne déjà traitée le reste, même absente cette fois : retirée du projet, elle ne revient pas.
  const marks: DayMarks = { seen: {}, own: {}, lines: [...done.lines], ownLines: [] };
  for (const note of NOTES) {
    const field = fieldOf(def, config, note);
    if (!field) continue;
    const { text, value, problem } = notedValue(field, note, day);
    if (problem) {
      problems.push(problem);
      continue;
    }
    const now = textOf(item?.fields[field.key]);
    const report = (what: string): unknown => toReport.push(`${field.label} : ${what}.`);
    if (field.type === 'longtext') {
      const merged = note === 'crew' ? mergeCrew(now, text, done, marks) : mergeText(note, now, text, done, marks);
      if (merged.value !== undefined) fields[field.key] = merged.value;
      else if (!item) fields[field.key] = null;
      if (merged.adds.length > 0) adds.push({ label: field.label, text: merged.adds.join('\n') });
      merged.toReport.forEach(report);
      continue;
    }
    const shown = (v: string): string => (field.type === 'number' ? v.replace('.', ',') : (field.options?.find((o) => o.key === v)?.label ?? v));
    if (value === null) {
      // Rien de choisi, ou un choix que la méthode n'a pas : le champ reste vide au lieu de prendre une valeur de départ que personne n'a vue.
      if (!item) fields[field.key] = null;
      if (text) report(`« ${text} » n’est pas un choix de ce projet`);
      else if (now && done.own[note] === noteMark(now)) report(`${shown(now)} ${LEFT}`);
      continue;
    }
    const noted = textOf(value);
    const what = settleValue(note, noted, now, done, marks);
    if (what === 'differs') report(`${shown(noted)} sur le téléphone, ${shown(now)} dans le projet`);
    if (what !== 'write') continue;
    fields[field.key] = value;
    adds.push({ label: field.label, text: now ? `${shown(noted)} (remplace ${shown(now)})` : shown(noted) });
  }
  marks.lines = [...new Set(marks.lines)];
  return { fields, adds, toReport, problems, marks };
}

export function planSiteNotes(def: MethodDefinition, config: SitelogConfig, items: readonly Item[], file: SiteNotesFile, before: SiteNotesBefore, today: string): SiteNotesPlan {
  const type = findType(def, config.typeKey)!;
  const stop = siteNotesProblem(def, config);
  const byId = new Map(items.map((i) => [i.id, i]));
  // Une journée déjà apportée par ce téléphone est la sienne, même si sa date a changé dans le projet.
  const claimed = new Set(file.days.flatMap((d) => [...(before.cards.get(d.id) ?? [])]));
  const open = siteDays(def, config, items).filter((d) => !claimed.has(d.id));
  const days = file.days.map((day): PlannedDay => {
    const known = before.days.get(day.id);
    const itemId = known?.itemId ?? open.find((d) => d.date === day.date)?.id ?? null;
    const item = itemId === null ? undefined : byId.get(itemId);
    const base = { id: day.id, date: day.date, itemId, ref: item?.ref ?? null, title: siteDayTitle(day.date) };
    if (known && (!item || item.deletedAt)) return { ...base, gone: true, fields: {}, adds: [], toReport: [], photos: 0, problems: [], marks: known };
    const { problems: wrong, ...plan } = planDay(def, config, day, item, known);
    if (!item && day.date > today) wrong.push('Cette date n’est pas encore passée.');
    if (!item) plan.fields[config.dateField] = day.date;
    if (item && item.fields[config.dateField] !== day.date && known?.seen.date !== noteMark(day.date)) plan.toReport.unshift(`Date : ${formatDateFr(day.date)} sur le téléphone.`);
    plan.marks.seen.date = known?.seen.date ?? noteMark(day.date);
    if (wrong.length === 0 && (!item || Object.keys(plan.fields).length > 0)) wrong.push(...missingRequired(type.fields.filter((f) => !f.formula && (item || f.defaultValue === undefined || f.key in plan.fields)), { ...item?.fields, ...plan.fields }, { title: base.title }).map((i) => i.message));
    const shown = new Set(config.photosField && item ? fileLinks(item.fields[config.photosField]).map(fileLinkName) : []);
    return { ...base, gone: false, ...plan, problems: wrong, photos: config.photosField ? day.photos.filter((p) => !before.photos.has(p.id) && !shown.has(fieldPhotoName(p.id))).length : 0 };
  });
  return { days, problems: stop ? [stop] : [] };
}

/** Une journée où il n'y a rien à écrire. */
export const isSettled = (d: PlannedDay): boolean => d.gone || (d.itemId !== null && Object.keys(d.fields).length === 0 && d.photos === 0);
