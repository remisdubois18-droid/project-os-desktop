/**
 * Champs qu'une méthode compte comme des montants ou des délais : ceux que ses blocs budget, marchés, risques et changements désignent. Une
 * seule liste, lue par les listes, les cartes et les totaux pour écrire « 10 000 € » ou « 5 j » là où le champ n'a pas de présentation à lui (D-595).
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { validateChangesConfig } from '../changes/config';
import { validateFinanceConfig } from '../finance/config';
import { validateProcurementConfig } from '../procurement/config';
import { validateRisksConfig } from '../risks/config';
import { DEFAULT_CURRENCY, isFormattedNumber } from './number-format';

export const BUDGET_AMOUNT_FIELDS = ['plannedField', 'committedField', 'actualField', 'forecastField', 'quoteAmountField', 'overrunCostField', 'unitPriceField'] as const;
export const RISK_AMOUNT_FIELDS = ['costField', 'residualCostField', 'treatmentCostField'] as const;

type Shown = Pick<FieldDef, 'format' | 'unit'>;
/** À la place d'un type, pour les champs de la fiche du projet : aucune clé de type ne contient ce signe. */
const PROJECT = '@projet';

/** Une méthode n'est lue qu'une fois : ses blocs se contrôlent en entier, et une liste interroge chaque case. */
const known = new WeakMap<MethodDefinition, ReadonlyMap<string, Shown>>();

/** Présentation de chaque champ de montant ou de délai, par « type champ ». Un bloc illisible ne désigne rien. */
function presentationsOf(def: MethodDefinition): ReadonlyMap<string, Shown> {
  const found = known.get(def);
  if (found) return found;
  const out = new Map<string, Shown>();
  const { finance, procurement, risks, changes } = def.modules ?? {};
  const budget = finance === undefined ? undefined : validateFinanceConfig(finance).config?.budget;
  const currency = budget?.currency ?? DEFAULT_CURRENCY;
  const add = (typeKey: string, keys: readonly (string | undefined)[], unit = currency) => keys.forEach((k) => k && out.set(`${typeKey} ${k}`, { format: 'amount', unit }));
  // Même mot court que « Délai accepté » en tête des changements.
  const delay = (typeKey: string, key: string | undefined) => key && out.set(`${typeKey} ${key}`, { unit: 'j' });
  const buying = procurement === undefined ? null : validateProcurementConfig(procurement).config;
  for (const c of buying?.contracts ?? []) add(c.typeKey, [c.initialAmountField, c.ceilingField], buying?.currency);
  for (const c of [...(buying?.amendments ?? []), ...(buying?.pieces ?? [])]) add(c.typeKey, [c.amountField], buying?.currency);
  for (const t of (risks === undefined ? null : validateRisksConfig(risks).config)?.types ?? []) {
    add(t.typeKey, RISK_AMOUNT_FIELDS.map((f) => t[f]));
    delay(t.typeKey, t.delayField);
  }
  for (const t of (changes === undefined ? null : validateChangesConfig(changes).config)?.types ?? []) {
    add(t.typeKey, [t.costField]);
    delay(t.typeKey, t.delayField);
  }
  if (budget?.envelopeField) add(PROJECT, [budget.envelopeField]);
  if (budget?.transfers) add(budget.transfers.typeKey, [budget.transfers.amountField]);
  for (const t of budget?.types ?? []) add(t.typeKey, BUDGET_AMOUNT_FIELDS.map((f) => t[f]));
  known.set(def, out);
  return out;
}

/** Devise d'un montant désigné par un bloc de la méthode (budget, marchés, risques, changements) ; `null` : ce champ n'en est pas un. */
export function moneyUnit(def: MethodDefinition, typeKey: string, key: string): string | null {
  const shown = presentationsOf(def).get(`${typeKey} ${key}`);
  return shown?.format === 'amount' ? (shown.unit ?? DEFAULT_CURRENCY) : null;
}

/** Le champ tel qu'il se montre : un montant ou un délai de la méthode, sans présentation choisie, s'écrit avec sa devise ou en jours. */
export function shownField(def: MethodDefinition, typeKey: string, field: FieldDef): FieldDef {
  if (field.type !== 'number' || isFormattedNumber(field)) return field;
  return { ...field, ...presentationsOf(def).get(`${typeKey} ${field.key}`) };
}

/** Même règle pour un champ de la fiche du projet : son budget envisagé s'écrit dans la devise du budget. */
export const shownProjectField = (def: MethodDefinition, field: FieldDef): FieldDef => shownField(def, PROJECT, field);
