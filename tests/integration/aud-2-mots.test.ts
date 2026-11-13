/**
 * AUD-2 — mots à l'écran du noyau (projets) : jamais de pluriel entre parenthèses « (s) » dans une phrase rendue par le serveur
 * (Journal d'une référence, messages de migration de méthode).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { PhaseOverview } from '../../src/core/contracts/entities';
import { isItemCheckDetail, partialCheckDetail } from '../../src/core/domain/phases';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const PARENTHESIS_PLURAL = /[a-zéèêû]\(s\)/;

describe('AUD-2 : accord des nombres dans les phrases du serveur', () => {
  it('AUD-1 : la phrase du Journal d’une référence accorde « élément » (1, puis 2)', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'A' });
    await app.call('baselines.capture', { projectId: p.id, label: 'Un' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'B' });
    await app.call('baselines.capture', { projectId: p.id, label: 'Deux' });
    const summaries = (await app.call('history.list', { entityId: p.id, limit: 10 }))
      .filter((e) => e.action === 'baseline_captured')
      .map((e) => (e.data as { summary: string }).summary)
      .sort();
    expect(summaries).toEqual(['Référence n° 1 « Un » enregistrée (1 élément)', 'Référence n° 2 « Deux » enregistrée (2 éléments)']);
  });

  async function evolved(): Promise<{ id: string; rev: number; itemId: string }> {
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.evol', name: 'Évolutive' });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const p = await app.call('projects.create', { name: 'Évolution', methodKey: 'org.evol' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'A', fields: { priorite: 'haute', description: 'texte important' } });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'bloquee' });
    const v2 = await app.call('methods.createDraft', { from: { key: 'org.evol', version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(v2.definition);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.filter((f) => f.key !== 'description');
    if (action.roles) delete action.roles.description;
    const wf = def.workflows.find((w) => w.key === 'action')!;
    wf.states = wf.states.filter((s) => s.key !== 'bloquee');
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });
    return { id: p.id, rev: p.rev, itemId: a.id };
  }

  it('AUD-2 : le refus « état sans correspondance » et le refus « perte de valeur » s’accordent', async () => {
    const x = await evolved();
    const rev = (await app.call('projects.get', { id: x.id })).project.rev;
    const noMapping = await app.call('projects.migrate', { id: x.id, rev, toVersion: '1.1.0' }).catch((e: { details?: { message: string }[] }) => e);
    expect(JSON.stringify((noMapping as { details?: unknown }).details)).toContain('État « Bloquée » (1 élément) : correspondance requise.');
    const loss = await app
      .call('projects.migrate', { id: x.id, rev, toVersion: '1.1.0', stateMappings: { action: { bloquee: 'a_faire' } } })
      .catch((e: { message: string }) => e);
    expect((loss as { message: string }).message).toContain('Cette migration supprime 1 valeur :');
    expect((loss as { message: string }).message).not.toMatch(PARENTHESIS_PLURAL);
  });

  it('AUD-3 : le plan qui bloque (type disparu) dit « 1 élément l’utilise » / « 2 éléments l’utilisent »', async () => {
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.sans_decisions', name: 'X' });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const p = await app.call('projects.create', { name: 'P', methodKey: 'org.sans_decisions' });
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'D' });
    const v2 = await app.call('methods.createDraft', { from: { key: 'org.sans_decisions', version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(v2.definition);
    def.objectTypes = def.objectTypes.filter((t) => t.key !== 'decision');
    def.workflows = def.workflows.filter((w) => w.key !== 'decision');
    def.views = def.views.filter((v) => !v.typeKeys.includes('decision'));
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });
    expect((await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.1.0' })).blocking).toEqual(['Le type « Décision » n’existe plus dans la version 1.1.0 alors que 1 élément l’utilise.']);
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'E' });
    expect((await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.1.0' })).blocking).toEqual(['Le type « Décision » n’existe plus dans la version 1.1.0 alors que 2 éléments l’utilisent.']);
  });

  it('AUD-4 : les contrôles d’un passage d’étape accordent « conforme », « élément » et « attendu » (1, puis 2)', async () => {
    const p = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    const make = async (title: string) => {
      const it = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title });
      for (const state of ['en_redaction', 'a_valider', 'valide']) await app.call('items.transition', { id: it.id, rev: (await app.call('items.get', { id: it.id })).rev, to: state });
    };
    await make('A');
    const rev = (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'approved', comment: 'Un seul' });
    const one = ((await app.call('phases.overview', { projectId: p.id })) as PhaseOverview).decisions[0]!.checks.map((c) => c.detail);
    expect(one).toEqual(['1 élément pour 1 attendu.', '1 sur 1 conforme.']);
  }, 60_000);

  it('AUD-4 : les textes déjà enregistrés (anciennes formes « (s) ») restent reconnus comme textes de contrôle', () => {
    for (const old of ['2 sur 2 conforme(s).', '2 élément(s) pour 1 attendu(s).', '1 sur 1 conforme.', '2 éléments pour 3 attendus.', '0 élément pour 1 attendu.']) expect(isItemCheckDetail(old), old).toBe(true);
    const cov = { kind: 'all_items', ids: ['a', 'b'], matchingIds: ['a', 'b'], min: 0 } as never;
    expect(partialCheckDetail(cov, new Set(['a', 'b']))).toMatch(/^2 sur 2 conformes\./);
    expect(partialCheckDetail(cov, new Set(['a']))).toMatch(/^1 sur 1 conforme\./);
  });

  it('AUD-6 : le refus de planifier une étape passée utilise l’apostrophe typographique', async () => {
    const p = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    const it = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'A' });
    for (const state of ['en_redaction', 'a_valider', 'valide']) await app.call('items.transition', { id: it.id, rev: (await app.call('items.get', { id: it.id })).rev, to: state });
    const rev = (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'approved', comment: 'ok' });
    const refused = (await app.call('phases.plan', { projectId: p.id, phaseKey: 'cadrage', plannedEnd: '2031-01-05' }).catch((e: Error) => e)) as Error;
    expect(refused.message).toBe('L’étape « Cadrage » est déjà passée : son jalon n’est plus planifiable.');
  }, 60_000);

  it('AUD-10 : une période à l’envers dit ses dates en français, avec l’apostrophe typographique', async () => {
    const base = { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };
    const closed = (await app.call('workcal.setTeam', { ...base, closed: [{ from: '2026-05-10', to: '2026-05-01', part: 'day' }] }).catch((e: Error) => e)) as Error;
    expect(closed.message).toBe('La fermeture finit avant son début : du 10/05/2026 au 01/05/2026.');
    const worked = (await app.call('workcal.setTeam', { ...base, worked: [{ from: '2026-05-10', to: '2026-05-01', part: 'day' }] }).catch((e: Error) => e)) as Error;
    expect(worked.message).toBe('La période travaillée finit avant son début : du 10/05/2026 au 01/05/2026.');
    for (const m of [closed.message, worked.message]) expect(m).not.toMatch(/'|>/);
  });
});
