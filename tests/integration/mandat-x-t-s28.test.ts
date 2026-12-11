/**
 * Mandat D-288, tranche x-t-essais (CH-379), situation 28 — réserve de recette suivie par un ticket GLPI repris par le profil CSV
 * (D-284), sur une application réelle (base temporaire). Fichiers GLPI **fabriqués** (`tests/fixtures/mandat-x-t/`).
 *
 * Situation : une réserve RS-1 est suivie par une action A-1 (lien simple, comme « Suivre ces réserves »). Le support ouvre dans GLPI
 * le ticket 312 sous le même titre. Le chef de projet importe l'export CSV de la recherche de tickets :
 * 1. premier export : le ticket 312 est rapproché de A-1 (même titre), son statut est repris ; aucun doublon ; le lien reste ;
 * 2. second export : le ticket a été renommé dans GLPI puis résolu : retrouvé par son numéro, sans doublon (numéro retenu au
 *    rapprochement par titre, x-c-connecteurs CH-388 ; écart 1 de x-t-essais). Un ticket créé par l'import est retrouvé de même ;
 * 3. panne (donnée manquante) : un export sans le ticket 312 ne supprime ni ne change A-1, le lien reste.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { applyToolProfile, TOOL_PROFILES } from '../../src/core/imports/profiles';
import { CHAIN_LINK_KIND } from '../../src/core/raid/treatments';
import { testEnv, type TestEnv } from '../helpers/backend';

const FIX = join(__dirname, '..', 'fixtures', 'mandat-x-t');
const GLPI = TOOL_PROFILES.find((p) => p.key === 'glpi')!;

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let reserve: Item;
let action: Item;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Recette' });
  projectId = (await app.call('projects.create', { name: 'Accueil du public', methodKey: 'builtin.phases' })).id;
  reserve = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Imprimante du hall non raccordée', fields: { description: 'Constatée à la recette du 30/10.' } });
  action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Raccorder l’imprimante du hall', fields: { responsable: 'Marie Martin' } });
  await app.call('links.create', { projectId, fromId: action.id, toId: reserve.id, kind: CHAIN_LINK_KIND });
});
afterEach(() => env.cleanup());

/** Import par le profil GLPI, comme l'assistant : aperçu, profil appliqué aux en-têtes, aperçu, exécution confirmée. */
async function importGlpi(file: string): Promise<ImportPreview> {
  const sourcePath = isAbsolute(file) ? file : join(FIX, file);
  const first = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });
  const applied = applyToolProfile(GLPI, first.columns.map((c) => c.header), first.targets);
  const settings = { mapping: applied.mapping, valueMappings: applied.valueMappings, externalSource: applied.source };
  const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
  expect(preview.problems).toEqual([]);
  await app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: preview.fingerprint });
  return preview;
}

/** Aperçu seul (rien n'est importé), avec le profil GLPI. */
async function previewGlpi(file: string): Promise<ImportPreview> {
  const sourcePath = join(FIX, file);
  const first = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });
  const applied = applyToolProfile(GLPI, first.columns.map((c) => c.header), first.targets);
  return app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings: { mapping: applied.mapping, valueMappings: applied.valueMappings, externalSource: applied.source } });
}

const actions = async () => (await app.call('items.list', { projectId, typeKeys: ['action'] })).filter((i) => !i.deletedAt);
const linkedToReserve = async () =>
  (await app.call('links.list', { projectId, kind: CHAIN_LINK_KIND })).filter((l) => l.toId === reserve.id || l.fromId === reserve.id).map((l) => (l.toId === reserve.id ? l.fromId : l.toId));

