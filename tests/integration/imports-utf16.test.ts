/**
 * EC-45 (lot R6 du chantier R) : l'UTF-16 vérifié de bout en bout pour l'import d'un tableau (UC-06).
 * Fichier « Texte Unicode » d'un tableur (UTF-16 LE avec BOM, tabulations) : aperçu sans écriture, exécution avec la
 * même empreinte, objets créés avec leurs accents, lot tracé avec l'encodage lu, relance identique rapprochée.
 * Limite (non levée ici, `encoding.ts` hors des fichiers de R) : l'UTF-16 BE et l'UTF-16 sans BOM ne sont pas décodés ;
 * l'aperçu le signale par un problème bloquant (octets nuls), aucune écriture.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview, ImportSettings } from '../../src/core/contracts/api/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const TEXT = ['Intitulé\tResponsable\tÉchéance', 'Réunion de lancement\tGaëlle Çelik\t15/10/2026', 'Étude « œuvre » 🙂\tZoë\t20/10/2026', ''].join('\r\n');

function utf16le(text: string, bom = true): Buffer {
  const body = Buffer.from(text, 'utf16le');
  return bom ? Buffer.concat([Buffer.from([0xff, 0xfe]), body]) : body;
}

function utf16be(text: string): Buffer {
  const le = Buffer.from(text, 'utf16le');
  const be = Buffer.alloc(le.length);
  for (let i = 0; i + 1 < le.length; i += 2) {
    be[i] = le[i + 1]!;
    be[i + 1] = le[i]!;
  }
  return Buffer.concat([Buffer.from([0xfe, 0xff]), be]);
}

const preview = (sourcePath: string, settings?: ImportSettings) =>
  app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', ...(settings ? { settings } : {}) });
const execute = (sourcePath: string, p: ImportPreview, settings?: ImportSettings) =>
  app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', fingerprint: p.fingerprint, ...(settings ? { settings } : {}) });

describe('import UTF-16 de bout en bout (EC-45)', () => {
  it('UTF-16 LE avec BOM : aperçu, exécution, objets et lot fidèles', async () => {
    const path = join(env.root, 'texte-unicode.txt');
    writeFileSync(path, utf16le(TEXT));
    const itemsBefore = (await app.call('items.list', { projectId })).length;

    const p = await preview(path);
    expect(p.source).toMatchObject({ format: 'csv', encoding: 'utf-16le', encodingDetected: true, bom: true, delimiter: '\t', dataRows: 2 });
    expect(p.columns.map((c) => c.header)).toEqual(['Intitulé', 'Responsable', 'Échéance']);
    expect(p.columns.map((c) => c.target)).toEqual(['title', 'field:responsable', 'field:echeance']);
    expect(p.problems).toEqual([]);
    expect(p.counts.create).toBe(2);
    expect((await app.call('items.list', { projectId })).length).toBe(itemsBefore); // aperçu : aucune écriture

    // Encodage imposé : le BOM UTF-16 reste prioritaire (sans ambiguïté), même aperçu.
    const forced = await preview(path, { encoding: 'windows-1252' });
    expect(forced.source.encoding).toBe('utf-16le');
    expect(forced.rows.map((r) => r.title)).toEqual(p.rows.map((r) => r.title));

    const batch = await execute(path, p);
    expect(batch).toMatchObject({ encoding: 'utf-16le', delimiter: '\t', counts: { created: 2, error: 0 } });
    const items = (await app.call('items.list', { projectId })).filter((i) => i.typeKey === 'action');
    const byTitle = new Map(items.map((i) => [i.title, i]));
    expect(byTitle.get('Réunion de lancement')?.fields).toMatchObject({ responsable: 'Gaëlle Çelik', echeance: '2026-10-15' });
    expect(byTitle.get('Étude « œuvre » 🙂')?.fields).toMatchObject({ responsable: 'Zoë', echeance: '2026-10-20' });

    // Relance du même fichier : rapprochement par titre, rien de dupliqué.
    const again = await preview(path);
    expect(again.counts).toMatchObject({ create: 0, unchanged: 2 });
  });

  it('limites constatées : UTF-16 BE et UTF-16 sans BOM non reconnus (signalés, jamais importés)', async () => {
    const be = join(env.root, 'be.txt');
    writeFileSync(be, utf16be(TEXT));
    const pBe = await preview(be);
    expect(pBe.source.encoding).not.toBe('utf-16le');
    expect(pBe.rows.some((r) => r.title === 'Réunion de lancement')).toBe(false);
    expect(pBe.counts.create).toBe(0);
    expect(pBe.problems).toContainEqual(expect.stringContaining('UTF-16'));

    const noBom = join(env.root, 'sans-bom.txt');
    writeFileSync(noBom, utf16le(TEXT, false));
    const pNoBom = await preview(noBom);
    expect(pNoBom.rows.some((r) => r.title === 'Réunion de lancement')).toBe(false);
    expect(pNoBom.counts.create).toBe(0);
    expect(pNoBom.problems).toContainEqual(expect.stringContaining('UTF-16'));
    // Exécution refusée : un problème bloquant empêche toute écriture.
    await expect(execute(noBom, pNoBom)).rejects.toBeDefined();
  });
});
