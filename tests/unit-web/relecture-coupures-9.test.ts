/**
 * coupures-9 et plannv-2 (relecture d'ensemble) — tableau du Gantt : une valeur en cours de frappe était perdue sans un mot quand on faisait défiler, car
 * sa ligne n'était plus dessinée et le champ disparaissait avec elle. La vraie `PlanTable` défile ici avec son diagramme, dans un petit document.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { gestures, installPetitDocument, PetitEvent, settle, type PetitElement } from '../helpers/petit-dom';
import type { PlanTableProps, PlanTableRow } from '../../src/renderer/features/projects/views/PlanTable';

const doc = installPetitDocument();
const { createRoot } = await import('react-dom/client');
const { PlanTable, ROW_PX } = await import('../../src/renderer/features/projects/views/PlanTable');

const rows = Array.from({ length: 60 }, (_, i): PlanTableRow => ({
  id: `t${i + 1}`, ref: `A-${i + 1}`, title: `Tâche ${i + 1}`, level: 1, fixed: false, phase: false, parent: false, milestone: false, cancelled: false, done: false,
  start: '2027-02-01', end: '2027-02-03', days: 3, percent: 0, person: null, personEditable: false, blocked: null, late: false, alert: null,
}));
const person = gestures(doc);
let root: ReturnType<typeof createRoot>;
let scroller: PetitElement;
let asked: [string, string, string][];

/** Molette : le diagramme défile, et le tableau avec lui. */
const scrollTo = async (row: number) => {
  scroller.scrollTop = row * ROW_PX;
  scroller.dispatchEvent(new PetitEvent('scroll'));
  await settle();
};
const drawn = (n: number) => doc.body.querySelector(`tr[data-plan-row="t${n}"]`) !== null;
const button = (start: string) => doc.body.querySelectorAll('button').find((b) => (b.getAttribute('aria-label') ?? '').startsWith(start))!;

beforeEach(async () => {
  const area = doc.createElement('div');
  scroller = doc.createElement('div');
  scroller.setAttribute('class', 'wx-gantt');
  scroller.clientHeight = 10 * ROW_PX;
  area.appendChild(scroller);
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  asked = [];
  const ask = (what: string) => (id: string, value: string) => void asked.push([what, id, value]);
  root = createRoot(host as unknown as Element);
  root.render(createElement(PlanTable, { rows, busy: false, width: 760, onWidth: () => undefined, chart: { current: area }, chartKey: 'clair', corner: null, onOpen: () => undefined, onFold: () => undefined, onStart: ask('début'), onEnd: ask('fin'), onDuration: ask('durée'), onPercent: ask('avancement'), onPerson: () => undefined } as unknown as PlanTableProps));
  await settle();
});
afterEach(async () => {
  root.unmount();
  await settle();
  doc.body.textContent = '';
});

it.each([
  ['Fin de A-3', '2027-02-09', ['fin', 't3', '2027-02-09']],
  ['Durée de A-2', '9', ['durée', 't2', '9']],
])('« %s » tapée puis molette jusqu’en bas : le champ garde la frappe, et Entrée l’enregistre au retour', async (cell, typed, written) => {
  await person.click(button(cell));
  await person.type(typed);
  await scrollTo(45);
  expect([drawn(8), drawn(50)]).toEqual([false, true]);
  await scrollTo(0);
  expect([doc.activeElement.tagName, (doc.activeElement as unknown as { value: string }).value]).toEqual(['INPUT', typed]);
  await person.key('Enter');
  expect(asked).toEqual([written]);
});

it('molette, puis un clic ailleurs sans revenir : la frappe est enregistrée, comme partout dans le tableau', async () => {
  await person.click(button('Fin de A-3'));
  await person.type('2027-02-09');
  await scrollTo(45);
  await person.click(button('Fin de A-50'));
  expect(asked).toEqual([['fin', 't3', '2027-02-09']]);
});
