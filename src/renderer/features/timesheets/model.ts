/**
 * Modèle d'écran de la feuille de temps (BAO-4, UC-18) — fonctions pures, sans appel ni horloge : ce que la personne a tapé dans la
 * grille, les cases à enregistrer (seulement celles qui changent), les totaux affichés. Le serveur décide et calcule tout le reste.
 */
import type { TimesheetCell, TimesheetSummaryRow, TimesheetWeek, TimesheetWeekRow } from '../../../core/contracts/api/timesheets';
import type { WorkCalendar } from '../../../core/domain/workdays';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { roundAmount } from '../../../core/finance/format';
import { workloadDaysResolver } from '../../../core/finance/workload';
import { personResolver } from '../../../core/people';
import { cleanNote, isOneLine, otherUnitText, TIME_NOTE_MAX, TIME_QUANTITY_MAX } from '../../../core/timesheets';

/** Ce que la personne a tapé, par case (`élément|jour`) ; une case absente garde la valeur enregistrée. */
export type Draft = ReadonlyMap<string, string>;
/** R-b : notes tapées, par case (`élément|jour`) ; une case absente garde la note enregistrée. */
export type NoteDraft = ReadonlyMap<string, string>;

export const cellKey = (itemId: string, day: string): string => `${itemId}|${day}`;

/** Texte d'une case → quantité ; vide : `null` (aucun temps) ; texte qui n'est pas un nombre positif ou nul borné : `'invalid'`. */
export function parseQuantity(text: string): number | null | 'invalid' {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return 'invalid';
  const n = Number(t);
  return Number.isFinite(n) && n <= TIME_QUANTITY_MAX ? roundAmount(n) : 'invalid';
}

/** Quantité enregistrée → texte de la case (virgule décimale) ; aucune : vide. */
export function quantityText(q: number | null | undefined): string {
  return q === null || q === undefined || q === 0 ? '' : String(roundAmount(q)).replace('.', ',');
}

const saved = (row: Pick<TimesheetWeekRow, 'cells'>, day: string): number | null => row.cells.find((c: TimesheetCell) => c.day === day)?.quantity ?? null;
const savedNote = (row: Pick<TimesheetWeekRow, 'cells'>, day: string): string | null => row.cells.find((c: TimesheetCell) => c.day === day)?.note ?? null;

/** R-b : note affichée d'une case — celle tapée, sinon celle enregistrée ; aucune : vide. */
export function cellNote(row: Pick<TimesheetWeekRow, 'cells' | 'itemId'>, day: string, notes: NoteDraft): string {
  return notes.get(cellKey(row.itemId, day)) ?? savedNote(row, day) ?? '';
}

/** R-b : texte de note admis (une ligne de texte simple, `TIME_NOTE_MAX` caractères au plus) ? */
export const noteValid = (text: string): boolean => text.length <= TIME_NOTE_MAX && isOneLine(text);

/** Texte affiché d'une case : ce qui a été tapé, sinon la valeur enregistrée. */
export function cellText(row: TimesheetWeekRow, day: string, draft: Draft): string {
  return draft.get(cellKey(row.itemId, day)) ?? quantityText(saved(row, day));
}

/** Valeur comptée d'une case (une saisie invalide ne compte pas). */
function cellValue(row: TimesheetWeekRow, day: string, draft: Draft): number {
  const typed = draft.get(cellKey(row.itemId, day));
  if (typed === undefined) return saved(row, day) ?? 0;
  const q = parseQuantity(typed);
  return q === 'invalid' || q === null ? 0 : q;
}

export const rowTotal = (row: TimesheetWeekRow, days: readonly string[], draft: Draft): number => roundAmount(days.reduce((n, d) => n + cellValue(row, d, draft), 0));
export const dayTotal = (rows: readonly TimesheetWeekRow[], day: string, draft: Draft): number => roundAmount(rows.reduce((n, r) => n + cellValue(r, day, draft), 0));

export interface DraftChanges {
  /**
   * Cases à enregistrer : seulement celles dont la valeur ou la note change (`null` retire le temps, et sa note). `note` : présente
   * seulement si elle change (`null` la retire) ; absente, la note enregistrée reste.
   */
  entries: { itemId: string; day: string; quantity: number | null; note?: string | null }[];
  /** Cases dont le texte n'est pas un nombre admis. */
  invalid: string[];
  /** R-b : cases dont la note tapée n'est pas une ligne de texte simple de 500 caractères au plus. */
  invalidNotes: string[];
  /** R-b (m10) : cases sans temps qui porteraient une note tapée (« une note accompagne un temps ») : rien n'est envoyé pour elles. */
  noteWithoutTime: string[];
}

