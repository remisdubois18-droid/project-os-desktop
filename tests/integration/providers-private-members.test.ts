/**
 * Membres privés ECMAScript de `ProviderService` (tranche T3, décision de session [C] ; fiche `assistants-projet-admin`,
 * §2.2.1, règle « Interdit », dont la garantie de structure relève de T3). Le registre de la session rend l'instance
 * du service à qui a la session ; un membre `private` de TypeScript reste lisible par crochets, par `Object.values`,
 * par `for…in` ou après une conversion de type. Après T3, le coffre (`#secrets`) et les membres qui lisent la clé
 * (`#stored`, `#keyOf`, `#secretFor`, `#scrub`) ou rendent des requêtes non masquées (`#prepare`) ne sont atteints par
 * aucune de ces voies. Limite écrite : `runLedger().chatRequest` rend `spec`, clé comprise, par construction (consigne
 * du §2.2.1) ; ce n'est pas l'objet de cet essai.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ProviderService } from '../../src/backend/modules/providers/service';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-T3-membres-prives-QXZW-5521';
/** Noms des membres qui donnent le coffre, la clé, une fonction qui la lit, ou des requêtes non masquées. */
const HIDDEN = ['secrets', 'stored', 'keyOf', 'hasKey', 'secretFor', 'scrub', 'prepare'] as const;

let env: TestEnv;
afterEach(() => env?.cleanup());

/** Valeurs atteignables depuis une valeur en un pas (propriétés propres, énumérables ou non, et prototype). */
function oneStep(v: object): unknown[] {
  const out: unknown[] = [];
  for (const k of Reflect.ownKeys(v)) {
    const d = Object.getOwnPropertyDescriptor(v, k);
    if (d && 'value' in d) out.push(d.value);
  }
  return out;
}

describe('ProviderService : coffre et clé hors de portée de l’instance', () => {
  it('Object.values, crochets, for…in, Reflect.ownKeys, prototype : ni le coffre, ni la clé, ni une fonction qui la lit', async () => {
    env = testEnv();
    const vault = new MemorySecretStore();
    const app = env.makeApp({ secrets: vault });
    const server = await startSimulatedAssistantServer({ key: KEY });
    try {
      await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
      const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
      let c = await app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai, model: 'modele-simule-a' });
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
      const svc = app.requireSession().service<ProviderService>('providers', () => {
        throw new Error('Service des fournisseurs pas encore créé.');
      });
      expect(svc).toBeInstanceOf(ProviderService);
      const loose = svc as unknown as Record<string, unknown>;
      // Accès par crochets (TypeScript les admet pour un membre `private`) : rien.
      for (const name of HIDDEN) {
        expect(loose[name], name).toBeUndefined();
        expect(Reflect.get(svc, name), name).toBeUndefined();
        expect(name in svc, name).toBe(false);
      }
      // `for…in` et `Object.keys` : aucun de ces noms.
      const forIn: string[] = [];
      for (const k in svc) forIn.push(k);
      for (const name of HIDDEN) expect(forIn, name).not.toContain(name);
      // Propriétés propres et du prototype (énumérables ou non) : aucun de ces noms.
      const names = [...Reflect.ownKeys(svc), ...Reflect.ownKeys(Object.getPrototypeOf(svc) as object)].map(String);
      for (const name of HIDDEN) expect(names, name).not.toContain(name);
      // `Object.values` et toutes les propriétés propres : jamais le coffre ni la clé en clair.
      const values = [...Object.values(svc), ...oneStep(svc)];
      expect(values).not.toContain(vault);
      for (const v of values) {
        if (typeof v === 'string') expect(v).not.toContain(KEY);
        if (v && typeof v === 'object') {
          expect(v).not.toBeInstanceOf(MemorySecretStore);
          for (const w of oneStep(v)) expect(w).not.toBe(vault);
        }
      }
      // Témoin : le coffre détient bien la clé (liée à l'adresse), seul le service y accède.
      expect(vault.get(`providers/${c.id}`)).toContain(KEY);
      // Méthodes publiques encore présentes (non-régression du câblage).
      for (const name of ['catalog', 'list', 'get', 'enable', 'preview', 'run', 'runLedger', 'transcribe']) expect(typeof loose[name], name).toBe('function');
      // Les méthodes publiques ne rendent pas la clé.
      expect(JSON.stringify(svc.get(c.id))).not.toContain(KEY);
      expect(JSON.stringify(svc.list())).not.toContain(KEY);
    } finally {
      await server.close();
    }
  });
});
