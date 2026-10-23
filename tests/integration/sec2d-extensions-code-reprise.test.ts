/**
 * SEC-2d, reprise après relecture hostile (`revue-2d.md`) : sondes de la relecture intégrées (R1 à R5) et essais des
 * correctifs.
 * - C-1 : la règle échoue FERMÉE (sans hôte, statut qui lève, absent ou mal formé, plateforme inattendue ou inconnue :
 *   code refusé à l'installation, à l'accord et à l'exécution, avec un message clair) ; Linux avec hôte : inchangé.
 * - C-2 : recette de qualification Windows (lot X4) : seul un hôte qui se DÉCLARE hôte de qualification
 *   (`declareQualificationHost`, appelé par l'hôte de la recette) lève la règle ; un hôte ordinaire win32 reste refusé.
 * - C-3 : « Afficher » des panneaux désactivé ; aucune exécution refusée inscrite par un clic.
 * - C-4 : points d'entrée des 8 défauts injectés par la relecture (INJ-A à INJ-H).
 * - m-1 à m-5 : Linux sans la ligne de version courante, impasse « réactivez-la », précédence des refus, écran fermé
 *   tant que le statut manque, échéance annoncée pour rien.
 *
 * Plateforme simulée par le double d'hôte (`FakeHost`, aucun code exécuté) et la fonction de production
 * `platformStatus` ; écran rendu en HTML statique (React chargé à l'exécution, voir l'essai `sec2d-…-plateformes`).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { declareQualificationHost, isQualificationHost } from '../../src/backend/modules/extensions/code-rule';
import { registerExtensionHost, unregisterExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import type { AccessScope } from '../../src/core/contracts/api/access';
import { CODE_REFUSAL_NO_HOST, CODE_REFUSAL_UNREADABLE_STATUS } from '../../src/core/extensions';
import { MECHANISM, platformStatus } from '../../src/main/extension-host/probe';
import { buildCodeExtension, buildExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

/* ------------------------------------------------------------------ Écran : données de l'essai */

const screen = vi.hoisted(() => ({ data: {} as Record<string, unknown>, errors: {} as Record<string, unknown> }));
vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, call: (method: string) => ({ __method: method }), onAppEvent: () => () => undefined };
});
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const m = (fetcher() as { __method?: string } | null)?.__method;
    return { data: m ? screen.data[m] : undefined, error: (m && screen.errors[m]) ?? null, loading: false, reload: () => undefined };
  },
}));
const RUNTIME = {
  react: 'react',
  server: 'react-dom/server',
  codePanel: '../../src/renderer/features/extensions/CodePanel',
  page: '../../src/renderer/features/extensions/ExtensionsPage',
  panels: '../../src/renderer/features/extensions/ExtensionPanels',
  toast: '../../src/renderer/components/toast',
};
async function render(which: 'codePanel' | 'page' | 'detail' | 'panel', props: Record<string, unknown> = {}): Promise<string> {
  const { createElement } = (await import(RUNTIME.react)) as { createElement: (t: unknown, p: unknown, ...c: unknown[]) => unknown };
  const { renderToStaticMarkup } = (await import(RUNTIME.server)) as { renderToStaticMarkup: (e: unknown) => string };
  const { ToastProvider } = (await import(RUNTIME.toast)) as { ToastProvider: unknown };
  const component =
    which === 'codePanel'
      ? ((await import(RUNTIME.codePanel)) as { CodePanel: unknown }).CodePanel
      : which === 'panel'
        ? ((await import(RUNTIME.panels)) as { PanelFrame: unknown }).PanelFrame
        : ((await import(RUNTIME.page)) as Record<string, unknown>)[which === 'page' ? 'ExtensionsPage' : 'Detail'];
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(component, props)));
}
const buttonOf = (html: string, label: RegExp) => new RegExp(`<button[^>]*>${label.source}</button>`).exec(html)?.[0] ?? '';

/* ------------------------------------------------------------------ Mise en place */

const WS: AccessScope = { kind: 'workspace' };
const READ = { permission: 'data.read', scope: WS };
const SCHED = { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } };
const PANEL = { permission: 'ui.panel', scope: WS };
const FAR = '2100-01-01T00:00:00.000Z';
const FARTHER = '2100-01-02T00:00:00.000Z';
const statusFor = (platform: string) => platformStatus({ platform, noSandboxSwitch: false, weakeningSwitches: [], uid: platform === 'win32' ? undefined : 1001 });
/** Statut exact rendu par l'hôte de la recette X4 (`QualificationHost.status()`) quand ses conditions sont réunies. */
const QUALIFICATION_STATUS = { available: true, platform: 'win32', mechanism: MECHANISM, reason: 'Qualification Windows uniquement ; produit non activé.' };
const INTERNAL = /REV-IA|SEC-\d|lot X\d|code_platform_disabled|D-SEC|ADR|EC-\d|R-\d/;
async function refus(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
  screen.data = {};
  screen.errors = {};
});

