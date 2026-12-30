/**
 * Listes d'un projet en document imprimable (D-636) : temps passés, parties prenantes, plan de communication, marchés et achats, recette, points
 * d'avancement. Mêmes calculs et mêmes mots que les écrans. Un montant ou un temps reste un nombre dans le classeur. Fonctions pures.
 */
import { CHECK_LABELS, COVER_LABELS, heldText, PROOF_STATUS_LABELS, type ComplianceOverview } from '../compliance/compute';
import { FUNDING_STATUS_LABELS, PAYMENT_STATUS_LABELS, PROOF_STATUS_LABELS as SENT_STATUS_LABELS, type IncomeOverview } from '../income/compute';
import { FOLLOWUP_STATUS_LABELS, type FollowupsOverview } from '../followups/compute';
import { sitelogTotals, weatherText, type SiteDay } from '../sitelog/compute';
import { RESERVE_STATUS_WORDS, type VisitsOverview } from '../visits/compute';
import { planSpotText } from '../visits/place';
import { GUEST_STATUS_LABELS, isAtDoor, type GuestsOverview } from '../guests/guests';
import { clashText, inOrder, NO_ROOM, type ProgrammeOverview } from '../guests/programme';
import { PERSON_STATUS_LABELS, type SessionRow, type TrainingOverview } from '../training/compute';
import type { ProcurementSummary } from '../contracts/api/procurement';
import type { ProgressReportSummary } from '../contracts/api/reports';
import type { TimesheetSummary } from '../contracts/api/timesheets';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { displayValue } from '../domain/fields';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { formatAmount, formatMoney, roundAmount } from '../finance/format';
import type { QualityConfig } from '../quality/config';
import { byRef, OUTCOME_LABELS, outcomeOf, refField, type AnomalyCounts, type QualityOverview } from '../quality/campaigns';
import type { TraceMatrix } from '../quality/traceability';
import { WEATHER_DISPLAY } from '../reports/weather';
import type { Runsheet } from '../runsheets/model';
import { runsheetTables } from '../runsheets/print';
import { RACI_LABELS, RACI_LETTERS, type CommunicationPlan, type RaciMatrix, type StakeholderRegister } from '../stakeholders';
import { EQUIPMENT_STATUS_LABELS } from '../procurement/screen';
import { rolloutGroups, rolloutRows, type RolloutCell } from '../rollout/compute';
import type { RolloutConfig } from '../rollout/config';
import { remainingSourceText } from '../timesheets';
import { NO_VALUE } from './dashboard-print';
import type { PrintTable } from './print-html';
import type { PrintWorkbookCell } from './print-workbook';

/** Case d'une liste : un texte, ou une valeur écrite en toutes lettres dans le PDF et en nombre dans le classeur. */
export type Cell = string | { text: string; value: PrintWorkbookCell };
export interface ListTable {
  heading?: string;
  columns: string[];
  rows: Cell[][];
}
/** Tableaux à imprimer et, à la même place, leurs valeurs pour le classeur. */
export interface ProjectList {
  tables: PrintTable[];
  typed: (PrintWorkbookCell | null)[][][];
}

export const build = (tables: readonly ListTable[]): ProjectList => ({
  tables: tables.map((t) => ({ ...t, rows: t.rows.map((r) => r.map((c) => (typeof c === 'string' ? c : c.text))) })),
  typed: tables.map((t) => t.rows.map((r) => r.map((c) => (typeof c === 'string' ? null : c.value)))),
});
/** Un tableau sans ligne n'est pas écrit. */
const filled = (t: ListTable): ListTable[] => (t.rows.length > 0 ? [t] : []);

const or = (v: string | null | undefined) => (v && v.trim() ? v : NO_VALUE);
export const day = (v: string | null | undefined): Cell => (v ? { text: formatDateFr(v), value: { kind: 'date', value: v } } : NO_VALUE);
const num = (v: number | null | undefined): Cell => (v === null || v === undefined ? NO_VALUE : { text: formatAmount(v), value: { kind: 'number', value: v } });

/** Échéance d'une ligne et son retard, en mots : dans la même case à l'impression ; dans un classeur, une vraie date, puis le retard à part. */
export const dueColumns = (label: string, sheet: boolean): string[] => [label, ...(sheet ? ['Retard'] : [])];
export const dueCells = (due: string | null | undefined, late: string | null, sheet: boolean): Cell[] =>
  sheet ? [day(due), late ? late[0]!.toUpperCase() + late.slice(1) : ''] : [due && late ? `${formatDateFr(due)} (${late})` : day(due)];

