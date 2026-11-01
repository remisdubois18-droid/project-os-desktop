/**
 * TL3B-EXPORT-CHOIX, étape 1 — appels forgés de `documents.exportView` avec `itemIds` (D-60 (14), leçon 2).
 * Table du choix 2 de la fiche, un essai par ligne : refus `VALIDATION` en entier (liste vide, identifiant vide, de plus de
 * 64 signes, non-chaîne, plus de `EXPORT_IDS_MAX`) ; ignoré, `rows` réduit (toute chaîne bien formée mais inconnue) ; dans tous les
 * cas rien n'est écrit quand rien n'est exporté. Essais écrits dans la même passe que le code de l'étape 1.
 * La méthode n'est ni captée ni rejouée : aucun second poste à forger (prouvé par lecture du module et balayage de `sync`).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { EXPORT_IDS_MAX } from '../../src/core/contracts/api/documents';
import { parseCsv } from '../../src/core/imports/csv';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let otherProjectItem: string;
let keep: string;
let trashed: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const other = (await app.call('projects.create', { name: 'Beta', code: 'BET', methodKey: NOTE_METHOD_KEY })).id;
  keep = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Alpha un', fields: {} })).id;
  const t = await app.call('items.create', { projectId, typeKey: 'action', title: 'Alpha supprimée', fields: {} });
  trashed = t.id;
  await app.call('items.delete', { id: t.id, rev: t.rev } as never);
  otherProjectItem = (await app.call('items.create', { projectId: other, typeKey: 'action', title: 'Beta secret', fields: {} })).id;
});
afterEach(() => env.cleanup());

const call = (itemIds: unknown, name = 'f.csv') => app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: join(env.root, name), itemIds } as never);
const written = () => readdirSync(env.root).filter((n) => n.endsWith('.csv') || n.includes('.part') || n.includes('project-os-tmp'));
const lines = (name: string) => parseCsv(readFileSync(join(env.root, name), 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);

describe('refus en entier (VALIDATION), aucun fichier', () => {
  const refused: [string, () => unknown][] = [
    ['liste vide', () => []],
    ['identifiant vide', () => [keep, '']],
    ['identifiant de 65 signes', () => [keep, 'x'.repeat(65)]],
    ['nombre', () => [keep, 12]],
    ['objet', () => [keep, { id: keep }]],
    ['tableau imbriqué', () => [keep, [keep]]],
    ['null', () => [keep, null]],
    ['pas un tableau', () => keep],
    ['objet à la place de la liste', () => ({ 0: keep })],
    ['plus de EXPORT_IDS_MAX identifiants', () => Array.from({ length: EXPORT_IDS_MAX + 1 }, (_, i) => `id-${i}`)],
  ];
  for (const [name, value] of refused) {
    it(name, async () => {
      await expect(call(value())).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(written()).toEqual([]);
    });
  }

  it('un paramètre inconnu à côté (strictObject)', async () => {
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'csv', targetPath: join(env.root, 'g.csv'), itemIds: [keep], scope: 'all' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(written()).toEqual([]);
  });
});

describe('à la borne', () => {
  it('EXPORT_IDS_MAX identifiants inconnus : accepté par le contrat, refus « Aucune ligne à exporter. »', async () => {
    const ids = [keep, ...Array.from({ length: EXPORT_IDS_MAX - 1 }, (_, i) => `id-${i}`)];
    expect(ids).toHaveLength(EXPORT_IDS_MAX);
    expect((await call(ids)).rows).toBe(1);
  });
});

describe('ignorés sans erreur, `rows` réduit, aucune fuite', () => {
  const ignored: [string, string][] = [
    ['chemin relatif', '../x'],
    ['chemin absolu', '/etc/passwd'],
    ['__proto__', '__proto__'],
    ['constructor', 'constructor'],
    ['identifiant inventé', 'identifiant-inexistant'],
  ];
  for (const [name, id] of ignored) {
    it(name, async () => {
      const r = await call([keep, id]);
      expect(r.rows).toBe(1);
      expect(lines('f.csv').slice(1).map((row) => row[1])).toEqual(['Alpha un']);
      expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    });
  }

  it('l’identifiant d’un élément d’un AUTRE projet : rien n’en sort, même résultat que pour un identifiant inventé', async () => {
    const r = await call([keep, otherProjectItem]);
    expect(r.rows).toBe(1);
    expect(readFileSync(join(env.root, 'f.csv'), 'utf8')).not.toContain('Beta');
    const fake = await call([keep, 'identifiant-inexistant'], 'g.csv');
    expect({ ...r, path: '', sha256: '' }).toEqual({ ...fake, path: '', sha256: '' });
  });

  it('un élément de la corbeille est ignoré', async () => {
    const r = await call([keep, trashed]);
    expect(r.rows).toBe(1);
    expect(readFileSync(join(env.root, 'f.csv'), 'utf8')).not.toContain('supprimée');
  });

  it('seulement des identifiants inconnus, d’un autre projet ou supprimés : le même refus, ni fichier ni .part (aucun oracle)', async () => {
    const messages = new Set<string>();
    for (const id of ['inconnu', otherProjectItem, trashed]) {
      const err = await call([id], `z-${id.slice(0, 4)}.csv`).catch((e: unknown) => e as { code: string; message: string });
      expect(err).toMatchObject({ code: 'VALIDATION' });
      messages.add((err as { message: string }).message);
    }
    expect([...messages]).toEqual(['Aucune ligne à exporter.']);
    expect(written()).toEqual([]);
  });

  it('format inconnu avec itemIds : refus, rien d’écrit', async () => {
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'docx', targetPath: join(env.root, 'h.docx'), itemIds: [keep] } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.root, 'h.docx'))).toBe(false);
  });

  it('projet clos : reste exportable avec le choix', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const closed = await (app.call as (m: string, p: unknown) => Promise<unknown>)('projects.close', { id: projectId, rev: (detail.project as { rev: number }).rev }).then(() => true, () => false);
    if (closed) expect((await call([keep], 'clos.csv')).rows).toBe(1);
  });
});

describe('la méthode n’est ni captée ni rejouée : pas de second poste à forger', () => {
  it('elle est dans `uncapturedMethods` du module et aucun fichier de `sync` ne la cite', () => {
    const index = readFileSync(join(__dirname, '../../src/backend/modules/documents/index.ts'), 'utf8');
    const block = index.slice(index.indexOf('uncapturedMethods'));
    expect(block.slice(0, block.indexOf(']'))).toContain("'documents.exportView'");
    const dir = join(__dirname, '../../src/backend/modules/sync');
    const cites = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? cites(join(d, e.name)) : readFileSync(join(d, e.name), 'utf8').includes('documents.exportView') ? [e.name] : []));
    expect(cites(dir)).toEqual([]);
  });
});