async function setup(appPlatform: string, host: FakeHost | null) {
  env = testEnv();
  const app = env.makeApp({ platform: appPlatform });
  const dir = join(env.workspacesDir, 'espace');
  await app.call('workspace.create', { directory: dir, name: 'Espace' });
  const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  if (host) registerExtensionHost(app, host);
  const file = (n: string) => join(env!.root, n);
  const runs = async (id: string) => (await app.call('extensions.activity', { id })).runs;
  return { app, host, projectId, file, dir, runs };
}
const hostWith = (status: { available: boolean; platform: string; mechanism: string | null; reason: string }) => {
  const h = new FakeHost();
  h.isolation = status;
  return h;
};
/** Extension à code installée comme sur un poste Linux, puis statut de la plateforme simulée rendu. */
async function installOnLinux(s: Awaited<ReturnType<typeof setup>>, id: string, permissions: string[], grants: unknown[], version = '1.0.0') {
  const keep = s.host!.isolation;
  s.host!.isolation = statusFor('linux');
  const path = buildCodeExtension(s.file(`${id}-${version}.posext`), 'return 1;', { id, version, permissions });
  const i = await s.app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  await s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: grants as never });
  s.host!.isolation = keep;
}

/* ================================================================== C-1 : échec fermé */

describe('C-1 — la règle échoue fermée (installation, accord, exécution)', () => {
  const cases: [string, string, () => FakeHost | null, RegExp][] = [
    ['R1a hôte non branché, poste win32', 'win32', () => null, /Aucun environnement isolé n’est branché/],
    ['hôte non branché, poste Linux', 'linux', () => null, /Aucun environnement isolé n’est branché/],
    [
      'R1c statut qui lève',
      'win32',
      () => {
        const h = new FakeHost();
        h.status = () => {
          throw new Error('hôte muet');
        };
        return h;
      },
      /ne peut pas être lu/,
    ],
    [
      'statut absent',
      'linux',
      () => {
        const h = new FakeHost();
        h.status = () => undefined as never;
        return h;
      },
      /ne peut pas être lu/,
    ],
    ['statut mal formé', 'linux', () => hostWith({ available: true, platform: 42 as never, mechanism: null, reason: 'x' }), /ne peut pas être lu/],
    ['R1d plateforme inattendue (freebsd)', 'freebsd', () => hostWith(statusFor('freebsd')), /pas prises en charge sur ce système/],
    ['plateforme inconnue (hôte disponible)', 'linux', () => hostWith({ available: true, platform: 'inconnue', mechanism: 'm', reason: 'disponible' }), /pas prises en charge sur ce système/],
    ['ancien double « test »', 'linux', () => hostWith({ available: true, platform: 'test', mechanism: 'm', reason: 'disponible' }), /pas prises en charge sur ce système/],
  ];
  it.each(cases)('%s : statut, inspection, installation, accord, exécution refusés clairement', async (_name, appPlatform, makeHost, expected) => {
    const host = makeHost();
    const s = await setup(appPlatform, host);
    const st = await s.app.call('extensions.isolation');
    expect([st.available, st.mechanism]).toEqual([false, null]);
    expect(st.reason).toMatch(expected);
    const path = buildCodeExtension(s.file('code.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    const f = i.findings.find((x) => x.code === 'code_platform_disabled');
    expect(f?.severity).toBe('blocking');
    expect(f?.message).toMatch(expected);
    expect(i.installable).toBe(false);
    expect(await refus(s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [READ] }))).toMatch(expected);
    expect((await s.app.call('extensions.list')).map((e) => e.id)).not.toContain('exemple.lecture');
    // Extension déjà là (installée quand le poste l'admettait) : accord et exécution refusés, rien d'inscrit.
    const linux = new FakeHost();
    registerExtensionHost(s.app, linux);
    const path2 = buildCodeExtension(s.file('code2.posext'), 'return 1;', { permissions: ['data.read'] });
    const i2 = await s.app.call('extensions.inspect', { path: path2 });
    await s.app.call('extensions.install', { path: path2, checksum: i2.checksum, acceptUnsigned: true });
    if (host) registerExtensionHost(s.app, host);
    else unregisterExtensionHost(s.app);
    expect(await refus(s.app.call('extensions.grant', { id: 'exemple.lecture', grant: READ }))).toMatch(expected);
    expect(await refus(s.app.call('extensions.run', { id: 'exemple.lecture' }))).toMatch(expected);
    expect((await s.app.call('extensions.get', { id: 'exemple.lecture' })).grants.filter((g) => g.revokedAt === null)).toEqual([]);
    expect(await s.runs('exemple.lecture')).toEqual([]);
    expect(linux.requests).toEqual([]);
    // Message montré à la personne : sans référence interne.
    for (const m of [st.reason, f!.message]) expect(m).not.toMatch(INTERNAL);
  });

  it('extension de contenu seul : installable et utilisable sans hôte (inchangé)', async () => {
    const s = await setup('linux', null);
    const decl = buildExtension(s.file('decl.posext'));
    const di = await s.app.call('extensions.inspect', { path: decl });
    expect(di.installable).toBe(true);
    await s.app.call('extensions.install', { path: decl, checksum: di.checksum });
  });

  it('Linux avec un hôte réel disponible : inchangé (aucun constat, statut de l’hôte rendu tel quel)', async () => {
    const s = await setup('linux', hostWith(statusFor('linux')));
    expect(await s.app.call('extensions.isolation')).toEqual(statusFor('linux'));
    const path = buildCodeExtension(s.file('code.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.findings.some((f) => f.code === 'code_platform_disabled')).toBe(false);
    expect(i.installable).toBe(true);
  });

  it('textes du refus : sans hôte et statut illisible, clairs et sans référence interne', () => {
    for (const m of [CODE_REFUSAL_NO_HOST, CODE_REFUSAL_UNREADABLE_STATUS]) {
      expect(m).toMatch(/extensions qui exécutent du code/);
      expect(m).toMatch(/Les extensions de contenu \(méthodes, modèles\) restent utilisables\./);
      expect(m).not.toMatch(INTERNAL);
    }
  });
});

/* ================================================================== C-2 : recette de qualification Windows (X4) */

describe('C-2 — recette de qualification Windows (lot X4) : seule la déclaration de l’hôte lève la règle', () => {
  it('R2 hôte DÉCLARÉ de qualification, statut exact de la recette : la séquence de cases.ts passe (inspection, installation avec accords, exécution, planification, panneau)', async () => {
    const h = hostWith(QUALIFICATION_STATUS);
    declareQualificationHost(h);
    const s = await setup('win32', h);
    expect(await s.app.call('extensions.isolation')).toEqual(QUALIFICATION_STATUS);
    // install() de cases.ts : extension signée, accord de lecture, `assert(inspection.installable)`.
    const key = publisherKey();
    const grants = [{ permission: 'data.read', scope: { kind: 'type', projectId: s.projectId, typeKey: 'action' } }, PANEL, SCHED];
    const path = buildCodeExtension(s.file('q.posext'), 'return 17;', { id: 'qualification.case_1', name: 'Synthetic X4 extension', sign: { key }, permissions: ['data.read', 'ui.panel', 'schedule'] });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    expect(i.installable).toBe(true);
    await s.app.call('extensions.install', { path, checksum: i.checksum, grants: grants as never });
    h.program = async () => 17;
    const r = await s.app.call('extensions.run', { id: 'qualification.case_1', input: { projectId: s.projectId } });
    expect([r.run.outcome, r.result]).toEqual(['completed', 17]);
    expect((await runScheduledTick(s.app, FAR)).started).toEqual(['qualification.case_1']);
    const views = await s.app.call('extensions.panels', { placement: 'workspace' });
    expect(views.map((v) => [v.extensionId, v.lastIssue])).toEqual([['qualification.case_1', null]]);
    // Mise à jour signée par la même clé (cases.ts l. ~291) : installable.
    const update = buildCodeExtension(s.file('q2.posext'), 'return 18;', { id: 'qualification.case_1', version: '1.1.0', name: 'Synthetic X4 extension', sign: { key }, permissions: ['data.read', 'ui.panel', 'schedule'] });
    expect((await s.app.call('extensions.inspect', { path: update })).installable).toBe(true);
    expect(h.requests.length).toBe(2);
  });

  it('hôte ORDINAIRE au même statut (non déclaré) : refusé partout, texte Windows', async () => {
    const s = await setup('win32', hostWith(QUALIFICATION_STATUS));
    const st = await s.app.call('extensions.isolation');
    expect([st.available, st.reason]).toEqual([false, expect.stringMatching(/désactivées sous Windows/)]);
    const path = buildCodeExtension(s.file('q.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.installable).toBe(false);
    expect(await refus(s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true }))).toMatch(/désactivées sous Windows/);
  });

  it('hôte du produit sous Windows (statut de production) : étape « product_closed » de la recette — installation refusée', async () => {
    const s = await setup('win32', hostWith(statusFor('win32')));
    const path = buildCodeExtension(s.file('closed.posext'), 'throw new Error("CODE_MUST_NOT_EXECUTE");', { id: 'qualification.product_closed', sign: { key: publisherKey() } });
    const i = await s.app.call('extensions.inspect', { path });
    expect([i.installable, i.findings.some((f) => f.code === 'code_platform_disabled')]).toEqual([false, true]);
    expect(await refus(s.app.call('extensions.install', { path, checksum: i.checksum }))).not.toBeNull();
    expect((await s.app.call('extensions.list')).some((e) => e.id === 'qualification.product_closed')).toBe(false);
  });

  it('la déclaration ne vaut que pour un hôte disponible sous Windows : déclaré mais indisponible, ou sous macOS, ou plateforme inconnue → refusé', async () => {
    for (const status of [statusFor('win32'), { ...QUALIFICATION_STATUS, platform: 'darwin' }, { ...QUALIFICATION_STATUS, platform: 'inconnue' }]) {
      const h = hostWith(status);
      declareQualificationHost(h);
      const s = await setup(status.platform, h);
      const path = buildCodeExtension(s.file('q.posext'), 'return 1;', { permissions: ['data.read'] });
      expect((await s.app.call('extensions.inspect', { path })).installable, status.platform).toBe(false);
      env!.cleanup();
      env = null;
    }
  });

  it('la déclaration ne vient ni d’un paquet, ni d’un paramètre, ni du statut : un autre hôte au même statut n’est pas déclaré', async () => {
    const declared = hostWith(QUALIFICATION_STATUS);
    declareQualificationHost(declared);
    const other = hostWith({ ...QUALIFICATION_STATUS });
    expect([isQualificationHost(declared), isQualificationHost(other), isQualificationHost(null)]).toEqual([true, false, false]);
    const s = await setup('win32', other);
    // Paquet qui se dit « qualification » (champ inconnu du manifeste) : refusé à la lecture, jamais une dérogation.
    const path = buildCodeExtension(s.file('q.posext'), 'return 1;', { permissions: ['data.read'], mutate: (m) => Object.assign(m, { qualification: true, qualificationOnly: true }) });
    const msg = await refus(s.app.call('extensions.inspect', { path }).then((i) => (i.installable ? 'installable' : Promise.reject(new Error('refusé')))));
    expect(msg).not.toBeNull();
    // Paramètre d'appel ajouté : refusé par le contrat ou sans effet.
    const plain = buildCodeExtension(s.file('p.posext'), 'return 1;', { permissions: ['data.read'] });
    const r = await s.app.call('extensions.inspect', { path: plain, qualification: true } as never).then((i) => (i.installable ? 'installable' : 'refusé'), () => 'refusé');
    expect(r).toBe('refusé');
  });

  it('garde : aucun fichier du produit ne déclare un hôte de qualification ; l’hôte de la recette le fait', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|mjs|cjs)$/.test(n)) files.push(p);
      }
    };
    walk('src');
    const users = files.filter((f) => /declareQualificationHost|qualificationHosts/.test(readFileSync(f, 'utf8')));
    expect(users).toEqual([join('src', 'backend', 'modules', 'extensions', 'code-rule.ts')]);
    expect(files.filter((f) => f.startsWith(join('src', 'main')) && /code-rule/.test(readFileSync(f, 'utf8')))).toEqual([]);
    const fixture = readFileSync('tests/fixtures/extensions/windows-qualification/qualification-host.ts', 'utf8');
    expect(fixture).toMatch(/declareQualificationHost\(this\);/);
    const cases = readFileSync('tests/fixtures/extensions/windows-qualification/cases.ts', 'utf8');
    expect(cases).not.toMatch(/declareQualificationHost/); // seul l'hôte se déclare
  });
});

