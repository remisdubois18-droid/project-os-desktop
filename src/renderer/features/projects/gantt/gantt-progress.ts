/**
 * Avancement réel dans le Gantt (D-333, comme le suivi de Microsoft Project), sans React : valeurs montrées par ligne (pourcentage achevé, début réel,
 * fin réelle), pourcentage calculé d'une tâche parente, formulaire de saisie (valeurs proposées, contrôle du noyau) et écart de fin au réel.
 *
 * - Feuille : les valeurs saisies (`items.setProgress`) ; terminée, elle vaut 100 % (`shownPercent`), sans date réelle inventée.
 * - Parent : jamais saisi ; pourcentage pondéré par la durée en jours de travail de ses sous-éléments datés à toute profondeur (`rollupPercent`),
 *   annulés exclus ; début réel = le plus tôt de ses sous-éléments s'il y en a un ; fin réelle = la plus tardive quand tous sont finis au réel.
 * - Fin « au réel » d'une ligne : sa fin réelle si elle en a une, sinon sa fin prévue (comme la colonne « Fin » de Microsoft Project) : c'est elle que
 *   l'écart à la référence compare.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { checkProgress, progressOf, rollupPercent, shownPercent, suggestProgress, type ActualProgress } from '../../../../core/domain/actual-progress';
import { isMilestoneType } from '../../../../core/domain/link-timing';
import { stateCategory } from '../../../../core/domain/method-model';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { countWorkdays, type WorkCalendar } from '../../../../core/domain/workdays';

export interface RowProgress {
  /** Pourcentage achevé (saisi pour une feuille, 100 si elle est terminée, calculé pour un parent) ; `null` : parent sans sous-élément qui compte. */
  percent: number | null;
  actualStart: string | null;
  actualEnd: string | null;
  /** Calculé depuis les sous-éléments (parent). */
  computed: boolean;
}

/** Avancement de chaque élément du Planning : saisi pour une feuille, calculé pour chaque parent (`parentIds`). */
export function progressByItem(
  def: MethodDefinition,
  viewItems: readonly Item[],
  parentIds: ReadonlySet<string>,
  calOf: (id: string) => WorkCalendar | null,
): Map<string, RowProgress> {
  const out = new Map<string, RowProgress>();
  const byId = new Map(viewItems.map((i) => [i.id, i]));
  const leaves: { item: Item; percent: number; start: string | null; end: string | null; duration: number; ancestors: string[] }[] = [];
  for (const item of viewItems) {
    const p = { ...progressOf(item), percentComplete: shownPercent(def, item) };
    if (parentIds.has(item.id)) continue;
    out.set(item.id, { percent: p.percentComplete, actualStart: p.actualStart, actualEnd: p.actualEnd, computed: false });
    if (stateCategory(def, item.typeKey, item.state) === 'cancelled') continue;
    const span = planningSpan(def, item);
    if (!span) continue;
    const cal = calOf(item.id);
    let duration = 0;
    try {
      // Un jalon dure 0 jour : il ne compte pas dans le pourcentage du parent (comme Microsoft Project).
      duration = cal && !isMilestoneType(def, item.typeKey) ? countWorkdays(cal, span.start, span.end) : 0;
    } catch {
      duration = 0;
    }
    const ancestors: string[] = [];
    const seen = new Set([item.id]);
    for (let up = item.parentId; up && byId.has(up) && !seen.has(up); up = byId.get(up)!.parentId) {
      seen.add(up);
      ancestors.push(up);
    }
    leaves.push({ item, percent: p.percentComplete, start: p.actualStart, end: p.actualEnd, duration, ancestors });
  }
  for (const id of parentIds) {
    const below = leaves.filter((l) => l.ancestors.includes(id));
    const starts = below.map((l) => l.start).filter((s): s is string => s !== null);
    const allDone = below.length > 0 && below.every((l) => l.end !== null);
    out.set(id, {
      percent: rollupPercent(below.map((l) => ({ percentComplete: l.percent, duration: l.duration }))),
      actualStart: starts.length > 0 ? starts.reduce((m, s) => (s < m ? s : m)) : null,
      actualEnd: allDone ? below.map((l) => l.end!).reduce((m, e) => (e > m ? e : m)) : null,
      computed: true,
    });
  }
  return out;
}

/** Fin comparée à la référence : la fin réelle si elle est connue, sinon la fin prévue de la ligne. */
export const endForGap = (row: { end: string }, p: RowProgress | undefined): { end: string } => ({ end: p?.actualEnd ?? row.end });

/** Brouillon du formulaire de saisie : textes tels que tapés. */
export interface ProgressDraft {
  percent: string;
  actualStart: string;
  actualEnd: string;
}

export const draftOf = (p: ActualProgress): ProgressDraft => ({ percent: String(p.percentComplete), actualStart: p.actualStart ?? '', actualEnd: p.actualEnd ?? '' });

export const PERCENT_TEXT_MESSAGE = 'Le pourcentage achevé est un nombre entier de 0 à 100.';

/**
 * Lecture du brouillon : nombre entier de 0 à 100 (vide = 0), dates AAAA-MM-JJ ou vides ; puis contrôle du noyau au jour du poste. Le refus dit quoi
 * corriger, jamais corrigé en silence.
 */
export function readDraft(d: ProgressDraft, today: string): { ok: true; value: ActualProgress } | { ok: false; field: keyof ProgressDraft; message: string } {
  const t = d.percent.trim().replace(/\s*%$/, '');
  const percent = t === '' ? 0 : /^\d{1,3}$/.test(t) ? Number(t) : NaN;
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) return { ok: false, field: 'percent', message: PERCENT_TEXT_MESSAGE };
  const value: ActualProgress = { percentComplete: percent, actualStart: d.actualStart.trim() || null, actualEnd: d.actualEnd.trim() || null };
  const c = checkProgress(value, today);
  if (!c.ok) return { ok: false, field: c.field === 'percentComplete' ? 'percent' : c.field, message: c.message };
  return { ok: true, value };
}

/**
 * Valeurs proposées après un changement du pourcentage ou d'une date (Microsoft Project) : la vue remplit les dates vides que la règle exige, sans
 * toucher à une valeur déjà tapée. Un brouillon illisible est rendu tel quel.
 */
export function completeDraft(d: ProgressDraft, planned: { start: string; end: string } | null, today: string): ProgressDraft {
  const t = d.percent.trim().replace(/\s*%$/, '');
  const percent = t === '' ? 0 : /^\d{1,3}$/.test(t) ? Number(t) : NaN;
  if (!Number.isInteger(percent) || percent > 100) return d;
  const s = suggestProgress({ percentComplete: percent, actualStart: d.actualStart.trim() || null, actualEnd: d.actualEnd.trim() || null }, planned, today);
  return { percent: String(s.percentComplete), actualStart: s.actualStart ?? '', actualEnd: s.actualEnd ?? '' };
}
