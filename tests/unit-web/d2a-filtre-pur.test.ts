/**
 * D2a, étape 1 (UC-16, UC-10, UC-11 en non-régression) : le filtre du tableau et le rang d'un dépôt quand des cartes sont
 * masquées (`kanban-filter.ts`, fonctions pures). `kanban-order.ts` est repris tel quel.
 */
import { describe, expect, it } from 'vitest';
import { periodOf } from '../../src/core/finance/workload';
import { rankFromIndex } from '../../src/core/domain/rank';
import {
  EMPTY_FILTER,
  applyFilter,
  fullIndex,
  hiddenCardCount,
  inThisWeek,
  isFilterActive,
  matchesFilter,
  peopleIn,
  planFilteredDrop,
  planFilteredKeyMove,
  type FilterEnv,
  type KanbanFilter,
} from '../../src/renderer/features/projects/views/kanban-filter';
import { orderColumn, type Card } from '../../src/renderer/features/projects/views/kanban-order';

// `node:fs` hors du typage du projet web (même astuce que `toast-fermeture.test.ts`).
const nodeFs = 'node:fs';
const readSource = async (relative: string): Promise<string> => ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL(relative, import.meta.url), 'utf8');

interface C extends Card {
  title: string;
}
const card = (n: number, o: Partial<C> = {}): C => ({ id: `id${n}`, ref: `A-${n}`, typeKey: 'action', title: `Carte ${n}`, rank: rankFromIndex(n), ...o });

const env = (o: Partial<FilterEnv> & { labels?: Record<string, string[]>; people?: Record<string, string>; dues?: Record<string, string> } = {}): FilterEnv => ({
  labelIdsOf: (id) => o.labels?.[id] ?? [],
  personOf: (c) => o.people?.[c.id] ?? null,
  dueOf: (c) => o.dues?.[c.id] ?? null,
  late: o.late ?? new Set(),
  today: o.today ?? '2026-10-28',
});
const f = (o: Partial<KanbanFilter>): KanbanFilter => ({ ...EMPTY_FILTER, ...o });

