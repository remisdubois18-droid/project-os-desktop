/**
 * SAP-10, V-21 (audit du 21/12/2026) — aucune connexion ne sort des fenêtres, WebRTC compris, en UDP comme en TCP.
 *
 * Une sonde locale compte ce qu'elle reçoit sur un port UDP et un port TCP. Chaque page (interface, cadre vide créé par elle,
 * écran public) tente de la joindre par un serveur STUN, des serveurs TURN (UDP, TCP, TLS) et des candidats directs, à
 * l'adresse de boucle et à l'adresse réseau du poste. Témoin : la même tentative depuis une session ordinaire atteint la sonde ;
 * sans lui, un essai muet passerait pour une réussite. La fenêtre des extensions est essayée par `extensions-host.spec.ts`. La
 * capture du micro reste prouvée par `recordings-micro.spec.ts` et `mandat-r3-micro.spec.ts`.
 *
 * Recherches de noms (DNS) : relevées dans le journal réseau de Chromium, puisque la sonde ne peut pas être le serveur de noms du
 * poste. Même témoin : la recherche rouverte, la même tentative envoie le nom.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { attempt, hosts, probe } from './helpers/tentative-webrtc';

/** Même tentative dans une fenêtre d'une session ordinaire : la sonde et la tentative fonctionnent. */
const witness = (app: ElectronApplication, script: string): Promise<number> =>
  app.evaluate(async ({ BrowserWindow }, code) => {
    const win = new BrowserWindow({ show: false, webPreferences: { partition: 'temoin-reseau', sandbox: true, contextIsolation: true } });
    try {
      await win.loadURL('data:text/html,<body>temoin</body>');
      return (await win.webContents.executeJavaScript(code)) as number;
    } finally {
      win.destroy();
    }
  }, script);

/** Exécution par le processus principal : la règle de contenu de la page ne s'y oppose pas, comme pour un code qui l'aurait contournée. */
const inWindow = (app: ElectronApplication, page: Page, script: string): Promise<number> =>
  app.evaluate(async ({ BrowserWindow }, [url, code]) => (await BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === url)!.webContents.executeJavaScript(code!)) as number, [page.url(), script]);

test('interface et écran public : WebRTC ne joint rien, ni en UDP ni en TCP', async () => {
  test.setTimeout(120_000);
  const sonde = await probe();
  const { app, page } = await launch(sandbox());
  try {
    await expect(page).toHaveURL('app://project-os/index.html', { timeout: 15_000 });
    const expected = hosts().length;

    expect(await witness(app, attempt(sonde.port, false))).toBe(expected);
    expect(sonde.counts.tcp, 'témoin : la sonde reçoit bien une tentative TCP').toBeGreaterThan(0);
    expect(sonde.counts.udp, 'témoin : la sonde reçoit bien une tentative UDP').toBeGreaterThan(0);
    // Derniers envois du témoin écoulés avant de compter ceux de l'application.
    await expect.poll(async () => { const before = sonde.counts.udp; await new Promise((r) => setTimeout(r, 500)); return sonde.counts.udp - before; }).toBe(0);
    sonde.counts.tcp = 0;
    sonde.counts.udp = 0;

    expect(await inWindow(app, page, attempt(sonde.port, false))).toBe(expected);
    expect(await inWindow(app, page, attempt(sonde.port, true))).toBe(expected);
    expect(sonde.counts, 'fenêtre principale').toEqual({ tcp: 0, udp: 0 });

    const etat = { titre: 'Point 1', minuteur: { enMarche: false, secondesDeBase: 0, horodatage: 0 }, noir: false };
    const ouvert = await page.evaluate((e) => (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('publicScreen.open' as never, e as never) as Promise<{ ok: boolean }>, etat);
    expect(ouvert.ok).toBe(true);
    const publique = () => app.windows().find((w) => !w.isClosed() && w.url() === 'app://project-os/public.html');
    await expect.poll(() => publique() !== undefined).toBe(true);
    await expect(publique()!.locator('#titre')).toHaveText('Point 1');
    expect(await inWindow(app, publique()!, attempt(sonde.port, false))).toBe(expected);
    expect(await inWindow(app, publique()!, attempt(sonde.port, true))).toBe(expected);
    expect(sonde.counts, 'écran public').toEqual({ tcp: 0, udp: 0 });
  } finally {
    await app.close();
    await sonde.close();
  }
});

/** Noms cherchés auprès du serveur de noms du poste pendant `script`, joué dans la fenêtre principale. */
async function nameLookups(app: ElectronApplication, page: Page, file: string, script: string): Promise<number> {
  await app.evaluate(({ session }, path) => session.defaultSession.netLog.startLogging(path, { captureMode: 'everything' }), file);
  await inWindow(app, page, script);
  await app.evaluate(({ session }) => session.defaultSession.netLog.stopLogging());
  const log = JSON.parse(readFileSync(file, 'utf8')) as { constants: { logEventTypes: Record<string, number> }; events: { type: number; params?: { address?: string } }[] };
  const types = log.constants.logEventTypes;
  // Résolveur du système, ou résolveur de Chromium qui écrit lui-même au port 53.
  expect(types.HOST_RESOLVER_SYSTEM_TASK, 'événement connu de cette version de Chromium').toBeDefined();
  expect(types.UDP_CONNECT, 'événement connu de cette version de Chromium').toBeDefined();
  return log.events.filter((e) => e.type === types.HOST_RESOLVER_SYSTEM_TASK || (e.type === types.UDP_CONNECT && !!e.params?.address?.endsWith(':53'))).length;
}

test('interface : aucun nom de serveur n’est cherché sur le réseau', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  // Domaine réservé aux essais (RFC 2606) : il n'existe pas.
  const script = (tag: string) => `(async () => {
    const link = document.createElement('link');
    link.rel = 'dns-prefetch';
    link.href = 'https://${tag}-lien.invalid/';
    document.head.append(link);
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'turn:${tag}-turn.invalid:3478?transport=tcp', username: 'essai', credential: 'essai' }] });
    pc.createDataChannel('essai');
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise((r) => setTimeout(r, 2000));
    pc.close();
    return 1;
  })()`;
  try {
    await expect(page).toHaveURL('app://project-os/index.html', { timeout: 15_000 });
    expect(await nameLookups(app, page, join(s.root, 'coupe.json'), script('coupe'))).toBe(0);
    await app.evaluate(({ app: electron }) => electron.configureHostResolver({ secureDnsMode: 'automatic', secureDnsServers: [] }));
    expect(await nameLookups(app, page, join(s.root, 'temoin.json'), script('temoin')), 'témoin : recherche rouverte').toBeGreaterThan(0);
  } finally {
    await app.close();
  }
});
