/**
 * EC-45 (lot R6 du chantier R) : l'UTF-16 vérifié de bout en bout pour l'import d'un tableau (UC-06).
 * Fichier « Texte Unicode » d'un tableur (UTF-16 LE avec BOM, tabulations) : aperçu sans écriture, exécution avec la
 * même empreinte, objets créés avec leurs accents, lot tracé avec l'encodage lu, relance identique rapprochée.
 * Anomalies QA-01 et QA-02 (chantier Q, corrigées au lot R6) : UTF-16 BE avec BOM et UTF-16 LE ou BE sans BOM
 * reconnus et importés ; octets nuls au motif ambigu ou encodage imposé contre le motif : problème bloquant, aucune
 * écriture, jamais une lecture silencieuse de travers.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview, ImportSettings } from '../../src/core/contracts/api/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { IMPORT_FICHIER_ILLISIBLE } from '../helpers/w4-6-textes';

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

  it('QA-01, QA-02 : UTF-16 BE avec BOM, LE et BE sans BOM reconnus, importés sans perte', async () => {
    const cases: [string, Buffer, string, boolean][] = [
      ['be.txt', utf16be(TEXT), 'utf-16be', true],
      ['le-sans-bom.txt', utf16le(TEXT, false), 'utf-16le', false],
      ['be-sans-bom.txt', utf16be(TEXT).subarray(2), 'utf-16be', false],
    ];
    for (const [name, bytes, encoding, bom] of cases) {
      const path = join(env.root, name);
      writeFileSync(path, bytes);
      const p = await preview(path);
      expect(p.source).toMatchObject({ encoding, bom, encodingDetected: true, delimiter: '\t' });
      expect(p.problems).toEqual([]);
      expect(p.rows.map((r) => r.title)).toEqual(['Réunion de lancement', 'Étude « œuvre » 🙂']);
    }
    // Import d'un fichier sans BOM : l'exécution relit le fichier avec la même détection (même empreinte).
    const path = join(env.root, 'le-sans-bom.txt');
    const batch = await execute(path, await preview(path));
    expect(batch).toMatchObject({ encoding: 'utf-16le', counts: { created: 2, error: 0 } });
    // Réglages confirmés du lot : l'encodage UTF-16 (détecté, sans ambiguïté) n'est jamais enregistré comme choix
    // imposé (mutation M22).
    expect(batch.settings.encoding).toBeUndefined();
    const bePath = join(env.root, 'be-autres.txt');
    writeFileSync(bePath, utf16be(TEXT.replace('Réunion de lancement', 'Réunion de clôture').replace('Étude', 'Bilan')));
    const beBatch = await execute(bePath, await preview(bePath));
    expect(beBatch).toMatchObject({ encoding: 'utf-16be' });
    expect(beBatch.settings.encoding).toBeUndefined();
  });

  it('octets nuls au motif ambigu, ou encodage imposé contre le motif : signalé, jamais importé', async () => {
    // Motif ambigu : texte chinois en UTF-16 LE (peu d'octets nuls) puis bloc binaire.
    const ambiguous = join(env.root, 'ambigu.txt');
    writeFileSync(ambiguous, Buffer.concat([Buffer.from('标题\t负责人\r\n任务\t张三\r\n', 'utf16le'), Buffer.from([0, 0, 0, 1, 2, 0])]));
    const pa = await preview(ambiguous);
    expect(pa.problems).toEqual([IMPORT_FICHIER_ILLISIBLE]);
    expect(pa.source).toMatchObject({ encoding: null, encodingDetected: false, dataRows: 0 });
    expect(pa.rows).toEqual([]);

    // QA-05 (cas de la revue MC11) : UTF-16 LE sans BOM à majorité cyrillique, motif ambigu : même refus, rien d'affiché.
    const cyr = join(env.root, 'cyrillique.txt');
    writeFileSync(cyr, utf16le('Заголовок\tОтветственный\r\nЗадача первая\tИван Петров\r\nЗадача вторая\tМария\r\n', false));
    const pc = await preview(cyr);
    // MC12-R-3 : seul le refus, ni « fichier vide » ni invitation à associer une colonne.
    expect(pc.problems).toEqual([IMPORT_FICHIER_ILLISIBLE]);
    expect(pc.source).toMatchObject({ encoding: null, encodingDetected: false, dataRows: 0 });
    expect(pc.rows).toEqual([]);
    await expect(execute(ambiguous, pa)).rejects.toBeDefined();

    // Encodage imposé (Windows-1252) sur un UTF-16 sans BOM : le motif n'est pas appliqué, le fichier est signalé.
    const noBom = join(env.root, 'sans-bom.txt');
    writeFileSync(noBom, utf16le(TEXT, false));
    const forced = await preview(noBom, { encoding: 'windows-1252' });
    // QA-05 : ni encodage ni lignes affichés à côté du refus.
    expect(forced.source).toMatchObject({ encoding: null, encodingDetected: false, delimiter: null, dataRows: 0 });
    expect(forced.rows).toEqual([]);
    expect(forced.problems).toContainEqual(IMPORT_FICHIER_ILLISIBLE);
    expect(forced.counts.create).toBe(0);
  });
});