describe('S28 — réserve suivie par un ticket GLPI repris en CSV', () => {
  it('premier export : le ticket est rapproché de l’action de suivi, son statut repris, sans doublon', async () => {
    const preview = await importGlpi('glpi-s28-1.csv');
    const r312 = preview.rows.find((r) => r.line === 2)!;
    expect(r312.match).toMatchObject({ itemId: action.id, by: 'title' });
    const list = await actions();
    expect(list).toHaveLength(2); // A-1 et le ticket 313, créé
    expect(list.find((i) => i.id === action.id)).toMatchObject({ state: 'en_cours', title: 'Raccorder l’imprimante du hall' });
    expect(await linkedToReserve()).toEqual([action.id]);
  });

  // Écart 1 de x-t-essais, corrigé par x-c-connecteurs (CH-388) selon le choix provisoire de la coordination : après un
  // rapprochement par le titre, Project OS retient le numéro du ticket (résultat de la ligne du lot) ; renommé dans GLPI, le
  // ticket est retrouvé par son numéro, sans doublon ; son statut est repris, le titre suit celui de l'outil.
  it('second export, ticket renommé dans GLPI puis résolu : retrouvé par son numéro, sans doublon', async () => {
    await importGlpi('glpi-s28-1.csv');
    const preview = await importGlpi('glpi-s28-2.csv');
    const r312 = preview.rows.find((r) => r.line === 2)!;
    expect(r312.match).toMatchObject({ itemId: action.id, by: 'external' });
    expect(r312.status).toBe('update');
    const list = await actions();
    expect(list).toHaveLength(2);
    expect(list.find((i) => i.id === action.id)).toMatchObject({ title: "Raccorder l'imprimante du hall (bâtiment B)", origin: { kind: 'manual' } });
    expect(list.find((i) => i.id === action.id)!.state).not.toBe('en_cours');
    expect(list.filter((i) => i.origin.kind === 'import' && i.origin.externalKey === '312')).toHaveLength(0);
    expect(await linkedToReserve()).toEqual([action.id]);
  });

  // Le numéro est retenu même quand la ligne rapprochée ne change rien (« inchangée ») ; il est oublié avec le lot annulé.
  it('rapprochement par titre sans changement : numéro retenu ; lot annulé : numéro oublié avec lui', async () => {
    const dir = mkdtempSync(join(tmpdir(), 's28-'));
    const same = join(dir, 'glpi-s28-1-nouveau.csv');
    writeFileSync(same, readFileSync(join(FIX, 'glpi-s28-1.csv'), 'utf8').replace('"En cours (Attribué)"', '"Nouveau"'));
    const p1 = await importGlpi(same);
    expect(p1.rows.find((r) => r.line === 2)).toMatchObject({ status: 'unchanged', match: { itemId: action.id, by: 'title' } });
    const again = await previewGlpi('glpi-s28-2.csv');
    expect(again.rows.find((r) => r.line === 2)!.match).toMatchObject({ itemId: action.id, by: 'external' });
    const [batch] = await app.call('imports.list', { projectId });
    await app.call('imports.revert', { id: batch!.id, reason: 'Export erroné' });
    expect((await previewGlpi('glpi-s28-2.csv')).rows.find((r) => r.line === 2)!.match).toBeNull();
  });

  it('ticket créé par l’import (313), puis changé dans GLPI : retrouvé par son numéro, sans doublon', async () => {
    await importGlpi('glpi-s28-1.csv');
    const t313 = (await actions()).find((i) => i.origin.kind === 'import' && i.origin.externalKey === '313')!;
    const preview = await importGlpi('glpi-s28-3-sans-312.csv');
    expect(preview.rows.find((r) => r.line === 2)!.match).toMatchObject({ itemId: t313.id, by: 'external' });
    expect((await actions()).find((i) => i.id === t313.id)!.state).toBe('en_cours');
    expect(await actions()).toHaveLength(2);
  });

  it('panne : un export sans le ticket 312 ne supprime ni ne change l’action, le lien reste', async () => {
    await importGlpi('glpi-s28-1.csv');
    const before = (await actions()).find((i) => i.id === action.id)!;
    await importGlpi('glpi-s28-3-sans-312.csv');
    const after = (await actions()).find((i) => i.id === action.id)!;
    expect(after).toMatchObject({ rev: before.rev, state: 'en_cours', title: before.title });
    expect(await actions()).toHaveLength(2);
    expect(await linkedToReserve()).toEqual([action.id]);
  });
});
