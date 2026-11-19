/**
 * BAO-11, étape 3 — décisions et réunions par le vrai client de l'interface contre une application réelle (pont d'essai) :
 * lier une décision à une réunion du projet (`links.create`, genre `decided_in`), délier (`links.delete`), refus d'une
 * réunion d'un autre projet (règle existante des liens), Journal : l'événement de lien existant (« décision prise en
 * réunion »). Lecture des liens par `callIfAllowed` ; droits d'écrire lus sans trace (aucun refus inscrit).
 * Limite écrite : le serveur ne contrôle pas que la cible est une réunion (`links.ts`) ; seul l'écran le restreint.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findPreset } from '../../src/core/access/presets';
import { computeDecisions, resolveRaidConfig } from '../../src/core/raid';
import { raidMethod } from '../fixtures/raid/projet';
import { testEnv, type TestEnv } from '../helpers/backend';

const RUNTIME = { client: '../../src/renderer/api/client', data: '../../src/renderer/features/raid/raid-data' };
type Data = {
  loadDecisionLinks(projectId: string): Promise<Link[] | null>;
  linkMeeting(projectId: string, decisionId: string, meetingId: string): Promise<Link>;
  unlinkMeeting(linkId: string): Promise<void>;
  canWrite(method: string, projectId: string): Promise<boolean>;
};
let data: Data;
let resetExpectedAccount: () => void;
let current: BackendApp | null = null;
const sent: string[] = [];
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = {
  projectOs: {
    platform: process.platform,
    invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
      sent.push(method);
      return current!.invoke(method, params, options);
    },
    on: () => () => undefined,
  } as unknown as ProjectOsBridge,
};
const WS = { kind: 'workspace' } as const;

describe('décisions : réunion liée', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  const accounts: Record<string, string> = {};
  let projectId: string;
  let otherProjectId: string;
  let def: MethodDefinition;
  let decisionId: string;
  let meetingId: string;
  let foreignMeetingId: string;
  const denials = () => app.requireSession().db.all<{ seq: number }>(`SELECT seq FROM events WHERE action = 'access.denied'`).length;

  beforeAll(async () => {
    ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
    data = (await import(RUNTIME.data)) as unknown as Data;
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.raid', name: 'RAID' });
    def = { ...raidMethod({ decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] }), key: draft.key, version: draft.version, name: 'RAID' } as MethodDefinition;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    projectId = (await app.call('projects.create', { name: 'Projet fictif', methodKey: draft.key })).id;
    otherProjectId = (await app.call('projects.create', { name: 'Autre projet', methodKey: draft.key })).id;
    decisionId = (await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choix du fournisseur' })).id;
    meetingId = (await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Comité', fields: { date_reunion: '2026-11-27' } })).id;
    foreignMeetingId = (await app.call('items.create', { projectId: otherProjectId, typeKey: 'reunion', title: 'Comité ailleurs', fields: { date_reunion: '2026-11-27' } })).id;
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const noLinks = (key: string): AccessPermission[] => findPreset(key)!.permissions.filter((p) => !(p.grant.kind === 'group' && p.grant.group === 'links'));
    for (const [name, perms] of [
      ['Observateur', findPreset('observateur')!.permissions],
      ['Lecteur sans liens', noLinks('observateur')],
      ['Contributeur', findPreset('contributeur')!.permissions],
    ] as const) {
      await app.call('access.selectAccount', { accountId: ownerId });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: [...perms] });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      accounts[name] = acc.id;
    }
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });
  beforeEach(async () => {
    sent.length = 0;
    resetExpectedAccount();
    await app.call('access.selectAccount', { accountId: ownerId });
  });

  it('lier puis délier ; Journal : événement de lien « décision prise en réunion »', async () => {
    expect(await data.canWrite('links.create', projectId)).toBe(true);
    const link = await data.linkMeeting(projectId, decisionId, meetingId);
    expect(link).toMatchObject({ fromId: decisionId, toId: meetingId, kind: 'decided_in' });
    const links = await data.loadDecisionLinks(projectId);
    const items = await app.call('items.list', { projectId });
    const d = computeDecisions(def, resolveRaidConfig(def).config, items, links);
    expect(d.rows[0]).toMatchObject({ ref: 'D-1', missingReason: true, meetings: [{ linkId: link.id, ref: 'R-1', title: 'Comité', date: '2026-11-27', known: true }] });
    const audit = await app.call('backup.auditQuery', { text: 'décision prise en réunion' });
    expect(audit.events.map((e) => [e.entityKind, e.action, e.subject])).toEqual([['link', 'created', 'D-1 → R-1 (décision prise en réunion)']]);

    sent.length = 0;
    await data.unlinkMeeting(link.id);
    expect(sent).toEqual(['links.delete']);
    expect(await data.loadDecisionLinks(projectId)).toEqual([]);
    const after = await app.call('backup.auditQuery', { text: 'décision prise en réunion' });
    expect(after.events.map((e) => e.action)).toEqual(['deleted', 'created']);
  }, 60_000);

  it('réunion d’un autre projet : refus de la règle existante des liens, rien d’écrit', async () => {
    await expect(data.linkMeeting(projectId, decisionId, foreignMeetingId)).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Les deux éléments doivent appartenir au même projet pour ce genre de lien.',
    });
    expect(await data.loadDecisionLinks(projectId)).toEqual([]);
  }, 60_000);

  it('Observateur : liens lus, ni lier ni délier, aucun refus au Journal', async () => {
    await app.call('access.selectAccount', { accountId: accounts.Observateur! });
    const d0 = denials();
    expect(await data.loadDecisionLinks(projectId)).toEqual([]);
    expect(await data.canWrite('links.create', projectId)).toBe(false);
    expect(await data.canWrite('links.delete', projectId)).toBe(false);
    expect(sent).not.toContain('links.create');
    expect(denials()).toBe(d0);
  }, 60_000);

  it('compte sans le groupe « Liens » : aucun appel de links.list, aucun refus au Journal', async () => {
    await app.call('access.selectAccount', { accountId: accounts['Lecteur sans liens']! });
    const d0 = denials();
    expect(await data.loadDecisionLinks(projectId)).toBeNull();
    expect(sent).not.toContain('links.list');
    expect(denials()).toBe(d0);
  }, 60_000);

  it('Contributeur : lier et délier permis', async () => {
    await app.call('access.selectAccount', { accountId: accounts.Contributeur! });
    expect(await data.canWrite('links.create', projectId)).toBe(true);
    const link = await data.linkMeeting(projectId, decisionId, meetingId);
    await data.unlinkMeeting(link.id);
    expect(await data.loadDecisionLinks(projectId)).toEqual([]);
  }, 60_000);
});