/** Temps d'une personne, un jour, sur un élément. */
export interface TimeLine {
  day: string;
  person: string;
  ref: string;
  title: string;
  quantity: number;
}

/** Prévu, réalisé et reste par élément ; cumul par personne, par ordre de nom ; `month` : le détail d'un mois. */
export function timesList(s: TimesheetSummary, month: { label: string; lines: readonly TimeLine[] } | null): ProjectList {
  const unit = s.unit ?? '';
  const people = new Map<string, { name: string; actual: number }>();
  for (const r of s.rows) {
    for (const p of r.byPerson ?? []) {
      if (p.actual === 0) continue;
      const name = p.name ?? 'Personnes retirées de la liste';
      const key = p.name === null ? '' : p.personId;
      people.set(key, { name, actual: roundAmount((people.get(key)?.actual ?? 0) + p.actual) });
    }
  }
  const named = [...people].sort(([a, x], [b, y]) => Number(a === '') - Number(b === '') || x.name.localeCompare(y.name, 'fr')).map(([, p]) => p);
  const inMonth = new Map<string, number>();
  for (const l of month?.lines ?? []) inMonth.set(l.person, roundAmount((inMonth.get(l.person) ?? 0) + l.quantity));
  return build([
    {
      heading: `Temps par élément (en ${unit})`,
      columns: ['Réf.', 'Élément', 'Prévu', 'Réalisé', 'Reste à faire', 'D’où vient le reste', 'Écart'],
      rows: [
        ...s.rows.map((r) => [r.ref, r.plannedCounted === false && r.planned !== null ? `${r.title} (annulé, retiré du prévu)` : r.title, num(r.planned), num(r.actual), num(r.remaining), r.remaining === null ? NO_VALUE : remainingSourceText(r), num(r.variance)]),
        ['', 'Total', num(s.totals.planned), num(s.totals.actual), num(s.totals.remaining), '', num(s.totals.variance)],
      ],
    },
    ...filled({ heading: `Temps cumulés par personne (en ${unit})`, columns: ['Personne', 'Réalisé'], rows: named.map((p) => [p.name, num(p.actual)]) }),
    ...(month
      ? [
          { heading: `${month.label} : total par personne (en ${unit})`, columns: ['Personne', 'Temps'], rows: [...inMonth].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([name, n]): Cell[] => [name, num(n)]) },
          { heading: `${month.label} : détail par jour (en ${unit})`, columns: ['Jour', 'Personne', 'Réf.', 'Élément', 'Temps'], rows: month.lines.map((l): Cell[] => [day(l.day), l.person, l.ref, l.title, num(l.quantity)]) },
        ].filter((t, i) => i === 1 || t.rows.length > 0)
      : []),
  ]);
}

/** Registre des parties prenantes, puis qui fait quoi (activités en cours). */
export function stakeholdersList(def: MethodDefinition, registers: readonly StakeholderRegister[], raci: RaciMatrix): ProjectList {
  const label = (typeKey: string) => def.objectTypes.find((t) => t.key === typeKey)?.label ?? 'Parties prenantes';
  return build([
    ...registers.flatMap((r) =>
      filled({
        heading: label(r.typeKey),
        columns: ['Réf.', 'Partie prenante', ...(r.personLabel ? [r.personLabel] : []), 'Statut', r.map.influenceLabel, r.map.interestLabel, ...(r.expectationsLabel ? [r.expectationsLabel] : [])],
        rows: r.rows.map((x) => [x.ref, x.title, ...(r.personLabel ? [or(x.person)] : []), or(findState(findWorkflow(def, r.typeKey), x.state)?.label), or(x.influence?.label), or(x.interest?.label), ...(r.expectationsLabel ? [or(x.expectations)] : [])]),
      }),
    ),
    ...filled({
      heading: `Qui fait quoi (${RACI_LETTERS.map((l) => `${l} : ${RACI_LABELS[l].toLowerCase()}`).join(' ; ')})`,
      columns: ['Activité', ...RACI_LETTERS.map((l) => RACI_LABELS[l])],
      rows: raci.rows
        .filter((r) => !r.empty)
        .map((r) => [`${r.activity.ref} ${r.activity.title}`, ...RACI_LETTERS.map((l) => or(r.cells.flatMap((c, i) => (c.letters.some((x) => x.letter === l) ? [raci.columns[i]!.title] : [])).join(', ')))]),
    }),
  ]);
}

