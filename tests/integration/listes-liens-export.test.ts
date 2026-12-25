/** Export d'une liste : l'élément lié, d'un autre type que la vue, y a son nom ; le CSV garde le nombre exact, le PDF montre l'écran. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { parseCsv } from '../../src/core/imports/csv';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

it('« Fournisseur » d’un marché : référence et titre du fournisseur, dans le tableur comme dans le PDF', async () => {
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.phases' })).id;
  const supplier = await app.call('items.create', { projectId, typeKey: 'fournisseur', title: 'Menuiserie du port', fields: {} });
  await app.call('items.create', { projectId, typeKey: 'marche', title: 'Lot bois', fields: { titulaire: supplier.id, montant_initial: 12500.5 } });
  const name = `${supplier.ref} — Menuiserie du port`;

  const csv = join(env.root, 'm.csv');
  await app.call('documents.exportView', { projectId, viewKey: 'registre_marches', format: 'csv', targetPath: csv });
  const [header, row] = parseCsv(readFileSync(csv, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
  const cell = (label: string) => row![header!.indexOf(label)];
  expect(cell('Fournisseur')).toBe(name);
  expect(cell('Montant initial')).toBe('12500,5');

  await app.call('documents.exportView', { projectId, viewKey: 'registre_marches', format: 'pdf', targetPath: join(env.root, 'm.pdf') });
  const html = printer.calls[0]!.html;
  expect(html).toContain(name);
  expect(html).not.toContain(supplier.id);
  expect(html.replace(/\s/g, ' ')).toContain('12 500,50 €');
});
