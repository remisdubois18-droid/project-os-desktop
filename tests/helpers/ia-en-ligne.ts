/**
 * Poste d'essai relié à une IA simulée (aucun réseau extérieur, aucune clé réelle). `online` : la même IA vue comme « hors de
 * ce poste » (nom en `.localhost`, ramené à 127.0.0.1 par l'essai, comme `ia-anon-etape1`), donc avec le masquage.
 */
import { join } from 'node:path';
import { expect, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { DataClassKey } from '../../src/core/providers/data-classes';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from './simulated/assistant-server';
import { testEnv, type TestEnv } from './backend';

const KEY = 'sk-cle-factice-ESSAI-QXZW-0042';
const ONLINE_HOST = 'ia-en-ligne.localhost';

export interface IaStation {
  readonly server: SimulatedAssistantServer;
  /** Clé factice que l'IA simulée accepte. */
  readonly key: string;
  readonly env: TestEnv;
  readonly app: BackendApp;
  /** Nouvel espace vide ; `clock` : horloge de l'essai. */
  open(options?: { clock?: () => Date }): Promise<BackendApp>;
  close(): void;
  stop(): Promise<void>;
  /** Connexion testée, activée pour ces assistants, avec le réglage et l'accord de ces classes. */
  connect(options?: { online?: boolean; assistants?: string[]; classes?: DataClassKey[]; model?: string }): Promise<string>;
  /** Corps des demandes reçues (hors test de connexion). */
  bodies(): string[];
}

/** Message de l'utilisateur d'une demande montrée ou reçue (protocole de la connexion d'essai). */
export const messageOf = (body: string): string => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages.filter((m) => m.role === 'user').at(-1)!.content;

export async function startIaStation(reply: (text: string) => string = () => JSON.stringify({ answer: 'Réponse de test.', sources: [] })): Promise<IaStation> {
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
  const server = await startSimulatedAssistantServer({ key: KEY, reply });
  let env: TestEnv;
  let app: BackendApp;
  return {
    server,
    key: KEY,
    get env() {
      return env;
    },
    get app() {
      return app;
    },
    async open(options = {}) {
      server.requests.length = 0;
      env = testEnv();
      app = env.makeApp({ secrets: new MemorySecretStore(), ...(options.clock ? { clock: options.clock } : {}) });
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
      return app;
    },
    close: () => env?.cleanup(),
    async stop() {
      vi.unstubAllGlobals();
      await server.close();
    },
    async connect({ online = false, assistants = ['project', 'portfolio'], classes = [], model = 'modele-simule-a' } = {}) {
      const baseUrl = online ? server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`) : server.base.openai;
      let c = await app.call('providers.create', { providerId: 'openai', baseUrl, model, ...(online ? { options: { allowInsecure: true } } : {}) });
      expect(c.sendsOutside).toBe(online);
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      const t = await app.call('providers.test', { id: c.id });
      expect(t.ok, t.error ?? '').toBe(true);
      c = await app.call('providers.get', { id: c.id });
      await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
      if (classes.length) {
        await app.call('assistantSettings.setDataClasses', { classes });
        await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes, consent: true });
      }
      return c.id;
    },
    bodies: () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion')).map((r) => r.body),
  };
}

/** Texte rendu par un outil de la lecture ouverte à Claude (`assistantReading.open` d'abord). */
export async function appelLecture(app: BackendApp, name: string, args: unknown = {}): Promise<string> {
  const { code } = await app.call('assistantReading.newCode', { app: 'claude' });
  const { port } = Object.values(app.settings.get().assistantReading)[0]!;
  const r = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${code}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  return ((await r.json()) as { result: { content: { text: string }[] } }).result.content[0]!.text;
}
