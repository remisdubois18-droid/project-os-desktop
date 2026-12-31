/**
 * Fiches en double (D-1481, UC-16) : un même fichier de téléphone, importé par deux personnes avant que leurs ordinateurs aient échangé, crée deux fois
 * les mêmes fiches. Le repère que chaque import laisse sur ses fiches les retrouve ; la personne choisit laquelle garder. Noyau pur.
 */
import type { FieldValue, Item } from '../contracts/entities';
import { isEmpty } from './empty';
import { fileLinkName, isFileLink, linkedIds } from './link-fields';

export interface TwinCards {
  /** Fiches nées de la même saisie, la plus ancienne d'abord. */
  ids: string[];
  /** Elles disent la même chose : garder la plus ancienne ne perd rien. */
  same: boolean;
}
/** Fiche à garder, et celles qui partent. */
export interface TwinChoice {
  id: string;
  over: string[];
}

export function twinCards(born: Iterable<readonly [mark: string, itemId: string]>, items: readonly Item[], hasMore: (id: string) => boolean): TwinCards[] {
  const live = new Map(items.filter((i) => i.deletedAt === null).map((i) => [i.id, i]));
  const byMark = new Map<string, Set<string>>();
  for (const [mark, id] of born) if (live.has(id)) byMark.set(mark, (byMark.get(mark) ?? new Set()).add(id));
  const age = (id: string): string => `${live.get(id)!.createdAt} ${id}`;
  const groups = new Map([...byMark.values()].filter((ids) => ids.size > 1).map((ids) => [...ids].sort((a, b) => (age(a) < age(b) ? -1 : 1))).map((ids) => [ids.join(), ids] as const));
  const eldest = new Map<string, string>();
  const uses = new Map<string, number>();
  for (const ids of groups.values())
    for (const id of ids) {
      eldest.set(id, ids[0]!);
      uses.set(id, (uses.get(id) ?? 0) + 1);
    }
  // Deux réserves en double désignent chacune sa visite, elle-même en double : c'est la même réponse. Une photo se compare par son nom.
  const plain = (value: FieldValue): string[] | FieldValue => (Array.isArray(value) || typeof value === 'string' ? linkedIds(value).map((v) => (isFileLink(v) ? fileLinkName(v) : (eldest.get(v) ?? v))).sort() : value);
  const said = ({ typeKey, title, state, phase, parentId, fields }: Item): string =>
    JSON.stringify([typeKey, title, state, phase, parentId ?? null, Object.entries(fields).filter(([, v]) => !isEmpty(v)).map(([k, v]) => [k, plain(v)]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1))]);
  return [...groups.values()].map((ids) => {
    const [first, ...rest] = ids.map((id) => live.get(id)!);
    // Une fiche prise dans deux doubles à la fois : rien ne se décide d'office.
    return { ids, same: ids.every((id) => uses.get(id) === 1) && rest.every((i) => said(i) === said(first!) && !hasMore(i.id)) };
  });
}
