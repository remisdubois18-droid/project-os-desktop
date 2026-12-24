/** D-575 — demandes chiffrées et suivies, sur la partie locale réelle : écriture, qualification, export, reprise dans le projet. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return { app, printer };
}

describe('demandes chiffrées (D-575)', () => {
  it('coût, charge, responsable et réponse promise sont gardés ; rien n’est inventé quand ils manquent', async () => {
    const { app } = await world();
    const vide = await app.call('portfolio.createRequest', { title: 'Sans chiffre' });
    expect([vide.cost, vide.currency, vide.loadDays, vide.owner, vide.answerBy]).toEqual([null, '€', null, '', null]);
    const d = await app.call('portfolio.createRequest', { title: 'Portail', cost: 12500.5, loadDays: 30, owner: 'Alex Morel', answerBy: '2031-04-01' });
    const m = await app.call('portfolio.updateRequest', { id: d.id, rev: d.rev, cost: null, currency: 'USD', loadDays: 12.5 });
    expect([m.cost, m.currency, m.loadDays, m.owner, m.answerBy, m.rev]).toEqual([null, 'USD', 12.5, 'Alex Morel', '2031-04-01', 2]);
    for (const wrong of [{ cost: -1 }, { loadDays: -0.5 }, { answerBy: '01/04/2031' }, { currency: ' ' }])
      await expect(app.call('portfolio.updateRequest', { id: d.id, rev: m.rev, ...wrong })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('commencer la qualification : une fois, sur la version lue, et inscrit au Journal', async () => {
    const { app } = await world();
    const d = await app.call('portfolio.createRequest', { title: 'Portail' });
    await expect(app.call('portfolio.startQualification', { id: d.id, rev: 7 })).rejects.toMatchObject({ code: 'CONFLICT' });
    const q = await app.call('portfolio.startQualification', { id: d.id, rev: d.rev });
    expect([q.status, q.rev]).toEqual(['qualifying', 2]);
    await expect(app.call('portfolio.startQualification', { id: d.id, rev: q.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const history = await app.call('history.list', { entityId: d.id });
    expect(history.filter((e) => e.action === 'portfolio.request_qualifying')).toHaveLength(1);
  });

  it('export : les demandes envoyées, dans leur ordre ; identifiant inconnu ignoré ; rien à exporter refusé sans fichier', async () => {
    const { app, printer } = await world();
    const a = await app.call('portfolio.createRequest', { title: 'Alpha', cost: 100 });
    const b = await app.call('portfolio.createRequest', { title: 'Bravo <b>', cost: 20, currency: 'USD' });
    await app.call('portfolio.createRequest', { title: 'Charlie' });
    const run = (name: string, ids: string[], format: 'pdf' | 'xlsx' = 'pdf') => app.call('documents.exportSheet', { sheet: { kind: 'requests', ids }, today: '2031-03-10', format, targetPath: join(env.root, name) });
    const r = await run('d.pdf', [b.id, a.id, b.id, 'inconnu']);
    expect(r).toMatchObject({ format: 'pdf', count: 2 });
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const html = printer.calls[0]!.html;
    expect(html.indexOf('Bravo &lt;b&gt;')).toBeLessThan(html.indexOf('Alpha'));
    expect(html).toContain('2 demandes affichées sur 3');
    expect(html).not.toContain('Charlie');
    expect((await run('d.xlsx', [a.id], 'xlsx')).count).toBe(1);
    await expect(run('vide.pdf', ['inconnu'])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucune demande à exporter.' });
    expect(existsSync(join(env.root, 'vide.pdf'))).toBe(false);
  });
});
