/**
 * D-617 : les autorités de certification posées dans Windows valent pour les échanges de Project OS, et un certificat refusé est dit comme tel. Vrais
 * serveurs https sur le poste de l'essai, vrais certificats, vrai transport des connecteurs.
 */
import { execFile } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { buildSync } from 'esbuild';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureTechLog } from '../../src/backend/app/tech-log';
import { caldavPort } from '../../src/backend/modules/connectors/agenda/caldav-port';
import { postToChannel } from '../../src/backend/modules/connectors/channels/post';
import { googleSend } from '../../src/backend/modules/connectors/google/api';
import { imapList, smtpProbe } from '../../src/backend/modules/connectors/mail-wire';
import { downloadPreauthorized, graphSend } from '../../src/backend/modules/connectors/microsoft/graph';
import { refreshTokens } from '../../src/backend/modules/connectors/oauth';
import { exchange, exchangeTyped } from '../../src/backend/modules/connectors/remote';
import { webdavStore } from '../../src/backend/modules/connectors/storage/webdav-folders';
import { askTool, type ToolAccess } from '../../src/backend/modules/connectors/writeback/exchange';
import { ServerClient } from '../../src/backend/modules/team/transport/server/client';
import { trustWindowsAuthorities } from '../../src/backend/process/authorities';
import { isCertificateRefusal } from '../../src/backend/util/certificate';
import { STORAGE_ROOT } from '../../src/core/connectors/storage/files';
import type { RemoteConfig } from '../../src/core/contracts/api/connectors';
import { pinOf } from '../../src/team-server/certificate';
import { AutoriteEssai } from '../helpers/autorite-essai';
import { startSimulatedRelay } from '../helpers/simulated/mandat-envois-relais';

const jamais = new AbortController().signal;
const dossier = mkdtempSync(join(tmpdir(), 'pos-autorites-'));
const organisation = new AutoriteEssai();
const inconnue = new AutoriteEssai();
const serveurs: Server[] = [];
/** Demandes arrivées jusqu'aux serveurs : un certificat refusé n'en laisse passer aucune. */
let recues = 0;

async function serveur(tls: { key: string; cert: string }): Promise<string> {
  const s = createServer(tls, (_req, res) => {
    recues++;
    res.end('bonjour');
  });
  serveurs.push(s);
  await new Promise<void>((fait) => s.listen(0, '127.0.0.1', fait));
  return `https://127.0.0.1:${(s.address() as AddressInfo).port}`;
}
const fichier = (url: string): RemoteConfig => ({ kind: 'webdav', url: `${url}/suivi.csv`, auth: 'none' });
const ouvre = async (url: string) => {
  const r = await exchangeTyped(fichier(url), null, 'GET');
  return r.ok ? r.response.status : r.failure;
};
const refuse = (code: string) => ({ kind: 'refused-link', sent: 'no', code });

/** Liste de Node, telle que le programme l'a reçue ; remise après chaque essai. */
const depart = getCACertificates('default');
const listeDeNode = () => new Set(getCACertificates('default').map((c) => new X509Certificate(c).fingerprint256));
const liste = listeDeNode();
/** Magasin de Windows imité : il contient l'autorité de l'organisation. */
const magasin = (systeme: () => string[]) => ({ getCACertificates: ((type) => (type === 'system' ? systeme() : getCACertificates(type))) as typeof getCACertificates, setDefaultCACertificates });

/** Serveur de l'organisation, neuf à chaque essai : une liaison déjà acceptée ne se contrôle pas une seconde fois. */
let interne: string;
beforeEach(async () => {
  interne = await serveur(organisation.serveur());
});
afterEach(() => {
  setDefaultCACertificates(depart);
  configureTechLog(null);
  recues = 0;
});
afterAll(async () => {
  await Promise.all(serveurs.map((s) => new Promise((fait) => {
    s.close(fait);
    s.closeAllConnections();
  })));
  rmSync(dossier, { recursive: true, force: true });
});

