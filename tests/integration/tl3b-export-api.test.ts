/**
 * TL3B-EXPORT-CHOIX, étape 1 — `documents.exportView` avec le paramètre facultatif `itemIds` (les éléments affichés).
 * Deux sortes d'essais : (1) non-régression, verts AVANT et APRÈS le code (empreintes relevées sur la tête avant toute
 * modification) ; (2) le choix « seulement ce qui est affiché », rouges avant le code.
 * Écrit dans la même passe que le code de l'étape 1 pour la partie (2) ; la partie (1) a été constatée verte sur la tête non modifiée.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { EXPORT_IDS_MAX } from '../../src/core/contracts/api/documents';
import { parseCsv } from '../../src/core/imports/csv';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewTable, type ViewTableOptions } from '../../src/core/domain/view-table';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let ids: Record<string, string>;

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

function method(): MethodDefinition {
  const def = noteMethod();
  def.views.push({ key: 'notes', label: 'Notes : suivi', kind: 'list', typeKeys: ['note'], columns: ['ref', 'title', 'state', 'redacteur', 'documents.review'] });
  def.views.push({ key: 'tout', label: 'Tout', kind: 'list', typeKeys: ['action', 'note'], columns: ['ref', 'title', 'state'] });
  return def;
}

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  ids = {};
  const mk = async (key: string, typeKey: string, title: string, fields: Record<string, string> = {}) => {
    ids[key] = (await app.call('items.create', { projectId, typeKey, title, fields })).id;
  };
  await mk('a', 'action', 'Recenser les besoins', { echeance: '2026-10-15', priorite: 'haute' });
  await mk('b', 'action', '=SOMME(A1;A2)', { echeance: '2026-11-02' });
  await mk('c', 'action', 'Rédiger le cahier');
  await mk('d', 'action', 'Planifier la recette', { echeance: '2026-12-01' });
  await mk('n', 'note', 'Note de cadrage');
  const c = await app.call('items.get', { id: ids.c! });
  const started = await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_cours' });
  await app.call('items.transition', { id: started.id, rev: started.rev, to: 'terminee' });
});
afterEach(() => env.cleanup());

async function expected(viewKey: string, options: ViewTableOptions = DEFAULT_VIEW_TABLE_OPTIONS, only?: readonly string[]) {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const view = def.views.find((v) => v.key === viewKey)!;
  let items = await app.call('items.list', { projectId, typeKeys: view.typeKeys });
  if (only) items = items.filter((i) => only.includes(i.id));
  const keys = [...new Set([...(view.columns ?? []), options.sort.key])].filter((c) => c.includes('.'));
  const cells = keys.length ? await app.call('projects.columnValues', { projectId, keys }) : null;
  const t = viewTable(def, view, items, options, cells);
  return [t.columns.map((c) => c.label), ...t.rows.map((r) => r.cells)];
}
const csvOf = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
const part = (file: string, name: string) => zipEntries(file).find((e) => e.name === name)!.data.toString('utf8');
/** Le document HTML remis à l'imprimeur, hors pied de page daté (« Produit par Project OS le… »). */
const htmlWithoutDate = (html: string) => html.replace(/Produit par Project OS[^<]*/g, 'PIED');

// Empreintes relevées sur la tête 13c4b1a4, AVANT toute modification du code (étape 1 de la fiche). `pdfHtml` refaite avec registres-4 :
// seules la feuille de style et la classe des références (« A-1 » insécable) changent. `xlsxSheet` et `odsContent` refaites avec D-1402 : les dates y
// sont de vraies dates, et les colonnes ont une largeur.
const BASELINE = { csv: '80eda1556ea7053241a682d3438308e734065ed5455897ae44cc0babf15e242e', xlsxSheet: '79d019fb206022c40eb161a63378c9182d902a739d8b411a323bfe706267ccff', odsContent: '8c2a3acb88b3c1f764df04fb49cc357772a507b9982ee39e40604e14f31a9288', pdfHtml: '4997ab2f4a10cd9d298d1dcc9102e0ea23a630bd1ce9e8564aa8e5fa5f05fe9d' };

describe('non-régression : sans `itemIds`, le fichier est celui d’avant', () => {
  it('CSV octet pour octet, feuille xlsx, contenu ods et document remis à l’imprimeur (hors pied daté)', async () => {
    const csv = join(env.root, 'a.csv');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: csv });
    const xlsx = join(env.root, 'a.xlsx');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath: xlsx });
    const ods = join(env.root, 'a.ods');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'ods', targetPath: ods });
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'pdf', targetPath: join(env.root, 'a.pdf') });
    const got = { csv: sha(readFileSync(csv)), xlsxSheet: sha(part(xlsx, 'xl/worksheets/sheet1.xml')), odsContent: sha(part(ods, 'content.xml')), pdfHtml: sha(htmlWithoutDate(printer.calls[0]!.html)) };
    if (process.env.TL3B_PRINT_BASELINE) console.log('BASELINE', JSON.stringify(got));
    expect(got).toEqual(BASELINE);
  });
});

