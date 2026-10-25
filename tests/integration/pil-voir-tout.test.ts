/**
 * Tranche PIL-V (REV-PI-5 d, REV-DR-8) : décider un jalon, clôturer ou prendre une référence exige de voir tout ce que le contrôle ou
 * la photo reprend. Dans `access.check` : un compte qui a le droit mais ne lit pas chaque élément vivant du projet (ou sa fiche) est
 * refusé, le refus est tracé une fois par appel, rien n'est écrit ; un lecteur de tout le projet (sans condition, ou par une règle
 * « @moi » qui couvre chaque élément) est accepté ; hors équipe, rien ne change. Prédicat « lit chaque élément », jamais « portée
 * entière ».
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

const WRITES = ['phases.decide', 'projects.close', 'baselines.capture'] as const;
const capability = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
  return { app, project };
}

describe('PIL-V : voir tout ce que cela reprend', () => {
  it('droit sans lecture de tout le projet : trois refus nommant la règle, rien d’écrit, un refus tracé par appel ; lecteur de tout : accepté', async () => {
    const { app, project } = await setup();
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander', fields: { responsable: 'Lou' } });
    await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'Choisir le prestataire' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const writes = WRITES.map((m) => ({ grant: capability(m), scope }));
    const readProject = { grant: capability('projects.get'), scope };

    // Lou : les trois droits, la fiche du projet, mais seulement les actions (portée « type »).
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const partial = await app.call('access.createRole', {
      name: 'Pilote, actions seulement',
      permissions: [...writes, readProject, { grant: capability('items.get'), scope: { kind: 'type', typeKey: 'action', projectId: project.id } }, { grant: capability('items.list'), scope }],
    });
    await app.call('access.assign', { accountId: lou.id, roleId: partial.id, scope: { kind: 'workspace' } });
    const before = (await app.call('history.list', { limit: 1 }))[0]?.seq ?? 0;
    await app.call('access.selectAccount', { accountId: lou.id });
    // L'aperçu (boutons de PIL-B) dit le refus avant l'appel, sans trace.
    const view = (await app.call('access.myPermissions', { projectId: project.id })).capabilities;
    for (const m of WRITES) expect(view.find((c) => c.method === m)?.decision, `aperçu de ${m}`).toBe('denied');
    const p = await app.call('projects.get', { id: project.id });
    const calls: Record<(typeof WRITES)[number], () => Promise<unknown>> = {
      'phases.decide': () => app.call('phases.decide', { projectId: project.id, rev: p.project.rev, phaseKey: phasesMethod.phases[0]!.key, kind: 'rejected', comment: 'Non' }),
      'projects.close': () => app.call('projects.close', { id: project.id, rev: p.project.rev, kind: 'derogation', comment: 'Bilan' }),
      'baselines.capture': () => app.call('baselines.capture', { projectId: project.id, label: 'Constat' }),
    };
    for (const m of WRITES) {
      await expect(calls[m](), m).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: expect.stringContaining('demande de voir tous les éléments du projet'),
        details: expect.objectContaining({ capability: m }),
      });
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    const overview = await app.call('phases.overview', { projectId: project.id });
    expect(overview.decisions).toHaveLength(0);
    expect(await app.call('baselines.list', { projectId: project.id })).toHaveLength(0);
    expect((await app.call('projects.get', { id: project.id })).project.status).toBe('active');
    const denials = (await app.call('history.list', { limit: 100 })).filter((e) => e.seq > before && e.entityKind === 'access_denial');
    expect(denials.map((e) => e.entityId).sort()).toEqual([...WRITES].sort());

    // Zoé : mêmes droits, lit tout le projet : accepté (refus de jalon motivé, référence de constat, clôture par dérogation).
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const full = await app.call('access.createRole', { name: 'Pilote complet', permissions: [...writes, readProject, { grant: capability('items.get'), scope }, { grant: capability('items.list'), scope }] });
    await app.call('access.assign', { accountId: zoe.id, roleId: full.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: zoe.id });
    const zoeView = (await app.call('access.myPermissions', { projectId: project.id })).capabilities;
    for (const m of WRITES) expect(zoeView.find((c) => c.method === m)?.decision, `aperçu de ${m} (Zoé)`).toBe('granted');
    await calls['phases.decide']();
    await calls['baselines.capture']();
    const fresh = await app.call('projects.get', { id: project.id });
    await app.call('projects.close', { id: project.id, rev: fresh.project.rev, kind: 'derogation', comment: 'Bilan' });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('projects.get', { id: project.id })).project.status).toBe('closed');
  });

  it('lecture par une règle « @moi » qui couvre chaque élément : acceptée ; un élément de plus hors de la règle : refusée', async () => {
    const { app, project } = await setup();
    for (let i = 1; i <= 3; i++) await app.call('items.create', { projectId: project.id, typeKey: 'action', title: `Action ${i}`, fields: { responsable: 'Rul' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const rul = await app.call('access.createAccount', { name: 'Rul' });
    const role = await app.call('access.createRole', {
      name: 'Pilote de ses actions',
      permissions: [
        { grant: capability('baselines.capture'), scope },
        { grant: capability('projects.get'), scope },
        { grant: capability('items.get'), scope, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
      ],
    });
    await app.call('access.assign', { accountId: rul.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: rul.id });
    await expect(app.call('baselines.capture', { projectId: project.id, label: 'Tout est à moi' })).resolves.toMatchObject({ number: 1 });
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action de Carla', fields: { responsable: 'Carla' } });
    await app.call('access.selectAccount', { accountId: rul.id });
    await expect(app.call('baselines.capture', { projectId: project.id, label: 'Plus tout' })).rejects.toMatchObject({ code: 'FORBIDDEN', details: expect.objectContaining({ capability: 'baselines.capture' }) });
  });

  it('sans la fiche du projet : refusé même si chaque élément est lu', async () => {
    const { app, project } = await setup();
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    await app.call('access.enableTeam', { confirm: true });
    const scope = { kind: 'project' as const, projectId: project.id };
    const ana = await app.call('access.createAccount', { name: 'Ana' });
    const role = await app.call('access.createRole', { name: 'Sans fiche', permissions: [{ grant: capability('baselines.capture'), scope }, { grant: capability('items.get'), scope }] });
    await app.call('access.assign', { accountId: ana.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: ana.id });
    await expect(app.call('baselines.capture', { projectId: project.id, label: 'X' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('demande de voir tous les éléments du projet'),
      details: expect.objectContaining({ capability: 'baselines.capture' }),
    });
  });

  it('élément supprimé : il ne compte pas ; rétabli : il compte de nouveau ; projet vide : accepté', async () => {
    const { app, project } = await setup();
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    const hidden = await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'Choisir' });
    const empty = await app.call('projects.create', { name: 'Vide', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const perms = (projectId: string): AccessPermission[] => [
      { grant: capability('baselines.capture'), scope: { kind: 'project', projectId } },
      { grant: capability('projects.get'), scope: { kind: 'project', projectId } },
      { grant: capability('items.get'), scope: { kind: 'type', typeKey: 'action', projectId } },
    ];
    const role = await app.call('access.createRole', { name: 'Actions seulement', permissions: [...perms(project.id), ...perms(empty.id)] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    const capture = (projectId: string, label: string) => app.call('baselines.capture', { projectId, label });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(capture(project.id, 'Avec la décision')).rejects.toMatchObject({ code: 'FORBIDDEN', details: expect.objectContaining({ capability: 'baselines.capture' }) });
    await expect(capture(empty.id, 'Projet vide')).resolves.toMatchObject({ number: 1 });
    await app.call('access.selectAccount', { accountId: owner.id });
    const gone = await app.call('items.delete', { id: hidden.id, rev: hidden.rev });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(capture(project.id, 'Sans la décision')).resolves.toMatchObject({ number: 1 });
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('items.restore', { id: hidden.id, rev: gone.rev });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(capture(project.id, 'Décision rétablie')).rejects.toMatchObject({ code: 'FORBIDDEN', details: expect.objectContaining({ capability: 'baselines.capture' }) });
  });

  it('invité d’une réunion du projet (permission dérivée « invité ») : la réunion compte comme lue ; accepté', async () => {
    const { app } = await setup();
    const project = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    const { meeting } = await app.call('meetings.schedule', { projectId: project.id, title: 'Copil', date: '2026-10-10' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const scope = { kind: 'project' as const, projectId: project.id };
    const role = await app.call('access.createRole', {
      name: 'Actions et invitations',
      permissions: [{ grant: capability('baselines.capture'), scope }, { grant: capability('projects.get'), scope }, { grant: capability('items.get'), scope: { kind: 'type', typeKey: 'action', projectId: project.id } }],
    });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(app.call('baselines.capture', { projectId: project.id, label: 'Pas invitée' })).rejects.toMatchObject({ code: 'FORBIDDEN', details: expect.objectContaining({ capability: 'baselines.capture' }) });
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('meetings.addParticipant', { meetingId: meeting.id, accountId: lou.id });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(app.call('items.get', { id: meeting.id })).resolves.toBeTruthy();
    await expect(app.call('baselines.capture', { projectId: project.id, label: 'Invitée' })).resolves.toMatchObject({ number: 1 });
  });

  it('hors équipe : aucune règle nouvelle (le propriétaire décide, photographie, clôture)', async () => {
    const { app, project } = await setup();
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    await app.call('baselines.capture', { projectId: project.id, label: 'Constat' });
    await app.call('phases.decide', { projectId: project.id, rev: project.rev, phaseKey: phasesMethod.phases[0]!.key, kind: 'rejected', comment: 'Non' });
    const p = await app.call('projects.get', { id: project.id });
    await app.call('projects.close', { id: project.id, rev: p.project.rev, kind: 'derogation', comment: 'Bilan' });
    expect((await app.call('projects.get', { id: project.id })).project.status).toBe('closed');
  });

  it('charge : 1 500 actions lues par une règle « @moi » — décision mesurée', async () => {
    const { app, project } = await setup();
    for (let i = 0; i < 1500; i++) await app.call('items.create', { projectId: project.id, typeKey: 'action', title: `A${i}`, fields: { responsable: 'Rul' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const rul = await app.call('access.createAccount', { name: 'Rul' });
    const role = await app.call('access.createRole', {
      name: 'Pilote de ses actions',
      permissions: [{ grant: capability('baselines.capture'), scope }, { grant: capability('projects.get'), scope }, { grant: capability('items.get'), scope, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
    });
    await app.call('access.assign', { accountId: rul.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: rul.id });
    const t0 = performance.now();
    await app.call('baselines.capture', { projectId: project.id, label: 'Par la règle' });
    const ruled = performance.now() - t0;
    await app.call('access.selectAccount', { accountId: owner.id });
    const t1 = performance.now();
    await app.call('baselines.capture', { projectId: project.id, label: 'Lecteur de tout' });
    const free = performance.now() - t1;
    // Écart ≈ coût de la règle « voir tout » décidée élément par élément (le propriétaire passe par le raccourci).
    console.info(`[PIL-V] 1 500 actions : référence par la règle ${ruled.toFixed(0)} ms, par le lecteur de tout ${free.toFixed(0)} ms`);
    expect(ruled - free).toBeLessThan(3_000);
  }, 120_000);

  it('opération reçue du point (« le point fait foi ») : la règle n’est pas refaite ; la même en rejeu local : refusée et tracée', async () => {
    env = testEnv();
    const contexts = new Map<string, ModuleContext>();
    const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
      m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
    );
    const app = env.makeApp({
      settingsDir: join(env.root, 'settings'),
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Camille',
      modules,
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'Choisir' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', {
      name: 'Pilote sans les décisions',
      permissions: [{ grant: capability('baselines.capture'), scope }, { grant: capability('projects.get'), scope }, { grant: capability('items.get'), scope: { kind: 'type', typeKey: 'action', projectId: project.id } }],
    });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: owner.id });
    const denials = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const sync = contexts.get('sync')!;
    const op = (source?: 'received') => ({
      id: newId(),
      method: 'baselines.capture',
      params: { projectId: project.id, label: source ? 'Reçue' : 'Locale' },
      createdIds: [newId()],
      accountId: lou.id,
      accountName: 'Lou',
      at: '2026-10-25T10:00:00Z',
      ...(source ? { source } : {}),
      scopes: [{ kind: 'project' as const, projectId: project.id }],
    });
    const before = denials();
    await expect(sync.capture.replay(op('received'))).resolves.toMatchObject({ ok: true });
    expect(denials()).toBe(before);
    await expect(sync.capture.replay(op())).resolves.toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(denials()).toBe(before + 1);
    expect((await app.call('baselines.list', { projectId: project.id })).map((b) => b.label)).toEqual(['Reçue']);
  });

  it('décideur attendu du jalon (rôle de projet, information seulement) sans le droit de décider : refusé', async () => {
    const { app } = await setup();
    const method: MethodDefinition = { ...structuredClone(phasesMethod), key: 'exemple.pilv', version: '1.0.0', name: 'Phases (essai PIL-V)', projectRoles: [{ key: 'sponsor', label: 'Sponsor' }] };
    method.phases[0] = { ...method.phases[0]!, exit: { ...method.phases[0]!.exit!, deciderRole: 'sponsor' } };
    await app.call('methods.importDefinition', { definition: method });
    const project = await app.call('projects.create', { name: 'Voirie', methodKey: method.key, methodVersion: method.version });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const olga = await app.call('access.createAccount', { name: 'Olga' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Olga', accountId: olga.id });
    const reader = await app.call('access.createRole', { name: 'Observatrice', fromPreset: 'observateur' });
    await app.call('access.assign', { accountId: olga.id, roleId: reader.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: olga.id });
    const p = await app.call('projects.get', { id: project.id });
    await expect(app.call('phases.decide', { projectId: project.id, rev: p.project.rev, phaseKey: method.phases[0]!.key, kind: 'rejected', comment: 'Non' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      details: expect.objectContaining({ capability: 'phases.decide' }),
    });
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});
