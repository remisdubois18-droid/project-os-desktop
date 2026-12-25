/**
 * Cliché d'un projet à la date d'un point d'avancement (BAO-7, UC-15). Noyau pur.
 *
 * Reprend `snapshotItems` des références (`src/core/domain/baselines.ts`, règle CH-12 : même filtre des éléments supprimés,
 * même échéance par `roleDate`) puis n'en garde que l'identifiant, la référence, le titre, le type, la **catégorie** d'état
 * et l'échéance : les champs (`fields`), la phase et la clé d'état sont retirés. Aucun nom de personne n'y entre (les valeurs figées
 * gardent seulement le responsable de chaque retard, tranche l3-5).
 */
import {
  REPORT_REF_MAX,
  REPORT_SNAPSHOT_MAX,
  REPORT_TITLE_MAX,
  type ReportFrozen,
  type ReportFrozenEntry,
  type ReportFrozenGaps,
  type ReportFrozenMeasures,
  type ReportFrozenPiece,
  type ReportFrozenRisk,
  type ReportSnapshotItem,
} from '../contracts/api/reports';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { snapshotItems } from '../domain/baselines';
import { computeCockpit, shownNextAction, type CockpitEntry, type CockpitMeetings, type ProgressMeasures } from '../domain/cockpit';
import { stateCategory } from '../domain/method-model';

export type SnapshotResult = { ok: true; snapshot: ReportSnapshotItem[] } | { ok: false; message: string };

const limit = new Intl.NumberFormat('fr-FR').format(REPORT_SNAPSHOT_MAX).replace(/\s/g, ' ');

/** Cliché des éléments non supprimés ; refus expliqué au-delà de 5 000 éléments. */
export function buildReportSnapshot(def: MethodDefinition, items: readonly Item[]): SnapshotResult {
  const kept = snapshotItems(def, [...items]);
  if (kept.length > REPORT_SNAPSHOT_MAX) {
    return { ok: false, message: `Le projet compte ${kept.length} éléments : un point d’avancement en garde ${limit} au plus. Rien n’a été enregistré.` };
  }
  return {
    ok: true,
    snapshot: kept.map((b) => ({
      id: b.id,
      ref: b.ref,
      title: b.title.length > REPORT_TITLE_MAX ? b.title.slice(0, REPORT_TITLE_MAX) : b.title,
      typeKey: b.typeKey,
      category: stateCategory(def, b.typeKey, b.state),
      due: b.due,
    })),
  };
}

const LABEL_MAX = 500;
const GAP_TEXT_MAX = 2 * REPORT_TITLE_MAX + 1000;
const cut = (v: string, max: number) => (v.length > max ? v.slice(0, max) : v);
const cutOrNull = (v: string | null, max: number) => (v === null ? null : cut(v, max));

/**
 * Élément du tableau de bord aux bornes du contrat, sans le nom du responsable — sauf pour un **retard** (`withAssignee`, tranche l3-5,
 * D-290 Q13) : le nom tel qu'il est écrit dans le champ « personne » de l'élément au jour du point (`null` : personne).
 */
function frozenEntry(e: CockpitEntry, withAssignee = false): ReportFrozenEntry {
  const base = { id: e.id, ref: cut(e.ref, REPORT_REF_MAX), title: cut(e.title, REPORT_TITLE_MAX), typeLabel: cut(e.typeLabel, LABEL_MAX), stateLabel: cutOrNull(e.stateLabel, LABEL_MAX), date: e.date };
  return withAssignee ? { ...base, assignee: e.assignee === null || e.assignee.trim() === '' ? null : cut(e.assignee, LABEL_MAX) } : base;
}

/**
 * Valeurs du rapport figées à la création d’un point (D-288) : tableau de bord au jour du point, risques ouverts et écarts.
 * Aucun champ libre ; aucun nom, sauf le responsable de chaque retard.
 * `incompleteParts` est vide : seul un point ancien peut en garder.
 */
