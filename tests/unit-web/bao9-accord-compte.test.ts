/**
 * BAO-9, étape 1, relance 1 (UC-39) — l'accord d'un compte ne sert jamais à un autre. Vrai code de l'interface
 * (`components/send-by-mail/consent.ts`, `routes.ts`, `permissions.ts`, `api/client.ts`) contre un **pont simulé** : pas
 * de noyau ici. La garde « compte attendu » du pont est une imitation de celle du noyau (D-116) ; la vraie est essayée
 * dans `tests/integration/bao9-voies-droits.test.ts`. Pas de DOM dans cette suite : l'état et les gestes de la boîte
 * sont dans `consent.ts`, essayés ici directement ; le composant ne fait que les appeler (contrôle de source en fin).
 *
 * Défaut relu (relecture adverse) : en équipe, A coche l'accord, on passe au compte B sans fermer la boîte, B clique
 * « Envoyer » : le message partait sous B avec l'accord de A.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { call, resetExpectedAccount } from '../../src/renderer/api/client';
import { afterInput, afterNotices, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput } from '../../src/renderer/components/send-by-mail/consent';
import { loadSendRoutes } from '../../src/renderer/components/send-by-mail/routes';

const SOURCES = import.meta.glob('../../src/renderer/components/send-by-mail/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const source = (f: string) => SOURCES[`../../src/renderer/components/send-by-mail/${f}`]!;

type Decision = 'granted' | 'partial' | 'denied';
const SEND_METHODS = ['connectors.mailPreviewSend', 'connectors.mailSend', 'connectors.mailAccounts', 'connectors.m365MailPreview', 'connectors.m365MailSend', 'connectors.m365Accounts'];

/** Pont simulé : compte courant du poste, droits par compte, appels relevés avec leur compte attendu. */
const world = {
  team: true,
  current: 'A' as string,
  rights: {} as Record<string, Record<string, Decision>>,
  calls: [] as { method: string; expected: string | null | undefined; under: string }[],
  delivered: [] as { under: string; to: string[] }[],
  /** Refus du serveur au prochain envoi (hors garde de compte). */
  refuseSend: null as { code: string; message: string } | null,
  /** Change le compte du poste juste avant le n-ième appel (course pendant une lecture). */
  switchAt: null as { call: number; to: string } | null,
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
      if (world.switchAt && world.calls.length + 1 === world.switchAt.call) world.current = world.switchAt.to;
      const expected = options?.expectedAccountId;
      world.calls.push({ method, expected, under: world.current });
      if (method === 'access.status') return ok({ team: world.team, currentAccount: { id: world.current } });
      if (method === 'access.myPermissions') {
        const mine = world.rights[world.current] ?? {};
        return ok({ account: { id: world.current }, capabilities: SEND_METHODS.map((m) => ({ method: m, decision: mine[m] ?? 'denied' })) });
      }
      // Imitation de la garde du noyau (D-116) : compte attendu ≠ compte du poste → refus sans rien faire.
      if (world.team && expected !== undefined && expected !== world.current) return ko('CONFLICT', 'Le compte de ce poste a changé.', { reason: 'account_changed' });
      if ((world.rights[world.current]?.[method] ?? 'denied') !== 'granted') return ko('FORBIDDEN', 'Refusé.');
      if (method === 'connectors.mailAccounts') return ok([mailAccount]);
      if (method === 'connectors.m365Accounts') return ok([]);
      if (method === 'connectors.mailPreviewSend') return ok(previewOfInput(params));
      if (method === 'connectors.mailSend') {
        if (world.refuseSend) return ko(world.refuseSend.code, world.refuseSend.message);
        world.delivered.push({ under: world.current, to: params.to });
        return ok({ id: 's1' });
      }
      return ko('NOT_FOUND', method);
    },
  },
};

