/**
 * Relecture du Planning, défaut 7 (UC-16), côté partie locale : le PDF de la frise et les jours non travaillés d'un parent suivent la période que
 * l'écran montre, celle de ses sous-éléments, jamais ses dates propres. Janvier 2031 (le 13 est un lundi).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';
import { withoutTags } from '../helpers/texte-html';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
const ids: Record<string, string> = {};

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'builtin.simple' })).id;
  const mk = async (key: string, title: string, fields: Record<string, string>, parentId?: string) => {
    ids[key] = (await app.call('items.create', { projectId, typeKey: 'action', title, fields, ...(parentId ? { parentId } : {}) } as never)).id;
  };
  await mk('lot', 'Lot daté', { debut: '2031-01-13', echeance: '2031-02-14' });
  await mk('a', 'Première étape', { debut: '2031-01-14', echeance: '2031-01-15' }, ids.lot);
  await mk('b', 'Seconde étape', { debut: '2031-01-16', echeance: '2031-01-21' }, ids.lot);
  await mk('nu', 'Lot sans dates', {});
  await mk('c', 'Étape datée', { debut: '2031-01-22', echeance: '2031-01-28' }, ids.nu);
});
afterEach(() => env.cleanup());

const print = (itemIds: string[], unplannedIds: string[] = []) =>
  app.call('documents.exportTimelinePdf', { projectId, viewKey: 'planning', scale: 'day', groupBy: 'none', groups: itemIds.length ? [{ label: null, itemIds }] : [], unplannedIds, targetPath: join(env.root, 'f.pdf'), overwrite: true } as never);
/** Première ligne imprimée d'un élément (une frise large est coupée en plusieurs tableaux), sans balises. */
const printed = (title: string) => {
  const rows = printer.calls.at(-1)!.html.split('<tr').filter((r) => r.includes(title));
  expect(rows.length).toBeGreaterThan(0);
  return withoutTags(`<${rows[0]!}`.replace(/<\/td>/g, ' '));
};

describe('un parent, vu de la partie locale', () => {
  it('PDF de la frise : du premier au dernier sous-élément, même quand le filtre n’envoie que le parent', async () => {
    expect(await print([ids.lot!, ids.nu!])).toMatchObject({ items: 2, unplanned: 0 });
    expect(printed('Lot daté')).toMatch(/ 14\/1\/2031 21\/1\/2031 /);
    expect(printed('Lot sans dates')).toMatch(/ 22\/1\/2031 28\/1\/2031 /);
  });

  it('jours non travaillés de sa barre : ceux de la période montrée', async () => {
    const r = await app.call('planning.workdays', { projectId, viewKey: 'planning', from: '2031-01-01', to: '2031-03-31' });
    const rowOf = (key: string) => r.rows.find((x) => x.itemId === ids[key]);
    expect(rowOf('lot')).toMatchObject({ from: '2031-01-14', to: '2031-01-21' });
    expect(rowOf('nu')).toMatchObject({ from: '2031-01-22', to: '2031-01-28' });
    expect(rowOf('a')).toMatchObject({ from: '2031-01-14', to: '2031-01-15' });
  });

  it('sous-éléments supprimés : le parent reprend ses dates propres', async () => {
    for (const key of ['a', 'b']) await app.call('items.delete', { id: ids[key]!, rev: (await app.call('items.get', { id: ids[key]! })).rev });
    await print([ids.lot!]);
    expect(printed('Lot daté')).toMatch(/ 13\/1\/2031 14\/2\/2031 /);
  });
});
