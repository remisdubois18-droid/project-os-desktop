/**
 * SEC-2d — REV-IA-5 (a) et SEC-6 : extensions qui exécutent du code désactivées sous Windows et macOS, refus clair à
 * TOUS les points d'entrée ; extensions de contenu seul installables et utilisables ; Linux strictement inchangé ; une
 * isolation momentanément indisponible (option `--no-sandbox`) reste distincte : elle ne bloque que l'exécution.
 *
 * Reprise après relecture (C-1) : la règle échoue fermée (sans hôte ou plateforme non vérifiée : refus) ; essais
 * complémentaires dans `sec2d-extensions-code-reprise.test.ts`.
 *
 * Simulation de la plateforme : le backend ne connaît la plateforme que par `ExtensionHost.status()`. Le double d'hôte
 * `FakeHost` (il n'exécute aucun code) rend `platformStatus({ platform })`, fonction de production de l'hôte réel.
 * `host.requests` compte les exécutions confiées à l'hôte : sur une plateforme désactivée, il doit rester vide.
 * Écran : `CodePanel` et `ExtensionsPage` rendus en HTML statique, données venues du backend de l'essai. Le code de
 * l'interface et React sont chargés à l'exécution seulement (`import()` d'un nom non littéral) : ils sont typés par
 * `tsconfig.web.json` (DOM) ; les types de React dans la configuration des essais d'intégration fausseraient le typage
 * des essais e2e.
 */
import { join } from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_HOST_STATUS, registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessScope } from '../../src/core/contracts/api/access';
import { CODE_EXTENSIONS_DISABLED_PLATFORMS, CODE_EXTENSIONS_SUPPORTED_PLATFORMS, codeExtensionsDisabledMessage, codePlatformRefusal } from '../../src/core/extensions';
import { platformStatus } from '../../src/main/extension-host/probe';
import { EXT_METHOD_KEY, buildCodeExtension, buildExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

/* ------------------------------------------------------------------ Écran : données de l'essai */

const screen = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, call: (method: string) => ({ __method: method }), onAppEvent: () => () => undefined };
});
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const m = (fetcher() as { __method?: string } | null)?.__method;
    return { data: m ? screen.data[m] : undefined, error: null, loading: false, reload: () => undefined };
  },
}));

const RUNTIME = {
  react: 'react',
  server: 'react-dom/server',
  codePanel: '../../src/renderer/features/extensions/CodePanel',
  page: '../../src/renderer/features/extensions/ExtensionsPage',
  toast: '../../src/renderer/components/toast',
};
async function renderScreen(which: 'codePanel' | 'page', props: Record<string, unknown> = {}): Promise<string> {
  const { createElement } = (await import(RUNTIME.react)) as { createElement: (type: unknown, props: unknown, ...children: unknown[]) => unknown };
  const { renderToStaticMarkup } = (await import(RUNTIME.server)) as { renderToStaticMarkup: (element: unknown) => string };
  const { ToastProvider } = (await import(RUNTIME.toast)) as { ToastProvider: unknown };
  const component = which === 'codePanel' ? ((await import(RUNTIME.codePanel)) as { CodePanel: unknown }).CodePanel : ((await import(RUNTIME.page)) as { ExtensionsPage: unknown }).ExtensionsPage;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(component, props)));
}

/* ------------------------------------------------------------------ Plateformes et texte attendu */

type Plat = 'win32' | 'darwin';
const LABEL: Record<Plat, string> = { win32: 'Windows', darwin: 'macOS' };
const statusFor = (platform: string, noSandboxSwitch = false) => platformStatus({ platform, noSandboxSwitch, weakeningSwitches: [], uid: platform === 'win32' ? undefined : 1001 });
/** Texte demandé par le propriétaire (REV-IA-5 a), en français simple, sans référence interne. */
const general = (plat: Plat) => `Les extensions qui exécutent du code sont désactivées sous ${LABEL[plat]}. Les extensions de contenu (méthodes, modèles) restent utilisables.`;

/** Refus clair : contient le texte du propriétaire pour la plateforme. */
function expectClair(msg: string | null | undefined, plat: Plat, where: string): void {
  expect(msg ?? '(aucun refus : le point d’entrée laisse passer)', `${where} : refus clair attendu sous ${LABEL[plat]}`).toContain(general(plat));
}
async function refus(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

const ID = 'exemple.lecture';
const WS: AccessScope = { kind: 'workspace' };
const READ = { permission: 'data.read', scope: WS };
const PANEL = { permission: 'ui.panel', scope: WS };
const SCHED = { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } };
const FAR = '2100-01-01T00:00:00.000Z';
const FARTHER = '2100-01-02T00:00:00.000Z';

