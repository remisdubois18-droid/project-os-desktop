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
 * - lien qui **part** d'un parent par son début (« début → début », « début → fin »), quand les dates sont données (`startOf`, D-1238) : le même lien
 *   depuis la sous-tâche qui commence la première, puisqu'elle seule fixe ce début ; à égalité, chacune, sauf celle qui attend déjà ce lien (boucle).
 * Un lien « fin → fin » ou « début → fin » vers un parent reste posé sur le parent seul (sa barre, calculée par `wbs-rollup.ts`, est le début le plus
 * tôt et la fin la plus tardive de ses sous-tâches). Un lien entre une tâche et l'une de ses sous-tâches (refusé par
 * Microsoft Project) est retiré, de même qu'un lien posé sur une tâche hors du calcul (annulée). Un lien hérité est marqué `inherited` : le calcul
 * l'applique **en plus** d'un lien écrit entre les deux mêmes tâches (les deux contraintes tiennent, comme dans Microsoft Project) ; la vue ne le liste
 * pas parmi les retards (le lien écrit sur le parent l'est).
 */
import type { CriticalPathLink } from './critical-path';
import { halvesOver, type DayHalves, type HalvedSpan } from './day-halves';

/**
 * `parentOf` : parent de chaque tâche (toutes, annulées comprises, pour suivre la chaîne) ; `computed` : tâches calculées (un lien hérité n'est ajouté
 * qu'entre deux d'entre elles ; absent : toutes) ; `startOf` : début de chaque tâche, pour les marges seulement (absent : un lien qui part du début d'un
 * parent reste sur lui).
 */
export function withParentLinks(
  parentOf: ReadonlyMap<string, string | null>,
  links: readonly CriticalPathLink[],
  computed?: ReadonlySet<string>,
  startOf?: (id: string) => string | null,
): CriticalPathLink[] {
  const children = new Map<string, string[]>();
  for (const [id, p] of parentOf) if (p !== null && p !== id) (children.get(p) ?? children.set(p, []).get(p)!).push(id);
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

  /** Sous-tâches sans enfant qui commencent le jour où commence le parent. */
  const firstBelow = (id: string, startOf: (id: string) => string | null): string[] => {
    const dated = descendants(id).flatMap((x) => {
      const start = children.has(x) || (computed && !computed.has(x)) ? null : startOf(x);
      return start === null ? [] : [{ x, start }];
    });
    const first = dated.reduce<string | null>((m, d) => (m === null || d.start < m ? d.start : m), null);
    return dated.filter((d) => d.start === first).map((d) => d.x);
  };

  const written: CriticalPathLink[] = [];
  const inherited: CriticalPathLink[] = [];
  /** Liens tirés du début d'un parent, donc de ses dates : jamais au prix d'une boucle que les liens écrits n'ont pas. */
  const dated: CriticalPathLink[] = [];
  for (const l of links) {
    if (l.external) {
      written.push(l);
      continue;
    }
    if (related(l.pred, l.succ)) continue;
    written.push(l);
    // Lien posé sur une tâche hors du calcul (annulée) : comme une tâche inactive de Microsoft Project, il ne vaut pour personne.
    if (computed && (!computed.has(l.pred) || !computed.has(l.succ))) continue;
    const type = l.type ?? 'fs';
    const timing = { ...(l.type ? { type: l.type } : {}), ...(l.lag ? { lag: l.lag } : {}) };
    const intoChildren = type === 'fs' || type === 'ss' ? descendants(l.succ) : [];
    const byEnd = type === 'fs' || type === 'ff';
    const fromChildren = byEnd ? descendants(l.pred) : startOf ? firstBelow(l.pred, startOf) : [];
    const out = byEnd ? inherited : dated;
    for (const d of intoChildren) inherited.push({ pred: l.pred, succ: d, ...timing, inherited: true });
    for (const d of fromChildren) out.push({ pred: d, succ: l.succ, ...timing, inherited: true });
    if (type === 'fs' || type === 'ss') for (const a of fromChildren) for (const b of intoChildren) out.push({ pred: a, succ: b, ...timing, inherited: true });
  }
  const both = (l: CriticalPathLink): boolean => !computed || (computed.has(l.pred) && computed.has(l.succ));
  const all = [...written, ...inherited.filter(both)];
  if (dated.length === 0) return all;
  const next = new Map<string, string[]>();
  const follow = (l: CriticalPathLink) => (next.get(l.pred) ?? next.set(l.pred, []).get(l.pred)!).push(l.succ);
  for (const l of all) if (!l.external) follow(l);
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set([from]);
    for (const stack = [from]; stack.length > 0; ) {
      const x = stack.pop()!;
      if (x === to) return true;
      for (const y of next.get(x) ?? []) {
        if (seen.has(y)) continue;
        seen.add(y);
        stack.push(y);
      }
    }
    return false;
  };
  for (const l of dated) {
    if (!both(l) || reaches(l.succ, l.pred)) continue;
    all.push(l);
    follow(l);
  }
  return all;
}

