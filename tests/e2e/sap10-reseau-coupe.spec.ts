/**
 * SAP-10, V-21 (audit du 21/12/2026) — aucune connexion ne sort des fenêtres, WebRTC compris, en UDP comme en TCP.
 *
 * Une sonde locale compte ce qu'elle reçoit sur un port UDP et un port TCP. Chaque page (interface, cadre vide créé par elle,
 * écran public) tente de la joindre par un serveur STUN, des serveurs TURN (UDP, TCP, TLS) et des candidats directs, à
 * l'adresse de boucle et à l'adresse réseau du poste. Témoin : la même tentative depuis une session ordinaire atteint la sonde ;
 * sans lui, un essai muet passerait pour une réussite. La fenêtre des extensions est essayée par `extensions-host.spec.ts`. La
 * capture du micro reste prouvée par `recordings-micro.spec.ts` et `mandat-r3-micro.spec.ts`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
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