let env: TestEnv | null = null;
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env?.cleanup();
  env = null;
  screen.data = {};
});

async function setup(platform: Plat | 'linux', noSandbox = false) {
  env = testEnv();
  const app = env.makeApp({ platform });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const host = new FakeHost();
  host.isolation = statusFor(platform, noSandbox);
  registerExtensionHost(app, host);
  const file = (n: string) => join(env!.root, n);
  /** Extension à code installée comme sur un poste Linux (espace d'avant, ou reçu), puis plateforme simulée rendue. */
  const installedOnLinux = async (permissions: string[], grants: { permission: string; scope: AccessScope; schedule?: { everyMinutes: number } }[]) => {
    const keep = host.isolation;
    host.isolation = statusFor('linux');
    const path = buildCodeExtension(file(`code-${permissions.join('-')}.posext`), 'return 1;', { permissions });
    const i = await app.call('extensions.inspect', { path });
    expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
    host.isolation = keep;
  };
  const skippedEvents = () =>
    app.currentSession!.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.schedule_skipped' ORDER BY rowid").map((e) => (JSON.parse(e.data) as { reason: string }).reason);
  return { app, host, projectId, file, installedOnLinux, skippedEvents };
}

describe('SEC-2d — règle unique (`src/core/extensions`)', () => {
  it('échec fermé (reprise C-1) : code admis sous Linux seulement ; Windows et macOS nommés ; plateforme inconnue, inattendue ou absence d’hôte : refus', () => {
    expect(CODE_EXTENSIONS_SUPPORTED_PLATFORMS).toEqual(['linux']);
    expect(Object.keys(CODE_EXTENSIONS_DISABLED_PLATFORMS).sort()).toEqual(['darwin', 'win32']);
    expect(codeExtensionsDisabledMessage('linux')).toBeNull();
    expect(codeExtensionsDisabledMessage('win32')).toBe(general('win32'));
    expect(codeExtensionsDisabledMessage('darwin')).toBe(general('darwin'));
    for (const p of ['inconnue', 'test', 'freebsd', '', 'Linux', 'linux ', '__proto__', 'constructor', 'hasOwnProperty']) {
      expect(codeExtensionsDisabledMessage(p), JSON.stringify(p)).toMatch(/ne sont pas prises en charge sur ce système/);
    }
    // NO_HOST_STATUS (« inconnue ») : refusé ; sans hôte, le texte du refus est celui de l'absence d'hôte (essai de reprise).
    expect(codeExtensionsDisabledMessage(NO_HOST_STATUS.platform)).not.toBeNull();
    // Dérogation de la recette X4 : seulement un hôte DÉCLARÉ, disponible, sous Windows.
    const q = { available: true, platform: 'win32', mechanism: 'm', reason: 'r' };
    expect(codePlatformRefusal(q, { qualificationHost: true })).toBeNull();
    expect(codePlatformRefusal(q)).toBe(general('win32'));
    expect(codePlatformRefusal({ ...q, available: false }, { qualificationHost: true })).toBe(general('win32'));
    expect(codePlatformRefusal({ ...q, platform: 'darwin' }, { qualificationHost: true })).toBe(general('darwin'));
    expect(codePlatformRefusal({ ...q, platform: 'freebsd' }, { qualificationHost: true })).not.toBeNull();
  });
});

/* ================================================================== win32 puis darwin */

