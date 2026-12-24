/**
 * Revue des risques (BAO-11, étape 2 ; UC-17) : criticité et niveau résiduels, revues à planifier, à faire et en retard.
 * Calcul pur : la date du jour et le calendrier viennent de l'appelant (jamais d'une horloge lue ici).
 *
 * - Résiduel : la règle du registre (`cellScore`, `levelOf`, `scale`, `optionOf` de `src/core/risks/register.ts`) appliquée
 *   aux options résiduelles, jamais une copie du registre (un champ de criticité stocké y garderait la valeur brute) ni une
 *   formule de repli. Criticité saisie sans formule : « non coté (criticité saisie, sans formule) ».
 * - Revues : « en retard » (date passée), « à faire » (aujourd'hui et les `SOON_DAYS` jours de travail suivants), comptées
 *   par `reminderWork` avec le calendrier des rappels (`CalendarOfPerson` : la personne en charge, sinon l'équipe) ;
 *   sans calendrier lu, l'écart en jours du calendrier, et une mention le dit. Risques ouverts seulement.
 */
import type { RiskLevelRef, RiskOptionRef, RisksConfig } from '../contracts/api/risks';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, dayNumber, isIsoDate } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';
import type { ModuleDeadline } from '../reminders/module-deadlines';
import { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson, type ReminderWork } from '../reminders/work';
import { resolveRisksConfig } from '../risks/config';
import { cellScore, isOpportunity, levelOf, optionOf, scale } from '../risks/register';
import { resolveRaidConfig, type RaidConfig, type RaidRiskReviewConfig } from './config';
import { isOpenRow } from './overview';

export type ResidualStatus = 'not-configured' | 'rated' | 'unrated' | 'no-formula';

export interface Residual {
  status: ResidualStatus;
  probability: RiskOptionRef | null;
  impact: RiskOptionRef | null;
  score: number | null;
  level: RiskLevelRef | null;
}

const NONE: Residual = { status: 'not-configured', probability: null, impact: null, score: null, level: null };

/** Criticité et niveau résiduels d'un risque, par la règle du registre. */
export function residualOf(def: MethodDefinition, risks: RisksConfig, review: RaidRiskReviewConfig, item: Item): Residual {
  if (!review.residualProbabilityField || !review.residualImpactField) return NONE;
  const type = findType(def, item.typeKey);
  const cfg = risks.types.find((t) => t.typeKey === review.typeKey);
  if (!type || !cfg) return NONE;
  if (isOpportunity(cfg, item.fields)) return NONE;
  const fieldOf = (k: string) => type.fields.find((f) => f.key === k);
  const p = optionOf(scale(fieldOf(cfg.probabilityField)), item.fields[review.residualProbabilityField]);
  const i = optionOf(scale(fieldOf(cfg.impactField)), item.fields[review.residualImpactField]);
  if (!p || !i) return { status: 'unrated', probability: p, impact: i, score: null, level: null };
  const score = cellScore(type, cfg, p, i);
  if (score === null) {
    const stored = !!cfg.scoreField && !fieldOf(cfg.scoreField)?.formula;
    return { status: stored ? 'no-formula' : 'unrated', probability: p, impact: i, score: null, level: null };
  }
  return { status: 'rated', probability: p, impact: i, score, level: levelOf(risks.levels, score) };
}

/** D-570 : options de probabilité et d'impact après traitement, par risque ; seulement les risques dont les deux sont saisies. */
export function residualPlaces(raid: RaidConfig | null, items: readonly Item[]): Map<string, { probability: string; impact: string }> {
  const out = new Map<string, { probability: string; impact: string }>();
  for (const it of items) {
    const cfg = raid?.riskReviews?.find((r) => r.typeKey === it.typeKey);
    const probability = cfg?.residualProbabilityField ? it.fields[cfg.residualProbabilityField] : undefined;
    const impact = cfg?.residualImpactField ? it.fields[cfg.residualImpactField] : undefined;
    if (typeof probability === 'string' && typeof impact === 'string') out.set(it.id, { probability, impact });
  }
  return out;
}

/** Texte du résiduel tel que l'écran l'écrit. */
export function residualText(r: Residual): string {
  if (r.status === 'rated') return r.level ? `${r.score} · ${r.level.label}` : `${r.score} · non classé`;
  if (r.status === 'no-formula') return 'non coté (criticité saisie, sans formule)';
  if (r.status === 'unrated') return 'non coté';
  return '';
}

/** `unplanned` : pas de date ; `late` : date passée ; `due` : dans l'horizon des rappels ; `later` : au-delà. */
export type ReviewStatus = 'unplanned' | 'late' | 'due' | 'later';

export interface RiskReviewRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  assignee: string | null;
  next: string | null;
  last: string | null;
  status: ReviewStatus;
  /** Écart en jours du calendrier (négatif : en retard) ; `null` sans date. */
  days: number | null;
  /** Compte en jours de travail ; absent sans calendrier lu (ou date hors plage). */
  work?: ReminderWork;
  /** Calendrier compté : celui de la personne en charge (`person`) ou de l'équipe (`team`) ; `null` sans date ou sans calendrier. */
  calendar: 'person' | 'team' | null;
  residual: Residual;
  /** Réglage de la revue du type (champs à écrire par « Marquer revu »). */
  config: RaidRiskReviewConfig;
}

export interface RiskReviews {
  rows: RiskReviewRow[];
  counts: { unplanned: number; due: number; late: number };
  /** Mention quand aucun calendrier ne se lit ; sinon `null`. */
  calendarNote: string | null;
}

