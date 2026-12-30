/** Ranger par groupe sans recopier (D-1329) : même résultat, et un seul très grand groupe ne coûte pas plus cher par élément. */
import { expect, it } from 'vitest';
import { pushTo } from '../../src/core/domain/grouping';
import { inOrder } from '../../src/core/project-templates/edit';
import type { ProjectTemplateContent } from '../../src/core/project-templates/model';

it('garde l’ordre d’arrivée dans chaque groupe, et chaque groupe à sa place', () => {
  const groups = new Map<string, number[]>();
  for (const n of [5, 2, 8, 1, 4]) pushTo(groups, n % 2 ? 'impair' : 'pair', n);
  expect([...groups]).toEqual([
    ['impair', [5, 1]],
    ['pair', [2, 8, 4]],
  ]);
});

it('la liste rangée est celle du groupe : rien n’est recopié', () => {
  const groups = new Map<string, number[]>();
  pushTo(groups, 'a', 0);
  const list = groups.get('a');
  for (let i = 1; i < 1_000; i += 1) pushTo(groups, 'a', i);
  expect(groups.get('a')).toBe(list);
  expect(list).toHaveLength(1_000);
});

it('un modèle se lit dans l’ordre, chacun suivi de ce qui est rangé dedans', () => {
  const items = [{ key: 'a' }, { key: 'b', parent: 'a' }, { key: 'c' }, { key: 'd', parent: 'a' }, { key: 'e', parent: 'b' }];
  expect(inOrder({ items } as unknown as ProjectTemplateContent).map((i) => i.key)).toEqual(['a', 'b', 'e', 'd', 'c']);
});
