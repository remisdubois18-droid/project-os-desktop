/**
 * FINITIONS-D280 F3, point 3 (BAO-7-D16 ; UC-21, UC-15) — `documents.exportPortfolio` : colonne « Météo » juste après « Projet » dans « Détails par
 * projet », lue par `report.latestByProject` sous les droits du compte, **seulement** si une décision à blanc, sans trace, l'accorde ; sinon aucun appel,
 * « — » partout, l'export réussit et aucun `access.denied` n'est inscrit. Port `fakePrinter` (HTML reçu) et classeur réel. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const TODAY = '2031-02-01';
const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
const p: Record<string, string> = {};

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  p.alpha = (await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  p.beta = (await app.call('projects.create', { name: 'Beta', code: 'BET', methodKey: 'builtin.simple' })).id;
  await app.call('report.create', { projectId: p.alpha, reportDate: '2031-01-20', weather: 'watch', weatherNote: '' });
});
afterEach(() => env.cleanup());

const exportTo = (name: string, format: 'pdf' | 'xlsx' = 'pdf') =>
  app.call('documents.exportPortfolio', { today: TODAY, projectIds: [p.alpha!, p.beta!], format, targetPath: join(env.root, name) } as never) as Promise<{ path: string; projects: number }>;
const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;
const xlsxRows = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
};
const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

async function member(name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) {
  const admin = (await app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  await app.call('access.selectAccount', { accountId: acc.id });
  return { admin, acc };
}

/** Rangées « Détails par projet » du HTML : [Projet, Météo]. */
const detailCells = (html: string): string[][] => {
  const part = html.slice(html.indexOf('Détails par projet'));
  const table = part.slice(0, part.indexOf('</table>'));
  return [...table.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => [...m[1]!.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((c) => c[1]!)).map((r) => r.slice(0, 2));
};

describe('F3 point 3 : « Météo » à l’export du portefeuille', () => {
  it('compte qui lit tout : la météo du dernier point (mots de l’écran), « — » sans point ; PDF et classeur', async () => {
    await exportTo('pf.pdf');
    expect(detailCells(lastHtml())).toEqual([['Projet', 'Météo'], ['ALP — Alpha', '⛅ À surveiller'], ['BET — Beta', '—']]);
    const x = await exportTo('pf.xlsx', 'xlsx');
    const rows = xlsxRows(x.path);
    const head = rows.findIndex((r) => r[0] === 'Projet' && r[1] === 'Météo');
    expect(head).toBeGreaterThan(-1);
    expect(rows.slice(head + 1, head + 3).map((r) => r.slice(0, 3))).toEqual([['ALP — Alpha', '⛅ À surveiller', 'Méthode simple v1.6.0'], ['BET — Beta', '—', 'Méthode simple v1.6.0']]);
  });

  it('compte sans « report.latestByProject » : le fichier est écrit, « — » partout, aucun access.denied de plus', async () => {
    await member('Lou', [group('portfolio'), capability('projects.list'), capability('projects.get'), capability('items.list')]);
    const before = denials();
    const r = await exportTo('lou.pdf');
    expect(r.projects).toBe(2);
    expect(detailCells(lastHtml())).toEqual([['Projet', 'Météo'], ['ALP — Alpha', '—'], ['BET — Beta', '—']]);
    expect(denials()).toBe(before);
    // Témoin : l'appel direct, lui, est refusé et inscrit (la décision à blanc évite cette trace).
    await expect(app.call('report.latestByProject', { projectIds: [p.alpha!] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(denials()).toBe(before + 1);
  });

  it('lecteur d’un seul projet (« Lire » sur Alpha, export du portefeuille sur l’espace) : la météo de son projet, comme l’appel direct, sans access.denied', async () => {
    const { admin, acc } = await member('Rea', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: p.alpha! });
    await app.call('access.selectAccount', { accountId: admin.id });
    const pf = await app.call('access.createRole', { name: 'Portefeuille', permissions: [group('portfolio')] });
    await app.call('access.assign', { accountId: acc.id, roleId: pf.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    const before = denials();
    expect((await app.call('report.latestByProject', { projectIds: [p.alpha!, p.beta!] })).map((w) => w.weather)).toEqual(['watch']);
    const r = await exportTo('rea.pdf');
    expect(r.projects).toBe(1);
    expect(detailCells(lastHtml())).toEqual([['Projet', 'Météo'], ['ALP — Alpha', '⛅ À surveiller']]);
    expect(denials()).toBe(before);
  });
});
