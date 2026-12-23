/**
 * Dossiers créés pour un fichier qui n'est finalement pas gardé (D-490) : ils repartent. Sous Windows, `mkdir` rend le dossier créé avec le
 * préfixe « \\?\ » ; joué ici, car les autres systèmes ne le mettent pas (quatre refus de la recette Windows 51243727783).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const prefixe = vi.hoisted(() => ({ valeur: '' }));
vi.mock('node:fs/promises', async (original) => {
  const vrai = await original<typeof import('node:fs/promises')>();
  const mkdir = async (...a: Parameters<typeof vrai.mkdir>) => {
    const cree = await vrai.mkdir(...a);
    return cree === undefined || cree.startsWith('\\\\?\\') ? cree : `${prefixe.valeur}${cree}`;
  };
  return { ...vrai, mkdir, default: { ...vrai, mkdir } };
});

import { fieldsOf, folderIdOf } from '../../src/backend/shared/inspect';
import { stage, undo } from '../../src/backend/shared/publish';

const tick = { alive: () => undefined, late: () => false };
let racine: string;
beforeEach(() => (racine = mkdtempSync(join(tmpdir(), 'dossier-cree-'))));
afterEach(() => {
  prefixe.valeur = '';
  rmSync(racine, { recursive: true, force: true });
});

it.each([
  ['chemin ordinaire', ''],
  ['préfixe de Windows', '\\\\?\\'],
])('%s : les dossiers créés pour le fichier sont retirés avec lui', async (_cas, valeur) => {
  prefixe.valeur = valeur;
  const [dossier, source] = [join(racine, 'partage'), join(racine, 'source')];
  mkdirSync(dossier);
  writeFileSync(source, 'nous');
  const path = join(dossier, 'document', 'versions', 'a.txt');
  const temp = `${path}.project-os-tmp`;
  const sha256 = createHash('sha256').update('nous').digest('hex');
  const pose = await stage({ source, target: path, temp, dirs: [], sha256 }, tick);
  if (pose === 'changed') throw new Error('refus inattendu');
  expect(pose.made).toBe(join(dossier, 'document'));
  const id = folderIdOf(fieldsOf(statSync(dossier, { bigint: true })));
  expect((await undo({ op: 'put', path, temp, folder: dossier, id, dirs: [], ours: { sha256, mark: pose.mark }, old: null, made: pose.made }, tick)).state).toBe('done');
  expect(readdirSync(dossier)).toEqual([]);
});
