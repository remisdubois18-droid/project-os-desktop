/**
 * ATQ-03 (audit du 21/12/2026) — par l'API réelle : une pièce de carte dont le nom inverse son affichage est refusée, rien n'est
 * déposé (ni ligne, ni fichier) ; témoin : la même pièce au nom honnête est jointe.
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CARD_FILE_TYPE_REFUSAL, DIRECTION_CONTROL_REFUSAL } from '../../src/core/domain/card-notes';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let scratch: string;
let itemId: string;
let wsDir: string;

beforeEach(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'atq03-'));
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'Pièces' });
  const projectId = (await app.call('projects.create', { name: 'Pièces', code: 'PIE', methodKey: 'builtin.simple' })).id;
  itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Carte' })).id;
});
afterEach(() => {
  env.cleanup();
  rmSync(scratch, { recursive: true, force: true });
});

describe('ATQ-03 — pièce au nom inversé', () => {
  it('« Rapport‮fdp.py » (affiché « Rapportyp.pdf ») : refus VALIDATION, rien n’est déposé ; « notes.txt » : jointe', async () => {
    const inverse = join(scratch, 'Rapport\u202efdp.py');
    writeFileSync(inverse, 'ITSF');
    await expect(app.call('cardfile.add', { itemId, sourcePath: inverse })).rejects.toMatchObject({ code: 'VALIDATION', message: DIRECTION_CONTROL_REFUSAL });
    expect((await app.call('cardfile.list', { itemId })).files).toEqual([]);
    const cards = join(wsDir, 'files', 'cards');
    expect(existsSync(cards) ? readdirSync(cards, { recursive: true }).filter((n) => String(n).includes('Rapport')) : []).toEqual([]);

    const honnete = join(scratch, 'notes.txt');
    writeFileSync(honnete, 'Notes');
    expect((await app.call('cardfile.add', { itemId, sourcePath: honnete })).files.map((f) => f.fileName)).toEqual(['notes.txt']);
  });

  it('types refusés à l’ajout (décision du 21/12) : aide, image disque, complément, connexion, paquet ; rien n’est déposé', async () => {
    for (const name of ['aide.chm', 'image.iso', 'disque.img', 'disque.vhd', 'disque.vhdx', 'complement.xll', 'serveur.rdp', 'paquet.msix', 'paquet.appx']) {
      const path = join(scratch, name);
      writeFileSync(path, 'contenu');
      await expect(app.call('cardfile.add', { itemId, sourcePath: path })).rejects.toMatchObject({ code: 'VALIDATION', message: CARD_FILE_TYPE_REFUSAL });
    }
    expect((await app.call('cardfile.list', { itemId })).files).toEqual([]);
    const cards = join(wsDir, 'files', 'cards');
    expect(existsSync(cards) ? readdirSync(cards, { recursive: true }).filter((n) => /\.(chm|iso|img|vhdx?|xll|rdp|msix|appx)$/.test(String(n))) : []).toEqual([]);
    // Témoin : un type non ouvert par l'application mais non refusé (script) reste joignable.
    const script = join(scratch, 'outil.py');
    writeFileSync(script, 'print(1)');
    expect((await app.call('cardfile.add', { itemId, sourcePath: script })).files.map((f) => f.fileName)).toEqual(['outil.py']);
  });
});
