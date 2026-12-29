/**
 * Données de l'outil portées par un élément, que la méthode ne déclare pas : dépassement d'une ligne de budget (D-271), paiements partiels
 * d'une facture (D-818). Une seule liste pour l'écriture, la lecture, l'équipe, le changement de méthode et les libellés de l'historique.
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { budgetToolFieldDef, budgetToolFields, budgetToolReadFields } from '../finance/budget-outlook';
import { paymentToolFieldDef, paymentToolFields } from '../procurement/payments';

export const toolFields = (def: MethodDefinition | undefined, typeKey: string): FieldDef[] => [...budgetToolFields(def, typeKey), ...paymentToolFields(def, typeKey)];
/** Lecture tolérante d'une valeur déjà écrite ; jamais pour l'écriture. */
export const toolReadFields = (def: MethodDefinition | undefined, typeKey: string): FieldDef[] => [...budgetToolReadFields(def, typeKey), ...paymentToolFields(def, typeKey)];
export const toolFieldDef = (key: string): FieldDef | undefined => budgetToolFieldDef(key) ?? paymentToolFieldDef(key);
