/**
 * Deux visas posés en même temps sur des périodes qui se chevauchent (D-539) : le plus ancien vaut, l'autre attend sans se montrer et revient si le premier
 * est retiré. Le résultat ne dépend que des visas acceptés, jamais de leur ordre d'arrivée.
 */
import type { Row, UniqueRule } from './catalog';
import { pushTo } from '../../../../core/domain/grouping';

interface Period {
  key: string;
  view: { born: string };
  show: Row | null;
}

/** `there` : lignes de la base pour la même personne ; `enlist` : les ajoute au calcul, qui recommence alors avec elles. */
export function keepApart<E extends Period>(rule: Extract<UniqueRule, { kind: 'apart' }>, entries: ReadonlyMap<string, E>, there: (row: Row) => string[], enlist: (key: string) => void, hide: (e: E, winner: string) => void): void {
  const [from, to] = rule.columns;
  const groups = new Map<string, E[]>();
  for (const e of entries.values()) {
    if (!e.show) continue;
    const of = JSON.stringify(rule.per.map((c) => e.show![c]));
    pushTo(groups, of, e);
  }
  for (const group of groups.values()) {
    for (const key of there(group[0]!.show!)) if (!entries.has(key)) enlist(key);
    const kept: E[] = [];
    for (const e of group.sort((a, b) => (a.view.born < b.view.born ? -1 : a.view.born > b.view.born ? 1 : a.key < b.key ? -1 : 1))) {
      const before = kept.find((k) => String(k.show![from]) <= String(e.show![to]) && String(e.show![from]) <= String(k.show![to]));
      if (before) hide(e, before.key);
      else kept.push(e);
    }
  }
}
