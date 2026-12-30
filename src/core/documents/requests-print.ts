/** Liste des demandes → document imprimable (D-575) : mêmes valeurs qu'à l'écran, une absence écrite « — », jamais 0. Fonction pure. */
import type { PortfolioRequest } from '../contracts/api/portfolio-demand';
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS } from '../contracts/api/portfolio-demand';
import { formatDateFr, localDay } from '../domain/dates';
import { calendarLate, lateText, type LateCounter } from '../domain/late-days';
import { plural } from '../domain/text';
import { formatAmount, formatMoney, sumAmounts } from '../finance/format';
import { answerLateDays, requestTotals } from '../portfolio/request-follow';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument } from './print-html';

const or = (v: string) => v.trim() || NO_VALUE;

function answer(r: PortfolioRequest, today: string, count: LateCounter): string {
  if (!r.answerBy) return NO_VALUE;
  return `${formatDateFr(r.answerBy)}${answerLateDays(r, today) > 0 ? ` (${lateText(count(r.answerBy, today, r.owner)).replace(/^E/, 'e')})` : ''}`;
}

const scoreText = (r: PortfolioRequest) => (r.score === null ? NO_VALUE : `${Math.round(r.score)} %`);

export function requestsPrintDocument({ requests, total, today, count = calendarLate, footer }: { requests: readonly PortfolioRequest[]; total: number; today: string; count?: LateCounter; footer: string }): PrintDocument {
  const t = requestTotals(requests, sumAmounts);
  return {
    title: 'Demandes',
    subtitle: `Situation au ${formatDateFr(today)} — ${plural(requests.length, 'demande affichée', 'demandes affichées')} sur ${total}`,
    orientation: 'landscape',
    footer,
    tables: [
      {
        heading: 'Demandes',
        columns: ['Réf.', 'Intitulé', 'Demandeur', 'Direction', 'Statut', 'Urgence', 'Score', 'Coût prévu', 'Charge (jours)', 'Responsable', 'Réponse promise', 'Date souhaitée'],
        rows: requests.map((r) => [
          r.ref,
          r.title,
          or(r.requester),
          or(r.direction),
          REQUEST_STATUS_LABELS[r.status],
          REQUEST_URGENCY_LABELS[r.urgency],
          scoreText(r),
          r.cost === null ? NO_VALUE : `${formatMoney(r.cost)} ${r.currency}`,
          r.loadDays === null ? NO_VALUE : formatAmount(r.loadDays),
          or(r.owner),
          answer(r, today, count),
          r.desiredDate ? formatDateFr(r.desiredDate) : NO_VALUE,
        ]),
      },
      {
        heading: 'Totaux des demandes affichées',
        columns: ['Total', 'Valeur', 'Non renseigné'],
        rows: [
          ...t.costs.map((c) => [`Coût prévu (${c.currency})`, `${formatMoney(c.total)} ${c.currency}`, plural(t.uncosted, 'demande sans coût', 'demandes sans coût')]),
          ['Charge prévue', `${formatAmount(t.loadDays)} j`, plural(t.unloaded, 'demande sans charge', 'demandes sans charge')],
        ],
      },
      {
        heading: 'Besoins et décisions',
        columns: ['Réf.', 'Besoin exprimé', 'Résultat attendu', 'Dernière décision'],
        rows: requests.map((r) => {
          const last = r.decisions[r.decisions.length - 1];
          return [r.ref, or(r.need), or(r.expectedResult), last ? `${REQUEST_STATUS_LABELS[last.outcome]} le ${formatDateFr(localDay(last.decidedAt))} : ${last.note}` : NO_VALUE];
        }),
      },
    ],
  };
}
