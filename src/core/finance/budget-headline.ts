/**
 * Phrase d'en-tête de l'onglet « Budget » (audit du 18/12/2026, constat TRV-11, chantier U5) : « Prévu X €, déjà commandé Y € : il reste
 * Z € ». Calcul pur sur le résumé déjà calculé (`computeBudget`) : aucune règle nouvelle, seulement une soustraction lisible.
 *
 * - Avec le budget du projet (champ d'enveloppe de la fiche, `envelope`) renseigné, le reste se compte sur lui : budget − commandé.
 * - Sans lui, le reste se compte sur le prévu : prévu − commandé (l'« Écart prévu − commandé » déjà affiché).
 * - « Commandé » est remplacé par « payé » quand la méthode ne suit pas le commandé ; sans l'un ni l'autre, aucun reste n'est dit.
 * - Rien à dire (ni budget du projet, ni ligne avec un prévu suivi) : `null`.
 */
import type { BudgetMeasure, BudgetSummary } from '../contracts/api/finance';
import { formatAmount, roundAmount } from './format';

export interface BudgetHeadline {
  /** Phrase affichée en tête de l'onglet. */
  text: string;
  /** Détail du calcul (« Comment c'est calculé »). */
  how: string;
  /** Vrai si le reste est négatif (dépense au-delà du budget du projet ou du prévu). */
  overrun: boolean;
}

const SPENT: Partial<Record<BudgetMeasure, { word: string; total: string }>> = {
  committed: { word: 'déjà commandé', total: 'total commandé' },
  actual: { word: 'déjà payé', total: 'total payé' },
};

export function budgetHeadline(s: Pick<BudgetSummary, 'measures' | 'totals' | 'envelope' | 'currency' | 'lines'>): BudgetHeadline | null {
  const has = (m: BudgetMeasure) => s.measures.some((x) => x.key === m && x.available);
  const money = (n: number) => `${formatAmount(n)} ${s.currency}`;
  const envelope = s.envelope?.value ?? null;
  const planned = has('planned') ? s.totals.planned : null;
  if (envelope === null && (planned === null || s.lines.length === 0)) return null;
  const spentKey: BudgetMeasure | null = has('committed') ? 'committed' : has('actual') ? 'actual' : null;
  const spent = spentKey ? s.totals[spentKey] : null;

  const parts: string[] = [];
  if (envelope !== null) parts.push(`budget du projet ${money(envelope)}`);
  if (planned !== null) parts.push(`prévu ${money(planned)}`);
  if (spentKey && spent !== null) parts.push(`${SPENT[spentKey]!.word} ${money(spent)}`);
  const head = parts.join(', ').replace(/^./, (c) => c.toUpperCase());

  const base = envelope ?? planned;
  if (base === null || spentKey === null || spent === null) {
    return { text: `${head}.`, how: 'Le prévu est la somme des lignes budgétaires non annulées.', overrun: false };
  }
  const rest = roundAmount(base - spent);
  const onWhat = envelope !== null ? 'le budget du projet' : 'le prévu';
  const tail = rest >= 0 ? `il reste ${money(rest)} sur ${onWhat}` : `le ${spentKey === 'committed' ? 'commandé' : 'payé'} dépasse ${onWhat} de ${money(-rest)}`;
  const baseText = envelope !== null ? `budget du projet (champ « ${s.envelope!.label} » de la fiche du projet)` : 'total prévu';
  const how =
    `Il reste = ${baseText} − ${SPENT[spentKey]!.total} = ${money(base)} − ${money(spent)} = ${money(rest)}. ` +
    'Le prévu, le commandé et le payé sont les sommes des lignes budgétaires non annulées.' +
    (envelope === null ? ' Renseignez le budget du projet pour compter le reste sur lui.' : '');
  return { text: `${head} : ${tail}.`, how, overrun: rest < 0 };
}
