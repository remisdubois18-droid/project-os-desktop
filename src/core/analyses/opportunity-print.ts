/**
 * Document imprimable d'un dossier d'opportunité (BAO-22, étape 3) — **pur** : du contenu du dossier (montants tapés, jamais
 * repris du budget) et de la matrice citée (lue par l'appelant sous les droits du compte) vers un `PrintDocument` de
 * `core/documents/print-html.ts` (lu, jamais modifié). Aucun bloc nouveau : une section de texte s'imprime dans une table d'une
 * colonne ; tout texte est échappé par `printHtml`. Montants par `formatAmount`, devise toujours écrite. Aucun graphique : le
 * cumul est un tableau. Mandat D-288, tranche x-d (EXT-D4) : un rapprochement figé s'imprime après le cumul, **montants seulement si
 * `budgetReadable`** (sinon sa mention, date et auteur).
 */
import type { PrintDocument, PrintTable } from '../documents/print-html';
import { formatAmount } from '../finance/format';
import { MATRIX_AID_NOTE, scoreDecisionMatrix } from './decision-matrix';
import type { DecisionMatrixData } from './model';
import { formatDateFr, toIsoDate } from '../domain/dates';
import {
  OPPORTUNITY_SECTION_LABELS,
  OPPORTUNITY_SECTIONS,
  RECONCILIATION_NOT_TRACKED,
  RECONCILIATION_RULE,
  reconciliationCurrencyNote,
  reconciliationRows,
  reconciliationSameCurrency,
  type OpportunityData,
  type OpportunityReconciliation,
} from './opportunity';
import { computeRoi, paybackText, ROI_DEFINITIONS, roiPercentText } from './roi';

/** Matrice citée, telle que l'appelant l'a lue. */
export type CitedMatrix =
  | { status: 'none' }
  | { status: 'missing' }
  | { status: 'archived'; title: string }
  | { status: 'ok'; title: string; data: DecisionMatrixData };

export interface OpportunityPrintInput {
  title: string;
  archived: boolean;
  data: OpportunityData;
  projectName: string;
  projectCode: string | null;
  matrix: CitedMatrix;
  /** Mention de production (`printedBy`). */
  footer: string;
  /**
   * Mandat D-288, tranche x-d (EXT-D4) : le compte qui imprime lit le budget du projet. **Absent ou faux : les montants d'un
   * rapprochement figé ne sont pas imprimés**, seule une phrase dit qu'il existe (date et auteur) ; choix prudent de la session (D-267 :
   * rien d'un budget non lu ne sort), à confirmer.
   */
  budgetReadable?: boolean;
}

export const OPPORTUNITY_EMPTY_SECTION = 'Rien d’écrit.';
export const OPPORTUNITY_NO_RATE = 'non calculée : aucun taux saisi';
export const OPPORTUNITY_MATRIX_MISSING = 'La matrice de décision citée n’est plus dans ce projet (ou n’est pas lisible par ce compte) ; ses scores ne sont pas repris ici.';
export const opportunityMatrixArchived = (title: string) => `La matrice de décision citée (« ${title} ») est archivée ; ses scores ne sont pas repris ici.`;

/** Montant avec sa devise. */
export const money = (n: number, currency: string) => `${formatAmount(n)} ${currency}`;
/** Taux en pour cent, virgule décimale. */
export const rateText = (rate: number) => `${String(rate).replace('.', ',')} %`;

const yearsText = (n: number) => `${n} an${n > 1 ? 's' : ''}`;

/** Jour d'une heure ISO dans le fuseau du poste ; illisible : l'heure telle quelle. */
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : formatDateFr(toIsoDate(d));
};
/** « Rapprochement figé le 07/12/2026 par Marc » (écran et PDF). */
export const reconciliationFrozenText = (r: Pick<OpportunityReconciliation, 'frozenAt' | 'frozenBy'>) => `Rapprochement figé le ${dayOf(r.frozenAt)} par ${r.frozenBy}`;
/** Phrase quand le compte ne lit pas le budget : le rapprochement existe, ses montants ne sont pas montrés. */
export const reconciliationHiddenText = (r: Pick<OpportunityReconciliation, 'frozenAt' | 'frozenBy'>) =>
  `${reconciliationFrozenText(r)} : ses montants ne sont pas montrés ici, ils sont réservés aux comptes qui lisent le budget du projet.`;
/** Montant d'une rangée, ou « non suivi ». */
export const reconciliationAmount = (v: number | null, currency: string) => (v === null ? RECONCILIATION_NOT_TRACKED : money(v, currency));
/** Écart signé (« +1 000 € », « −500 € ») ; vide sans écart. */
export const reconciliationGap = (gap: number | null, currency: string) => (gap === null ? '' : gap > 0 ? `+${money(gap, currency)}` : gap < 0 ? `−${money(-gap, currency)}` : money(0, currency));

