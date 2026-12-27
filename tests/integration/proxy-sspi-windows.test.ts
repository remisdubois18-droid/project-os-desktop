/**
 * D-749, D-750, vrai Windows : les jetons sont calculés par Windows, et jugés par lui de l'autre côté (`AcceptSecurityContext`), derrière un proxy
 * de l'essai. Le compte saisi est créé puis retiré, sur une machine jetable de GitHub seulement.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo, Socket } from 'node:net';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { outboundFetch } from '../../src/backend/util/outbound';
import { registerProxyLookup } from '../../src/backend/util/proxy';
import { registerProxyAccounts, registerWindowsLogin, resetProxyLogins } from '../../src/backend/util/proxy-login';
import { carriesNtlm, windowsLogins, WindowsLoginError } from '../../src/backend/util/windows-login';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedProxy, type SimulatedProxy } from '../helpers/simulated/proxy';

const MODULE = join(__dirname, '..', '..', 'node_modules', '@koromix', 'koffi-win32-x64', 'win32_x64', 'koffi.node');
const JETABLE = process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted';

/** Côté serveur de l'identification : `accept` juge un jeton, `who` rend le compte reconnu. */
function windowsJudge() {
  type Native = { load(p: string): { func(d: string): (...a: unknown[]) => number }; address(b: Uint8Array): bigint; decode(p: bigint, type: string): string };
  const native = createRequire(__filename)(MODULE) as Native;
  const lib = native.load(join(process.env.SystemRoot!, 'System32', 'secur32.dll'));
  const acquire = lib.func('int32_t __stdcall AcquireCredentialsHandleW(void *p, str16 package, uint32_t use, void *l, void *a, void *g, void *arg, void *credential, void *expiry)');
  const acceptContext = lib.func('int32_t __stdcall AcceptSecurityContext(void *credential, void *context, void *input, uint32_t request, uint32_t representation, void *newContext, void *output, void *attributes, void *expiry)');
  const query = lib.func('int32_t __stdcall QueryContextAttributesW(void *context, uint32_t attribute, void *buffer)');
  const at = (b: Uint8Array) => native.address(b);
  const desc = (data: Buffer) => {
    const buffer = Buffer.alloc(16);
    buffer.writeUInt32LE(data.length, 0);
    buffer.writeUInt32LE(2, 4);
    buffer.writeBigUInt64LE(at(data), 8);
    const d = Buffer.alloc(16);
    d.writeUInt32LE(1, 4);
    d.writeBigUInt64LE(at(buffer), 8);
    return { d, buffer };
  };
  const states = new WeakMap<Socket, { credential: Buffer; context: Buffer; started: boolean }>();
  const held: unknown[] = [];
  const seen: string[] = [];
  return {
    seen,
    accept(socket: Socket, scheme: string, token: Buffer): Buffer | boolean {
      let s = states.get(socket);
      const expiry = Buffer.alloc(8);
      if (!s) {
        s = { credential: Buffer.alloc(16), context: Buffer.alloc(16), started: false };
        states.set(socket, s);
        expect(acquire(null, scheme, 1, null, null, null, null, at(s.credential), at(expiry))).toBe(0);
      }
      const given = Buffer.from(token);
      const input = desc(given);
      const answer = Buffer.alloc(48_000);
      const output = desc(answer);
      const attributes = Buffer.alloc(4);
      const status = acceptContext(at(s.credential), s.started ? at(s.context) : null, at(input.d), 0, 0x10, at(s.context), at(output.d), at(attributes), at(expiry));
      // Gardés jusqu'à la fin de l'essai : Windows y lit et y écrit.
      held.push(given, input, answer, output, attributes, expiry, s);
      s.started = true;
      if (status === 0x90312) return Buffer.from(answer.subarray(0, output.buffer.readUInt32LE(0)));
      if (status !== 0) return false;
      const names = Buffer.alloc(8);
      expect(query(at(s.context), 1, at(names))).toBe(0);
      seen.push(native.decode(names.readBigUInt64LE(0), 'char16_t *').toString());
      return true;
    },
  };
}

