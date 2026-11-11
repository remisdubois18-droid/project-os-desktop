/**
 * SM-02, étape 2 — impasses de clôture P1, R1 et R2 (ARB-R-02, ARB-I-01). Écrit d'abord pour CONSTATER l'impasse ; **inversé
 * par SM-06** (garde provisoire ARB-I-05, 2026-11-04) : avec une clôture non dérogeable, le plan de migration porte maintenant
 * la ligne bloquante « Après ce changement, l’étape « … » ne pourrait plus être validée et le projet ne pourrait plus être
 * clôturé. », le changement est refusé et rien n'est écrit : l'impasse ne peut plus être créée. Les cas où la clôture est
 * dérogeable sont couverts par `sm06-changement-version.test.ts`. SM-26 posera la conception définitive.
 *
 * Sondes d'origine : `docs/studio/phase0/sondes/probe/interpretation.test.ts` (P1) et
 * `docs/studio/phase0/sondes/relecture/impasses.relecture.test.ts` (R1, R2). Aucune date lue : seuls des états sont comparés.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/** Refus ou acceptation d'un appel, en une phrase comparable (le code et le message du service). */
const issue = (p: Promise<unknown>) => p.then(() => 'accepté', (e: { code: string; message: string }) => `${e.code} : ${e.message}`);

/**
 * Projet sur une copie de `builtin.phases` dont la clôture n'est PAS dérogeable, passé de `decisions` étapes (décision
 * « dérogation » quand les prérequis manquent), puis migré vers une version v2 que `mutate` transforme.
 */
async function projetMigre(decisions: number, mutate: (d: MethodDefinition) => void) {
  const copy = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: phasesMethod.version } });
  const d0 = structuredClone(copy.definition) as MethodDefinition;
  d0.closure = { ...(d0.closure ?? { checks: [] }), derogable: false };
  await app.call('methods.updateDraft', { key: copy.key, version: copy.version, definition: d0 });
  await app.call('methods.publish', { key: copy.key, version: copy.version });
  const p = await app.call('projects.create', { name: 'Impasse', methodKey: copy.key });
  const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
  const decider = async () => {
    const o = await app.call('phases.overview', { projectId: p.id });
    await app.call('phases.decide', { projectId: p.id, rev: await rev(), phaseKey: o.current!, kind: o.canApprove ? 'approved' : 'derogation', comment: 'x' });
  };
  for (let i = 0; i < decisions; i++) await decider();

  const v2 = await app.call('methods.createDraft', { from: { key: copy.key, version: copy.version } });
  const def = structuredClone(v2.definition) as MethodDefinition;
  mutate(def);
  await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
  await app.call('methods.publish', { key: v2.key, version: v2.version });
  const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: v2.version });
  // SM-06 : le changement est tenté, non supposé réussi ; la garde provisoire le refuse quand la clôture n'est pas dérogeable.
  const migration = await issue(app.call('projects.migrate', { id: p.id, rev: await rev(), toVersion: v2.version }));

  const etat = async () => {
    const o = await app.call('phases.overview', { projectId: p.id });
    const c = await app.call('projects.closureOverview', { id: p.id });
    return { phases: o.phases.map((x) => [x.key, x.status]), courante: o.current, phasesComplete: c.phasesComplete, canClose: c.canClose, derogable: c.derogable };
  };
  return { p, plan, migration, etat, decider, rev, v2 };
}


describe('SM-02 — impasses de clôture : refusées tant que l’élément n’est pas tranché (SM-26 remplace la garde provisoire de SM-06 ; assertions inversées)', () => {
  it('P1 — étape insérée AVANT l’étape en cours : le plan bloque, le changement est refusé, le projet reste clôturable', async () => {
    const r = await projetMigre(1, (d) => d.phases.splice(1, 0, { key: 'etude', label: 'Étude' }));
    // Inversé : avant, `blocking` était vide et le changement était accepté (étude restait « à venir » pour toujours).
    expect(r.plan.blocking.join(' ')).toMatch(/1 élément à trancher/); // SM-26 : la garde provisoire de SM-06 est remplacée par la liste des éléments à trancher
    expect(r.migration).toMatch(/^VALIDATION : 1 élément à trancher/);
    // Inversé : l'état après changement (étude « à venir », courante inchangée) n'existe plus ; le projet garde sa version.
    const apres = await r.etat();
    expect(apres.phases).toEqual([['cadrage', 'passed'], ['realisation', 'active'], ['cloture', 'pending']]);
    expect(apres.courante).toBe('realisation');
    // Inversé : en passant les étapes, toutes sont passées, la clôture n'est plus une impasse.
    await r.decider();
    await r.decider();
    const fin = await r.etat();
    expect(fin.phases.every(([, st]) => st === 'passed')).toBe(true);
    expect(fin.phasesComplete).toBe(true);
    expect(fin.canClose).toBe(true);
    expect(await issue(app.call('projects.close', { id: r.p.id, rev: await r.rev(), kind: 'approved', comment: 'bilan' }))).toBe('accepté');
  });

  it('R1 — toutes les étapes passées, puis une version ajoute une étape À LA FIN : le plan bloque, le changement est refusé', async () => {
    const r = await projetMigre(3, (d) => d.phases.push({ key: 'bilan', label: 'Bilan' }));
    // Inversé : `blocking` portait [] et le changement passait (plus d'étape courante, clôture impossible).
    expect(r.plan.blocking.join(' ')).toMatch(/1 élément à trancher/); // SM-26 : la garde provisoire de SM-06 est remplacée par la liste des éléments à trancher
    expect(r.migration).toMatch(/^VALIDATION : 1 élément à trancher/);
    // Inversé : le projet garde ses trois étapes passées et reste clôturable (avant : `phasesComplete` et `canClose` faux).
    const apres = await r.etat();
    expect(apres.phases).toEqual([['cadrage', 'passed'], ['realisation', 'passed'], ['cloture', 'passed']]);
    expect(apres.courante).toBeNull();
    expect(apres.phasesComplete).toBe(true);
    expect(apres.canClose).toBe(true);
  });

  it('R2 — une étape « à venir » est placée AVANT l’étape en cours (déplacement) : le plan bloque, le changement est refusé', async () => {
    const r = await projetMigre(1, (d) => {
      const i = d.phases.findIndex((x) => x.key === 'cloture');
      const [ph] = d.phases.splice(i, 1);
      d.phases.splice(0, 0, ph!);
    });
    // Inversé : `blocking` portait [] et le changement passait (clôture « à venir » avant l'étape en cours, jamais passée).
    expect(r.plan.blocking.join(' ')).toMatch(/1 élément à trancher/); // SM-26 : la garde provisoire de SM-06 est remplacée par la liste des éléments à trancher
    expect(r.migration).toMatch(/^VALIDATION : 1 élément à trancher/);
    // Inversé : l'ordre d'origine est conservé ; `phasesComplete` reste atteignable.
    const apres = await r.etat();
    expect(apres.phases).toEqual([['cadrage', 'passed'], ['realisation', 'active'], ['cloture', 'pending']]);
    expect(apres.courante).toBe('realisation');
    expect(apres.canClose).toBe(false);
    await r.decider();
    await r.decider();
    expect((await r.etat()).canClose).toBe(true);
  });
});