const COMMUNICATION_NOTES: Partial<Record<CommunicationPlan['rows'][number]['communication']['status'], string>> = { missing: 'introuvable', archived: 'archivée', ambiguous: 'plusieurs portent ce titre' };

export function communicationsList(def: MethodDefinition, plan: CommunicationPlan, today: string, count: LateCounter = calendarLate, sheet = false): ProjectList {
  return build([
    {
      columns: ['Réf.', 'Action', ...dueColumns(plan.dueLabel, sheet), 'Statut', plan.audienceLabel, ...(plan.communicationLabel ? [plan.communicationLabel] : [])],
      rows: plan.rows.map((r) => {
        const c = r.communication;
        const note = COMMUNICATION_NOTES[c.status];
        return [
          r.ref,
          r.title,
          ...dueCells(r.due, r.late && r.due ? lateBy('en retard', count(r.due, today, null)) : null, sheet),
          or(findState(findWorkflow(def, plan.typeKey), r.state)?.label),
          r.audience.status === 'found' ? `${r.audience.ref} ${r.audience.title}` : r.audience.status === 'missing' ? 'Partie prenante introuvable' : NO_VALUE,
          ...(plan.communicationLabel ? [c.status === 'none' ? NO_VALUE : note ? `${c.title} (${note})` : c.title] : []),
        ];
      }),
    },
  ]);
}

export function procurementList(s: ProcurementSummary): ProjectList {
  // La devise suit le montant dans le classeur aussi : un reste à payer y est en TTC, même quand le suivi est en HT (AR-05).
  const money = (v: number | null, currency = s.currency): Cell => (v === null ? NO_VALUE : { text: `${formatMoney(v)} ${currency}`, value: { kind: 'amount', value: v, currency } });
  // TVA gérée (D-1153) : ce qui se paie est en TTC.
  const pay = (v: number | null): Cell => money(v, s.payCurrency);
  const contract = new Map(s.contracts.map((c) => [c.id, c.ref]));
  const status = (x: { stateLabel: string | null; excluded: boolean }) => (x.excluded ? `${x.stateLabel ?? 'Annulé'} (non compté)` : or(x.stateLabel));
  const pieceRef = new Map(s.pieces.map((p) => [p.id, p.ref]));
  const lineRef = new Map(s.orderLines.map((l) => [l.id, l.ref]));
  const pieceOf = new Map(s.pieces.map((p) => [p.id, p]));
  // Dès que la méthode suit les paiements, chaque facture figure au tableau, même sans échéance ni retenue (AR-05).
  const live = s.invoices.filter((f) => !pieceOf.get(f.id)!.excluded);
  const payable = live.some((f) => f.approved !== null || f.due !== null || f.deposit !== 0 || f.penalty !== 0 || f.retention !== 0 || f.partPaid !== 0) ? live : [];
  const refs = new Map([...s.contracts, ...s.amendments, ...s.pieces, ...s.orderLines, ...s.receipts, ...s.equipment].map((x) => [x.id, `${x.ref} ${x.title}`]));
  return build([
    ...filled({
      heading: 'Marchés',
      columns: ['Réf.', 'Marché', 'Numéro', 'Fournisseur', 'Statut', 'Début', 'Fin', 'Préavis avant le', 'Montant initial', 'Avenants', 'Montant actuel', 'Commandé', 'Facturé', 'Reste'],
      rows: s.contracts.map((c) => [c.ref, c.title, or(c.number), or(c.supplier?.label), status(c), day(c.start), day(c.end), day(c.noticeDeadline), money(c.initial), money(c.amendmentsTotal), money(c.current), money(c.ordered), money(c.invoiced), money(c.remaining)]),
    }),
    ...filled({ heading: 'Avenants', columns: ['Réf.', 'Avenant', 'Marché', 'Statut', 'Date', 'Montant'], rows: s.amendments.map((a) => [a.ref, a.title, or(contract.get(a.contractId ?? '')), a.pending ? `${or(a.stateLabel)} (pas encore signé, non compté)` : status(a), day(a.date), money(a.amount)]) }),
    ...filled({
      heading: 'Devis, commandes et factures',
      columns: ['Réf.', 'Pièce', 'Type', 'Marché', 'Fournisseur', 'Statut', 'Date', 'Payée le', 'Montant'],
      rows: s.pieces.map((p) => [p.ref, p.title, p.typeLabel, or(contract.get(p.contractId ?? '')), or(p.supplier?.label), status(p), day(p.date), day(p.paidDate), money(p.amount)]),
    }),
    ...filled({
      heading: 'Paiement des factures',
      columns: ['Réf.', 'Facture', 'Échéance', 'Payée le', 'Compté', 'Retenue de garantie', 'Retenue à rendre le', 'Retenue rendue le', 'À payer', 'Déjà payé en partie'],
      rows: payable.map((f) => {
        const p = pieceOf.get(f.id)!;
        const due = f.pay ?? f;
        return [p.ref, p.title, day(f.due), day(p.paidDate), money(p.net), due.retention === 0 ? '' : pay(due.retention), day(f.retentionDue), day(f.retentionReleased), pay(due.toPay), due.partPaid === 0 ? '' : pay(due.partPaid)];
      }),
    }),
    ...filled({
      heading: 'Lignes de commande',
      columns: ['Réf.', 'Article', 'Commande', 'Livraison attendue', 'Commandé', 'Livré', 'Refusé', 'Reste à livrer', 'Prix unitaire', 'Montant'],
      rows: s.orderLines.filter((l) => !l.excluded).map((l) => [l.ref, l.title, or(pieceRef.get(l.orderId ?? '')), day(l.expected), num(l.quantity), num(l.delivered), num(l.refused), num(l.remaining), money(l.unitPrice), money(l.amount)]),
    }),
    ...filled({
      heading: 'Réceptions',
      columns: ['Réf.', 'Livraison', 'Commande', 'Reçu le', 'Bon de livraison', 'Reçu par', 'Ligne', 'Livré', 'Refusé', 'Motif'],
      rows: s.receipts.filter((x) => !x.excluded).flatMap((x) => (x.lines.length ? x.lines : [null]).map((l) => [x.ref, x.title, or(pieceRef.get(x.orderId ?? '')), day(x.date), or(x.note), or(x.person), or(lineRef.get(l?.orderLineId ?? '')), num(l?.delivered ?? null), num(l?.refused ?? null), or(l?.reason ?? null)])),
    }),
    ...filled({
      heading: 'Matériel remis',
      columns: ['Réf.', 'Matériel', 'Numéro de série', 'Quantité', 'Situation', 'Remis à', 'Lieu', 'Remis le', 'Fin de garantie', 'Ancien matériel', 'Repris le'],
      rows: s.equipment.map((e) => [e.ref, e.title, or(e.serial), num(e.quantity), EQUIPMENT_STATUS_LABELS[e.status], or(e.holder), or(e.place), day(e.handover), day(e.warranty), or(e.old), day(e.oldReturned)]),
    }),
    ...filled({ heading: 'Alertes', columns: ['Élément', 'Alerte'], rows: s.alerts.map((a) => [or(refs.get(a.itemId)), a.message]) }),
  ]);
}

