/**
 * planning-18 (relecture d'ensemble) — le report d'une demande approuvée au planning faisait dépasser une date imposée ou une date limite sans le dire,
 * ni dans l'aperçu ni à la fin. Vrais calculs, vraie section pilotée dans un petit document ; l'application est un faux pont qui répond aux appels.
 * Jours de l'équipe du lundi au vendredi ; dates comptées à la main (février 2027 : 1 lundi, 5 vendredi, 8 lundi).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChangeRow } from '../../src/core/changes/impacts';
import type { Item, Link } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { phasesMethod } from '../../src/core/methods/builtin';
import { installPetitDocument, gestures, settle } from '../helpers/petit-dom';

const doc = installPetitDocument();
const TEAM = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }), origin: 'team' as never };
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({ ...(await orig<object>()), loadTeamCalendar: async () => TEAM }));
vi.mock('../../src/renderer/features/projects/views/use-automations', async (orig) => ({ ...(await orig<object>()), loadDueDays: async () => () => ({ ok: false }) }));

const S = await import('../../src/renderer/features/changes/ReportSection');
const R = await import('../../src/renderer/features/changes/report');
const { limitWarnings } = await import('../../src/renderer/features/projects/scheduling-text');
const { createRoot } = await import('react-dom/client');

const item = (n: number, debut: string, echeance: string, more: Partial<Item> = {}): Item =>
  ({ id: `a${n}`, projectId: 'p', ref: `A-${n}`, title: `Tâche ${n}`, typeKey: 'action', state: 'a_faire', fields: { debut, echeance }, rev: 1, deletedAt: null, ...more }) as unknown as Item;
const link = (id: string, fromId: string, toId: string, kind: string) => ({ id, projectId: 'p', fromId, toId, kind, createdAt: '', createdBy: '' }) as Link;
const change = (n: number, value: number) => ({ id: `c${n}`, ref: `C-${n}`, title: `Demande ${n}`, typeKey: 'changement', state: 'approuvee', status: 'approved', delay: { kind: 'value', value }, cost: { kind: 'unset' } }) as unknown as ChangeRow;
const affects = (n: number, ...ids: number[]) => ids.map((i) => link(`f${n}${i}`, `c${n}`, `a${i}`, 'changes.affects'));
const data = (items: Item[], dependencies: Link[] = []) => ({ def: phasesMethod, items, dependencies, team: TEAM, dueDays: undefined });
/** Phrases « Attention » de l'aperçu d'un report de deux jours de travail. */
const warned = (items: Item[], concerned: number[], dependencies: Link[] = []) => S.buildPreview(data(items, dependencies), change(1, 2), affects(1, ...concerned)).broken.map((b) => b.text);

describe('ce que les nouvelles dates dépassent', () => {
  it('date imposée : la même phrase que le Gantt ; tenue, rien', () => {
    const held = (constraintType: 'mfo' | 'fnlt' | 'snlt' | 'snet', constraintDate: string) => warned([item(1, '2027-02-01', '2027-02-03', { constraintType, constraintDate })], [1]);
    expect(held('mfo', '2027-02-03')).toEqual(['Attention : A-1 ne tient plus sa contrainte (Finir exactement le 03/02/2027).']);
    expect(held('fnlt', '2027-02-04')).toEqual(['Attention : A-1 ne tient plus sa contrainte (Finir au plus tard le 04/02/2027).']);
    expect(held('snlt', '2027-02-02')).toEqual(['Attention : A-1 ne tient plus sa contrainte (Commencer au plus tard le 02/02/2027).']);
    expect(held('fnlt', '2027-02-05')).toEqual([]);
    expect(held('snet', '2027-02-01')).toEqual([]);
  });

  it('« exactement » un jour chômé : la date tenue est le jour de travail d’avant, comme au recalcul', () => {
    // Finir exactement le samedi 6 : tenue au vendredi 5.
    expect(warned([item(1, '2027-02-01', '2027-02-03', { constraintType: 'mfo', constraintDate: '2027-02-06' })], [1])).toEqual([]);
  });

  it('date limite, et les deux à la fois', () => {
    const past = 'Attention : A-1 dépasse sa date limite (03/02/2027).';
    expect(warned([item(1, '2027-02-01', '2027-02-03', { deadline: '2027-02-03' })], [1])).toEqual([past]);
    expect(warned([item(1, '2027-02-01', '2027-02-03', { deadline: '2027-02-05' })], [1])).toEqual([]);
    expect(warned([item(1, '2027-02-01', '2027-02-03', { deadline: '2027-02-03', constraintType: 'fnlt', constraintDate: '2027-02-04' })], [1])).toEqual([
      'Attention : A-1 ne tient plus sa contrainte (Finir au plus tard le 04/02/2027).',
      past,
    ]);
  });

  it('un successeur repoussé qui dépasse sa date limite ; un successeur qui ne bouge pas, rien', () => {
    const items = [item(1, '2027-02-01', '2027-02-03'), item(2, '2027-02-04', '2027-02-05', { deadline: '2027-02-05' }), item(3, '2027-02-15', '2027-02-16', { deadline: '2027-02-10' })];
    expect(warned(items, [1], [link('d1', 'a2', 'a1', 'depends_on'), link('d2', 'a3', 'a2', 'depends_on')])).toEqual(['Attention : A-2 dépasse sa date limite (05/02/2027).']);
  });

  it('un parent, dont la barre suit ses sous-éléments, dépasse sa date limite ; sa contrainte n’agit plus, un parent terminé se tait', () => {
    const parent = (more: Partial<Item>) => [item(1, '2027-02-01', '2027-02-02', { deadline: '2027-02-04', constraintType: 'mfo', constraintDate: '2027-02-02', ...more }), item(2, '2027-02-01', '2027-02-03', { parentId: 'a1' })];
    expect(warned(parent({}), [2])).toEqual(['Attention : A-1 dépasse sa date limite (04/02/2027).']);
    expect(warned(parent({ state: 'terminee' }), [2])).toEqual([]);
  });

  it('jalon : sa date', () => {
    const ms = item(1, '', '', { typeKey: 'mise_en_production', fields: { debut: '2027-02-03' }, deadline: '2027-02-03' });
    expect(warned([ms], [1])).toEqual(['Attention : A-1 dépasse sa date limite (03/02/2027).']);
  });

  it('une seule règle, celle du Gantt : `limitWarnings`', () => {
    const s = { constraint: { type: 'fnlt' as const, date: '2027-02-03' }, deadline: '2027-02-03' };
    expect(limitWarnings('A-1', s, { start: '2027-02-01', end: '2027-02-03' }, TEAM.calendar)).toEqual([]);
    expect(limitWarnings('A-1', s, { start: '2027-02-01', end: '2027-02-04' }, null)).toHaveLength(2);
  });
});

