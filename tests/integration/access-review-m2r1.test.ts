/**
 * Relance 2 de la mission 2 de K (revue `2026-09-28-moment-C-mission2r1-K.md`) sur les API réelles :
 * - V5 / M2R1-K-1 : un projet absent de la liste des projets du compte n'est pas nommé dans un refus, même quand le
 *   compte a une permission sur tout l'espace (« Lister les projets ») ; ni son identifiant ni celui de l'objet ;
 * - M2R1-K-2, M2R1-K-3 : `http://<nom>.localhost` refusé pour le point, message propre ; une adresse http hors du poste
 *   enregistrée avant la correction est refusée à l'essai, sans rien envoyer.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;

describe('M2R1-K-1 : visibilité d’un projet dans un refus', () => {
  it('V5 : Noé (lecture et écriture sur Alpha ; « Lister les projets » sur l’espace) : Bêta jamais nommé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Objet de Bêta' });
    await app.call('access.enableTeam', { confirm: true });
    const noe = await app.call('access.createAccount', { name: 'Noé' });
    const rw = await app.call('access.createRole', {
      name: 'Alpha',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: WS },
        { grant: { kind: 'nature', nature: 'write' }, scope: WS },
      ] as AccessPermission[],
    });
    const list = await app.call('access.createRole', { name: 'Liste', permissions: [{ grant: { kind: 'capability', method: 'projects.list' }, scope: WS }] });
    await app.call('access.assign', { accountId: noe.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.assign', { accountId: noe.id, roleId: list.id, scope: WS });
    await app.call('access.selectAccount', { accountId: noe.id });
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Alpha']);
    const e = await app.call('items.update', { id: b.id, rev: b.rev, title: 'x' }).then(
      () => null,
      (x: PosError) => x,
    );
    expect(e?.code).toBe('FORBIDDEN');
    // Tranche uc08-LIRE (relecture LHB, M1 ; annonce P-6) : Noé ne lit pas l'objet de Bêta — « pour modifier, il faut
    // voir » est décidé avant la capacité ; son refus ne nomme aucun projet (avant : refus ordinaire, projet masqué).
    expect(e!.message).toContain('ne peut pas lire cet élément ; pour modifier, il faut voir');
    expect(e!.details).toMatchObject({ readRequired: true });
    expect(e!.message).not.toContain('Bêta');
    // Ni l'identifiant du projet ni celui de l'objet (le masquage de `objectId` échouerait ici sans la correction).
    expect(e!.details).toMatchObject({ projectId: null });
    expect(e!.details).not.toHaveProperty('objectId');
    expect(JSON.stringify(e!.details)).not.toContain(b.id);
  });

  it('M2R2-K-1 : lecture limitée à un type de Bêta : Bêta dans la liste, donc nommé dans le refus', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Objet de Bêta' });
    await app.call('access.enableTeam', { confirm: true });
    const tia = await app.call('access.createAccount', { name: 'Tia' });
    const rw = await app.call('access.createRole', {
      name: 'Alpha',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: WS },
        { grant: { kind: 'nature', nature: 'write' }, scope: WS },
      ] as AccessPermission[],
    });
    const typed = await app.call('access.createRole', { name: 'Actions de Bêta', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: beta.id } }] });
    await app.call('access.assign', { accountId: tia.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.assign', { accountId: tia.id, roleId: typed.id, scope: WS });
    await app.call('access.selectAccount', { accountId: tia.id });
    expect((await app.call('projects.list')).map((p) => p.name).sort()).toEqual(['Alpha', 'Bêta']);
    const e = await app.call('items.update', { id: b.id, rev: b.rev, title: 'x' }).then(
      () => null,
      (x: PosError) => x,
    );
    expect(e?.code).toBe('FORBIDDEN');
    expect(e!.message).toContain('Bêta');
    expect(e!.message).not.toContain('(projet non visible)');
    expect(e!.details).toMatchObject({ projectId: beta.id, objectId: b.id });
  });
});

describe('M2R1-K-2, M2R1-K-3 : adresse du point', () => {
  it('nom *.localhost refusé en http ; adresse http hors du poste déjà enregistrée refusée à l’essai', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('access.enableTeam', { confirm: true });
    await expect(app.call('sync.configure', { url: 'http://point-equipe.localhost:4000', profile: 'poste' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^HTTPS exigé hors de ce poste : le jeton ne part jamais en clair/),
    });
    // Adresse http hors du poste écrite avant la correction (ligne posée directement) : jamais contactée.
    const db = app.currentSession!.db;
    db.run(`INSERT INTO sync_point (id, url, profile, updated_at, updated_by) VALUES ('point', 'http://192.0.2.2:9', 'serveur-local', '2026-09-28T00:00:00Z', 'x')`);
    await app.call('sync.setToken', { token: 'jeton-de-test-0123456789-abcdef' });
    const t = await app.call('sync.test');
    expect(t).toMatchObject({ ok: false });
    expect(t.message).toMatch(/HTTPS exigé hors de ce poste/);
  });
});
