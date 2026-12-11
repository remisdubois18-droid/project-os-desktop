/**
 * Mandat D-288, tranche x-c-connecteurs (CH-388) — application réelle, base temporaire, outils simulés (aucun outil réel).
 *
 * - S35-a : un élément repris d'un outil porte le nom de l'outil (`origin.tool`) ; la fiche dit « Repris de … le … ».
 * - S35-c : après un échec, l'historique (et le résumé de la connexion) donne la cause classée et si elle est temporaire ;
 *   une lecture impossible au moment d'« Appliquer » est inscrite à l'historique ; un rejeu ne crée aucun doublon ; aucun
 *   secret dans la cause.
 * - S36-b : deux fournisseurs simulés (export Redmine puis export OpenProject ; tableur d'un prestataire puis d'un autre) :
 *   rien n'est dupliqué ni perdu, la provenance dit le nouveau fournisseur pour ce qui vient de lui. Pour deux sources
 *   entrantes (connexions directes Redmine puis OpenProject), les éléments déjà repris sont rapprochés par leur titre au
 *   premier échange de la nouvelle connexion (D-310 Q9) : essai `mandat-x-c-titre.test.ts`.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { applyToolProfile, TOOL_PROFILES } from '../../src/core/imports/profiles';
import { startSimulatedWebdav, type SimulatedWebdav } from '../helpers/simulated/webdav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'mot-de-passe-application-SIMULE';
const PATH = '/dav/equipe/prestataire.csv';
const CONFIG: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };

let dav: SimulatedWebdav;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeAll(async () => {
  dav = await startSimulatedWebdav();
});
afterAll(() => dav.close());
beforeEach(async () => {
  dav.files.clear();
  dav.log.length = 0;
  dav.set({ auth: `basic:claire:${PASSWORD}`, failNext: {}, delayMs: 0, noEtag: false, redirect: false, slowBodyMs: 0, hooks: {} });
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Recette' });
  projectId = (await app.call('projects.create', { name: 'Déménagement des services', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const actions = async () => (await app.call('items.list', { projectId, typeKeys: ['action'] })).filter((i) => !i.deletedAt);

function localSheet(name: string, rows: string[][]): string {
  const path = join(env.root, name);
  writeFileSync(path, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
  return path;
}

async function remoteConnection(): Promise<string> {
  dav.put(PATH, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Commander les badges'], ['', 'Réserver le monte-charge']]));
  const c = await app.call('connectors.create', {
    projectId,
    kind: 'spreadsheet',
    label: 'Suivi du prestataire',
    remote: { kind: 'webdav', url: `${dav.url}${PATH}`, auth: 'basic', username: 'claire' },
    spreadsheet: CONFIG,
  });
  await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
  return c.id;
}
const analyse = (id: string) => app.call('connectors.analyse', { id });
const apply = async (id: string) => app.call('connectors.apply', { id, fingerprint: (await analyse(id)).fingerprint });

describe('S35-a — provenance lisible', () => {
  it('un élément repris d’un tableur porte le nom de la connexion comme outil ; un élément créé à la main n’en a pas', async () => {
    const sheet = localSheet('suivi-prestataire.csv', [['', 'Commander les badges']]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi du prestataire', filePath: sheet, spreadsheet: CONFIG });
    await apply(c.id);
    const [item] = await actions();
    expect(item!.origin).toMatchObject({ kind: 'connector', connectionId: c.id, tool: 'Suivi du prestataire' });
    const manual = await app.call('items.create', { projectId, typeKey: 'action', title: 'À la main' });
    expect(manual.origin).toEqual({ kind: 'manual' });
  });

  it('un élément importé par un profil d’outil porte le nom court de l’outil et son numéro', async () => {
    await importWith('redmine', 'redmine.csv', [['#', 'Sujet', 'Statut'], ['41', 'Commander les badges', 'Nouveau']]);
    const [item] = await actions();
    expect(item!.origin).toMatchObject({ kind: 'import', tool: 'Redmine', externalKey: '41', externalSource: 'redmine' });
  });
});

describe('S35-c — cause d’un échec, temporaire ou non, et rejeu sans doublon', () => {
  it('erreur du serveur à l’écriture : cause « connexion », temporaire ; rejeu : un seul élément par ligne', async () => {
    const id = await remoteConnection();
    const a = await analyse(id);
    dav.set({ failNext: { PUT: 503 } });
    await expect(app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toBeTruthy();
    const [failed] = await app.call('connectors.syncs', { connectionId: id });
    expect(failed).toMatchObject({ outcome: 'failed', cause: { kind: 'connection', transient: true } });
    expect((await app.call('connectors.get', { id })).lastSync).toMatchObject({ outcome: 'failed', cause: { kind: 'connection', transient: true } });
    expect(await actions()).toHaveLength(0);
    // Rejeu : nouvelle analyse, application ; puis rejeu à l'identique : aucun doublon.
    expect((await apply(id)).outcome).toBe('applied');
    expect((await apply(id)).outcome).toBe('applied');
    expect((await actions()).map((i) => i.title).sort()).toEqual(['Commander les badges', 'Réserver le monte-charge']);
    const syncs = await app.call('connectors.syncs', { connectionId: id });
    expect(syncs.map((s) => s.outcome)).toEqual(['applied', 'applied', 'failed']);
    expect(syncs[0]!.cause).toBeUndefined();
  });

  it('lecture refusée au moment d’« Appliquer » (mot de passe changé) : échec inscrit, cause « droits », durable, sans secret', async () => {
    const id = await remoteConnection();
    const a = await analyse(id);
    dav.set({ auth: 'basic:claire:autre-mot-de-passe' });
    await expect(app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toBeTruthy();
    const [failed] = await app.call('connectors.syncs', { connectionId: id });
    expect(failed).toMatchObject({ outcome: 'failed', fileOutcome: 'intact', cause: { kind: 'rights', transient: false } });
    expect(failed!.error).toMatch(/accès refusé par le serveur \(401\)/);
    expect(JSON.stringify(failed)).not.toContain(PASSWORD);
    expect(JSON.stringify(failed)).not.toMatch(/Authorization|Basic /);
    expect(await actions()).toHaveLength(0);
  });

  it('lecture impossible au moment d’« Appliquer » (erreur du serveur) : inscrite une fois, temporaire ; reprise', async () => {
    const id = await remoteConnection();
    const a = await analyse(id);
    dav.set({ failNext: { GET: 503 } });
    await expect(app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toBeTruthy();
    const syncs = await app.call('connectors.syncs', { connectionId: id });
    expect(syncs).toHaveLength(1);
    expect(syncs[0]).toMatchObject({ outcome: 'failed', cause: { kind: 'connection', transient: true } });
    expect((await apply(id)).outcome).toBe('applied');
    expect(await actions()).toHaveLength(2);
  });

  it('fichier distant réécrit puis non remis en état : jamais « temporaire » (une action est nécessaire)', async () => {
    const id = await remoteConnection();
    await apply(id);
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Prévenir l’accueil' });
    const a = await analyse(id);
    expect(a.counts.toFile).toBe(1);
    // Pendant l'écriture : le projet change (l'application refusera) et la remise en état du fichier échouera (503).
    dav.set({
      hooks: {
        PUT: async () => {
          // Le crochet suivant arme l'échec de la remise en état (le PUT suivant), pas de cette écriture-ci.
          dav.set({ hooks: { PUT: () => dav.set({ failNext: { PUT: 503 } }) } });
          await app.call('items.update', { id: a1!.id, rev: (await app.call('items.get', { id: a1!.id })).rev, title: 'Titre B' });
        },
      },
    });
    await expect(app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toBeTruthy();
    const [failed] = await app.call('connectors.syncs', { connectionId: id });
    expect(failed).toMatchObject({ outcome: 'failed', fileOutcome: expect.not.stringMatching(/^intact$/), cause: { kind: 'concurrent', transient: false } });
    expect(failed!.error).toMatch(/après l’écriture du fichier distant/);
    expect(failed!.error).toMatch(/503/);
  });

  it('réponse inconnue du serveur : « cause non reconnue », jamais devinée', async () => {
    const id = await remoteConnection();
    const a = await analyse(id);
    dav.set({ failNext: { PUT: 418 } });
    await expect(app.call('connectors.apply', { id, fingerprint: a.fingerprint })).rejects.toBeTruthy();
    const [failed] = await app.call('connectors.syncs', { connectionId: id });
    expect(failed).toMatchObject({ outcome: 'failed', cause: { kind: 'unknown', transient: null } });
  });
});

/** Import par un profil d'outil, comme l'assistant : aperçu, profil appliqué aux en-têtes, aperçu, exécution confirmée. */
async function importWith(profileKey: string, fileName: string, rows: string[][]) {
  const dir = mkdtempSync(join(tmpdir(), 'x-c-'));
  const sourcePath = join(dir, fileName);
  writeFileSync(sourcePath, CSV_BOM + csvLines(rows, ';'));
  const profile = TOOL_PROFILES.find((p) => p.key === profileKey)!;
  const first = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });
  const applied = applyToolProfile(profile, first.columns.map((c) => c.header), first.targets);
  const settings = { mapping: applied.mapping, valueMappings: applied.valueMappings, externalSource: applied.source };
  const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
  expect(preview.problems).toEqual([]);
  await app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: preview.fingerprint });
  return preview;
}

