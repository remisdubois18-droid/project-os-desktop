/**
 * Cliché d'un projet à la date d'un point d'avancement (BAO-7, UC-15). Noyau pur.
 *
 * Reprend `snapshotItems` des références (`src/core/domain/baselines.ts`, règle CH-12 : même filtre des éléments supprimés,
 * même échéance par `roleDate`) puis n'en garde que l'identifiant, la référence, le titre, le type, la **catégorie** d'état
 * et l'échéance : les champs (`fields`), la phase et la clé d'état sont retirés. Aucun nom de personne n'y entre.
 */
import {
  REPORT_FROZEN_PARTS,
  REPORT_REF_MAX,
  REPORT_SNAPSHOT_MAX,
  REPORT_TITLE_MAX,
  type ReportFrozen,
  type ReportFrozenEntry,
  type ReportFrozenGaps,
  type ReportFrozenMeasures,
  type ReportFrozenPart,
  type ReportFrozenPiece,
  type ReportFrozenRisk,
  type ReportSnapshotItem,
} from '../contracts/api/reports';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { snapshotItems } from '../domain/baselines';
import { computeCockpit, type CockpitEntry, type ProgressMeasures } from '../domain/cockpit';
import { stateCategory } from '../domain/method-model';
import type { ReportScope } from './since';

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

/** Élément du tableau de bord sans le nom du responsable (aucun nom dans un cliché), aux bornes du contrat. */
function frozenEntry(e: CockpitEntry): ReportFrozenEntry {
  return { id: e.id, ref: cut(e.ref, REPORT_REF_MAX), title: cut(e.title, REPORT_TITLE_MAX), typeLabel: cut(e.typeLabel, LABEL_MAX), stateLabel: cutOrNull(e.stateLabel, LABEL_MAX), date: e.date };
}

/** Ce que l'auteur d'un point lisait : `scope` (types listés, `null` : tout le projet) et `everyItem` (chaque élément de ces types). */
export interface ReportAuthorReading {
  scope: ReportScope;
  everyItem: boolean;
}

/** Partie du rapport réservée à un trait de type (le tableau de bord ne la remplit qu'avec des éléments de ce trait). */
const PART_TRAIT: Partial<Record<ReportFrozenPart, string>> = { pendingDecisions: 'decision', nextAction: 'action', nextMeeting: 'meeting', risks: 'risk' };

/**
 * Parties du rapport que l'auteur ne pouvait pas voir entières (relecture R1 de la tranche l3-1). Règle prudente, sans refaire le
 * tableau de bord : un type que l'auteur ne lisait pas rend incomplètes les parties communes à tous les types (avancement,
 * retards, blocages) et celles de son trait (décision, action, réunion, risque). Liste du projet sans lecture de chaque élément
 * (`everyItem` faux) : les éléments manquants ne sont pas connus, toutes les parties le sont.
 */
export function authorIncompleteParts(def: MethodDefinition, author: ReportAuthorReading): ReportFrozenPart[] {
  if (author.scope === null) return [];
  if (!author.everyItem) return [...REPORT_FROZEN_PARTS];
  const read = new Set(author.scope);
  const unread = def.objectTypes.filter((t) => !read.has(t.key));
  if (unread.length === 0) return [];
  return REPORT_FROZEN_PARTS.filter((part) => {
    const trait = PART_TRAIT[part];
    return trait === undefined || unread.some((t) => (t.traits as readonly string[]).includes(trait));
  });
}

/**
 * Valeurs du rapport figées à la création d'un point (MANDAT-AUTONOMIE, tranche l3-1, L3.8-b) : le tableau de bord du produit
 * (`computeCockpit`, règle unique des retards) sur les éléments que l'auteur lit, **au jour du point** ; risques ouverts et
 * écarts déjà lus par le service sous les droits de l'auteur. Aucun nom (le responsable n'est pas gardé), aucun champ libre.
 * Parties que l'auteur ne pouvait pas voir entières : `incompleteParts` (relecture R1), relues « à compléter » par tout lecteur.
 */