const anomalies = (c: AnomalyCounts): string => {
  const detail = c.bySeverity.filter((s) => s.count > 0).map((s) => `${s.label.toLowerCase()} : ${s.count}`);
  return detail.length > 0 ? `${c.open} (${detail.join(', ')})` : String(c.open);
};

export function qualityList(def: MethodDefinition, config: QualityConfig, items: readonly Item[], overview: QualityOverview, trace: TraceMatrix | null): ProjectList {
  const live = items.filter((i) => !i.deletedAt).sort(byRef);
  const itemRefs = new Map(live.map((i) => [i.id, i.ref]));
  const nameOf = new Map(live.map((i) => [i.id, `${i.ref} ${i.title}`]));
  const linked = (i: Item, field: string | undefined) => or(nameOf.get(refField(i, field) ?? ''));
  const { executions, anomalies: found } = config;
  const severity = found?.severityField ? findType(def, found.typeKey)?.fields.find((f) => f.key === found.severityField) : undefined;
  const named = (ids: readonly string[]) => or(ids.flatMap((id) => itemRefs.get(id) ?? []).join(', '));
  const test = (t: TraceMatrix['orphanTests'][number], requirement: Cell[]): Cell[] => [...requirement, `${t.ref} ${t.title}`, OUTCOME_LABELS[t.last.outcome], named(t.openAnomalyIds)];
  return build([
    ...filled({
      heading: 'Campagnes',
      columns: ['Réf.', 'Campagne', 'Statut', 'Début', 'Fin', 'Réussis', 'En échec', 'À exécuter', 'Abandonnés', 'Anomalies ouvertes', 'Réserves ouvertes'],
      rows: overview.campaigns.map((c) => [c.ref, c.title, or(c.stateLabel), day(c.start), day(c.end), num(c.executions.passed), num(c.executions.failed), num(c.executions.todo), num(c.executions.cancelled), anomalies(c.anomalies), num(c.reserves.open + c.reserves.blocked)]),
    }),
    ...(executions
      ? filled({
          heading: 'Résultats des essais',
          columns: ['Réf.', 'Essai', 'Cas de test', 'Campagne', 'Résultat'],
          rows: live.filter((i) => i.typeKey === executions.typeKey).map((i) => [i.ref, i.title, linked(i, executions.testField), linked(i, executions.campaignField), OUTCOME_LABELS[outcomeOf(def, executions, i)]]),
        })
      : []),
    ...(found
      ? filled({
          heading: 'Anomalies',
          columns: ['Réf.', 'Anomalie', 'Statut', 'Gravité', 'Trouvée dans'],
          rows: live.filter((i) => i.typeKey === found.typeKey).map((i) => [i.ref, i.title, or(findState(findWorkflow(def, i.typeKey), i.state)?.label), severity ? or(displayValue(severity, i.fields[severity.key])) : NO_VALUE, linked(i, found.linkField)]),
        })
      : []),
    ...filled({
      heading: 'Réserves',
      columns: ['Réf.', 'Réserve', 'Statut', 'Saisie par', 'Origine'],
      rows: overview.reserves.map((r) => [r.ref, r.title, or(r.stateLabel), or(r.createdBy), named([...(r.campaignId ? [r.campaignId] : []), ...r.meetingIds, ...r.deliverableIds])]),
    }),
    ...(trace
      ? filled({
          heading: 'Exigences et cas de test',
          columns: ['Réf.', 'Exigence', 'Cas de test', 'Dernier résultat', 'Anomalies ouvertes'],
          rows: [
            ...trace.rows.flatMap((r) => (r.untested ? [[r.ref, r.title, 'Aucun cas de test', NO_VALUE, NO_VALUE]] : r.tests.map((t) => test(t, [r.ref, r.title])))),
            ...trace.orphanTests.map((t) => test(t, [NO_VALUE, 'Sans exigence'])),
            ...trace.hiddenRequirementTests.map((t) => test(t, [NO_VALUE, 'Exigence introuvable'])),
          ],
        })
      : []),
  ]);
}