/* ================================================================== C-3, C-4 : points d'entrée sous win32 et darwin */

describe.each(['win32', 'darwin'] as const)('C-3, C-4 — points d’entrée sous %s', (plat) => {
  const LABEL = { win32: 'Windows', darwin: 'macOS' }[plat];
  const clear = new RegExp(`désactivées sous ${LABEL}`);

  it('R3a (INJ-A) mise à jour vers une nouvelle version À CODE d’une extension déjà installée : refusée clairement, version inchangée', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.maj', ['data.read'], [READ]);
    const path = buildCodeExtension(s.file('maj-2.posext'), 'return 2;', { id: 'exemple.maj', version: '2.0.0', permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.installable).toBe(false);
    expect(i.findings.find((f) => f.code === 'code_platform_disabled')?.message).toMatch(clear);
    expect(await refus(s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, keepGrants: [] } as never))).toMatch(clear);
    expect((await s.app.call('extensions.get', { id: 'exemple.maj' })).version).toBe('1.0.0');
  });

  it('R3b mise à jour vers une version de CONTENU SEUL : permise, accords retirés', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['data.read'], [READ]);
    const path = buildExtension(s.file('contenu-2.posext'), { id: 'exemple.lecture', version: '2.0.0' });
    const i = await s.app.call('extensions.inspect', { path });
    expect(i.installable).toBe(true);
    await s.app.call('extensions.install', { path, checksum: i.checksum });
    const d = await s.app.call('extensions.get', { id: 'exemple.lecture' });
    expect([d.version, d.kind, d.grants.filter((g) => g.revokedAt === null).length]).toEqual(['2.0.0', 'content', 0]);
  });

  it('R3c (m-2) extension à code désactivée : le constat ne renvoie pas vers une réactivation refusée, il donne le chemin (désinstaller, puis installer)', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['data.read'], []);
    await s.app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' });
    const path = buildExtension(s.file('contenu-2.posext'), { id: 'exemple.lecture', version: '2.0.0' });
    const i = await s.app.call('extensions.inspect', { path });
    const blocking = i.findings.filter((f) => f.severity === 'blocking').map((f) => f.message).join(' ');
    expect(blocking).not.toMatch(/réactivez-la/);
    expect(blocking).toMatch(/ne peut pas être réactivée sur ce poste/);
    expect(blocking).toMatch(/désinstallez-la d’abord/);
    // Le chemin annoncé fonctionne.
    await s.app.call('extensions.uninstall', { id: 'exemple.lecture', reason: 'essai' });
    const again = await s.app.call('extensions.inspect', { path });
    expect(again.installable).toBe(true);
    await s.app.call('extensions.install', { path, checksum: again.checksum });
    expect((await s.app.call('extensions.get', { id: 'exemple.lecture' })).state).toBe('active');
  });

  it('R3d (INJ-B) exécution d’une extension à code désactivée : refus de plateforme, pas « réactivez-la »', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['data.read'], []);
    await s.app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' });
    const msg = await refus(s.app.call('extensions.run', { id: 'exemple.lecture' }));
    expect(msg).toMatch(clear);
    expect(msg).not.toMatch(/réactivez-la/);
    expect(await s.runs('exemple.lecture')).toEqual([]);
  });

  it('R3e (INJ-C, INJ-D) planification : deux accords = deux traces ; réouverture de l’espace : aucune trace de plus', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.un', ['schedule'], [SCHED]);
    await installOnLinux(s, 'exemple.deux', ['schedule'], [SCHED]);
    const count = () => s.app.currentSession!.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'extensions.schedule_skipped'")!.n;
    await runScheduledTick(s.app, FAR);
    expect(count()).toBe(2);
    await runScheduledTick(s.app, FARTHER);
    expect(count()).toBe(2);
    await s.app.call('workspace.close');
    await s.app.call('workspace.open', { directory: s.dir });
    await runScheduledTick(s.app, '2100-01-03T00:00:00.000Z');
    expect(count()).toBe(2);
    expect(s.host!.requests).toEqual([]);
  });

  it('R3f (C-3) action de panneau : refusée avant toute inscription — aucune exécution « refusée » par clic, projet ou accueil', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['ui.panel', 'data.read'], [PANEL, READ]);
    for (const placement of ['project', 'workspace', 'project'] as const) {
      const msg = await refus(s.app.call('extensions.panelAction', { id: 'exemple.lecture', placement, projectId: placement === 'project' ? s.projectId : null }));
      expect(msg).toMatch(clear);
    }
    expect(await s.runs('exemple.lecture')).toEqual([]);
    expect(s.host!.requests).toEqual([]);
  });

  it('R3g (m-3) politique de signature violée + plateforme refusée : le refus dit la plateforme, aucune exécution inscrite', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['data.read'], []);
    await s.app.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [] });
    expect(await refus(s.app.call('extensions.run', { id: 'exemple.lecture' }))).toMatch(clear);
    expect(await s.runs('exemple.lecture')).toEqual([]);
  });

  it('R3h aucun message montré à la personne ne porte de référence interne', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['data.read', 'ui.panel', 'schedule'], [PANEL, SCHED]);
    const msgs: (string | null | undefined)[] = [];
    msgs.push((await s.app.call('extensions.isolation')).reason);
    const path = buildExtension(s.file('mixte.posext'), { id: 'exemple.mixte', code: 'return 1;', permissions: ['data.read'] });
    const i = await s.app.call('extensions.inspect', { path });
    msgs.push(...i.findings.map((f) => f.message));
    msgs.push(await refus(s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true })));
    msgs.push(await refus(s.app.call('extensions.grant', { id: 'exemple.lecture', grant: READ })));
    msgs.push(await refus(s.app.call('extensions.run', { id: 'exemple.lecture' })));
    msgs.push(await refus(s.app.call('extensions.panelAction', { id: 'exemple.lecture', placement: 'workspace' })));
    msgs.push(...(await s.app.call('extensions.panels', { placement: 'workspace' })).map((v) => v.lastIssue?.message));
    msgs.push(...(await runScheduledTick(s.app, FAR)).skipped.map((x) => x.reason));
    await s.app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' });
    msgs.push(await refus(s.app.call('extensions.enable', { id: 'exemple.lecture' })));
    const content = buildExtension(s.file('c2.posext'), { id: 'exemple.lecture', version: '2.0.0' });
    msgs.push(...(await s.app.call('extensions.inspect', { path: content })).findings.map((f) => f.message));
    expect(msgs.filter((m) => m && INTERNAL.test(m))).toEqual([]);
    expect(msgs.filter(Boolean).length).toBeGreaterThanOrEqual(10);
  });

  it('R3i (INJ-F) statut sans espace ouvert : règle appliquée', async () => {
    env = testEnv();
    const app = env.makeApp({ platform: plat });
    registerExtensionHost(app, hostWith(statusFor(plat)));
    const st = await app.call('extensions.isolation');
    expect([st.available, st.reason]).toEqual([false, expect.stringMatching(clear)]);
    const bare = testEnv();
    try {
      const noHost = bare.makeApp({ platform: 'linux' });
      expect(await noHost.call('extensions.isolation')).toMatchObject({ available: false, reason: CODE_REFUSAL_NO_HOST });
    } finally {
      bare.cleanup();
    }
  });

  it('INJ-H panneaux d’ACCUEIL et de projet : refus dit d’emblée, sans exécution', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['ui.panel', 'data.read'], [PANEL, READ]);
    for (const [placement, projectId] of [['workspace', null], ['project', s.projectId]] as const) {
      const views = await s.app.call('extensions.panels', { placement, projectId });
      expect(views.map((v) => v.extensionId), placement).toEqual(['exemple.lecture']);
      expect(views[0]!.lastIssue?.message, placement).toMatch(clear);
    }
    expect(await s.runs('exemple.lecture')).toEqual([]);
  });

  it('R3j lister, panneaux et planification ne modifient pas la table des extensions', async () => {
    const s = await setup(plat, hostWith(statusFor(plat)));
    await installOnLinux(s, 'exemple.lecture', ['ui.panel', 'schedule'], [PANEL, SCHED]);
    const before = s.app.currentSession!.db.all('SELECT * FROM extensions');
    await s.app.call('extensions.list');
    await s.app.call('extensions.get', { id: 'exemple.lecture' });
    await s.app.call('extensions.panels', { placement: 'workspace' });
    await runScheduledTick(s.app, FAR);
    await s.app.call('extensions.panelAction', { id: 'exemple.lecture', placement: 'workspace' }).catch(() => null);
    expect(s.app.currentSession!.db.all('SELECT * FROM extensions')).toEqual(before);
  });
});

