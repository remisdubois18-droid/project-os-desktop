/**
 * SM-02, étape 2 — impasses de clôture P1, R1 et R2 (ARB-R-02, ARB-I-01) : essais qui CONSTATENT l'impasse d'aujourd'hui.
 *
 * Une version publiée change les étapes d'un projet en cours (insertion avant l'étape en cours, ajout à la fin quand tout
 * est passé, déplacement avant) : le plan de migration ne dit rien (`blocking` vide), le changement est accepté, puis la
 * clôture ne peut plus être demandée (`canClose` faux) et, quand la clôture n'est pas dérogeable, aucune décision ne la
 * débloque. Les essais figent ce défaut tel quel ; le lot SM-06 corrige le moteur (garde provisoire, ARB-I-05) et
 * INVERSERA ces assertions, SM-26 posera la conception définitive. Aucune correction ici : `src/` ne change pas.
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
  await app.call('projects.migrate', { id: p.id, rev: await rev(), toVersion: v2.version });

  const etat = async () => {
    const o = await app.call('phases.overview', { projectId: p.id });
    const c = await app.call('projects.closureOverview', { id: p.id });
    return { phases: o.phases.map((x) => [x.key, x.status]), courante: o.current, phasesComplete: c.phasesComplete, canClose: c.canClose, derogable: c.derogable };
  };
  return { p, plan, etat, decider, rev };
}

describe('SM-02 — impasses de clôture constatées (défauts d’aujourd’hui, à inverser par SM-06)', () => {
  it('P1 — étape insérée AVANT l’étape en cours : elle reste « à venir », la clôture est impossible', async () => {
    const r = await projetMigre(1, (d) => d.phases.splice(1, 0, { key: 'etude', label: 'Étude' }));
    // Le plan ne prévient pas : aucune ligne bloquante.
    expect(r.plan.blocking).toEqual([]);
    // Après le changement : « étude » (avant l'étape en cours) reste à venir pour toujours.
    const apres = await r.etat();
    expect(apres.phases).toEqual([['cadrage', 'passed'], ['etude', 'pending'], ['realisation', 'active'], ['cloture', 'pending']]);
    expect(apres.courante).toBe('realisation');
    // On passe toutes les étapes qui peuvent l'être : il reste toujours « étude » non passée.
    await r.decider();
    await r.decider();
    const fin = await r.etat();
    expect(fin.phases.find(([k]) => k === 'etude')).toEqual(['etude', 'pending']);
    // L'impasse : toutes les étapes ne sont pas passées, la clôture est refusée, non dérogeable.
    expect(fin.phasesComplete).toBe(false);
    expect(fin.canClose).toBe(false);
    expect(fin.derogable).toBe(false);
    expect(await issue(app.call('projects.close', { id: r.p.id, rev: await r.rev(), kind: 'approved', comment: 'bilan' }))).toMatch(/^[A-Z_]+ : /);
    expect(await issue(app.call('projects.close', { id: r.p.id, rev: await r.rev(), kind: 'derogation', comment: 'bilan' }))).toMatch(/^[A-Z_]+ : /);
  });

  it('R1 — toutes les étapes passées, puis une version ajoute une étape À LA FIN : plus d’étape courante, clôture impossible', async () => {
    const r = await projetMigre(3, (d) => d.phases.push({ key: 'bilan', label: 'Bilan' }));
    expect(r.plan.blocking).toEqual([]);
    const apres = await r.etat();
    expect(apres.phases).toEqual([['cadrage', 'passed'], ['realisation', 'passed'], ['cloture', 'passed'], ['bilan', 'pending']]);
    expect(apres.courante).toBeNull();
    expect(apres.phasesComplete).toBe(false);
    expect(apres.canClose).toBe(false);
    expect(apres.derogable).toBe(false);
  });

  it('R2 — une étape « à venir » est placée AVANT l’étape en cours (déplacement) : clôture impossible', async () => {
    const r = await projetMigre(1, (d) => {
      const i = d.phases.findIndex((x) => x.key === 'cloture');
      const [ph] = d.phases.splice(i, 1);
      d.phases.splice(0, 0, ph!);
    });
    expect(r.plan.blocking).toEqual([]);
    const apres = await r.etat();
    expect(apres.phases).toEqual([['cloture', 'pending'], ['cadrage', 'passed'], ['realisation', 'active']]);
    expect(apres.courante).toBe('realisation');
    expect(apres.phasesComplete).toBe(false);
    expect(apres.canClose).toBe(false);
    expect(apres.derogable).toBe(false);
  });
});
