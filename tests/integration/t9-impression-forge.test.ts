/**
 * T9c, étape 9 — opérations forgées de `documents.exportBoardPdf` (leçon 2 de l'audit croisé) : 31 colonnes, 2 001 identifiants, identifiants
 * hostiles, noms de colonnes à sauts de ligne ou de 10 000 signes sont refusés en entier ; destinations forgées (nom réservé de Windows, « : »,
 * nom de programme, dossier de l'espace, lien symbolique, fichier existant non confirmé) refusées ; **rien n'est écrit sur le disque** et le port
 * d'impression n'est jamais appelé.
 */
import { existsSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let cardId: string;
const VIEW = 'tableau';

function method(): MethodDefinition {
  const def = noteMethod();
  def.views.push({ key: VIEW, label: 'Tableau', kind: 'kanban', typeKeys: ['action'], columns: ['ref', 'title'] });
  return def;
}

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  cardId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Une carte', fields: {} })).id;
});
afterEach(() => env.cleanup());

const col = (label = 'A', itemIds: string[] = [cardId]) => ({ label, itemIds });
const run = (params: Record<string, unknown>) => app.call('documents.exportBoardPdf', { projectId, viewKey: VIEW, columns: [col()], targetPath: join(env.root, 'ok.pdf'), ...params } as never);
const ls = () => readdirSync(env.root).sort();

async function refused(params: Record<string, unknown>, what: string) {
  const before = ls();
  await expect(run(params), what).rejects.toBeTruthy();
  expect(ls(), `${what} : rien d’écrit`).toEqual(before);
  expect(printer.calls, `${what} : port non appelé`).toHaveLength(0);
}

describe('bornes de l’appel : refusées en entier', () => {
  it('31 colonnes ; aucune colonne', async () => {
    await refused({ columns: Array.from({ length: 31 }, (_, i) => col(`C${i}`)) }, '31 colonnes');
    await refused({ columns: [] }, 'aucune colonne');
  });
  it('501 identifiants dans une colonne ; 2 001 identifiants en tout (en 5 colonnes de 400 + 1)', async () => {
    await refused({ columns: [col('A', Array.from({ length: 501 }, () => cardId))] }, '501 dans une colonne');
    const cols = Array.from({ length: 5 }, (_, i) => col(`C${i}`, Array.from({ length: i === 4 ? 401 : 400 }, () => cardId)));
    await refused({ columns: cols }, '2 001 identifiants');
  });
  it('2 000 identifiants au total : accepté par le contrat (la limite est « plus de 2 000 »)', async () => {
    const cols = Array.from({ length: 4 }, (_, i) => col(`C${i}`, Array.from({ length: 500 }, () => cardId)));
    const r = await run({ columns: cols });
    expect(r.cards).toBe(1); // la même carte n’est imprimée qu’une fois
    expect(printer.calls).toHaveLength(1);
  });
  it('identifiants hostiles : vide, trop long, objet, nombre, chaîne avec séparateur de chemin', async () => {
    for (const bad of ['', 'x'.repeat(65), '../../etc/passwd', 12, null, { id: 1 }]) await refused({ columns: [col('A', [bad as never])] }, `identifiant ${JSON.stringify(bad)}`);
  });
  it('noms de colonnes à saut de ligne, caractère de contrôle ou de 10 000 signes', async () => {
    for (const bad of ['A\nB', 'A\r', 'A\u0000B', 'A B', 'x'.repeat(10_000), 'x'.repeat(201)]) await refused({ columns: [col(bad)] }, `nom ${JSON.stringify(bad.slice(0, 12))}`);
  });
  it('clé inconnue dans l’appel ou dans une colonne ; vue vide ; projet mal formé', async () => {
    await refused({ extra: 1 }, 'clé inconnue');
    await refused({ columns: [{ label: 'A', itemIds: [cardId], cards: ['x'] }] }, 'clé inconnue dans une colonne');
    await refused({ viewKey: '' }, 'vue vide');
    await refused({ projectId: '' }, 'projet vide');
  });
});

describe('destinations forgées', () => {
  it('nom réservé de Windows, « : », nom de programme', async () => {
    for (const name of ['CON.pdf', 'nul', 'aux.pdf', 'a:b.pdf', 'tableau.pdf:flux', 'prog.exe', 'script.bat.pdf']) await refused({ targetPath: join(env.root, name) }, name);
  });
  it('chemin relatif, dossier à la place du fichier, dossier de l’espace', async () => {
    await refused({ targetPath: 'relatif.pdf' }, 'chemin relatif');
    await refused({ targetPath: env.root }, 'un dossier');
    const wsDir = join(env.workspacesDir, 'ws');
    await expect(run({ targetPath: join(wsDir, 'sortie.pdf') })).rejects.toBeTruthy();
    expect(existsSync(join(wsDir, 'sortie.pdf'))).toBe(false);
  });
  it('lien symbolique pendant : jamais suivi ni remplacé', async () => {
    symlinkSync(join(env.root, 'cible-absente'), join(env.root, 'lien.pdf'));
    const before = ls();
    await expect(run({ targetPath: join(env.root, 'lien.pdf'), overwrite: true })).rejects.toBeTruthy();
    expect(ls()).toEqual(before);
    expect(existsSync(join(env.root, 'cible-absente'))).toBe(false);
  });
  it('`overwrite: true` sur un fichier qui n’existe pas n’écrase rien et n’est pas un contournement ; sur un fichier existant non confirmé : CONFLICT', async () => {
    writeFileSync(join(env.root, 'existe.pdf'), 'ancien');
    await expect(run({ targetPath: join(env.root, 'existe.pdf') })).rejects.toMatchObject({ code: 'CONFLICT' });
    const r = await run({ targetPath: join(env.root, 'neuf.pdf'), overwrite: true });
    expect(r.replaced).toBe(false);
  });
  it('autre extension : « .pdf » est ajoutée, jamais écrit sous l’extension demandée', async () => {
    const r = await run({ targetPath: join(env.root, 'rapport.txt') });
    expect(r.path).toBe(join(env.root, 'rapport.txt.pdf'));
    expect(existsSync(join(env.root, 'rapport.txt'))).toBe(false);
  });
});
