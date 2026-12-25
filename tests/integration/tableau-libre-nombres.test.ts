/** Tableau libre sur l'API réelle : l'encart « Cartes » exporté et les rapports disent la même chose que l'écran. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2031-02-01';
let env: TestEnv;
afterEach(() => env?.cleanup());

async function monde() {
  env = testEnv();
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const projectId = (await app.call('projects.create', { name: 'Idées', methodKey: 'builtin.board' })).id;
  const carte = async (title: string) => (await app.call('items.create', { projectId, typeKey: 'carte', title, fields: { echeance: '2031-01-15' } })).id;
  return { app, printer, projectId, ids: [await carte('Reste à faire'), await carte('Cochée'), await carte('Rangée')] };
}

describe('tableau libre', () => {
  it('tableau de bord exporté : ni la carte cochée, ni la carte archivée', async () => {
    const { app, printer, projectId, ids } = await monde();
    const html = async (name: string) => {
      await app.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, name) });
      return printer.calls.at(-1)!.html;
    };
    expect(await html('avant.pdf')).toContain('Cartes (3)');
    await app.call('board.setDone', { itemId: ids[1]!, done: true });
    await app.call('board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [ids[2]!] });
    const after = await html('apres.pdf');
    expect(after).toContain('Cartes (1)');
    expect(after).toContain('Reste à faire');
    expect(after).not.toMatch(/Cochée|Rangée/);
  });

  it('rapport par projet : sans valeur là où la vue d’ensemble dit « Sans objet », et la raison parle des cartes', async () => {
    const { app, projectId } = await monde();
    const def = emptyReport('€', [{ id: 'a', title: '', kind: 'bar', source: 'projects', measures: ['blocked', 'late'], group: 'project', split: null, filters: [], wide: false }]);
    const [widget] = (await app.call('portfolio.runReport', { today: TODAY, definition: def, reading: [] })).widgets;
    expect(widget!.groups.map((g) => [g.label, ...g.values])).toEqual([['Idées', null, null]]);
    const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === projectId)!;
    expect(row.overdue).toEqual({ applicable: false, reason: 'Sans objet : les échéances des cartes restent sur leur tableau.' });
  });
});
