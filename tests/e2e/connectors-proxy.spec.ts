/**
 * D-652 — proxy du poste dans l'application assemblée : un script de configuration désigne le proxy, l'application le lit et le connecteur passe
 * par lui. Sous Linux, ce réglage vient de l'environnement ; sous Windows, il vient du compte de la personne, qu'un essai ne modifie pas.
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createSecure } from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { ConnectorRemoteTest } from '../../src/core/contracts/api/connectors';
import { startSimulatedProxy } from '../helpers/simulated/proxy';
import { launch, sandbox } from './app';
import { appelPont } from './helpers/pont';

const TLS = join(__dirname, '..', 'fixtures', 'connectors', 'tls');
const ecoute = async (s: Server): Promise<number> => {
  await new Promise<void>((fait) => s.listen(0, '127.0.0.1', fait));
  return (s.address() as AddressInfo).port;
};

test('connecteur : le proxy donné par un script de configuration est suivi, et son refus est dit', async () => {
  test.skip(process.platform !== 'linux', 'le proxy du poste se règle ici par l’environnement');
  const proxy = await startSimulatedProxy();
  const serveur = createSecure({ key: readFileSync(join(TLS, 'serveur-essai.key')), cert: readFileSync(join(TLS, 'serveur-essai.crt')) }) as unknown as Server;
  proxy.known.set('service.exemple.test:443', await ecoute(serveur));
  const script = createServer((_req, res) =>
    res.writeHead(200, { 'content-type': 'application/x-ns-proxy-autoconfig' }).end(`function FindProxyForURL(url, host) { return dnsDomainIs(host, '.exemple.test') ? '${proxy.answer}' : 'DIRECT'; }`),
  );
  const s = sandbox();
  const { app, page } = await launch(s, { env: { auto_proxy: `http://127.0.0.1:${await ecoute(script)}/proxy.pac`, XDG_CURRENT_DESKTOP: '', DESKTOP_SESSION: '', KDE_FULL_SESSION: '', GNOME_DESKTOP_SESSION_ID: '' } });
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
    // Passage ouvert : le serveur est joint, et son certificat, inconnu de ce poste, est refusé.
    proxy.refuse = null;
    expect(await essai()).toContain('certificat du serveur non reconnu');
    expect(new Set(proxy.asked)).toEqual(new Set(['CONNECT service.exemple.test:443']));
  } finally {
    await app.close();
    await proxy.close();
    for (const x of [serveur, script]) x.close();
  }
});
