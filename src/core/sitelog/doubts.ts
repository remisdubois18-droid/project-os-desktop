/**
 * Ce qui étonne dans une journée de chantier (D-1498). « Noter la journée » ne laisse pas enregistrer ces saisies ; la fiche, un import ou une
 * copie les gardent : elles y sont dites, jamais refusées.
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import type { SiteDay } from './compute';
import { SITELOG_MODULE_ID, resolveSitelogConfig } from './config';

export const DAY_TO_COME = 'Le journal note ce qui s’est passé : choisissez aujourd’hui ou un jour passé.';
export const LOW_ABOVE_HIGH = 'La température la plus basse dépasse la plus haute.';

export function dayDoubts(d: Pick<SiteDay, 'date' | 'low' | 'high'>, today: string): string[] {
  return [...(d.date !== null && d.date > today ? [DAY_TO_COME] : []), ...(d.low !== null && d.high !== null && d.low > d.high ? [LOW_ABOVE_HIGH] : [])];
}

/** Dans la fiche d'une journée ; rien pour un autre type d'élément. */
export function sheetDoubts(def: MethodDefinition, typeKey: string, fields: FieldValues, today: string): string[] {
  if (def.modules?.[SITELOG_MODULE_ID] === undefined) return [];
  const { config } = resolveSitelogConfig(def);
  if (config?.typeKey !== typeKey) return [];
  const date = fields[config.dateField];
  const heat = (key: string | undefined): number | null => {
    const v = key ? fields[key] : null;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  return dayDoubts({ date: isIsoDate(date) ? (date as string) : null, low: heat(config.lowField), high: heat(config.highField) }, today);
}
