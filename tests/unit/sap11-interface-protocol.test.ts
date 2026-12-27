/**
 * SAP-11 (audit du 21/12/2026) : interface servie par `app://project-os/`. Règles pures de `src/main/interface-protocol.ts` —
 * adresses servies et refusées (remontées, encodages, autre page), en-têtes, droits du protocole — et fusible coupé.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { handleInterface, INTERFACE_CSP, INTERFACE_SCHEME_PRIVILEGES, interfaceFileOf, interfaceUrl, isInterfaceUrl, serveInterface, type InterfacePage } from '../../src/main/interface-protocol';

const base = mkdtempSync(join(tmpdir(), 'pos-interface-'));
const root = join(base, 'renderer');
mkdirSync(join(root, 'assets'), { recursive: true });
writeFileSync(join(root, 'index.html'), '<p>interface</p>');
writeFileSync(join(root, 'public.html'), '<p>public</p>');
writeFileSync(join(root, 'quick-add.html'), '<p>ajout</p>');
writeFileSync(join(root, 'assets', 'index-A_b-1.js'), 'export {}');
writeFileSync(join(root, '.cache'), 'caché');
writeFileSync(join(base, 'secret.txt'), 'contenu personnel');
afterAll(() => rmSync(base, { recursive: true, force: true }));

const get = (url: string, page: InterfacePage = 'index.html', method = 'GET') => serveInterface({ url, method }, root, page);

describe('adresses de l’interface', () => {
  it('protocole et hôte exacts', () => {
    for (const u of [interfaceUrl('index.html'), interfaceUrl('public.html'), 'app://project-os/', 'app://project-os/index.html?x=1#y']) expect(isInterfaceUrl(u), u).toBe(true);
    for (const u of ['app://project-os.evil/index.html', 'app://evil/', 'app://a:b@project-os/', 'app://project-os:1/', 'app:/index.html', 'file:///index.html', 'https://project-os/', '', 'x']) expect(isInterfaceUrl(u), u).toBe(false);
  });

  it('sert la page de la session et les fichiers de l’interface, avec leur type et la règle de contenu', async () => {
    const page = await get('app://project-os/index.html');
    expect([page.status, page.headers.get('content-type'), await page.text()]).toEqual([200, 'text/html; charset=utf-8', '<p>interface</p>']);
    const script = await get('app://project-os/assets/index-A_b-1.js');
    expect([script.status, script.headers.get('content-type')]).toEqual([200, 'text/javascript; charset=utf-8']);
    for (const r of [page, script]) {
      expect(r.headers.get('content-security-policy')).toBe(INTERFACE_CSP);
      expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    }
    expect((await get('app://project-os/public.html', 'public.html')).status).toBe(200);
    // Petite fenêtre d'ajout (D-747) : sa page, et elle seule.
    expect((await get('app://project-os/quick-add.html', 'quick-add.html')).status).toBe(200);
    expect((await get('app://project-os/index.html', 'quick-add.html')).status).toBe(404);
    expect((await get('app://project-os/quick-add.html')).status).toBe(404);
  });

  it('une session ne sert que sa page', async () => {
    expect((await get('app://project-os/public.html')).status).toBe(404);
    expect((await get('app://project-os/index.html', 'public.html')).status).toBe(404);
  });

  it('refuse remontées, encodages, barres inverses, noms cachés, dossiers et autres méthodes', async () => {
    for (const u of [
      'app://project-os/../secret.txt',
      'app://project-os/assets/../../secret.txt',
      'app://project-os/%2e%2e/secret.txt',
      'app://project-os/%2e%2e%2fsecret.txt',
      'app://project-os/..%2fsecret.txt',
      'app://project-os/..%5csecret.txt',
      'app://project-os/..\\secret.txt',
      'app://project-os/%252e%252e/secret.txt',
      'app://project-os//etc/passwd',
      `app://project-os/${base}/secret.txt`,
      'app://project-os/C:/Windows/win.ini',
      'app://project-os/index.html%00.js',
      'app://project-os/index.html/',
      'app://project-os/.cache',
      'app://project-os/assets',
      'app://project-os/',
      'app://autre/index.html',
      'file:///etc/passwd',
    ]) {
      const r = await get(u);
      expect([r.status, await r.text()], u).toEqual([404, '']);
    }
    expect((await get('app://project-os/index.html', 'index.html', 'POST')).status).toBe(404);
    // L'analyse d'adresse retire les remontées : le chemin rendu reste dans le dossier.
    expect(interfaceFileOf('app://project-os/a/../../secret.txt', root, 'index.html')).toBe(join(root, 'secret.txt'));
  });

  it('un gestionnaire par session, posé une seule fois (l’écran public rouvre la sienne)', () => {
    const handled: string[] = [];
    const ses = { protocol: { isProtocolHandled: (s: string) => handled.includes(s), handle: (s: string) => void handled.push(s) } };
    handleInterface(ses, root, 'public.html');
    handleInterface(ses, root, 'public.html');
    expect(handled).toEqual(['app']);
  });
});

describe('droits du protocole, règle de contenu et fusible', () => {
  it('droits réduits au nécessaire : ni contournement de la règle de contenu, ni fetch, ni code compilé gardé dans le profil', () => {
    expect(INTERFACE_SCHEME_PRIVILEGES).toEqual({ scheme: 'app', privileges: { standard: true, secure: true } });
  });

  it('règle envoyée = règle écrite dans chaque page (sans la source de développement), plus l’interdiction des cadres', () => {
    for (const page of ['index.html', 'public.html']) {
      const meta = /content="(default-src[^"]*)"/.exec(readFileSync(join(__dirname, '../../src/renderer', page), 'utf8'))![1]!;
      expect(INTERFACE_CSP, page).toBe(`${meta.replace(' ws://localhost:5173', '')}; frame-ancestors 'none'`);
    }
  });

  it('le processus principal n’ouvre plus aucune page par « file: » et la construction coupe le fusible', () => {
    const main = readFileSync(join(__dirname, '../../src/main/main.ts'), 'utf8');
    expect(main).not.toContain('loadFile(');
    // Droits déclarés avant `ready` ; reprise des préférences avant que l'interface soit servie.
    expect(main.indexOf('registerSchemesAsPrivileged')).toBeLessThan(main.indexOf('app.whenReady()'));
    expect(main.indexOf('await adoptFileStorage(')).toBeLessThan(main.indexOf("handleInterface(session.defaultSession, INTERFACE_DIR, 'index.html')"));
    expect(readFileSync(join(__dirname, '../../electron-builder.yml'), 'utf8')).toMatch(/^ {2}grantFileProtocolExtraPrivileges: false$/m);
  });
});
