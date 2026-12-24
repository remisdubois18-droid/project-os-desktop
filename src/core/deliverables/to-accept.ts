/** Livrables remis qui attendent une réponse (D-574, UC-09) : annoncés à la personne qui valide, dans « Mon travail » et les rappels. */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, roleDate } from '../domain/method-model';
import type { ModuleDeadline } from '../reminders/module-deadlines';
import { resolveDeliverablesConfig } from './config';

export function submittedDeliverables(def: MethodDefinition, items: readonly Item[]): { item: Item; acceptor: string | null; due: string | null }[] {
  const types = resolveDeliverablesConfig(def).config?.types ?? [];
  if (types.length === 0) return [];
  return items.flatMap((item) => {
    const cfg = types.find((t) => t.typeKey === item.typeKey);
    if (!cfg?.submittedState || item.state !== cfg.submittedState || item.deletedAt || item.copy) return [];
    const who = cfg.acceptorField ? item.fields[cfg.acceptorField] : null;
    return [{ item, acceptor: typeof who === 'string' && who.trim() ? who.trim() : null, due: roleDate(findType(def, item.typeKey), item.fields, 'due', 'date') }];
  });
}

/** Rappels : un livrable remis attend une réponse dès sa remise, avec le nom de la personne qui valide. */
export const deliverableAcceptDeadlines = (def: MethodDefinition, items: readonly Item[]): ModuleDeadline[] =>
  submittedDeliverables(def, items).map(({ item, acceptor, due }) => ({ item, date: due, title: `Livrable à valider${acceptor ? ` par ${acceptor}` : ''} : ${item.title}` }));
