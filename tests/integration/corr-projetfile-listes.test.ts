/**
 * CORR-PROJETFILE-LISTES (UC-42, UC-16) — un fichier du projet signé par une personne reconnue dont une case (`checklist_items`)
 * désigne la liste (`checklist_lists`) d'une autre carte est refusé EN ENTIER : à l'aperçu et au tirage (`apply`) chez un second
 * poste (Marie), à l'aperçu chez l'auteur (Paul). Rien n'est écrit. Le même fichier sans l'incohérence est accepté ; une case sans
 * liste (`list_id` vide) reste acceptée. Fichiers fabriqués puis resignés par les aides de F1A/F1B (`forge`, `setForgeSigner`).
 */
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PROJECT_FILE_PHRASES } from '../../src/core/contracts/project-file';
import { cell, forge, hostileKit, setCell, signerOf, spaceFingerprint, splitFile, table, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

let kit: Kit;
let env: TestEnv;
let a: BackendApp;
let b: BackendApp;
let base: Buffer;

beforeAll(async () => {
  kit = await hostileKit();
  ({ env, a, b } = kit);
  // Deux cartes du projet, chacune avec sa liste et ses cases (la graine en a déjà une).
  const x = await call(a, 'items.create', { projectId: kit.seed.projectId, typeKey: 'action', title: 'Carte X' });
  const y = await call(a, 'items.create', { projectId: kit.seed.projectId, typeKey: 'action', title: 'Carte Y' });
  await call(a, 'checklist.add', { itemId: x.id, text: 'Case de X' });
  await call(a, 'checklist.add', { itemId: y.id, text: 'Case de Y' });
  const path = `${env.root}/recus/base.posprojet`;
  await call(a, 'projectfile.build', { projectId: kit.seed.projectId, filePath: path, plain: true });
  base = (await import('node:fs')).readFileSync(path);
}, 180_000);
afterAll(() => env?.cleanup());

/** Une case d'une carte, la liste d'une autre : la case est rangée dans la liste de l'autre carte. */
const mixLists = (_body: any, _h: any): void => {
  const items = table(_body, 'checklist_items');
  const lists = table(_body, 'checklist_lists');
  const row = items.rows.findIndex((r) => r[items.columns.indexOf('item_id')] !== undefined);
  const myItem = cell(items, row, 'item_id');
  const foreign = lists.rows.findIndex((r) => r[lists.columns.indexOf('item_id')] !== myItem);
  expect(foreign, 'le jeu d’essai doit porter au moins deux cartes avec une liste').toBeGreaterThanOrEqual(0);
  setCell(items, row, 'list_id', cell(lists, foreign, 'id'));
};
const noList = (body: any): void => {
  const items = table(body, 'checklist_items');
  items.rows.forEach((_r, i) => setCell(items, i, 'list_id', null));
};

const shaOf = (bytes: Buffer): string => createHash('sha256').update(splitFile(bytes).bodyText).digest('hex');

async function refusedEverywhere(bytes: Buffer, name: string): Promise<void> {
  const path = kit.put(bytes, name);
  // Chez le second poste : aperçu, puis tirage.
  const dbB = b.requireSession().db;
  const before = spaceFingerprint(dbB);
  const e = await call(b, 'projectfile.inspect', { filePath: path }).then(() => null, (x) => x);
  expect(e, 'aperçu : le fichier aurait dû être refusé').not.toBeNull();
  expect(e.details?.reason).toBe('hostile');
  expect(e.message).toBe(PROJECT_FILE_PHRASES.hostile);
  const t = await call(b, 'projectfile.apply', { filePath: path, expected: { bodySha256: shaOf(bytes), signerFingerprint: await signerOf(b, path) } }).then(() => null, (x) => x);
  expect(t, 'tirage : le fichier aurait dû être refusé').not.toBeNull();
  expect(t.details?.reason).toBe('hostile');
  expect(spaceFingerprint(dbB)).toBe(before);
  expect(await call(b, 'projects.list', {})).not.toEqual(expect.arrayContaining([expect.objectContaining({ code: 'DEM' })]));
  // Chez l'auteur (le projet y est déjà) : même refus.
  const dbA = a.requireSession().db;
  const beforeA = spaceFingerprint(dbA);
  const ea = await call(a, 'projectfile.inspect', { filePath: path }).then(() => null, (x) => x);
  expect(ea?.details?.reason).toBe('hostile');
  expect(spaceFingerprint(dbA)).toBe(beforeA);
}

describe('CORR-PROJETFILE-LISTES', () => {
  it('le fichier de base (cases dans la liste de leur carte) est accepté', async () => {
    const r = await call(b, 'projectfile.inspect', { filePath: kit.put(base, 'base-ok.posprojet') });
    expect(r.canApply).toBe(true);
  });
  it('une case dont la liste est celle d’une autre carte : fichier refusé en entier (aperçu, tirage, auteur), rien d’écrit', async () => {
    await refusedEverywhere(forge(base, mixLists), 'liste-croisee.posprojet');
  });
  it('une case sans liste reste acceptée', async () => {
    const r = await call(b, 'projectfile.inspect', { filePath: kit.put(forge(base, noList), 'sans-liste.posprojet') });
    expect(r.canApply).toBe(true);
  });
  it('le fichier de base reste acceptable après les refus (aucun effet de bord)', async () => {
    const r = await call(b, 'projectfile.inspect', { filePath: kit.put(base, 'base-ok-2.posprojet') });
    expect(r.canApply).toBe(true);
  });
});