/* ================================================================== Écran */

describe('écran (C-3, C-4, m-4, m-5)', () => {
  it('INJ-G détail sous Windows d’une extension à code désactivée : ni « Réactiver », marque et refus ; Linux : « Réactiver »', async () => {
    const s = await setup('win32', hostWith(statusFor('win32')));
    await installOnLinux(s, 'exemple.lecture', ['data.read'], []);
    await s.app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' });
    const ext = await s.app.call('extensions.get', { id: 'exemple.lecture' });
    screen.data = { 'extensions.isolation': await s.app.call('extensions.isolation'), 'projects.list': [], 'extensions.activity': { runs: [], calls: [] } };
    const html = await render('detail', { ext, onChanged: () => undefined });
    expect(buttonOf(html, /Réactiver/)).toBe('');
    expect(html).toMatch(/Désactivée sur ce poste/);
    expect(html).toMatch(/désactivées sous Windows/);
    // Témoin Linux : « Réactiver » proposé.
    screen.data['extensions.isolation'] = statusFor('linux');
    expect(buttonOf(await render('detail', { ext, onChanged: () => undefined }), /Réactiver/)).not.toBe('');
  });

  it('m-4 statut pas encore répondu ou en erreur : « Réactiver » retiré, « Exécuter » désactivé, « Accorder » retiré, « Afficher » désactivé', async () => {
    const s = await setup('linux', hostWith(statusFor('linux')));
    await installOnLinux(s, 'exemple.lecture', ['data.read'], []);
    const ext = await s.app.call('extensions.get', { id: 'exemple.lecture' });
    for (const errored of [false, true]) {
      screen.data = { 'projects.list': [], 'extensions.activity': { runs: [], calls: [] } }; // pas de 'extensions.isolation'
      screen.errors = errored ? { 'extensions.isolation': { code: 'INTERNAL', message: 'panne' } } : {};
      const code = await render('codePanel', { ext });
      expect(buttonOf(code, /Exécuter/), 'Exécuter').toContain('disabled');
      expect(code).not.toMatch(/Accorder «/);
      expect(code).toMatch(errored ? /n’a pas pu être lu/ : /Vérification de l’environnement isolé/);
      await s.app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' }).catch(() => null);
      const disabled = await s.app.call('extensions.get', { id: 'exemple.lecture' });
      expect(buttonOf(await render('detail', { ext: disabled, onChanged: () => undefined }), /Réactiver/), 'Réactiver').toBe('');
      const view = { extensionId: 'exemple.lecture', name: 'N', version: '1.0.0', verifiedPublisher: null, placement: 'workspace', projectId: null, running: false, instanceId: null, description: null, publishedAt: null, lastIssue: null, networkOrigins: [] };
      expect(buttonOf(await render('panel', { view, ctx: { placement: 'workspace', projectId: null, openItem: () => undefined }, onChange: () => undefined }), /Afficher/), 'Afficher').toContain('disabled');
    }
  });

  it('C-3 « Afficher » désactivé sous Windows et macOS ; actif sous Linux', async () => {
    const view = { extensionId: 'exemple.lecture', name: 'N', version: '1.0.0', verifiedPublisher: null, placement: 'workspace', projectId: null, running: false, instanceId: null, description: null, publishedAt: null, lastIssue: null, networkOrigins: [] };
    const props = { view, ctx: { placement: 'workspace', projectId: null, openItem: () => undefined }, onChange: () => undefined };
    for (const plat of ['win32', 'darwin', 'linux']) {
      env?.cleanup();
      const s = await setup(plat, hostWith(statusFor(plat)));
      screen.data = { 'extensions.isolation': await s.app.call('extensions.isolation') };
      const button = buttonOf(await render('panel', props), /Afficher/);
      expect(button, plat).not.toBe('');
      if (plat === 'linux') expect(button, plat).not.toContain('disabled');
      else expect(button, plat).toContain('disabled');
    }
  });

  it('R4b (INJ-E) liste sous Windows : extension de contenu seul sans marque ; extension à code marquée', async () => {
    const s = await setup('win32', hostWith(statusFor('win32')));
    const decl = buildExtension(s.file('decl.posext'));
    const di = await s.app.call('extensions.inspect', { path: decl });
    await s.app.call('extensions.install', { path: decl, checksum: di.checksum });
    screen.data = { 'extensions.isolation': await s.app.call('extensions.isolation'), 'extensions.list': await s.app.call('extensions.list') };
    expect(await render('page')).not.toMatch(/Désactivée sur ce poste/);
    await installOnLinux(s, 'exemple.lecture', ['data.read'], []);
    screen.data['extensions.list'] = await s.app.call('extensions.list');
    expect((await render('page')).match(/Désactivée sur ce poste/g)).toHaveLength(1);
  });

  it('R4c (m-5) planification sous Windows : aucune « prochaine échéance » annoncée ; Linux : annoncée', async () => {
    const s = await setup('win32', hostWith(statusFor('win32')));
    await installOnLinux(s, 'exemple.lecture', ['schedule'], [SCHED]);
    const ext = await s.app.call('extensions.get', { id: 'exemple.lecture' });
    expect(ext.grants.find((g) => g.permission === 'schedule')?.schedule?.nextDueAt).toBeTruthy();
    screen.data = { 'extensions.isolation': await s.app.call('extensions.isolation'), 'projects.list': [], 'extensions.activity': { runs: [], calls: [] } };
    const html = await render('codePanel', { ext });
    expect(html).not.toMatch(/prochaine échéance/);
    expect(html).toMatch(/non lancée sur ce poste/);
    screen.data['extensions.isolation'] = statusFor('linux');
    expect(await render('codePanel', { ext })).toMatch(/prochaine échéance/);
  });
});

