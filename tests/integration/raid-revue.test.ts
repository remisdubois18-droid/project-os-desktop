/**
 * BAO-11, étape 2 — « Marquer revu » par le vrai client de l'interface contre une application réelle (pont d'essai) :
 * un seul `items.update` (dernière revue = aujourd'hui, prochaine = date choisie), inscrit à l'historique de l'élément ;
 * sans droit de modifier, le droit lu sans trace dit « non » et rien n'est appelé (aucun refus au Journal). Le calendrier
 * des revues est lu sous le compte décidé.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findPreset } from '../../src/core/access/presets';
import { computeRiskReviews, markReviewedFields, resolveRaidConfig } from '../../src/core/raid';
import { resolveRisksConfig } from '../../src/core/risks/config';
import { raidMethod } from '../fixtures/raid/projet';
import { testEnv, type TestEnv } from '../helpers/backend';

const RUNTIME = { client: '../../src/renderer/api/client', data: '../../src/renderer/features/raid/raid-data' };
type Data = {
  markReviewed(item: { id: string; rev: number }, fields: Record<string, string>): Promise<void>;
  canWrite(method: string, projectId: string): Promise<boolean>;
  loadReviewCalendar(projectId: string, today: string): Promise<{ calOf: (w: string | null) => unknown; originOf: (w: string | null) => string } | null>;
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

const TODAY = '2026-11-19';
const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue', residualProbabilityField: 'probabilite_residuelle', residualImpactField: 'impact_residuel', reviewEveryDays: 30 };

describe('« Marquer revu »', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let observerId: string;
  let projectId: string;
  let def: MethodDefinition;
  const denials = () => app.requireSession().db.all<{ seq: number }>(`SELECT seq FROM events WHERE action = 'access.denied'`).length;

  beforeAll(async () => {
    ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
    data = (await import(RUNTIME.data)) as unknown as Data;
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.raid', name: 'RAID' });
    def = { ...raidMethod({ problems: [{ typeKey: 'probleme' }], riskReviews: [REVIEW] }), key: draft.key, version: draft.version, name: 'RAID' } as MethodDefinition;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    projectId = (await app.call('projects.create', { name: 'Projet fictif', methodKey: draft.key })).id;
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    observerId = (await app.call('access.createAccount', { name: 'Observateur' })).id;
    const role = await app.call('access.createRole', { name: 'Observateur', permissions: [...findPreset('observateur')!.permissions] });
    await app.call('access.assign', { accountId: observerId, roleId: role.id, scope: { kind: 'workspace' } });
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

  it('propriétaire : un seul items.update, historique inscrit, revue sortie du retard', async () => {
    const r = await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard', fields: { probabilite: 'probable', impact: 'fort', prochaine_revue: '2026-11-10' } });
    const before = computeRiskReviews(def, resolveRaidConfig(def).config, resolveRisksConfig(def).config, [r], TODAY, null);
    expect(before.rows[0]).toMatchObject({ status: 'late', next: '2026-11-10', last: null });
    expect(await data.canWrite('items.update', projectId)).toBe(true);
    sent.length = 0;
    const patch = markReviewedFields(REVIEW, TODAY, '2026-12-19');
    expect(patch.ok).toBe(true);
    await data.markReviewed(r, (patch as { fields: Record<string, string> }).fields);
    expect(sent).toEqual(['items.update']);
    const after = await app.call('items.get', { id: r.id });
    expect(after.fields).toMatchObject({ derniere_revue: TODAY, prochaine_revue: '2026-12-19', criticite: 9 });
    const hist = await app.call('history.list', { entityId: r.id, limit: 1 });
    expect(hist[0]!.changes).toEqual(
      expect.arrayContaining([
        { field: 'fields.derniere_revue', before: null, after: TODAY },
        { field: 'fields.prochaine_revue', before: '2026-11-10', after: '2026-12-19' },
      ]),
    );
    expect(computeRiskReviews(def, resolveRaidConfig(def).config, resolveRisksConfig(def).config, [after], TODAY, null).rows[0]!.status).toBe('later');
    // Révision périmée : refus ordinaire du noyau, rien n'est écrit en double.
    await expect(data.markReviewed(r, { prochaine_revue: '2027-01-01' })).rejects.toMatchObject({ code: 'CONFLICT' });
  }, 60_000);

  it('Observateur : droit lu sans trace « non », aucun appel d’écriture, aucun refus au Journal', async () => {
    await app.call('access.selectAccount', { accountId: observerId });
    const d0 = denials();
    sent.length = 0;
    expect(await data.canWrite('items.update', projectId)).toBe(false);
    expect(sent).not.toContain('items.update');
    expect(denials()).toBe(d0);
  }, 60_000);

  it('calendrier des revues lu sous le compte décidé (équipe, sinon personne nommée)', async () => {
    const cal = await data.loadReviewCalendar(projectId, TODAY);
    expect(cal).not.toBeNull();
    expect(cal!.originOf('Personne inconnue')).toBe('team');
    expect(sent).toContain('workcal.get');
  }, 60_000);
});