export function reportsList(reports: readonly ProgressReportSummary[]): ProjectList {
  return build([{ columns: ['Date du point', 'Météo', 'Commentaire', 'Fait par'], rows: reports.map((r) => [day(r.reportDate), WEATHER_DISPLAY[r.weather].label, or(r.weatherNote), or(r.createdBy)]) }]);
}

/** Financements, puis sommes à recevoir (D-795, D-796). */
export function incomeList(o: IncomeOverview): ProjectList {
  const money = (v: number | null): Cell => (v === null ? NO_VALUE : { text: `${formatMoney(v)} ${o.currency}`, value: { kind: 'amount', value: v } });
  const refs = new Map(o.funding.map((f) => [f.id, f.ref]));
  return build([
    ...filled({
      heading: 'Financements',
      columns: ['Réf.', 'Financement', 'Payeur', 'Responsable', 'Statut', 'Situation', 'Montant', 'Prix d’une journée', 'Sommes prévues', 'Reçu', 'Reste à recevoir'],
      rows: o.funding.map((f) => [f.ref, f.title, or(f.payer), or(f.owner), or(f.stateLabel), FUNDING_STATUS_LABELS[f.status], money(f.amount), money(f.dayPrice), money(f.planned), money(f.received), money(f.remaining)]),
    }),
    ...filled({
      heading: 'Sommes à recevoir',
      columns: ['Réf.', 'Objet', 'Financement', 'Responsable', 'Numéro', 'Situation', 'Jours', 'Montant', 'Demandée le', 'Attendue le', 'Déjà reçu', 'Reçue le', 'Reste à recevoir', 'Justificatif avant le', 'Remis le', 'Justificatif'],
      rows: o.payments.map((p) => [
        p.ref,
        p.title,
        or(p.fundingId && refs.get(p.fundingId)),
        or(p.owner),
        or(p.number),
        p.late ? `${PAYMENT_STATUS_LABELS[p.status]}, en retard` : PAYMENT_STATUS_LABELS[p.status],
        num(p.days),
        money(p.amount),
        day(p.asked),
        day(p.expected),
        money(p.received),
        day(p.receivedOn),
        money(p.remaining),
        day(p.proofDue),
        day(p.proofSent),
        SENT_STATUS_LABELS[p.proof],
      ]),
    }),
  ]);
}

