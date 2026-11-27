/**
 * Retour sur investissement d'un dossier d'opportunité (BAO-22, étape 3) — calcul **pur**, sur les seuls montants tapés
 * dans le dossier (aucune lecture du budget). Définitions (écrites aussi à l'écran et au guide) :
 * - gain net = somme des gains − somme des coûts − investissement ;
 * - retour en pour cent = gain net ÷ (investissement + somme des coûts) ; « sans objet » si ce total est nul (jamais une
 *   division par zéro) ;
 * - délai de retour = premier mois où le cumul (−investissement, puis chaque mois un douzième du gain moins un douzième du
 *   coût de son année) **atteint ou dépasse** zéro ; « non remboursé sur la durée » sinon ; « sans objet » si investissement et
 *   coûts sont nuls (rien à rembourser ; proposition prudente, écrite au journal) ;
 * - valeur actuelle nette = −investissement + Σ (gain − coût de l'année n) ÷ (1 + taux)ⁿ, **seulement si un taux est saisi**
 *   (aucun taux par défaut ; taux 0 : égale au gain net).
 *
 * Sommes faites en centimes entiers (les montants sont au centime, `opportunity.ts`) : aucune erreur d'arrondi dans le cumul ;
 * le délai compare le cumul multiplié par 12 (douzièmes exacts).
 */
import { roundAmount } from '../finance/format';

export interface RoiInput {
  investment: number;
  years: readonly { gain: number; cost: number }[];
  /** Pour cent ; `null` : aucune valeur actuelle nette. */
  rate: number | null;
}

export type Payback = { kind: 'month'; month: number } | { kind: 'never' } | { kind: 'not_applicable' };

export interface RoiYearRow {
  /** Année (1 = première). */
  year: number;
  gain: number;
  cost: number;
  /** Gain moins coût de l'année. */
  net: number;
  /** Cumul en fin d'année, investissement déduit. */
  cumulative: number;
}

export interface RoiResult {
  totalGains: number;
  totalCosts: number;
  netGain: number;
  /** Pour cent (non arrondi) ; `null` : sans objet. */
  roiPercent: number | null;
  payback: Payback;
  /** `null` : aucun taux saisi. */
  npv: number | null;
  years: RoiYearRow[];
}

const cents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

export function computeRoi(input: RoiInput): RoiResult {
  const inv = cents(input.investment);
  let gains = 0;
  let costs = 0;
  let cumul = -inv;
  const years: RoiYearRow[] = [];
  input.years.forEach((y, i) => {
    const g = cents(y.gain);
    const c = cents(y.cost);
    gains += g;
    costs += c;
    cumul += g - c;
    years.push({ year: i + 1, gain: fromCents(g), cost: fromCents(c), net: fromCents(g - c), cumulative: fromCents(cumul) });
  });
  const net = gains - costs - inv;
  const base = inv + costs;
  const roiPercent = base === 0 ? null : (net / base) * 100;

  let payback: Payback = { kind: 'never' };
  if (base === 0) payback = { kind: 'not_applicable' };
  else {
    // Cumul × 12, en centimes : chaque mois ajoute exactement (gain − coût) de son année.
    let c12 = -12 * inv;
    let month = 0;
    for (const y of input.years) {
      const step = cents(y.gain) - cents(y.cost);
      for (let m = 0; m < 12; m++) {
        month++;
        c12 += step;
        if (c12 >= 0) {
          payback = { kind: 'month', month };
          break;
        }
      }
      if (payback.kind === 'month') break;
    }
  }

  let npv: number | null = null;
  if (input.rate !== null) {
    const r = input.rate / 100;
    let v = -fromCents(inv);
    input.years.forEach((y, i) => {
      v += fromCents(cents(y.gain) - cents(y.cost)) / (1 + r) ** (i + 1);
    });
    npv = roundAmount(v);
  }

  return { totalGains: fromCents(gains), totalCosts: fromCents(costs), netGain: fromCents(net), roiPercent, payback, npv, years };
}

/** Pour cent au dixième, virgule décimale ; `null` : « sans objet ». */
export function roiPercentText(p: number | null): string {
  if (p === null) return 'sans objet';
  const r = Math.round(p * 10) / 10;
  return `${String(Object.is(r, -0) ? 0 : r).replace('-', '−').replace('.', ',')} %`;
}

/** Délai de retour en phrase. */
export function paybackText(p: Payback): string {
  if (p.kind === 'not_applicable') return 'sans objet';
  if (p.kind === 'never') return 'non remboursé sur la durée';
  return `remboursé au ${p.month === 1 ? '1ᵉʳ' : `${p.month}ᵉ`} mois`;
}

/** Définitions dites à l'écran, au guide et dans le PDF (une seule source). */
export const ROI_DEFINITIONS: readonly string[] = [
  'Gain net = somme des gains − somme des coûts − investissement de départ.',
  'Retour en pour cent = gain net ÷ (investissement + somme des coûts) ; « sans objet » si ce total est nul.',
  'Délai de retour = premier mois où le cumul atteint ou dépasse zéro ; les gains et les coûts d’une année sont répartis par douzièmes. Exemple : dépense 12 000 €, gain 6 000 € par an → remboursé au 24ᵉ mois. Sinon : « non remboursé sur la durée ».',
  'Valeur actuelle nette = −investissement + somme, année par année, de (gain − coût) ÷ (1 + taux)ⁿ ; calculée seulement si un taux est saisi (aucun taux par défaut ; taux 0 : égale au gain net).',
];
