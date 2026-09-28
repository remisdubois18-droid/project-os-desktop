/**
 * Entrée du processus séparé du point de synchronisation (squelette, chantier K, mission 2 ; D2-4). Configuration par
 * l'environnement (jamais un fichier de l'espace) : `POS_SYNC_TOKEN` (obligatoire), `POS_SYNC_HOST` (défaut
 * `127.0.0.1`), `POS_SYNC_PORT` (défaut 0 : port libre), `POS_SYNC_TLS_CERT` et `POS_SYNC_TLS_KEY` (chemins PEM,
 * obligatoires hors de la boucle locale). Écrit `LISTENING <port>` quand il écoute ; code de sortie 2 si la
 * configuration est refusée. L'entrée de lancement empaquetée est demandée à la coordination le moment venu.
 */
import { readFileSync } from 'node:fs';
import { checkBoundAddress, createSyncServer, listenHost, SyncServerConfigError } from './server';

function main(): void {
  const env = process.env;
  const certPath = env.POS_SYNC_TLS_CERT;
  const keyPath = env.POS_SYNC_TLS_KEY;
  const host = env.POS_SYNC_HOST || '127.0.0.1';
  let server;
  try {
    server = createSyncServer({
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

main();