export const runsheetsList = (sheets: readonly Runsheet[], now: number): ProjectList => build(sheets.flatMap((r) => runsheetTables(r, now, true)));

const NOT_DONE: Partial<Record<RolloutCell['state'], string>> = { skipped: 'Sans objet', blocked: 'Bloquée' };

/** Déploiement (D-780) : l'avancement des vagues de chaque grille, puis ses lignes. Une étape a deux colonnes, le prévu et le fait. */
export function rolloutList(def: MethodDefinition, config: RolloutConfig, items: readonly Item[], today: string): ProjectList {
  return build(
    config.grids.flatMap((grid) => {
      const type = findType(def, grid.typeKey)!;
      const rows = rolloutRows(def, grid, items, today);
      const waves = grid.waveField ? rolloutGroups(def, config, grid, 'wave', rows, items) : [];
      const waveOf = new Map(waves.flatMap((g) => g.rows.map((r) => [r.item.id, g.label] as const)));
      const shown = (key: string | undefined, item: Item) => or(displayValue(type.fields.find((f) => f.key === key), key === undefined ? null : item.fields[key]));
      return [
        ...filled({
          heading: `${type.pluralLabel} : avancement des vagues`,
          columns: ['Vague', 'Début', 'Fin', 'Lignes', 'Finies', 'En retard', 'Bloquées'],
          rows: waves.map((g) => [g.label ?? 'Sans vague', day(g.wave?.start), day(g.wave?.end), num(g.totals.total), num(g.totals.finished), num(g.totals.late), num(g.totals.blocked)]),
        }),
        ...filled({
          heading: type.pluralLabel,
          columns: [
            'Réf.',
            type.titleLabel ?? 'Nom',
            ...(grid.waveField ? ['Vague'] : []),
            ...(grid.kindField ? ['Nature'] : []),
            ...(grid.placeField ? ['Lieu ou service'] : []),
            'Statut',
            ...grid.steps.flatMap((s) => [`${s.label} : prévu`, `${s.label} : fait`]),
            'Raison du blocage',
          ],
          rows: rows.map((r) => [
            r.item.ref,
            r.item.title,
            ...(grid.waveField ? [or(waveOf.get(r.item.id))] : []),
            ...(grid.kindField ? [shown(grid.kindField, r.item)] : []),
            ...(grid.placeField ? [shown(grid.placeField, r.item)] : []),
            or(findState(findWorkflow(def, r.item.typeKey), r.item.state)?.label),
            ...r.cells.flatMap((c) => [day(c.planned), c.done ? day(c.done) : (NOT_DONE[c.state] ?? NO_VALUE)]),
            or(r.reason),
          ]),
        }),
      ];
    }),
  );
}

/** Exigences avec leur preuve et leur contrôle, puis toutes les preuves avec leur validité (D-800). */
export function complianceList(o: ComplianceOverview): ProjectList {
  const refs = new Map(o.requirements.map((r) => [r.id, r.ref]));
  const some = (list: readonly string[]) => or(list.join(', '));
  return build([
    ...filled({
      heading: 'Exigences',
      columns: ['Réf.', 'Exigence', 'Statut', 'Responsable', 'Preuve valable', 'Couverte jusqu’au', 'Preuves', 'Dernier contrôle', 'Prochain contrôle', 'Contrôle'],
      rows: o.requirements.map((r) => [
        r.ref,
        r.title,
        or(r.stateLabel),
        or(r.owner),
        heldText(r) ? `${COVER_LABELS[r.cover]} (${heldText(r)})` : COVER_LABELS[r.cover],
        r.until ? day(r.until) : r.cover === 'covered' ? 'Sans limite' : NO_VALUE,
        some(r.proofs.map((p) => p.ref)),
        day(r.lastCheck),
        day(r.nextCheck),
        r.check === 'none' ? NO_VALUE : CHECK_LABELS[r.check],
      ]),
    }),
    ...filled({
      heading: 'Preuves',
      columns: ['Réf.', 'Preuve', 'Exigences', 'Responsable', 'Valable du', 'Valable jusqu’au', 'Situation', 'Attendue pour le', 'Suite'],
      rows: o.proofs.map((p) => [
        p.ref,
        p.title,
        some(p.requirementIds.flatMap((id) => refs.get(id) ?? [])),
        or(p.owner),
        day(p.start),
        p.end ? day(p.end) : p.status === 'awaited' ? NO_VALUE : 'Sans limite',
        PROOF_STATUS_LABELS[p.status],
        p.status === 'awaited' ? day(p.due) : NO_VALUE,
        p.successor ? p.successor.ref : p.renewal ? `${p.renewal.ref} (en cours)` : NO_VALUE,
      ]),
    }),
  ]);
}

