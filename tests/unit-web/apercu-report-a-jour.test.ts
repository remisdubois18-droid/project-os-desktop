/**
 * Aperçu du report d'une demande de changement (UC-16, UC-19) : il suit ce que le projet devient. Demandé juste après avoir lié un élément, il se calculait
 * sur les liens d'avant et restait vide. Vraie section dans un petit document ; l'application est un faux pont qui répond aux appels.
 * Jours de l'équipe du lundi au vendredi ; dates comptées à la main (février 2027 : 1 lundi, 5 vendredi, 8 lundi).
 */
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ChangeRow } from '../../src/core/changes/impacts';
import type { Item, Link } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { phasesMethod } from '../../src/core/methods/builtin';
import { gestures, installPetitDocument, settle } from '../helpers/petit-dom';

const doc = installPetitDocument();
const TEAM = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }), origin: 'team' as never };
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({ ...(await orig<object>()), loadTeamCalendar: async () => TEAM }));
vi.mock('../../src/renderer/features/projects/views/use-automations', async (orig) => ({ ...(await orig<object>()), loadDueDays: async () => () => ({ ok: false }) }));
const { ReportSection } = await import('../../src/renderer/features/changes/ReportSection');
const { createRoot } = await import('react-dom/client');

const item = (n: number, debut: string, echeance: string): Item =>
  ({ id: `a${n}`, projectId: 'p', ref: `A-${n}`, title: `Tâche ${n}`, typeKey: 'action', state: 'a_faire', fields: { debut, echeance }, rev: 1, deletedAt: null }) as unknown as Item;
const ITEMS = [item(1, '2027-02-01', '2027-02-02'), item(2, '2027-02-04', '2027-02-05')];
const affects = (...ids: number[]) => ids.map((n) => ({ id: `f${n}`, projectId: 'p', fromId: 'c1', toId: `a${n}`, kind: 'changes.affects', createdAt: '', createdBy: '' }) as Link);
const change = (status: string) => ({ id: 'c1', ref: 'C-1', title: 'Sol instable', typeKey: 'changement', state: 'approuvee', status, delay: { kind: 'value', value: 2 }, cost: { kind: 'unset' } }) as unknown as ChangeRow;

/** Retient les écritures jusqu'à ce que l'essai les laisse passer. */
let gate: Promise<void>;
let host: ReturnType<typeof doc.createElement>;
let root: ReturnType<typeof createRoot>;
const written: unknown[] = [];
/** Traces de report que l'application connaît. */
let traces: Link[];
beforeEach(() => {
  gate = Promise.resolve();
  written.length = 0;
  traces = [];
  const answer = async (method: string, params: { id?: string; kind?: string; fields?: Record<string, unknown> }): Promise<unknown> => {
    if (method === 'links.list') return params.kind === 'changes.reported' ? traces : [];
    if (method === 'batch.begin') return { id: 'lot' };
    if (method !== 'items.update') return { id: 'trace' };
    await gate;
    written.push([params.id, params.fields!.debut, params.fields!.echeance]);
    return { ...ITEMS.find((i) => i.id === params.id)!, fields: params.fields, rev: 2 };
  };
  Object.assign(globalThis, { projectOs: { invoke: async (method: string, params: never) => ({ ok: true, data: await answer(method, params) }), on: () => () => undefined } });
  host = doc.createElement('div');
  doc.body.appendChild(host);
  root = createRoot(host as unknown as Element);
});
afterEach(() => {
  root.unmount();
  doc.body.removeChild(host);
});

const wait = async () => {
  for (let i = 0; i < 12; i++) await settle();
};
const show = async (links: Link[], { items = ITEMS, status = 'approved' } = {}) => {
  const ctx = { project: { id: 'p', name: 'Atelier', status: 'active', fields: {} }, method: { definition: phasesMethod }, items, openItem: () => undefined } as never;
  root.render(createElement(ReportSection, { ctx, rows: [change(status)], affects: links }));
  await wait();
};
const press = async (label: string) => {
  await gestures(doc).click(doc.body.querySelectorAll('button').find((b) => b.textContent === label)!);
  await wait();
};
const preview = () => doc.body.querySelector('[data-changes="report-apercu"]');
const lines = () => (preview()?.querySelectorAll('tr') ?? []).flatMap((r) => (r.getAttribute('data-report-step') ? [`${r.getAttribute('data-report-step')} ${r.querySelector('[data-col="dates"]')!.textContent}`] : []));

it('demandé avant que le lien soit lu, l’aperçu se remplit dès qu’il l’est, et c’est lui qui s’écrit', async () => {
  await show([]);
  await press('Aperçu du report');
  expect(lines()).toEqual([]);
  await show(affects(1));
  expect(lines()).toEqual(['A-1 du 03/02/2027 au 04/02/2027']);
  await show(affects(1, 2));
  expect(lines()).toEqual(['A-1 du 03/02/2027 au 04/02/2027', 'A-2 du 08/02/2027 au 09/02/2027']);
  await press('Confirmer le report');
  expect(written).toEqual([['a1', '2027-02-03', '2027-02-04'], ['a2', '2027-02-08', '2027-02-09']]);
  expect(preview()).toBeNull();
});

it('une date changée pendant la lecture de l’aperçu y paraît ; une demande qui n’est plus approuvée le ferme', async () => {
  await show(affects(1));
  await press('Aperçu du report');
  await show(affects(1), { items: [item(1, '2027-02-08', '2027-02-09'), ITEMS[1]!] });
  expect(lines()).toEqual(['A-1 du 10/02/2027 au 11/02/2027']);
  await show(affects(1), { status: 'pending' });
  expect(preview()).toBeNull();
  // De nouveau approuvée : il ne se rouvre pas sans un clic.
  await show(affects(1));
  expect(preview()).toBeNull();
});

it('reportée ailleurs pendant la lecture de l’aperçu : rien ne s’écrit une seconde fois', async () => {
  await show(affects(1));
  await press('Aperçu du report');
  // Les nouvelles dates sont relues, la trace du report pas encore.
  traces = [{ id: 't1', projectId: 'p', fromId: 'c1', toId: 'a1', kind: 'changes.reported', createdAt: '', createdBy: '' } as Link];
  await show(affects(1), { items: [item(1, '2027-02-03', '2027-02-04'), ITEMS[1]!] });
  await press('Confirmer le report');
  expect(written).toEqual([]);
  expect(preview()).toBeNull();
  expect(doc.body.querySelector('[data-changes="report-message"]')!.textContent).toBe('Déjà reportée (A-1) : un seul report par demande.');
});

it('pendant l’écriture, l’aperçu garde ce que la personne a confirmé', async () => {
  let open = () => undefined as void;
  gate = new Promise((resolve) => (open = resolve));
  await show(affects(1));
  await press('Aperçu du report');
  await press('Confirmer le report');
  // Les nouvelles dates sont relues avant la fin du lot : elles ne sont pas repoussées une seconde fois à l'écran.
  await show(affects(1), { items: [item(1, '2027-02-03', '2027-02-04'), ITEMS[1]!] });
  expect(lines()).toEqual(['A-1 du 03/02/2027 au 04/02/2027']);
  open();
  await wait();
  expect(preview()).toBeNull();
});
