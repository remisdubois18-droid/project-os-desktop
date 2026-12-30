/**
 * Registres d'un projet en document imprimable (D-572 à D-574 ; UC-17, UC-19, UC-09) : risques, décisions, changements, livrables. Mêmes
 * calculs et mêmes mots que les écrans. Le document sert au PDF (`printHtml`) et au classeur (`printWorkbook`). Fonctions pures.
 */
import type { RegisterKey } from '../contracts/api/documents-exports';
import type { RiskRegister } from '../contracts/api/risks';
import type { AxisEffect, ChangeEffect, ChangeFollowUp, EnvelopeOutlook } from '../changes/follow-up';
import { changeStatusWords, type ChangeRow, type ImpactValue } from '../changes/impacts';
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { displayValue } from '../domain/fields';
import { findState, findWorkflow, roleField } from '../domain/method-model';
import { decisionAlert, decisionLate, type DecisionEntry } from '../decisions';
import { deliverableCounts, type DeliverableRow } from '../deliverables/follow-up';
import { formatDateFr } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { plural } from '../domain/text';
import { formatMoney } from '../finance/format';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument, PrintTable } from './print-html';

export const REGISTER_TITLES: Record<RegisterKey, string> = {
  risks: 'Registre des risques',
  decisions: 'Registre des décisions',
  changes: 'Registre des changements',
  deliverables: 'Suivi des livrables',
  times: 'Temps passés',
  stakeholders: 'Parties prenantes',
  communications: 'Plan de communication',
  procurement: 'Marchés et achats',
  quality: 'Recette',
  reports: 'Points d’avancement',
  runsheets: 'Déroulé heure par heure',
  rollout: 'Déploiement',
  compliance: 'Exigences et preuves',
  training: 'Formations',
  guests: 'Invités et programme',
  income: 'Argent à recevoir',
  visits: 'Réserves et visites',
  sitelog: 'Journal de chantier',
  followups: 'Suites du projet',
};