/**
 * Compare la saisie à la semaine enregistrée : rien n'est envoyé pour une case inchangée (0 et vide valent « aucun temps » ; une note
 * vaut ce qu'elle vaut rognée de ses espaces). Retirer le temps d'une case retire sa note : seule une note **tapée** sur une case sans
 * temps est signalée.
 */
export function draftChanges(week: Pick<TimesheetWeek, 'rows' | 'days'>, draft: Draft, notes: NoteDraft = new Map()): DraftChanges {
  const entries: DraftChanges['entries'] = [];
  const invalid: string[] = [];
  const invalidNotes: string[] = [];
  const noteWithoutTime: string[] = [];
  for (const row of week.rows) {
    for (const day of week.days) {
      const key = cellKey(row.itemId, day);
      const typed = draft.get(key);
      const typedNote = notes.get(key);
      if (typed === undefined && typedNote === undefined) continue;
      const q = typed === undefined ? saved(row, day) : parseQuantity(typed);
      if (q === 'invalid') {
        invalid.push(key);
        continue;
      }
      if (typedNote !== undefined && !noteValid(typedNote)) {
        invalidNotes.push(key);
        continue;
      }
      const next = q === null || q === 0 ? null : q;
      const note = typedNote === undefined ? undefined : cleanNote(typedNote);
      if (next === null && note !== undefined && note !== null) {
        noteWithoutTime.push(key);
        continue;
      }
      const noteChanged = note !== undefined && next !== null && note !== savedNote(row, day);
      if (next !== saved(row, day) || noteChanged) entries.push({ itemId: row.itemId, day, quantity: next, ...(noteChanged ? { note } : {}) });
    }
  }
  return { entries, invalid, invalidNotes, noteWithoutTime };
}

/**
 * Phrase de la grille pour les temps d'une autre unité (méthode migrée) : ni affichés ni comptés, **leur note non plus** (m11) ; `null`
 * s'il n'y en a aucun.
 */
export function otherUnitGridText(count: number, unit: string): string | null {
  const base = otherUnitText(count, unit);
  if (base === null) return null;
  return `${base} ${count === 1 ? 'Sa note éventuelle n’est pas affichée.' : 'Leurs notes éventuelles ne sont pas affichées.'} Saisissez de nouveau la case pour l’enregistrer dans l’unité de la méthode.`;
}

/**
 * R-a (D-264, question 9 : « Autorisé ») — un temps se saisit aussi sur un élément terminé ou annulé (saisie tardive). La grille range ces
 * lignes dans un groupe « Terminés et annulés » après les lignes ouvertes, dans l'ordre rendu par le serveur.
 */
export function splitRows(rows: readonly TimesheetWeekRow[]): { open: TimesheetWeekRow[]; closed: TimesheetWeekRow[] } {
  return { open: rows.filter((r) => r.status === 'open'), closed: rows.filter((r) => r.status !== 'open') };
}

/** Le groupe « Terminés et annulés » est replié par défaut, sauf s'il porte un temps de la semaine (les totaux du jour le comptent). */
export function closedGroupOpenByDefault(closed: readonly Pick<TimesheetWeekRow, 'cells'>[]): boolean {
  return closed.some((r) => r.cells.length > 0);
}

/** Prévu d'une ligne du tableau : le nombre ; élément annulé : « 10 — retiré du prévu (élément annulé) » (D-264, question 8) ; sans prévu : « — ». */
export function plannedText(row: Pick<TimesheetSummaryRow, 'planned' | 'status' | 'plannedCounted'>, format: (n: number) => string): string {
  if (row.planned === null) return '—';
  return row.status === 'cancelled' ? `${format(row.planned)} — retiré du prévu (élément annulé)` : format(row.planned);
}

/**
 * Relecture m9 — un élément annulé qui porte des temps : ses temps comptent dans la charge réalisée, mais il n'a ni reste ni écart. L'écart
 * total n'est donc pas « charge réalisée + charge restante − charge totale » du pied : une phrase le dit ; `null` s'il n'y en a aucun.
 */
export function cancelledVarianceText(rows: readonly Pick<TimesheetSummaryRow, 'status' | 'actual'>[]): string | null {
  const n = rows.filter((r) => r.status === 'cancelled' && r.actual > 0).length;
  if (n === 0) return null;
  return n === 1
    ? '1 élément annulé porte des temps : ils restent dans la charge réalisée, mais un élément annulé n’a ni reste ni écart. L’écart total ne se recalcule donc pas à la main depuis le pied du tableau (charge réalisée + charge restante − charge totale).'
    : `${n} éléments annulés portent des temps : ils restent dans la charge réalisée, mais un élément annulé n’a ni reste ni écart. L’écart total ne se recalcule donc pas à la main depuis le pied du tableau (charge réalisée + charge restante − charge totale).`;
}