describe('S36-b — fournisseur remplacé', () => {
  it('export Redmine puis export OpenProject : ni doublon ni perte ; la provenance dit OpenProject pour ce qui vient de lui', async () => {
    await importWith('redmine', 'redmine.csv', [['#', 'Sujet', 'Statut'], ['41', 'Commander les badges', 'Nouveau'], ['42', 'Réserver le monte-charge', 'En cours']]);
    // L'organisation passe à OpenProject : les lots reprennent les sujets, sous d'autres numéros ; un lot nouveau.
    const p = await importWith('openproject', 'openproject.csv', [
      ['ID', 'Sujet', 'Statut'],
      ['1001', 'Commander les badges', 'En cours'],
      ['1002', 'Réserver le monte-charge', 'En cours'],
      ['1003', 'Prévenir l’accueil', 'Nouveau'],
    ]);
    expect(p.rows.map((r) => r.status)).toEqual(['update', 'unchanged', 'create']);
    const list = await actions();
    expect(list).toHaveLength(3);
    const by = (t: string) => list.find((i) => i.title === t)!;
    expect(by('Commander les badges')).toMatchObject({ state: 'en_cours', origin: { kind: 'import', tool: 'Redmine', externalKey: '41' } });
    expect(by('Réserver le monte-charge').origin).toMatchObject({ tool: 'Redmine', externalKey: '42' });
    expect(by('Prévenir l’accueil').origin).toMatchObject({ kind: 'import', tool: 'OpenProject', externalKey: '1003', externalSource: 'openproject' });
  });

  it('second export OpenProject, lot renommé : retrouvé par son numéro OpenProject, sans doublon', async () => {
    await importWith('redmine', 'redmine.csv', [['#', 'Sujet', 'Statut'], ['41', 'Commander les badges', 'Nouveau']]);
    await importWith('openproject', 'openproject.csv', [['ID', 'Sujet', 'Statut'], ['1001', 'Commander les badges', 'En cours']]);
    const p = await importWith('openproject', 'openproject-2.csv', [['ID', 'Sujet', 'Statut'], ['1001', 'Commander les badges d’accès', 'Fermé']]);
    expect(p.rows[0]!.match).toMatchObject({ by: 'external' });
    const list = await actions();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: 'Commander les badges d’accès', state: 'terminee' });
  });

  it('tableur d’un prestataire remplacé par celui d’un autre : ni doublon ni perte ; provenance du nouveau pour ses lignes', async () => {
    const first = localSheet('prestataire-a.csv', [['', 'Commander les badges'], ['', 'Réserver le monte-charge']]);
    const a = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Prestataire A', filePath: first, spreadsheet: CONFIG });
    await apply(a.id);
    const before = await actions();
    await app.call('connectors.archive', { id: a.id, rev: (await app.call('connectors.get', { id: a.id })).rev, reason: 'Marché repris par le prestataire B' });
    // Le prestataire B reprend le suivi : mêmes références, une ligne nouvelle.
    const refs = new Map(before.map((i) => [i.title, i.ref]));
    const second = localSheet('prestataire-b.csv', [[refs.get('Commander les badges')!, 'Commander les badges'], [refs.get('Réserver le monte-charge')!, 'Réserver le monte-charge'], ['', 'Prévenir l’accueil']]);
    const b = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Prestataire B', filePath: second, spreadsheet: CONFIG });
    await apply(b.id);
    const list = await actions();
    expect(list).toHaveLength(3);
    expect(list.filter((i) => i.origin.kind === 'connector' && i.origin.tool === 'Prestataire A').map((i) => i.id).sort()).toEqual(before.map((i) => i.id).sort());
    expect(list.find((i) => i.title === 'Prévenir l’accueil')!.origin).toMatchObject({ kind: 'connector', connectionId: b.id, tool: 'Prestataire B' });
    // Le suivi continue avec B : un rejeu ne crée rien.
    expect((await analyse(b.id)).nothingToDo).toBe(true);
  });
});
