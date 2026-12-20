/**
 * BAO-11, étape 3 — décisions et réunions par le vrai client de l'interface contre une application réelle (pont d'essai) :
 * lier une décision à une réunion du projet (`links.create`, genre `decided_in`), délier (`links.delete`), refus d'une
 * réunion d'un autre projet (règle existante des liens), Journal : l'événement de lien existant (« décision prise en
 * réunion »). Lecture des liens par `call` ; droit d'écrire toujours acquis en V1 (D-313).
 * Limite écrite : le serveur ne contrôle pas que la cible est une réunion (`links.ts`) ; seul l'écran le restreint.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeDecisions, resolveRaidConfig } from '../../src/core/raid';
import { raidMethod } from '../fixtures/raid/projet';
import { testEnv, type TestEnv } from '../helpers/backend';

const RUNTIME = { client: '../../src/renderer/api/client', data: '../../src/renderer/features/raid/raid-data', links: '../../src/renderer/features/decisions/decision-links' };
type Data = {
  loadDecisionLinks(projectId: string): Promise<Link[] | null>;
  linkMeeting(projectId: string, decisionId: string, meetingId: string): Promise<Link>;
  unlinkMeeting(linkId: string): Promise<void>;
  canWrite(method: string, projectId: string): Promise<boolean>;
};
let data: Data;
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

describe('décisions : réunion liée', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let otherProjectId: string;
  let def: MethodDefinition;
  let decisionId: string;
  let meetingId: string;
  let foreignMeetingId: string;

  beforeAll(async () => {
    // REG-04 (audit du 18/12/2026) : les gestes de lien sont rangés avec le registre des décisions ; le droit reste lu par le RAID.
    data = { ...((await import(RUNTIME.data)) as object), ...((await import(RUNTIME.links)) as object) } as unknown as Data;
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
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });
  beforeEach(async () => {
    sent.length = 0;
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
});
