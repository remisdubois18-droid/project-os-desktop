/** Contrôle des certificats : même règle pour chaque liaison de messagerie, et aucun réglage du poste ne la change. Vrais serveurs TLS locaux. */
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { smtpProbe } from '../../src/backend/modules/connectors/mail-wire';
import type { RpcPeer } from '../../src/backend/process/rpc';
import { serveBackend } from '../../src/backend/process/service';
import { AutoriteEssai } from '../helpers/autorite-essai';
import { startSimulatedRelay } from '../helpers/simulated/mandat-envois-relais';

const connue = new AutoriteEssai();
const inconnue = new AutoriteEssai();
const DEPART = getCACertificates('default');

afterEach(() => {
  setDefaultCACertificates(DEPART);
  vi.unstubAllEnvs();
});

/** Issue de chaque liaison (directe, puis STARTTLS) vers 127.0.0.1, et identifications reçues par le serveur. */
async function envoi(tls: { key: string; cert: string }) {
  const relais = await startSimulatedRelay(tls);
  relais.mechanisms = ['PLAIN'];
  const issues: string[] = [];
  try {
    for (const security of ['tls', 'starttls'] as const) {
      relais.starttls = security === 'starttls';
      const port = security === 'tls' ? relais.tlsPort : relais.port;
      issues.push(await smtpProbe({ host: '127.0.0.1', port, security, username: relais.user }, relais.password).then(() => 'accepté', (e: Error) => e.message));
    }
    return { issues, identifications: relais.authLines.length };
  } finally {
    await relais.close();
  }
}

describe('contrôle des certificats', () => {
  it('serveur d’envoi réglé par son adresse : le certificat doit porter cette adresse', async () => {
    setDefaultCACertificates([...DEPART, connue.cert]);
    const refus = expect.stringContaining('ERR_TLS_CERT_ALTNAME_INVALID') as unknown;
    expect(await envoi(connue.serveur({ sansAdresse: true }))).toEqual({ issues: [refus, refus], identifications: 0 });
    expect(await envoi(connue.serveur())).toEqual({ issues: ['accepté', 'accepté'], identifications: 2 });
  });

  it('un réglage du poste ne change pas le contrôle', async () => {
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    const refus = expect.stringContaining('UNABLE_TO_VERIFY_LEAF_SIGNATURE') as unknown;
    expect(await envoi(inconnue.serveur())).toEqual({ issues: [refus, refus], identifications: 0 });
    serveBackend({ handle: () => undefined, on: () => undefined, emit: () => undefined } as unknown as RpcPeer);
    expect(process.env['NODE_TLS_REJECT_UNAUTHORIZED']).toBeUndefined();
  });
});
