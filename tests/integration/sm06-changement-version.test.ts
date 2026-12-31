/**
 * SM-06 — changer de version de méthode sans perte ni impasse (M1, P1, R1, R2, réouverture ; ARB-I-04, ARB-I-05).
 *
 * (1) M1 : la date prévue d'une étape survit à un aller-retour de version ; (2) P1, R1, R2 avec clôture non dérogeable :
 * changement refusé par une ligne bloquante du plan, rien d'écrit ; (3) clôture dérogeable : permis, ligne « à vérifier » ;
 * (4) étape validée placée après l'étape en cours : reste passée, jamais rouverte ; (5) l'étape suivante est la première non
 * passée située APRÈS l'étape décidée ; (6) les méthodes fournies : plan inchangé ; (7) rien d'historique perdu au retour arrière.
 * Aucune date du jour n'est lue : seuls des états et des dates fixées par l'essai sont comparés.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { planMethodMigration } from '../../src/core/domain/migration';
import { methodesFournies } from '../fixtures/studio-reference/calculer-reference';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const issue = (p: Promise<unknown>) => p.then(() => 'accepté', (e: { code: string; message: string }) => `${e.code} : ${e.message}`);


/** Lignes « à vérifier » du plan (champ `toVerify`, ajouté sans changer le contrat : voir la Demande de la fiche). */
const aVerifier = (plan: unknown): string[] => (plan as { toVerify?: string[] }).toVerify ?? [];

async function creerProjet(decisions: number, derogable: boolean) {
  const copy = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: phasesMethod.version } });
  const d0 = structuredClone(copy.definition) as MethodDefinition;
  d0.closure = { ...(d0.closure ?? { checks: [] }), derogable };
  await app.call('methods.updateDraft', { key: copy.key, version: copy.version, definition: d0 });
  await app.call('methods.publish', { key: copy.key, version: copy.version });
  const p = await app.call('projects.create', { name: 'Version', methodKey: copy.key });
  const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
  const decider = async () => {
    const o = await app.call('phases.overview', { projectId: p.id });
    await app.call('phases.decide', { projectId: p.id, rev: await rev(), phaseKey: o.current!, kind: o.canApprove ? 'approved' : 'derogation', comment: 'x' });
  };
  for (let i = 0; i < decisions; i++) await decider();
  const etat = async () => {
    const o = await app.call('phases.overview', { projectId: p.id });
    return { phases: o.phases.map((x) => [x.key, x.status]), courante: o.current, plannedEnds: o.phases.map((x) => [x.key, x.plannedEnd]) };
  };
  const v2 = async (mutate: (d: MethodDefinition) => void) => {
    const draft = await app.call('methods.createDraft', { from: { key: copy.key, version: copy.version } });
    const def = structuredClone(draft.definition) as MethodDefinition;
    mutate(def);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    return draft.version;
  };
  return { p, rev, decider, etat, v2, copy };
}

const CAS: { nom: string; decisions: number; mutate: (d: MethodDefinition) => void; etape: string; cle: string }[] = [
  { nom: 'P1 — étape insérée avant l’étape en cours', decisions: 1, mutate: (d) => void d.phases.splice(1, 0, { key: 'etude', label: 'Étude' }), etape: 'Étude', cle: 'phase:etude' },
  { nom: 'R1 — étape ajoutée à la fin quand tout est passé', decisions: 3, mutate: (d) => void d.phases.push({ key: 'bilan', label: 'Bilan' }), etape: 'Bilan', cle: 'phase:bilan' },
  {
    nom: 'R2 — étape « à venir » déplacée avant l’étape en cours',
    decisions: 1,
    mutate: (d) => {
      const i = d.phases.findIndex((x) => x.key === 'cloture');
      const [ph] = d.phases.splice(i, 1);
      d.phases.splice(0, 0, ph!);
    },
    etape: 'Clôture',
    cle: 'phase:cloture',
  },
];

describe('SM-06 (1) M1 — la date prévue survit à un aller-retour de version', () => {
  it('planned_end retrouvée après migration puis retour arrière', async () => {
    const r = await creerProjet(0, false);
    await app.call('phases.plan', { projectId: r.p.id, phaseKey: 'cadrage', plannedEnd: '2027-03-01', previousPlannedEnd: null });
    const avant = await r.etat();
    expect(avant.plannedEnds[0]).toEqual(['cadrage', '2027-03-01']);
    const v = await r.v2((d) => void d.phases.push({ key: 'bilan', label: 'Bilan' }));
    const { project, migration } = await app.call('projects.migrate', { id: r.p.id, rev: await r.rev(), toVersion: v });
    expect(project.methodVersion).toBe(v);
    await app.call('projects.revertMigration', { id: r.p.id, rev: await r.rev(), migrationId: migration.id });
    expect(await r.etat()).toEqual(avant);
  });
});

