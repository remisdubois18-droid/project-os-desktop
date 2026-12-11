/**
 * RESTES-D281, point 4 (BAO-9-D5 ; UC-39) — le panneau Microsoft 365 d'une réunion (`MicrosoftMeetingPanel`) lit `connectors.m365Accounts`
 * et `connectors.m365Sends` (domaine `import:view`) : un compte qui n'a pas ce droit ne doit voir aucun refus inscrit au Journal à
 * l'ouverture du panneau (toute lecture facultative d'un écran passe par `callIfAllowed`). Vrai backend (base temporaire), faux serveur
 * Microsoft 365 local (aucun compte réel). Le panneau est rendu pour de vrai ; `useQuery` est remplacé par un enregistreur qui rend les
 * lectures **du panneau** (ses fermetures), exécutées ensuite contre le backend : rendu statique, pas de DOM.
 * Témoin positif : un Responsable de projet avec son propre compte Microsoft 365 voit le panneau et ses envois.
 * Limite : une décision « partielle » vaut abstention (`permissions.ts` l. 7-10) ; ce panneau ne s'affiche alors pas.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiMethod, ApiParams, ApiResult } from '../../src/core/contracts/api';

interface BackendApp {
  call<M extends ApiMethod>(method: M, params?: ApiParams<M>): Promise<ApiResult<M>>;
  requireSession(): { db: { get<T>(sql: string): T | undefined } };
}
interface TestEnv { workspacesDir: string; makeApp(overrides?: unknown): BackendApp; cleanup(): void; }
interface Sim { clientId: string; tenant: string; authority: string; graph: string; approve(url: string): Promise<{ status: number }>; reset(): void; close(): Promise<void> | void; mails: unknown[] }
const backendHelper = '../helpers/backend';
const simHelper = '../fixtures/conn-m365/simulated-m365';
const secretsHelper = '../../src/backend/app/secrets';
const { testEnv } = (await import(backendHelper)) as { testEnv(): TestEnv };
const { startSimulatedM365 } = (await import(simHelper)) as { startSimulatedM365(): Promise<Sim> };
const { MemorySecretStore } = (await import(secretsHelper)) as { MemorySecretStore: new () => unknown };

let app: BackendApp;
const fetchers: Array<() => Promise<unknown>> = [];
let resolved: unknown[] | null = null;
let cursor = 0;
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string, params?: unknown) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(method, params),
}));
vi.mock('../../src/renderer/api/hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useQuery: (fetcher: () => Promise<unknown>) => {
    if (resolved === null) {
      fetchers.push(fetcher);
      return { data: undefined, error: null, loading: true, reload: () => undefined };
    }
    return { data: resolved[cursor++], error: null, loading: false, reload: () => undefined };
  },
}));
const { MicrosoftMeetingPanel } = await import('../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel');
const { loadMeetingSends } = await import('../../src/renderer/components/send-by-mail/MeetingSends');

let sim: Sim;
let env: TestEnv;
let projectId: string;
let accountIds: { admin: string; lecteur: string; responsable: string };
const denials = () => app.requireSession().db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE action = 'access.denied'")!.n;

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

beforeEach(async () => {
  sim.reset();
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Projet A', methodKey: 'builtin.simple' })).id;
  const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  const lecteur = (await app.call('access.createAccount', { name: 'Lecteur' })).id;
  const roleLecteur = await app.call('access.createRole', { name: 'Lecture du projet sans import', permissions: ['projects.get', 'items.list', 'meetings.list'].map((method) => ({ grant: { kind: 'capability' as const, method }, scope: { kind: 'project' as const, projectId } })) });
  await app.call('access.assign', { accountId: lecteur, roleId: roleLecteur.id, scope: { kind: 'project', projectId } });
  const responsable = (await app.call('access.createAccount', { name: 'Responsable' })).id;
  const roleResp = await app.call('access.createRole', { name: 'Responsable du projet', fromPreset: 'responsable-projet' });
  await app.call('access.assign', { accountId: responsable, roleId: roleResp.id, scope: { kind: 'project', projectId } });
  accountIds = { admin, lecteur, responsable };
});
afterEach(() => env.cleanup());

/** Ouvre le panneau comme l'écran : rendu, puis lectures enregistrées exécutées, puis second rendu avec leurs résultats. */
async function openPanel(): Promise<{ markup: string; reads: unknown[]; refusals: number }> {
  fetchers.length = 0;
  resolved = null;
  const ctx = { project: { project: { id: projectId }, items: [], method: { definition: { objectTypes: [] } }, moduleData: {} }, meetingId: 'reunion-1', category: null, editable: true };
  const before = denials();
  renderToStaticMarkup(createElement(MicrosoftMeetingPanel, { ctx: ctx as never }));
  const reads = await Promise.all(fetchers.map((f) => f().catch(() => undefined)));
  const refusals = denials() - before;
  resolved = reads;
  cursor = 0;
  const markup = renderToStaticMarkup(createElement(MicrosoftMeetingPanel, { ctx: ctx as never }));
  resolved = null;
  return { markup, reads, refusals };
}

describe('panneau Microsoft 365 de la réunion — lectures facultatives', () => {
  it('compte sans import:view : aucun refus inscrit au Journal à l’ouverture, panneau absent', async () => {
    await app.call('access.selectAccount', { accountId: accountIds.lecteur });
    const rights = await app.call('access.myPermissions', { projectId });
    expect(rights.capabilities.find((c) => c.method === 'connectors.m365Accounts')?.decision).not.toBe('granted');
    expect(rights.capabilities.find((c) => c.method === 'connectors.m365Sends')?.decision).not.toBe('granted');
    const out = await openPanel();
    expect(out.refusals).toBe(0);
    expect(out.markup).not.toContain('data-m365-meeting');
  });

  it('témoin positif : un Responsable de projet avec son propre compte Microsoft 365 voit le panneau et ses envois', async () => {
    await app.call('access.selectAccount', { accountId: accountIds.responsable });
    const a = await app.call('connectors.m365Create', { label: 'Compte du responsable', clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph });
    const pending = await app.call('connectors.m365Connect', { id: a.id });
    expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
    for (let i = 0; i < 200 && (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!.state === 'pending'; i++) await new Promise((r) => setTimeout(r, 10));
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-15' })).meeting.id;
    const mail = { id: a.id, projectId, meetingId, to: ['alice@exemple.test'], subject: 'Point du projet', body: 'Bonjour.' };
    const preview = await app.call('connectors.m365MailPreview', mail);
    await app.call('connectors.m365MailSend', { ...mail, fingerprint: preview.fingerprint, consent: true });
    const out = await openPanel();
    expect(out.refusals).toBe(0);
    const [accounts] = out.reads as [Array<{ mine: boolean; state: string }>];
    expect(accounts.some((x) => x.mine && x.state === 'connected')).toBe(true);
    // Mandat D-288, tranche envois : les envois de la réunion sont lus par le bloc « Envois » (lecture sans trace), plus par le panneau.
    const before = denials();
    const sends = await loadMeetingSends(projectId, meetingId);
    expect(denials() - before).toBe(0);
    expect(sends.map((s) => [s.route, s.kind, s.subject])).toEqual([['outlook', 'mail', 'Point du projet']]);
    expect(out.markup).toContain('data-m365-meeting="reunion-1"');
  });
});
