/**
 * stu-T5a — Brouillon jamais écrasé en silence (REV-ST-3 e, partie sur un poste) : `methods.updateDraft` avec `baseChecksum`
 * refuse (CONFLICT, seule l'empreinte actuelle dans `details.currentChecksum`, le contenu se relisant par `methods.get`)
 * si le brouillon a changé depuis sa lecture ; « garder la mienne » (nouvel envoi avec l'empreinte actuelle), « prendre
 * l'autre » (rien n'est écrit), « copier la mienne » (nouvelle version du brouillon) ; sans `baseChecksum`, comportement
 * inchangé. L'empreinte n'est jamais captée (un poste plus ancien la refuserait). Entre deux PC : pas de refus au point, la
 * dernière écriture reçue par le point y est appliquée ; limite connue écrite telle quelle : le PC qui a écrit en dernier
 * garde sa propre version (conflit entre PC : STU-5 c, SD ; stu-T5b).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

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

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

describe('stu-T5a : brouillon jamais écrasé en silence sur un poste', () => {
  it('écriture concurrente refusée avec la version actuelle ; garder, prendre, copier', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Structure' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.structure', name: 'Structure' });
    const base = draft.checksum;

    // Fenêtre 1 enregistre (base à jour) ; fenêtre 2, ouverte avant, envoie l'ancienne base.
    const w1 = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Fenêtre 1' }, baseChecksum: base });
    expect(w1.definition.description).toBe('Fenêtre 1');
    const mine = { ...draft.definition, description: 'Fenêtre 2' };
    const refused = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: mine, baseChecksum: base }).then(
      () => null,
      (e: { code: string; details?: Record<string, unknown> }) => e,
    );
    expect(refused?.code).toBe('CONFLICT');
    // Empreinte seule : aucun contenu du brouillon dans le refus (relecture F5).
    expect(refused?.details).toEqual({ currentChecksum: w1.checksum });
    // Rien n'a été écrasé.
    expect((await app.call('methods.get', { key: draft.key, version: draft.version })).definition.description).toBe('Fenêtre 1');

    // Même contenu que l'actuel : pas de conflit (rien à écrire).
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: w1.definition, baseChecksum: base });

    // Copier la mienne : nouvelle version du brouillon avec mon contenu ; l'original garde l'autre version.
    const copy = await app.call('methods.createDraft', { from: { key: draft.key, version: draft.version } });
    expect(copy.key).toBe(draft.key);
    expect(copy.version).not.toBe(draft.version);
    const copied = await app.call('methods.updateDraft', { key: copy.key, version: copy.version, definition: mine, baseChecksum: copy.checksum });
    expect(copied.definition.description).toBe('Fenêtre 2');
    expect(copied.definition.version).toBe(copy.version);
    expect((await app.call('methods.get', { key: draft.key, version: draft.version })).definition.description).toBe('Fenêtre 1');

    // Garder la mienne : nouvel envoi avec l'empreinte actuelle, en connaissance de cause.
    const kept = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: mine, baseChecksum: refused!.details!.currentChecksum as string });
    expect(kept.definition.description).toBe('Fenêtre 2');

    // Sans empreinte (appel existant) : inchangé, la dernière écriture s'applique.
    const legacy = await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Sans base' } });
    expect(legacy.definition.description).toBe('Sans base');
  });

  it('empreinte mal formée refusée par le contrat', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Structure' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.structure', name: 'Structure' });
    await expect(app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition, baseChecksum: 'abc' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('entre deux postes : pas de refus au point, dernière écriture reçue appliquée ; limite : le dernier PC garde la sienne', async () => {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const rw = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    authority = new PointAuthority(p, join(env.root, 'point'));
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });

    const draft = await a.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.partagee', name: 'Partagée' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await b.call('sync.syncNow');
    const onB = await b.call('methods.get', { key: draft.key, version: draft.version });
    expect(onB.checksum).toBe(draft.checksum);

    // Les deux postes partent de la même empreinte, chacun valide localement.
    await a.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Poste A' }, baseChecksum: draft.checksum });
    await b.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Poste B' }, baseChecksum: draft.checksum });
    // L'empreinte n'est jamais captée dans l'opération (un poste plus ancien, au schéma strict, la refuserait ; relecture F1).
    const captured = a.requireSession().db.all<{ params: string }>(`SELECT params FROM sync_ops WHERE method = 'methods.updateDraft'`);
    expect(captured).toHaveLength(1);
    expect(JSON.parse(captured[0]!.params)).not.toHaveProperty('baseChecksum');
    expect((JSON.parse(captured[0]!.params) as { definition: { description: string } }).definition.description).toBe('Poste A');
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    // B envoie ensuite : appliquée au point, pas refusée (l'empreinte, contrôle du poste, n'a pas voyagé).
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const pointDescription = (key: string) =>
      (JSON.parse(p.requireSession().db.get<{ definition: string }>('SELECT definition FROM method_versions WHERE method_key = ?', key)!.definition) as { description: string }).description;
    expect(pointDescription(draft.key)).toBe('Poste B');
    await a.call('sync.syncNow');
    expect((await a.call('methods.get', { key: draft.key, version: draft.version })).definition.description).toBe('Poste B');
    // Limite connue (relecture F3, comportement antérieur à stu-T5a) : B a rejoué l'écriture de A reçue après la sienne et
    // garde « Poste A » ; le conflit entre PC présenté avec un choix relève de STU-5 c (SD) et de stu-T5b.
    await b.call('sync.syncNow');
    expect((await b.call('methods.get', { key: draft.key, version: draft.version })).definition.description).toBe('Poste A');
  });
});
