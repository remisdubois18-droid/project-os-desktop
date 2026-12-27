/**
 * US-017 (ARCH-01, D-331) — partie locale dans un processus séparé : canal ordonné, chiffrement par la clé du poste,
 * miroir du processus principal, relais des capacités qui n'existent que chez lui. Les deux côtés réels
 * (`serveBackend`, `BackendClient`) sont reliés ici par un `MessageChannel` de Node, avec une vraie `BackendApp`.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import type { ApiResponse } from '../../src/core/contracts/api';
import { isPackedResponse, packResponse, unpackResponse } from '../../src/core/contracts/bridge-pack';
import type { WorkspaceInfo } from '../../src/core/contracts/entities';
import { BackendApp } from '../../src/backend/app/backend-app';
import { FileSecretStore } from '../../src/backend/app/secrets';
import type { HtmlPrinter, PrintOptions } from '../../src/backend/app/print-gate';
import { stationCipher, STATION_KEY_BYTES } from '../../src/backend/app/station-cipher';
import { declarePackaged } from '../../src/backend/app/packaged';
import { extensionHostFor, type ExtensionHost, type HostCall, type RunClock } from '../../src/backend/modules/extensions/host-port';
import { childProcessHost, registerNodeProcessHost, runNodeModule } from '../../src/backend/util/node-process';
import type { BackendInit } from '../../src/backend/process/protocol';
import { RpcClosedError, RpcPeer } from '../../src/backend/process/rpc';
import { serveBackend } from '../../src/backend/process/service';
import { BackendClient } from '../../src/main/backend-client';
import { loadStationKey, STATION_KEY_FILE } from '../../src/main/station-key';

const roots: string[] = [];
/** Appel relayé, déballé comme le fait le préchargement de l'écran. */
const invoke = async (client: BackendClient, method: string, params: unknown): Promise<ApiResponse> => unpackResponse(await client.invoke(method, params)) as ApiResponse;
const ports: MessagePort[] = [];
function tempRoot(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-us017-'));
  roots.push(r);
  return r;
}
function pair(): [RpcPeer, RpcPeer] {
  const { port1, port2 } = new MessageChannel();
  ports.push(port1, port2);
  const of = (p: MessagePort) => new RpcPeer({ post: (m) => p.postMessage(m), listen: (h) => p.on('message', h) });
  return [of(port1), of(port2)];
}
const until = async (ok: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error('délai dépassé');
    await new Promise((r) => setTimeout(r, 5));
  }
};
afterEach(() => {
  for (const p of ports.splice(0)) p.close();
});
afterAll(() => {
  registerNodeProcessHost(null);
  declarePackaged(false);
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

describe('canal ordonné entre les deux processus', () => {
  it('demande, réponse, erreur de contrat gardée, erreur ordinaire ramenée à son message', async () => {
    const [a, b] = pair();
    b.handle<{ n: number }>('double', ({ n }) => n * 2);
    b.handle('refus', () => {
      throw new PosError('CONFLICT', 'Révision obsolète.', { revision: 3 });
    });
    b.handle('panne', () => {
      throw new TypeError('x is not a function');
    });
    expect(await a.request('double', { n: 21 })).toBe(42);
    const refus = await a.request('refus').catch((e: unknown) => e);
    expect(PosError.is(refus) && refus.code === 'CONFLICT' && (refus.details as { revision: number }).revision === 3).toBe(true);
    const panne = await a.request('panne').catch((e: unknown) => e);
    expect(panne).toBeInstanceOf(Error);
    expect(PosError.is(panne)).toBe(false);
    expect((panne as Error).message).toBe('x is not a function');
    const inconnue = await a.request('inconnue').catch((e: unknown) => e);
    expect(PosError.is(inconnue) && inconnue.code === 'UNSUPPORTED').toBe(true);
  });

  it('un avis émis pendant le traitement arrive avant la réponse ; canal fermé : attente refusée', async () => {
    const [a, b] = pair();
    const seen: string[] = [];
    a.on('avis', () => seen.push('avis'));
    b.handle('travail', async () => {
      b.emit('avis');
      return 'fini';
    });
    await a.request('travail').then(() => seen.push('réponse'));
    expect(seen).toEqual(['avis', 'réponse']);
    b.handle('jamais', () => new Promise(() => undefined));
    const waiting = a.request('jamais');
    a.close('processus arrêté');
    await expect(waiting).rejects.toBeInstanceOf(RpcClosedError);
    await expect(a.request('travail')).rejects.toThrow('processus arrêté');
  });
});

describe('grande réponse emballée en texte (traversée du processus principal sans recopie champ par champ)', () => {
  const big = (extra: Record<string, unknown> = {}) => ({ ok: true as const, data: { rows: Array.from({ length: 3000 }, (_, i) => ({ i, title: `Ligne ${i}`, note: null, tags: ['a'] })), ...extra } });

  it('réponse grande et sûre : emballée, déballée à l’identique ; petite ou en échec : laissée telle quelle', () => {
    const r = big();
    const packed = packResponse(r);
    expect(isPackedResponse(packed)).toBe(true);
    expect(unpackResponse(packed)).toEqual(r);
    expect(packResponse({ ok: true, data: { a: 1 } })).toEqual({ ok: true, data: { a: 1 } });
    const fail = { ok: false as const, error: { code: 'INTERNAL' as const, message: 'x'.repeat(100_000) } };
    expect(packResponse(fail)).toBe(fail);
  });

  it('la moindre valeur que JSON altérerait laisse la réponse telle quelle (undefined, -0, octets, date, nombre non fini, case vide, objet de classe)', () => {
    for (const extra of [{ absent: undefined }, { zero: -0 }, { bytes: new Uint8Array([1, 2]) }, { buf: Buffer.from('x') }, { when: new Date(0) }, { n: Number.NaN }, { inf: Infinity }, { list: [1, undefined, 2] }, { map: new Map() }]) {
      const r = big(extra);
      expect(packResponse(r)).toBe(r);
    }
  });
});

describe('clé du poste et chiffrement des secrets', () => {
  /** Protection du système simulée (réversible, marquée) : seul `loadStationKey` s'en sert. */
  const system = (available = true) => ({
    available: () => available,
    encrypt: (plain: string) => Buffer.from(`OS:${plain}`),
    decrypt: (b: Buffer) => {
      const s = b.toString();
      if (!s.startsWith('OS:')) throw new Error('scellé par une autre session');
      return s.slice(3);
    },
  });

  it('AES-256-GCM : aller-retour, valeur altérée refusée, autre clé refusée, sans clé indisponible', () => {
    const key = new Uint8Array(STATION_KEY_BYTES).fill(7);
    const c = stationCipher(key);
    const sealed = c.encrypt('jeton secret');
    expect(sealed.toString('utf8')).not.toContain('jeton');
    expect(c.decrypt(sealed)).toBe('jeton secret');
    const tampered = Buffer.from(sealed);
    tampered[tampered.length - 1] = tampered[tampered.length - 1]! ^ 1;
    expect(() => c.decrypt(tampered)).toThrow();
    expect(() => stationCipher(new Uint8Array(STATION_KEY_BYTES).fill(8)).decrypt(sealed)).toThrow();
    expect(stationCipher(null).available()).toBe(false);
    expect(() => stationCipher(new Uint8Array(16))).toThrow();
  });

  it('le coffre du système chiffre ses secrets par la clé du poste', () => {
    const dir = tempRoot();
    const store = new FileSecretStore(join(dir, 'secrets.json'), stationCipher(new Uint8Array(STATION_KEY_BYTES).fill(3)));
    store.set('ai/anthropic', 'sk-ant-essai');
    expect(readFileSync(join(dir, 'secrets.json'), 'utf8')).not.toContain('sk-ant-essai');
    expect(new FileSecretStore(join(dir, 'secrets.json'), stationCipher(new Uint8Array(STATION_KEY_BYTES).fill(3))).get('ai/anthropic')).toBe('sk-ant-essai');
  });

  it('clé créée une fois, scellée, relue à l’identique ; ouverture refusée : aucune clé, rien remplacé ; contenu abîmé : mis de côté (jamais effacé), nouvelle clé', () => {
    const dir = tempRoot();
    const first = loadStationKey(dir, system());
    expect(first.key?.length).toBe(STATION_KEY_BYTES);
    const sealed = readFileSync(join(dir, STATION_KEY_FILE));
    expect(sealed.toString().startsWith('OS:')).toBe(true);
    expect(Buffer.from(loadStationKey(dir, system()).key!).equals(Buffer.from(first.key!))).toBe(true);
    // Trousseau pas encore déverrouillé, invite refusée : échec peut-être passager, la clé n'est jamais remplacée.
    const refused = loadStationKey(dir, { ...system(), decrypt: () => { throw new Error('trousseau verrouillé'); } });
    expect(refused.key).toBeNull();
    expect(refused.warning).toMatch(/Rien n'a été remplacé/);
    expect(readFileSync(join(dir, STATION_KEY_FILE)).equals(sealed)).toBe(true);
    expect(Buffer.from(loadStationKey(dir, system()).key!).equals(Buffer.from(first.key!))).toBe(true);
    // Ouverte mais abîmée : mise de côté, nouvelle clé.
    writeFileSync(join(dir, STATION_KEY_FILE), 'OS:AAAA');
    const again = loadStationKey(dir, system(), () => new Date('2026-12-14T10:00:00Z'));
    expect(again.warning).toMatch(/mise de côté/);
    expect(Buffer.from(again.key!).equals(Buffer.from(first.key!))).toBe(false);
    expect(readdirSync(dir).some((f) => f.startsWith(`${STATION_KEY_FILE}.illisible-`))).toBe(true);
  });

  it('protection du système indisponible : aucune clé, aucun fichier', () => {
    const dir = tempRoot();
    expect(loadStationKey(dir, system(false))).toEqual({ key: null, warning: null });
    expect(existsSync(join(dir, STATION_KEY_FILE))).toBe(false);
  });
});

describe('partie locale servie à part, vue du processus principal', () => {
  function setup(extensionHost?: ExtensionHost) {
    const root = tempRoot();
    const [mainSide, backendSide] = pair();
    let built: BackendApp | null = null;
    let printer: HtmlPrinter | null = null;
    let printed: string | null = null;
    let exited = false;
    const parentAlive = { value: true };
    const chosen: unknown[] = [];
    const service = serveBackend(backendSide, {
      build: (init, deps) => {
        printer = deps.printer;
        built = new BackendApp({ ...init, vault: deps.vault, printer: deps.printer, keyCipher: deps.keyCipher });
        return built;
      },
      exit: () => void (exited = true),
      alive: () => parentAlive.value,
      watchMs: 10,
    });
    const hostHandlers: Record<string, (p: unknown) => unknown> = {
      'shell.chooseFile': (p: unknown) => {
        chosen.push(p);
        return '/chemin/choisi.txt';
      },
    };
    const client = new BackendClient(mainSide, {
      hostHandlers,
      printer: {
        htmlToPdf: async (html) => {
          printed = html;
          return new Uint8Array([0x25, 0x50, 0x44, 0x46]);
        },
      },
      extensionHost: extensionHost ?? { status: () => ({ available: false, platform: 'linux', mechanism: null, reason: 'essai' }), run: async () => ({ outcome: 'failed', message: 'essai', isolation: null }), stop: () => false, dispose: () => undefined },
      nodeHost: childProcessHost,
    });
    const init: Omit<BackendInit, 'hostMethods'> = {
      settingsDir: join(root, 'settings'),
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      appBuild: { commit: 'abc123456', dirty: false, builtAt: '2026-12-16T18:00:00Z' },
      platform: process.platform,
      desktop: true,
      defaultWorkspacesDir: join(root, 'workspaces'),
      defaultUserName: 'Testeur',
      packaged: false,
      sqliteBinding: null,
      windowsLogin: null,
      techLogDir: null,
      stationKey: new Uint8Array(STATION_KEY_BYTES).fill(9),
      noKeyring: false,
      rememberWithoutProtection: false,
      storageWarnings: [],
      extensionStatus: { available: false, platform: 'linux', mechanism: null, reason: 'essai' },
      parentPid: null,
      testRequire: null,
    };
    return { root, parentAlive, hostHandlers, client, service, init, built: () => built!, printer: () => printer!, printed: () => printed, exited: () => exited, chosen, start: () => client.start({ ...init, parentPid: process.pid }, ['shell.chooseFile']) };
  }

  it('appels relayés ; espace créé : miroir à jour avant la réponse ; réglage écrit par le principal enregistré par la partie locale', async () => {
    const s = setup();
    await s.start();
    expect(s.client.settings.get().lastWorkspace).toBeNull();
    const info = await invoke(s.client, 'app.info', undefined);
    expect(info.ok && (info.data as { name: string }).name).toBe('Project OS');
    // OPS-N01 : la construction lue par le principal est rendue par la partie locale.
    expect(info.ok && (info.data as { build: unknown }).build).toEqual({ commit: 'abc123456', dirty: false, builtAt: '2026-12-16T18:00:00Z' });
    let seenAtEvent: WorkspaceInfo | null = null;
    s.client.onWorkspaceChanged(() => void (seenAtEvent = s.client.currentInfo));
    const dir = join(s.root, 'workspaces', 'Essai');
    const created = await invoke(s.client, 'workspace.create', { directory: dir, name: 'Essai', password: 'mot-de-passe-solide-1' });
    expect(created.ok).toBe(true);
    // Miroir à jour au moment de la réponse (et déjà à l'avis) : le principal sait l'espace ouvert sans attendre.
    expect(s.client.currentInfo?.directory).toBe(dir);
    expect(seenAtEvent).not.toBeNull();
    expect(s.client.settings.get().lastWorkspace).toBe(dir);
    // Réglage du poste écrit par le principal (rappels) : aussitôt visible ici, puis enregistré par la partie locale.
    s.client.settings.update((d) => void (d.reminderDays = { ...d.reminderDays, [s.client.currentInfo!.id]: '2026-12-14' }));
    expect(s.client.settings.get().reminderDays[s.client.currentInfo!.id]).toBe('2026-12-14');
    await until(() => JSON.parse(readFileSync(join(s.root, 'settings', 'settings.json'), 'utf8')).reminderDays?.[s.client.currentInfo!.id] === '2026-12-14');
    expect(s.built().settings.get().reminderDays[s.client.currentInfo!.id]).toBe('2026-12-14');
    await s.client.shutdown();
    expect(s.built().currentSession).toBeNull();
  });

  it('réglage écrit par une méthode du principal et refusé par la partie locale : l’écran reçoit l’erreur, le miroir reprend la valeur enregistrée', async () => {
    const s = setup();
    s.hostHandlers['shell.chooseFile'] = () => {
      s.client.settings.update((d) => void ((d as unknown as { desktopReminders: string }).desktopReminders = 'oui'));
      return 'ok';
    };
    await s.start();
    const before = s.client.settings.get().desktopReminders;
    const r = await invoke(s.client, 'shell.chooseFile', { title: 'x' });
    expect(r.ok).toBe(false);
    await until(() => s.client.settings.get().desktopReminders === before);
    expect(s.built().settings.get().desktopReminders).toBe(before);
  });

  it('méthode servie par le principal : appelée par la partie locale comme les autres, rendue par le principal', async () => {
    const s = setup();
    await s.start();
    const r = await invoke(s.client, 'shell.chooseFile', { title: 'Choisir' });
    expect(r).toEqual({ ok: true, data: '/chemin/choisi.txt' });
    expect(s.chosen).toEqual([{ title: 'Choisir' }]);
    // Appel interne d'un module (courtier des extensions) : même chemin.
    expect(await s.built().call('shell.chooseFile', { title: 'Interne' })).toBe('/chemin/choisi.txt');
  });

  it('micro armé par la partie locale : le principal le sait (permissions décidées chez lui), désarmé : aussi', async () => {
    const s = setup();
    await s.start();
    s.built().microphone.armMicrophone('capture-1', 60_000);
    await until(() => s.client.microphone.isMicrophoneArmed());
    expect(s.client.microphone.allows('media', ['audio'])).toBe(true);
    expect(s.client.microphone.allows('media', ['video'])).toBe(false);
    s.built().microphone.disarmMicrophone('capture-1');
    await until(() => !s.client.microphone.isMicrophoneArmed());
  });

  it('impression et processus Node séparés : demandés par la partie locale, faits par le principal, sorties relayées dans l’ordre', async () => {
    const s = setup();
    await s.start();
    const pdf = await s.printer().htmlToPdf('<html><body>Note</body></html>', {} as PrintOptions);
    expect([...pdf]).toEqual([0x25, 0x50, 0x44, 0x46]);
    expect(s.printed()).toBe('<html><body>Note</body></html>');
    const script = join(s.root, 'enfant.cjs');
    writeFileSync(script, "for (let i = 0; i < 200; i++) process.stdout.write(`ligne ${i}\\n`); process.stderr.write('fin'); process.exitCode = 3;");
    const r = await runNodeModule({ modulePath: script, args: [], env: { PATH: process.env.PATH ?? '' }, serviceName: 'essai', timeoutMs: 20_000, maxStdoutBytes: 1_000_000, maxStderrBytes: 1000 });
    expect(r.code).toBe(3);
    expect(r.stdout.split('\n').filter(Boolean)).toHaveLength(200);
    expect(r.stdout.endsWith('ligne 199\n')).toBe(true);
    expect(r.stderr).toBe('fin');
  });

  it('extension à code : exécutée par l’hôte du principal, chaque appel revient au courtier d’ici, la pause du décompte repart là-bas', async () => {
    const events: string[] = [];
    const host: ExtensionHost = {
      status: () => ({ available: true, platform: 'linux', mechanism: 'essai', reason: null }) as never,
      run: async (request, broker) => {
        const clock: RunClock = {
          pause: () => {
            events.push('pause');
            return () => events.push('reprise');
          },
        };
        const reply = await broker({ token: request.token, seq: 1, capability: 'data.read', params: { q: 1 } } as HostCall, clock);
        events.push(`réponse:${JSON.stringify(reply)}`);
        return { outcome: 'completed', message: 'ok', result: 42, isolation: null };
      },
      stop: (runId) => {
        events.push(`arrêt:${runId}`);
        return true;
      },
      dispose: () => undefined,
    };
    const s = setup(host);
    await s.start();
    const proxy = extensionHostFor(s.built())!;
    const outcome = await proxy.run({ runId: 'r1', token: 't', extensionId: 'x', version: '1.0.0', code: '', input: null, limits: {} as never }, async (call, clock) => {
      const resume = clock.pause();
      resume();
      return { ok: true, data: { capability: call.capability } };
    });
    expect(outcome).toMatchObject({ outcome: 'completed', result: 42 });
    expect(events).toEqual(['pause', 'reprise', 'réponse:{"ok":true,"data":{"capability":"data.read"}}']);
    proxy.stop('r1', 'arrêt demandé');
    await until(() => events.includes('arrêt:r1'));
  });

  it('fin de session du système : espace fermé, puis le processus s’arrête', async () => {
    const s = setup();
    await s.start();
    await invoke(s.client, 'workspace.create', { directory: join(s.root, 'workspaces', 'Fin'), name: 'Fin', password: 'mot-de-passe-solide-1' });
    s.client.dispose();
    await until(() => s.exited());
    expect(s.built().currentSession).toBeNull();
  });

  it('processus principal disparu sans prévenir : espace fermé (verrou libéré), puis arrêt', async () => {
    const s = setup();
    await s.start();
    await invoke(s.client, 'workspace.create', { directory: join(s.root, 'workspaces', 'Orphelin'), name: 'Orphelin', password: 'mot-de-passe-solide-1' });
    expect(s.built().currentSession).not.toBeNull();
    s.parentAlive.value = false;
    await until(() => s.exited());
    expect(s.built().currentSession).toBeNull();
  });

  it('partie locale arrêtée : l’appel de l’écran reçoit une erreur dite, jamais une attente sans fin', async () => {
    const s = setup();
    await s.start();
    (s.client as unknown as { peer: RpcPeer }).peer.close('arrêt');
    const r = await invoke(s.client, 'app.info', undefined);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.message).toMatch(/s’est arrêtée/);
  });
});
