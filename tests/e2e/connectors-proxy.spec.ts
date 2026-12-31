/**
 * D-652 — proxy du poste dans l'application assemblée : un script de configuration désigne le proxy, l'application le lit et le connecteur passe
 * par lui. Sous Linux, ce réglage vient de l'environnement. Sous Windows, il vient du compte de la personne : l'essai ne l'écrit que sur une
 * machine jetable de GitHub, et remet ce qu'il a trouvé ; ailleurs, il est ignoré.
 */
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createSecure } from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { ConnectorRemoteTest } from '../../src/core/contracts/api/connectors';
import { startSimulatedProxy } from '../helpers/simulated/proxy';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const TLS = join(__dirname, '..', 'fixtures', 'connectors', 'tls');
const ecoute = async (s: Server): Promise<number> => {
  await new Promise<void>((fait) => s.listen(0, '127.0.0.1', fait));
  return (s.address() as AddressInfo).port;
};

/** Réglage « Utiliser un script de configuration » du compte Windows ; rend de quoi remettre l'état trouvé. */
function reglerScriptWindows(adresse: string): () => void {
  const cle = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
  const reg = (...args: string[]) => execFileSync('reg', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  let avant: string | null = null;
  try {
    avant = /AutoConfigURL\s+REG_SZ\s+(.+)/.exec(reg('query', cle, '/v', 'AutoConfigURL'))?.[1]?.trim() ?? null;
  } catch {
    // Valeur absente : aucun script réglé.
  }
  reg('add', cle, '/v', 'AutoConfigURL', '/t', 'REG_SZ', '/d', adresse, '/f');
  return () => void (avant === null ? reg('delete', cle, '/v', 'AutoConfigURL', '/f') : reg('add', cle, '/v', 'AutoConfigURL', '/t', 'REG_SZ', '/d', avant, '/f'));
}

test('connecteur : le proxy donné par un script de configuration est suivi, et son refus est dit', async () => {
  const machineJetable = process.platform === 'win32' && process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted';
  test.skip(process.platform !== 'linux' && !machineJetable, 'le réglage du proxy appartient au compte de la personne : écrit seulement sur une machine jetable');
  const proxy = await startSimulatedProxy();
  const serveur = createSecure({ key: readFileSync(join(TLS, 'serveur-essai.key')), cert: readFileSync(join(TLS, 'serveur-essai.crt')) }) as unknown as Server;
  proxy.known.set('service.exemple.test:443', await ecoute(serveur));
  const script = createServer((_req, res) =>
    res.writeHead(200, { 'content-type': 'application/x-ns-proxy-autoconfig' }).end(`function FindProxyForURL(url, host) { return dnsDomainIs(host, '.exemple.test') ? '${proxy.answer}' : 'DIRECT'; }`),
  );
  const s = sandbox();
  const adresse = `http://127.0.0.1:${await ecoute(script)}/proxy.pac`;
  const remettre = machineJetable ? reglerScriptWindows(adresse) : () => undefined;
  const { app, page } = await launch(s, { env: { auto_proxy: adresse, XDG_CURRENT_DESKTOP: '', DESKTOP_SESSION: '', KDE_FULL_SESSION: '', GNOME_DESKTOP_SESSION_ID: '' } }).catch((e: unknown) => {
    remettre();
    throw e;
  });
  try {
    await expect(page.getByLabel('Nom de l’Espace de travail')).toBeVisible();
    await appelPont(page, 'workspace.create', { directory: join(s.workspaces, 'Proxy'), name: 'Proxy', password: 'essai-chiffrement' });
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const c = await appelPont<{ id: string }>(page, 'connectors.create', {
      projectId: projet.id,
      kind: 'spreadsheet',
      label: 'Suivi partagé',
      remote: { kind: 'webdav', url: 'https://service.exemple.test/suivi.csv', auth: 'none' },
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    const essai = async () => JSON.stringify(await appelPont<ConnectorRemoteTest>(page, 'connectors.testRemote', { id: c.id }));
    proxy.refuse = 407;
    expect(await essai()).toContain('le proxy de votre réseau demande une identification');
    // D-750 : identification saisie depuis le bandeau, gardée dans le coffre, montrée à côté de lui.
    proxy.refuse = null;
    proxy.login = { asks: ['Digest'], username: 'camille', password: 'mot de passe du réseau' };
    expect(await essai()).toContain('à donner dans Paramètres');
    if ((await appelPont<{ status: string }>(page, 'vault.status')).status === 'none') await appelPont(page, 'vault.create', { password: 'coffre-essai-chiffre-42' });
    const bandeau = page.locator('[data-proxy-banner]');
    await expect(bandeau).toContainText('Le proxy de votre réseau demande une identification.');
    await bandeau.getByRole('button', { name: 'S’identifier…' }).click();
    const fenetre = page.getByRole('dialog', { name: 'S’identifier auprès du proxy' });
    await fenetre.getByLabel('Identifiant').fill('camille');
    await fenetre.getByLabel('Mot de passe').fill('faux');
    await fenetre.getByRole('button', { name: 'Utiliser cet identifiant' }).click();
    await expect(fenetre.getByRole('alert')).toContainText('le proxy a refusé cette identification');
    if (process.env.POS_CAPTURES) await page.screenshot({ path: join(process.env.POS_CAPTURES, 'proxy-fenetre.png') });
    await expect(fenetre.getByLabel('Mot de passe')).toHaveValue('');
    await fenetre.getByLabel('Mot de passe').fill('mot de passe du réseau');
    await fenetre.getByRole('button', { name: 'Utiliser cet identifiant' }).click();
    await expect(fenetre).toBeHidden();
    await expect(bandeau).toBeHidden();
    await rubrique(page, 'Protection et mots de passe');
    const carte = page.locator('[data-proxy-card]');
    await expect(carte).toContainText('Avec l’identifiant « camille ». Le mot de passe est dans le coffre.');
    await expect(carte).not.toContainText('mot de passe du réseau');
    if (process.env.POS_CAPTURES) await carte.scrollIntoViewIfNeeded().then(() => page.screenshot({ path: join(process.env.POS_CAPTURES!, 'proxy-carte.png') }));
    // Passage ouvert : le serveur est joint, et son certificat, inconnu de ce poste, est refusé.
    proxy.refuse = null;
    expect(await essai()).toContain('certificat du serveur non reconnu');
    expect(new Set(proxy.asked)).toEqual(new Set(['CONNECT service.exemple.test:443']));
  } finally {
    remettre();
    await app.close();
    await proxy.close();
    for (const x of [serveur, script]) x.close();
  }
});
