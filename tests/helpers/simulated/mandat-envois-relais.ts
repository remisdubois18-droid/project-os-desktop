/**
 * Mandat D-288, tranche envois (L2bis-A7) — relais SMTP d'envoi seul simulé, local (127.0.0.1), sans boîte IMAP et sans
 * aucun identifiant réel. Il imite un relais d'organisation :
 * - mécanismes d'identification annoncés au choix (`AUTH LOGIN` seul, `AUTH PLAIN` seul, les deux, aucun ; ou aucune
 *   identification demandée) ;
 * - `AUTH LOGIN` en trois temps (334 nom, 334 mot de passe, 235) et `AUTH PLAIN` en une ligne ;
 * - pannes : identification refusée (535), relais refusé à `RCPT TO` (550 5.7.1), coupure pendant l'identification ;
 * - liaison TLS directe avec le certificat d'essai auto-signé (jamais reconnu par le client), ou avec celui donné au lancement.
 * Le journal remplace toute ligne d'identification par « *** » ; les messages reçus sont gardés.
 */
import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { join } from 'node:path';
import { TLSSocket, createServer as createTlsServer } from 'node:tls';

const TLS_DIR = join(__dirname, '..', '..', 'fixtures', 'connectors', 'tls');

export interface SimulatedRelay {
  port: number;
  /** Port du même relais en TLS directe (certificat d'essai, non reconnu). */
  tlsPort: number;
  user: string;
  password: string;
  /** Mécanismes annoncés après `EHLO` ; vide : aucune ligne `AUTH`. */
  mechanisms: string[];
  /** Relais ouvert à ce poste sans identification (`AUTH` refusé s'il est tenté). */
  open: boolean;
  /** Adresses pour lesquelles le relais refuse d'acheminer (550 5.7.1). */
  relayDenied: string[];
  /**
   * Relais du port 587 : avant TLS, `EHLO` n'annonce que `STARTTLS` (aucune identification) ; après `STARTTLS`, le nouvel
   * `EHLO` annonce les mécanismes. `AUTH` en clair est refusé (538).
   */
  starttls: boolean;
  /** Coupe la liaison dès la commande `AUTH`. */
  cutOnAuth: boolean;
  /** Refuse `MAIL FROM` en citant la dernière ligne d'identification reçue (serveur bavard : masquage à prouver). */
  echoAuthOnMail: boolean;
  /** Adresses refusées pour une autre cause que le relais (550 5.1.1 boîte inconnue). */
  unknown: string[];
  /** Commandes reçues (identification masquée : « AUTH … *** »). */
  log: string[];
  /** Lignes d'identification brutes reçues (pour vérifier ce qui a circulé, jamais affiché). */
  authLines: string[];
  received: { from: string; to: string[]; data: string }[];
  close(): Promise<void>;
}

