/**
 * Date visée d'un projet (D-1376) : ouverture, événement, fin prévue. C'est un champ « date » de la fiche ; celui qu'une étape reprend passe
 * d'abord, sinon celui dont la clé dit une fin. Calcul pur.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { dayNumber, formatDateFr, isIsoDate } from './dates';

/** Date d'un champ de la fiche ; `null` : pas de champ, vide ou illisible. */
export function sheetDate(key: string | undefined, fields: FieldValues): string | null {
  const value = key === undefined ? null : fields[key];
  return isIsoDate(value) ? value : null;
}

const isTarget = (f: FieldDef) => f.type === 'date' && /(^|_)(fin|end|echeance|mise_en_service)(_|$)/i.test(f.key) && !/reel|actual/i.test(f.key);

export function projectTarget(def: Pick<MethodDefinition, 'phases' | 'projectFields'>, fields: FieldValues): { label: string; date: string } | null {
  const named = def.phases.find((p) => p.endField)?.endField;
  const field = def.projectFields.find((f) => f.key === named) ?? def.projectFields.find(isTarget);
  const date = sheetDate(field?.key, fields);
  return field && date ? { label: field.label, date } : null;
}

/** « Date de l'événement : 12/03/2027 », « Dernier site prêt le 12/03/2027 ». */
export const targetText = (t: { label: string; date: string }): string => `${t.label}${/\sle$/i.test(t.label) ? '' : ' :'} ${formatDateFr(t.date)}`;

/** Jours du calendrier, sans signe : « dans 12 jours », « aujourd'hui », « date passée depuis 3 jours ». */
export function countdownText(date: string, today: string): string {
  const days = dayNumber(date) - dayNumber(today);
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days > 1) return `dans ${days} jours`;
  return days === -1 ? 'date passée depuis hier' : `date passée depuis ${-days} jours`;
}
