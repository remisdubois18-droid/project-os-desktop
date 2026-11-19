/**
 * Décisions de la vue RAID (BAO-11, étape 3 ; UC-17, UC-35 en lien) : le « pourquoi » d'une décision (champ désigné par
 * `modules.raid.decisions`) et la réunion où elle a été prise (lien `decided_in`, décision → réunion, déjà posé par le
 * module Réunions quand une décision naît d'une réunion). Calcul pur sur les éléments et les liens lus par l'écran.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { displayValue, isEmpty } from '../domain/fields';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import type { RaidConfig } from './config';

/** Genre du lien « décision prise en réunion » (même genre que `src/backend/modules/meetings/service.ts`). */
export const DECIDED_IN = 'decided_in';

export interface MeetingRef {
  /** Lien `decided_in` (pour le délier). */
  linkId: string;
  meetingId: string;
  ref: string;
  title: string;
  date: string | null;
  /** Faux : la réunion n'est pas parmi les éléments lus (extrémité de remplacement du lien). */
  known: boolean;
}

export interface DecisionRow {
  id: string;
  ref: string;
  title: string;
  /** « Pourquoi » affiché ; `null` s'il est vide ou si le type n'a pas de champ désigné. */
  reason: string | null;
  /** Libellé du champ du « pourquoi » de **ce** type (les types d'une méthode peuvent le nommer autrement) ; `null` sans champ désigné. */
  reasonLabel: string | null;
  /**
   * Vrai seulement si le bloc désigne le champ du « pourquoi » pour ce type, qu'il est vide et que la décision est ouverte
   * ou prise (une décision abandonnée n'a pas à être justifiée : pas de signal).
   */
  missingReason: boolean;
  meetings: MeetingRef[];
}

export interface Decisions {
  rows: DecisionRow[];
  /** Libellé d'en-tête de la colonne : les libellés distincts des champs désignés, réunis par « / » ; `null` si aucun type ne le désigne. */
  reasonLabel: string | null;
  /** Décisions sans « pourquoi » parmi toutes celles lues ; pour les seules lignes affichées, voir `countMissingAmong`. */
  missing: number;
  /** Faux : les liens n'ont pas été lus (droit absent) ; aucune réunion n'est alors montrée. */
  linksRead: boolean;
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

export function computeDecisions(def: MethodDefinition, raid: RaidConfig | null, items: readonly Item[], links: readonly Link[] | null): Decisions {
  const byId = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const reasons = new Map((raid?.decisions ?? []).map((d) => [d.typeKey, d.reasonField]));
  const rows: DecisionRow[] = [];
  const labels: string[] = [];
  for (const it of byId.values()) {
    if (it.copy) continue; // copie partielle : jamais une décision réelle
    const type = findType(def, it.typeKey);
    if (!type?.traits.includes('decision')) continue;
    const field = type.fields.find((f) => f.key === reasons.get(type.key));
    if (field && !labels.includes(field.label)) labels.push(field.label);
    const raw = field ? it.fields[field.key] : undefined;
    const blank = isEmpty(raw) || (typeof raw === 'string' && raw.trim() === '');
    const meetings: MeetingRef[] = (links ?? [])
      .filter((l) => l.kind === DECIDED_IN && l.fromId === it.id)
      .map((l) => {
        const m = byId.get(l.toId);
        if (m) return { linkId: l.id, meetingId: m.id, ref: m.ref, title: m.title, date: roleDate(findType(def, m.typeKey), m.fields, 'date', 'due', 'start'), known: true };
        return { linkId: l.id, meetingId: l.toId, ref: l.toEnd?.ref ?? '—', title: l.toEnd?.title ?? 'Réunion non lue', date: null, known: false };
      });
    const abandoned = stateCategory(def, type.key, it.state) === 'cancelled';
    rows.push({ id: it.id, ref: it.ref, title: it.title, reason: field && !blank ? displayValue(field, raw) : null, reasonLabel: field?.label ?? null, missingReason: !!field && blank && !abandoned, meetings });
  }
  rows.sort((a, b) => REF_ORDER.compare(a.ref, b.ref));
  return { rows, reasonLabel: labels.length ? labels.join(' / ') : null, missing: rows.filter((r) => r.missingReason).length, linksRead: links !== null };
}

/** Décisions sans « pourquoi » parmi les lignes **affichées** (la sélection « ouverts » en montre moins que « tous les états »). */
export function countMissingAmong(d: Decisions, shownIds: Iterable<string>): number {
  const shown = new Set(shownIds);
  return d.rows.filter((r) => r.missingReason && shown.has(r.id)).length;
}

/** Réunions du projet proposées pour un lien : éléments de trait `meeting` non supprimés, les plus récentes d'abord. */
export function meetingChoices(def: MethodDefinition, items: readonly Item[], exclude: readonly string[]): { id: string; ref: string; title: string; date: string | null }[] {
  return items
    .filter((i) => !i.deletedAt && !i.copy && !exclude.includes(i.id) && !!findType(def, i.typeKey)?.traits.includes('meeting'))
    .map((i) => ({ id: i.id, ref: i.ref, title: i.title, date: roleDate(findType(def, i.typeKey), i.fields, 'date', 'due', 'start') }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || REF_ORDER.compare(a.ref, b.ref));
}
