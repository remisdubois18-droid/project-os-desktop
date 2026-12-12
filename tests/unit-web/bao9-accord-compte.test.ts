/**
 * BAO-9, étape 1, relance 1 (UC-39) — aperçu et accord de la boîte « Envoyer par courriel ». Vrai code de l'interface
 * (`components/send-by-mail/consent.ts`, `routes.ts`, `permissions.ts`, `api/client.ts`) contre un **pont simulé** : pas
 * de noyau ici. Espace individuel (D-313) : aucun compte à épingler. Pas de DOM dans cette suite : l'état et les gestes de
 * la boîte sont dans `consent.ts`, essayés ici directement ; le composant ne fait que les appeler (contrôle de source en fin).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { afterInput, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput } from '../../src/renderer/components/send-by-mail/consent';
import { loadSendRoutes } from '../../src/renderer/components/send-by-mail/routes';

const SOURCES = import.meta.glob('../../src/renderer/components/send-by-mail/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const source = (f: string) => SOURCES[`../../src/renderer/components/send-by-mail/${f}`]!;

/** Pont simulé : appels relevés avec le compte attendu qu'ils portent (aucun en espace individuel). */
const world = {
  calls: [] as { method: string; expected: string | null | undefined }[],
  delivered: [] as { to: string[] }[],
  /** Refus du serveur au prochain envoi. */
  refuseSend: null as { code: string; message: string } | null,
};
const ok = (data: unknown) => ({ ok: true as const, data });
const ko = (code: string, message: string, details?: unknown) => ({ ok: false as const, error: { code, message, details } });
const mailAccount = { id: 'm1', projectId: 'p1', label: 'Boîte du projet', archivedAt: null, hasSecret: true, smtp: { from: 'projet@exemple.test' } };
const previewOfInput = (p: { to: string[]; subject: string }) => ({ fingerprint: `e-${p.to.join('+')}`, message: 'Subject: x\r\n\r\ny', subject: p.subject, to: p.to, from: 'projet@exemple.test', destination: '127.0.0.1', size: 12 });

(globalThis as unknown as { window: unknown }).window = {
  projectOs: {
    platform: 'linux',
    on: () => () => undefined,
    invoke: async (method: string, params: { to: string[]; subject: string }, options?: { expectedAccountId?: string | null }) => {
      world.calls.push({ method, expected: options?.expectedAccountId });
      if (method === 'connectors.mailAccounts') return ok([mailAccount]);
      if (method === 'connectors.m365Accounts') return ok([]);
      if (method === 'connectors.mailPreviewSend') return ok(previewOfInput(params));
      if (method === 'connectors.mailSend') {
        if (world.refuseSend) return ko(world.refuseSend.code, world.refuseSend.message);
        world.delivered.push({ to: params.to });
        return ok({ id: 's1' });
      }
      return ko('NOT_FOUND', method);
    },
  },
};

const what: SendInput = { kind: 'smtp', input: { id: 'm1', to: ['alice@exemple.test'], subject: 'Point', body: 'Bonjour' } };
const methodsCalled = () => world.calls.map((c) => c.method);

beforeEach(() => {
  Object.assign(world, { calls: [], delivered: [], refuseSend: null });
});

/** La personne ouvre la boîte, voit le message exact et coche l'accord. */
async function consent() {
  const routes = await loadSendRoutes('p1');
  expect(routes.account).toBeUndefined();
  expect(routes.routes.map((r) => r.kind)).toEqual(['smtp']);
  const key = inputKeyOf(routes.account, what);
  const state = withConsent(await askPreview(routes.account, key, what), key, true);
  expect(consentOf(state, key)).toBe(true);
  return { key, state };
}

describe('espace individuel', () => {
  it('aucun compte à épingler, l’envoi suit le parcours habituel', async () => {
    const routes = await loadSendRoutes('p1');
    expect(routes.account).toBeUndefined();
    const key = inputKeyOf(routes.account, what);
    const state = withConsent(await askPreview(routes.account, key, what), key, true);
    expect((await attemptSend(state, routes.account, key, what)).sent).not.toBeNull();
    expect(world.calls.at(-1)).toMatchObject({ method: 'connectors.mailSend', expected: undefined });
    expect(world.delivered).toEqual([{ to: ['alice@exemple.test'] }]);
  });
});

describe('accord vidé à chaque changement de saisie et après un refus', () => {
  it('saisie changée puis remise à l’identique : ni aperçu ni accord ne reviennent', async () => {
    const { key, state } = await consent();
    const other = inputKeyOf(undefined, { kind: 'smtp', input: { ...what.input, to: ['alice@exemple.test', 'bruno@exemple.test'] } });
    const after = afterInput(state, other);
    expect(after).toEqual(NOTHING);
    expect(consentOf(afterInput(after, key), key)).toBe(false);
    expect(previewOf(afterInput(after, key), key)).toBeNull();
    // Même entrée : rien ne change.
    expect(afterInput(state, key)).toBe(state);
  });

  it('sans case cochée : aucun appel d’envoi', async () => {
    const routes = await loadSendRoutes('p1');
    const key = inputKeyOf(routes.account, what);
    const state = await askPreview(routes.account, key, what);
    world.calls.length = 0;
    expect((await attemptSend(state, routes.account, key, what)).sent).toBeNull();
    expect(methodsCalled()).toEqual([]);
    // La case ne se coche que devant l'aperçu de cette entrée.
    expect(withConsent(NOTHING, key, true)).toEqual(NOTHING);
  });

  it('envoi refusé par le serveur : aperçu et accord vidés, il faut revoir le message', async () => {
    const { key, state } = await consent();
    world.refuseSend = { code: 'CONFLICT', message: 'L’aperçu ne correspond plus au message.' };
    const attempt = await attemptSend(state, undefined, key, what);
    expect(attempt.error).toMatchObject({ code: 'CONFLICT', message: 'L’aperçu ne correspond plus au message.' });
    expect(attempt.sent).toBeNull();
    expect(attempt.state).toEqual(NOTHING);
    expect(world.delivered).toEqual([]);
  });
});

describe('sources : le composant ne fait qu’appeler ces gestes', () => {
  it('aperçu et envoi seulement par `callFor` au compte de la décision ; aucun `call` nu dans la boîte', () => {
    const consent = source('consent.ts');
    const methods = [...consent.matchAll(/callFor\(account, '([^']+)'/g)].map((m) => m[1]).sort();
    expect(methods).toEqual(['connectors.m365MailPreview', 'connectors.m365MailSend', 'connectors.mailPreviewSend', 'connectors.mailSend']);
    for (const f of ['consent.ts', 'SendByMail.tsx', 'routes.ts']) expect(source(f)).not.toMatch(/[^A-Za-z]call\(/);
  });
  it('le composant passe le compte des voies à la clé, à l’aperçu et à l’envoi, et écoute les avis', () => {
    const box = source('SendByMail.tsx');
    expect(box).toContain('account={routes.data?.account}');
    expect(box).toContain('inputKeyOf(props.account, what)');
    expect(box).toContain('askPreview(props.account, inputKey, what)');
    expect(box).toContain('attemptSend(state, props.account, inputKey, what)');
    expect(box).toContain("onAppEvent('data.changed', (notices) => setState((s) => afterNotices(s, notices)))");
    expect(box).toContain('useEffect(() => setState((s) => afterInput(s, inputKey)), [inputKey])');
  });
});
