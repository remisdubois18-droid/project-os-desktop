/**
 * Données de l'outil portées par un élément, que la méthode ne déclare pas : dépassement d'une ligne de budget (D-271), paiements partiels
 * d'une facture (D-818), TVA d'un montant (D-1150), avoir (D-1215), numéro de facture en double vérifié (D-1461). Une seule liste pour l'écriture, la lecture, l'équipe, le changement de méthode et les libellés de l'historique.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { budgetToolFieldDef, budgetToolFields, budgetToolReadFields } from '../finance/budget-outlook';
import { displayValue, type ItemNames } from './fields';
import { CREDIT_FIELD, creditToolFieldDef, creditToolFields, isCreditNote } from '../procurement/credit-notes';
import { paymentsShown, paymentToolFieldDef, paymentToolFields } from '../procurement/payments';
import { sameNumberToolFieldDef, sameNumberToolFields } from '../procurement/same-number';
import { vatMarks, vatToolFieldDef, vatToolFields } from '../vat';

const moneyFields = (def: MethodDefinition | undefined, typeKey: string): FieldDef[] => [...paymentToolFields(def, typeKey), ...creditToolFields(def, typeKey), ...sameNumberToolFields(def, typeKey), ...vatToolFields(def, typeKey)];

export const toolFields = (def: MethodDefinition | undefined, typeKey: string): FieldDef[] => [...budgetToolFields(def, typeKey), ...moneyFields(def, typeKey)];
/** Lecture tolérante d'une valeur déjà écrite ; jamais pour l'écriture. */
export const toolReadFields = (def: MethodDefinition | undefined, typeKey: string): FieldDef[] => [...budgetToolReadFields(def, typeKey), ...moneyFields(def, typeKey)];
export const toolFieldDef = (key: string): FieldDef | undefined => budgetToolFieldDef(key) ?? paymentToolFieldDef(key) ?? creditToolFieldDef(key) ?? sameNumberToolFieldDef(key) ?? vatToolFieldDef(key);

const withFields = (t: ObjectTypeDef, more: FieldDef[]): ObjectTypeDef => (more.length > 0 ? { ...t, fields: [...t.fields, ...more] } : t);
/** Types de la méthode avec toutes les données de l'outil : un déplacement les emporte (D-1217). */
export const typesWithTools = (def: MethodDefinition): ObjectTypeDef[] => def.objectTypes.map((t) => withFields(t, toolFields(def, t.key)));
/** Avec celles qui décrivent l'élément (TVA, avoir), sans ce qui lui est arrivé (paiements, dépassement traité) : pour une copie. */
export const typesForCopy = (def: MethodDefinition): ObjectTypeDef[] => def.objectTypes.map((t) => withFields(t, [...creditToolFields(def, t.key), ...vatToolFields(def, t.key)]));
/** Les mêmes, lues sur un élément : ce que sa copie dans le même projet garde. */
export const marksForCopy = (fields: FieldValues): FieldValues => ({ ...vatMarks(fields), ...(isCreditNote(fields) ? { [CREDIT_FIELD]: true } : {}) });

/** Valeur d'un champ de la méthode ou de l'outil, dans l'historique : les paiements s'y lisent avec leurs dates et leurs sommes (AR-11). */
export const historyValue = (def: FieldDef | undefined, value: FieldValue | undefined, names?: ItemNames): string =>
  def && typeof value === 'string' && paymentToolFieldDef(def.key) ? paymentsShown(value) : displayValue(def, value, names);
