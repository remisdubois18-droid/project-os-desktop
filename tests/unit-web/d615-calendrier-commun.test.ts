/**
 * D-615 — calendrier commun : file des gestes de date, première tranche au retour d'une fiche, et pastille d'un élément resté sans ligne
 * quand plus de trois éléments de plusieurs jours se croisent (même grille que le calendrier d'un projet).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { sliceWith } from '../../src/renderer/components/slices';
import { withGesture } from '../../src/renderer/features/all-tasks/AllTasksCalendar';
import { CalendarGrid, placeEntry, type CalendarGridProps } from '../../src/renderer/features/projects/views/CalendarGrid';

const none = { projects: [], queue: [] };
const key = (itemId: string, days: number, projectId = 'site') => ({ projectId, itemId, to: null, days, byKeyboard: true });
const drop = (itemId: string, to: string, projectId = 'site') => ({ projectId, itemId, to, days: 0, byKeyboard: false });

describe('Gestes en attente des jours et des liens d’un projet', () => {
  it('au clavier, les pas sur un même élément s’ajoutent', () => {
    expect(withGesture(withGesture(none, key('a', 1)), key('a', 7)).queue).toEqual([key('a', 8)]);
  });
  it('à la souris, le dernier jour visé gagne ; un pas au clavier part de ce jour', () => {
    const twice = withGesture(withGesture(none, drop('a', '2026-12-29')), drop('a', '2026-12-29'));
    expect(twice.queue).toEqual([drop('a', '2026-12-29')]);
    expect(withGesture(twice, key('a', 1)).queue).toEqual([{ ...drop('a', '2026-12-29'), days: 1, byKeyboard: true }]);
  });
  it('deux éléments, même de deux projets, gardent chacun leur geste, dans l’ordre', () => {
    const both = withGesture(withGesture(none, key('a', 1)), key('b', 1, 'paie'));
    expect(both).toEqual({ projects: ['paie', 'site'], queue: [key('a', 1), key('b', 1, 'paie')] });
  });
  it('garde deux projets, et un troisième tant que son geste attend', () => {
    const three = [key('a', 1), key('b', 1, 'paie'), key('c', 1, 'supp')].reduce(withGesture, none);
    expect(three.projects).toEqual(['supp', 'paie', 'site']);
    expect(withGesture({ ...three, queue: [] }, key('d', 1, 'idees')).projects).toEqual(['idees', 'supp']);
  });
});

describe('Première tranche', () => {
  it('va jusqu’à l’élément dont la fiche se referme', () => {
    expect([-1, 0, 39, 40, 95].map((i) => sliceWith(i, 40))).toEqual([40, 40, 40, 80, 120]);
  });
});

describe('Quatre éléments de plusieurs jours la même semaine', () => {
  const item = (n: number, debut: string, echeance: string) => ({ id: `i${n}`, projectId: 'p', typeKey: 'action', ref: `A-${n}`, title: `Tâche ${n}`, state: 'a_faire', deletedAt: null, fields: { debut, echeance } }) as unknown as Item;
  const items = [item(1, '2026-12-07', '2026-12-11'), item(2, '2026-12-07', '2026-12-11'), item(3, '2026-12-07', '2026-12-11'), item(4, '2026-12-08', '2026-12-10')];
  const props: CalendarGridProps = {
    mode: 'month', anchor: '2026-12-10', today: '2026-12-01', entries: items.map((i) => placeEntry(simpleMethod, i)!), defOf: () => simpleMethod, late: new Set(), blocked: new Map(), markOf: () => undefined,
    move: { cellProps: () => ({ onDragOver: () => {}, onDragLeave: () => {}, onDrop: () => {} }), chipProps: () => ({ draggable: false, onDragStart: () => {}, onDragEnd: () => {}, onKeyDown: () => {} }) },
    onOpen: () => {}, onMore: () => {},
  };
  const html = renderToStaticMarkup(createElement(CalendarGrid, props));
  const chip = (id: string) => new RegExp(`<li data-item-ref="[^"]*" data-item-id="${id}"( class="is-lane is-lane-end")?>`).exec(html);

  it('les trois premiers ont une barre ; le quatrième, sans barre, garde son titre sur sa pastille', () => {
    for (const id of ['i1', 'i2', 'i3']) expect(chip(id)?.[1], id).toBeDefined();
    expect(chip('i4')).not.toBeNull();
    expect(chip('i4')![1]).toBeUndefined();
  });
});
