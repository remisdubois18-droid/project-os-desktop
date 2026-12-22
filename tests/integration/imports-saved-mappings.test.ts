/**
 * Correspondances d'import enregistrées par nom de colonne + parcours budget (UC-06, UC-18, P4a), via l'API réelle
 * (SQLite temporaire) : enregistrer / lister / remplacer / supprimer, puis import d'un export de suivi budgétaire
 * fabriqué, second export modifié (colonnes réordonnées, une colonne nouvelle), correspondance réappliquée, mises à jour
 * rapprochées par libellé, totaux du budget, annulation du lot.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview, ImportSettings } from '../../src/core/contracts/api/imports';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { appliedWarnings, applySavedMapping, entriesFromColumns, settingsFromSaved } from '../../src/core/imports';
import { testEnv, type TestEnv } from '../helpers/backend';
import { writeXlsx } from '../fixtures/imports/xlsx-builder';
import { BUDGET_TARGETS_BY_HEADER, EXPORT_1, EXPORT_2, EXPORT_MISSING_COLUMN, writeBudgetCsv } from '../fixtures/budget/exports';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const TYPE = 'ligne_budgetaire';
/** Les montants affichés utilisent des espaces insécables. */
const spaces = (s: string) => s.replace(/\s/g, ' ');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.finance', name: 'Méthode de test finance' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  projectId = (await app.call('projects.create', { name: 'Projet chiffré', methodKey: draft.key })).id;
});
afterEach(() => env.cleanup());

const file = (name: string, text: string) => {
  const path = join(env.root, name);
  writeBudgetCsv(path, text);
  return path;
};
const preview = (sourcePath: string, settings?: ImportSettings) => app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: TYPE, ...(settings ? { settings } : {}) });
const run = (sourcePath: string, p: ImportPreview, settings?: ImportSettings) =>
  app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: TYPE, fingerprint: p.fingerprint, ...(settings ? { settings } : {}) });

/** Correspondance du premier export : par index, d'après les en-têtes lus. */
const firstMapping = (p: ImportPreview) => p.columns.map((c) => BUDGET_TARGETS_BY_HEADER[c.header as keyof typeof BUDGET_TARGETS_BY_HEADER]);

describe('correspondances enregistrées (API)', () => {
  const entries = [
    { header: 'Libellé', target: 'title' },
    { header: 'Budget voté', target: 'field:montant_prevu' },
  ];

  it('enregistre (en-têtes normalisés), liste, remplace par le même nom, supprime ; journal tenu', async () => {
    const a = await app.call('imports.mappings.save', { projectId, typeKey: TYPE, name: 'Export mensuel', entries, encoding: 'windows-1252', delimiter: ';' });
    expect(a).toMatchObject({ name: 'Export mensuel', typeKey: TYPE, encoding: 'windows-1252', delimiter: ';', sheet: null });
    expect(a.entries).toEqual([
      { header: 'libelle', target: 'title' },
      { header: 'budget vote', target: 'field:montant_prevu' },
    ]);
    // Même nom (casse différente) : remplacée, pas dupliquée.
    const b = await app.call('imports.mappings.save', { projectId, typeKey: TYPE, name: 'export MENSUEL', entries: [entries[0]!] });
    expect(b.id).toBe(a.id);
    expect(b.entries).toEqual([{ header: 'libelle', target: 'title' }]);
    expect(b.encoding).toBeNull();
    await app.call('imports.mappings.save', { projectId, typeKey: TYPE, name: 'Autre', entries });
    expect((await app.call('imports.mappings.list', { projectId, typeKey: TYPE })).map((m) => m.name)).toEqual(['Autre', 'export MENSUEL']);
    expect(await app.call('imports.mappings.list', { projectId, typeKey: 'action' })).toEqual([]);
    await app.call('imports.mappings.delete', { projectId, id: a.id });
    expect((await app.call('imports.mappings.list', { projectId })).map((m) => m.name)).toEqual(['Autre']);
    const actions = (await app.call('history.list', { limit: 200 })).filter((e) => e.action.startsWith('imports.mapping_')).map((e) => e.action);
    expect(actions.sort()).toEqual(['imports.mapping_deleted', 'imports.mapping_saved', 'imports.mapping_saved', 'imports.mapping_updated']);
  });

  it('refuse un type inconnu, une suppression inconnue ou d’un autre projet, et ne touche aucun objet', async () => {
    await expect(app.call('imports.mappings.save', { projectId, typeKey: 'inconnu', name: 'X', entries })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('imports.mappings.delete', { projectId, id: 'absent' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'test.finance' })).id;
    const m = await app.call('imports.mappings.save', { projectId, typeKey: TYPE, name: 'X', entries });
    await expect(app.call('imports.mappings.delete', { projectId: other, id: m.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await app.call('imports.mappings.list', { projectId: other })).toEqual([]);
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });

  it('survit à la réouverture de l’espace', async () => {
    await app.call('imports.mappings.save', { projectId, typeKey: TYPE, name: 'Durable', entries });
    await app.call('workspace.close', {});
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await app.call('imports.mappings.list', { projectId })).map((m) => m.name)).toEqual(['Durable']);
  });
});