/**
 * Liens à suivre quand un geste repousse les suivantes : ceux du recalcul (`withParentLinks`). Un lien qui arrive sur le début d'un parent est porté par
 * ses sous-éléments : ce sont eux qui bougent, jamais ses dates propres. Un lien qui arrive sur sa fin reste, pour dire s'il n'est pas tenu. `bars` : les
 * sous-éléments sans enfant de chaque parent, dont sa barre suit les dates. `withBelow` : un élément et tous ses descendants.
 */
export function shiftTree(
  parentOf: ReadonlyMap<string, string | null>,
  links: readonly CriticalPathLink[],
  computed: ReadonlySet<string>,
): { links: CriticalPathLink[]; bars: ReadonlyMap<string, readonly string[]>; withBelow: (id: string) => ReadonlySet<string> } {
  const parents = new Set([...parentOf].flatMap(([id, p]) => (p !== null && p !== id && parentOf.has(p) ? [p] : [])));
  const known = new Map([...parentOf].map(([id, p]) => [id, p !== null && parentOf.has(p) ? p : null]));
  const withBelow = (id: string): ReadonlySet<string> => {
    const out = new Set([id]);
    for (let size = 0; size !== out.size; ) {
      size = out.size;
      for (const [x, p] of known) if (p !== null && out.has(p)) out.add(x);
    }
    return out;
  };
  const bars = new Map<string, string[]>([...parents].filter((p) => computed.has(p)).map((p) => [p, []]));
  for (const id of known.keys()) {
    if (parents.has(id) || !computed.has(id)) continue;
    const seen = new Set([id]);
    for (let p = known.get(id) ?? null; p !== null && !seen.has(p); p = known.get(p) ?? null) {
      seen.add(p);
      bars.get(p)?.push(id);
    }
  }
  if (parents.size === 0) return { links: [...links], bars, withBelow };
  return { links: withParentLinks(known, links, computed).filter((l) => !parents.has(l.succ) || (!l.inherited && (l.type === 'ff' || l.type === 'sf'))), bars, withBelow };
}

/** Période d'un parent : du premier début à la dernière fin de ses sous-éléments datés (`bars` de `shiftTree`) ; `null` : aucun, ou pas un parent. */
export function barSpan(below: readonly string[] | undefined, spanOf: (id: string) => HalvedSpan | null | undefined): { start: string; end: string; halves?: DayHalves } | null {
  const spans = (below ?? []).flatMap((id) => spanOf(id) ?? []);
  const first = spans[0];
  if (!first) return null;
  const bar = { start: spans.reduce((m, s) => (s.start < m ? s.start : m), first.start), end: spans.reduce((m, s) => (s.end > m ? s.end : m), first.end) };
  const halves = halvesOver(spans, bar);
  return halves ? { ...bar, halves } : bar;
}