const allGranted = (): Record<string, Decision> => Object.fromEntries(SEND_METHODS.map((m) => [m, 'granted' as const]));
const what: SendInput = { kind: 'smtp', input: { id: 'm1', to: ['alice@exemple.test'], subject: 'Point', body: 'Bonjour' } };
const methodsCalled = () => world.calls.map((c) => c.method);

beforeEach(() => {
  Object.assign(world, { team: true, current: 'A', rights: { A: allGranted(), B: allGranted() }, calls: [], delivered: [], refuseSend: null, switchAt: null });
  resetExpectedAccount();
});

/** A ouvre la boîte, voit le message exact et coche l'accord. */
async function consentOfA() {
  const routes = await loadSendRoutes('p1');
  expect(routes.account).toBe('A');
  expect(routes.routes.map((r) => r.kind)).toEqual(['smtp']);
  const key = inputKeyOf(routes.account, what);
  const state = withConsent(await askPreview(routes.account, key, what), key, true);
  expect(consentOf(state, key)).toBe(true);
  return { key, state };
}

describe('accord d’un compte, puis changement de compte sans fermer la boîte', () => {
  it('l’avis de changement de compte vide l’aperçu et l’accord', async () => {
    const { state } = await consentOfA();
    expect(afterNotices(state, [{ action: 'access.account_selected', entityKind: 'access_account' }])).toEqual(NOTHING);
    expect(afterNotices(state, [{ action: 'access.role_updated', entityKind: 'access_role' }])).toEqual(NOTHING);
    // Refus `account_changed` vu par le client : il relance les écrans avec cet avis.
    expect(afterNotices(state, [{ action: 'access.account_changed', entityKind: 'access_account' }])).toEqual(NOTHING);
    // Un avis sans rapport ne vide rien.
    expect(afterNotices(state, [{ action: 'actions.updated', entityKind: 'action' }])).toBe(state);
  });

  it('le compte courant est dans la clé : l’accord de A ne vaut pas pour B, « Envoyer » de B n’appelle rien', async () => {
    const { key, state } = await consentOfA();
    world.current = 'B';
    const routesB = await loadSendRoutes('p1');
    expect(routesB.account).toBe('B');
    const keyB = inputKeyOf(routesB.account, what);
    expect(keyB).not.toBe(key);
    // Même si l'état n'avait pas été vidé par l'avis : ni aperçu ni accord pour B.
    expect(previewOf(state, keyB)).toBeNull();
    expect(consentOf(state, keyB)).toBe(false);
    world.calls.length = 0;
    const attempt = await attemptSend(state, routesB.account, keyB, what);
    expect(attempt.sent).toBeNull();
    expect(methodsCalled()).toEqual([]);
    expect(world.delivered).toEqual([]);
    // B doit revoir le message et cocher lui-même : alors seulement le message part, sous B, épinglé à B.
    const mine = withConsent(await askPreview(routesB.account, keyB, what), keyB, true);
    expect((await attemptSend(mine, routesB.account, keyB, what)).sent).not.toBeNull();
    expect(world.delivered).toEqual([{ under: 'B', to: ['alice@exemple.test'] }]);
    expect(world.calls.at(-1)).toEqual({ method: 'connectors.mailSend', expected: 'B', under: 'B' });
  });

  it('avis pas encore reçu (boîte encore sous A) : l’envoi part épinglé au compte de la décision, le poste est sous B → refusé, rien ne part, accord vidé', async () => {
    const { key, state } = await consentOfA();
    world.current = 'B';
    // Un autre écran a déjà relu le statut : le client a appris B. Un appel non épinglé partirait sous B.
    await call('access.status');
    world.calls.length = 0;
    const attempt = await attemptSend(state, 'A', key, what);
    expect(world.calls).toEqual([{ method: 'connectors.mailSend', expected: 'A', under: 'B' }]);
    expect(world.delivered).toEqual([]);
    expect(attempt.sent).toBeNull();
    expect(attempt.error).toMatchObject({ code: 'CONFLICT' });
    expect(attempt.state).toEqual(NOTHING);
  });

  it('l’aperçu aussi part épinglé au compte de la décision', async () => {
    const routes = await loadSendRoutes('p1');
    world.current = 'B';
    await call('access.status');
    world.calls.length = 0;
    await expect(askPreview(routes.account, inputKeyOf(routes.account, what), what)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(world.calls).toEqual([{ method: 'connectors.mailPreviewSend', expected: 'A', under: 'B' }]);
  });

  it('hors équipe : aucun compte à épingler, l’envoi suit le parcours habituel', async () => {
    world.team = false;
    const routes = await loadSendRoutes('p1');
    expect(routes.account).toBeUndefined();
    const key = inputKeyOf(routes.account, what);
    const state = withConsent(await askPreview(routes.account, key, what), key, true);
    expect((await attemptSend(state, routes.account, key, what)).sent).not.toBeNull();
    expect(world.calls.at(-1)).toMatchObject({ method: 'connectors.mailSend', expected: undefined });
    // La clé distingue « hors équipe », « aucun compte choisi » et un compte nommé.
    expect(new Set([inputKeyOf(undefined, what), inputKeyOf(null, what), inputKeyOf('A', what)]).size).toBe(3);
  });
});

describe('accord vidé à chaque changement de saisie et après un refus', () => {
  it('saisie changée puis remise à l’identique : ni aperçu ni accord ne reviennent', async () => {
    const { key, state } = await consentOfA();
    const other = inputKeyOf('A', { kind: 'smtp', input: { ...what.input, to: ['alice@exemple.test', 'bruno@exemple.test'] } });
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
    const { key, state } = await consentOfA();
    world.refuseSend = { code: 'CONFLICT', message: 'L’aperçu ne correspond plus au message.' };
    const attempt = await attemptSend(state, 'A', key, what);
    expect(attempt.error).toMatchObject({ code: 'CONFLICT', message: 'L’aperçu ne correspond plus au message.' });
    expect(attempt.sent).toBeNull();
    expect(attempt.state).toEqual(NOTHING);
    expect(world.delivered).toEqual([]);
  });
});

describe('décision « partielle » = voie non proposée ; compte changé pendant la lecture = aucune voie', () => {
  it.each(['connectors.mailPreviewSend', 'connectors.mailSend'])('messagerie du projet : %s « partielle » → voie non proposée, comptes non lus', async (method) => {
    world.rights.A = { ...allGranted(), [method]: 'partial' };
    const routes = await loadSendRoutes('p1');
    expect(routes.routes).toEqual([]);
    expect(methodsCalled().every((m) => m === 'access.status' || m === 'access.myPermissions' || m === 'connectors.m365Accounts')).toBe(true);
    expect(methodsCalled()).not.toContain('connectors.mailAccounts');
  });

  it.each(['connectors.m365MailPreview', 'connectors.m365MailSend'])('Outlook : %s « partielle » → comptes Outlook non lus', async (method) => {
    world.rights.A = { ...allGranted(), [method]: 'partial' };
    const routes = await loadSendRoutes('p1');
    expect(routes.routes.map((r) => r.kind)).toEqual(['smtp']);
    expect(methodsCalled()).not.toContain('connectors.m365Accounts');
  });

  it('lecture des comptes « partielle » : la voie n’est pas proposée', async () => {
    world.rights.A = { ...allGranted(), 'connectors.mailAccounts': 'partial' };
    expect((await loadSendRoutes('p1')).routes).toEqual([]);
    expect(methodsCalled()).not.toContain('connectors.mailAccounts');
  });

  it('le compte du poste change pendant la lecture des voies : aucune voie proposée', async () => {
    world.switchAt = { call: 3, to: 'B' };
    const routes = await loadSendRoutes('p1');
    expect(routes.account).toBe('A');
    expect(routes.routes).toEqual([]);
    expect(world.calls.filter((c) => c.method.startsWith('connectors.'))).toEqual([]);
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
