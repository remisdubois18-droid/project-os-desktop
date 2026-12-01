/**
 * Exécutions planifiées (permission `schedule`, mission 3 du chantier N, lot X3 partie 2 ; ADR-N7) : accord explicite et
 * borné, exécution sous le compte qui a accordé, pendant que l'application est ouverte, tracée ; plan de sécurité §4 :
 * refus hors accord, compte différent ou privé de la permission, révocation pendant l'exécution, épuisement,
 * désactivation, plafond, aucun rattrapage.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation) ; l'heure des échéances est passée explicitement à
 * `runScheduledTick` (le planificateur réel appelle la même fonction avec l'heure du poste).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { attachExtensionScheduler, runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import type { AccessScope } from '../../src/core/contracts/api/access';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  p1 = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action' });
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

const ID = 'exemple.lecture';
const WS: AccessScope = { kind: 'workspace' };
const file = (n: string) => join(env.root, n);
type Grant = { permission: string; scope: AccessScope; schedule?: { everyMinutes: number } };
const plus = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();

async function install(grants: Grant[], permissions = ['schedule', 'data.read']) {
  const path = buildCodeExtension(file(`s${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
}
const scheduleGrant = (everyMinutes = 60): Grant => ({ permission: 'schedule', scope: WS, schedule: { everyMinutes } });
const scheduleOf = async () => (await app.call('extensions.get', { id: ID })).grants.find((g) => g.permission === 'schedule' && g.revokedAt === null)?.schedule ?? null;
const runs = async () => (await app.call('extensions.activity', { id: ID })).runs;
const skipped = () =>
  app.currentSession!.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.schedule_skipped' ORDER BY rowid").map((e) => (JSON.parse(e.data) as { reason: string }).reason);

describe('accord de planification', () => {
  it('intervalle obligatoire et borné ; seulement avec la permission « Planification » demandée ; pas d’exécution à l’accord', async () => {
    const path = buildCodeExtension(file('a.posext'), 'return 1;', { permissions: ['schedule'] });
    const i = await app.call('extensions.inspect', { path });
    expect(i.permissionRequests.find((r) => r.permission === 'schedule')).toMatchObject({ available: true, label: 'Planification' });
    for (const g of [{ permission: 'schedule', scope: WS }, { permission: 'schedule', scope: WS, schedule: { everyMinutes: 14 } }, { permission: 'schedule', scope: WS, schedule: { everyMinutes: 10_081 } }]) {
      await expect(app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [g] })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'schedule', scope: { kind: 'project', projectId: p1 }, schedule: { everyMinutes: 60 } }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    const r = await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [scheduleGrant(15)] });
    const g = r.extension.grants[0]!;
    expect(g.schedule).toEqual({ everyMinutes: 15, nextDueAt: plus(g.grantedAt, 15) });
    expect(await runs()).toEqual([]);
    // Intervalle avec une autre permission : refusé.
    const other = buildCodeExtension(file('b.posext'), 'return 1;', { id: 'exemple.autre', permissions: ['data.read'] });
    const io = await app.call('extensions.inspect', { path: other });
    await expect(
      app.call('extensions.install', { path: other, checksum: io.checksum, acceptUnsigned: true, grants: [{ permission: 'data.read', scope: WS, schedule: { everyMinutes: 60 } }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Planification') });
    // Journal de l'accord : intervalle et compte.
    const ev = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.permission_granted' ORDER BY rowid DESC");
    expect((JSON.parse(ev!.data) as { summary: string }).summary).toContain('toutes les 15 min, sous le compte');
  });
});

describe('échéances', () => {
  it('avant l’échéance : rien ; à l’échéance : une exécution « planifiée », tracée ; aucun rattrapage', async () => {
    const r = await install([scheduleGrant(60), { permission: 'data.read', scope: WS }]);
    const grantedAt = r.extension.grants[0]!.grantedAt;
    host.program = async (ctx) => (await ctx.call('items.list', { projectId: p1 })).ok;
    expect(await runScheduledTick(app, plus(grantedAt, 59))).toEqual({ started: [], skipped: [] });
    // Longtemps après (application fermée entre-temps) : une seule exécution, pas une par échéance manquée.
    const late = plus(grantedAt, 60 * 24);
    expect((await runScheduledTick(app, late)).started).toEqual([ID]);
    expect((await runScheduledTick(app, late)).started).toEqual([]);
    const list = await runs();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ trigger: 'schedule', outcome: 'completed', calls: 1 });
    expect((await scheduleOf())!.nextDueAt).toBe(plus(late, 60));
    const ev = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_completed' ORDER BY rowid DESC");
    expect(JSON.parse(ev!.data)).toMatchObject({ summary: expect.stringContaining('Exécution planifiée'), trigger: 'schedule' });
    // Exécution lancée à la main : « manual ».
    await app.call('extensions.run', { id: ID });
    expect((await runs()).map((x) => x.trigger).sort()).toEqual(['manual', 'schedule']);
  });

  it('hors accord : permission demandée sans accord, ou accord retiré : aucune exécution ; lecture non accordée refusée dans l’exécution planifiée', async () => {
    const r = await install([{ permission: 'data.read', scope: WS }]);
    expect((await runScheduledTick(app, plus(r.extension.grants[0]!.grantedAt, 60 * 24 * 30))).started).toEqual([]);
    const withSchedule = await app.call('extensions.grant', { id: ID, grant: scheduleGrant(60) });
    const sched = withSchedule.grants.find((g) => g.permission === 'schedule')!;
    await app.call('extensions.revoke', { id: ID, grantId: sched.id, reason: 'essai' });
    expect((await runScheduledTick(app, plus(sched.grantedAt, 120))).started).toEqual([]);
    // Planification seule, sans lecture accordée : l'exécution planifiée n'a pas plus de droits.
    await app.call('extensions.revoke', { id: ID, grantId: r.extension.grants[0]!.id, reason: 'essai' });
    const again = await app.call('extensions.grant', { id: ID, grant: scheduleGrant(60) });
    host.program = async (ctx) => ctx.call('items.list', { projectId: p1 });
    await runScheduledTick(app, plus(again.grants.find((g) => g.permission === 'schedule' && g.revokedAt === null)!.grantedAt, 61));
    const run = (await runs())[0]!;
    expect(run).toMatchObject({ trigger: 'schedule', calls: 0, refused: 1 });
  });

  it('révocation de la planification et désactivation pendant l’exécution planifiée : arrêtée ; ensuite, plus rien', async () => {
    const r = await install([scheduleGrant(30)]);
    const g = r.extension.grants[0]!;
    let release: () => void = () => undefined;
    host.program = () => new Promise((res) => (release = () => res(null)));
    const tick = runScheduledTick(app, plus(g.grantedAt, 30));
    while (host.requests.length === 0) await new Promise((res) => setImmediate(res));
    await app.call('extensions.revoke', { id: ID, grantId: g.id, reason: 'essai' });
    await tick;
    release();
    expect((await runs())[0]).toMatchObject({ trigger: 'schedule', outcome: 'stopped' });
    expect((await runScheduledTick(app, plus(g.grantedAt, 600))).started).toEqual([]);

    const g2 = (await app.call('extensions.grant', { id: ID, grant: scheduleGrant(30) })).grants.find((x) => x.permission === 'schedule' && x.revokedAt === null)!;
    const tick2 = runScheduledTick(app, plus(g2.grantedAt, 30));
    while (host.requests.length < 2) await new Promise((res) => setImmediate(res));
    await app.call('extensions.disable', { id: ID, reason: 'essai' });
    await tick2;
    release();
    expect((await runs())[0]).toMatchObject({ trigger: 'schedule', outcome: 'stopped' });
    expect((await runScheduledTick(app, plus(g2.grantedAt, 600))).started).toEqual([]);
    expect(host.requests).toHaveLength(2);
  });

  it('épuisement : exécution planifiée arrêtée à la limite, la suivante a lieu ; exécution déjà en cours : échéance reportée et tracée', async () => {
    const r = await install([scheduleGrant(15), { permission: 'data.read', scope: WS }]);
    const g = r.extension.grants.find((x) => x.permission === 'schedule')!;
    host.program = async (ctx) => {
      for (let n = 0; n < 600; n++) await ctx.call('items.list', { projectId: p1 });
      return 'fin';
    };
    await runScheduledTick(app, plus(g.grantedAt, 15));
    expect((await runs())[0]).toMatchObject({ trigger: 'schedule', outcome: 'stopped' });
    expect((await runs())[0]!.message).toMatch(/Limite de 500 appels/);
    // Exécution manuelle en cours au moment de l'échéance : report tracé, aucune seconde exécution.
    let release: () => void = () => undefined;
    host.program = () => new Promise((res) => (release = () => res(null)));
    const manual = app.call('extensions.run', { id: ID });
    while (host.requests.length < 2) await new Promise((res) => setImmediate(res));
    const t = await runScheduledTick(app, plus(g.grantedAt, 60));
    expect(t.skipped).toEqual([{ extensionId: ID, reason: 'une exécution de cette extension est déjà en cours' }]);
    release();
    await manual;
    host.program = async () => 1;
    expect((await runScheduledTick(app, plus(g.grantedAt, 120))).started).toEqual([ID]);
    // 500 appels réels tracés un à un (une validation disque chacun) : 1,6 s sous Linux, 45 s sous Windows 10 (recette
    // de nuit du 2026-10-13) — délai propre, comme les autres essais lourds.
  }, 120_000);

  it('plafond des accords resserré après l’accord : échéance reportée et tracée, aucune exécution', async () => {
    const r = await install([scheduleGrant(60)]);
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: [{ permission: 'data.read', scope: WS }] });
    const t = await runScheduledTick(app, plus(r.extension.grants[0]!.grantedAt, 60));
    expect(t.started).toEqual([]);
    expect(skipped()).toEqual(['planification hors du plafond des accords de l’espace']);
    expect(host.requests).toHaveLength(0);
  });

  it('mise à jour sans identité commune : l’accord de planification n’est pas reconduit', async () => {
    await install([scheduleGrant(60)]);
    const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: ['schedule', 'data.read'] });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    expect(i2.grantsNeedReconfirmation).toBe(true);
    await app.call('extensions.install', { path: v2, checksum: i2.checksum, acceptUnsigned: true });
    expect(await scheduleOf()).toBeNull();
    expect((await runScheduledTick(app, new Date(Date.now() + 86_400_000 * 30).toISOString())).started).toEqual([]);
  });
});

describe('compte d’une exécution planifiée (mode équipe)', () => {
  it('compte actif différent : reportée et tracée ; compte privé de « extensions.run » : refusée par le contrôle d’accès, tracée ; compte qui a accordé : exécutée', async () => {
    const path = buildCodeExtension(file('t.posext'), 'return 1;', { permissions: ['schedule'], sign: { key: publisherKey(), publisher: 'Éditeur' } });
    const i = await app.call('extensions.inspect', { path });
    await app.call('extensions.install', { path, checksum: i.checksum });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const role = await app.call('access.createRole', {
      name: 'Extensions',
      permissions: [
        { grant: { kind: 'capability', method: 'extensions.grant' }, scope: WS },
        { grant: { kind: 'capability', method: 'extensions.run' }, scope: WS },
        { grant: { kind: 'capability', method: 'extensions.get' }, scope: WS },
        { grant: { kind: 'capability', method: 'methods.list' }, scope: WS },
        { grant: { kind: 'capability', method: 'documents.listTemplates' }, scope: WS },
      ],
    });
    const assignment = await app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bob.id });
    const g = (await app.call('extensions.grant', { id: ID, grant: scheduleGrant(60) })).grants.find((x) => x.permission === 'schedule')!;
    expect(g.grantedBy).toBe('Bob');
    // Le compte qui a accordé : exécutée sous Bob.
    expect((await runScheduledTick(app, plus(g.grantedAt, 60))).started).toEqual([ID]);
    // Un autre compte actif sur le poste : reportée.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await runScheduledTick(app, plus(g.grantedAt, 120))).skipped).toEqual([
      { extensionId: ID, reason: expect.stringContaining('n’est pas celui qui a accordé la planification (Bob)') },
    ]);
    // Bob perd le rôle : le contrôle d'accès refuse le lancement, tracé.
    await app.call('access.unassign', { id: assignment.id });
    await app.call('access.selectAccount', { accountId: bob.id });
    const t = await runScheduledTick(app, plus(g.grantedAt, 180));
    expect(t.skipped).toEqual([{ extensionId: ID, reason: expect.stringMatching(/^refusée : .*« Exécuter une extension »/) }]);
    expect(t.skipped[0]!.reason).not.toContain('extensions.run');
    await app.call('access.selectAccount', { accountId: owner.id });
    const list = await app.call('extensions.activity', { id: ID });
    expect(list.runs.map((x) => [x.trigger, x.startedBy])).toEqual([['schedule', 'Bob']]);
  });
});

describe('lancement porté par l’appel (M3-N-5, M3-N-6)', () => {
  it('exécution manuelle lancée pendant l’échéance : enregistrée « manual », l’échéance non lancée est tracée ; déclencheur de l’événement lu dans la colonne', async () => {
    const r = await install([scheduleGrant(60)]);
    const g = r.extension.grants[0]!;
    const gate: { release: (() => void) | null } = { release: null };
    host.program = async () => {
      await new Promise<void>((res) => (gate.release = res));
      return null;
    };
    // La personne lance l'extension ; avant que son appel n'atteigne le service, l'échéance tombe.
    const manual = app.call('extensions.run', { id: ID });
    const tick = await runScheduledTick(app, plus(g.grantedAt, 60));
    while (!gate.release) await new Promise((res) => setImmediate(res));
    gate.release();
    expect((await manual).run.trigger).toBe('manual');
    expect(tick.skipped).toEqual([{ extensionId: ID, reason: expect.stringMatching(/^refusée : .*déjà en cours/) }]);
    expect(skipped()).toEqual([expect.stringMatching(/déjà en cours/)]);
    // Échéance suivante : exécution planifiée, enregistrée « schedule ».
    host.program = async () => null;
    expect((await runScheduledTick(app, plus(g.grantedAt, 120))).started).toEqual([ID]);
    expect((await runs()).map((x) => x.trigger)).toEqual(['schedule', 'manual']);
    const events = app.currentSession!.db
      .all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_completed' ORDER BY rowid")
      .map((e) => (JSON.parse(e.data) as { trigger: string }).trigger);
    expect(events).toEqual(['manual', 'schedule']);
  });
});

describe('exécution planifiée créée puis en échec (essai L4c, LN3-3)', () => {
  it('isolation indisponible : l’exécution planifiée est tracée par elle-même, sans report en double', async () => {
    const r = await install([scheduleGrant(60)]);
    const g = r.extension.grants[0]!;
    host.isolation = { ...host.isolation, available: false, reason: 'Isolation indisponible (essai).' };
    const tick = await runScheduledTick(app, plus(g.grantedAt, 60));
    expect(tick.started).toEqual([ID]);
    expect(tick.skipped).toEqual([]);
    expect(skipped()).toEqual([]);
    expect((await runs()).map((x) => [x.trigger, x.outcome])).toEqual([['schedule', 'isolation_unavailable']]);
    const failed = app.currentSession!.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_failed'");
    expect(failed.map((e) => (JSON.parse(e.data) as { trigger: string }).trigger)).toEqual(['schedule']);
  });
});

describe('planificateur réel', () => {
  it('vérifie les échéances pendant que l’espace est ouvert, sans appel manuel', async () => {
    const r = await install([scheduleGrant(60)]);
    app.currentSession!.db.run('UPDATE extension_schedule_state SET next_due_at = ? WHERE grant_id = ?', new Date(Date.now() - 1000).toISOString(), r.extension.grants[0]!.id);
    attachExtensionScheduler(app, 20, { replace: true });
    for (let n = 0; n < 100 && host.requests.length === 0; n++) await new Promise((res) => setTimeout(res, 20));
    attachExtensionScheduler(app, 60_000, { replace: true });
    expect(host.requests).toHaveLength(1);
    for (let n = 0; n < 50 && (await runs())[0]?.outcome === 'running'; n++) await new Promise((res) => setTimeout(res, 20));
    expect((await runs())[0]).toMatchObject({ trigger: 'schedule', outcome: 'completed' });
  });
});

describe('dialogue du système hors action d’une personne (REP-20260929-0905-N-7, point 4 ; ADRN8-14)', () => {
  it('files.choose refusé dans une exécution planifiée, refus tracé, aucun dialogue ; accepté dans une exécution lancée à la main', async () => {
    let dialogs = 0;
    app.registerHandlers({ 'shell.chooseFile': () => ((dialogs += 1), null) }, { override: true });
    const r = await install([scheduleGrant(30), { permission: 'files.choose', scope: WS }], ['schedule', 'files.choose']);
    let reply: unknown = null;
    host.program = async (ctx) => (reply = await ctx.call('files.choose', {}));
    await runScheduledTick(app, plus(r.extension.grants.find((g) => g.permission === 'schedule')!.grantedAt, 30));
    expect(reply).toMatchObject({ ok: false, error: { code: 'trigger', message: expect.stringContaining('exécution planifiée') } });
    expect(dialogs).toBe(0);
    const act = await app.call('extensions.activity', { id: ID });
    expect(act.calls.find((c) => c.capability === 'files.choose')).toMatchObject({ allowed: false, code: 'trigger' });
    await app.call('extensions.run', { id: ID });
    expect(reply).toMatchObject({ ok: true, data: { chosen: false } });
    expect(dialogs).toBe(1);
  });
});
