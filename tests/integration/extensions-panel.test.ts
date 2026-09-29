/**
 * Panneaux d'extension (`ui.panel`, mission 3 du chantier N, ADR-N8 corrigée ; revue `2026-09-29-adr-N8-ui-panel.md`,
 * tests T1 à T13, T15, T17) : description décrite par des données, publiée à l'issue `completed` d'une exécution lancée
 * depuis le panneau, gardée en mémoire, revérifiée à chaque lecture, liée au compte, retirée à chaque changement.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation) ; le parcours dans l'hôte isolé réel est dans
 * `tests/e2e/extensions-host.spec.ts` (T14).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import type { AccessScope } from '../../src/core/contracts/api/access';
import type { ExtensionPanelView } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let p2: string;
let a1: string;
let a2: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  p1 = (await app.call('projects.create', { name: 'Projet 1', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Projet 2', methodKey: 'builtin.simple' })).id;
  a1 = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action 1' })).id;
  a2 = (await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Action 2' })).id;
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

const ID = 'exemple.lecture';
const WS: AccessScope = { kind: 'workspace' };
const file = (n: string) => join(env.root, n);
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
type Grant = { permission: string; scope: AccessScope; schedule?: { everyMinutes: number } };

const SIMPLE = { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'paragraph', text: 'Deux actions ouvertes.' }], actions: [{ id: 'relancer', label: 'Relancer' }], fields: [{ kind: 'text', id: 'note', label: 'Note' }, { kind: 'choice', id: 'niveau', label: 'Niveau', options: ['bas', 'haut'] }] };

async function install(grants: Grant[], permissions = ['ui.panel', 'data.read'], extra: Parameters<typeof buildCodeExtension>[2] = {}) {
  const path = buildCodeExtension(file(`p${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions, ...extra });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, ...(extra.sign ? {} : {}), grants });
}
const render = (description: unknown) => {
  const replies: Reply[] = [];
  host.program = async (ctx) => {
    replies.push((await ctx.call('ui.render', description)) as Reply);
    return replies;
  };
  return replies;
};
const panels = (placement: 'project' | 'workspace' = 'workspace', projectId: string | null = null) => app.call('extensions.panels', { placement, projectId });
const show = (placement: 'project' | 'workspace' = 'workspace', projectId: string | null = null) => app.call('extensions.panelAction', { id: ID, placement, projectId });
const only = async (placement: 'project' | 'workspace' = 'workspace', projectId: string | null = null): Promise<ExtensionPanelView> => {
  const list = await panels(placement, projectId);
  expect(list).toHaveLength(1);
  return list[0]!;
};

describe('accord et cycle de vie (ADRN8-1)', () => {
  it('portée espace ou projet seulement ; rien avant une action ; publication à l’issue « completed » ; déclencheur « panel » ; journal sans contenu', async () => {
    const path = buildCodeExtension(file('a.posext'), 'return 1;', { permissions: ['ui.panel'] });
    const i = await app.call('extensions.inspect', { path });
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'ui.panel', scope: { kind: 'type', typeKey: 'action', projectId: p1 } }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'ui.panel', scope: WS }] });
    const before = await only();
    expect(before).toMatchObject({ extensionId: ID, instanceId: null, description: null, lastIssue: null, running: false });
    const replies = render(SIMPLE);
    const r = await show();
    expect(replies).toEqual([{ ok: true, data: { accepted: true } }]);
    expect(r.run).toMatchObject({ trigger: 'panel', outcome: 'completed' });
    expect(r.panel).toMatchObject({ description: SIMPLE, instanceId: expect.any(String) });
    // Entrée construite par le backend.
    expect(host.requests.at(-1)!.input).toEqual({ panel: { placement: 'workspace', projectId: null }, action: null, values: {} });
    const ev = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.panel_published'");
    const data = JSON.parse(ev!.data) as Record<string, unknown>;
    expect(data).toMatchObject({ elements: expect.any(Number), bytes: expect.any(Number), sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(ev!.data).not.toContain('Deux actions ouvertes');
    // Déclencheur de l'événement lu dans la colonne de l'exécution (M3-N-6).
    const done = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_completed'");
    expect(JSON.parse(done!.data)).toMatchObject({ runId: r.run.id, trigger: 'panel' });
    // Jamais en base.
    const dump = app.currentSession!.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
    for (const t of dump) expect(JSON.stringify(app.currentSession!.db.all(`SELECT * FROM "${t}"`)), t).not.toContain('Deux actions ouvertes');
  });

  it('issue autre que « completed » : rien publié, issue affichée ; T17 : ui.render refusé hors panneau (manuelle, planifiée)', async () => {
    await install([{ permission: 'ui.panel', scope: WS }, { permission: 'schedule', scope: WS, schedule: { everyMinutes: 15 } }], ['ui.panel', 'schedule']);
    host.program = async (ctx) => {
      await ctx.call('ui.render', SIMPLE);
      throw new Error('échec voulu');
    };
    await show();
    expect(await only()).toMatchObject({ description: null, lastIssue: { outcome: 'failed', message: expect.stringContaining('échec voulu') } });
    const replies = render(SIMPLE);
    await app.call('extensions.run', { id: ID });
    expect(replies[0]).toMatchObject({ ok: false, error: { code: 'trigger' } });
    const g = (await app.call('extensions.get', { id: ID })).grants.find((x) => x.permission === 'schedule')!;
    await runScheduledTick(app, g.schedule!.nextDueAt!);
    expect(replies[1]).toMatchObject({ ok: false, error: { code: 'trigger' } });
    expect((await only()).description).toBeNull();
  });

  it('T10 : au plus 5 rendus par exécution (le dernier remplace) ; exécution en cours : action refusée', async () => {
    await install([{ permission: 'ui.panel', scope: WS }], ['ui.panel']);
    const out: Reply[] = [];
    host.program = async (ctx) => {
      for (let n = 1; n <= 6; n++) out.push((await ctx.call('ui.render', { blocks: [{ kind: 'heading', text: `Rendu ${n}` }] })) as Reply);
      return null;
    };
    await show();
    expect(out.slice(0, 5).every((x) => x.ok)).toBe(true);
    expect(out[5]).toMatchObject({ ok: false, error: { code: 'limit' } });
    expect((await only()).description).toEqual({ blocks: [{ kind: 'heading', text: 'Rendu 5' }] });
    let release: () => void = () => undefined;
    host.program = () => new Promise((res) => (release = () => res(null)));
    const running = show();
    while (host.requests.length < 2) await new Promise((res) => setImmediate(res));
    expect((await only()).running).toBe(true);
    await expect(show()).rejects.toMatchObject({ code: 'CONFLICT' });
    release();
    await running;
  });
});

describe('schéma fermé (T1, T4, T5) et liens (T2, T3)', () => {
  it('T1 description hors schéma ; T4 HTML gardé comme texte ; T5 contrôles, bidirectionnels, invisibles refusés', async () => {
    await install([{ permission: 'ui.panel', scope: WS }], ['ui.panel']);
    const bad = [
      { blocks: [{ kind: 'html', text: '<b>x</b>' }] },
      { blocks: [{ kind: 'heading', text: 'x', style: 'color:red' }] },
      { blocks: [{ kind: 'heading', text: 'x'.repeat(121) }] },
      { blocks: Array.from({ length: 51 }, () => ({ kind: 'heading', text: 'x' })) },
      { blocks: [], actions: [{ id: 'A-B', label: 'x' }] },
      { blocks: [], actions: [{ id: 'a', label: 'x' }, { id: 'a', label: 'y' }] },
      { blocks: [{ kind: 'table', columns: ['a', 'b'], rows: [['1']] }] },
      { blocks: [{ kind: 'metric', label: 'x', value: Number.POSITIVE_INFINITY }] },
      ...['\u0000', '\u0007', '\u009b', '\u200b', '\u200e', '\u202e', '\u2066', '\u2028', '\ufeff', '\u061c'].map((c) => ({ blocks: [{ kind: 'heading', text: `a${c}b` }] })),
      { blocks: [{ kind: 'heading', text: 'e\u0301' }] }, // non NFC
      { blocks: [{ kind: 'heading', text: 'deux\nlignes' }] },
    ];
    for (const d of bad) {
      const replies = render(d);
      await show();
      expect(replies[0], JSON.stringify(d).slice(0, 80)).toMatchObject({ ok: false, error: { code: 'malformed' } });
    }
    expect((await only()).description).toBeNull();
    const html = { blocks: [{ kind: 'paragraph', text: '<script>alert(1)</script>\n<img src=x onerror=1>' }, { kind: 'metric', label: '<b>', value: 3 }] };
    render(html);
    await show();
    expect((await only()).description).toEqual(html);
  });

  it('T2 lien hors accord ou absent : description entière refusée, réponse unique ; T3 lien valide puis data.read retiré : panneau retiré', async () => {
    const r = await install([{ permission: 'ui.panel', scope: WS }, { permission: 'data.read', scope: { kind: 'project', projectId: p1 } }]);
    const out: Reply[] = [];
    host.program = async (ctx) => {
      for (const d of [{ blocks: [{ kind: 'link', itemId: a2 }] }, { blocks: [{ kind: 'link', itemId: 'absent' }] }, { blocks: [{ kind: 'link', itemId: a1, caption: 'Voir' }] }]) out.push((await ctx.call('ui.render', d)) as Reply);
      return null;
    };
    await show();
    expect(out[0]).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(out[1]).toEqual(out[0]);
    expect(out[2]).toMatchObject({ ok: true });
    expect((await only()).description).toEqual({ blocks: [{ kind: 'link', itemId: a1, caption: 'Voir' }] });
    await app.call('extensions.revoke', { id: ID, grantId: r.extension.grants.find((g) => g.permission === 'data.read')!.id, reason: 'essai' });
    expect((await only()).description).toBeNull();
  });

  it('M3-N-7 : lien vers un objet supprimé refusé comme absent ; description écartée à la lecture : l’écart est affiché', async () => {
    await install([{ permission: 'ui.panel', scope: WS }, { permission: 'data.read', scope: WS }]);
    const gone = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Supprimée' })).id;
    await app.call('items.delete', { id: gone, rev: 1 });
    const out: Reply[] = [];
    host.program = async (ctx) => {
      for (const d of [{ blocks: [{ kind: 'link', itemId: gone }] }, { blocks: [{ kind: 'link', itemId: 'absent' }] }, { blocks: [{ kind: 'link', itemId: a1 }] }]) out.push((await ctx.call('ui.render', d)) as Reply);
      return null;
    };
    await show();
    expect(out[0]).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(out[0]).toEqual(out[1]);
    expect((await only()).description).toEqual({ blocks: [{ kind: 'link', itemId: a1 }] });
    // L'objet lié est supprimé après la publication : la description est écartée à la lecture, et c'est dit.
    await app.call('items.delete', { id: a1, rev: 1 });
    const after = await only();
    expect(after.description).toBeNull();
    expect(after.lastIssue).toEqual({ outcome: 'completed', message: expect.stringContaining('n’est plus valable') });
  });

  it('panneau de projet : liens limités à ce projet ; accord « projet » : seulement l’écran de ce projet', async () => {
    await install([{ permission: 'ui.panel', scope: { kind: 'project', projectId: p1 } }, { permission: 'data.read', scope: WS }]);
    expect(await panels('workspace')).toEqual([]);
    expect(await panels('project', p2)).toEqual([]);
    await expect(show('project', p2)).rejects.toMatchObject({ code: 'VALIDATION' });
    const replies = render({ blocks: [{ kind: 'link', itemId: a2 }] });
    await show('project', p1);
    expect(replies[0]).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    render({ blocks: [{ kind: 'link', itemId: a1 }] });
    await show('project', p1);
    expect((await only('project', p1)).description).toEqual({ blocks: [{ kind: 'link', itemId: a1 }] });
  });
});

describe('actions (T6, ADRN8-9)', () => {
  it('action déclarée, valeurs contrôlées ; action inconnue, champ inconnu, choix hors liste, texte trop long ou avec contrôle, instance périmée : refusés', async () => {
    await install([{ permission: 'ui.panel', scope: WS }], ['ui.panel']);
    render(SIMPLE);
    const first = (await show()).panel!;
    const act = (extra: Record<string, unknown>) => app.call('extensions.panelAction', { id: ID, placement: 'workspace', instanceId: first.instanceId, action: 'relancer', ...extra } as never);
    await expect(act({ action: 'inconnue' })).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const values of [{ autre: 'x' }, { niveau: 'moyen' }, { note: 'x'.repeat(501) }, { note: 'a\u202eb' }, { constructor: 'x' }]) {
      await expect(act({ values }), JSON.stringify(values)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(app.call('extensions.panelAction', { id: ID, placement: 'workspace', values: { note: 'x' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Clé « __proto__ » : jamais transmise au code (retirée à la validation des paramètres).
    await act({ values: JSON.parse('{"__proto__":"x","note":"a"}') as Record<string, string> });
    expect(host.requests.at(-1)!.input).toEqual({ panel: { placement: 'workspace', projectId: null }, action: 'relancer', values: { note: 'a' } });
    const current = (await only()).instanceId;
    const r = await app.call('extensions.panelAction', { id: ID, placement: 'workspace', instanceId: current, action: 'relancer', values: { note: 'bonjour', niveau: 'haut' } });
    expect(host.requests.at(-1)!.input).toEqual({ panel: { placement: 'workspace', projectId: null }, action: 'relancer', values: { note: 'bonjour', niveau: 'haut' } });
    // L'instance a changé : l'ancienne est périmée.
    expect(r.panel!.instanceId).not.toBe(current);
    await expect(act({})).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('périmé') });
  });
});

describe('retraits (T7, T8, T9, T13)', () => {
  it('ui.panel retiré, plafond resserré, politique modifiée, désactivation, mise à jour : panneau retiré ; désinstallation : plus de panneau', async () => {
    const r = await install([{ permission: 'ui.panel', scope: WS }, { permission: 'data.read', scope: WS }], ['ui.panel', 'data.read']);
    const publish = async () => {
      render(SIMPLE);
      await show();
      expect((await only()).description).toEqual(SIMPLE);
    };
    await publish();
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: null });
    expect((await only()).description).toBeNull();
    await publish();
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: [{ permission: 'data.read', scope: WS }] });
    expect(await panels()).toEqual([]);
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: null });
    await publish();
    await app.call('extensions.revoke', { id: ID, grantId: r.extension.grants.find((g) => g.permission === 'data.read')!.id });
    expect((await only()).description).toBeNull();
    await publish();
    await app.call('extensions.disable', { id: ID, reason: 'essai' });
    expect(await panels()).toEqual([]);
    await app.call('extensions.enable', { id: ID });
    expect((await only()).description).toBeNull();
    await publish();
    await app.call('extensions.revoke', { id: ID, grantId: r.extension.grants.find((g) => g.permission === 'ui.panel')!.id });
    expect(await panels()).toEqual([]);
    // Pendant l'exécution : retrait de l'accord → exécution arrêtée, rien publié.
    await app.call('extensions.grant', { id: ID, grant: { permission: 'ui.panel', scope: WS } });
    let release: () => void = () => undefined;
    host.program = async (ctx) => {
      await ctx.call('ui.render', SIMPLE);
      await new Promise((res) => (release = () => res(null)));
      return null;
    };
    const count = host.requests.length;
    const running = show();
    while (host.requests.length === count) await new Promise((res) => setImmediate(res));
    await new Promise((res) => setTimeout(res, 20));
    const g = (await app.call('extensions.get', { id: ID })).grants.find((x) => x.permission === 'ui.panel' && x.revokedAt === null)!;
    await app.call('extensions.revoke', { id: ID, grantId: g.id });
    const done = await running;
    release();
    expect(done.run.outcome).toBe('stopped');
    expect(done.panel).toBeNull();
    // Mise à jour (identité commune par signature) : panneau publié retiré.
    await app.call('extensions.grant', { id: ID, grant: { permission: 'ui.panel', scope: WS } });
    await publish();
    await app.call('extensions.uninstall', { id: ID, reason: 'essai' });
    expect(await panels()).toEqual([]);
  });

  it('T13 fermeture puis réouverture de l’espace : rien de publié ne subsiste', async () => {
    await install([{ permission: 'ui.panel', scope: WS }], ['ui.panel']);
    render(SIMPLE);
    await show();
    const dir = join(env.workspacesDir, 'espace');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect((await only()).description).toBeNull();
  });

  it('mise à jour signée par la même clé : panneau publié retiré', async () => {
    const key = publisherKey();
    const v1 = buildCodeExtension(file('v1.posext'), 'return 1;', { permissions: ['ui.panel'], sign: { key } });
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: [{ permission: 'ui.panel', scope: WS }] });
    render(SIMPLE);
    await show();
    expect((await only()).description).toEqual(SIMPLE);
    const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: ['ui.panel'], sign: { key } });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    await app.call('extensions.install', { path: v2, checksum: i2.checksum });
    expect((await only()).description).toBeNull();
  });
});

describe('compte (ADRN8-2, T11, T12)', () => {
  it('mode équipe : description liée au compte ; rien pour un autre compte ; instance d’un autre compte refusée ; panneau de projet seulement si le projet est lisible', async () => {
    await install([{ permission: 'ui.panel', scope: WS }, { permission: 'data.read', scope: WS }]);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    render({ blocks: [{ kind: 'link', itemId: a1 }] });
    const mine = (await show('project', p1)).panel!;
    expect(mine.description).toEqual({ blocks: [{ kind: 'link', itemId: a1 }] });
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const role = await app.call('access.createRole', {
      name: 'Lecteur P2',
      permissions: [
        { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: p2 } },
        { grant: { kind: 'capability', method: 'extensions.panels' }, scope: WS },
        { grant: { kind: 'capability', method: 'extensions.panelAction' }, scope: WS },
      ],
    });
    await app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bob.id });
    // Projet illisible pour Bob : aucun panneau, aucune action.
    expect(await panels('project', p1)).toEqual([]);
    await expect(app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: p1, instanceId: mine.instanceId, action: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Projet lisible : panneau vide pour Bob (rien de ce qu'a produit le propriétaire).
    expect((await only('project', p2)).description).toBeNull();
    // Retour au propriétaire : ce qu'il avait produit a été retiré au changement de compte.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await only('project', p1)).description).toBeNull();
  });
});