describe.runIf(process.platform === 'win32')('identification par le vrai Windows', () => {
  let proxy: SimulatedProxy;
  let serveur: Server;
  let env: TestEnv;
  let app: BackendApp;
  let juge: ReturnType<typeof windowsJudge>;
  let port = 0;
  let id = '';
  beforeAll(async () => {
    expect(existsSync(MODULE)).toBe(true);
    serveur = createServer((_q, r) => r.end('bonjour'));
    await new Promise<void>((fait) => serveur.listen(0, '127.0.0.1', fait));
    port = (serveur.address() as AddressInfo).port;
  });
  afterAll(() => void serveur.close());
  beforeEach(async () => {
    resetProxyLogins();
    registerWindowsLogin(windowsLogins(MODULE));
    juge = windowsJudge();
    proxy = await startSimulatedProxy();
    proxy.known.set('service.exemple.test:80', port);
    id = `http://127.0.0.1:${proxy.port}`;
    registerProxyLookup(async () => proxy.answer);
    env = testEnv();
    app = env.makeApp({ secrets: new MemorySecretStore() });
  });
  afterEach(async () => {
    registerProxyLookup(null);
    registerProxyAccounts(null);
    registerWindowsLogin(null);
    await proxy.close();
    env.cleanup();
  });
  const demande = () => outboundFetch('http://service.exemple.test/', { redirect: 'manual' }).then((r) => r.text(), (e: Error & { cause?: { code?: string } }) => e.cause?.code ?? e.message);

  it.each(['Negotiate', 'NTLM'])('%s : compte de la session, après accord, et reconnu par Windows', async (genre) => {
    proxy.login = { asks: [genre], username: '', password: '', accept: juge.accept };
    expect(await demande()).toBe('POS_PROXY_AUTH');
    // Hors d'un domaine, Windows n'a qu'une réponse NTLM à donner : elle n'est pas partie.
    expect(proxy.proofs).toEqual([]);
    await app.call('network.proxyWindows', { id });
    expect(await demande()).toBe('bonjour');
    expect(juge.seen.at(-1)!.toLowerCase()).toMatch(new RegExp(`\\\\${userInfo().username.toLowerCase()}$`));
  });

  it.runIf(JETABLE)('compte saisi : accepté, puis refusé une seule fois quand le mot de passe est faux', async () => {
    const nom = `pos${randomBytes(4).toString('hex')}`;
    const bon = `Aa1!${randomBytes(8).toString('hex')}`;
    execFileSync('net', ['user', nom, bon, '/add', '/y'], { stdio: 'ignore' });
    try {
      proxy.login = { asks: ['NTLM'], username: '', password: '', accept: juge.accept };
      await demande();
      await expect(app.call('network.proxyPassword', { id, username: nom, password: 'faux' })).rejects.toThrow('refusé');
      expect(juge.seen).toEqual([]);
      await app.call('network.proxyPassword', { id, username: nom, password: bon });
      expect(await demande()).toBe('bonjour');
      expect(juge.seen.at(-1)!.toLowerCase()).toMatch(new RegExp(`\\\\${nom}$`));
    } finally {
      execFileSync('net', ['user', nom, '/delete'], { stdio: 'ignore' });
    }
  });

  it('cent identifications de suite, ramasse-miettes compris : chaque jeton reste valable', async () => {
    const open = windowsLogins(MODULE);
    for (let i = 0; i < 100; i++) {
      const w = open('NTLM', '127.0.0.1', null);
      const jeton = await w.step(null);
      expect(carriesNtlm(jeton)).toBe(true);
      Array.from({ length: 200 }, () => Buffer.alloc(8192));
      w.close();
      w.close();
      await expect(w.step(null)).rejects.toThrow(WindowsLoginError);
    }
  });
});