describe('autorités de Windows ajoutées à celles de Node', () => {
  it('serveur signé par l’organisation : refusé avant, accepté après ; la liste de Node reste entière', async () => {
    expect(await ouvre(interne)).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    expect(recues).toBe(0);
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert]));
    expect(await ouvre(interne)).toBe(200);
    const apres = listeDeNode();
    expect([...liste].filter((c) => !apres.has(c))).toEqual([]);
    expect(apres.size).toBe(liste.size + 1);
  });

  it('chaque certificat reste contrôlé : autorité inconnue, dates, nom du serveur', async () => {
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert]));
    expect(await ouvre(await serveur(inconnue.serveur()))).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    expect(await ouvre(await serveur(organisation.serveur({ expire: true })))).toEqual(refuse('CERT_HAS_EXPIRED'));
    expect(await ouvre(await serveur(organisation.serveur({ autreNom: true })))).toEqual(refuse('ERR_TLS_CERT_ALTNAME_INVALID'));
    // Refus que Node ne sait pas nommer : c'est encore un certificat refusé.
    expect(await ouvre(await serveur(organisation.serveur({ extensionInconnue: true })))).toEqual(refuse('UNSPECIFIED'));
    expect(recues).toBe(0);
  });

  it('hors de Windows : rien n’est lu ni changé', () => {
    let appels = 0;
    const compte = () => {
      appels++;
      return [];
    };
    for (const systeme of ['linux', 'darwin'] as const) trustWindowsAuthorities(systeme, { getCACertificates: compte, setDefaultCACertificates: compte });
    expect(appels).toBe(0);
    trustWindowsAuthorities('win32', { getCACertificates: compte, setDefaultCACertificates: compte });
    expect(appels).toBe(3);
  });

  it('magasin illisible : l’application démarre avec la liste de Node, le journal technique le dit', async () => {
    configureTechLog(dossier);
    trustWindowsAuthorities('win32', magasin(() => {
      throw Object.assign(new Error('refusé'), { code: 'ERR_ESSAI' });
    }));
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert, '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n']));
    expect(listeDeNode()).toEqual(liste);
    expect(await ouvre(interne)).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    const lignes = readFileSync(join(dossier, 'tech-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lignes).toMatchObject([{ code: 'WINDOWS_AUTHORITIES_UNREAD', process: 'backend', systemCode: 'ERR_ESSAI' }, { code: 'WINDOWS_AUTHORITIES_UNREAD', process: 'backend' }]);
  });

  it('serveur d’équipe : l’empreinte de l’adresse décide seule, même si Windows reconnaît le certificat', async () => {
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert]));
    const tls = organisation.serveur();
    const origin = await serveur(tls);
    const autre = pinOf(organisation.serveur().cert);
    await expect(new ServerClient({ origin, pin: autre }).state(jamais)).rejects.toMatchObject({ why: 'pin' });
    expect(recues).toBe(0);
    // Bonne empreinte : la demande part (ce serveur-ci n'est pas un serveur d'équipe, il est refusé ensuite).
    await expect(new ServerClient({ origin, pin: pinOf(tls.cert) }).state(jamais)).rejects.toMatchObject({ why: 'notServer' });
    expect(recues).toBe(1);
    // Sans empreinte, un certificat que rien ne garantit reste refusé.
    await expect(new ServerClient({ origin: await serveur(inconnue.serveur()), pin: null }).state(jamais)).rejects.toMatchObject({ why: 'certificate' });
  });

  it('serveur d’équipe : un refus que Node ne sait pas nommer est dit comme un certificat, et l’empreinte décide toujours seule', async () => {
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert]));
    const tls = organisation.serveur({ extensionInconnue: true });
    const origin = await serveur(tls);
    await expect(new ServerClient({ origin, pin: null }).state(jamais)).rejects.toMatchObject({ why: 'certificate' });
    await expect(new ServerClient({ origin, pin: pinOf(organisation.serveur().cert) }).state(jamais)).rejects.toMatchObject({ why: 'pin' });
    expect(recues).toBe(0);
    await expect(new ServerClient({ origin, pin: pinOf(tls.cert) }).state(jamais)).rejects.toMatchObject({ why: 'notServer' });
    expect(recues).toBe(1);
  });

  it('la partie locale les ajoute à son démarrage, avant de construire l’application', () => {
    const service = readFileSync('src/backend/process/service.ts', 'utf8');
    expect(service).toMatch(/watchUncaught\(logTech\);\n(?:\s*\/\/[^\n]*\n)*\s+trustWindowsAuthorities\(\);\n/);
    expect(service.match(/trustWindowsAuthorities\(/g)).toHaveLength(1);
  });
});

