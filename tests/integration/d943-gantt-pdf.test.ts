/** D-943 : `documents.exportGanttPdf` sur l'API réelle ; le port d'impression est factice, l'essai lit le HTML qu'il reçoit. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let a: string;
let b: string;
let elsewhere: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = async (name: string, code: string) => (await app.call('projects.create', { name, code, methodKey: NOTE_METHOD_KEY })).id;
  const item = async (id: string, title: string, fields: Record<string, string>) => (await app.call('items.create', { projectId: id, typeKey: 'action', title, fields })).id;
  projectId = await project('Refonte', 'PRJ');
  a = await item(projectId, 'Recenser les besoins', { debut: '2031-10-13', echeance: '2031-10-15' });
  b = await item(projectId, 'Rédiger le cahier', { debut: '2031-10-16', echeance: '2031-10-20' });
  elsewhere = await item(await project('Autre', 'OTH'), 'Secret ailleurs', { echeance: '2031-10-15' });
  await app.call('links.create', { projectId, fromId: b, toId: a, kind: 'depends_on' });
});
afterEach(() => env.cleanup());

const print = (extra: Record<string, unknown> = {}) => app.call('documents.exportGanttPdf', { projectId, viewKey: 'planning', scale: 'day', fit: 'page', rowIds: [a, b], links: true, targetPath: join(env.root, 'g.pdf'), ...extra } as never);
const html = () => printer.calls.at(-1)!.html;

it('titres, dates et dépendances relus par le noyau ; ce que le projet n’a pas est ignoré', async () => {
  expect(await print({ rowIds: [a, b, elsewhere, a] })).toMatchObject({ rows: 2, pages: 1, replaced: false });
  expect(printer.calls[0]!.options).toMatchObject({ orientation: 'landscape', pageSize: 'A4' });
  expect(html()).toContain('Recenser les besoins');
  expect(html()).toContain('13/10/2031');
  expect(html()).toContain('data-link="fs"');
  expect(html()).not.toContain('Secret ailleurs');
  expect(html()).not.toContain('Chemin critique');
});

it('dépendances, chemin critique et référence seulement s’ils sont demandés', async () => {
  const baseline = await app.call('baselines.capture', { projectId, label: 'Lancement' });
  const { rev } = (await app.call('items.list', { projectId })).find((i) => i.id === b)!;
  await app.call('items.update', { id: b, rev, fields: { debut: '2031-10-20', echeance: '2031-10-22' } });
  await print({ links: false, criticalIds: [b], baselineId: baseline.id });
  expect(html()).not.toContain('data-link');
  expect(html()).toContain('>Chemin critique<');
  expect(html()).toContain('référence n° 1 « Lancement »');
  expect(html().match(/data-reference/g)).toHaveLength(2);
});

it('tâche interrompue (D-1558) : le trou est imprimé, sur le Gantt et sur la frise ; jamais celui d’une tâche découpée depuis', async () => {
  await app.call('items.setScheduling', { id: b, pauses: [{ from: '2031-10-17', to: '2031-10-17' }] });
  const frise = () => app.call('documents.exportTimelinePdf', { projectId, viewKey: 'planning', scale: 'day', groupBy: 'none', groups: [{ label: null, itemIds: [b] }], unplannedIds: [], targetPath: join(env.root, 'f.pdf'), overwrite: true } as never);
  await print();
  expect(html().match(/data-pause/g)).toHaveLength(2); // la barre et la légende
  await frise();
  expect(html()).toContain('Rédiger le cahier (interrompue le 17/10/2031)');
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Relire', parentId: b, fields: { debut: '2031-10-16', echeance: '2031-10-20' } } as never);
  await print({ overwrite: true });
  expect(html()).not.toContain('data-pause');
  await frise();
  expect(html()).not.toContain('interrompue');
});

it('refus : référence disparue, aucune ligne datée, fichier existant non confirmé ; rien n’est imprimé', async () => {
  await expect(print({ baselineId: '11111111-1111-4111-8111-111111111111' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(print({ rowIds: [elsewhere] })).rejects.toThrow('Aucun élément daté à imprimer.');
  await expect(print({ rowIds: ['x'] })).rejects.toBeDefined();
  expect(printer.calls).toHaveLength(0);
  await print();
  await expect(print()).rejects.toMatchObject({ code: 'CONFLICT' });
});
