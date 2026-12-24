/**
 * Champs qu'une méthode compte comme des montants : ceux que ses blocs budget, marchés, risques et changements désignent. Une seule
 * liste, lue par les listes, les cartes et les totaux pour écrire « 10 000 € » là où le champ n'a pas de présentation à lui (D-595).
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { validateChangesConfig } from '../changes/config';
import { validateFinanceConfig } from '../finance/config';
import { validateProcurementConfig } from '../procurement/config';
import { validateRisksConfig } from '../risks/config';
import { DEFAULT_CURRENCY, isFormattedNumber } from './number-format';

export const BUDGET_AMOUNT_FIELDS = ['plannedField', 'committedField', 'actualField', 'forecastField', 'quoteAmountField', 'overrunCostField', 'unitPriceField'] as const;
export const RISK_AMOUNT_FIELDS = ['costField', 'residualCostField', 'treatmentCostField'] as const;

/** Une méthode n'est lue qu'une fois : ses blocs se contrôlent en entier, et une liste interroge chaque case. */
const known = new WeakMap<MethodDefinition, ReadonlyMap<string, string>>();

/** Devise de chaque champ de montant, par « type champ ». Un bloc illisible ne désigne rien. */
function amountsOf(def: MethodDefinition): ReadonlyMap<string, string> {
  const found = known.get(def);
  if (found) return found;
  const out = new Map<string, string>();
  const { finance, procurement, risks, changes } = def.modules ?? {};
  const budget = finance === undefined ? undefined : validateFinanceConfig(finance).config?.budget;
  const currency = budget?.currency ?? DEFAULT_CURRENCY;
  const add = (typeKey: string, keys: readonly (string | undefined)[], unit = currency) => keys.forEach((k) => k && out.set(`${typeKey} ${k}`, unit));
  const buying = procurement === undefined ? null : validateProcurementConfig(procurement).config;
  for (const c of buying?.contracts ?? []) add(c.typeKey, [c.initialAmountField, c.ceilingField], buying?.currency);
  for (const c of [...(buying?.amendments ?? []), ...(buying?.pieces ?? [])]) add(c.typeKey, [c.amountField], buying?.currency);
  for (const t of (risks === undefined ? null : validateRisksConfig(risks).config)?.types ?? []) add(t.typeKey, RISK_AMOUNT_FIELDS.map((f) => t[f]));
  for (const t of (changes === undefined ? null : validateChangesConfig(changes).config)?.types ?? []) add(t.typeKey, [t.costField]);
  if (budget?.transfers) add(budget.transfers.typeKey, [budget.transfers.amountField]);
  for (const t of budget?.types ?? []) add(t.typeKey, BUDGET_AMOUNT_FIELDS.map((f) => t[f]));
  known.set(def, out);
  return out;
}

/** Le champ tel qu'il se montre : un montant de la méthode, sans présentation choisie, prend celle d'un montant dans sa devise. */
export function shownField(def: MethodDefinition, typeKey: string, field: FieldDef): FieldDef {
  if (field.type !== 'number' || isFormattedNumber(field)) return field;
  const unit = amountsOf(def).get(`${typeKey} ${field.key}`);
  return unit === undefined ? field : { ...field, format: 'amount', unit };
}
