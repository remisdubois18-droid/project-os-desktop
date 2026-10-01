/**
 * EC-58 (MC17-EC58-1, lot du chantier R) : un CSV ou une feuille XLSX de plus de 5 000 lignes est refusé tôt, lecture
 * bornée (`readTable(…, { maxRecords })`), avant le plan et l'aperçu ; le refus est le seul problème affiché.
 * Borne choisie : 2 × (5 000 + 1) = 10 002 enregistrements lus, lignes vides comprises (choix réversible, à revoir).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { writeXlsx } from '../fixtures/imports/xlsx-builder';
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

const preview = (sourcePath: string, settings?: ImportSettings) =>
  app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', ...(settings ? { settings } : {}) });

describe('import d’un tableau trop long (EC-58)', () => {
  it('CSV de 9,5 Mo d’une colonne (4 750 000 lignes) : refusé vite, lecture arrêtée à 10 002 lignes, seul problème', async () => {
    const path = join(env.root, 'une-colonne.csv');
    writeFileSync(path, 'Intitulé\n' + 'a\n'.repeat(4_750_000));
    const t0 = performance.now();
    const p = await preview(path);
    expect(performance.now() - t0).toBeLessThan(3_000);
    expect(p.problems).toEqual([
      'Le fichier contient plus de 5000 lignes : la limite est de 5000 par import (lecture arrêtée après 10002 lignes du fichier).',
    ]);
    expect(p.rows).toEqual([]);
    expect(p.source).toMatchObject({ format: 'csv', dataRows: 0 });
    expect(p.counts.create).toBe(0);
    await expect(app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p.fingerprint })).rejects.toBeDefined();
  });

  it('CSV de 5 000 lignes accepté ; 5 001 lignes refusé ; 5 000 lignes suivies de 6 000 lignes vides refusé (borne)', async () => {
    const ok = join(env.root, 'cinq-mille.csv');
    writeFileSync(ok, 'Intitulé\n' + Array.from({ length: 5000 }, (_, i) => `Tâche ${i}`).join('\n') + '\n');
    const pok = await preview(ok);
    expect(pok.problems).toEqual([]);
    expect(pok.counts.create).toBe(5000);

    const over = join(env.root, 'cinq-mille-un.csv');
    writeFileSync(over, 'Intitulé\n' + Array.from({ length: 5001 }, (_, i) => `Tâche ${i}`).join('\n') + '\n');
    const pover = await preview(over);
    expect(pover.problems).toEqual(['Le fichier contient plus de 5000 lignes : la limite est de 5000 par import (5001 lignes de données).']);
    expect(pover.rows).toEqual([]);

    const blanks = join(env.root, 'lignes-vides.csv');
    writeFileSync(blanks, 'Intitulé\n' + Array.from({ length: 5000 }, (_, i) => `Tâche ${i}`).join('\n') + '\n'.repeat(6001));
    expect((await preview(blanks)).problems).toEqual([expect.stringContaining('lecture arrêtée après 10002 lignes du fichier')]);
  });

  it('feuille XLSX de 5 001 lignes refusée avant l’aperçu ; 5 000 lignes acceptées', async () => {
    const over = join(env.root, 'long.xlsx');
    writeXlsx(over, [{ name: 'Actions', rows: [['Intitulé'], ...Array.from({ length: 5001 }, (_, i) => [`Tâche ${i}`])] }]);
    const p = await preview(over);
    expect(p.problems).toEqual(['La feuille « Actions » contient plus de 5000 lignes : la limite est de 5000 par import (5001 lignes de données).']);
    expect(p.rows).toEqual([]);
    expect(p.source).toMatchObject({ format: 'xlsx', sheet: 'Actions', dataRows: 0 });

    const ok = join(env.root, 'juste.xlsx');
    writeXlsx(ok, [{ name: 'Actions', rows: [['Intitulé'], ...Array.from({ length: 5000 }, (_, i) => [`Tâche ${i}`])] }]);
    expect((await preview(ok)).problems).toEqual([]);
  });
});
