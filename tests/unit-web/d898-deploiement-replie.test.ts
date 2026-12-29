/** D-898 : « Déploiement » n'affiche au départ qu'une tranche de lignes pour tout l'écran ; les vagues finies sont repliées. */
import { expect, it } from 'vitest';
import type { RolloutGroup } from '../../src/core/rollout/compute';
import { foldedAtStart, receivingGroup } from '../../src/renderer/features/rollout/RolloutTab';

const group = (key: string, lines: number, category: string | null = null) => ({ key, rows: Array.from({ length: lines }), wave: category && { category } }) as unknown as RolloutGroup;
const folded = (groups: RolloutGroup[], filtered = false) => [...foldedAtStart(groups, filtered)];

it('les premiers groupes s’ouvrent jusqu’à 200 lignes, les suivants restent repliés, même courts ; un groupe vide reste ouvert', () => {
  expect(folded([group('a', 120), group('b', 80), group('c', 1), group('d', 0)])).toEqual(['c']);
  expect(folded([group('a', 50), group('b', 160), group('c', 5)])).toEqual(['b', 'c']);
});
it('le premier groupe non fini s’ouvre toujours, même très long', () => {
  expect(folded([group('a', 900), group('b', 3)])).toEqual(['b']);
  expect(folded([group('vide', 0), group('a', 900)])).toEqual([]);
});
it('une vague finie ou annulée est repliée et ne compte pas ; un filtre la traite comme une autre', () => {
  const waves = [group('finie', 190, 'done'), group('annulée', 20, 'cancelled'), group('ouverte', 150, 'doing')];
  expect(folded(waves)).toEqual(['finie', 'annulée']);
  expect(folded(waves, true)).toEqual(['annulée', 'ouverte']);
});
it('un groupe qui reçoit des lignes est désigné ; une étape notée, un retrait ou un import dans plusieurs groupes n’en désignent aucun', () => {
  const before = new Map([['1', 'a'], ['2', 'a'], ['3', 'b']]);
  expect(receivingGroup(before, new Map([...before, ['4', 'c'], ['5', 'c']]))).toBe('c');
  expect(receivingGroup(before, new Map([...before, ['1', 'b']]))).toBe('b');
  expect(receivingGroup(before, new Map(before))).toBeNull();
  expect(receivingGroup(before, new Map([['1', 'a']]))).toBeNull();
  expect(receivingGroup(before, new Map([...before, ['4', 'a'], ['5', 'c']]))).toBeNull();
});