export async function startSimulatedRelay(tls?: { key: string; cert: string }): Promise<SimulatedRelay> {
  const state: Omit<SimulatedRelay, 'port' | 'tlsPort' | 'close'> = {
    user: 'relais-projet-a',
    password: 'Qx7-fictif-9wz-42',
    mechanisms: ['LOGIN'],
    open: false,
    relayDenied: [],
    starttls: false,
    cutOnAuth: false,
    echoAuthOnMail: false,
    unknown: [],
    log: [],
    authLines: [],
    received: [],
  };
  const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
  const unb64 = (s: string) => Buffer.from(s, 'base64').toString('utf8');

  const tlsOpts = tls ?? { key: readFileSync(join(TLS_DIR, 'serveur-essai.key')), cert: readFileSync(join(TLS_DIR, 'serveur-essai.crt')) };
  const session = (sock: Socket | TLSSocket, greet = true, secure = sock instanceof TLSSocket) => {
    let buf = '';
    let inData = false;
    let data: string[] = [];
    let from = '';
    let to: string[] = [];
    let authed = false;
    /** Étape d'`AUTH LOGIN` : attente du nom, puis du mot de passe. */
    let login: { step: 'user' } | { step: 'pass'; user: string } | null = null;
    let stopped = false;
    sock.setEncoding('utf8');
    sock.on('error', () => undefined);
    if (greet) sock.write('220 relais.simule ESMTP prêt\r\n');
    sock.on('data', (chunk: string) => {
      if (stopped) return;
      buf += chunk;
      for (let i = buf.indexOf('\r\n'); i >= 0; i = buf.indexOf('\r\n')) {
        const l = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (inData) {
          if (l === '.') {
            inData = false;
            state.received.push({ from, to, data: data.join('\r\n') });
            data = [];
            sock.write('250 2.0.0 OK file 7\r\n');
          } else data.push(l.startsWith('..') ? l.slice(1) : l);
          continue;
        }
        if (login) {
          state.authLines.push(l);
          state.log.push('*** (AUTH LOGIN)');
          if (login.step === 'user') {
            login = { step: 'pass', user: unb64(l) };
            sock.write(`334 ${b64('Password:')}\r\n`);
          } else {
            const ok = login.user === state.user && unb64(l) === state.password;
            login = null;
            authed = ok;
            sock.write(ok ? '235 2.7.0 identification acceptée\r\n' : '535 5.7.8 identification refusée\r\n');
          }
          continue;
        }
        const u = l.toUpperCase();
        if (u.startsWith('AUTH')) {
          state.authLines.push(l);
          state.log.push(u.startsWith('AUTH PLAIN') ? 'AUTH PLAIN ***' : u.startsWith('AUTH LOGIN') ? 'AUTH LOGIN' : l);
          if (state.starttls && !secure) {
            sock.write('538 5.7.11 chiffrement exigé avant identification\r\n');
            continue;
          }
          if (state.cutOnAuth) {
            sock.destroy();
            return;
          }
          const mech = u.split(/\s+/)[1] ?? '';
          if (state.open || !state.mechanisms.includes(mech)) {
            sock.write('504 5.5.4 mécanisme non pris en charge\r\n');
            continue;
          }
          if (mech === 'LOGIN') {
            login = { step: 'user' };
            sock.write(`334 ${b64('Username:')}\r\n`);
            continue;
          }
          const [, user, pass] = unb64(l.split(/\s+/)[2] ?? '').split('\0');
          authed = user === state.user && pass === state.password;
          sock.write(authed ? '235 2.7.0 identification acceptée\r\n' : '535 5.7.8 identification refusée\r\n');
          continue;
        }
        state.log.push(l);
        if (u.startsWith('EHLO')) {
          const plainPhase = state.starttls && !secure;
          const auth = !plainPhase && !state.open && state.mechanisms.length ? `250-AUTH ${state.mechanisms.join(' ')}\r\n` : '';
          sock.write(`250-relais.simule\r\n${plainPhase ? '250-STARTTLS\r\n' : ''}${auth}250 8BITMIME\r\n`);
        } else if (u === 'STARTTLS' && state.starttls && !secure) {
          sock.write('220 2.0.0 prêt pour TLS\r\n');
          stopped = true;
          sock.removeAllListeners('data');
          const upgraded = new TLSSocket(sock as Socket, { isServer: true, ...tlsOpts });
          upgraded.on('error', () => undefined);
          session(upgraded, false, true);
          return;
        } else if (u.startsWith('MAIL FROM:')) {
          if (state.echoAuthOnMail) {
            sock.write(`550 5.7.0 refusé après identification ${state.authLines.at(-1) ?? ''}\r\n`);
            continue;
          }
          if (!state.open && !authed) {
            sock.write('530 5.7.0 identification requise\r\n');
            continue;
          }
          from = /<([^>]*)>/.exec(l)?.[1] ?? '';
          to = [];
          sock.write('250 OK\r\n');
        } else if (u.startsWith('RCPT TO:')) {
          const a = /<([^>]*)>/.exec(l)?.[1] ?? '';
          if (state.unknown.includes(a)) {
            sock.write('550 5.1.1 boîte inconnue\r\n');
            continue;
          }
          if (state.relayDenied.includes(a)) {
            sock.write('550 5.7.1 Relaying denied\r\n');
            continue;
          }
          to.push(a);
          sock.write('250 OK\r\n');
        } else if (u === 'DATA') {
          inData = true;
          sock.write('354 fin par <CRLF>.<CRLF>\r\n');
        } else if (u === 'QUIT') {
          sock.write('221 au revoir\r\n');
          sock.end();
        } else sock.write('502 commande non prise en charge\r\n');
      }
    });
  };

  const plain: Server = createServer((s) => session(s));
  const secure = createTlsServer(tlsOpts, (s) => session(s));
  secure.on('tlsClientError', () => undefined);
  await new Promise<void>((r) => plain.listen(0, '127.0.0.1', r));
  await new Promise<void>((r) => secure.listen(0, '127.0.0.1', r));
  const out = state as SimulatedRelay;
  out.port = (plain.address() as AddressInfo).port;
  out.tlsPort = (secure.address() as AddressInfo).port;
  out.close = async () => {
    await Promise.all([new Promise<void>((r) => plain.close(() => r())), new Promise<void>((r) => secure.close(() => r()))]);
  };
  return out;
}