/** Les trois mots du pied du tableau (D-264, question 11) : prévu total, réalisé, reste. */
export const FOOTER_WORDS = { planned: 'charge totale', actual: 'charge réalisée', remaining: 'charge restante' } as const;

/** Droit de saisir ses temps passé à `entryAccess` (toujours « yes » en V1 sans comptes ni droits, D-313). */
export type EntryPermission = 'yes' | 'partial' | 'no';

export const READ_ONLY_PROJECT = 'Ce projet ne se modifie plus : les temps se consultent, ils ne se saisissent pas.';
export const READ_ONLY_ACCOUNT =
  'Votre rôle permet de lire les temps de ce projet, pas d’en saisir : la saisie revient aux comptes dont un rôle porte le droit « Saisir ses propres temps passés » dans ce projet.';

/**
 * La grille offre-t-elle la saisie ? Seulement si le projet se modifie **et** si le compte tient, sans condition, le droit de saisir ses
 * temps dans ce projet (réponses du propriétaire — D-260 : un Observateur lit, il ne saisit pas ; D-261 : un Valideur saisit les siens,
 * sans modifier les éléments : le droit est nommé, il ne se déduit pas de l'écriture des éléments). Sinon : lecture seule, et la
 * raison à dire (celle du projet d'abord : elle vaut pour tous les comptes).
 */
export function entryAccess(input: { projectWritable: boolean; permission: EntryPermission }): { editable: boolean; reason: string | null } {
  if (!input.projectWritable) return { editable: false, reason: READ_ONLY_PROJECT };
  if (input.permission !== 'yes') return { editable: false, reason: READ_ONLY_ACCOUNT };
  return { editable: true, reason: null };
}

/**
 * Flèches haut et bas dans une colonne de la grille : la ligne de la case **active** la plus proche dans le sens `step`, en sautant les
 * cases désactivées ; `null` au bord de la grille ou s'il n'en reste aucune (le curseur ne bouge pas).
 */
export function nextEnabledRow(enabled: readonly boolean[], from: number, step: -1 | 1): number | null {
  for (let i = from + step; i >= 0 && i < enabled.length; i += step) if (enabled[i]) return i;
  return null;
}

/** Écart dit en toutes lettres, jamais par la seule couleur : « + 1 (au-delà du prévu) », « − 6 (en deçà du prévu) », « 0 ». */
export function varianceText(variance: number | null, format: (n: number) => string): string {
  if (variance === null) return '—';
  if (variance === 0) return '0';
  return variance > 0 ? `+ ${format(variance)} (au-delà du prévu)` : `− ${format(-variance)} (en deçà du prévu)`;
}

/**
 * Étape 2 — ligne « par personne » du tableau : le réalisé et, s'il existe, le prévu de la personne d'après les affectations
 * (part × charge). Deux nombres côte à côte, aucun mot d'évaluation, aucune couleur : l'écart se lit par élément.
 */
export function personLine(p: { actual: number; planned?: number | undefined }, unit: string, format: (n: number) => string): string {
  if (p.planned === undefined) return `${format(p.actual)} ${unit}`;
  return `${format(p.actual)} ${unit} ${p.actual >= 2 ? 'passés' : 'passé'}, ${format(p.planned)} ${unit} ${p.planned >= 2 ? 'prévus' : 'prévu'}`;
}

/** « sur 6 prévus pour moi », « sur 1 prévu pour moi » : même accord que `personLine` (pluriel à partir de 2). */
export function minePlannedText(planned: number, format: (n: number) => string): string {
  return `sur ${format(planned)} ${planned >= 2 ? 'prévus' : 'prévu'} pour moi`;
}

/* Étape 3 (D-274) — partagé par l'onglet « Temps » et la feuille de la semaine tous projets (déplacé de `TimesheetTab.tsx`, inchangé). */

export const DAY_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
export const NO_PERSON_TEAM =
  'Votre compte n’est rattaché à aucune personne de la liste des personnes : demandez ce rattachement à un responsable (liste des personnes, ouverte depuis la rubrique « Charge ») pour saisir vos temps. Aucune personne n’est créée automatiquement.';

/** Calendrier de la personne affichée : jours notés sous son nom, sinon sous une de ses autres écritures ; `null` : jours non lus. */
export function calendarOf(calendars: WorkcalCalendars | null, week: Pick<TimesheetWeek, 'person' | 'personAliases'>): WorkCalendar | null {
  if (!calendars || !week.person) return null;
  const people = personResolver({ people: [{ id: week.person.id, name: week.person.name, accountId: null, aliases: week.personAliases }] });
  return workloadDaysResolver({ calendars }, people)(week.person.name).calendar;
}