export const NO_CALENDAR_NOTE = 'Aucun calendrier de travail ne se lit : les écarts sont comptés en jours du calendrier.';

const STATUS_ORDER: Record<ReviewStatus, number> = { late: 0, due: 1, later: 2, unplanned: 3 };
const REF_ORDER = new Intl.Collator('fr', { numeric: true });

function dateField(fields: FieldValues, key: string | undefined): string | null {
  const v = key ? fields[key] : undefined;
  return isIsoDate(v) ? v : null;
}

/**
 * Revues des risques ouverts des types réglés dans `modules.raid.riskReviews` (et configurés dans `modules.risks`).
 * `calOf` : calendrier des rappels (`null` : aucun lu) ; `originOf` : origine du calendrier de la personne, pour la mention.
 */
export function computeRiskReviews(
  def: MethodDefinition,
  raid: RaidConfig | null,
  risks: RisksConfig | null,
  items: readonly Item[],
  today: string,
  calOf: CalendarOfPerson | null,
  originOf?: (assignee: string | null) => 'person' | 'team',
): RiskReviews {
  const rows: RiskReviewRow[] = [];
  const reviews = (raid?.riskReviews ?? []).filter((r) => risks?.types.some((t) => t.typeKey === r.typeKey));
  const base = dayNumber(today);
  for (const it of items) {
    if (it.deletedAt || it.copy) continue;
    const cfg = reviews.find((r) => r.typeKey === it.typeKey);
    if (!cfg || !risks) continue;
    const category = findState(findWorkflow(def, it.typeKey), it.state)?.category ?? null;
    if (!isOpenRow({ category })) continue;
    const assignee = assigneeOf(def, it);
    const next = dateField(it.fields, cfg.nextReviewField);
    const work = calOf && next !== null ? reminderWork(calOf(assignee), today, next) : undefined;
    const days = next === null ? null : dayNumber(next) - base;
    let status: ReviewStatus = 'unplanned';
    if (next !== null && days !== null) status = days < 0 ? 'late' : (work?.after ?? days) <= SOON_DAYS ? 'due' : 'later';
    rows.push({
      id: it.id,
      ref: it.ref,
      title: it.title,
      typeKey: it.typeKey,
      assignee,
      next,
      last: dateField(it.fields, cfg.lastReviewField),
      status,
      days,
      ...(work ? { work } : {}),
      calendar: work ? (originOf?.(assignee) ?? (assignee ? 'person' : 'team')) : null,
      residual: residualOf(def, risks, cfg, it),
      config: cfg,
    });
  }
  rows.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.next ?? '').localeCompare(b.next ?? '') || REF_ORDER.compare(a.ref, b.ref));
  const count = (s: ReviewStatus) => rows.filter((r) => r.status === s).length;
  return { rows, counts: { unplanned: count('unplanned'), due: count('due'), late: count('late') }, calendarNote: calOf ? null : rows.length ? NO_CALENDAR_NOTE : null };
}

/** Prochaine date proposée (jours du calendrier après aujourd'hui), seulement si le bloc donne un écart ; jamais imposée. */
export function suggestNextReview(today: string, cfg: Pick<RaidRiskReviewConfig, 'reviewEveryDays'>): string | null {
  return cfg.reviewEveryDays && isIsoDate(today) ? addDays(today, cfg.reviewEveryDays) : null;
}

/** Champs écrits par « Marquer revu » (un seul `items.update`) : dernière revue = aujourd'hui, prochaine = date choisie. */
export function markReviewedFields(
  cfg: Pick<RaidRiskReviewConfig, 'nextReviewField' | 'lastReviewField'>,
  today: string,
  next: string,
): { ok: true; fields: Record<string, string> } | { ok: false; message: string } {
  if (!isIsoDate(next)) return { ok: false, message: 'Choisissez la date de la prochaine revue.' };
  if (next < today) return { ok: false, message: 'La prochaine revue doit être aujourd’hui ou plus tard.' };
  return { ok: true, fields: { ...(cfg.lastReviewField ? { [cfg.lastReviewField]: today } : {}), [cfg.nextReviewField]: next } };
}

/** Titre d'une revue dans le centre « Rappels ». */
export const reviewReminderTitle = (title: string): string => `Revue du risque : ${title}`;

/**
 * Aide « échéances des modules » du centre « Rappels » (étape 4) : les revues **en retard** et **à faire** (même calcul que l'onglet RAID,
 * `computeRiskReviews`, même calendrier : celui des rappels). Une revue « à planifier » (sans date) n'est pas une échéance : elle reste dans
 * l'onglet seulement. Bloc absent ou invalide (`modules.raid` ou `modules.risks`) : aucune ligne, jamais d'erreur.
 */
export function riskReviewDeadlines(def: MethodDefinition, items: readonly Item[], today: string, calOf: CalendarOfPerson | null): ModuleDeadline[] {
  const raid = resolveRaidConfig(def).config;
  if (!raid?.riskReviews?.length) return [];
  const risks = resolveRisksConfig(def).config;
  const byId = new Map(items.map((i) => [i.id, i]));
  return computeRiskReviews(def, raid, risks, items, today, calOf)
    .rows.filter((r) => r.status === 'late' || r.status === 'due')
    .flatMap((r) => {
      const it = byId.get(r.id);
      return it ? [{ item: it, date: r.next, title: reviewReminderTitle(r.title) }] : [];
    });
}
