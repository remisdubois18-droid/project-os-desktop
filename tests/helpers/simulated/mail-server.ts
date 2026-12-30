/**
 * Serveurs de messagerie simulés locaux (127.0.0.1, aucun identifiant réel ; mission 4 (b)) :
 * - IMAP : accueil, `CAPABILITY`, `LOGIN`, `LIST`, `NOOP`/`ID`/`ENABLE`/`NAMESPACE` (sans effet), `EXAMINE`, `SELECT`,
 *   `UID SEARCH ALL`, `UID FETCH` (UID, RFC822.SIZE, en-têtes choisis, début du texte en littéral ; ensemble d'UID en
 *   liste ou en intervalles), `LOGOUT` ; toute commande est journalisée (pour vérifier qu'aucune ne modifie la boîte).
 *   Commandes émises par la bibliothèque `imapflow` (Q-23) comprises ;
 * - SMTP : `EHLO`, `AUTH PLAIN`, `MAIL FROM`, `RCPT TO`, `DATA` (points doublés retirés), `QUIT` ; messages reçus gardés.
 * Pannes : identifiant refusé, destinataire refusé, fin de message refusée, coupure ou réponse choisie après le texte.
 */
import { readFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { TLSSocket, createServer as createTlsServer } from 'node:tls';

/** Certificat d'essai auto-signé (`tests/fixtures/connectors/tls`) : jamais reconnu par le client (MC11-M-3). */
const TLS_DIR = join(__dirname, '..', '..', 'fixtures', 'connectors', 'tls');
const TLS_OPTS = { key: readFileSync(join(TLS_DIR, 'serveur-essai.key')), cert: readFileSync(join(TLS_DIR, 'serveur-essai.crt')) };

export interface SimMessage {
  uid: number;
  headers: string;
  /** Lu dans un autre logiciel (`\Seen`). */
  seen?: boolean;
  /** En-têtes en ISO-8859-1, tels qu'un vieux logiciel les écrit (sinon en UTF-8). */
  latin1?: boolean;
  body: string;
  /** Structure IMAP (`BODYSTRUCTURE`) et octets tels que transmis de chaque partie (D-588). */
  structure?: string;
  parts?: Record<string, string>;
}

export interface SimulatedMail {
  imapPort: number;
  smtpPort: number;
  user: string;
  password: string;
  /** Boîte « INBOX » : messages (en-têtes bruts CRLF, corps brut). */
  inbox: SimMessage[];
  /** Autres dossiers (D-588) ; mêmes numéros de boîte et de message possibles que dans « INBOX ». */
  folders: Record<string, SimMessage[]>;
  /** Jetons acceptés par `XOAUTH2` (annoncé si `mode.xoauth2`). */
  tokens: Set<string>;
  uidValidity: number;
  /** Dernier numéro donné, quand le message a quitté la boîte (`UIDNEXT`). */
  lastUid: number;
  imapLog: string[];
  smtpLog: string[];
  received: { from: string; to: string[]; data: string }[];
  fail: { rcpt?: string; data?: boolean };
  /** Pannes et modes de sécurité (MC11-M-3) : réponse d'identification qui reprend le secret, réponse géante, STARTTLS. */
  /** Réponses `FETCH` écrites (mode `manyFetch`) : arrêt dès que le client ferme la liaison (MC86-M-1). */
  fetchWritten: number;
  /** Octets des réponses non étiquetées écrites en masse (modes `floodExamine`, `floodSearch`, MC88-M-2). */
  floodWritten: number;
  mode: { noUidNext?: boolean; loginCode?: string; xoauth2?: boolean; floodExamine?: boolean; floodSearch?: boolean; noStarttls?: boolean; announceId?: boolean; manyFetch?: number; echoSecret?: boolean; echoSecretOnExamine?: boolean | string; hugeFetch?: boolean; smtpStarttlsAnnounced?: boolean; cutAfterData?: boolean; replyAfterData?: string; replyMailFrom?: string };
  /** Port d'un serveur IMAP en TLS directe (certificat d'essai). */
  imapsPort: number;
  close(): Promise<void>;
}

function lines(sock: Socket | TLSSocket, onLine: (l: string) => void): () => void {
  let buf = '';
  let stopped = false;
  sock.setEncoding('latin1');
  sock.on('data', (d: string) => {
    if (stopped) return;
    buf += d;
    for (let i = buf.indexOf('\r\n'); i >= 0; i = buf.indexOf('\r\n')) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 2);
      onLine(l);
      if (stopped) return;
    }
  });
  return () => {
    stopped = true;
  };
}

