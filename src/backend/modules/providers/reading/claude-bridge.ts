/**
 * Programme joint au fichier pour Claude (`dist/main/claude-bridge.js`, D-742). L'application Claude le lance avec son propre Node.js et lui parle par
 * l'entrée et la sortie standard, une demande par ligne. Il ne garde rien et ne connaît aucun projet : il passe chaque lecture à Project OS, sur ce
 * poste, et rend sa réponse. Il n'appelle jamais une autre adresse.
 *
 * Avant de donner le code, il demande à ce qui répond la preuve qu'il le connaît déjà (`proofOf`, `door.ts`) : le code n'est jamais remis à un autre
 * programme qui aurait pris l'adresse de Project OS.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { request } from 'node:http';
import { answered, answerWithoutData, readMessage, RPC, rpcError, type RpcMessage, type RpcReply } from '../../../../core/providers/reading/protocol';
import { isReadTool } from '../../../../core/providers/reading/tools';

const CLOSED = 'Project OS ne répond pas. Ouvrez Project OS et votre Espace de travail sur cet ordinateur, puis recommencez.';
/** Accès coupé, code renouvelé, ou autre programme à cette adresse : sans preuve, le code n'est pas donné. */
const REFUSED = 'Project OS ne reconnaît pas ce code : l’accès a été coupé ou renouvelé. Dans Project OS, rubrique « Lecture par Claude et ChatGPT », donnez un nouveau code à Claude.';
const NO_CODE = 'Le code de Project OS manque ou est incomplet. Collez-le dans les réglages de cette extension, dans Claude.';
const REPLY_MAX = 2 * 1024 * 1024;
const LINE_MAX = 256 * 1024;

const port = Number(process.env.PROJECT_OS_PORT);
const code = (process.env.PROJECT_OS_CODE ?? '').trim();
const version = process.env.PROJECT_OS_VERSION ?? '0';

function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: unknown }> {
  const text = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'POST', timeout: 60_000, headers: { Host: `127.0.0.1:${port}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'Content-Length': Buffer.byteLength(text), ...headers } }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > REPLY_MAX) req.destroy(new Error('trop long'));
        else chunks.push(c);
      });
      res.on('error', reject);
      res.on('end', () => {
        try {
          const raw = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode ?? 0, body: raw ? JSON.parse(raw) : null });
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    req.on('error', reject);
    req.end(text);
  });
}

async function isProjectOs(): Promise<boolean> {
  const nonce = randomBytes(32).toString('hex');
  const { status, body } = await post('/preuve', { nonce });
  const given = status === 200 && typeof body === 'object' && body !== null ? (body as { preuve?: unknown }).preuve : undefined;
  if (typeof given !== 'string' || !/^[0-9a-f]{64}$/.test(given)) return false;
  const key = createHash('sha256').update(code, 'utf8').digest();
  return timingSafeEqual(Buffer.from(given, 'hex'), createHmac('sha256', key).update(`project-os:${port}:${nonce}`, 'utf8').digest());
}

async function read(m: RpcMessage): Promise<RpcReply> {
  const say = (text: string) => answered(m, version, { text, isError: true });
  if (!isReadTool(m.params.name)) return rpcError(m.id, RPC.params, 'Lecture inconnue.');
  if (!Number.isInteger(port) || !/^[A-Za-z0-9_-]{43}$/.test(code)) return say(NO_CODE);
  try {
    if (!(await isProjectOs())) return say(REFUSED);
    const { status, body } = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: m.params.name, arguments: m.params.arguments ?? {} } }, { Authorization: `Bearer ${code}` });
    if (status === 401) return say(REFUSED);
    const result = typeof body === 'object' && body !== null ? (body as { result?: { content?: { text?: unknown }[]; isError?: unknown } }).result : undefined;
    const text = result?.content?.[0]?.text;
    return typeof text === 'string' ? answered(m, version, { text, isError: result?.isError === true }) : say(CLOSED);
  } catch {
    return say(CLOSED);
  }
}

const write = (reply: RpcReply) => process.stdout.write(`${JSON.stringify(reply)}\n`);

async function take(line: string): Promise<void> {
  if (!line.trim()) return;
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    write(rpcError(null, RPC.parse, 'Demande illisible.'));
    return;
  }
  const m = readMessage(raw);
  if ('refusal' in m) {
    write(m.refusal);
    return;
  }
  const reply = answerWithoutData(m.message, version);
  if (reply === 'call') write(await read(m.message));
  else if (reply !== null) write(reply);
}

let kept = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
  const lines = (kept + chunk).split('\n');
  kept = lines.pop()!;
  if (kept.length > LINE_MAX) process.exit(1);
  for (const line of lines) void take(line);
});
