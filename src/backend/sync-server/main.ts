/**
 * Entrée du processus séparé du point de synchronisation (squelette, chantier K, mission 2 ; D2-4). Configuration par
 * l'environnement (jamais un fichier de l'espace) : `POS_SYNC_TOKEN` (obligatoire), `POS_SYNC_HOST` (défaut
 * `127.0.0.1`), `POS_SYNC_PORT` (défaut 0 : port libre), `POS_SYNC_TLS_CERT` et `POS_SYNC_TLS_KEY` (chemins PEM,
 * obligatoires hors de la boucle locale). Écrit `LISTENING <port>` quand il écoute ; code de sortie 2 si la
 * configuration est refusée. L'entrée de lancement empaquetée est demandée à la coordination le moment venu.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { PointAuthority } from './authority';
import { checkBoundAddress, createSyncServer, listenHost, SyncServerConfigError } from './server';

/**
 * Mode autorité (mission 3, C3) : `POS_SYNC_DATA` (dossier du point, hors de tout espace de poste) et, au premier
 * démarrage, `POS_SYNC_ARCHIVE` (archive de sauvegarde de l'espace d'équipe, état initial). Sans `POS_SYNC_DATA` :
 * squelette (protocole et heure seulement).
 */
async function authority(env: NodeJS.ProcessEnv): Promise<PointAuthority | undefined> {
  const dataDir = env.POS_SYNC_DATA;
  if (!dataDir) return undefined;
  // Backend chargé seulement en mode autorité : le squelette reste sans base de données.
  const { BackendApp } = await import('../app/backend-app');
  const { openPointWorkspace, PointAuthority } = await import('./authority');
  const app = new BackendApp({
    settingsDir: join(dataDir, 'reglages'),
    appName: 'Project OS — point de synchronisation',
    appVersion: '0',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: dataDir,
    defaultUserName: 'Point de synchronisation',
  });
  await openPointWorkspace(app, dataDir, env.POS_SYNC_ARCHIVE);
  return new PointAuthority(app, dataDir);
}

async function main(): Promise<void> {
  const env = process.env;
  const certPath = env.POS_SYNC_TLS_CERT;
  const keyPath = env.POS_SYNC_TLS_KEY;
  const host = env.POS_SYNC_HOST || '127.0.0.1';
  let server;
  let auth: PointAuthority | undefined;
  try {
    auth = await authority(env);
  } catch (e) {
    process.stderr.write(`${PosError.is(e) ? e.message : 'Espace du point illisible.'}\n`);
    process.exit(2);
  }
  try {
    server = createSyncServer({
      authority: auth,
      token: env.POS_SYNC_TOKEN ?? '',
      host,
      port: Number(env.POS_SYNC_PORT || 0),
      tls: certPath && keyPath ? { cert: readFileSync(certPath, 'utf8'), key: readFileSync(keyPath, 'utf8') } : undefined,
    });
  } catch (e) {
    process.stderr.write(`${e instanceof SyncServerConfigError ? e.message : 'Configuration illisible.'}\n`);
    process.exit(2);
  }
  delete process.env.POS_SYNC_TOKEN;
  // Balayage horaire des contenus orphelins (lot L8, REP-20261009-2100-BALAYAGE-DUREE) : le démarrage seul ne
  // suffit pas — un point qui tourne des semaines doit retirer un orphelin une fois son délai de grâce écoulé.
  // `unref()` : la minuterie ne retient jamais le processus ; `clearInterval` à la fermeture du serveur.
  if (auth) {
    const sweepTimer = setInterval(() => {
      try {
        auth.sweepContents();
      } catch (e) {
        console.error(`[point] Balayage horaire des contenus impossible (${e instanceof Error ? e.message : String(e)}) : rien d’un partage arrêté n’est servi ; nouvel essai à l’heure suivante.`);
      }
    }, 3_600_000);
    sweepTimer.unref();
    server.on('close', () => clearInterval(sweepTimer));
  }
  // Écoute impossible (adresse absente de ce poste, IPv6 indisponible, port pris) : message lisible, sortie 2 (M2R4-K-2).
  server.on('error', (e: NodeJS.ErrnoException) => {
    process.stderr.write(`Écoute impossible sur « ${host} » (${e.code ?? 'erreur'}) : vérifiez l’adresse et le port du point.\n`);
    process.exit(2);
  });
  server.listen(Number(env.POS_SYNC_PORT || 0), listenHost(host, !!(certPath && keyPath)), () => {
    const addr = server.address();
    const bound = typeof addr === 'object' && addr ? checkBoundAddress(addr.address, !!(certPath && keyPath)) : 'Adresse d’écoute inconnue.';
    if (bound) {
      process.stderr.write(`${bound}\n`);
      server.close(() => process.exit(2));
      return;
    }
    process.stdout.write(`LISTENING ${typeof addr === 'object' && addr ? addr.port : ''}\n`);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

void main();
