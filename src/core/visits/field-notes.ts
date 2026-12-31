/**
 * Notes prises sur un téléphone pendant une visite (D-1131, UC-16). Une page remplie hors de Project OS rend un fichier : il vient de l'extérieur,
 * donc bornes, forme stricte et textes propres. Ce qui changera est calculé ici, une seule fois, pour la relecture et pour l'écriture.
 */
import { z } from 'zod';
import type { FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { missingRequired } from '../domain/field-rules';
import { fileLinkName, fileLinks, FILES_IN_FIELD_MAX } from '../domain/link-fields';
import { findType } from '../domain/method-model';
import { isCleanText } from '../domain/project-file';
import { SIMILARITY_THRESHOLD, similarity } from '../meetings/similarity';
import { isPending, visitsOverview, type ReserveLine } from './compute';
import type { VisitsConfig } from './config';
import { GRID_POINT_CHARS, GRID_POINTS_MAX, pointKey, pointLabels, pointText, POINT_STATES, readGrid, writeGrid, type GridPoint, type PointState } from './grid';

export const FIELD_NOTES_FORMAT = 'project-os/notes-de-visite';
export const FIELD_NOTES_VERSION = 1;
export const FIELD_NOTES_EXTENSION = 'posvisite';
export const FIELD_NOTES_MAX_BYTES = 80 * 1024 * 1024;
export const FIELD_RESERVES_MAX = 100;
/** Photos d'un fichier, toutes places comprises. */
export const FIELD_PHOTOS_MAX = 60;
export const FIELD_PHOTO_MAX_CHARS = 2_000_000;
export const FIELD_TITLE_MAX = 500;
export const FIELD_WORDS_MAX = 200;
export const FIELD_TEXT_MAX = 20_000;

/** Contrôles (sauf tabulation et saut de ligne) et marques de sens de lecture : invisibles, ils maquillent un texte. */
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const text = (max: number) => z.string().max(max).refine(isCleanText).transform((t) => t.replace(HIDDEN, ''));
const line = (max: number) => text(max).transform((t) => t.replace(/\s+/g, ' ').trim());
const mark = z.string().regex(/^[0-9a-f]{32}$/);
const itemId = z.string().regex(/^[0-9a-f-]{16,64}$/);
const photo = z.strictObject({ id: mark, data: z.string().min(8).max(FIELD_PHOTO_MAX_CHARS).regex(/^[A-Za-z0-9+/]+={0,2}$/) });
const photos = z.array(photo).max(FILES_IN_FIELD_MAX);

const FileSchema = z
  .strictObject({
    format: z.literal(FIELD_NOTES_FORMAT),
    version: z.literal(FIELD_NOTES_VERSION),
    projectId: itemId,
    /** `null` : visite commencée sur le téléphone, à créer. */
    visitId: itemId.nullable(),
    notesId: mark,
    title: line(FIELD_TITLE_MAX),
    date: z.string().refine(isIsoDate).nullable(),
    notes: text(FIELD_TEXT_MAX),
    points: z.array(z.strictObject({ text: line(GRID_POINT_CHARS).pipe(z.string().min(1)), state: z.enum(POINT_STATES) })).max(GRID_POINTS_MAX),
    reserves: z.array(z.strictObject({ id: mark, title: line(FIELD_TITLE_MAX).pipe(z.string().min(1)), place: line(FIELD_WORDS_MAX), company: line(FIELD_WORDS_MAX), photos })).max(FIELD_RESERVES_MAX),
    photos,
  })
  .refine((f) => {
    const all = [...f.photos, ...f.reserves.flatMap((r) => r.photos)].map((p) => p.id);
    return all.length <= FIELD_PHOTOS_MAX && new Set(all).size === all.length && new Set(f.reserves.map((r) => r.id)).size === f.reserves.length;
  });
export type FieldNotesFile = z.infer<typeof FileSchema>;

/** `null` : ce n'est pas un fichier de notes. La forme est stricte : une clé inconnue, « __proto__ » compris, est refusée. */
export function parseFieldNotes(content: string): FieldNotesFile | null {
  try {
    const read = FileSchema.safeParse(JSON.parse(content.charCodeAt(0) === 0xfeff ? content.slice(1) : content));
    return read.success ? read.data : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ La page à emporter */

export interface FieldSheet {
  projectId: string;
  projectName: string;
  visit: { id: string; ref: string; title: string; date: string | null; place: string | null } | null;
  points: GridPoint[];
  /** Ce que la méthode sait garder. */
  asks: { place: boolean; company: boolean; reservePhotos: boolean; visitPhotos: boolean; notes: boolean };
  places: string[];
  companies: string[];
  open: { ref: string; title: string; place: string | null; company: string | null }[];
  /** Réserves à lever que la page ne montre pas, faute de place. */
  openLeft: number;
}

const NAMES_MAX = 200;
const OPEN_MAX = 200;
const fieldOf = (def: MethodDefinition, typeKey: string, key: string | undefined): FieldDef | undefined => findType(def, typeKey)?.fields.find((f) => f.key === key);
const names = (list: readonly (string | null)[]): string[] => [...new Set(list.filter((n): n is string => !!n && n.length <= FIELD_WORDS_MAX))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).slice(0, NAMES_MAX);

/** Valeurs proposées pour un lieu ou une entreprise : les options, les fiches désignées, ou ce qui a déjà été écrit. */
function offered(field: FieldDef | undefined, items: readonly Item[], written: readonly (string | null)[]): string[] {
  if (field?.type === 'enum') return names((field.options ?? []).filter((o) => !o.retired).map((o) => o.label));
  if (field?.type === 'reference') return names(items.filter((i) => !i.deletedAt && i.typeKey === field.refType).map((i) => i.title));
  return names(written);
}

/** Pourquoi aucune visite ne se note ici ; `null` : rien ne s'y oppose. */
export function fieldNotesProblem(def: MethodDefinition, config: VisitsConfig): string | null {
  if (!config.visits || !config.reserves.visitField) return 'La méthode de ce projet ne relie pas les réserves à une visite. Réglez « Réserves et visites » dans le Studio.';
  const { reserves: r, visits: v } = config;
  // Champs que la page remplit toujours ; un autre champ obligatoire ferait refuser chaque réserve au retour.
  const missing = [
    ...missingRequired(findType(def, r.typeKey)!.fields, { [r.visitField!]: 'x' }, { title: 'x' }).filter((i) => i.path !== `fields.${r.placeField}` && i.path !== `fields.${r.companyField}`),
    ...missingRequired(findType(def, v!.typeKey)!.fields, { [v!.dateField]: '2000-01-01' }, { title: 'x' }),
  ];
  return missing.length > 0 ? `La page ne demande pas tout ce que la méthode exige. ${[...new Set(missing.map((i) => i.message))].join(' ')}` : null;
}

export function fieldSheet(def: MethodDefinition, config: VisitsConfig, items: readonly Item[], project: { id: string; name: string }, visitId: string | null, withOpen: boolean, today: string): FieldSheet | null {
  const { reserves: r, visits: v } = config;
  const o = visitsOverview(def, config, items, today);
  const visit = visitId === null ? null : (o.visits.find((x) => x.id === visitId) ?? null);
  if (visitId !== null && !visit) return null;
  const place = fieldOf(def, r.typeKey, r.placeField);
  const company = fieldOf(def, r.typeKey, r.companyField);
  const long = fieldOf(def, v!.typeKey, v!.notesField)?.type === 'longtext';
  const grid = long && visit?.notes ? readGrid(visit.notes).points : [];
  const labels = pointLabels(grid);
  const open = withOpen ? o.reserves.filter(isPending) : [];
  return {
    projectId: project.id,
    projectName: project.name,
    visit: visit && { id: visit.id, ref: visit.ref, title: visit.title, date: visit.date, place: visit.place },
    points: grid.flatMap((p, n) => (p.text.length <= GRID_POINT_CHARS ? [{ ...p, text: labels[n]! }] : [])).slice(0, GRID_POINTS_MAX),
    asks: { place: !!place, company: !!company, reservePhotos: !!r.photosField, visitPhotos: !!v!.photosField, notes: long },
    places: offered(place, items, [visit?.place ?? null, ...o.reserves.map((x) => x.place)]),
    companies: offered(company, items, o.reserves.map((x) => x.company)),
    open: open.slice(0, OPEN_MAX).map((x) => ({ ref: x.ref, title: x.title, place: x.place, company: x.company })),
    openLeft: Math.max(0, open.length - OPEN_MAX),
  };
}

/* ------------------------------------------------------------------ Le retour */

/** Nom de la pièce jointe : le même à chaque import, donc une photo déjà rangée ne l'est pas deux fois. */
export const fieldPhotoName = (id: string): string => `photo-${id.slice(0, 16)}.jpg`;

/** Empreinte courte d'un texte déjà importé : le Journal ne recopie pas ce que les notes disent. */
export function noteMark(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(16).padStart(8, '0')}${(a >>> 0).toString(16).padStart(8, '0')}`;
}

/** Ce que les imports précédents des mêmes notes ont déjà apporté. Ce qui a été corrigé ou retiré depuis dans le projet n'est pas défait. */
export interface FieldNotesBefore {
  visitId: string | null;
  /** Réserve du téléphone → élément créé. */
  reserves: ReadonlyMap<string, string>;
  /** Texte de chaque réserve importée, et « visit » pour l'objet et la date d'une visite créée. */
  texts: ReadonlyMap<string, string>;
  /** Lignes de constats, une empreinte par ligne. */
  lines: readonly string[];
  points: ReadonlyMap<string, PointState>;
  photos: ReadonlySet<string>;
}
/** Repères à garder une fois ces notes écrites. */
export interface FieldNotesMarks {
  lines: string[];
  points: Record<string, PointState>;
  texts: Record<string, string>;
}
const reserveText = (r: { title: string; place: string; company: string }): string => noteMark(JSON.stringify([r.title, r.place, r.company]));

export interface PlannedReserve {
  id: string;
  title: string;
  fields: FieldValues;
  place: string;
  company: string;
  /** Mots qu'aucune option ni fiche du projet ne porte : le champ reste vide, et la relecture le dit. */
  unmatched: string[];
  photos: number;
  /** Déjà importée : seules ses photos manquantes seront ajoutées. */
  known: { itemId: string; ref: string; gone: boolean; /** Son texte a changé sur le téléphone depuis : à reporter à la main. */ changed: boolean } | null;
  /** Réserve à lever du projet qui dit presque la même chose, au même endroit : peut-être notée par un autre téléphone (D-1408). */
  twin: { ref: string; title: string } | null;
}
export interface PlannedPoint {
  text: string;
  from: PointState | null;
  to: PointState;
}
export interface FieldNotesPlan {
  visit: { id: string | null; ref: string | null; title: string; date: string | null };
  reserves: PlannedReserve[];
  points: PlannedPoint[];
  /** Lignes de constats qui ne sont pas encore dans la visite. */
  notes: string;
  /** Constats une fois tout réuni ; `null` : inchangés. */
  written: string | null;
  visitPhotos: number;
  /** Objet et date écrits sur le téléphone depuis la création de la visite : peut-être une autre visite. */
  renamed: string | null;
  marks: FieldNotesMarks;
  /** Ce qui empêche l'import. */
  problems: string[];
}

const same = (a: string, b: string): boolean => pointKey(a) === pointKey(b);

/** Valeur de champ d'un nom écrit à la main ; `undefined` : aucune option ni fiche ne porte ce nom, ou plusieurs. */
function valueOf(field: FieldDef, words: string, items: readonly Item[]): string | undefined {
  if (field.type === 'enum') return field.options?.find((o) => !o.retired && same(o.label, words))?.key;
  if (field.type !== 'reference') return words;
  const found = items.filter((i) => !i.deletedAt && i.typeKey === field.refType && same(i.title, words));
  return found.length === 1 ? found[0]!.id : undefined;
}

/** Réserve à lever la plus proche de celle-ci par son titre, au même lieu ou sans lieu dit. Un rapprochement de mots : à vérifier par la personne. */
function twinOf(open: readonly ReserveLine[], r: { title: string; place: string }): PlannedReserve['twin'] {
  let best: { line: ReserveLine; score: number } | null = null;
  for (const line of open) {
    if (line.place && r.place && !same(line.place, r.place)) continue;
    const score = same(line.title, r.title) ? 1 : similarity(line.title, r.title);
    if (score >= SIMILARITY_THRESHOLD && score > (best?.score ?? 0)) best = { line, score };
  }
  return best && { ref: best.line.ref, title: best.line.title };
}

export function planFieldNotes(def: MethodDefinition, config: VisitsConfig, items: readonly Item[], file: FieldNotesFile, before: FieldNotesBefore, today: string): FieldNotesPlan {
  const { reserves: r, visits: v } = config;
  const problems: string[] = [];
  const stop = fieldNotesProblem(def, config);
  if (stop) problems.push(stop);
  const byId = new Map(items.map((i) => [i.id, i]));
  const visitId = file.visitId ?? before.visitId;
  const item = visitId === null ? undefined : byId.get(visitId);
  if (visitId !== null && (!item || item.deletedAt || item.typeKey !== v?.typeKey)) problems.push('La visite de ces notes n’est plus dans ce projet. Si elle est dans la corbeille, remettez-la, puis recommencez.');
  const overview = visitsOverview(def, config, items, today);
  const line = item && v ? overview.visits.find((x) => x.id === item.id) : undefined;
  // Ce que ces mêmes notes ont déjà créé n'est pas comparé : sur un seul téléphone, deux réserves semblables sont voulues.
  const own = new Set(before.reserves.values());
  const others = overview.reserves.filter((x) => isPending(x) && !own.has(x.id));
  const reserveFields = findType(def, r.typeKey)?.fields ?? [];
  const reserves = file.reserves.map((x): PlannedReserve => {
    const knownId = before.reserves.get(x.id);
    const known = knownId === undefined ? undefined : byId.get(knownId);
    const fields: FieldValues = visitId !== null && r.visitField ? { [r.visitField]: visitId } : {};
    const unmatched: string[] = [];
    for (const [key, words] of [[r.placeField, x.place], [r.companyField, x.company]] as const) {
      const field = reserveFields.find((f) => f.key === key);
      if (!field || !words) continue;
      const value = valueOf(field, words, items);
      if (value === undefined && !known?.fields[field.key]) unmatched.push(`${field.label} : ${words}`);
      else if (value !== undefined) fields[field.key] = value;
    }
    const has = new Set(known && r.photosField ? fileLinks(known.fields[r.photosField]).map(fileLinkName) : []);
    if (knownId === undefined) for (const i of missingRequired(reserveFields, r.visitField ? { ...fields, [r.visitField]: 'x' } : fields, { title: x.title })) problems.push(`Réserve « ${x.title} » : ${i.message}`);
    return {
      id: x.id,
      title: x.title,
      fields,
      place: x.place,
      company: x.company,
      unmatched,
      photos: r.photosField ? x.photos.filter((p) => !before.photos.has(p.id) && !has.has(fieldPhotoName(p.id))).length : 0,
      known: knownId === undefined ? null : { itemId: knownId, ref: known?.ref ?? '', gone: !known || !!known.deletedAt, changed: before.texts.get(x.id) !== reserveText(x) },
      twin: knownId === undefined ? twinOf(others, x) : null,
    };
  });

  const field = v && fieldOf(def, v.typeKey, v.notesField);
  const long = field?.type === 'longtext';
  const old = long && typeof item?.fields[field.key] === 'string' ? (item.fields[field.key] as string) : '';
  const grid = readGrid(old).points;
  const labels = pointLabels(grid);
  const points = long ? file.points.flatMap((p): PlannedPoint[] => {
    if (before.points.get(noteMark(pointKey(p.text))) === p.state) return [];
    const at = labels.findIndex((l) => same(l, p.text));
    const now = grid[at];
    return now?.state === p.state ? [] : [{ text: labels[at] ?? pointText(p.text), from: now?.state ?? null, to: p.state }];
  }) : [];
  if (grid.length + points.filter((p) => p.from === null).length > GRID_POINTS_MAX) problems.push(`Une grille tient ${GRID_POINTS_MAX} points au plus.`);
  // Une ligne n'est écartée que si ces mêmes notes l'ont déjà apportée : la même phrase, écrite par quelqu'un d'autre, ne la fait pas perdre.
  const brought = [...before.lines];
  const lines: string[] = [];
  const notes = (long ? file.notes.replace(/\r\n?/g, '\n').split('\n') : []).filter((l) => {
    if (!l.trim()) return before.lines.length === 0;
    const at = brought.indexOf(noteMark(l.trim()));
    if (at >= 0) brought.splice(at, 1);
    else lines.push(noteMark(l.trim()));
    return at < 0;
  }).join('\n').trim();
  const next = [...grid.map((g, n) => ({ ...g, state: points.find((p) => p.from !== null && p.text === labels[n])?.to ?? g.state })), ...points.filter((p) => p.from === null).map((p) => ({ text: p.text, state: p.to }))];
  // Les lignes notées s'ajoutent avant la grille refaite : la grille est ensuite retrouvée à sa place.
  const base = points.length > 0 ? writeGrid(old, next) : old;
  const written = [base.trimEnd(), notes].filter((t) => t.trim()).join('\n\n');
  const limit = field?.max;
  if (limit !== undefined && written.length > limit) problems.push(`Le champ « ${field!.label} » de la visite n’a plus la place pour ces notes.`);
  const shown = new Set(v?.photosField && item ? fileLinks(item.fields[v.photosField]).map(fileLinkName) : []);
  const day = file.date ?? today;
  const visitText = noteMark(JSON.stringify([file.title, file.date]));
  // Sans objet, avec la même date : la seconde page n'a rien changé, elle ne dit simplement pas l'objet.
  const silent = file.title === '' && (file.date === null || file.date === line?.date);
  return {
    visit: { id: visitId, ref: item?.ref ?? null, title: item?.title ?? (file.title || `Visite du ${day.split('-').reverse().join('/')}`), date: item ? (line?.date ?? null) : day },
    reserves,
    points,
    notes,
    written: long && (points.length > 0 || notes) ? written : null,
    visitPhotos: v?.photosField ? file.photos.filter((p) => !before.photos.has(p.id) && !shown.has(fieldPhotoName(p.id))).length : 0,
    renamed: file.visitId === null && before.visitId !== null && before.texts.get('visit') !== visitText && !silent ? [file.title, file.date?.split('-').reverse().join('/')].filter(Boolean).join(', ') : null,
    marks: {
      lines,
      points: Object.fromEntries(file.points.map((p) => [noteMark(pointKey(p.text)), p.state])),
      texts: Object.fromEntries([...(before.visitId === null ? [['visit', visitText] as const] : []), ...file.reserves.map((r) => [r.id, reserveText(r)] as const)]),
    },
    problems,
  };
}
