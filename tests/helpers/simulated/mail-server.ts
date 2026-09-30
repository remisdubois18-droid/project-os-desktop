/**
 * Serveurs de messagerie simulés locaux (127.0.0.1, aucun identifiant réel ; mission 4 (b)) :
 * - IMAP : accueil, `LOGIN`, `EXAMINE`, `SELECT`, `UID SEARCH ALL`, `UID FETCH` (UID, RFC822.SIZE, en-têtes choisis,
 *   début du texte en littéral), `LOGOUT` ; toute commande est journalisée (pour vérifier qu'aucune ne modifie la boîte) ;
 * - SMTP : `EHLO`, `AUTH PLAIN`, `MAIL FROM`, `RCPT TO`, `DATA` (points doublés retirés), `QUIT` ; messages reçus gardés.
 * Pannes : identifiant refusé, destinataire refusé, fin de message refusée.
 */
import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';

export interface SimMessage {
  uid: number;
  headers: string;
  body: string;
}

export interface SimulatedMail {
  imapPort: number;
  smtpPort: number;
  user: string;
  password: string;
  /** Boîte « INBOX » : messages (en-têtes bruts CRLF, corps brut). */
  inbox: SimMessage[];
  uidValidity: number;
  imapLog: string[];
  smtpLog: string[];
  received: { from: string; to: string[]; data: string }[];
  fail: { rcpt?: string; data?: boolean };
  close(): Promise<void>;
}

function lines(sock: Socket, onLine: (l: string) => void): void {
  let buf = '';
  sock.setEncoding('latin1');
  sock.on('data', (d: string) => {
    buf += d;
    for (let i = buf.indexOf('\r\n'); i >= 0; i = buf.indexOf('\r\n')) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 2);
      onLine(l);
    }
  });
}

export async function startSimulatedMail(): Promise<SimulatedMail> {
  const state: Omit<SimulatedMail, 'imapPort' | 'smtpPort' | 'close'> = {
    user: 'alice@exemple.test',
    password: 'mot-de-passe-MESSAGERIE-simule',
    inbox: [],
    uidValidity: 7,
    imapLog: [],
    smtpLog: [],
    received: [],
    fail: {},
  };

  const imap: Server = createServer((sock) => {
    let authed = false;
    sock.write('* OK [CAPABILITY IMAP4rev1] serveur simulé prêt\r\n');
    lines(sock, (l) => {
      state.imapLog.push(l.replace(state.password, '***'));
      const m = /^(\S+) (.*)$/.exec(l);
      if (!m) return;
      const [, tag, rest] = m;
      const cmd = rest!.toUpperCase();
      const w = (s: string) => sock.write(Buffer.from(s, 'latin1'));
      if (cmd.startsWith('LOGIN ')) {
        const args = [...rest!.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((x) => x[1]!.replace(/\\(.)/g, '$1'));
        authed = args[0] === state.user && args[1] === state.password;
        return w(authed ? `${tag} OK LOGIN completed\r\n` : `${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
      }
      if (cmd === 'LOGOUT') {
        w('* BYE\r\n');
        w(`${tag} OK LOGOUT completed\r\n`);
        return void sock.end();
      }
      if (!authed) return w(`${tag} BAD not authenticated\r\n`);
      if (cmd.startsWith('EXAMINE ') || cmd.startsWith('SELECT ')) {
        if (!/"INBOX"/i.test(rest!)) return w(`${tag} NO [NONEXISTENT] Unknown Mailbox\r\n`);
        w(`* ${state.inbox.length} EXISTS\r\n* OK [UIDVALIDITY ${state.uidValidity}] UIDs valid\r\n`);
        return w(`${tag} OK [${cmd.startsWith('EXAMINE') ? 'READ-ONLY' : 'READ-WRITE'}] done\r\n`);
      }
      if (cmd === 'UID SEARCH ALL') {
        w(`* SEARCH ${state.inbox.map((x) => x.uid).join(' ')}\r\n`);
        return w(`${tag} OK SEARCH completed\r\n`);
      }
      if (cmd.startsWith('UID FETCH ')) {
        const set = rest!.split(' ')[2]!.split(',').map(Number);
        state.inbox.forEach((msg, i) => {
          if (!set.includes(msg.uid)) return;
          const head = Buffer.from(msg.headers + '\r\n', 'utf8');
          const body = Buffer.from(msg.body, 'utf8').subarray(0, 16384);
          const size = head.length + Buffer.byteLength(msg.body, 'utf8');
          sock.write(`* ${i + 1} FETCH (UID ${msg.uid} RFC822.SIZE ${size} BODY[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING)] {${head.length}}\r\n`);
          sock.write(head);
          sock.write(` BODY[TEXT]<0> {${body.length}}\r\n`);
          sock.write(body);
          sock.write(')\r\n');
        });
        return w(`${tag} OK FETCH completed\r\n`);
      }
      w(`${tag} BAD commande non prise en charge par le simulateur\r\n`);
    });
  });

  const smtp: Server = createServer((sock) => {
    let inData = false;
    let data: string[] = [];
    let from = '';
    let to: string[] = [];
    sock.write('220 smtp.simule ESMTP\r\n');
    lines(sock, (l) => {
      if (inData) {
        if (l === '.') {
          inData = false;
          if (state.fail.data) return void sock.write('554 5.7.1 message refusé\r\n');
          state.received.push({ from, to, data: Buffer.from(data.join('\r\n'), 'latin1').toString('utf8') });
          data = [];
          return void sock.write('250 2.0.0 OK file 42\r\n');
        }
        data.push(l.startsWith('..') ? l.slice(1) : l);
        return;
      }
      state.smtpLog.push(l.startsWith('AUTH PLAIN') ? 'AUTH PLAIN ***' : l);
      const u = l.toUpperCase();
      if (u.startsWith('EHLO')) return void sock.write('250-smtp.simule\r\n250-AUTH PLAIN\r\n250 8BITMIME\r\n');
      if (u.startsWith('AUTH PLAIN ')) {
        const [, user, pass] = Buffer.from(l.slice(11), 'base64').toString('utf8').split('\0');
        return void sock.write(user === state.user && pass === state.password ? '235 2.7.0 accepté\r\n' : '535 5.7.8 identification refusée\r\n');
      }
      if (u.startsWith('MAIL FROM:')) {
        from = /<([^>]*)>/.exec(l)?.[1] ?? '';
        to = [];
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
  });

  await new Promise<void>((r) => imap.listen(0, '127.0.0.1', r));
  await new Promise<void>((r) => smtp.listen(0, '127.0.0.1', r));
  const out = state as SimulatedMail;
  out.imapPort = (imap.address() as AddressInfo).port;
  out.smtpPort = (smtp.address() as AddressInfo).port;
  out.close = async () => {
    await Promise.all([new Promise<void>((r) => imap.close(() => r())), new Promise<void>((r) => smtp.close(() => r()))]);
  };
  return out;
}
