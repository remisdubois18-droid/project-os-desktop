/**
 * BAO-9, étape 1 (UC-39) — voies proposées par la boîte « Envoyer par courriel », lues **sans trace** par le vrai code
 * de l'interface (`components/send-by-mail/routes.ts`, `permissionFor` / `callIfAllowed`) contre une application backend
 * réelle, par un pont d'essai qui remet chaque appel à `app.invoke` avec le compte attendu (comme le preload ;
 * même montage que `d235-course-droits.test.ts`). Faux serveurs locaux : SMTP (`tests/helpers/simulated/mail-server.ts`)
 * et Microsoft 365 (`tests/fixtures/conn-m365/simulated-m365.ts`, lu sans le modifier). Aucun compte réel.
 *
 * Affirmé, en espace d'équipe à deux comptes :
 * - l'Administrateur se voit proposer la messagerie du projet (envoi de nature « admin », règle actuelle gardée) ;
 * - un Responsable de projet ne se la voit pas proposer, et l'ouverture de la boîte n'inscrit **aucun refus** au Journal
 *   (relecture de `history.list`, genre `access_denial`) : aucun appel « pour voir » ;
 * - le même Responsable, avec son propre compte Outlook connecté, se voit proposer Outlook (envoi de nature écriture
 *   sur son projet), toujours sans refus inscrit ;
 * - un compte Outlook d'autrui n'est jamais proposé ;
 * - relance 1 : l'accord coché par un administrateur ne sert pas à un second administrateur passé sur le poste sans
 *   fermer la boîte : l'envoi, épinglé au compte de la décision, est refusé par le **vrai** noyau (`account_changed`),
 *   rien n'arrive au serveur simulé, rien n'est tracé, aucun refus n'est inscrit ; le second doit revoir le message et
 *   cocher lui-même.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { M365Account } from '../../src/core/contracts/api/connectors';
import type { SendRoute } from '../../src/core/connectors/send-choice';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

/* Code de l'interface chargé à l'exécution (comme `d235-course-droits`) : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { client: '../../src/renderer/api/client', routes: '../../src/renderer/components/send-by-mail/routes', consent: '../../src/renderer/components/send-by-mail/consent' };
type Pin = string | null | undefined;
type What = { kind: 'smtp'; input: { id: string; to: string[]; subject: string; body: string } };
interface State {
  shown: { key: string } | null;
  consentFor: string | null;
}
interface Consent {
  inputKeyOf(account: Pin, what: What): string;
  askPreview(account: Pin, key: string, what: What): Promise<State>;
  withConsent(state: State, key: string, checked: boolean): State;
  consentOf(state: State, key: string): boolean;
  attemptSend(state: State, account: Pin, key: string, what: What): Promise<{ state: State; sent: unknown; error: { code: string; details?: unknown } | null }>;
}
let loadSendRoutes: (projectId: string) => Promise<{ account: Pin; routes: SendRoute[] }>;
let resetExpectedAccount: () => void;
let clientCall: (method: 'access.status') => Promise<unknown>;
let consent: Consent;

let current: BackendApp | null = null;
const sent: string[] = [];
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
    sent.push(method);
    return current!.invoke(method, params, options);
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

describe('BAO-9 — voies d’envoi proposées selon les droits, sans refus inscrit', () => {
  let env: TestEnv;
  let app: BackendApp;
  let mail: SimulatedMail;
  let sim: SimulatedM365;
  let projectId: string;
  let ownerId: string;
  let leadId: string;
  let secondAdminId: string;

  const select = async (accountId: string) => {
    await app.call('access.selectAccount', { accountId });
    resetExpectedAccount();
  };
  /** Refus inscrits au Journal (genre `access_denial`), relus par l'Administrateur. */
  const denials = async () => {
    const back = (await app.call('access.status')).currentAccount?.id ?? null;
    await select(ownerId);
    const list = await app.call('history.list', { kinds: ['access_denial'] });
    if (back) await select(back);
    return list.length;
  };
  /** Ce que fait la boîte à l'ouverture : les appels envoyés sont relevés. */
  const open = async () => {
    sent.length = 0;
    const { account, routes } = await loadSendRoutes(projectId);
    return { account, routes, methods: [...sent] };
  };
  async function connectOutlook(label: string): Promise<M365Account> {
    const a = await app.call('connectors.m365Create', { label, clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: false, mail: true }, authority: sim.authority, graph: sim.graph });
    const pending = await app.call('connectors.m365Connect', { id: a.id });
    expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
    for (let i = 0; i < 300; i++) {
      const now = (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!;
      if (now.state !== 'pending') return now;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('attente dépassée');
  }

  beforeAll(async () => {
    ({ resetExpectedAccount, call: clientCall } = (await import(RUNTIME.client)) as { resetExpectedAccount: typeof resetExpectedAccount; call: typeof clientCall });
    consent = (await import(RUNTIME.consent)) as Consent;
    ({ loadSendRoutes } = (await import(RUNTIME.routes)) as { loadSendRoutes: typeof loadSendRoutes });
    mail = await startSimulatedMail();
    sim = await startSimulatedM365();
    env = testEnv();
    app = env.makeApp({ modules: [...BACKEND_MODULES], secrets: new MemorySecretStore() });
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    projectId = (await app.call('projects.create', { name: 'Intranet', methodKey: 'builtin.simple' })).id;
    const box = await app.call('connectors.mailCreate', {
      projectId,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await app.call('connectors.mailSetSecret', { id: box.id, secret: mail.password });
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    leadId = (await app.call('access.createAccount', { name: 'Rémi' })).id;
    const role = await app.call('access.createRole', { name: 'Responsable de projet (essai)', fromPreset: 'responsable-projet' });
    await app.call('access.assign', { accountId: leadId, roleId: role.id, scope: { kind: 'project', projectId } });
    secondAdminId = (await app.call('access.createAccount', { name: 'Dominique' })).id;
    const admin = await app.call('access.createRole', {
      name: 'Second administrateur (essai)',
      permissions: (['read', 'write', 'admin'] as const).map((nature) => ({ grant: { kind: 'nature' as const, nature }, scope: { kind: 'workspace' as const } })),
    });
    await app.call('access.assign', { accountId: secondAdminId, roleId: admin.id, scope: { kind: 'workspace' } });
    resetExpectedAccount();
  }, 120_000);
  afterAll(async () => {
    current = null;
    env?.cleanup();
    await mail?.close();
    await sim?.close();
  });

  it('Administrateur : la messagerie du projet est proposée ; aucun refus inscrit', async () => {
    await select(ownerId);
    const d0 = await denials();
    const { routes, methods } = await open();
    expect(routes).toEqual([{ kind: 'smtp', accountId: expect.any(String), label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' }]);
    expect(methods).toContain('connectors.mailAccounts');
    expect(await denials()).toBe(d0);
  }, 60_000);

  it('Responsable de projet : la messagerie du projet n’est pas proposée, aucun appel pour voir, aucun refus inscrit', async () => {
    await select(leadId);
    const d0 = await denials();
    const { routes, methods } = await open();
    expect(routes).toEqual([]);
    expect(methods).not.toContain('connectors.mailAccounts');
    expect(methods.every((m) => m === 'access.status' || m === 'access.myPermissions' || m === 'connectors.m365Accounts')).toBe(true);
    expect(await denials()).toBe(d0);
    // Contrôle : l'aperçu appelé directement, lui, est refusé et inscrit — la boîte ne le fait donc jamais « pour voir ».
    const [box] = await app.call('connectors.mailAccounts', { projectId });
    await expect(app.call('connectors.mailPreviewSend', { id: box!.id, to: ['alice@exemple.test'], subject: 'Point', body: 'Bonjour' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await denials()).toBe(d0 + 1);
  }, 60_000);

  it('Responsable de projet avec son compte Outlook : Outlook proposé, jamais le compte d’autrui ; aucun refus inscrit', async () => {
    await select(ownerId);
    await connectOutlook('Compte de l’administrateur');
    await select(leadId);
    const mine = await connectOutlook('Compte de Rémi');
    const d0 = await denials();
    const { routes } = await open();
    expect(routes).toEqual([{ kind: 'outlook', accountId: mine.id, label: 'Mon compte Outlook — camille.essai@exemple.test' }]);
    expect(await denials()).toBe(d0);
    // L'Administrateur voit sa messagerie du projet et son propre compte Outlook, pas celui de Rémi.
    await select(ownerId);
    const owner = await open();
    expect(owner.routes.map((r) => r.kind)).toEqual(['smtp', 'outlook']);
    expect(owner.routes.some((r) => r.accountId === mine.id)).toBe(false);
  }, 60_000);

  it('relance 1 — accord de l’Administrateur, puis second administrateur sur le poste sans fermer la boîte : rien ne part avec l’accord du premier', async () => {
    await select(ownerId);
    const first = await open();
    expect(first.account).toBe(ownerId);
    const box = first.routes.find((r) => r.kind === 'smtp')!;
    const what: What = { kind: 'smtp', input: { id: box.accountId, to: ['alice@exemple.test'], subject: 'Point du jour', body: 'Bonjour,\nvoici le point.' } };
    const key = consent.inputKeyOf(first.account, what);
    const agreed = consent.withConsent(await consent.askPreview(first.account, key, what), key, true);
    expect(consent.consentOf(agreed, key)).toBe(true);
    const received0 = mail.received.length;
    const traces0 = (await app.call('connectors.mailSends', { id: box.accountId })).length;
    const d0 = await denials();

    // Le poste passe au second administrateur ; un autre écran a déjà relu le statut (le client connaît le nouveau compte).
    await app.call('access.selectAccount', { accountId: secondAdminId });
    await clientCall('access.status');
    // La boîte n'a pas encore reçu l'avis : « Envoyer » part avec le compte de la décision → refus du noyau, sans effet.
    const stale = await consent.attemptSend(agreed, first.account, key, what);
    expect(stale.sent).toBeNull();
    expect(stale.error).toMatchObject({ code: 'CONFLICT', details: { reason: 'account_changed' } });
    expect(stale.state).toEqual({ shown: null, consentFor: null });
    expect(mail.received.length).toBe(received0);

    // La boîte relit ses voies sous le second compte : la clé change, l'accord du premier ne vaut plus, aucun appel d'envoi.
    resetExpectedAccount();
    const second = await open();
    expect(second.account).toBe(secondAdminId);
    expect(second.routes.some((r) => r.kind === 'smtp' && r.accountId === box.accountId)).toBe(true);
    const key2 = consent.inputKeyOf(second.account, what);
    expect(key2).not.toBe(key);
    expect(consent.consentOf(agreed, key2)).toBe(false);
    sent.length = 0;
    expect((await consent.attemptSend(agreed, second.account, key2, what)).sent).toBeNull();
    expect(sent).toEqual([]);
    expect(mail.received.length).toBe(received0);
    expect((await app.call('connectors.mailSends', { id: box.accountId })).length).toBe(traces0);
    expect(await denials()).toBe(d0);

    // Le second revoit le message et coche lui-même : un seul message part, tracé à son nom.
    await select(secondAdminId);
    const own = consent.withConsent(await consent.askPreview(second.account, key2, what), key2, true);
    const done = await consent.attemptSend(own, second.account, key2, what);
    expect(done.error).toBeNull();
    expect(done.sent).not.toBeNull();
    expect(mail.received.length).toBe(received0 + 1);
    const traces = await app.call('connectors.mailSends', { id: box.accountId });
    expect(traces.length).toBe(traces0 + 1);
    expect(traces.filter((t) => t.outcome === 'sent' && t.by === 'Dominique').length).toBe(1);
  }, 60_000);
});
