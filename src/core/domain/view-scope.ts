/** Ce qu'une vue montre (D-597, D-612) : condition et période. À part de `view-start`, pour que le tableau de bord les lise sans dépendre des listes. */
import type { Item } from '../contracts/entities';
import type { Condition, MethodDefinition, ViewPeriod } from '../contracts/method';
import { evaluateCondition } from './conditions';
import { addDays, isIsoDate } from './dates';
import { findState, findWorkflow } from './method-model';

/** Ce que la méthode choisit de montrer dans une vue : une condition, une période, ou les deux. */
export interface ViewScope {
  showWhen?: Condition | undefined;
  showPeriod?: ViewPeriod | undefined;
}

/** Une date (« AAAA-MM-JJ ») est-elle dans la période, vue ce jour-là ? Sans date : non. */
export function inPeriod(period: ViewPeriod, value: unknown, today: string): boolean {
  if (!isIsoDate(value)) return false;
  switch (period.when) {
    case 'past':
      return value < today;
    case 'today':
      return value === today;
    case 'next':
      return value >= today && value <= addDays(today, period.days);
    case 'until':
      return value <= addDays(today, period.days);
    case 'last':
      return value <= today && value >= addDays(today, -period.days);
  }
}

/** L'élément est-il de ceux que la vue montre, ce jour-là ? Une vue sans condition ni période montre tout. */
export function viewShows(def: MethodDefinition, view: ViewScope, item: Pick<Item, 'typeKey' | 'title' | 'state' | 'fields'>, today: string): boolean {
  if (view.showPeriod && !inPeriod(view.showPeriod, item.fields[view.showPeriod.field], today)) return false;
  if (!view.showWhen) return true;
  const category = findState(findWorkflow(def, item.typeKey), item.state)?.category ?? null;
  return evaluateCondition(view.showWhen, { title: item.title, state: item.state, fields: item.fields, category }).ok;
}
