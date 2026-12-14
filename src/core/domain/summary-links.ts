/**
 * Liens posés sur une tâche récapitulative, pour le chemin critique et les marges (D-329 (2) ; UC-16) : noyau pur, sans base, sans horloge.
 *
 * Comme Microsoft Project, un lien posé sur une tâche qui a des sous-tâches vaut pour ses sous-tâches. Le calcul du chemin critique (`critical-path.ts`)
 * ne connaît pas l'arbre : cette fonction lui donne, en plus des liens écrits, les liens qu'ils valent pour les sous-tâches (à toute profondeur) :
 * - lien qui **arrive** sur un parent par son début (« fin → début », « début → début ») : le même lien vers chacune de ses sous-tâches (aucune ne
 *   commence avant que le lien le permette) ;
 * - lien qui **part** d'un parent par sa fin (« fin → début », « fin → fin ») : le même lien depuis chacune de ses sous-tâches (le parent finit avec sa
 *   dernière sous-tâche ; chacune garde donc une marge bornée par le successeur) ;
 * - les deux à la fois (deux parents reliés par « fin → début ») : aussi de chaque sous-tâche de l'un vers chaque sous-tâche de l'autre.
 * Un lien « fin → fin » ou « début → fin » vers un parent, ou « début → … » depuis un parent, reste posé sur le parent seul (sa barre, calculée par
 * `wbs-rollup.ts`, est le début le plus tôt et la fin la plus tardive de ses sous-tâches). Un lien entre une tâche et l'une de ses sous-tâches (refusé par
 * Microsoft Project) est retiré. Les liens écrits restent les premiers : un lien écrit entre deux mêmes tâches l'emporte sur un lien hérité (le calcul
 * ne garde que le premier lien d'une paire).
 */
import type { CriticalPathLink } from './critical-path';

/**
 * `parentOf` : parent de chaque tâche (toutes, annulées comprises, pour suivre la chaîne) ; `computed` : tâches calculées (un lien hérité n'est ajouté
 * qu'entre deux d'entre elles ; absent : toutes).
 */
export function withSummaryLinks(parentOf: ReadonlyMap<string, string | null>, links: readonly CriticalPathLink[], computed?: ReadonlySet<string>): CriticalPathLink[] {
  const children = new Map<string, string[]>();
  for (const [id, p] of parentOf) if (p !== null && p !== id) children.set(p, [...(children.get(p) ?? []), id]);
  const descendants = (id: string): string[] => {
    const out: string[] = [];
    const seen = new Set<string>([id]);
    const stack = [...(children.get(id) ?? [])];
    while (stack.length > 0) {
      const x = stack.pop()!;
      if (seen.has(x)) continue;
      seen.add(x);
      out.push(x);
      stack.push(...(children.get(x) ?? []));
    }
    return out;
  };
  const ancestors = (id: string): Set<string> => {
    const out = new Set<string>();
    for (let p = parentOf.get(id) ?? null; p !== null && !out.has(p) && p !== id; p = parentOf.get(p) ?? null) out.add(p);
    return out;
  };
  const related = (a: string, b: string): boolean => ancestors(a).has(b) || ancestors(b).has(a);

  const written: CriticalPathLink[] = [];
  const inherited: CriticalPathLink[] = [];
  for (const l of links) {
    if (l.external) {
      written.push(l);
      continue;
    }
    if (related(l.pred, l.succ)) continue;
    written.push(l);
    const type = l.type ?? 'fs';
    const timing = { ...(l.type ? { type: l.type } : {}), ...(l.lag ? { lag: l.lag } : {}) };
    const intoChildren = type === 'fs' || type === 'ss' ? descendants(l.succ) : [];
    const fromChildren = type === 'fs' || type === 'ff' ? descendants(l.pred) : [];
    for (const d of intoChildren) inherited.push({ pred: l.pred, succ: d, ...timing });
    for (const d of fromChildren) inherited.push({ pred: d, succ: l.succ, ...timing });
    if (type === 'fs') for (const a of fromChildren) for (const b of intoChildren) inherited.push({ pred: a, succ: b, ...timing });
  }
  return [...written, ...inherited.filter((l) => !computed || (computed.has(l.pred) && computed.has(l.succ)))];
}