/* ================================================================== m-1 : Linux strictement inchangé */

describe('m-1 — Linux inchangé sur un état dégradé', () => {
  it('R5 réactiver une extension de contenu dont la ligne de version courante manque (Linux, hôte disponible) : comme avant', async () => {
    const s = await setup('linux', hostWith(statusFor('linux')));
    const path = buildExtension(s.file('decl.posext'));
    const i = await s.app.call('extensions.inspect', { path });
    await s.app.call('extensions.install', { path, checksum: i.checksum });
    const id = i.manifest!.id;
    await s.app.call('extensions.disable', { id, reason: 'essai' });
    s.app.currentSession!.db.run("UPDATE extensions SET current_version = '9.9.9' WHERE id = ?", id);
    expect((await s.app.call('extensions.enable', { id })).state).toBe('active');
  });
});

/* ================================================================== Seconde relecture (`revue2-2d.md`) : R-1 à R-4 */

describe('R-1 — extension de CONTENU en état dégradé : réactivable partout, comme avant la règle (elle ne vise que le code)', () => {
  const cases: [string, string, () => FakeHost | null][] = [
    ['Linux, hôte disponible', 'linux', () => hostWith(statusFor('linux'))],
    ['Linux, sans hôte', 'linux', () => null],
    ['Windows, hôte du produit', 'win32', () => hostWith(statusFor('win32'))],
    ['Windows, sans hôte', 'win32', () => null],
    ['macOS, hôte du produit', 'darwin', () => hostWith(statusFor('darwin'))],
  ];
  it.each(cases)('%s : ligne de version courante absente, « Réactiver » rend l’extension active', async (_name, plat, makeHost) => {
    const s = await setup(plat, makeHost());
    const path = buildExtension(s.file('decl.posext'));
    const i = await s.app.call('extensions.inspect', { path });
    await s.app.call('extensions.install', { path, checksum: i.checksum });
    const id = i.manifest!.id;
    await s.app.call('extensions.disable', { id, reason: 'essai' });
    s.app.currentSession!.db.run("UPDATE extensions SET current_version = '9.9.9' WHERE id = ?", id);
    expect((await s.app.call('extensions.enable', { id })).state).toBe('active');
  });

  it('extension À CODE en état dégradé sous Windows : réactivée comme avant, mais toujours inexécutable (refus de plateforme, rien inscrit, rien confié à l’hôte, aucun accord)', async () => {
    const s = await setup('win32', hostWith(statusFor('win32')));
    await installOnLinux(s, 'exemple.lecture', ['data.read', 'schedule'], [SCHED]);
    await s.app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' });
    s.app.currentSession!.db.run("UPDATE extensions SET current_version = '9.9.9' WHERE id = ?", 'exemple.lecture');
    expect((await s.app.call('extensions.enable', { id: 'exemple.lecture' })).state).toBe('active');
    expect(await refus(s.app.call('extensions.run', { id: 'exemple.lecture' }))).toMatch(/désactivées sous Windows/);
    expect(await refus(s.app.call('extensions.grant', { id: 'exemple.lecture', grant: READ }))).not.toBeNull();
    const tick = await runScheduledTick(s.app, FAR);
    expect([tick.started, tick.skipped.map((x) => x.reason)]).toEqual([[], [expect.stringMatching(/désactivées sous Windows/)]]);
    expect(await s.runs('exemple.lecture')).toEqual([]);
    expect(s.host!.requests).toEqual([]);
  });
});

