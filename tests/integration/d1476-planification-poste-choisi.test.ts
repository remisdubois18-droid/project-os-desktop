/**
 * D-1476 : une exécution planifiée d'extension ne part que si son accord est aussi noté sur ce poste, hors de la base (comme une
 * connexion choisie sur ce poste, D-1200). Même si la base porte un accord marqué de ce poste, sans ce repère gardé hors base —
 * cas d'une base reçue d'un autre ordinateur — l'échéance n'est pas consommée : la planification est montrée à redonner, et
 * reprend d'un geste. Hôte : le double de test `FakeHost` ; l'heure des échéances est passée à `runScheduledTick`.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import type { ExtensionScope } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;

const ID = 'exemple.lecture';
const WS: ExtensionScope = { kind: 'workspace' };
const file = (n: string) => join(env.root, n);
const plus = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();
const scheduleGrant = { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
  p1 = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action' });
  host = new FakeHost();
  host.program = async (ctx) => (await ctx.call('items.list', { projectId: p1 })).ok;
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

async function install() {
  const path = buildCodeExtension(file('ext.posext'), 'return 1;', { permissions: ['schedule', 'data.read'] });
  const i = await app.call('extensions.inspect', { path });
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [scheduleGrant, { permission: 'data.read', scope: WS }] });
}
const schedule = async () => (await app.call('extensions.get', { id: ID })).grants.find((g) => g.permission === 'schedule' && g.revokedAt === null)!;
const waiting = async () => (await app.call('extensions.list', {})).find((e) => e.id === ID)!.grantsToRenew;
/** Comme si la base venait d'un autre ordinateur : l'accord est dans la base, mais rien n'est noté hors base sur ce poste. */
const openedElsewhere = () => app.settings.update((d) => void (d.extensionSchedulePlaces = {}));

describe('exécution planifiée réservée au poste qui l’a accordée', () => {
  it('part sur le poste qui l’a accordée ; sur une base reçue d’ailleurs, l’échéance n’est pas consommée', async () => {
    const r = await install();
    const grantedAt = r.extension.grants[0]!.grantedAt;
    // Accordée ici : à l'échéance, l'exécution part.
    expect((await runScheduledTick(app, plus(grantedAt, 60))).started).toEqual([ID]);

    // Base reçue d'un autre ordinateur : l'accord est là, marqué de ce poste, mais rien n'est noté hors base ici.
    openedElsewhere();
    const tick = await runScheduledTick(app, plus(grantedAt, 60 * 24));
    expect(tick.started).toEqual([]);
    expect(tick.skipped).toEqual([{ extensionId: ID, reason: 'planification non accordée sur ce poste : redonnez-la pour qu’elle s’exécute ici' }]);
    // La personne le voit : la planification est à redonner.
    expect(await waiting()).toBe(1);
  });

  it('redonnée sur ce poste, elle repart', async () => {
    await install();
    openedElsewhere();
    const g = await schedule();
    expect((await runScheduledTick(app, plus(g.grantedAt, 60))).started).toEqual([]);
    // La personne redonne la planification : elle est de nouveau notée sur ce poste.
    await app.call('extensions.grant', { id: ID, grant: { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } } });
    const again = await schedule();
    expect((await runScheduledTick(app, plus(again.grantedAt, 60))).started).toEqual([ID]);
    expect(await waiting()).toBe(0);
  });

  it('l’accord retiré ne laisse aucun repère : réaccordé, la planification repart', async () => {
    await install();
    const g = await schedule();
    await app.call('extensions.revoke', { id: ID, grantId: g.id, reason: 'essai' });
    // Nouvel accord après retrait : un repère neuf est posé, l'exécution repart.
    await app.call('extensions.grant', { id: ID, grant: { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } } });
    const again = await schedule();
    expect((await runScheduledTick(app, plus(again.grantedAt, 60))).started).toEqual([ID]);
  });
});