describe('SM-06 (2) P1, R1, R2 — clôture non dérogeable : changement refusé tant que l’élément n’est pas tranché, rien d’écrit (garde remplacée par SM-26)', () => {
  for (const c of CAS) {
    it(c.nom, async () => {
      const r = await creerProjet(c.decisions, false);
      const v = await r.v2(c.mutate);
      const plan = await app.call('projects.migrationPlan', { id: r.p.id, toVersion: v });
      expect(plan.blocking.join(' ')).toMatch(/1 élément à trancher/);
      expect((plan as { leftBehind?: { key: string }[] }).leftBehind?.map((x) => x.key)).toEqual([c.cle]);
      const avant = await r.etat();
      const revAvant = await r.rev();
      const seq = (await app.call('history.list', { entityId: r.p.id, limit: 500 })) as unknown;
      expect(await issue(app.call('projects.migrate', { id: r.p.id, rev: revAvant, toVersion: v }))).toMatch(/^VALIDATION : 1 élément à trancher/);
      expect(await r.etat()).toEqual(avant);
      expect(await r.rev()).toBe(revAvant);
      expect((await app.call('projects.get', { id: r.p.id })).project.methodVersion).toBe(r.copy.version);
      expect(await app.call('history.list', { entityId: r.p.id, limit: 500 })).toEqual(seq);
      expect(await app.call('projects.migrations', { id: r.p.id })).toEqual([]);
    });
  }
});

describe('SM-06 (3) P1, R1, R2 — clôture dérogeable : tranché, permis, plus de ligne « à vérifier » (garde remplacée par SM-26)', () => {
  for (const c of CAS) {
    it(c.nom, async () => {
      const r = await creerProjet(c.decisions, true);
      const v = await r.v2(c.mutate);
      const resolutions = { [c.cle]: 'not_applicable' };
      expect((await app.call('projects.migrationPlan', { id: r.p.id, toVersion: v })).blocking.join(' ')).toMatch(/à trancher/);
      const plan = await app.call('projects.migrationPlan', { id: r.p.id, toVersion: v, resolutions } as never);
      expect(plan.blocking).toEqual([]);
      expect(aVerifier(plan)).toEqual([]);
      await app.call('projects.migrate', { id: r.p.id, rev: await r.rev(), toVersion: v, resolutions } as never);
      expect((await app.call('projects.get', { id: r.p.id })).project.methodVersion).toBe(v);
    });
  }
});

describe('SM-06 (4) et (5) — une étape validée n’est jamais rouverte (ARB-I-04)', () => {
  it('(4) une étape validée placée après l’étape en cours reste « passée » ; la décision saute vers la première non passée après', async () => {
    const r = await creerProjet(1, true);
    const v = await r.v2((d) => {
      const i = d.phases.findIndex((x) => x.key === 'cadrage');
      const [ph] = d.phases.splice(i, 1);
      d.phases.splice(1, 0, ph!); // [realisation, cadrage, cloture]
    });
    await app.call('projects.migrate', { id: r.p.id, rev: await r.rev(), toVersion: v });
    const apres = await r.etat();
    expect(apres.phases).toEqual([['realisation', 'active'], ['cadrage', 'passed'], ['cloture', 'pending']]);
    await r.decider();
    const fin = await r.etat();
    expect(fin.phases).toEqual([['realisation', 'passed'], ['cadrage', 'passed'], ['cloture', 'active']]);
    expect(fin.courante).toBe('cloture');
  });

  it('(5) P1 : décider l’étape en cours ne rend jamais « active » l’étape placée avant', async () => {
    const r = await creerProjet(1, true);
    const v = await r.v2((d) => void d.phases.splice(1, 0, { key: 'etude', label: 'Étude' }));
    await app.call('projects.migrate', { id: r.p.id, rev: await r.rev(), toVersion: v, resolutions: { 'phase:etude': 'not_applicable' } } as never);
    await r.decider();
    const fin = await r.etat();
    expect(fin.phases).toEqual([['cadrage', 'passed'], ['etude', 'pending'], ['realisation', 'passed'], ['cloture', 'active']]);
    expect(fin.courante).toBe('cloture');
  });

  it('(5) R2 : décider l’étape en cours ne rend jamais « active » l’étape placée avant', async () => {
    const r = await creerProjet(1, true);
    const v = await r.v2((d) => {
      const i = d.phases.findIndex((x) => x.key === 'cloture');
      const [ph] = d.phases.splice(i, 1);
      d.phases.splice(0, 0, ph!);
    });
    await app.call('projects.migrate', { id: r.p.id, rev: await r.rev(), toVersion: v, resolutions: { 'phase:cloture': 'not_applicable' } } as never);
    await r.decider();
    const fin = await r.etat();
    expect(fin.phases).toEqual([['cloture', 'pending'], ['cadrage', 'passed'], ['realisation', 'passed']]);
    expect(fin.courante).toBeNull();
  });
});

