/**
 * Fournisseurs de l'annuaire, salles et matériel partagés (à l'Espace de travail, sans projet), déroulés d'un projet (D-830) : textes cherchés et
 * lignes rendues. L'index (`text-index.ts`) et le service lisent les mêmes champs : ce que l'un trouve, l'autre le trouve.
 */
import { THING_KIND_LABELS, type ThingKind } from '../../../core/bookings';
import type { SearchRawField, SearchRawRow } from '../../../core/contracts/api/search';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import type { SearchField } from '../../../core/domain/search-rank';
import { matchText } from '../../../core/domain/search-text';
import { plural } from '../../../core/domain/text';
import { localTime } from '../../../core/reminders/personal';
import { RUNSHEET_STATE_LABELS, runsheetState } from '../../../core/runsheets/model';
import { toSheet, toStep, type SheetRow, type StepRow } from '../../../core/runsheets/rows';

export interface SupplierRow {
  id: string;
  name: string;
  other_names: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  updated_at: string;
}
export interface ThingRow {
  id: string;
  name: string;
  kind: ThingKind;
  place: string;
  count: number;
  notes: string;
  retired_at: string | null;
  updated_at: string;
}

export type FieldText = readonly [SearchField, string];

/** Autres écritures d'un nom ; une liste illisible ne fait pas échouer la recherche. */
function otherNames(json: string): string[] {
  try {
    const list = JSON.parse(json) as unknown;
    return Array.isArray(list) ? list.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

/** Le mot de la famille se cherche aussi : « fournisseur Dupont », « salle Horizon ». */
export const supplierTexts = (r: SupplierRow): FieldText[] => [
  ['title', r.name],
  ['type', 'Fournisseur'],
  ...otherNames(r.other_names).map((n): FieldText => ['field', n]),
  ['assignee', r.contact],
  ['field', r.phone],
  ['field', r.email],
  ['field', r.address],
  ['note', r.notes],
];
export const thingTexts = (r: ThingRow): FieldText[] => [['title', r.name], ['type', THING_KIND_LABELS[r.kind]], ['field', r.place], ['note', r.notes]];
export const sheetTexts = (r: SheetRow, steps: readonly StepRow[]): FieldText[] => [
  ['title', r.title],
  ['type', 'Déroulé'],
  ['note', r.notes],
  ...steps.flatMap((s): FieldText[] => [['agenda', s.title], ['note', s.details], ['assignee', s.assignee ?? ''], ['note', s.note]]),
];

/** Champs qui portent un mot, ou `null` si tous les mots n'y sont pas. Le nom de la famille ne fait pas un extrait. */
export function found(texts: readonly FieldText[], words: readonly string[]): SearchRawField[] | null {
  const fields: SearchRawField[] = [];
  const seen = new Set<number>();
  for (const [field, text] of texts) {
    const m = matchText(text, words);
    if (m.hits.length === 0) continue;
    for (const h of m.hits) seen.add(h.word);
    fields.push({ field, hits: m.hits, snippet: field === 'type' ? '' : m.snippet });
  }
  return seen.size < words.length ? null : fields;
}

/** Ce qui n'est à aucun projet. */
export const NO_PROJECT = { projectId: null, itemId: null, projectName: '', projectDeleted: false, ref: '' } as const;
export const joined = (parts: readonly string[]): string => parts.filter((p) => p !== '').join(' · ');

export function supplierHit(r: SupplierRow, words: readonly string[]): SearchRawRow | null {
  const fields = found(supplierTexts(r), words);
  return fields && { ...NO_PROJECT, kind: 'supplier', id: r.id, title: r.name, typeLabel: joined([r.contact, r.phone, r.email]), state: null, updatedAt: r.updated_at, fields };
}

/** Retirée de la liste, une fiche se cherche avec ce qui est archivé. */
export function thingHit(r: ThingRow, words: readonly string[]): SearchRawRow | null {
  const fields = found(thingTexts(r), words);
  const count = Number(r.count);
  return fields && { ...NO_PROJECT, kind: 'thing', id: r.id, title: r.name, typeLabel: joined([THING_KIND_LABELS[r.kind], r.place, count > 1 ? plural(count, 'exemplaire', 'exemplaires') : '']), state: r.retired_at === null ? null : 'archived', updatedAt: r.updated_at, fields };
}

/** Une ligne par déroulé, trouvé par son nom, ses notes ou ses étapes ; le projet est ajouté par le service. */
export function sheetHit(r: SheetRow, steps: readonly StepRow[], words: readonly string[]): Pick<SearchRawRow, 'kind' | 'id' | 'itemId' | 'title' | 'ref' | 'typeLabel' | 'updatedAt' | 'fields'> | null {
  const fields = found(sheetTexts(r, steps), words);
  if (!fields) return null;
  const start = new Date(r.start_at);
  const when = Number.isNaN(start.getTime()) ? '' : `début prévu le ${formatDateFr(toIsoDate(start))} à ${localTime(start)}`;
  return { kind: 'runsheet', id: r.id, itemId: null, title: r.title, ref: '', typeLabel: joined([RUNSHEET_STATE_LABELS[runsheetState(toSheet(r, steps.map(toStep)))], when]), updatedAt: r.updated_at, fields };
}