describe('à l’écran', () => {
  const items = [item(1, '2027-02-01', '2027-02-03', { constraintType: 'mfo', constraintDate: '2027-02-03' }), item(2, '2027-02-04', '2027-02-05', { parentId: 'a3', deadline: '2027-02-05' }), item(3, '2027-02-04', '2027-02-05', { deadline: '2027-02-05' })];
  const dependencies = [link('d1', 'a2', 'a1', 'depends_on')];
  const [first, second, parent] = ['Attention : A-1 ne tient plus sa contrainte (Finir exactement le 03/02/2027).', 'Attention : A-2 dépasse sa date limite (05/02/2027).', 'Attention : A-3 dépasse sa date limite (05/02/2027).'];
  let root: ReturnType<typeof createRoot> | undefined;
  afterEach(() => root?.unmount());

  it('aperçu : la phrase est sur la ligne de l’élément, celle d’un parent sous le tableau ; confirmé, le message les répète', async () => {
    const saved = new Map(items.map((i) => [i.id, i]));
    const answer = (method: string, params: { id?: string; fields?: Record<string, unknown>; kind?: string }): unknown => {
      if (method === 'links.list') return params.kind === 'depends_on' ? dependencies : [];
      if (method === 'batch.begin') return { id: 'lot' };
      if (method === 'items.update') return { ...saved.get(params.id!)!, fields: params.fields, rev: 2 };
      return { id: 'trace' };
    };
    Object.assign(globalThis, { projectOs: { invoke: async (method: string, params: never) => ({ ok: true, data: answer(method, params) }), on: () => () => undefined } });
    const ctx = { project: { id: 'p', name: 'Atelier', status: 'active', fields: {} }, method: { definition: phasesMethod }, items, openItem: () => undefined } as never;
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    root = createRoot(host as unknown as Element);
    root.render(createElement(S.ReportSection, { ctx, rows: [change(1, 2)], affects: affects(1, 1) }));
    for (let i = 0; i < 6; i++) await settle();
    const press = async (label: string) => {
      const button = doc.body.querySelectorAll('button').find((b) => b.textContent === label)!;
      await gestures(doc).click(button);
      for (let i = 0; i < 12; i++) await settle();
    };
    await press('Aperçu du report');
    const line = (ref: string) => doc.body.querySelector(`tr[data-report-step="${ref}"]`)!.textContent;
    expect([line('A-1').endsWith(first!), line('A-2').endsWith(second!)]).toEqual([true, true]);
    expect(doc.body.querySelector('[data-changes="report-apercu"]')!.textContent.split(parent!)).toHaveLength(2);
    await press('Confirmer le report');
    expect(doc.body.querySelector('[data-changes="report-message"]')!.textContent).toBe(`2 éléments repoussés. 2 éléments repoussés : A-1 (+ 2 j), A-2 (+ 2 j). ${first} ${second} ${parent} Annuler`);
  });

  it('comparaison de deux options : chaque option dit ce qu’elle ferait dépasser', () => {
    const d = { ...data(items, dependencies), project: { fields: {} }, approvers: [] };
    const comparison = R.compareOf(d, [change(1, 2), change(2, 1)], [...affects(1, 1), ...affects(2, 2)]);
    const refOf = (id: string) => items.find((i) => i.id === id)!.ref;
    const html = renderToStaticMarkup(
      createElement(S.OptionsCompareView, { comparison, broken: (o) => R.planWarnings(d, o.plan), currency: '€', refOf, stateOf: () => '', approveLabel: () => null, onOpen: () => undefined }),
    );
    const cell = (ref: string) => new RegExp(`data-option-row="planning".*?data-option-cell="${ref}">(.*?)</td>`).exec(html)![1];
    expect(cell('C-1')).toBe(`2 éléments repoussés : A-1 (+ 2 j), A-2 (+ 2 j). ${first} ${second} ${parent}`);
    expect(cell('C-2')).toBe(`1 élément repoussé : A-2 (+ 1 j). ${second} ${parent}`);
  });
});
