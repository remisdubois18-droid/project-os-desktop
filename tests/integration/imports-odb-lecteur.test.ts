/**
 * Import d'une base LibreOffice (.odb) par le lecteur de Project OS (D-751), sur tout poste, Windows compris : aperçu sans
 * écriture, import en une fois, source gardée, provenance, retour en arrière. La page isolée est jouée par
 * `tests/e2e/odb-lecteur-isole.spec.ts` ; ici, le même code lit sur place.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import * as odbReader from '../../src/backend/modules/imports/odb';
import { integratedOdbStatus, readOdbIntegrated, registerOdbPageReader } from '../../src/backend/modules/imports/odb-integrated';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { cheminOdb, odbModifiee } from '../helpers/base-odb';
import { octetsImportes } from '../helpers/magasin';

describe('import d’une base LibreOffice par Project OS', () => {
  let env: TestEnv, app: BackendApp, projectId: string;
  const params = (sourcePath: string, sheet: string, mapping: string[]) => ({ target: { projectId }, typeKey: 'action', sourcePath, settings: { sheet, mapping } });
  /** Table des petites bases livrées avec l'application : ID, NAME, NULLABLE, EMPTY, AMOUNT, ACTIVE, DAY. */
  const people = (moteur: string) => params(resolve(`resources/odb/probes/${moteur}.odb`), 'PEOPLE', ['', 'title', 'field:description', '', 'field:montant_odb', 'field:actif_odb', 'field:debut']);
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'odb'), name: 'ODB fictif' });
    const method = pilotageSimpleMethod();
    const fields = method.objectTypes.find((t) => t.key === 'action')!.fields;
    fields.find((f) => f.key === 'description')!.defaultValue = 'Défaut à ne pas injecter pour une case vide';
    fields.push({ key: 'montant_odb', label: 'Montant', type: 'number' }, { key: 'actif_odb', label: 'Actif', type: 'boolean' });
    await app.call('methods.importDefinition', { definition: method });
    projectId = (await app.call('projects.create', { name: 'Tables ODB', methodKey: method.key })).id;
    // Sur un Debian 13 avec LibreOffice, l'autre lecteur répondrait : c'est celui-ci qui est éprouvé.
    vi.spyOn(odbReader, 'readOdb').mockImplementation((content, settings) => readOdbIntegrated(content, settings));
    vi.spyOn(odbReader, 'odbStatus').mockImplementation(async () => integratedOdbStatus());
  });
  afterEach(() => {
    registerOdbPageReader(null);
    vi.restoreAllMocks();
    env.cleanup();
  });
  const items = () => app.call('items.list', { projectId });

  it('rien à installer : le lecteur est annoncé prêt', async () => {
    expect(await app.call('imports.odbStatus')).toMatchObject({ state: 'available', code: 'AVAILABLE', component: { isolationProfile: 'sealed-page-v1' } });
  });

  it.each(['hsqldb', 'firebird'])('%s : aperçu sans écriture, import, provenance et retour en arrière (formats:odb:import)', async (moteur) => {
    const p = people(moteur), original = readFileSync(p.sourcePath);
    const preview = await app.call('imports.preview', p);
    expect(preview.problems).toEqual([]);
    expect(preview.source).toMatchObject({ format: 'odb', dataRows: 2, sheet: 'PEOPLE', odb: { fileFormat: `odb-${moteur}`, engine: `project-os-${moteur}`, isolationProfile: 'sealed-page-v1' } });
    expect(await items()).toEqual([]);
    const batch = await app.call('imports.execute', { ...p, fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 2, error: 0 });
    const elodie = (await items()).find((i) => i.title === 'Élodie fictive')!;
    expect(elodie.fields).toMatchObject({ debut: '2026-10-12', montant_odb: 123.45, actif_odb: true });
    expect(elodie.fields).not.toHaveProperty('description');
    expect(readFileSync(p.sourcePath)).toEqual(original);
    expect(octetsImportes(app, batch.id)).toEqual(original);
    const history = app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'import' AND entity_id = ?", batch.id);
    expect(JSON.parse(history!.data).odb).toEqual(preview.source.odb);
    await app.call('imports.revert', { id: batch.id, reason: 'Retour arrière ODB fictif' });
    expect(await items()).toEqual([]);
  });

  it('colonne qui ne se lit pas : à écarter avant tout import, puis l’import passe', async () => {
    const chemin = resolve(cheminOdb('lecteur-ferme'));
    const colonnes = (heure: string) => params(chemin, 'Sujets', ['', '', 'title', '', '', '', '', '', '', '', heure, '', '']);
    const avecHeure = colonnes('field:description');
    const refusee = await app.call('imports.preview', avecHeure);
    await expect(app.call('imports.execute', { ...avecHeure, fingerprint: refusee.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await items()).toEqual([]);
    expect(await app.call('imports.list', { projectId })).toEqual([]);
    const sansHeure = colonnes('');
    const acceptee = await app.call('imports.preview', sansHeure);
    await app.call('imports.execute', { ...sansHeure, fingerprint: acceptee.fingerprint });
    expect((await items()).map((i) => i.title).sort()).toEqual(['ab', 'é']);
  });

  it('fichier changé entre l’aperçu et l’import : rien n’est écrit', async () => {
    const sourcePath = join(env.root, 'change.odb');
    writeFileSync(sourcePath, readFileSync('resources/odb/probes/hsqldb.odb'));
    const p = { ...people('hsqldb'), sourcePath }, preview = await app.call('imports.preview', p);
    writeFileSync(sourcePath, readFileSync('resources/odb/probes/firebird.odb'));
    await expect(app.call('imports.execute', { ...p, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await items()).toEqual([]);
  });

  it('fichier refusé : la phrase dit quoi faire, sans clé technique', async () => {
    const sourcePath = join(env.root, 'journal.odb');
    writeFileSync(sourcePath, odbModifiee('lecteur-ouvert', { 'database/log': (t) => `${t}MERGE INTO "Notes" USING "Vide"\n` }));
    const refus = await app.call('imports.preview', params(sourcePath, 'Notes', ['', 'title'])).then(() => null, (e: Error) => e);
    expect(refus?.message).toContain('Ouvrez-la dans LibreOffice Base');
    expect(refus?.message).not.toMatch(/[A-Z]{2,}_[A-Z]/);
    expect(await items()).toEqual([]);
  });

  it('page isolée arrêtée : refus, jamais de lecture hors du bac à sable', async () => {
    let appels = 0;
    registerOdbPageReader(async () => { appels += 1; return { ok: false, reason: 'timeout' }; });
    await expect(app.call('imports.preview', people('hsqldb'))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(appels).toBe(1);
  });
});
