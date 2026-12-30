/** Essayer un projet à une autre date (D-1052) : ce qui garde ses dates, ce qui compte comme passé, les dépendances rompues ou réparées (D-1327). */
import { expect, it } from 'vitest';
import type { DependencyEdge } from '../../src/core/contracts/api/portfolio';
import type { Item } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { simpleMethod as def } from '../../src/core/methods/builtin/simple';
import { brokenEdges, shiftProjectItems } from '../../src/core/portfolio/project-shift';

const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const { start, due } = def.objectTypes.find((t) => t.key === 'action')!.roles as { start: string; due: string };
const action = (id: string, state = 'a_faire', more: Partial<Item> = {}): Item => ({ id, ref: id, typeKey: 'action', title: id, state, phase: null, fields: { [start]: '2031-10-13', [due]: '2031-10-17' }, deletedAt: null, ...more }) as unknown as Item;
const essai = (items: Item[], days: number, today = '2031-10-01', calendrier: typeof cal | null = cal) => {
  const { items: out, ...compte } = shiftProjectItems(def, items, days, today, () => calendrier);
  return { ...compte, dates: out.map((i) => `${String(i.fields[start])} ${String(i.fields[due])}`) };
};

it('seul ce qui n’est pas commencé se déplace ; annulé, supprimé, ou jours de travail non lus : rien ne bouge', () => {
  const garde = '2031-10-13 2031-10-17';
  const plusTard = '2031-10-20 2031-10-24';
  expect(essai([action('a'), action('b', 'en_cours'), action('c', 'terminee')], 7)).toEqual({ moved: 1, held: 2, past: 0, unread: 0, dates: [plusTard, garde, garde] });
  expect(essai([action('d', 'annulee'), action('e', 'a_faire', { deletedAt: '2031-09-01T08:00:00.000Z' })], 7)).toEqual({ moved: 0, held: 0, past: 0, unread: 0, dates: [garde, garde] });
  expect(essai([action('a')], 7, '2031-10-01', null)).toMatchObject({ moved: 0, unread: 1, dates: [garde] });
});

it('commencer aujourd’hui n’est pas trop tard ; la veille, si', () => {
  expect([essai([action('a')], 0, '2031-10-13').past, essai([action('a')], 0, '2031-10-14').past]).toEqual([0, 1]);
});

it('dépendances : rompue, réparée, déjà rompue ; celles entre projets d’abord ; un autre conflit ne compte pas', () => {
  const arete = (linkId: string, kind: string | null, crossProject = false) => ({ linkId, crossProject, conflicts: kind ? [{ kind, message: `${linkId} ${kind}` }] : [] }) as unknown as DependencyEdge;
  const avant = [arete('a', null), arete('b', null, true), arete('c', 'upstream_after_start'), arete('d', 'upstream_after_due'), arete('e', null), arete('f', null)];
  const apres = [arete('a', 'upstream_after_start'), arete('b', 'upstream_after_due', true), arete('c', null), arete('d', 'upstream_after_due'), arete('e', 'autre'), arete('f', null)];
  expect(brokenEdges(avant, apres)).toEqual({
    broken: [
      { linkId: 'b', crossProject: true, message: 'b upstream_after_due' },
      { linkId: 'a', crossProject: false, message: 'a upstream_after_start' },
    ],
    mended: 1,
  });
});
