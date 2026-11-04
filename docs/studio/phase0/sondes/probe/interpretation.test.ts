/**
 * Sondes de lecture seule (Phase 0 Studio, §5 (8) / §6.2) : vérifient par exécution des constats tirés de la lecture du code.
 * Rien n'est écrit dans le dépôt : espace temporaire sous TMPDIR (scratchpad).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '/home/user/project-os-desktop/src/backend/app/backend-app';
import type { MethodDefinition } from '/home/user/project-os-desktop/src/core/contracts/method';
import { evaluatePhaseCheck } from '/home/user/project-os-desktop/src/core/domain/phases';
import { validateMethodDefinition } from '/home/user/project-os-desktop/src/core/domain/method-validation';
import { milestoneProblems } from '/home/user/project-os-desktop/src/core/studio/milestone-editing';
import { phasesMethod } from '/home/user/project-os-desktop/src/core/methods/builtin/phases';
import { cycleV_1_0_0 } from '/home/user/project-os-desktop/src/core/methods/library/cycle-v-1.0.0';
import { evaluateRules } from '/home/user/project-os-desktop/src/core/domain/rules';
import { testEnv, type TestEnv } from '/home/user/project-os-desktop/tests/helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('P1 phase insérée avant la phase courante par une nouvelle version', () => {
  it('reste « pending » à jamais ; la clôture exige alors une dérogation', async () => {
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: phasesMethod.version } });
    await app.call('methods.publish', { key: copy.key, version: copy.version });
    const p = await app.call('projects.create', { name: 'P', methodKey: copy.key });
    const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('phases.decide', { projectId: p.id, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'x' });
    expect((await app.call('phases.overview', { projectId: p.id })).current).toBe('realisation');

    const v2 = await app.call('methods.createDraft', { from: { key: copy.key, version: copy.version } });
    const def = structuredClone(v2.definition) as MethodDefinition;
    def.phases.splice(1, 0, { key: 'etude', label: 'Étude' });
    def.closure = { ...(def.closure ?? { checks: [] }), derogable: false };
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });

    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: v2.version });
    console.log('P1 plan.blocking =', JSON.stringify(plan.blocking), 'dataLoss =', JSON.stringify(plan.dataLoss));
    await app.call('projects.migrate', { id: p.id, rev: await rev(), toVersion: v2.version });
    let o = await app.call('phases.overview', { projectId: p.id });
    console.log('P1 après migration :', JSON.stringify(o.phases.map((x) => [x.key, x.status])), 'courante', o.current);
    await app.call('phases.decide', { projectId: p.id, rev: await rev(), phaseKey: 'realisation', kind: o.canApprove ? 'approved' : 'derogation', comment: 'x' });
    o = await app.call('phases.overview', { projectId: p.id });
    console.log('P1 après décision réalisation :', JSON.stringify(o.phases.map((x) => [x.key, x.status])), 'courante', o.current);
    await app.call('phases.decide', { projectId: p.id, rev: await rev(), phaseKey: o.current!, kind: o.canApprove ? 'approved' : 'derogation', comment: 'x' });
    o = await app.call('phases.overview', { projectId: p.id });
    console.log('P1 fin :', JSON.stringify(o.phases.map((x) => [x.key, x.status])), 'courante', o.current);
    const c = await app.call('projects.closureOverview', { id: p.id });
    console.log('P1 clôture :', JSON.stringify({ phasesComplete: c.phasesComplete, canClose: c.canClose, derogable: c.derogable }));
    const r = await app.call('projects.close', { id: p.id, rev: await rev(), kind: 'approved', comment: 'bilan' }).then(
      () => 'accepté',
      (e: { code: string; message: string }) => `${e.code} ${e.message}`,
    );
    console.log('P1 close approved :', r);
    const r2 = await app.call('projects.close', { id: p.id, rev: await rev(), kind: 'derogation', comment: 'bilan' }).then(
      () => 'accepté',
      (e: { code: string; message: string }) => `${e.code} ${e.message}`,
    );
    console.log('P1 close derogation :', r2);
    expect(o.phases.find((x) => x.key === 'etude')!.status).toBe('pending');
  });
});

describe('P2 à P5 : moteur pur', () => {
  it('P2 « tous les éléments » est vrai quand il n’y a aucun élément', () => {
    const r = evaluatePhaseCheck(
      { kind: 'all_items', typeKeys: ['document'], scope: 'phase', condition: { op: 'eq', field: 'category', value: 'done' }, message: 'Tous les documents sont validés.' },
      { def: cycleV_1_0_0, items: [], projectName: 'P', projectFields: {}, phaseKey: 'exigences' },
    );
    console.log('P2', JSON.stringify(r));
    expect(r.ok).toBe(true);
  });

  it('P3 une valeur d’option inexistante dans un prérequis est publiable (validation OK), seule la simulation alerte', () => {
    const def = structuredClone(cycleV_1_0_0) as MethodDefinition;
    const ph = def.phases.find((x) => x.exit?.checks.some((c) => c.kind === 'min_items' && c.typeKeys.includes('document')))!;
    const check = ph.exit!.checks.find((c) => c.kind === 'min_items')! as Extract<MethodDefinition['phases'][number]['exit'], object>['checks'][number] & { kind: 'min_items' };
    check.condition = { op: 'all', conditions: [{ op: 'eq', field: 'category', value: 'done' }, { op: 'eq', field: 'nature', value: 'faute_de_frappe' }] };
    const v = validateMethodDefinition(def);
    console.log('P3 validation ok =', v.ok, 'problèmes simulation =', JSON.stringify(milestoneProblems(def).map((p) => p.message)));
    expect(v.ok).toBe(true);
  });

  it('P4 un prérequis « éléments » ne peut pas citer un champ de la fiche projet (règle conditionnelle projet → livrable)', () => {
    const def = structuredClone(cycleV_1_0_0) as MethodDefinition;
    def.projectFields.push({ key: 'criticite_projet', label: 'Criticité du projet', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'critique', label: 'Critique' }] });
    def.phases[0]!.exit = {
      checks: [
        {
          kind: 'min_items',
          typeKeys: ['document'],
          scope: 'project',
          min: 1,
          condition: { op: 'any', conditions: [{ op: 'neq', field: 'criticite_projet', value: 'critique' }, { op: 'eq', field: 'nature', value: 'specification' }] },
          message: 'Si le projet est critique, une spécification est requise.',
        },
      ],
    };
    const v = validateMethodDefinition(def);
    console.log('P4 validation ok =', v.ok, JSON.stringify(v.issues));
    expect(v.ok).toBe(false);
  });

  it('P5 un contrôle de type sur la catégorie d’état est refusé ; le noyau ne lui fournit pas la catégorie', () => {
    const def = structuredClone(cycleV_1_0_0) as MethodDefinition;
    const t = def.objectTypes.find((x) => x.key === 'document')!;
    t.rules = [{ key: 'r', condition: { op: 'neq', field: 'category', value: 'done' }, severity: 'warning', message: 'm' }];
    const v = validateMethodDefinition(def);
    console.log('P5 validation ok =', v.ok, JSON.stringify(v.issues));
    console.log('P5 evaluateRules (sans category) =', JSON.stringify(evaluateRules(t, { title: 'x', state: 'valide', fields: {} })));
  });
});