describe('certificat refusé : dit comme tel, rien n’est parti', () => {
  const CAUSE = 'certificat du serveur non reconnu (UNABLE_TO_VERIFY_LEAF_SIGNATURE)';
  const message = async (p: Promise<unknown>): Promise<string> => p.then(() => 'aucune erreur', (e: unknown) => (e as Error).message);

  it('fichier d’échange, dossier en ligne et agenda : jamais une issue inconnue, même en écriture', async () => {
    expect(await exchangeTyped(fichier(interne), null, 'PUT', {}, 'contenu')).toMatchObject({ ok: false, failure: { kind: 'refused-link', sent: 'no' } });
    expect(await message(exchange(fichier(interne), null, 'GET'))).toBe(`Serveur « ${new URL(interne).host} » : ${CAUSE}. Voyez avec votre service informatique. Rien n’a été envoyé ni modifié.`);
    const dossierEnLigne = webdavStore({ id: 'c1', label: 'Dossier', url: `${interne}/dav/`, username: 'ana' }, 'mot-de-passe');
    expect(await message(dossierEnLigne.folder('dossier', STORAGE_ROOT))).toContain(CAUSE);
    const agenda = caldavPort({ server: { url: `${interne}/agendas/`, auth: 'basic', username: 'ana' }, secret: 'mot-de-passe', stationZone: 'Europe/Paris', now: () => '2026-12-24T10:00:00.000Z' });
    const draft = { ownKey: 'k1@project-os', title: 'Revue', description: '', location: '', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } };
    expect(await message(agenda.create({ calendarId: '/agendas/a/', draft }))).toBe(`Création de l’événement : serveur « ${new URL(interne).host} » : ${CAUSE}. Rien n’a été écrit.`);
    expect(recues).toBe(0);
  });

  it('un certificat refusé se reconnaît à son code, jamais une liaison coupée ni un serveur injoignable', () => {
    const refuses = ['CERT_HAS_EXPIRED', 'ERROR_IN_CERT_NOT_AFTER_FIELD', 'HOSTNAME_MISMATCH', 'UNSPECIFIED', 'ERR_SSL_KEY_USAGE_BIT_INCORRECT'];
    expect(refuses.filter((code) => !isCertificateRefusal(code))).toEqual([]);
    const autres = [null, 'ECONNRESET', 'ECONNREFUSED', 'UND_ERR_SOCKET', 'ERR_SSL_WRONG_VERSION_NUMBER', 'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR'];
    expect(autres.filter((code) => isCertificateRefusal(code))).toEqual([]);
  });

  it('boîte aux lettres : même règle que les autres connecteurs', async () => {
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert]));
    const { port } = new URL(await serveur(organisation.serveur({ extensionInconnue: true })));
    const boite = { host: '127.0.0.1', port: Number(port), security: 'tls' as const, username: 'ana' };
    expect(await message(imapList(boite, 'mot-de-passe', 'INBOX', 5))).toBe('Serveur IMAP « 127.0.0.1 » : certificat du serveur non reconnu (UNSPECIFIED) : rien n’a été envoyé.');
  });

  /** Essai du serveur d'envoi à l'adresse 127.0.0.1 : cause du refus et mots de passe reçus par le serveur, en liaison directe puis après STARTTLS. */
  const envoi = async (tls: { key: string; cert: string }) => {
    const relais = await startSimulatedRelay(tls);
    relais.mechanisms = ['PLAIN'];
    const issues: string[] = [];
    try {
      for (const security of ['tls', 'starttls'] as const) {
        relais.starttls = security === 'starttls';
        const port = security === 'tls' ? relais.tlsPort : relais.port;
        issues.push(await message(smtpProbe({ host: '127.0.0.1', port, security, username: relais.user }, relais.password)));
      }
      return { issues, motsDePasse: relais.authLines.length };
    } finally {
      await relais.close();
    }
  };

  it('envoi de messages vers une adresse IP : le certificat doit porter cette adresse, « localhost » ne suffit pas', async () => {
    trustWindowsAuthorities('win32', magasin(() => [organisation.cert]));
    const autreNom = expect.stringContaining('ERR_TLS_CERT_ALTNAME_INVALID') as unknown;
    expect(await envoi(organisation.serveur({ sansAdresse: true }))).toEqual({ issues: [autreNom, autreNom], motsDePasse: 0 });
    expect(await envoi(organisation.serveur())).toEqual({ issues: ['aucune erreur', 'aucune erreur'], motsDePasse: 2 });
  });

  it('messagerie : la variable qui coupe le contrôle des certificats est sans effet', async () => {
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    try {
      const inconnu = expect.stringContaining('UNABLE_TO_VERIFY_LEAF_SIGNATURE') as unknown;
      expect(await envoi(inconnue.serveur())).toEqual({ issues: [inconnu, inconnu], motsDePasse: 0 });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('outil, connexion, Google, Microsoft et canaux', async () => {
    const outil = { tool: 'Outil', remote: { kind: 'rest', url: `${interne}/api/`, auth: 'none' }, secret: null, descriptor: {} } as unknown as ToolAccess;
    expect(await askTool(outil, { method: 'POST', path: ['fiches'], body: { titre: 'x' } } as unknown as Parameters<typeof askTool>[1])).toEqual({ kind: 'not_sent', cause: `Outil : ${CAUSE}. Voyez avec votre service informatique.`, stop: true });
    const fournisseur = { authorizationEndpoint: `${interne}/a`, tokenEndpoint: `${interne}/t`, clientId: 'client', scopes: ['s'] } as unknown as Parameters<typeof refreshTokens>[0];
    await expect(refreshTokens(fournisseur, 'jeton-de-rafraichissement')).rejects.toMatchObject({ kind: 'network', message: `Service de connexion : ${CAUSE}.` });
    await expect(googleSend(interne, 'jeton', { method: 'POST', target: '/drive/v3/files' })).rejects.toMatchObject({ sent: 'no', message: `Google : ${CAUSE}.` });
    await expect(graphSend(`${interne}/v1.0/`, 'jeton', { method: 'POST', target: 'me/events' })).rejects.toMatchObject({ sent: 'no', message: `Microsoft Graph : ${CAUSE}.` });
    expect(await message(downloadPreauthorized(`${interne}/f`, 1000))).toBe(`Le fichier n’a pas pu être lu depuis ${new URL(interne).host} : ${CAUSE}. Rien n’a été écrit.`);
    expect(await postToChannel('slack', `${interne}/hook`, '{}')).toEqual({ outcome: 'failed', error: `Slack : ${CAUSE}. Rien n’a été envoyé.` });
    expect(recues).toBe(0);
  });
});

/** Processus neuf : Node ne lit le magasin de l'ordinateur qu'une fois par processus, et l'application tourne avec le moteur d'Electron. */
describe('processus neuf', () => {
  const programme = join(dossier, 'demande.cjs');
  beforeAll(() => {
    buildSync({
      stdin: {
        contents: `
          import { exchangeTyped } from './src/backend/modules/connectors/remote';
          import { ServerClient } from './src/backend/modules/team/transport/server/client';
          import { trustWindowsAuthorities } from './src/backend/process/authorities';
          import { serveBackend } from './src/backend/process/service';
          const [url, ajout, methode, pin = null] = process.argv.slice(2);
          if (ajout === 'service') serveBackend({ handle: () => undefined, on: () => undefined, emit: () => undefined });
          if (ajout === 'avec') trustWindowsAuthorities('win32');
          if (methode === 'equipe') void new ServerClient({ origin: url, pin }).state(new AbortController().signal).catch((e) => process.stdout.write(JSON.stringify(e.why)));
          else void exchangeTyped({ kind: 'webdav', url, auth: 'none' }, null, methode ?? 'GET').then((r) => process.stdout.write(JSON.stringify(r.ok ? r.response.status : r.failure)));`,
        resolveDir: resolve('.'),
        loader: 'ts',
      },
      bundle: true, packages: 'external', platform: 'node', format: 'cjs', outfile: programme, logLevel: 'silent',
    });
    writeFileSync(join(dossier, 'autorite.pem'), organisation.cert);
  });
  const lance = (commande: string, args: string[], env: NodeJS.ProcessEnv = process.env): Promise<string> => new Promise((fait, rate) => {
    execFile(commande, args, { timeout: 60_000, env: { ...env, NODE_PATH: resolve('node_modules') } }, (e, sortie, erreurs) => (e ? rate(new Error(`${commande} ${args.join(' ')}\n${sortie}\n${erreurs}`)) : fait(sortie)));
  });
  const demande = async (url: string, ajout: 'avec' | 'sans', env?: NodeJS.ProcessEnv): Promise<unknown> => JSON.parse(await lance(process.execPath, [programme, `${url}/suivi.csv`, ajout], env));

  const moteurElectron = createRequire(import.meta.url)('electron') as unknown as string;
  const avecElectron = async (...args: string[]): Promise<unknown> =>
    JSON.parse(await lance(moteurElectron, [programme, ...args], { ...process.env, NODE_OPTIONS: '', ELECTRON_RUN_AS_NODE: '1' }));

  it('la partie locale retire la variable qui coupe le contrôle des certificats, sous Node et sous Electron', async () => {
    const env = { ...process.env, NODE_OPTIONS: '', NODE_TLS_REJECT_UNAUTHORIZED: '0' };
    const url = `${await serveur(inconnue.serveur())}/suivi.csv`;
    // Témoin : sans la partie locale, la variable laisse tout passer.
    expect(JSON.parse(await lance(process.execPath, [programme, url, 'sans'], env))).toBe(200);
    recues = 0;
    expect(JSON.parse(await lance(process.execPath, [programme, url, 'service'], env))).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    expect(JSON.parse(await lance(moteurElectron, [programme, url, 'service'], { ...env, ELECTRON_RUN_AS_NODE: '1' }))).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    expect(recues).toBe(0);
  }, 180_000);

  it('moteur d’Electron : usage de clé refusé pendant la mise en liaison, donc rien n’est parti, même en écriture', async () => {
    const url = await serveur(organisation.serveur({ mauvaisUsage: true }));
    expect(await avecElectron(`${url}/suivi.csv`, 'sans', 'PUT')).toEqual(refuse('ERR_SSL_KEY_USAGE_BIT_INCORRECT'));
    expect(recues).toBe(0);
  }, 90_000);

  it('moteur d’Electron, serveur d’équipe : même refus, dit comme un certificat, avec ou sans empreinte', async () => {
    const tls = organisation.serveur({ mauvaisUsage: true });
    const url = await serveur(tls);
    expect(await avecElectron(url, 'sans', 'equipe')).toBe('certificate');
    expect(await avecElectron(url, 'sans', 'equipe', pinOf(tls.cert))).toBe('certificate');
    expect(recues).toBe(0);
  }, 90_000);

  it.runIf(process.platform === 'linux')('Linux : même lecture, autorité désignée par le système', async () => {
    // `NODE_OPTIONS` : l'application livrée ne la lit pas, elle peut déjà faire lire le magasin.
    const env = { ...process.env, NODE_OPTIONS: '', SSL_CERT_FILE: join(dossier, 'autorite.pem') };
    expect(await demande(interne, 'sans', env)).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    expect(await demande(interne, 'avec', env)).toBe(200);
    expect(await demande(await serveur(inconnue.serveur()), 'avec', env)).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
  }, 60_000);

  /** Change la machine (magasin de l'ordinateur) : sur les machines jetables de GitHub seulement. */
  it.runIf(process.platform === 'win32' && process.env.GITHUB_ACTIONS === 'true')('Windows : autorité posée dans le magasin de l’ordinateur, puis retirée', async () => {
    const certutil = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'certutil.exe');
    const empreinte = new X509Certificate(organisation.cert).fingerprint.replaceAll(':', '');
    expect(await demande(interne, 'avec')).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    try {
      await lance(certutil, ['-f', '-addstore', 'Root', join(dossier, 'autorite.pem')]);
      expect(await demande(interne, 'sans')).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
      expect(await demande(interne, 'avec')).toBe(200);
      expect(await demande(await serveur(inconnue.serveur()), 'avec')).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
    } finally {
      await lance(certutil, ['-delstore', 'Root', empreinte]);
    }
    expect(await demande(interne, 'avec')).toEqual(refuse('UNABLE_TO_VERIFY_LEAF_SIGNATURE'));
  }, 480_000);
});