describe('filtre : critères', () => {
  const a = card(1, { title: 'Préparer la réunion', ref: 'A-1' });
  const b = card(2, { title: 'ECRIRE le rapport', ref: 'A-2' });
  it('filtre vide : tout est affiché, et il n’est pas actif', () => {
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(matchesFilter(a, EMPTY_FILTER, env())).toBe(true);
    expect(applyFilter([a, b], EMPTY_FILTER, env())).toEqual([a, b]);
  });
  it('texte : titre ou référence, sans casse et sans accents', () => {
    expect(isFilterActive(f({ text: 'x' }))).toBe(true);
    expect(isFilterActive(f({ text: '   ' }))).toBe(false);
    expect(matchesFilter(a, f({ text: 'REUNION' }), env())).toBe(true);
    expect(matchesFilter(a, f({ text: 'préparer' }), env())).toBe(true);
    expect(matchesFilter(b, f({ text: 'écrire' }), env())).toBe(true);
    expect(matchesFilter(b, f({ text: 'a-2' }), env())).toBe(true);
    expect(matchesFilter(b, f({ text: 'réunion' }), env())).toBe(false);
    expect(matchesFilter(b, f({ text: '  rapport ' }), env())).toBe(true);
  });
  it('étiquettes : au moins une des cases (OU), plus « Sans étiquette »', () => {
    const e = env({ labels: { id1: ['u'], id2: ['c', 'u'], id3: [] } });
    const c3 = card(3);
    expect(matchesFilter(a, f({ labelIds: ['u'] }), e)).toBe(true);
    expect(matchesFilter(a, f({ labelIds: ['c'] }), e)).toBe(false);
    expect(matchesFilter(a, f({ labelIds: ['c', 'u'] }), e)).toBe(true);
    expect(matchesFilter(c3, f({ labelIds: ['u'] }), e)).toBe(false);
    expect(matchesFilter(c3, f({ noLabel: true }), e)).toBe(true);
    expect(matchesFilter(a, f({ noLabel: true }), e)).toBe(false);
    expect(matchesFilter(a, f({ noLabel: true, labelIds: ['u'] }), e)).toBe(true);
    expect(matchesFilter(c3, f({ noLabel: true, labelIds: ['u'] }), e)).toBe(true);
  });
  it('personne : au moins une des cases (OU), plus « Sans responsable » ; un type sans rôle de responsable compte comme sans responsable', () => {
    const e = env({ people: { id1: 'Marie', id2: 'Paul' } });
    const c3 = card(3);
    expect(matchesFilter(a, f({ people: ['Marie'] }), e)).toBe(true);
    expect(matchesFilter(b, f({ people: ['Marie'] }), e)).toBe(false);
    expect(matchesFilter(b, f({ people: ['Marie', 'Paul'] }), e)).toBe(true);
    expect(matchesFilter(c3, f({ people: ['Marie'] }), e)).toBe(false);
    expect(matchesFilter(c3, f({ noPerson: true }), e)).toBe(true);
    expect(matchesFilter(a, f({ noPerson: true }), e)).toBe(false);
    expect(matchesFilter(c3, f({ noPerson: true, people: ['Marie'] }), e)).toBe(true);
  });
  it('personnes présentes sur les cartes : valeurs distinctes, dans l’ordre sans accents ni casse', () => {
    const cards = [card(1), card(2), card(3), card(4)];
    const who: Record<string, string> = { id1: 'paul', id2: 'Émile', id3: 'Paul', id4: '' };
    expect(peopleIn(cards, (c) => who[c.id] ?? null)).toEqual(['Émile', 'Paul', 'paul']);
  });
  it('échéance « En retard » : exactement l’ensemble du noyau passé en paramètre', () => {
    const e = env({ late: new Set(['id1']) });
    expect(matchesFilter(a, f({ overdue: true }), e)).toBe(true);
    expect(matchesFilter(b, f({ overdue: true }), e)).toBe(false);
  });
  it('échéance « Cette semaine » : du lundi au dimanche, quelle que soit l’étape ; sans échéance : masquée', () => {
    // 2026-10-28 est un mercredi : semaine du lundi 26 au dimanche 1er novembre.
    const e = env({ today: '2026-10-28', dues: { id1: '2026-10-26', id2: '2026-11-01', id3: '2026-11-02', id4: '2026-10-25' } });
    expect(matchesFilter(card(1), f({ thisWeek: true }), e)).toBe(true);
    expect(matchesFilter(card(2), f({ thisWeek: true }), e)).toBe(true);
    expect(matchesFilter(card(3), f({ thisWeek: true }), e)).toBe(false);
    expect(matchesFilter(card(4), f({ thisWeek: true }), e)).toBe(false);
    expect(matchesFilter(card(5), f({ thisWeek: true }), e)).toBe(false);
  });
  it('« Cette semaine » : dimanche, lundi, fin de mois, fin d’année', () => {
    expect(inThisWeek('2026-11-01', '2026-11-01')).toBe(true); // dimanche
    expect(inThisWeek('2026-10-26', '2026-11-01')).toBe(true);
    expect(inThisWeek('2026-11-02', '2026-11-01')).toBe(false);
    expect(inThisWeek('2026-11-02', '2026-11-02')).toBe(true); // lundi
    expect(inThisWeek('2026-11-01', '2026-11-02')).toBe(false);
    expect(inThisWeek('2026-03-01', '2026-02-27')).toBe(true); // fin de février (vendredi), dimanche 1er mars
    expect(inThisWeek('2026-03-02', '2026-02-27')).toBe(false);
    expect(inThisWeek('2026-01-01', '2025-12-31')).toBe(true); // fin d'année
    expect(inThisWeek('2026-01-05', '2025-12-31')).toBe(false);
    expect(inThisWeek(null, '2026-10-28')).toBe(false);
  });
  it('« Cette semaine » coïncide avec `periodOf` du noyau sur 400 jours tirés au hasard', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const day = (n: number) => new Date(Date.UTC(2025, 0, 1) + n * 86400000).toISOString().slice(0, 10);
    for (let i = 0; i < 400; i++) {
      const today = day(Math.floor(rnd() * 700));
      const due = day(Math.floor(rnd() * 700));
      const p = periodOf('week', today);
      expect(inThisWeek(due, today), `${today} / ${due}`).toBe(due >= p.start && due <= p.end);
    }
  });
  it('le source n’écrit aucune arithmétique de semaine propre : `periodOf` est importé, rien d’autre', async () => {
    const src = await readSource('../../src/renderer/features/projects/views/kanban-filter.ts');
    expect(src).toMatch(/import \{[^}]*\bperiodOf\b[^}]*\} from '[^']*finance\/workload'/);
    expect(src).not.toMatch(/getDay|setDate|86400000|dayNumber|fromDayNumber|% ?7|new Date\(/);
  });
  it('critères : ET entre eux, OU dans un critère', () => {
    const cards = [card(1), card(2), card(3), card(4)];
    const e = env({ labels: { id1: ['u'], id2: ['c'], id3: ['u'], id4: [] }, people: { id1: 'Marie', id2: 'Marie', id3: 'Paul', id4: 'Marie' } });
    const out = applyFilter(cards, f({ labelIds: ['u', 'c'], people: ['Marie'] }), e);
    expect(out.map((c) => c.id)).toEqual(['id1', 'id2']);
    expect(applyFilter(cards, f({ labelIds: ['u'], people: ['Marie'], text: 'carte 3' }), e)).toEqual([]);
  });
  it('décompte des cartes masquées : colonnes affichées seulement', () => {
    const e = env({ labels: { id1: ['u'], id3: ['u'] } });
    const shownColumns = [{ cards: [card(1), card(2)] }, { cards: [card(3), card(4), card(5)] }];
    expect(hiddenCardCount(shownColumns, f({ labelIds: ['u'] }), e)).toBe(3);
    expect(hiddenCardCount(shownColumns, EMPTY_FILTER, e)).toBe(0);
    // une colonne masquée par un réglage du projet n’est pas dans la liste reçue : ses cartes ne comptent pas
    expect(hiddenCardCount([shownColumns[0]!], f({ labelIds: ['u'] }), e)).toBe(1);
  });
});