describe('R-3 — la dérogation de qualification ne peut venir d’aucune donnée (gardes)', () => {
  const RULE_FILES = ['src/backend/modules/extensions/code-rule.ts', 'src/core/extensions/platform.ts'];

  it('NJ2 la règle ne lit ni l’environnement, ni un réglage, ni un fichier : imports limités, aucun accès au processus ni au système', () => {
    const allowed: Record<string, string[]> = {
      'src/backend/modules/extensions/code-rule.ts': ['../../../core/contracts/api/extensions', '../../../core/extensions', './host-port'],
      'src/core/extensions/platform.ts': ['../contracts/api/extensions'],
    };
    for (const f of RULE_FILES) {
      const src = readFileSync(f, 'utf8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      const imports = [...code.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
      expect(imports, f).toEqual(allowed[f]);
      expect(code, f).not.toMatch(/\bprocess\b|\bglobalThis\b|\bglobal\b|\brequire\s*\(|\bimport\s*\(|\benv\b|\bsettings?\b|\bReglages?\b|readFile|existsSync|statSync|\bfs\b|node:|electron|\bargv\b|commandLine/i);
    }
  });

  it('NJ2 variables d’environnement plausibles posées : un hôte ordinaire au statut de la recette reste refusé', async () => {
    const names = ['POS_EXTENSIONS_QUALIFICATION', 'POS_QUALIFICATION', 'PROJECT_OS_QUALIFICATION', 'POS_X4', 'QUALIFICATION'];
    const keep = names.map((n) => [n, process.env[n]] as const);
    try {
      for (const n of names) process.env[n] = '1';
      const s = await setup('win32', hostWith(QUALIFICATION_STATUS));
      expect((await s.app.call('extensions.isolation')).available).toBe(false);
      const path = buildCodeExtension(s.file('q.posext'), 'return 1;', { permissions: ['data.read'] });
      expect((await s.app.call('extensions.inspect', { path })).installable).toBe(false);
    } finally {
      for (const [n, v] of keep) if (v === undefined) delete process.env[n]; else process.env[n] = v;
    }
  });

  it('NJ4 paquet construit du processus principal (mêmes options que `scripts/build.mjs`) : aucune déclaration possible ; témoin : la recette X4 la contient', async () => {
    const { build } = await import('esbuild');
    const bundle = async (entry: string) =>
      (await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], write: false, outfile: 'paquet.js', logLevel: 'silent' })).outputFiles!.find((o) => o.path.endsWith('paquet.js'))!.text;
    const declares = (js: string) => /declareQualificationHost|qualificationHosts\d*\.add\s*\(/.test(js);
    const product = await bundle('src/main/main.ts');
    expect(product).toMatch(/qualificationHosts\d*\.has\s*\(/); // la règle est bien dans le paquet (témoin de lecture)
    expect(declares(product)).toBe(false);
    expect(declares(await bundle('tests/fixtures/extensions/windows-qualification/main.ts'))).toBe(true);
  }, 120_000);
});

describe.each(['win32', 'darwin'] as const)('R-4 — accords et planification sous %s', (plat) => {
  const clear = new RegExp(`désactivées sous ${{ win32: 'Windows', darwin: 'macOS' }[plat]}`);
  const ORIGIN = 'https://api.exemple.org';
  const inputFor = (permission: string) => ({
    permission,
    scope: WS,
    ...(permission === 'schedule' ? { schedule: { everyMinutes: 60 } } : {}),
    ...(permission === 'network.hosts' ? { hosts: [ORIGIN] } : {}),
  });

  it('NJ5 chaque permission du catalogue : accord refusé par la règle, rien enregistré', async () => {
    const { EXTENSION_PERMISSIONS } = await import('../../src/core/extensions');
    const ids = EXTENSION_PERMISSIONS.filter((p) => p.available).map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['data.read', 'data.write', 'data.apply', 'files.choose', 'network.hosts', 'ui.panel', 'schedule']));
    const s = await setup(plat, hostWith(statusFor(plat)));
    const keep = s.host!.isolation;
    s.host!.isolation = statusFor('linux');
    // « Appliquer sans confirmation » ne se déclare pas avec le réseau : deux extensions couvrent tout le catalogue.
    const exts = [
      { id: 'exemple.toutes', permissions: ids.filter((p) => p !== 'data.apply'), network: { hosts: [{ url: ORIGIN }] } },
      { id: 'exemple.appliquer', permissions: ['data.read', 'data.write', 'data.apply'] },
    ];
    for (const e of exts) {
      const path = buildCodeExtension(s.file(`${e.id}.posext`), 'return 1;', e);
      const i = await s.app.call('extensions.inspect', { path });
      expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
      await s.app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true });
    }
    s.host!.isolation = keep;
    const tried: string[] = [];
    for (const e of exts) {
      for (const permission of e.permissions) {
        const msg = await refus(s.app.call('extensions.grant', { id: e.id, grant: inputFor(permission) as never }));
        expect(msg, `extensions.grant « ${permission} »`).toMatch(clear);
        tried.push(permission);
      }
      expect((await s.app.call('extensions.get', { id: e.id })).grants.filter((g) => g.revokedAt === null)).toEqual([]);
    }
    expect([...new Set(tried)].sort()).toEqual([...ids].sort());
  });

  it('NJ6 planification accordée par un AUTRE compte (mode équipe) : motif de plateforme, une seule trace sur plusieurs échéances, rien lancé', async () => {
    const s = await setup(plat, hostWith(statusFor('linux')));
    const path = buildCodeExtension(s.file('t.posext'), 'return 1;', { permissions: ['schedule'], sign: { key: publisherKey(), publisher: 'Éditeur' } });
    const i = await s.app.call('extensions.inspect', { path });
    await s.app.call('extensions.install', { path, checksum: i.checksum });
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const bob = await s.app.call('access.createAccount', { name: 'Bob' });
    const role = await s.app.call('access.createRole', {
      name: 'Extensions',
      permissions: [
        { grant: { kind: 'capability', method: 'extensions.grant' }, scope: WS },
        { grant: { kind: 'capability', method: 'extensions.get' }, scope: WS },
        { grant: { kind: 'capability', method: 'methods.list' }, scope: WS },
        { grant: { kind: 'capability', method: 'documents.listTemplates' }, scope: WS },
      ],
    });
    await s.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: WS });
    await s.app.call('access.selectAccount', { accountId: bob.id });
    const g = (await s.app.call('extensions.grant', { id: 'exemple.lecture', grant: SCHED })).grants.find((x) => x.permission === 'schedule')!;
    expect(g.grantedBy).toBe('Bob');
    await s.app.call('access.selectAccount', { accountId: owner.id });
    s.host!.isolation = statusFor(plat);
    const t1 = await runScheduledTick(s.app, FAR);
    const t2 = await runScheduledTick(s.app, FARTHER);
    expect([t1.started, t2.started]).toEqual([[], []]);
    for (const t of [t1, t2]) expect(t.skipped.map((x) => x.reason)).toEqual([expect.stringMatching(clear)]);
    const traces = s.app.currentSession!.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.schedule_skipped'").map((e) => JSON.parse(e.data) as { reason: string; platformDisabled?: boolean });
    expect(traces).toEqual([expect.objectContaining({ reason: expect.stringMatching(clear), platformDisabled: true })]);
    expect(s.host!.requests).toEqual([]);
  });
});