describe.each(['win32', 'darwin'] as const)('SEC-2d — extensions à code sous %s : refus clair à chaque point d’entrée', (plat) => {
  it('0. statut de l’isolation : indisponible, texte du propriétaire (sans référence interne de lot)', async () => {
    const s = await setup(plat);
    const st = await s.app.call('extensions.isolation');
    expect(st.available).toBe(false);
    expect(st.platform).toBe(plat);
    expect(st.reason).toBe(general(plat));
    expect(st.reason).not.toMatch(/lot X|\(lot /);
  });

  it('1. installation : constat bloquant clair, installation refusée ; une extension de contenu seul s’installe et sert', async () => {
    const s = await setup(plat);
    const decl = buildExtension(s.file('decl.posext'));
    const di = await s.app.call('extensions.inspect', { path: decl });
    expect(di.installable).toBe(true);
    await s.app.call('extensions.install', { path: decl, checksum: di.checksum });
    expect((await s.app.call('methods.list')).some((m) => m.key === EXT_METHOD_KEY)).toBe(true);

    const path = buildCodeExtension(s.file('code.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    const f = i.findings.find((x) => x.code === 'code_platform_disabled');
    expect(f?.severity).toBe('blocking');
    expectClair(f?.message, plat, 'extensions.inspect');
    expect(i.installable).toBe(false);
    const msg = await refus(s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [] }));
    expectClair(msg, plat, 'extensions.install');
    expect((await s.app.call('extensions.list')).map((e) => e.id)).not.toContain(ID);
  });

  it('2. réactivation (`enable`) refusée clairement ; désactiver et désinstaller restent permis', async () => {
    const s = await setup(plat);
    await s.installedOnLinux(['data.read'], []);
    await s.app.call('extensions.disable', { id: ID, reason: 'essai' });
    expectClair(await refus(s.app.call('extensions.enable', { id: ID })), plat, 'extensions.enable');
    expect((await s.app.call('extensions.get', { id: ID })).state).toBe('disabled');
    expect((await s.app.call('extensions.uninstall', { id: ID, reason: 'essai' })).state).toBe('uninstalled');
  });

  it('3. accord de permission sur ce poste (`checkGrant`) refusé clairement, rien d’enregistré', async () => {
    const s = await setup(plat);
    await s.installedOnLinux(['data.read'], []);
    expectClair(await refus(s.app.call('extensions.grant', { id: ID, grant: READ })), plat, 'extensions.grant');
    expect((await s.app.call('extensions.get', { id: ID })).grants.filter((g) => g.revokedAt === null)).toEqual([]);
  });

  it('4. exécution manuelle refusée clairement, rien confié à l’hôte', async () => {
    const s = await setup(plat);
    await s.installedOnLinux(['data.read'], [READ]);
    expectClair(await refus(s.app.call('extensions.run', { id: ID, input: { projectId: s.projectId } })), plat, 'extensions.run');
    expect(s.host.requests).toHaveLength(0);
  });

  it('5. planification : report sans exécution « refusée » à chaque échéance, une seule trace', async () => {
    const s = await setup(plat);
    await s.installedOnLinux(['schedule'], [SCHED]);
    const t1 = await runScheduledTick(s.app, FAR);
    const t2 = await runScheduledTick(s.app, FARTHER);
    expect(t1.started).toEqual([]);
    expect(t2.started).toEqual([]);
    expectClair(t1.skipped[0]?.reason, plat, 'planification (report)');
    expect(s.host.requests).toHaveLength(0);
    expect((await s.app.call('extensions.activity', { id: ID })).runs).toEqual([]);
    const traces = s.skippedEvents();
    expect(traces).toHaveLength(1);
    expectClair(traces[0], plat, 'planification (trace)');
  });

  it('6. paquet mixte (méthode + code) refusé en entier (SEC-6) : rien installé, pas même la méthode', async () => {
    const s = await setup(plat);
    const path = buildExtension(s.file('mixte.posext'), { id: 'exemple.mixte', code: 'return 1;', permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    const f = i.findings.find((x) => x.code === 'code_platform_disabled');
    expect(f?.severity).toBe('blocking');
    expectClair(f?.message, plat, 'extensions.inspect (paquet mixte)');
    expect(f?.message).toMatch(/refusé en entier/);
    expect(i.installable).toBe(false);
    for (const grants of [[], [READ]]) {
      expectClair(await refus(s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants })), plat, 'extensions.install (paquet mixte)');
    }
    expect((await s.app.call('extensions.list')).map((e) => e.id)).not.toContain('exemple.mixte');
    expect((await s.app.call('methods.list', { includeDrafts: true })).some((m) => m.key === EXT_METHOD_KEY)).toBe(false);
  });

  it('7. réception par synchronisation : extension visible, exécution, accord et réactivation refusés clairement', async () => {
    env = testEnv();
    const root = env.root;
    const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
    const station = (name: string, platform: string) => {
      const a = env!.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, platform });
      const h = new FakeHost();
      h.isolation = statusFor(platform);
      registerExtensionHost(a, h);
      return { app: a, host: h };
    };
    const A = station('Camille', 'linux');
    await A.app.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await A.app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const path = buildCodeExtension(join(root, 'lecture.posext'), 'return 1;', { permissions: ['data.read', 'ui.panel'] });
    const i = await A.app.call('extensions.inspect', { path });
    await A.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [READ, PANEL] });
    const camilleId = (await A.app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const archive = join(root, 'etat-initial.zip');
    await A.app.call('backup.create', { destination: archive });
    const P = station('Point', 'linux');
    await openPointWorkspace(P.app, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(P.app, join(root, 'point')) });
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await A.app.call('sync.configure', { url, profile: 'poste' });

    const B = station('Poste-B', plat);
    await B.app.call('sync.join', { url, profile: 'poste', token: (await A.app.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await B.app.call('access.selectAccount', { accountId: camilleId });
    // Reçue et visible, état commun à l'équipe inchangé (« active » sur les postes Linux).
    const got = await B.app.call('extensions.get', { id: ID });
    expect(got.kind).toBe('code');
    expect((await B.app.call('extensions.list')).map((e) => e.id)).toContain(ID);
    expectClair(await refus(B.app.call('extensions.run', { id: ID, input: { projectId } })), plat, 'poste reçu : extensions.run');
    expectClair(await refus(B.app.call('extensions.grant', { id: ID, grant: READ })), plat, 'poste reçu : extensions.grant');
    await B.app.call('extensions.disable', { id: ID, reason: 'essai' });
    expectClair(await refus(B.app.call('extensions.enable', { id: ID })), plat, 'poste reçu : extensions.enable');
    expect(B.host.requests).toHaveLength(0);
  });

  it('8. panneaux : panneau proposé avec le refus d’emblée (`lastIssue`), sans exécution ; action refusée, rien confié à l’hôte', async () => {
    const s = await setup(plat);
    await s.installedOnLinux(['ui.panel', 'data.read'], [PANEL, READ]);
    const views = await s.app.call('extensions.panels', { placement: 'project', projectId: s.projectId });
    expect(views.map((v) => v.extensionId)).toEqual([ID]);
    expect(views[0]!.lastIssue?.outcome).toBe('isolation_unavailable');
    expectClair(views[0]!.lastIssue?.message, plat, 'extensions.panels');
    expect((await s.app.call('extensions.activity', { id: ID })).runs).toEqual([]);
    let msg: string | null = null;
    try {
      const r = await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.projectId });
      msg = r.run.outcome === 'completed' ? null : r.run.message;
    } catch (e) {
      msg = e instanceof Error ? e.message : String(e);
    }
    expectClair(msg, plat, 'extensions.panelAction');
    expect(s.host.requests).toHaveLength(0);
  });

  it('9. écran : refus affiché, « Exécuter » désactivé, « Accorder » retiré ; liste : « désactivée sur ce poste »', async () => {
    const s = await setup(plat);
    await s.installedOnLinux(['data.read'], []);
    const ext = await s.app.call('extensions.get', { id: ID });
    expect(ext.state).toBe('active'); // état commun inchangé : la marque est propre au poste
    screen.data = {
      'extensions.isolation': await s.app.call('extensions.isolation'),
      'projects.list': await s.app.call('projects.list'),
      'extensions.activity': await s.app.call('extensions.activity', { id: ID }),
      'extensions.list': await s.app.call('extensions.list'),
    };
    const html = await renderScreen('codePanel', { ext });
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain(general(plat));
    const runButton = /<button[^>]*>Exécuter<\/button>/.exec(html)?.[0] ?? '';
    expect(runButton, 'écran : bouton « Exécuter » présent').not.toBe('');
    expect(runButton, 'écran : « Exécuter » désactivé').toContain('disabled=""');
    expect(text, 'écran : « Accorder » non proposé').not.toMatch(/Accorder «/);
    const page = await renderScreen('page');
    expect(page.replace(/<[^>]+>/g, ' ')).toMatch(/Désactivée sur ce poste/);
  });
});