const or = (v: string | null | undefined) => (v && v.trim() ? v : NO_VALUE);
const date = (v: string | null | undefined) => (v ? formatDateFr(v) : NO_VALUE);
const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${unit === 'j' ? Math.abs(n) : formatMoney(Math.abs(n))} ${unit}`;
const lines = (rows: readonly (readonly [string, string | null | undefined])[]) => rows.filter(([, v]) => v && v.trim()).map(([k, v]) => `${k} : ${v}`).join('\n');
const refs = (list: readonly { ref: string }[]) => list.map((r) => r.ref).join(', ');

/** Une table par type de risque ; une colonne vide pour tous n'est pas écrite. */
export function risksTables(registers: readonly RiskRegister[], currency: string): PrintTable[] {
  return registers.map((r) => {
    const money = (n: number | null) => (n === null ? NO_VALUE : `${formatMoney(n)} ${currency}`);
    const columns: { label: string; value: (row: RiskRegister['rows'][number]) => string }[] = [
      { label: 'Réf.', value: (x) => x.ref },
      { label: 'Risque', value: (x) => (x.opportunity ? `${x.title} (opportunité)` : x.title) },
      { label: 'Statut', value: (x) => or(x.stateLabel) },
      { label: 'Probabilité', value: (x) => or(x.probability?.label) },
      { label: 'Impact', value: (x) => or(x.impact?.label) },
      { label: 'Niveau', value: (x) => or(x.level?.label) },
      { label: r.ownerLabel ?? 'Responsable', value: (x) => or(x.owner) },
      { label: 'Coût ou gain', value: (x) => money(x.cost) },
      { label: 'Délai (jours)', value: (x) => (x.delay === null ? NO_VALUE : String(x.delay)) },
      ...r.treatmentColumns.map((c) => ({ label: c.label, value: (x: RiskRegister['rows'][number]) => or(x.treatment.find((t) => t.key === c.key)?.value) })),
    ];
    const kept = columns.filter((c, i) => i < 2 || r.rows.some((x) => c.value(x) !== NO_VALUE));
    return { heading: r.types.find((t) => t.typeKey === r.typeKey)?.label ?? 'Risques', columns: kept.map((c) => c.label), rows: r.rows.map((x) => kept.map((c) => c.value(x))) };
  });
}

/** Risques d'un type que la méthode ne cote pas : référence, titre, statut, personne en charge. */
export function plainRisksTable(def: MethodDefinition, type: ObjectTypeDef, items: readonly Item[]): PrintTable {
  const owner = roleField(type, 'assignee');
  return {
    heading: `${type.label} (sans niveau : la méthode ne le règle pas)`,
    columns: ['Réf.', 'Risque', 'Statut', owner?.label ?? 'Responsable'],
    rows: items.map((i) => [i.ref, i.title, or(findState(findWorkflow(def, i.typeKey), i.state)?.label), or(owner ? displayValue(owner, i.fields[owner.key]) : null)]),
  };
}

/** `projectsOf` : registre de tous les projets, avec leur colonne (D-636). */
export function decisionsTables(entries: readonly DecisionEntry[], today: string, count: LateCounter = calendarLate, projectsOf?: (e: DecisionEntry) => string): PrintTable[] {
  const late = (e: DecisionEntry) => {
    const a = decisionAlert(e, today);
    return a?.kind === 'late' ? ` (${lateBy('en retard', decisionLate(e, today, count))})` : a?.kind === 'review' ? ' (à relire)' : '';
  };
  return [
    {
      columns: ['Date', ...(projectsOf ? ['Projet'] : []), 'Réf.', 'Décision', 'Issue', 'Décideur', 'Pourquoi et suite'],
      rows: entries.map((e) => {
        const f = e.followUp;
        return [
          date(e.date),
          ...(projectsOf ? [or(projectsOf(e))] : []),
          or(e.ref),
          e.title,
          `${e.outcomeLabel}${late(e)}`,
          or(e.decidedBy),
          or(
            lines([
              ['Pourquoi', e.reason],
              ['Réserves', e.reserves],
              ['À décider avant le', e.outcome === 'pending' && f?.due ? formatDateFr(f.due) : null],
              ['Options étudiées', f?.options],
              ['Conséquences', f?.consequences],
              ['À relire le', e.outcome === 'taken' && f?.review ? formatDateFr(f.review) : null],
              ['Remplace', f ? refs(f.replaces) : null],
              ['Remplacée par', f ? refs(f.replacedBy) : null],
              ['Actions', f ? refs(f.actions) : null],
            ]),
          ),
        ];
      }),
    },
  ];
}

const impact = (v: ImpactValue, unit: string) => (v.kind === 'unset' ? 'Non réglé' : v.kind === 'empty' ? 'Non chiffré' : signed(v.value, unit));

export interface ChangesPrintInput {
  def: MethodDefinition;
  rows: readonly ChangeRow[];
  follow: ReadonlyMap<string, ChangeFollowUp>;
  effect: ChangeEffect;
  envelope: EnvelopeOutlook | null;
  currency: string;
  today: string;
  count?: LateCounter | undefined;
}

const axis = (label: string, a: AxisEffect | null, unit: string): string[][] => (a ? [[label, signed(a.approved, unit), signed(a.pending, unit), signed(a.approved + a.pending, unit), String(a.unrated)]] : []);

export function changesTables({ def, rows, follow, effect, envelope, currency, today, count = calendarLate }: ChangesPrintInput): PrintTable[] {
  return [
    {
      heading: 'Effet des demandes',
      columns: ['', 'Accepté', 'En attente', 'Si tout est accepté', 'Demandes non chiffrées'],
      rows: [
        ...axis('Coût', effect.cost, currency),
        ...axis('Délai (jours de travail)', effect.delay, 'j'),
      ],
    },
    ...(envelope === null || !effect.cost
      ? []
      : [
          {
            heading: 'Enveloppe du projet',
            columns: ['', 'Montant'],
            rows: [
              ['Enveloppe actuelle', `${formatMoney(envelope.current)} ${currency}`],
              ['Hausses approuvées, pas encore reportées au budget', signed(envelope.toReport, currency)],
              ['Hausses en attente', signed(envelope.pending, currency)],
              ['Enveloppe si tout est accepté et reporté', `${formatMoney(envelope.after)} ${currency}`],
            ],
          },
        ]),
    {
      heading: 'Demandes',
      columns: ['Réf.', 'Demande', 'Statut', 'Urgence', 'Réponse avant le', 'Qui décide', 'Coût', 'Délai', 'Actions'],
      rows: rows.map((r) => {
        const f = follow.get(r.id);
        const status = changeStatusWords(def, r);
        return [
          r.ref,
          r.title,
          status.note ? `${status.label} (${status.note})` : status.label,
          or(f?.urgency?.label),
          f?.late ? `${date(f.due)} (${lateBy('en retard', count(f.due!, today, f.owner))})` : date(f?.due),
          or(f?.decider),
          impact(r.cost, currency),
          impact(r.delay, 'j'),
          or(f ? f.actions.map((a) => `${a.ref}${a.done ? ' (terminée)' : ''}`).join(', ') : null),
        ];
      }),
    },
  ];
}

export function deliverablesTables(rows: readonly DeliverableRow[], today: string, count: LateCounter = calendarLate): PrintTable[] {
  return [
    {
      columns: ['Réf.', 'Livrable', 'Produit par', 'Qui valide', 'Échéance', 'Statut', 'Critères de validation', 'Documents', 'Réserves'],
      rows: rows.map((r) => [
        r.ref,
        r.title,
        or(r.owner),
        or(r.acceptor),
        r.late > 0 ? `${date(r.due)} (${lateBy('en retard', count(r.due!, today, r.owner))})` : date(r.due),
        r.stateLabel,
        or(r.criteria),
        or(refs(r.documents)),
        or(r.reserves.map((x) => `${x.ref} ${x.title} (${x.done ? 'levée' : 'à lever'})`).join('\n')),
      ]),
    },
  ];
}

/** Phrase de situation d'un suivi des livrables. */
export function deliverablesSummary(rows: readonly DeliverableRow[]): string {
  const c = deliverableCounts(rows);
  return `${plural(c.accepted, 'validé', 'validés')} sur ${c.total}${c.late > 0 ? `, ${c.late} en retard` : ''}`;
}

export function registerDocument(p: { register: RegisterKey; project: string; today: string; summary: string; tables: PrintTable[]; footer: string }): PrintDocument {
  return { title: `${REGISTER_TITLES[p.register]} : ${p.project}`, subtitle: `Situation au ${formatDateFr(p.today)}. ${p.summary}`, tables: p.tables, footer: p.footer, orientation: 'landscape' };
}
