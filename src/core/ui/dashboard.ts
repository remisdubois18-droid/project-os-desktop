/**
 * Surcouche personnelle d'un tableau de bord de méthode (chantier U, lot U3 ; ADR-U1 v3 §7) : identifiants d'encart
 * uniques (`builtin:<clé>`, `module:<clé>`, `view:<vue>#<rang>`, `chart:<id>`, MC69-UA-4 ; `mine:<id>` pour un graphique de la personne, D-699), application de l'ordre et du masquage à
 * l'affichage seulement ; la méthode reste la source (EC-13). À une mise à jour de méthode : surcouche gardée, adaptée
 * (encart retiré ignoré, encart nouveau affiché à sa place) et signalée.
 */
import type { DashboardCardDef } from '../contracts/method';
import type { DashboardOverlay } from './layout';

/** Identifiants des encarts d'un tableau de bord composé, dans l'ordre de la méthode. */
export function composedCardIds(cards: readonly DashboardCardDef[]): string[] {
  const rank = new Map<string, number>();
  return cards.map((c) => {
    if (c.kind === 'builtin') return `builtin:${c.key}`;
    if (c.kind === 'module') return `module:${c.key}`;
    if (c.kind === 'chart') return `chart:${c.chart.id}`;
    const n = (rank.get(c.view) ?? 0) + 1;
    rank.set(c.view, n);
    return `view:${c.view}#${n}`;
  });
}

export interface HeldIds {
  cards: readonly DashboardCardDef[];
  ids: string[];
}

/** Identifiants des encarts à l'écran : un encart garde le sien quand il change de place ou de réglage, même entre deux listes d'une même vue. */
export function heldIds(prev: HeldIds, cards: readonly DashboardCardDef[]): HeldIds {
  const kept = cards.map((c, i) => {
    const at = prev.cards.indexOf(c);
    if (at >= 0) return prev.ids[at]!;
    const before = prev.cards[i];
    return prev.cards.length === cards.length && before && !cards.includes(before) ? prev.ids[i]! : null;
  });
  const taken = new Set(kept);
  const plain = composedCardIds(cards);
  const ids = kept.map((id, i) => {
    if (id !== null) return id;
    let free = plain[i]!;
    for (let n = 2; taken.has(free); n += 1) free = `${plain[i]}~${n}`;
    taken.add(free);
    return free;
  });
  return { cards, ids };
}

/** Identifiant, dans la disposition, d'un graphique ajouté par la personne. */
export const ownChartId = (id: string): string => `mine:${id}`;

export interface AppliedOverlay {
  /** Encarts affichés, dans l'ordre. */
  shown: string[];
  /** Encarts masqués par la personne (toujours proposés dans « Personnaliser »). */
  hidden: string[];
  /** Encarts nouveaux de la méthode (absents de la dernière personnalisation). */
  added: string[];
  /** Nombre d'encarts de la surcouche que la méthode ne fournit plus (gardés dans la surcouche). */
  removed: number;
  /** Vrai si la version de la méthode du projet diffère de celle vue à la dernière personnalisation. */
  methodChanged: boolean;
}

export function applyOverlay(methodIds: readonly string[], overlay: DashboardOverlay | null, methodVersion: string): AppliedOverlay {
  if (!overlay) return { shown: [...methodIds], hidden: [], added: [], removed: 0, methodChanged: false };
  const ids = [...methodIds, ...(overlay.charts ?? []).map((c) => ownChartId(c.id))];
  const present = new Set(ids);
  const known = new Set(overlay.known);
  const hiddenSet = new Set(overlay.hidden);
  const ordered = overlay.order.filter((id) => present.has(id));
  const placed = new Set(ordered);
  // Encart absent de l'ordre personnel : à sa place dans la méthode, après l'encart de la méthode qui le précède.
  const result = [...ordered];
  ids.forEach((id, i) => {
    if (placed.has(id)) return;
    const before = ids.slice(0, i).reverse().find((x) => result.includes(x));
    result.splice(before ? result.indexOf(before) + 1 : 0, 0, id);
    placed.add(id);
  });
  return {
    shown: result.filter((id) => !hiddenSet.has(id)),
    hidden: result.filter((id) => hiddenSet.has(id)),
    added: overlay.known.length ? methodIds.filter((id) => !known.has(id)) : [],
    removed: [...new Set([...overlay.order, ...overlay.hidden])].filter((id) => !present.has(id)).length,
    methodChanged: overlay.seenMethodVersion !== methodVersion,
  };
}