/* ================================================================== Linux inchangé, isolation momentanément indisponible distincte */

describe('SEC-2d — Linux reste inchangé (témoin)', () => {
  it('installation, activation, accord, exécution, planification, panneau, paquet mixte et écran passent', async () => {
    const s = await setup('linux');
    const st = await s.app.call('extensions.isolation');
    expect(st).toEqual(statusFor('linux'));
    const path = buildCodeExtension(s.file('code.posext'), 'return 1;', { permissions: ['data.read', 'ui.panel', 'schedule'] });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.installable).toBe(true);
    expect(i.findings.some((f) => f.code === 'code_platform_disabled')).toBe(false);
    await s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [PANEL, SCHED] });
    await s.app.call('extensions.disable', { id: ID, reason: 'essai' });
    expect((await s.app.call('extensions.enable', { id: ID })).state).toBe('active');
    expect((await s.app.call('extensions.grant', { id: ID, grant: READ })).grants.some((g) => g.permission === 'data.read' && g.revokedAt === null)).toBe(true);
    expect((await s.app.call('extensions.run', { id: ID, input: { projectId: s.projectId } })).run.outcome).toBe('completed');
    expect((await runScheduledTick(s.app, FAR)).started).toEqual([ID]);
    const views = await s.app.call('extensions.panels', { placement: 'project', projectId: s.projectId });
    expect(views.map((v) => [v.extensionId, v.lastIssue])).toEqual([[ID, null]]);
    expect((await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.projectId })).run.outcome).toBe('completed');
    expect(s.host.requests).toHaveLength(3);
    expect(s.skippedEvents()).toEqual([]);
    // Paquet mixte : installé en entier.
    const mixte = buildExtension(s.file('mixte.posext'), { id: 'exemple.mixte', code: 'return 1;', permissions: ['data.read'] });
    const mi = await s.app.call('extensions.inspect', { path: mixte });
    expect(mi.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    await s.app.call('extensions.install', { path: mixte, checksum: mi.checksum, acceptUnsigned: true, grants: [READ] });
    expect((await s.app.call('methods.list')).some((m) => m.key === EXT_METHOD_KEY)).toBe(true);
    // Écran : « Exécuter » actif, « Accorder » proposé pour une permission non accordée ; aucune marque dans la liste.
    await s.app.call('extensions.revoke', { id: ID, grantId: (await s.app.call('extensions.get', { id: ID })).grants.find((g) => g.permission === 'data.read' && g.revokedAt === null)!.id, reason: 'essai' });
    const ext = await s.app.call('extensions.get', { id: ID });
    screen.data = { 'extensions.isolation': st, 'projects.list': [], 'extensions.activity': { runs: [], calls: [] }, 'extensions.list': await s.app.call('extensions.list') };
    const html = await renderScreen('codePanel', { ext });
    const runButton = /<button[^>]*>Exécuter<\/button>/.exec(html)?.[0] ?? '';
    expect(runButton).not.toBe('');
    expect(runButton).not.toContain('disabled');
    expect(html).toMatch(/Accorder « data\.read »/);
    const page = await renderScreen('page');
    expect(page).not.toMatch(/Désactivée sur ce poste/);
  });

  it('isolation momentanément indisponible (--no-sandbox) : installation et accord permis, seule l’exécution est refusée', async () => {
    const s = await setup('linux', true);
    const st = await s.app.call('extensions.isolation');
    expect(st).toEqual(statusFor('linux', true));
    const path = buildCodeExtension(s.file('code.posext'), 'return 1;', { permissions: ['data.read', 'schedule'] });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.installable).toBe(true);
    await s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [READ, SCHED] });
    const msg = await refus(s.app.call('extensions.run', { id: ID }));
    expect(msg).toMatch(/--no-sandbox/);
    expect(msg).not.toMatch(/désactivées sous/);
    // Seconde relecture (R-2) : sous Linux, l'exécution MANUELLE refusée faute d'isolation reste inscrite et tracée,
    // comme avant la règle (seul le refus de plateforme précède l'inscription).
    expect((await s.app.call('extensions.activity', { id: ID })).runs).toEqual([expect.objectContaining({ outcome: 'isolation_unavailable', calls: 0, endedAt: expect.any(String) })]);
    const failed = (await s.app.call('history.list', { limit: 100 })).filter((h) => h.action === 'extensions.run_failed');
    expect(failed).toHaveLength(1);
    // Planification : comportement d'avant (exécution tentée, refus tracé par l'exécution elle-même).
    expect((await runScheduledTick(s.app, FAR)).started).toEqual([ID]);
    expect(s.skippedEvents()).toEqual([]);
    expect(s.host.requests).toHaveLength(0);
  });
});
