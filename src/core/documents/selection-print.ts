/** Essai de choix selon le budget → document imprimable (D-576) : limites, résultat, une ligne par projet ou demande. Fonction pure. */
import type { PortfolioSelection } from '../contracts/api/portfolio-selection';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { formatAmount, formatMoney } from '../finance/format';
import { displayOrder, scoreShare, SELECTION_REASON_LABELS, uncountedText, type SelectionOutcome } from '../portfolio/selection';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument } from './print-html';

export function selectionPrintDocument({ selection: s, outcome: o, today, footer, uncounted = 0 }: { selection: PortfolioSelection; outcome: SelectionOutcome; today: string; footer: string; uncounted?: number }): PrintDocument {
  const share = scoreShare(o);
  const missing = (n: number, what: string) => (n > 0 ? `, sans compter ${plural(n, 'élément retenu', 'éléments retenus')} ${what}` : '');
  return {
    title: `Choix des projets : ${s.name}`,
    subtitle: `Situation au ${formatDateFr(today)} — ${plural(o.kept, 'élément retenu', 'éléments retenus')} sur ${o.rows.length}`,
    orientation: 'landscape',
    footer,
    tables: [
      {
        heading: 'Résultat',
        columns: ['Mesure', 'Retenu', 'Limite', 'Remarque'],
        rows: [
          ['Coût', `${formatMoney(o.cost)} ${s.currency}${missing(o.keptWithoutCost, 'sans coût')}`, s.budget === null ? 'Aucune' : `${formatMoney(s.budget)} ${s.currency}`, o.overBudget ? 'Budget dépassé' : NO_VALUE],
          ['Charge', `${formatAmount(o.loadDays)} j${missing(o.keptWithoutLoad, 'sans charge')}`, s.loadDays === null ? 'Aucune' : `${formatAmount(s.loadDays)} j`, o.overLoad ? 'Jours dépassés' : NO_VALUE],
          ['Part du score total', share === null ? NO_VALUE : `${Math.round(share * 100)} %`, NO_VALUE, o.exact ? NO_VALUE : 'Bon ensemble trouvé ; toutes les combinaisons n’ont pas été examinées'],
          ...(uncounted > 0 ? [['Projets non comptés', String(uncounted), NO_VALUE, uncountedText(uncounted)]] : []),
        ],
      },
      {
        heading: 'Projets et demandes',
        columns: ['Retenu', 'Réf.', 'Nom', 'Nature', 'Score', 'Coût', 'Charge (jours)', 'Raison'],
        rows: displayOrder(o.rows).map((r) => [
          r.kept ? 'Oui' : 'Non',
          r.ref ?? NO_VALUE,
          r.name,
          r.kind === 'project' ? 'Projet' : 'Demande',
          r.score === null ? NO_VALUE : `${Math.round(r.score)} %`,
          r.cost !== null ? `${formatMoney(r.cost)} ${s.currency}${r.costFrom ? ` (d’après ${r.costFrom})` : ''}` : r.foreign ? `${formatMoney(r.foreign.cost)} ${r.foreign.currency}` : NO_VALUE,
          r.loadDays === null ? NO_VALUE : formatAmount(r.loadDays),
          SELECTION_REASON_LABELS[r.reason],
        ]),
      },
      ...(s.note.trim() ? [{ heading: 'Note', columns: ['Note'], rows: [[s.note]] }] : []),
    ],
  };
}