export async function startSimulatedMail(tls: { key: string | Buffer; cert: string | Buffer } = TLS_OPTS): Promise<SimulatedMail> {
  const state: Omit<SimulatedMail, 'imapPort' | 'smtpPort' | 'imapsPort' | 'close'> = {
    user: 'alice@exemple.test',
    password: 'mot-de-passe-MESSAGERIE-simule',
    inbox: [],
    folders: {},
    tokens: new Set(),
    uidValidity: 7,
    lastUid: 0,
    imapLog: [],
    smtpLog: [],
    received: [],
    fail: {},
    mode: {},
    fetchWritten: 0,
    floodWritten: 0,
  };
  /**
   * Inondation de réponses non étiquetées (64 Kio par tour, 40 Mio au plus), puis la réponse finale `then` ; l'écriture
   * s'arrête dès que le client ferme la liaison (MC88-M-2).
   */
  const flood = (sock: Socket | TLSSocket, then: () => void) => {
    const line = `* OK ${'x'.repeat(1000)}\r\n`;
    const chunk = line.repeat(64);
    const step = () => {
      if (sock.destroyed) return;
      if (state.floodWritten >= 40 * 1024 * 1024) return then();
      sock.write(chunk);
      state.floodWritten += chunk.length;
      setImmediate(step);
    };
    step();
  };
  const caps = () => `IMAP4rev1${state.mode.noStarttls ? '' : ' STARTTLS'}${state.mode.announceId ? ' ID' : ''}${state.mode.xoauth2 ? ' AUTH=XOAUTH2' : ''}`;
  /** Réponse initiale XOAUTH2 : `user=<identifiant>^Aauth=Bearer <jeton>^A^A`, en base64. */
  const tokenOk = (b64: string) => {
    const m = /^user=([^\x01]*)\x01auth=Bearer ([^\x01]+)\x01\x01$/.exec(Buffer.from(b64, 'base64').toString('utf8'));
    return !!m && m[1] === state.user && state.tokens.has(m[2]!);
  };

  const imapSession = (sock: Socket | TLSSocket, greet: boolean) => {
    let authed = false;
    let waiting: string | null = null;
    let refused = false;
    let open: SimMessage[] = state.inbox;
    if (greet) sock.write(`* OK [CAPABILITY ${caps()}] serveur simulé prêt\r\n`);
    const stop = lines(sock, (l) => {
      if (waiting) {
        const t = waiting;
        authed = !refused && tokenOk(l);
        // Refus : détail en base64, réponse vide du client, puis `NO` (documentation de Google).
        if (!authed && !refused) {
          refused = true;
          return void sock.write(`+ ${Buffer.from('{"status":"400"}').toString('base64')}\r\n`);
        }
        waiting = null;
        return void sock.write(authed ? `${t} OK AUTHENTICATE completed\r\n` : `${t} NO AUTHENTICATE failed\r\n`);
      }
      state.imapLog.push(l.replace(state.password, '***'));
      const m = /^(\S+) (.*)$/.exec(l);
      if (!m) return;
      const [, tag, rest] = m;
      const cmd = rest!.toUpperCase();
      const w = (s: string) => sock.write(Buffer.from(s, 'latin1'));
      if (cmd === 'STARTTLS') {
        w(`${tag} OK Begin TLS negotiation now\r\n`);
        stop();
        const secure = new TLSSocket(sock as Socket, { isServer: true, ...tls });
        secure.on('error', () => undefined);
        return imapSession(secure, false);
      }
      if (cmd.startsWith('LOGIN ')) {
        const args = [...rest!.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((x) => x[1]!.replace(/\\(.)/g, '$1'));
        authed = args[0] === state.user && args[1] === state.password;
        if (state.mode.loginCode) return w(`${tag} NO [${state.mode.loginCode}] refusé\r\n`);
        if (!authed && state.mode.echoSecret) return w(`${tag} NO [AUTHENTICATIONFAILED] identifiants refusés : ${rest}\r\n`);
        return w(authed ? `${tag} OK LOGIN completed\r\n` : `${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
      }
      if (cmd === 'AUTHENTICATE XOAUTH2') {
        waiting = tag!;
        refused = false;
        return w('+ \r\n');
      }
      if (cmd === 'CAPABILITY') {
        w(`* CAPABILITY ${caps()}\r\n`);
        return w(`${tag} OK CAPABILITY completed\r\n`);
      }
      if (cmd === 'NOOP' || cmd.startsWith('ID ') || cmd.startsWith('ENABLE ') || cmd === 'NAMESPACE') return w(`${tag} OK done\r\n`);
      if (cmd === 'LOGOUT') {
        w('* BYE\r\n');
        w(`${tag} OK LOGOUT completed\r\n`);
        return void sock.end();
      }
      if (!authed) return w(`${tag} BAD not authenticated\r\n`);
      if (cmd.startsWith('LIST ')) {
        if (/""\s*""$/.test(rest!)) w('* LIST (\\Noselect) "/" ""\r\n');
        else if (/"?\*"?$/.test(rest!)) {
          w('* LIST () "/" INBOX\r\n* LIST (\\Noselect) "/" "Archives"\r\n');
          for (const f of Object.keys(state.folders)) w(`* LIST () "/" "${f}"\r\n`);
        } else if (/INBOX"?$/i.test(rest!)) w('* LIST () "/" INBOX\r\n');
        return w(`${tag} OK LIST completed\r\n`);
      }
      if (cmd.startsWith('EXAMINE ') || cmd.startsWith('SELECT ')) {
        // Chaîne : texte placé avant le mot de passe (position choisie par l'essai, MC17-M-1).
        if (typeof state.mode.echoSecretOnExamine === 'string') return w(`${tag} NO ${state.mode.echoSecretOnExamine}${state.password}\r\n`);
        if (state.mode.echoSecretOnExamine) return w(`${tag} NO boîte indisponible pour le mot de passe ${state.password}\r\n`);
        const name = /^\S+ (?:"([^"]*)"|(\S+))/.exec(rest!);
        const box = name?.[1] ?? name?.[2] ?? '';
        const known = box.toUpperCase() === 'INBOX' ? state.inbox : state.folders[box];
        if (!known) return w(`${tag} NO [NONEXISTENT] Unknown Mailbox\r\n`);
        if (state.mode.floodExamine) return flood(sock, () => w(`${tag} OK [READ-ONLY] done\r\n`));
        open = known;
        const next = state.mode.noUidNext ? '' : `* OK [UIDNEXT ${Math.max(0, ...open.map((x) => x.uid), state.lastUid) + 1}] next\r\n`;
        w(`* ${open.length} EXISTS\r\n* OK [UIDVALIDITY ${state.uidValidity}] UIDs valid\r\n${next}`);
        return w(`${tag} OK [${cmd.startsWith('EXAMINE') ? 'READ-ONLY' : 'READ-WRITE'}] done\r\n`);
      }
      if (cmd === 'UID SEARCH ALL' && state.mode.floodSearch) return flood(sock, () => w(`* SEARCH\r\n${tag} OK SEARCH completed\r\n`));
      // Nouveaux messages non lus (D-1399) : comme un vrai serveur, `N:*` rend au moins le dernier message.
      const news = /^UID SEARCH (?=.*\bUNSEEN\b)(?=.*\bUNDELETED\b).*\bUID (\d+):\*/.exec(cmd);
      if (news) {
        const top = Math.max(0, ...open.map((x) => x.uid));
        w(`* SEARCH ${open.filter((x) => !x.seen && (x.uid >= Number(news[1]) || x.uid === top)).map((x) => x.uid).join(' ')}\r\n`);
        return w(`${tag} OK SEARCH completed\r\n`);
      }
      if (cmd === 'UID SEARCH ALL' || cmd.startsWith('UID SEARCH SINCE ')) {
        w(`* SEARCH ${open.map((x) => x.uid).join(' ')}\r\n`);
        return w(`${tag} OK SEARCH completed\r\n`);
      }
      if (cmd.startsWith('UID FETCH ') && state.mode.manyFetch) {
        // Réponses moyennes (chacune sous la borne d'une réponse) dont le total dépasse 8 Mio, écrites une à une : l'écriture
        // s'arrête dès que le client ferme la liaison (MC86-M-1).
        const size = state.mode.manyFetch;
        let i = 0;
        const next = () => {
          if (sock.destroyed || i >= state.inbox.length) return void (i >= state.inbox.length && !sock.destroyed && w(`${tag} OK FETCH completed\r\n`));
          const msg = state.inbox[i++]!;
          sock.write(`* ${i} FETCH (UID ${msg.uid} BODY[TEXT]<0> {${size}}\r\n`);
          sock.write(Buffer.alloc(size, 0x61));
          sock.write(')\r\n');
          state.fetchWritten++;
          setTimeout(next, 15);
        };
        return next();
      }
      if (cmd.startsWith('UID FETCH ') && state.mode.hugeFetch) {
        const big = Buffer.alloc(9 * 1024 * 1024, 0x61);
        sock.write(`* 1 FETCH (UID ${state.inbox[0]?.uid ?? 1} BODY[TEXT]<0> {${big.length}}\r\n`);
        sock.write(big);
        sock.write(')\r\n');
        return w(`${tag} OK FETCH completed\r\n`);
      }
      if (cmd.startsWith('UID FETCH ')) {
        const max = Math.max(0, ...open.map((x) => x.uid));
        const set = rest!
          .split(' ')[2]!
          .split(',')
          .flatMap((part) => {
            const [a, b] = part.split(':').map((v) => (v === '*' ? max : Number(v)));
            if (b === undefined) return [a!];
            const out: number[] = [];
            for (let u = Math.min(a!, b); u <= Math.max(a!, b); u++) out.push(u);
            return out;
          });
        // Section d'en-têtes rendue telle que demandée (la bibliothèque relie la réponse à sa demande).
        const fields = /BODY\.PEEK\[(HEADER\.FIELDS \([^)]*\))\]/i.exec(rest!)?.[1] ?? 'HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING)';
        const piece = /BODY\.PEEK\[([\d.]+)\]<(\d+)\.(\d+)>/i.exec(rest!);
        // Début du message entier (D-1398).
        const source = /BODY\.PEEK\[\]<(\d+)\.(\d+)>/i.exec(rest!);
        open.forEach((msg, i) => {
          if (!set.includes(msg.uid)) return;
          if (source) {
            const all = Buffer.from(`${msg.headers}\r\n\r\n${msg.body}`, msg.latin1 ? 'latin1' : 'utf8').subarray(Number(source[1]), Number(source[1]) + Number(source[2]));
            sock.write(`* ${i + 1} FETCH (UID ${msg.uid} BODY[]<${source[1]}> {${all.length}}\r\n`);
            sock.write(all);
            return void sock.write(')\r\n');
          }
          if (piece) {
            const all = Buffer.from(msg.parts?.[piece[1]!] ?? '', 'latin1');
            const cut = all.subarray(Number(piece[2]), Number(piece[2]) + Number(piece[3]));
            sock.write(`* ${i + 1} FETCH (UID ${msg.uid} BODY[${piece[1]}]<${piece[2]}> {${cut.length}}\r\n`);
            sock.write(cut);
            return void sock.write(')\r\n');
          }
          if (cmd.includes('BODYSTRUCTURE')) {
            const from = Buffer.from(/^From: .*$/im.exec(msg.headers)?.[0].concat('\r\n\r\n') ?? '\r\n', 'utf8');
            const head = cmd.includes('HEADER.FIELDS') ? ` BODY[${fields}] {${from.length}}\r\n${from.toString('latin1')}` : '';
            return w(`* ${i + 1} FETCH (UID ${msg.uid} BODYSTRUCTURE ${msg.structure ?? '("TEXT" "PLAIN" NIL NIL NIL "7BIT" 1 1 NIL NIL NIL)'}${head})\r\n`);
          }
          const head = Buffer.from(msg.headers + '\r\n', msg.latin1 ? 'latin1' : 'utf8');
          const body = Buffer.from(msg.body, 'utf8').subarray(0, 16384);
          const size = head.length + Buffer.byteLength(msg.body, 'utf8');
          sock.write(`* ${i + 1} FETCH (UID ${msg.uid} RFC822.SIZE ${size} BODY[${fields}] {${head.length}}\r\n`);
          sock.write(head);
          sock.write(` BODY[TEXT]<0> {${body.length}}\r\n`);
          sock.write(body);
          sock.write(')\r\n');
        });
        return w(`${tag} OK FETCH completed\r\n`);
      }
      w(`${tag} BAD commande non prise en charge par le simulateur\r\n`);
    });
  };
  const imap: Server = createServer((sock) => {
    sock.on('error', () => undefined);
    imapSession(sock, true);
  });
  const imaps = createTlsServer(tls, (sock) => {
    sock.on('error', () => undefined);
    imapSession(sock, true);
  });
  imaps.on('tlsClientError', () => undefined);

  const smtpSession = (sock: Socket | TLSSocket, greet: boolean) => {
    let inData = false;
    let data: string[] = [];
    let xoauth = 0;
    let from = '';
    let to: string[] = [];
    if (greet) sock.write('220 smtp.simule ESMTP\r\n');
    const stop = lines(sock, (l) => {
      if (inData) {
        if (l === '.') {
          inData = false;
          if (state.fail.data) return void sock.write('554 5.7.1 message refusé\r\n');
          if (state.mode.cutAfterData) {
            // Message reçu, puis connexion coupée avant la réponse finale (MC13-M-1).
            state.received.push({ from, to, data: Buffer.from(data.join('\r\n'), 'latin1').toString('utf8') });
            data = [];
            return void sock.destroy();
          }
          state.received.push({ from, to, data: Buffer.from(data.join('\r\n'), 'latin1').toString('utf8') });
          data = [];
          // Message remis, puis réponse finale choisie par l'essai (ex. ligne illisible `bonjour`, MC14-M-1).
          if (state.mode.replyAfterData !== undefined) return void sock.write(`${state.mode.replyAfterData}\r\n`);
          return void sock.write('250 2.0.0 OK file 42\r\n');
        }
        data.push(l.startsWith('..') ? l.slice(1) : l);
        return;
      }
      if (xoauth) {
        if (xoauth === 1 && tokenOk(l)) {
          xoauth = 0;
          return void sock.write('235 2.7.0 accepté\r\n');
        }
        if (xoauth === 1) {
          xoauth = 2;
          return void sock.write(`334 ${Buffer.from('{"status":"400"}').toString('base64')}\r\n`);
        }
        xoauth = 0;
        return void sock.write('535 5.7.8 jeton refusé\r\n');
      }
      state.smtpLog.push(l.startsWith('AUTH PLAIN') ? 'AUTH PLAIN ***' : l);
      const u = l.toUpperCase();
      if (u.startsWith('EHLO')) return void sock.write(`250-smtp.simule\r\n${state.mode.smtpStarttlsAnnounced ? '250-STARTTLS\r\n' : ''}250-AUTH PLAIN${state.mode.xoauth2 ? ' XOAUTH2' : ''}\r\n250 8BITMIME\r\n`);
      if (u === 'STARTTLS') {
        sock.write('220 2.0.0 prêt pour TLS\r\n');
        stop();
        const secure = new TLSSocket(sock as Socket, { isServer: true, ...tls });
        secure.on('error', () => undefined);
        return void smtpSession(secure, false);
      }
      if (u === 'AUTH XOAUTH2') {
        xoauth = 1;
        return void sock.write('334 \r\n');
      }
      if (u.startsWith('AUTH PLAIN ')) {
        const [, user, pass] = Buffer.from(l.slice(11), 'base64').toString('utf8').split('\0');
        if (!(user === state.user && pass === state.password) && state.mode.echoSecret) return void sock.write(`535 5.7.8 identification refusée : ${l}\r\n`);
        return void sock.write(user === state.user && pass === state.password ? '235 2.7.0 accepté\r\n' : '535 5.7.8 identification refusée\r\n');
      }
      if (u.startsWith('MAIL FROM:')) {
        from = /<([^>]*)>/.exec(l)?.[1] ?? '';
        to = [];
        // Réponse choisie par l'essai avant le texte (ex. refus qui reprend le mot de passe, MC16-M-1).
        if (state.mode.replyMailFrom !== undefined) return void sock.write(`${state.mode.replyMailFrom}\r\n`);
        return void sock.write('250 OK\r\n');
      }
      if (u.startsWith('RCPT TO:')) {
        const a = /<([^>]*)>/.exec(l)?.[1] ?? '';
        if (state.fail.rcpt && a === state.fail.rcpt) return void sock.write('550 5.1.1 destinataire inconnu\r\n');
        to.push(a);
        return void sock.write('250 OK\r\n');
      }
      if (u === 'DATA') {
        inData = true;
        return void sock.write('354 fin par <CRLF>.<CRLF>\r\n');
      }
      if (u === 'QUIT') {
        sock.write('221 au revoir\r\n');
        return void sock.end();
      }
      sock.write('502 commande non prise en charge\r\n');
    });
  };
  const smtp: Server = createServer((sock) => {
    sock.on('error', () => undefined);
    smtpSession(sock, true);
  });

  await new Promise<void>((r) => imap.listen(0, '127.0.0.1', r));
  await new Promise<void>((r) => smtp.listen(0, '127.0.0.1', r));
  await new Promise<void>((r) => imaps.listen(0, '127.0.0.1', r));
  const out = state as SimulatedMail;
  out.imapPort = (imap.address() as AddressInfo).port;
  out.smtpPort = (smtp.address() as AddressInfo).port;
  out.imapsPort = (imaps.address() as AddressInfo).port;
  out.close = async () => {
    await Promise.all([new Promise<void>((r) => imap.close(() => r())), new Promise<void>((r) => smtp.close(() => r())), new Promise<void>((r) => imaps.close(() => r()))]);
  };
  return out;
}