export function buildReportFrozen(
  def: MethodDefinition,
  items: readonly Item[],
  p: {
    reportDate: string;
    phase: string | null;
    risks: ReportFrozenRisk[] | null;
    baselineGaps: ReportFrozenGaps | null;
    author: ReportAuthorReading;
    /** Tranche l3-4 (L3.7-b) : mesures de l'encart « Avancement » calculées sur les mêmes éléments (`computeProgressMeasures`). */
    measures?: ProgressMeasures | undefined;
    /** Tranche l3-4 (L3.8-d) : pièces choisies, déjà vérifiées par le service (documents du projet que l'auteur lit). */
    pieces?: readonly ReportFrozenPiece[] | undefined;
  },
): ReportFrozen {
  const c = computeCockpit(def, [...items], p.reportDate);
  return {
    asOf: p.reportDate,
    phase: cutOrNull(p.phase, LABEL_MAX),
    progressTypes: c.progress.map((t) => ({ typeKey: t.typeKey, label: cut(t.label, LABEL_MAX) })),
    overdue: c.overdue.map(frozenEntry),
    blocked: c.blocked.map(frozenEntry),
    pendingDecisions: c.pendingDecisions.map(frozenEntry),
    nextAction: c.nextAction ? frozenEntry(c.nextAction) : null,
    nextMeeting: c.nextMeeting ? frozenEntry(c.nextMeeting) : null,
    risks: p.risks ? p.risks.slice(0, REPORT_SNAPSHOT_MAX).map((r) => ({ id: r.id, ref: cut(r.ref, REPORT_REF_MAX), title: cut(r.title, REPORT_TITLE_MAX), level: cutOrNull(r.level, LABEL_MAX), score: r.score })) : null,
    baselineGaps: p.baselineGaps ? { unit: p.baselineGaps.unit, lines: p.baselineGaps.lines.map((l) => ({ id: l.id, text: cut(l.text, GAP_TEXT_MAX) })) } : null,
    incompleteParts: authorIncompleteParts(def, p.author),
    ...(p.measures ? { measures: frozenMeasures(p.measures) } : {}),
    ...(p.pieces ? { pieces: p.pieces.map((x) => ({ id: x.id, ref: cut(x.ref, REPORT_REF_MAX), title: cut(x.title, REPORT_TITLE_MAX), version: x.version })) } : {}),
  };
}

/**
 * Mesures de la charge gardées avec un point (tranche l3-4, L3.7-b) : celles de `computeProgressMeasures`, sans le nombre
 * d'éléments terminés (recompté sur le cliché réduit au lecteur) ; phrases bornées comme celles du contrat.
 */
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

/** Cliché réduit aux éléments que le lecteur lit **maintenant** (identifiants rendus par `items.list` sous ses droits). */
export function readableSnapshot(snapshot: readonly ReportSnapshotItem[], readable: ReadonlySet<string>): ReportSnapshotItem[] {
  return snapshot.filter((s) => readable.has(s.id));
}

/**
 * Borne d'une opération répliquée (même valeur que les références, `BaselineService.MAX_REPLICATED_BYTES`) : le poste n'envoie
 * jamais une opération plus grosse (`too-large`, gardée locale sans message). Un point dont l'opération `report.record`
 * dépasserait cette taille est **refusé avant écriture** en équipe journalisée, jamais créé sur un seul poste en silence.
 */
export const REPORT_MAX_REPLICATED_BYTES = 4 * 1024 * 1024;
const OPERATION_ENVELOPE_BYTES = 2048;

/** Octets de l'opération journalisée (paramètres en JSON, plus l'enveloppe). */
export function reportRecordBytes(params: unknown): number {
  return new TextEncoder().encode(JSON.stringify(params)).length + OPERATION_ENVELOPE_BYTES;
}

export function reportTooLargeMessage(bytes: number): string {
  return `Ce point d’avancement est trop volumineux pour être partagé avec l’équipe (${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo, limite 4 Mo) : le projet compte trop d’éléments aux titres longs. Rien n’a été enregistré.`;
}
