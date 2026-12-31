/**
 * Ce que la personne lit avant de confirmer un changement de statut qui touche à de l'argent (D-1456, D-1461) : annuler une facture ou une ligne de
 * budget déjà payée, payer une facture dont le numéro existe déjà. Rien n'est refusé.
 */
import type { BudgetSummary } from '../contracts/api/finance';
import type { ProcurementConfigState, ProcurementSummary } from '../contracts/api/procurement';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { withUnit } from '../domain/spacing';
import { resolveFinanceConfig } from '../finance/config';
import { formatMoney, roundAmount } from '../finance/format';
import { projectBudget } from '../finance/project-budget';
import { basisCurrency, vatOf } from '../vat';
import { computeProcurement, procurementCurrency } from './compute';
import { resolveProcurementConfig } from './config';
import { isCreditNote } from './credit-notes';
import { invoicePay } from './invoice-pay';

/** Budget et achats d'un projet, calculés une seule fois et seulement si un élément en a besoin. */
export class ProjectMoney {
  private budgetRead?: BudgetSummary;
  private purchasesRead?: ProcurementSummary;
  private state?: ProcurementConfigState;
  private lineTypes?: ReadonlySet<string>;
  constructor(
    private readonly def: MethodDefinition,
    private readonly projectFields: FieldValues,
    private readonly today: string,
    private readonly items: () => Item[],
  ) {}

  private get config(): ProcurementConfigState {
    return (this.state ??= resolveProcurementConfig(this.def));
  }
  private get budget(): BudgetSummary {
    return (this.budgetRead ??= projectBudget(this.def, this.items(), this.projectFields));
  }
  private get purchases(): ProcurementSummary {
    return (this.purchasesRead ??= computeProcurement(this.def, this.config, this.items(), this.today, undefined, vatOf(this.projectFields)));
  }

  /** `to` : sorte du statut visé. */
  warning(item: Pick<Item, 'id' | 'typeKey' | 'fields'>, to: StateCategory | null): string | null {
    if (to !== 'cancelled' && to !== 'done') return null;
    const { config } = this.config;
    const cfg = config?.pieces?.find((c) => c.kind === 'invoice' && c.typeKey === item.typeKey);
    if (cfg) {
      if (isCreditNote(item.fields)) return null;
      if (to === 'done') {
        const same = this.purchases.invoices.find((f) => f.id === item.id)?.sameNumber ?? [];
        const refs = this.purchases.pieces.filter((p) => same.includes(p.id)).map((p) => p.ref);
        return refs.length === 0 ? null : `Même numéro que ${refs.join(', ')}. Vérifiez que ce n’est pas la même facture avant de payer.`;
      }
      const vat = vatOf(this.projectFields);
      const pay = invoicePay(cfg, item.fields, vat);
      const dated = !!cfg.paymentDateField && !!item.fields[cfg.paymentDateField];
      // Une date de paiement sans somme écrite vaut pour toute la facture.
      const given = dated && pay.lastPaid === null ? (pay.toPay ?? 0) : roundAmount(pay.partPaid + (pay.lastPaid ?? 0));
      const base = procurementCurrency(this.def, config);
      return given > 0 ? `${withUnit(formatMoney(given), vat ? basisCurrency(base, 'ttc') : base)} sont déjà payés sur cette facture. Annulée, elle ne comptera plus dans le payé.` : null;
    }
    this.lineTypes ??= new Set(resolveFinanceConfig(this.def).config?.budget?.types.map((t) => t.typeKey));
    if (to !== 'cancelled' || !this.lineTypes.has(item.typeKey)) return null;
    const line = this.budget.lines.find((l) => l.id === item.id);
    return line?.actual ? `${withUnit(formatMoney(line.actual), this.budget.currency)} sont déjà payés sur cette ligne. Annulée, elle ne comptera plus dans le budget.` : null;
  }
}
