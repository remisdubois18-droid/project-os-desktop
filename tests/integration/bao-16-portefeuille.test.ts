/**
 * BAO-16, étape 2 (UC-21) — `documents.exportPortfolio` sur l'API réelle (port `fakePrinter` : HTML reçu lu ici ; PDF réel
 * prouvé par l'e2e). Projets affichés seulement ; projet non lu absent même s'il est envoyé ; deux devises : aucun total
 * commun ; indicateur sans objet écrit tel quel, jamais 0 ; mêmes valeurs que `portfolio.overview`. Aucun essai ne dépend
 * du jour (date de situation fixée par l'appel).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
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

async function publish(key: string, name: string, currency: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  (def.modules!.finance as { budget: { currency: string } }).budget.currency = currency;
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
}

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await publish('test.eur', 'Méthode en euros', '€');
  await publish('test.usd', 'Méthode en dollars', 'USD');
  p.eur = (await app.call('projects.create', { name: 'Refonte intranet', code: 'EUR1', methodKey: 'test.eur' })).id;
  p.usd = (await app.call('projects.create', { name: 'Filiale américaine', code: 'USD1', methodKey: 'test.usd' })).id;
  p.none = (await app.call('projects.create', { name: 'Sans budget', code: 'NB', methodKey: 'builtin.simple' })).id;
  p.secret = (await app.call('projects.create', { name: 'Projet confidentiel', code: 'SEC', methodKey: 'test.eur' })).id;
  await app.call('items.create', { projectId: p.eur, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1500 } } as never);
  await app.call('items.create', { projectId: p.usd, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 200 } } as never);
  await app.call('items.create', { projectId: p.secret, typeKey: 'ligne_budgetaire', title: 'Secret', fields: { montant_prevu: 99 } } as never);
  await app.call('items.create', { projectId: p.eur, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2031-01-10' } } as never);
});
afterEach(() => env.cleanup());

const exportTo = (name: string, projectIds: string[], extra: Record<string, unknown> = {}) =>
  app.call('documents.exportPortfolio', { today: TODAY, projectIds, format: 'pdf', targetPath: join(env.root, name), ...extra } as never);
const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;
const xlsxRows = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
};

describe('indicateurs du portefeuille exportés', () => {
  it('PDF A4 paysage : projets affichés seulement, valeurs de `portfolio.overview`, synthèses par devise', async () => {
    const r = await exportTo('pf.pdf', [p.eur!, p.usd!, p.none!]);
    expect(r).toMatchObject({ format: 'pdf', projects: 3, tables: 4 });
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls[0]!.options).toEqual({ orientation: 'landscape', pageSize: 'A4' });
    const html = lastHtml();
    expect(html).toContain('Indicateurs du portefeuille');
    expect(html).toContain('Situation au 01/02/2031 — 3 projets affichés sur 4 (actifs)');
    const overview = await app.call('portfolio.overview', { today: TODAY });
    const eur = overview.rows.find((x) => x.projectId === p.eur)!;
    expect(eur.overdue.applicable && eur.overdue.value.length).toBe(1);
    expect(html).toMatch(/<td>EUR1 — Refonte intranet<\/td><td>Actif<\/td><td>[^<]*<\/td><td>1<\/td>/);
    expect(html).toMatch(/<td>1\s500 €<\/td>/);
    expect(html).toMatch(/<td>200 USD<\/td>/);
    // Le projet non affiché n'est pas dans les lignes ; les synthèses (tous les projets retenus) sont celles du noyau.
    expect(html).not.toContain('SEC — Projet confidentiel');
    for (const t of overview.totals) expect(html).toContain(t.label);
  });

  it('deux devises : aucun total commun (ni 1 700 ni 1 799), une synthèse par devise', async () => {
    await exportTo('dev.pdf', [p.eur!, p.usd!]);
    const html = lastHtml();
    expect(html).not.toMatch(/1\s?7\d\d/);
    expect(html).toContain('Budget (€)');
    expect(html).toContain('Budget (USD)');
    expect(html).toContain('des devises différentes ne sont jamais additionnées');
  });

  it('projet sans budget configuré : « Sans objet » avec la raison, jamais 0 ; avancement sans objet de travail : « — »', async () => {
    const r = await exportTo('na.xlsx', [p.none!], { format: 'xlsx' });
    const rows = xlsxRows(r.path);
    const detail = rows.find((x) => x[0] === 'NB — Sans budget' && x.length > 8)!;
    // FINITIONS-D280 F3 (BAO-7-D16) : colonne « Météo » juste après « Projet » ; le budget avance d'une place.
    expect(detail[6]).toBe('Sans objet (La méthode du projet ne configure pas de budget.)');
    expect(detail.slice(6, 10).every((c) => c.startsWith('Sans objet'))).toBe(true);
    const priority = rows.find((x) => x[0] === 'NB — Sans budget')!;
    expect(priority[2]).toBe('—');
    expect(rows.flat()).not.toContain('0 €');
    // Raison déjà préfixée par le noyau (« Sans objet : … ») : écrite telle quelle, jamais « Sans objet (Sans objet … ».
    expect(priority[7]).toBe('Sans objet : la méthode n’a pas de jalons.');
    expect(JSON.stringify(rows)).not.toContain('Sans objet (Sans objet');
  });

  it('classeur : une feuille « Portefeuille », relue par le lecteur du produit', async () => {
    const r = await exportTo('pf.xlsx', [p.eur!], { format: 'xlsx' });
    expect(r).toMatchObject({ format: 'xlsx', projects: 1 });
    expect(printer.calls).toHaveLength(0);
    expect(zipEntries(r.path).find((e) => e.name === 'xl/workbook.xml')!.data.toString('utf8')).toContain('name="Portefeuille"');
    const rows = xlsxRows(r.path);
    expect(rows[0]).toEqual(['Indicateurs du portefeuille']);
    expect(rows).toContainEqual(['Projet', 'Statut', 'Avancement', 'En retard', 'Bloqués', 'Décisions attendues', 'Dépendances en conflit', 'Prochain jalon']);
    expect(rows.find((x) => x[0] === 'EUR1 — Refonte intranet')![3]).toBe('1');
    expect(JSON.stringify(rows)).not.toContain('Filiale américaine');
  });

  it('identifiants inconnus ou en double : ignorés ; aucun projet restant : refus, rien d’écrit', async () => {
    const unknown = '00000000-0000-7000-8000-000000000000';
    expect((await exportTo('d.pdf', [p.eur!, p.eur!, unknown])).projects).toBe(1);
    await expect(exportTo('rien.pdf', [unknown])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucun projet à exporter.' });
    await expect(exportTo('vide.pdf', [])).rejects.toMatchObject({ message: 'Aucun projet à exporter.' });
    expect(existsSync(join(env.root, 'rien.pdf'))).toBe(false);
  });

  it('projets clôturés : seulement avec `includeClosed`, comme la synthèse', async () => {
    const rev = (await app.call('projects.get', { id: p.none! })).project.rev;
    await app.call('projects.close', { id: p.none!, rev, kind: 'approved', comment: 'Fini' } as never);
    await expect(exportTo('c.pdf', [p.none!])).rejects.toMatchObject({ message: 'Aucun projet à exporter.' });
    await exportTo('c2.pdf', [p.none!], { includeClosed: true });
    expect(lastHtml()).toContain('<td>Clôturé</td>');
    expect(lastHtml()).toContain('(actifs, clôturés et archivés)');
  });
});

describe('droits', () => {
  let owner: string | undefined;
  async function member(name: string, permissions: AccessPermission[], scopes: ({ kind: 'workspace' } | { kind: 'project'; projectId: string })[]) {
    owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
  }

  it('projet non lu : absent du fichier même si l’écran l’envoie', async () => {
    // Lecture du portefeuille sur l'espace ; lecture des projets seulement sur deux projets (le troisième n'est pas lu).
    const read = ['projects', 'items', 'finance', 'portfolio'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS }) as AccessPermission);
    await member('Limité', read, [{ kind: 'project', projectId: p.eur! }, { kind: 'project', projectId: p.usd! }]);
    const acc = (await app.call('access.status')).currentAccount!;
    await app.call('access.selectAccount', { accountId: owner! });
    const portfolioRole = await app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS }] });
    await app.call('access.assign', { accountId: acc.id, roleId: portfolioRole.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    expect((await app.call('portfolio.overview', { today: TODAY })).rows.map((r) => r.name).sort()).toEqual(['Filiale américaine', 'Refonte intranet']);
    const pdf = await exportTo('lim.pdf', [p.eur!, p.usd!, p.secret!]);
    const html = lastHtml();
    const x = await exportTo('lim.xlsx', [p.eur!, p.secret!], { format: 'xlsx' });
    const text = JSON.stringify(xlsxRows(x.path));
    for (const hidden of ['Projet confidentiel', 'SEC', '99 €']) {
      expect(html).not.toContain(hidden);
      expect(text).not.toContain(hidden);
    }
    expect(pdf.projects).toBe(2);
    expect(html).toContain('Refonte intranet');
  });

  it('sans droit sur le portefeuille : FORBIDDEN, rien d’écrit, port non appelé', async () => {
    await member('Sans portefeuille', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }], [WS]);
    await expect(exportTo('x.pdf', [p.eur!])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'x.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });

  it('opérations forgées : refus entier avant toute écriture', async () => {
    await expect(exportTo('f.pdf', [p.eur!], { format: 'ods' })).rejects.toBeDefined();
    await expect(exportTo('f.pdf', ['pas un identifiant'.repeat(10)])).rejects.toBeDefined();
    await expect(exportTo('f.pdf', Array.from({ length: 5001 }, () => p.eur!))).rejects.toBeDefined();
    await expect(exportTo('f.pdf', [p.eur!], { rows: [] })).rejects.toBeDefined();
    expect(existsSync(join(env.root, 'f.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });
});
