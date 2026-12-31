/**
 * Dates d'un élément jointes à une demande (« Projet » et « Tous les projets ») : champs des rôles début, échéance et date, et
 * date limite d'une décision encore à prendre. « En retard » n'est pas une règle de plus : échéance passée d'un élément ouvert
 * (`searchFacts`, comme le portefeuille et la recherche) ou date limite passée d'une décision à prendre (`decisionLimit`).
 * Fonctions pures.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, RoleKey } from '../../../../core/contracts/method';
import { decisionLimit, type DecisionLimit } from '../../../../core/decisions/follow-up';
import { isIsoDate } from '../../../../core/domain/dates';
import { findType, roleValue } from '../../../../core/domain/method-model';
import { searchFacts } from '../../../../core/domain/search-filters';
import { resolveRaidConfig, type RaidConfig } from '../../../../core/raid/config';

/** Libellés des rôles de date envoyés (la valeur est lue dans le champ que le type désigne). */
const DATE_ROLES: readonly (readonly [RoleKey, string])[] = [
  ['start', 'début'],
  ['due', 'échéance'],
  ['date', 'date'],
];
export const DECISION_LIMIT_LABEL = 'à décider avant le';
export const LATE_LABEL = 'en retard';

/** Méthode d'un projet et son bloc RAID, lu une seule fois pour tous ses éléments. */
export interface DatedMethod {
  method: MethodDefinition;
  raid: RaidConfig | null;
}
export const datedMethod = (method: MethodDefinition): DatedMethod => ({ method, raid: resolveRaidConfig(method).config });

type Dated = Pick<Item, 'typeKey' | 'state' | 'fields'>;

export const limitOf = (m: DatedMethod, item: Dated, today: string): DecisionLimit | null => decisionLimit(m.method, m.raid, item, today);

/** `aside` : carte cochée « Terminé » ou archivée sur le tableau (`isSetAside`) ; elle n'est alors plus ouverte, donc jamais en retard. */
export function itemDates(m: DatedMethod, item: Dated, today: string, aside = false): { dates: { role: string; value: string }[]; late: boolean; open: boolean } {
  const type = findType(m.method, item.typeKey);
  const limit = limitOf(m, item, today);
  const facts = searchFacts(m.method, item, today, aside);
  // L'échéance d'une décision est sa date limite : un seul mot, et jamais deux fois la même date.
  const decision = type?.traits.includes('decision') === true;
  return {
    dates: [
      ...DATE_ROLES.flatMap(([role, label]) => {
        const value = type ? roleValue(type, role, item.fields) : null;
        if (!isIsoDate(value) || (decision && role === 'due' && value === limit?.date)) return [];
        return [{ role: decision && role === 'due' ? DECISION_LIMIT_LABEL : label, value }];
      }),
      ...(limit ? [{ role: DECISION_LIMIT_LABEL, value: limit.date }] : []),
    ],
    late: facts.late || (!aside && limit?.late === true),
    open: facts.open,
  };
}