/** Tableau du rapprochement figé (EXT-D4), ou sa seule mention pour un compte qui ne lit pas le budget. */
function reconciliationTable(r: OpportunityReconciliation, budgetReadable: boolean): PrintTable {
  if (!budgetReadable) return { heading: 'Rapprochement figé', columns: ['Note'], rows: [[reconciliationHiddenText(r)]] };
  const rows = reconciliationRows(r).map((x) => [x.group, x.label, reconciliationAmount(x.value, x.currency), reconciliationGap(x.gap, x.currency)]);
  rows.push(['', reconciliationSameCurrency(r) ? RECONCILIATION_RULE : reconciliationCurrencyNote(r.currency, r.budgetCurrency), '', '']);
  return { heading: reconciliationFrozenText(r), columns: ['Rubrique', 'Mesure', 'Montant', 'Écart à l’investissement'], rows };
}

export function opportunityPrintDocument(input: OpportunityPrintInput): PrintDocument {
  const { data } = input;
  const cur = data.currency;
  const roi = computeRoi(data);
  const tables: PrintTable[] = OPPORTUNITY_SECTIONS.map((s) => ({
    heading: OPPORTUNITY_SECTION_LABELS[s],
    columns: ['Texte'],
    rows: [[data[s] === '' ? OPPORTUNITY_EMPTY_SECTION : data[s]]],
  }));

  const summary: string[][] = [
    ['Investissement de départ', money(data.investment, cur)],
    ['Gains sur la durée', money(roi.totalGains, cur)],
    ['Coûts sur la durée', money(roi.totalCosts, cur)],
    ['Durée', yearsText(data.years.length)],
    ['Gain net', money(roi.netGain, cur)],
    ['Retour en pour cent', roiPercentText(roi.roiPercent)],
    ['Délai de retour', paybackText(roi.payback)],
  ];
  if (data.rate === null) summary.push(['Valeur actuelle nette', OPPORTUNITY_NO_RATE]);
  else summary.push(['Taux d’actualisation', rateText(data.rate)], ['Valeur actuelle nette', money(roi.npv ?? 0, cur)]);
  tables.push({ heading: 'Retour sur investissement', columns: ['Mesure', 'Valeur'], rows: summary });

  tables.push({
    heading: 'Cumul par année',
    columns: ['Année', 'Gains', 'Coûts', 'Net de l’année', 'Cumul en fin d’année'],
    rows: [
      ['Départ', '', '', money(-data.investment, cur), money(-data.investment, cur)],
      ...roi.years.map((y) => [String(y.year), money(y.gain, cur), money(y.cost, cur), money(y.net, cur), money(y.cumulative, cur)]),
    ],
  });
  tables.push({ heading: 'Définitions', columns: ['Règle de calcul'], rows: ROI_DEFINITIONS.map((d) => [d]) });

  if (data.reconciliation) tables.push(reconciliationTable(data.reconciliation, input.budgetReadable === true));

  const m = input.matrix;
  if (m.status === 'missing') tables.push({ heading: 'Matrice de décision citée', columns: ['Note'], rows: [[OPPORTUNITY_MATRIX_MISSING]] });
  else if (m.status === 'archived') tables.push({ heading: 'Matrice de décision citée', columns: ['Note'], rows: [[opportunityMatrixArchived(m.title)]] });
  else if (m.status === 'ok') {
    const result = scoreDecisionMatrix(m.data);
    const ordered = [...result.ranking.map((id) => result.rows.find((r) => r.id === id)!), ...result.rows.filter((r) => r.rank === null)];
    tables.push({
      heading: `Matrice de décision citée : ${m.title}`,
      columns: ['Rang', 'Option', 'Score'],
      rows: [
        ...ordered.map((r) => [
          r.rank === null ? '—' : `${r.rank}${r.tied ? ' (à égalité)' : ''}`,
          r.label,
          r.score === null ? `incomplète : ${r.rated} note${r.rated > 1 ? 's' : ''} sur ${r.total}` : `${String(Math.round(r.score * 10) / 10).replace('.', ',')} %`,
        ]),
        ['', MATRIX_AID_NOTE, ''],
      ],
    });
  }

  const project = input.projectCode ? `${input.projectCode} — ${input.projectName}` : input.projectName;
  return {
    title: input.title,
    subtitle: `Dossier d’opportunité · ${project}${input.archived ? ' · archivée' : ''}`,
    tables,
    footer: input.footer,
    orientation: 'portrait',
  };
}
