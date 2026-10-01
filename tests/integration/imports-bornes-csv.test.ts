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
      'Le fichier contient plus de 5\u202f000 lignes : la limite est de 5\u202f000 par import (lecture arrêtée après 10\u202f002 lignes du fichier).',
    ]);
    expect(p.rows).toEqual([]);
    expect(p.source).toMatchObject({ format: 'csv', dataRows: 0 });
    expect(p.counts.create).toBe(0);
    await expect(app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p.fingerprint })).rejects.toBeDefined();
  });

  it('CSV de 5 000 lignes accepté ; 5 001 lignes refusé ; lignes vides en fin acceptées (MC19-R-1), valeurs au-delà refusées au message exact', async () => {
    const ok = join(env.root, 'cinq-mille.csv');
    writeFileSync(ok, 'Intitulé\n' + Array.from({ length: 5000 }, (_, i) => `Tâche ${i}`).join('\n') + '\n');
    const pok = await preview(ok);
    expect(pok.problems).toEqual([]);
    expect(pok.counts.create).toBe(5000);

    const over = join(env.root, 'cinq-mille-un.csv');
    writeFileSync(over, 'Intitulé\n' + Array.from({ length: 5001 }, (_, i) => `Tâche ${i}`).join('\n') + '\n');
    const pover = await preview(over);
    expect(pover.problems).toEqual(['Le fichier contient plus de 5\u202f000 lignes : la limite est de 5\u202f000 par import (5\u202f001 lignes de données).']);
    expect(pover.rows).toEqual([]);

    const blanks = join(env.root, 'lignes-vides.csv');
    writeFileSync(blanks, 'Intitulé\n' + Array.from({ length: 5000 }, (_, i) => `Tâche ${i}`).join('\n') + '\n'.repeat(6001));
    const pb = await preview(blanks);
    expect(pb.problems).toEqual([]);
    expect(pb.counts.create).toBe(5000);

    // 4 000 lignes, 7 000 lignes vides, puis une valeur : refus exact (jamais « plus de 5 000 lignes »).
    const after = join(env.root, 'valeur-au-dela.csv');
    writeFileSync(after, 'Intitulé\n' + Array.from({ length: 4000 }, (_, i) => `Tâche ${i}`).join('\n') + '\n'.repeat(7000) + 'Tardive\n');
    expect((await preview(after)).problems).toEqual([
      'Le fichier compte plus de 10\u202f002 lignes écrites (lignes vides comprises), avec des valeurs au-delà : la lecture s’arrête là (4\u202f000 lignes de données lues ; limite de 5\u202f000 lignes de données par import). Retirez les lignes vides du fichier ou découpez-le.',
    ]);
  });

  it('feuille XLSX de 5 001 lignes refusée avant l’aperçu ; 5 000 lignes acceptées', async () => {
    const over = join(env.root, 'long.xlsx');
    writeXlsx(over, [{ name: 'Actions', rows: [['Intitulé'], ...Array.from({ length: 5001 }, (_, i) => [`Tâche ${i}`])] }]);
    const p = await preview(over);
    expect(p.problems).toEqual(['La feuille « Actions » contient plus de 5\u202f000 lignes : la limite est de 5\u202f000 par import (5\u202f001 lignes de données).']);
    expect(p.rows).toEqual([]);
    expect(p.source).toMatchObject({ format: 'xlsx', sheet: 'Actions', dataRows: 0 });

    const ok = join(env.root, 'juste.xlsx');
    writeXlsx(ok, [{ name: 'Actions', rows: [['Intitulé'], ...Array.from({ length: 5000 }, (_, i) => [`Tâche ${i}`])] }]);
    expect((await preview(ok)).problems).toEqual([]);
  });

  it('MC18-R-1, MC18-R-7 : XLSX de 200 000 lignes, feuille coupée avant son analyse, refus « lecture arrêtée » vrai', async () => {
    const big = join(env.root, 'tres-long.xlsx');
    writeXlsx(big, [{ name: 'Actions', rows: [['Intitulé'], ...Array.from({ length: 200_000 }, (_, i) => [i])] }]);
    const t0 = performance.now();
    const p = await preview(big);
    // Garde grossière (charge de la machine) ; la coupe elle-même est prouvée par le message : feuille lue entière,
    // le refus dirait « 200 000 lignes de données » (mutation sans `maxRows` détectée).
    expect(performance.now() - t0).toBeLessThan(3_000);
    expect(p.problems).toEqual([
      'La feuille « Actions » contient plus de 5\u202f000 lignes : la limite est de 5\u202f000 par import (lecture arrêtée après 10\u202f002 lignes de la feuille).',
    ]);
    expect(p.rows).toEqual([]);
  });

  it('MC20-R-1, MC20-R-2 : fin du CSV jugée par `parseCsv` (CR seuls, guillemets) ; valeur au dernier enregistrement lu', async () => {
    const data = Array.from({ length: 4000 }, (_, i) => `Tâche ${i}`);
    const expectRefused = async (name: string, text: string) => {
      const path = join(env.root, name);
      writeFileSync(path, text);
      const p = await preview(path);
      expect(p.problems).toEqual([expect.stringContaining('avec des valeurs au-delà')]);
      expect(p.counts.create).toBe(0);
    };
    // C2b : 20 notes entre guillemets avec un CR seul (fin de ligne pour `parseCsv`), « Total » juste après la coupe.
    const notes = data.map((t, i) => (i < 20 ? `${t};"note\rsuite"` : `${t};`));
    await expectRefused('c2b.csv', 'Intitulé;Note\n' + notes.join('\n') + '\n'.repeat(10_002 - 4001 + 1) + 'Total;4000\n');
    // C3 : valeur faite de guillemets, ou séparateur entre guillemets, après la coupe.
    for (const [k, v] of [['quotes', '""""'], ['sep', '";"']] as const) {
      await expectRefused(`c3-${k}.csv`, 'Intitulé\n' + data.join('\n') + '\n'.repeat(7000) + `${v}\n`);
    }
    // C4 (MC20-R-2) : valeur au 10 002e enregistrement, fin vide ensuite : accepté, comme le classeur de même forme.
    const c4 = join(env.root, 'c4.csv');
    writeFileSync(c4, 'Intitulé\n' + data.join('\n') + '\n'.repeat(10_002 - 4001) + 'Tardive\n' + '\n'.repeat(5000));
    const p4 = await preview(c4);
    expect(p4.problems).toEqual([]);
    expect(p4.counts.create).toBe(4001);
  });

  it('MC21-R-2 : C2 (lignes en CR seul, valeur juste après la coupe) refusé ; C1b (CSV tout en CR seul, fin vide) accepté', async () => {
    const data = Array.from({ length: 4000 }, (_, i) => `Tâche ${i}`);
    const crLines = 'Intitulé\r' + data.map((t) => `${t}\r`).join('');
    // C2 : en-tête et 4 000 lignes en CR seul, une ligne d'espace, 6 000 lignes vides en LF : « Tardive » est le 10 003e
    // enregistrement, juste après la coupe, suivi de 5 000 lignes vides en LF (MC22-R-1). L'ancienne règle `csvBlankTail`
    // (lignes comptées par « \n » seul) cherchait la fin 4 001 lignes trop loin, au milieu de ces lignes vides, et
    // perdait « Tardive » sans message ; sans ces 5 000 lignes, elle refusait aussi (ne trouvait pas assez de « \n »).
    const c2 = join(env.root, 'c2.csv');
    writeFileSync(c2, crLines + ' \n' + '\n'.repeat(6000) + 'Tardive\n' + '\n'.repeat(5000));
    const p2 = await preview(c2);
    expect(p2.problems).toEqual([expect.stringContaining('avec des valeurs au-delà')]);
    expect(p2.counts.create).toBe(0);
    // C1b : tout en CR seul, 7 000 lignes vides : fin vide, 4 000 lignes importées.
    const c1b = join(env.root, 'c1b.csv');
    writeFileSync(c1b, crLines + '\r'.repeat(7000));
    const p1b = await preview(c1b);
    expect(p1b.problems).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: c1b, typeKey: 'action', fingerprint: p1b.fingerprint });
    expect(batch.counts).toMatchObject({ created: 4000, error: 0 });
  });

  it('MC19-R-1 : classeur de 4 000 lignes mis en forme jusqu’à 20 000 lignes importé ; valeur au-delà : refus exact', async () => {
    const rows = [['Intitulé'], ...Array.from({ length: 4000 }, (_, i) => [`Tâche ${i}`]), ...Array.from({ length: 16_000 }, () => [null])];
    const formatted = join(env.root, 'mis-en-forme.xlsx');
    writeXlsx(formatted, [{ name: 'Actions', rows }]);
    const p = await preview(formatted);
    expect(p.problems).toEqual([]);
    expect(p.counts.create).toBe(4000);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: formatted, typeKey: 'action', fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 4000, error: 0 });

    const late = join(env.root, 'valeur-tardive.xlsx');
    writeXlsx(late, [{ name: 'Actions', rows: [...rows, ['Tardive']] }]);
    expect((await preview(late)).problems).toEqual([
      'La feuille « Actions » compte plus de 10\u202f002 lignes écrites (lignes vides comprises), avec des valeurs au-delà : la lecture s’arrête là (4\u202f000 lignes de données lues ; limite de 5\u202f000 lignes de données par import). Retirez la mise en forme ou les formules sous le tableau, ou copiez le tableau dans un nouveau classeur.',
    ]);
  });

  it('MC18-R-6 : CSV de 500 colonnes et 10 200 lignes (sous 10 Mo), refus « plus de 5 000 lignes » avant la borne de cellules', async () => {
    const wide = join(env.root, 'large.csv');
    const header = Array.from({ length: 500 }, (_, i) => (i === 0 ? 'Intitulé' : `C${i}`)).join(';');
    const row = Array.from({ length: 500 }, () => 'v').join(';');
    writeFileSync(wide, header + '\n' + `${row}\n`.repeat(10_200));
    const p = await preview(wide);
    expect(p.problems).toEqual([expect.stringContaining('lecture arrêtée après 10\u202f002 lignes du fichier')]);
  });
});