describe('rang d’un dépôt avec cartes masquées', () => {
  const col = (n: number): C[] => Array.from({ length: n }, (_, i) => card(i + 1));
  const ids = (cs: readonly Card[]) => cs.map((c) => c.id);
  const shownOf = (full: C[], hidden: string[]) => full.filter((c) => !hidden.includes(c.id));
  const dragged = card(99, { rank: undefined });

  it('index d’insertion parmi les affichées converti en index de la colonne entière : les quatre cas', () => {
    const full = col(8); // 1..8 ; masquées : 2, 3, 4 (entre 1 et 5)
    const shown = shownOf(full, ['id2', 'id3', 'id4']); // 1, 5, 6, 7, 8
    expect(fullIndex(full, shown, dragged.id, 0)).toBe(0); // (2) avant la première affichée : tête de la colonne entière
    expect(fullIndex(full, shown, dragged.id, 1)).toBe(1); // (4) juste après la 1, avant les masquées
    expect(fullIndex(full, shown, dragged.id, 2)).toBe(5); // après la 5
    expect(fullIndex(full, shown, dragged.id, 5)).toBe(8); // (3) après la dernière affichée : bas de la colonne entière
  });
  it('(3) la dernière affichée n’est pas la dernière de la colonne : le bas de la colonne entière', () => {
    const full = col(5);
    const shown = shownOf(full, ['id4', 'id5']);
    expect(fullIndex(full, shown, dragged.id, shown.length)).toBe(5);
  });
  it('(1) toutes les cartes masquées : en bas de la colonne entière ; colonne réellement vide : aucun rang', () => {
    const full = col(3);
    expect(fullIndex(full, [], dragged.id, 0)).toBe(3);
    const plan = planFilteredDrop(full, [], dragged, 0);
    expect(plan.rank).not.toBeNull();
    expect(plan.rank! > full[2]!.rank!).toBe(true);
    expect(plan.position).toBe(1);
    expect(plan.total).toBe(1);
    expect(fullIndex([], [], dragged.id, 0)).toBe(0);
    expect(planFilteredDrop([], [], dragged, 0).rank).toBeNull();
  });
  it('rang strictement entre les deux voisines de la colonne entière', () => {
    const full = col(4);
    const shown = shownOf(full, ['id2', 'id3']); // 1, 4
    const plan = planFilteredDrop(full, shown, dragged, 1); // entre 1 et 4 : juste après 1
    expect(plan.rank! > full[0]!.rank!).toBe(true);
    expect(plan.rank! < full[1]!.rank!).toBe(true);
    expect(plan.position).toBe(2);
    expect(plan.total).toBe(3);
  });
  it('cartes sans rang et voisines de rang égal : la règle de D1A s’applique sur la colonne entière', () => {
    const noRank = [card(1), card(2, { rank: undefined }), card(3, { rank: undefined })];
    const plan = planFilteredDrop(noRank, [noRank[0]!, noRank[2]!], dragged, 1);
    expect(plan.rank).not.toBeNull();
    expect(plan.rank! > noRank[0]!.rank!).toBe(true);
    const equal = [card(1, { rank: 'M' }), card(2, { rank: 'M' }), card(3, { rank: 'Z' })];
    const p2 = planFilteredDrop(equal, equal, dragged, 1);
    expect(p2.rank! > 'M' && p2.rank! < 'Z').toBe(true);
  });
  it('« à sa place » : jugé sur la position parmi les affichées, aucune écriture', () => {
    const full = col(5);
    const shown = shownOf(full, ['id2', 'id3']); // 1, 4, 5
    const d = full[3]!; // id4 est la deuxième affichée
    expect(planFilteredDrop(full, shown, d, 1).noop).toBe(true); // reste à la deuxième place affichée
    expect(planFilteredDrop(full, shown, d, 0).noop).toBe(false);
    expect(planFilteredDrop(full, shown, d, 2).noop).toBe(false);
  });
  it('Alt + ↑ / ↓ : monter ou descendre d’une place parmi les affichées (les masquées sont enjambées), butées sur les affichées', () => {
    const full = col(5);
    const shown = shownOf(full, ['id2', 'id3']); // 1, 4, 5
    const columns = [{ key: 'c', cards: full, shown }];
    const up = planFilteredKeyMove(columns, 'id4', 'up');
    expect(up).toMatchObject({ kind: 'reorder', position: 1, total: 3 });
    if (up?.kind === 'reorder') expect(up.rank < full[0]!.rank!).toBe(true);
    const down = planFilteredKeyMove(columns, 'id4', 'down');
    expect(down).toMatchObject({ kind: 'reorder', position: 3, total: 3 });
    if (down?.kind === 'reorder') expect(down.rank > full[4]!.rank!).toBe(true);
    expect(planFilteredKeyMove(columns, 'id1', 'up')).toEqual({ kind: 'edge', edge: 'first' });
    expect(planFilteredKeyMove(columns, 'id5', 'down')).toEqual({ kind: 'edge', edge: 'last' });
    expect(planFilteredKeyMove(columns, 'inconnue', 'up')).toBeNull();
  });
  it('Alt + ← / → : colonne affichée voisine, en bas de la colonne entière ; annonces sur les affichées', () => {
    const left = col(2);
    const right = [card(11), card(12), card(13), card(14)];
    const rightShown = right.filter((c) => c.id === 'id11' || c.id === 'id12');
    const columns = [
      { key: 'g', cards: left, shown: left },
      { key: 'd', cards: right, shown: rightShown },
    ];
    const m = planFilteredKeyMove(columns, 'id1', 'right');
    expect(m).toMatchObject({ kind: 'transition', to: 'd', position: 3, total: 3 });
    if (m?.kind === 'transition') expect(m.rank! > right[3]!.rank!).toBe(true);
    expect(planFilteredKeyMove(columns, 'id11', 'left')).toMatchObject({ kind: 'transition', to: 'g' });
    expect(planFilteredKeyMove(columns, 'id1', 'left')).toEqual({ kind: 'edge', edge: 'left' });
    expect(planFilteredKeyMove(columns, 'id11', 'right')).toEqual({ kind: 'edge', edge: 'right' });
  });
  it('sans filtre : mêmes plans que `planDrop` de D1A (non-régression)', async () => {
    const { planDrop } = await import('../../src/renderer/features/projects/views/kanban-order');
    const full = col(6);
    for (let i = 0; i <= 5; i++) {
      const a = planDrop(full, full[2]!, i);
      const b = planFilteredDrop(full, full, full[2]!, i);
      expect(b).toEqual(a);
    }
    const d = card(40, { rank: undefined });
    for (let i = 0; i <= 6; i++) expect(planFilteredDrop(full, full, d, i)).toEqual(planDrop(full, d, i));
  });

  it('propriété : 500 dépôts avec un filtre aléatoire, mêmes effets que sans filtre une fois le filtre effacé', () => {
    let seed = 20261028;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = (n: number) => Math.floor(rnd() * n);
    for (let t = 0; t < 500; t++) {
      const n = 1 + pick(10);
      // rangs écartés au hasard, quelques cartes sans rang
      // Rangs distincts, écartés au hasard. Des cartes sans rang ou de rang égal limitent déjà la précision de D1A (« on ne se
      // place jamais entre elles ») : elles sont essayées plus haut, ici on prouve la position exacte.
      let at = 0;
      const full = Array.from({ length: n }, (_, i) => card(i + 1, { rank: rankFromIndex((at += 1 + pick(3))) }));
      const sortedFull = orderColumn(full);
      const hiddenSet = new Set(sortedFull.filter(() => rnd() < 0.5).map((c) => c.id));
      const fromColumn = n > 0 && rnd() < 0.5;
      const d: C = fromColumn ? sortedFull[pick(n)]! : card(100 + t, { rank: rnd() < 0.5 ? undefined : rankFromIndex(1 + pick(5)) });
      if (fromColumn) hiddenSet.delete(d.id); // une carte qu'on glisse est affichée
      const shown = sortedFull.filter((c) => !hiddenSet.has(c.id));
      const othersShown = shown.filter((c) => c.id !== d.id);
      const index = pick(othersShown.length + 1);
      const plan = planFilteredDrop(sortedFull, shown, d, index);
      // ordre après avoir effacé le filtre
      const moved: C = plan.rank === null ? d : { ...d, rank: plan.rank };
      const after = orderColumn([...sortedFull.filter((c) => c.id !== d.id), moved]);
      // (1) les autres cartes gardent leur ordre relatif, masquées comprises
      expect(ids(after.filter((c) => c.id !== d.id))).toEqual(ids(sortedFull.filter((c) => c.id !== d.id)));
      if (plan.rank !== null) {
        // (2) parmi les affichées, la carte est exactement à la place visée
        const visible = after.filter((c) => c.id === d.id || !hiddenSet.has(c.id));
        expect(visible.findIndex((c) => c.id === d.id), `essai ${t}`).toBe(index);
        expect(plan.position).toBe(index + 1);
        expect(plan.total).toBe(othersShown.length + 1);
      }
    }
  });

  it('cartes sans rang ou de rang égal : les autres cartes gardent toujours leur ordre relatif', () => {
    let seed = 99;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = (n: number) => Math.floor(rnd() * n);
    for (let t = 0; t < 300; t++) {
      const n = 1 + pick(8);
      const full = orderColumn(Array.from({ length: n }, (_, i) => card(i + 1, { rank: rnd() < 0.3 ? undefined : rankFromIndex(1 + pick(3)) })));
      const hidden = new Set(full.filter(() => rnd() < 0.5).map((c) => c.id));
      const shown = full.filter((c) => !hidden.has(c.id));
      const d = card(500 + t, { rank: rnd() < 0.5 ? undefined : rankFromIndex(1 + pick(3)) });
      const plan = planFilteredDrop(full, shown, d, pick(shown.length + 1));
      const after = orderColumn([...full, plan.rank === null ? d : { ...d, rank: plan.rank }]);
      expect(after.filter((c) => c.id !== d.id).map((c) => c.id)).toEqual(full.map((c) => c.id));
    }
  });
});
