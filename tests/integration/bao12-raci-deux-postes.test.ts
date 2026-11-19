/**
 * BAO-12, étape 2 — matrice RACI sur deux postes et un point réels, en processus (forme de `checklists-deux-postes`).
 * Preuve : deux postes posent, sans synchroniser entre eux, deux lettres différentes dans la même cellule. Aucune unicité
 * n'existe entre les genres de lien : après synchronisation, **les deux lettres sont là partout**, montrées et comptées « à
 * corriger » ; le geste qui n'en garde qu'une est rejoué partout. Aucune opération reçue en échec, liens identiques.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { isRaciKind } from '../../src/core/stakeholders';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';
import { lettres, matriceDe, poser } from '../fixtures/bao12/raci';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(failedHere(x)).toEqual([]);
};
const liens = (x: BackendApp) =>
  x
    .requireSession()
    .db.all<{ id: string; from_id: string; to_id: string; kind: string }>(`SELECT id, from_id, to_id, kind FROM links ORDER BY id`)
    .filter((l) => isRaciKind(l.kind));

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: methodeEssai() });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}

describe('BAO-12 : matrice RACI sur deux postes et un point', () => {
  it('deux lettres posées en concurrence dans la même cellule : toutes deux gardées et montrées partout, puis une seule gardée partout', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'test.parties' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const claire = (await w.a.call('items.create', { projectId: project.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } })).id;
    const action = (await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Valider le budget' })).id;
    await sync(w.a);
    await sync(w.n);
    expect((await matriceDe(w.n, project.id)).columns.map((c) => c.title)).toEqual([NOMS.claire]);

    // Chacun pose sa lettre dans la même cellule, sans synchroniser entre les deux.
    await poser(w.a, project.id, action, claire, 'A');
    await poser(w.n, project.id, action, claire, 'C');
    expect(lettres(await matriceDe(w.a, project.id), action, claire)).toBe('A');
    expect(lettres(await matriceDe(w.n, project.id), action, claire)).toBe('C');

    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    for (const x of [w.a, w.n]) {
      const m = await matriceDe(x, project.id);
      expect(lettres(m, action, claire)).toBe('AC');
      expect(m.conflicts).toBe(1);
    }
    expect(liens(w.p)).toHaveLength(2);
    expect(liens(w.a)).toEqual(liens(w.p));
    expect(liens(w.n)).toEqual(liens(w.p));

    // Nina n'en garde qu'une : le retrait est rejoué partout.
    expect(await poser(w.n, project.id, action, claire, 'C')).toBe(1);
    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    for (const x of [w.a, w.n]) {
      const m = await matriceDe(x, project.id);
      expect(lettres(m, action, claire)).toBe('C');
      expect(m.conflicts).toBe(0);
    }
    expect(liens(w.p)).toHaveLength(1);
    expect(liens(w.a)).toEqual(liens(w.p));
    expect(liens(w.n)).toEqual(liens(w.p));
    expect(failedHere(w.p)).toEqual([]);
  }, 240_000);

  // LIMITE DU NOYAU constatée (demande D7 de la fiche, au titulaire des liens et de la synchronisation ; aucun fichier de BAO-12 en
  // cause) : le MÊME lien (mêmes extrémités, même genre) créé sur deux postes avant synchronisation ne se rejoue pas. Le second est
  // refusé par le point (« 1 refusée par le point »), et l'opération reçue échoue sur l'autre poste : « Rejeu divergent : l'opération
  // n'a pas créé les mêmes entités que l'original » (`links.create` rend le lien déjà là, d'un autre identifiant). Chaque poste montre
  // bien la lettre, mais les deux postes ne tiennent pas le même lien. Vaut pour tout genre de lien, `depends_on` compris.
  // L'essai dit ce qui est attendu ; `it.fails` tant que le noyau ne sait pas rejouer ce cas.
  it.fails('la même lettre posée sur deux postes avant synchronisation devrait se rejouer sans opération en échec', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'test.parties' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const claire = (await w.a.call('items.create', { projectId: project.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } })).id;
    const action = (await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Valider le budget' })).id;
    await sync(w.a);
    await sync(w.n);
    await poser(w.a, project.id, action, claire, 'R');
    await poser(w.n, project.id, action, claire, 'R');
    await sync(w.a);
    await sync(w.n); // aujourd'hui : receivedFailed = 1 (« Rejeu divergent »)
    await sync(w.a);
    expect(liens(w.n)).toEqual(liens(w.p));
  }, 240_000);

  /** Deux postes synchronisés qui voient « AC » dans la même cellule, puis choisissent chacun « Garder C seulement » sans se synchroniser. */
  async function retraitConcurrent() {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'test.parties' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const claire = (await w.a.call('items.create', { projectId: project.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } })).id;
    const action = (await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Valider le budget' })).id;
    await sync(w.a);
    await sync(w.n);
    await poser(w.a, project.id, action, claire, 'A');
    await poser(w.n, project.id, action, claire, 'C');
    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    for (const x of [w.a, w.n]) expect(lettres(await matriceDe(x, project.id), action, claire)).toBe('AC');
    expect(liens(w.a)).toEqual(liens(w.n));
    // Chacun retire le MÊME lien « A » : un `links.delete` de même identifiant sur chaque poste.
    expect(await poser(w.a, project.id, action, claire, 'C')).toBe(1);
    expect(await poser(w.n, project.id, action, claire, 'C')).toBe(1);
    return { ...w, projectId: project.id, action, claire };
  }

  it('le même retrait fait sur deux postes (« Garder C seulement » des deux côtés) : la matrice et les liens finissent identiques partout', async () => {
    const w = await retraitConcurrent();
    // Synchronisations lues sans exiger « aucun échec » : le défaut du noyau (essai suivant) ne doit pas cacher ce constat.
    for (const x of [w.a, w.n, w.a, w.n]) expect((await x.call('sync.syncNow')).ok).toBe(true);
    for (const x of [w.a, w.n]) {
      const m = await matriceDe(x, w.projectId);
      expect(lettres(m, w.action, w.claire)).toBe('C');
      expect(m.conflicts).toBe(0);
    }
    expect(liens(w.p)).toHaveLength(1);
    expect(liens(w.a)).toEqual(liens(w.p));
    expect(liens(w.n)).toEqual(liens(w.p));
  }, 240_000);

  // LIMITE DU NOYAU constatée (jointe à la demande D7 de la fiche ; correctif confié au titulaire du contrat des liens, GANTT-LIENS ;
  // aucun fichier de BAO-12 en cause) : le second `links.delete` du même lien est « refusé par le point », et le retrait reçu de
  // l'autre poste échoue ici : `sync_received` porte `links.delete` → « Lien introuvable. » (`receivedFailed` = 1). L'état final est
  // juste (essai précédent) ; ce qui manque est un retrait idempotent au rejeu. Vaut pour tout genre de lien.
  // L'essai dit ce qui est attendu ; `it.fails` tant que le noyau ne sait pas rejouer ce cas.
  it.fails('le même retrait fait sur deux postes avant synchronisation devrait se rejouer sans opération refusée ni reçue en échec', async () => {
    const w = await retraitConcurrent();
    await sync(w.a);
    await sync(w.n); // aujourd'hui : 1 refusée par le point, receivedFailed = 1 (`links.delete` : « Lien introuvable. »)
    await sync(w.a);
    expect(failedHere(w.p)).toEqual([]);
  }, 240_000);
});
