/**
 * Relecture, défaut G-planning-4 (UC-16) : dans le PDF de la frise, un jalon était imprimé comme une barre d'un jour ; l'écran dessine un losange.
 * Méthode simple, dont la mise en production est un jalon. Janvier 2031 (le 13 est un lundi).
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
  const mk = async (key: string, typeKey: string, title: string, fields: Record<string, string>, parentId?: string) => {
    ids[key] = (await app.call('items.create', { projectId, typeKey, title, fields, ...(parentId ? { parentId } : {}) } as never)).id;
  };
  await mk('jour', 'action', 'Tâche d’un jour', { debut: '2031-01-15', echeance: '2031-01-15' });
  await mk('jalon', 'mise_en_production', 'Ouvrir le service', { debut: '2031-01-16' });
  await mk('grand', 'mise_en_production', 'Bascule en deux temps', { debut: '2031-01-14' });
  await mk('a', 'action', 'Premier temps', { debut: '2031-01-13', echeance: '2031-01-14' }, ids.grand);
});
afterEach(() => env.cleanup());

const print = (groups: { label: string | null; itemIds: string[] }[], groupBy = 'none', scale = 'day') =>
  app.call('documents.exportTimelinePdf', { projectId, viewKey: 'planning', scale, groupBy, groups, unplannedIds: [], targetPath: join(env.root, 'f.pdf'), overwrite: true } as never);
/** Cellules imprimées d'un élément, après son titre et ses deux dates. */
const units = (title: string) => {
  const row = printer.calls.at(-1)!.html.split('<tr').find((r) => r.includes(title))!;
  return [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].slice(3).map((c) => withoutTags(c[1]!).trim());
};

describe('PDF de la frise', () => {
  it('un jalon est un losange, une tâche d’un jour reste une barre', async () => {
    await print([{ label: null, itemIds: [ids.jour!, ids.jalon!] }]);
    expect(units('Tâche d’un jour')).toEqual(['█', '']);
    expect(units('Ouvrir le service')).toEqual(['', '◆']);
  });
  it('un jalon qui a des sous-éléments est une barre, comme à l’écran', async () => {
    await print([{ label: null, itemIds: [ids.grand!, ids.jalon!] }]);
    expect(units('Bascule en deux temps')).toEqual(['█', '█', '', '']);
    expect(units('Ouvrir le service')).toEqual(['', '', '', '◆']);
  });
  it('par semaine et par mois : un seul losange, à sa date', async () => {
    for (const scale of ['week', 'month']) {
      await print([{ label: null, itemIds: [ids.jour!, ids.jalon!] }], 'none', scale);
      expect(units('Ouvrir le service'), scale).toEqual(['◆']);
    }
  });
  it('regroupée par colonne, avec un jalon que le tableau n’a pas (coherence-7) : le groupe a le nom de l’écran', async () => {
    await print([{ label: 'À faire', itemIds: [ids.jour!] }, { label: null, itemIds: [ids.jalon!] }], 'column');
    const rows = printer.calls.at(-1)!.html.split('<tr').map((r) => withoutTags(`<tr${r}`));
    expect(rows.findIndex((r) => r.includes('Dans aucune colonne (1)'))).toBe(rows.findIndex((r) => r.includes('Ouvrir le service')) - 1);
  });
});