export function buildReportFrozen(
  def: MethodDefinition,
  items: readonly Item[],
  p: {
    reportDate: string;
    phase: string | null;
    risks: ReportFrozenRisk[] | null;
    baselineGaps: ReportFrozenGaps | null;
    /** Tranche l3-4 (L3.7-b) : mesures de l'encart « Avancement » calculées sur les mêmes éléments (`computeProgressMeasures`). */
    measures?: ProgressMeasures | undefined;
    /** Tranche l3-4 (L3.8-d) : pièces choisies, déjà vérifiées par le service (documents du projet). */
    pieces?: readonly ReportFrozenPiece[] | undefined;
    /** Éditions diffusées hors de la méthode (`editionsOutOfProgress`), retirées de l’avancement du point et gardées pour tout recompte. */
    progressExcluded?: ReadonlySet<string> | undefined;
    /** Heures des réunions et instant de la création : la prochaine réunion est celle du tableau de bord. Les heures ne sont pas gardées. */
    meetings?: CockpitMeetings | undefined;
  },
): ReportFrozen {
  const known = new Set(items.map((i) => i.id));
  // Toujours gardé (vide sans édition) : sa présence marque aussi un point qui garde le responsable de ses retards (relecture, constat 1).
  const excluded = [...(p.progressExcluded ?? [])].filter((id) => known.has(id)).sort();
  const c = computeCockpit(def, [...items], p.reportDate, new Set(excluded), p.meetings);
  const next = shownNextAction(c, true) ?? c.nextAction;
  return {
    asOf: p.reportDate,
    phase: cutOrNull(p.phase, LABEL_MAX),
    progressTypes: c.progress.map((t) => ({ typeKey: t.typeKey, label: cut(t.label, LABEL_MAX) })),
    overdue: c.overdue.map((e) => frozenEntry(e, true)),
    blocked: c.blocked.map((e) => frozenEntry(e)),
    pendingDecisions: c.pendingDecisions.map((e) => frozenEntry(e)),
    // Les retards sont listés à part : la prochaine action est la première qui n'y est pas, sinon la première tout court.
    nextAction: next ? frozenEntry(next) : null,
    nextMeeting: c.nextMeeting ? frozenEntry(c.nextMeeting) : null,
    risks: p.risks ? p.risks.slice(0, REPORT_SNAPSHOT_MAX).map((r) => ({ id: r.id, ref: cut(r.ref, REPORT_REF_MAX), title: cut(r.title, REPORT_TITLE_MAX), level: cutOrNull(r.level, LABEL_MAX), score: r.score, ...(r.opportunity ? { opportunity: true } : {}) })) : null,
    baselineGaps: p.baselineGaps ? { unit: p.baselineGaps.unit, lines: p.baselineGaps.lines.map((l) => ({ id: l.id, text: cut(l.text, GAP_TEXT_MAX) })) } : null,
    incompleteParts: [],
    ...(p.measures ? { measures: frozenMeasures(p.measures) } : {}),
    ...(p.pieces ? { pieces: p.pieces.map((x) => ({ id: x.id, ref: cut(x.ref, REPORT_REF_MAX), title: cut(x.title, REPORT_TITLE_MAX), version: x.version, ...(x.versionId ? { versionId: x.versionId } : {}) })) } : {}),
    progressExcluded: excluded,
  };
}

/** Mesures de la charge gardées avec un point, sans le nombre d’éléments terminés (recompté sur le cliché) ; phrases bornées. */
export function frozenMeasures(m: ProgressMeasures): ReportFrozenMeasures {
  const na = (x: { status: 'na'; reason: string }) => ({ status: 'na' as const, reason: cut(x.reason, 2000) });
  return {
    unit: cutOrNull(m.unit, LABEL_MAX),
    scope: m.scope,
    loadShare: m.loadShare.status === 'ok' ? { status: 'ok', ratio: m.loadShare.ratio, doneLoad: m.loadShare.doneLoad, plannedLoad: m.loadShare.plannedLoad } : na(m.loadShare),
    unloaded: m.unloaded,
    actual: m.actual.status === 'ok' ? { status: 'ok', value: m.actual.value, noTimes: m.actual.noTimes } : na(m.actual),
    remaining: m.remaining.status === 'ok' ? { status: 'ok', value: m.remaining.value, unknown: m.remaining.unknown } : na(m.remaining),
    notes: m.notes.slice(0, 50).map((n) => cut(n, 2000)),
  };
}

/** Cliché sans les éléments supprimés depuis (`readable` : identifiants des éléments hors corbeille). */
export function readableSnapshot(snapshot: readonly ReportSnapshotItem[], readable: ReadonlySet<string>): ReportSnapshotItem[] {
  return snapshot.filter((s) => readable.has(s.id));
}