/** Sessions et places, puis une ligne par personne et par formation (D-802). */
export function trainingList(o: TrainingOverview): ProjectList {
  return build([
    ...filled({
      heading: 'Formations',
      columns: ['Réf.', 'Formation', 'Personnes concernées', 'Formation suivie', 'À placer', 'À refaire après (mois)'],
      rows: o.courses.map((c) => {
        const n = (...statuses: string[]) => c.people.filter((p) => statuses.includes(p.cell.status)).length;
        return [c.ref, c.cancelled ? `${c.title} (annulée)` : c.title, num(c.people.length), num(n('trained')), num(n('to_place', 'absent')), num(c.validityMonths)];
      }),
    }),
    ...filled({
      heading: 'Sessions',
      columns: ['Réf.', 'Session', 'Formation', 'Date', 'Dernier jour', 'Lieu', 'Qui forme', 'Places', 'Places prises', 'Places libres'],
      rows: o.courses.flatMap((c) => c.sessions.map((s): Cell[] => [s.ref, s.cancelled ? `${s.title} (annulée)` : s.title, c.title, day(s.date), day(s.end), or(s.place), or(s.trainer), num(s.seats), num(s.taken), num(s.left)])),
    }),
    ...filled({
      heading: 'Personnes',
      columns: ['Personne', 'Formation', 'Situation', 'Date', 'Valable jusqu’au'],
      rows: o.people.flatMap((p) => o.courses.flatMap((c): Cell[][] => {
        const cell = p.cells[c.id];
        return cell ? [[p.person, c.title, cell.soon ? `${PERSON_STATUS_LABELS[cell.status]}, à refaire bientôt` : PERSON_STATUS_LABELS[cell.status], day(cell.date), day(cell.validUntil)]] : [];
      })),
    }),
  ]);
}

/** Feuille de présence d'une session : une ligne à signer par personne inscrite (D-802). */
export function attendanceSheet(course: string, s: SessionRow): ProjectList {
  return build([
    {
      heading: `${course} : session ${s.ref}`,
      columns: ['Date', 'Lieu', 'Qui forme'],
      rows: [[s.date && s.end ? `Du ${formatDateFr(s.date)} au ${formatDateFr(s.end)}` : day(s.date), or(s.place), or(s.trainer)]],
    },
    ...filled({ heading: 'Présences', columns: ['Nom', 'Signature'], rows: s.registrations.map((r) => [r.person, '']) }),
  ]);
}

const momentTitles = (p: ProgrammeOverview | null) => new Map((p?.moments ?? []).map((m) => [m.id, m.title]));

/** Programme par jour, heure et salle, puis les invités et leur réponse (D-1110, D-1112). */
export function guestsList(programme: ProgrammeOverview | null, guests: GuestsOverview | null): ProjectList {
  const titles = momentTitles(programme);
  return build([
    ...filled({
      heading: 'Programme',
      columns: ['Date', 'Horaire', 'Salle ou lieu', 'Réf.', 'Temps fort', 'Animé par', 'Statut', 'À revoir'],
      rows: (programme ? inOrder(programme) : []).map((m) => [day(m.date), or(m.hours), m.room ?? NO_ROOM, m.ref, m.title, or(m.speaker), or(m.stateLabel), or(clashText(m) ?? (m.date && m.span ? null : 'Date ou heure à fixer'))]),
    }),
    ...filled({
      heading: 'Invités',
      columns: ['Réf.', 'Nom', 'Organisation', 'Courriel', 'Réponse', 'Accompagnants', 'Invité à', 'Invitation envoyée le', 'Arrivée'],
      rows: (guests?.guests ?? []).map((g) => [g.ref, g.name, or(g.organisation), or(g.email), GUEST_STATUS_LABELS[g.status], num(g.companions), g.momentIds.flatMap((id) => titles.get(id) ?? []).join(', ') || 'Tout l’événement', day(g.invitedOn), g.present ? 'Oui' : 'Non']),
    }),
  ]);
}