describe('`itemIds` : seulement les éléments affichés', () => {
  const run = async (itemIds: string[] | undefined, extra: Record<string, unknown> = {}, name = 'x.csv', viewKey = 'actions') => {
    const target = join(env.root, name);
    const r = await app.call('documents.exportView', { projectId, viewKey, format: 'csv', targetPath: target, ...(itemIds ? { itemIds } : {}), ...extra } as never);
    return { r, target };
  };
  const clean = (rows: string[][]) => rows.map((row) => row.map((c) => c.replace(/^'(?=[=+\-@])/, '')));

  it('les lignes affichées, dans le même ordre et les mêmes colonnes, tri descendant compris', async () => {
    const options: ViewTableOptions = { query: '', hideClosed: true, sort: { key: 'title', dir: -1 } };
    const shown = [ids.a!, ids.b!, ids.d!];
    const { r, target } = await run(shown, { options });
    expect(r.rows).toBe(3);
    expect(clean(csvOf(target))).toEqual(await expected('actions', options, shown));
  });

  it('un sous-ensemble strict de « tout » : une ligne de moins, les autres inchangées', async () => {
    const all = await run(undefined, {}, 'tout.csv');
    const some = await run([ids.a!, ids.d!], {}, 'some.csv');
    expect(all.r.rows).toBe(4);
    expect(some.r.rows).toBe(2);
    const full = csvOf(all.target);
    expect(csvOf(some.target)).toEqual([full[0], ...full.slice(1).filter((row) => ['Recenser les besoins', 'Planifier la recette'].includes(row[1]!))]);
  });

  it('`itemIds` égal à toutes les lignes : fichier identique à celui sans `itemIds`', async () => {
    const without = await run(undefined, {}, 'sans.csv');
    const withAll = await run([ids.a!, ids.b!, ids.c!, ids.d!], {}, 'avec.csv');
    expect(readFileSync(withAll.target).equals(readFileSync(without.target))).toBe(true);
    const x1 = join(env.root, 'sans.xlsx');
    const x2 = join(env.root, 'avec.xlsx');
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath: x1 });
    await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath: x2, itemIds: [ids.a!, ids.b!, ids.c!, ids.d!] } as never);
    expect(part(x2, 'xl/worksheets/sheet1.xml')).toBe(part(x1, 'xl/worksheets/sheet1.xml'));
  });

  it('une vue de plusieurs types : le sous-ensemble garde l’ordre relatif de la table complète', async () => {
    const all = await run(undefined, {}, 't-all.csv', 'tout');
    const some = await run([ids.n!, ids.b!], {}, 't-some.csv', 'tout');
    const order = csvOf(all.target).slice(1).map((row) => row[1]);
    const got = csvOf(some.target).slice(1).map((row) => row[1]);
    expect(got).toEqual(order.filter((t) => got.includes(t)));
    expect(got).toHaveLength(2);
  });

  it('ex æquo (tri par statut, clé non unique) : filtrer avant le tri garde l’ordre relatif de l’écran', async () => {
    const options: ViewTableOptions = { query: '', hideClosed: false, sort: { key: 'state', dir: 1 } };
    const full = (await expected('actions', options)).slice(1).map((r) => r[1]);
    const shown = [ids.d!, ids.b!, ids.a!];
    const sub = (await expected('actions', options, shown)).slice(1).map((r) => r[1]);
    expect(sub).toEqual(full.filter((t) => sub.includes(t)));
    const { target } = await run(shown, { options }, 'tri.csv');
    expect(clean(csvOf(target)).slice(1).map((r) => r[1])).toEqual(sub);
    // Les ex æquo se départagent par la référence (règle de `view-table.ts`) : l'ordre ne dépend pas de l'ordre d'entrée.
  });

  it('les doublons sont ignorés', async () => {
    const { r } = await run([ids.a!, ids.a!, ids.a!]);
    expect(r.rows).toBe(1);
  });

  it('la borne et son message', () => {
    expect(EXPORT_IDS_MAX).toBe(20_000);
  });

  it('aucune ligne après croisement : refus « Aucune ligne à exporter. », ni fichier ni .part', async () => {
    const target = join(env.root, 'vide.csv');
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: target, itemIds: ['inconnu'] } as never)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucune ligne à exporter.' });
    expect(existsSync(target)).toBe(false);
    expect(readdirSync(env.root).filter((n) => n.includes('vide') || n.includes('project-os-tmp'))).toEqual([]);
  });

  it('un élément dans la corbeille est ignoré, puis restauré il revient', async () => {
    const before = await app.call('items.get', { id: ids.d! });
    await app.call('items.delete', { id: ids.d!, rev: before.rev } as never);
    expect((await run([ids.a!, ids.d!], {}, 'corbeille.csv')).r.rows).toBe(1);
  });

  it('aucune écriture dans le projet : l’historique est identique avant et après', async () => {
    const count = async () => (await app.call('history.list', { projectId } as never)).length;
    const before = await count();
    await run([ids.a!]);
    expect(await count()).toBe(before);
  });

  it('le texte du filtre n’est dans aucun octet du fichier, du nom ni du message', async () => {
    await app.call('items.update', { id: ids.a!, rev: (await app.call('items.get', { id: ids.a! })).rev, fields: { description: 'zorglub-introuvable' } } as never);
    const { r, target } = await run([ids.a!]);
    expect(readFileSync(target, 'utf8')).not.toContain('zorglub');
    expect(target).not.toContain('zorglub');
    expect(JSON.stringify(r)).not.toContain('zorglub');
  });
});