describe('SM-06 (6) — méthodes fournies : le plan ne change pas', () => {
  it('pour chacune des méthodes fournies, un projet neuf migré vers une version identique n’a ni ligne bloquante ni ligne « à vérifier » (plan égal à celui sans état d’étapes)', () => {
    // AgilePM et SAFe (SM-36, format 2) ont leurs propres essais (sm36-*).
    const fournies = methodesFournies().filter((m) => !['pret.agilepm', 'pret.safe'].includes(m.definition.key));
    expect(fournies).toHaveLength(118); // + Kanban 2.7.0 (D-1497) ; + Événement 1.2.0 et Services 2.7.0 (D-1376, D-1377) ; + Tableau libre 1.3.0, Kanban 2.6.0, Management de projet 2.5.0 et Cycle en V 2.7.0 (D-1231, D-1232) ; + phases 1.17.0 et huit des dix versions de D-870 à D-873 ; + simple 1.18.0 et phases 1.16.0 (remise de la 0.10.5) ; + cinq méthodes par type de projet (D-809) et trois versions avec les enseignements (D-811 ; AgilePM et SAFe sont écartées plus haut) ; + Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + builtin.simple 1.16.0 et builtin.phases 1.14.0 (D-674) ; + builtin.simple 1.15.0 et builtin.phases 1.13.0 (mots-finaux) ; + huit des dix versions de la bibliothèque et builtin.blank 1.2.0 (suite de STU-08) ; + builtin.phases 1.12.0 (STU-08) ; + builtin.simple 1.14.0 (STU-08) ; + builtin.simple 1.13.0 et builtin.phases 1.11.0 (S6, D-443) ; 41 + huit des dix versions de D-294 et builtin.phases 1.4.0, + builtin.simple 1.7.0 et builtin.phases 1.5.0 (audit du 2026-12-11), + builtin.simple 1.8.0 et builtin.phases 1.6.0 (D-335), + builtin.simple 1.9.0 et builtin.phases 1.7.0 (D-352), + builtin.simple 1.10.0 et builtin.phases 1.8.0 (D-362), + builtin.simple 1.11.0 et builtin.phases 1.9.0 (D-386), + builtin.simple 1.12.0 et builtin.phases 1.10.0 (D-393) (agilepm et safe exclus ci-dessus) : voir D-265, D-271 et D-294
    for (const m of fournies) {
      const from = m.definition as MethodDefinition;
      const to = { ...structuredClone(from), version: `${from.version}-x` } as MethodDefinition;
      const base = { projectId: 'p', from, to, projectName: 'P', projectFields: {}, items: [], currentPhase: from.phases[0]?.key ?? null };
      const sans = planMethodMigration(base);
      const avec = planMethodMigration({ ...base, phaseStates: from.phases.map((p, i) => ({ key: p.key, status: i === 0 ? 'active' : 'pending' })) } as never);
      const nom = `${from.key}@${from.version}`;
      expect(avec.blocking, nom).toEqual(sans.blocking);
      expect(sans.blocking, nom).toEqual([]);
      expect(aVerifier(avec), nom).toEqual([]);
      expect(avec, nom).toEqual(sans);
    }
  });
});

describe('SM-06 (7) — rien d’historique perdu au retour arrière', () => {
  it('décisions, historique, étapes (toutes colonnes) : rien ne disparaît', async () => {
    const r = await creerProjet(1, true);
    await app.call('phases.plan', { projectId: r.p.id, phaseKey: 'realisation', plannedEnd: '2027-03-01', previousPlannedEnd: null });
    const decisionsAvant = (await app.call('phases.overview', { projectId: r.p.id })).decisions;
    const histAvant = (await app.call('history.list', { entityId: r.p.id, limit: 500 })) as unknown[];
    const etatAvant = await r.etat();
    const v = await r.v2((d) => void d.phases.splice(1, 0, { key: 'etude', label: 'Étude' }));
    const { migration } = await app.call('projects.migrate', { id: r.p.id, rev: await r.rev(), toVersion: v, resolutions: { 'phase:etude': 'complete' } } as never);
    await app.call('projects.revertMigration', { id: r.p.id, rev: await r.rev(), migrationId: migration.id });
    expect(await r.etat()).toEqual(etatAvant);
    const decisionsApres = (await app.call('phases.overview', { projectId: r.p.id })).decisions;
    expect(decisionsApres).toEqual(decisionsAvant);
    const histApres = (await app.call('history.list', { entityId: r.p.id, limit: 500 })) as unknown[];
    expect(histApres.length).toBeGreaterThan(histAvant.length);
  });
});