/** Liste d'accueil du jour (D-1112) : les personnes attendues, sans leur adresse, avec une case à cocher. */
export function arrivalsList(guests: GuestsOverview, programme: ProgrammeOverview | null): ProjectList {
  const titles = momentTitles(programme);
  return build(
    filled({
      heading: 'Personnes attendues',
      columns: ['Nom', 'Organisation', 'Accompagnants', 'Invité à', 'Arrivée'],
      rows: guests.guests.filter(isAtDoor).map((g) => [g.name, or(g.organisation), num(g.companions), g.momentIds.flatMap((id) => titles.get(id) ?? []).join(', ') || 'Tout l’événement', '']),
    }),
  );
}

/** « Réserves et visites » (D-791) : toutes les réserves, puis les visites. */
export function visitsList(o: VisitsOverview): ProjectList {
  const visits = new Map(o.visits.map((v) => [v.id, v.ref]));
  return build([
    ...filled({
      heading: 'Réserves',
      columns: ['Réf.', 'Réserve', 'Situation', 'Statut', 'Entreprise', 'Lieu', 'Responsable', 'À lever pour le', 'En retard', 'Visite', 'Endroit sur le plan', 'Photos', 'Levée le'],
      rows: o.reserves.map((r) => [r.ref, r.title, RESERVE_STATUS_WORDS[r.status], or(r.stateLabel), or(r.company), or(r.place), or(r.owner), day(r.due), r.late ? 'Oui' : 'Non', or(visits.get(r.visitId ?? '')), or(r.spot && planSpotText(r.spot)), num(r.photos.length), day(r.lifted)]),
    }),
    ...filled({
      heading: 'Visites',
      columns: ['Réf.', 'Visite', 'Date', 'Lieu', 'Personnes présentes', 'Statut', 'Réserves vues', 'Restent à lever'],
      rows: o.visits.map((v) => [v.ref, v.title, day(v.date), or(v.place), or(v.people), or(v.stateLabel), num(v.reserveIds.length), num(v.open)]),
    }),
  ]);
}

/** « Journal de chantier » (D-1342) : du premier au dernier jour, puis les effectifs, les livraisons et les incidents, un par ligne. */
export function sitelogList(days: readonly SiteDay[]): ProjectList {
  const inTime = [...days].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const receipts = new Map(inTime.flatMap((d) => d.receipts.map((r) => [r.id, [day(d.date), `${r.ref} ${r.title}`, 'Marchés et achats']] as const)));
  return build([
    ...filled({
      heading: 'Journées',
      columns: ['Réf.', 'Date', 'Météo', 'Heures perdues', 'Personnes', 'Travaux du jour', 'Photos'],
      rows: inTime.map((d) => [d.ref, day(d.date), or(weatherText(d)), num(d.lostHours), num(d.people), or(d.work), num(d.photos)]),
    }),
    ...filled({
      heading: 'Effectifs par jour',
      columns: ['Date', 'Entreprise', 'Personnes'],
      rows: inTime.flatMap((d): Cell[][] => [...d.crew.map((c) => [day(d.date), c.company, num(c.people)]), ...d.crewOther.map((o) => [day(d.date), o, NO_VALUE])]),
    }),
    ...filled({
      heading: 'Effectifs par entreprise',
      columns: ['Entreprise', 'Jours de présence', 'Personnes, tous jours additionnés'],
      rows: sitelogTotals(days).companies.map((c) => [c.company, num(c.days), num(c.people)]),
    }),
    ...filled({
      heading: 'Livraisons',
      columns: ['Date', 'Livraison', 'Notée dans'],
      rows: [...inTime.flatMap((d): Cell[][] => d.deliveries.map((x) => [day(d.date), x, 'Journal'])), ...[...receipts.values()].map((r) => [...r])],
    }),
    ...filled({ heading: 'Incidents', columns: ['Date', 'Incident'], rows: inTime.flatMap((d): Cell[][] => d.incidents.map((x) => [day(d.date), x])) }),
  ]);
}

/** « Suites du projet » (D-793) : ce qui reste à suivre, puis ce qui est terminé. */
export function followupsList(o: FollowupsOverview): ProjectList {
  const table = (heading: string, rows: FollowupsOverview['open']): ListTable[] =>
    filled({
      heading,
      columns: ['Réf.', 'Suite', 'Nature', 'Situation', 'Responsable', 'Échéance', 'Résultat attendu', 'Constaté'],
      rows: rows.map((l) => [l.ref, l.title, or(l.kind), FOLLOWUP_STATUS_LABELS[l.status], or(l.owner), day(l.due), or(l.expected), or(l.outcome)]),
    });
  return build([...table('À suivre', o.open), ...table('Terminées ou sans suite', o.closed)]);
}