describe('parcours budget : import, second export, correspondance réappliquée, annulation', () => {
  it('prévu / engagé / réalisé, mises à jour par libellé, cellule vide, annulation du lot', async () => {
    // 1. Premier export : seul le libellé est proposé ; les montants sont choisis à la main, puis enregistrés.
    const p1 = file('export-1.csv', EXPORT_1);
    const first = await preview(p1);
    expect(first.source).toMatchObject({ encoding: 'windows-1252', delimiter: ';', dataRows: 3 });
    expect(first.columns.map((c) => c.target)).toEqual(['', 'title', '', '', '']);
    const settings1: ImportSettings = { mapping: firstMapping(first) };
    const first2 = await preview(p1, settings1);
    expect(first2.problems).toEqual([]);
    expect(first2.counts).toMatchObject({ create: 3, error: 0 });
    const batch1 = await run(p1, first2, settings1);
    expect(batch1.counts).toMatchObject({ created: 3, error: 0 });

    const saved = await app.call('imports.mappings.save', {
      projectId,
      typeKey: TYPE,
      name: 'Export mensuel',
      entries: entriesFromColumns(first2.columns.map((c) => ({ header: c.header, target: c.target }))),
    });
    expect(saved.entries.map((e) => e.header)).toEqual(['n d engagement', 'libelle', 'budget vote', 'engage', 'mandate']);

    // Totaux, écart, alerte préventive (seuil 90 %) ; la cellule vide compte pour 0 et l'explication le dit.
    let budget = await app.call('finance.budget', { projectId });
    expect(budget.totals).toEqual({ planned: 14234.56, committed: 13100, actual: 5100 });
    expect(budget.explanations.find((e) => e.key === 'committed')!.text).toContain('1 ligne sans montant, comptée pour 0');
    expect(budget.alerts.map((a) => spaces(a.message))).toEqual(['Seuil d’alerte atteint : le total commandé (13 100,00 €) atteint 92 % du prévu (seuil : 90 %).']);
    const items = await app.call('items.list', { projectId });
    expect(items.map((i) => i.title).sort()).toEqual(['Formation', 'Licences', 'Serveurs']);
    // Le n° d’engagement n’a pas été pris pour la référence Project OS.
    expect(items.map((i) => i.ref).sort()).toEqual(['B-1', 'B-2', 'B-3']);

    // 2. Second export modifié : colonnes réordonnées + colonne nouvelle ; correspondance réappliquée par nom.
    const p2 = file('export-2.csv', EXPORT_2);
    const probe = await preview(p2);
    const applied = applySavedMapping(saved.entries, probe.columns.map((c) => c.header), probe.targets.map((t) => t.key));
    expect(applied.mapping).toEqual(['title', '', 'field:montant_prevu', 'field:montant_realise', 'field:montant_engage', '']);
    expect(applied.added).toEqual(['Observations']);
    expect(appliedWarnings(applied).join(' ')).toContain('« Observations »');
    const settings2 = settingsFromSaved(saved, applied);
    const second = await preview(p2, settings2);
    expect(second.problems).toEqual([]);
    expect(second.rows.map((r) => [r.title, r.status, r.match?.by ?? null])).toEqual([
      ['Serveurs', 'update', 'title'],
      ['Licences', 'update', 'title'],
      ['Formation', 'unchanged', 'title'],
      ['Maintenance', 'create', null],
    ]);
    const batch2 = await run(p2, second, settings2);
    expect(batch2.counts).toMatchObject({ created: 1, updated: 2, unchanged: 1, error: 0 });
    budget = await app.call('finance.budget', { projectId });
    expect(budget.totals).toEqual({ planned: 15734.56, committed: 14900, actual: 8100 });
    expect(budget.alerts.map((a) => spaces(a.message))).toEqual(expect.arrayContaining([expect.stringContaining('« Serveurs » : commandé 12 500,00 € supérieur au prévu 12 000,00 €.')]));
    expect(budget.variances.committed).toBe(834.56);
    expect((await app.call('items.list', { projectId })).length).toBe(4);

    // 3. Annulation du second lot : les valeurs d’avant reviennent, la ligne créée disparaît.
    const reverted = await app.call('imports.revert', { id: batch2.id, reason: 'Export du mauvais mois' });
    expect(reverted.revertedAt).not.toBeNull();
    budget = await app.call('finance.budget', { projectId });
    expect(budget.totals).toEqual({ planned: 14234.56, committed: 13100, actual: 5100 });
    expect((await app.call('items.list', { projectId })).length).toBe(3);
  });

  it('colonne enregistrée absente du fichier : signalée, non devinée ; le reste s’applique', async () => {
    const p1 = file('export-1.csv', EXPORT_1);
    const first = await preview(p1, { mapping: firstMapping(await preview(p1)) });
    const saved = await app.call('imports.mappings.save', {
      projectId,
      typeKey: TYPE,
      name: 'Export mensuel',
      entries: entriesFromColumns(first.columns.map((c) => ({ header: c.header, target: c.target }))),
    });
    const p3 = file('export-3.csv', EXPORT_MISSING_COLUMN);
    const probe = await preview(p3);
    const applied = applySavedMapping(saved.entries, probe.columns.map((c) => c.header), probe.targets.map((t) => t.key));
    expect(applied.missing).toEqual(['mandate']);
    expect(applied.mapping).toEqual(['', 'title', 'field:montant_prevu', 'field:montant_engage']);
    const p = await preview(p3, settingsFromSaved(saved, applied));
    expect(p.problems).toEqual([]);
    expect(p.rows[0]!.cells.map((c) => c.target)).not.toContain('field:montant_realise');
  });

  it('limite écrite : deux lignes du fichier au même libellé ne sont pas sommées et restent signalées', async () => {
    const text = ['Libellé;Budget voté', 'Serveurs;1 000,00', 'Serveurs;500,00'].join('\r\n');
    const path = file('doublons.csv', text);
    const p = await preview(path, { mapping: ['title', 'field:montant_prevu'] });
    // La seconde ligne n’est pas sommée à la première : elle est proposée « ignorée » et signalée comme doublon.
    expect(p.rows.map((r) => r.status)).toEqual(['create', 'skip']);
    expect(p.rows[1]!.warningDetails.map((w) => w.code)).toContain('duplicate_title');
  });

  it('XLSX : montants numériques, cellule vide, feuille mémorisée ; la correspondance enregistrée sur le CSV s’applique', async () => {
    const p1 = file('export-1.csv', EXPORT_1);
    const first = await preview(p1, { mapping: firstMapping(await preview(p1)) });
    const saved = await app.call('imports.mappings.save', {
      projectId,
      typeKey: TYPE,
      name: 'Export mensuel',
      entries: entriesFromColumns(first.columns.map((c) => ({ header: c.header, target: c.target }))),
      sheet: 'Suivi',
    });
    const xlsx = join(env.root, 'export.xlsx');
    writeXlsx(xlsx, [
      { name: 'Autre', rows: [['sans intérêt']] },
      {
        name: 'Suivi',
        rows: [
          ['N° d’engagement', 'Libellé', 'Budget voté', 'Engagé', 'Mandaté'],
          ['EN-001', 'Serveurs', 12000, 12000, 4000],
          ['EN-002', 'Licences', 1000, null, 0],
        ],
      },
    ]);
    const probe = await preview(xlsx, { sheet: 'Suivi' });
    const applied = applySavedMapping(saved.entries, probe.columns.map((c) => c.header), probe.targets.map((t) => t.key));
    expect(applied.mapping).toEqual(['', 'title', 'field:montant_prevu', 'field:montant_engage', 'field:montant_realise']);
    const settings = settingsFromSaved(saved, applied);
    expect(settings.sheet).toBe('Suivi');
    const p = await preview(xlsx, settings);
    expect(p.source).toMatchObject({ format: 'xlsx', sheet: 'Suivi' });
    expect(p.problems).toEqual([]);
    expect(p.counts).toMatchObject({ create: 2, error: 0 });
    await run(xlsx, p, settings);
    expect((await app.call('finance.budget', { projectId })).totals).toEqual({ planned: 13000, committed: 12000, actual: 4000 });
  });
});
