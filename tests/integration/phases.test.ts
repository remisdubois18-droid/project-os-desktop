import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

async function rev(): Promise<number> {
  return (await app.call('projects.get', { id: projectId })).project.rev;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' })).id;
});
afterEach(() => env.cleanup());

describe('phases exécutées (UC-09)', () => {
  it('démarre en première phase et rattache les nouveaux objets à la phase courante', async () => {
    const o = await app.call('phases.overview', { projectId });
    expect(o.phases.map((p) => [p.key, p.status])).toEqual([
      ['cadrage', 'active'],
      ['realisation', 'pending'],
      ['cloture', 'pending'],
    ]);
    expect(o.current).toBe('cadrage');
    const l = await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Note d’objectifs' });
    expect(l.phase).toBe('cadrage');
    const moved = await app.call('items.update', { id: l.id, rev: l.rev, phase: 'realisation' });
    expect(moved.phase).toBe('realisation');
    await expect(app.call('items.update', { id: l.id, rev: moved.rev, phase: 'inconnue' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('jalons (UC-20)', () => {
  it('planification des jalons (F-3) : date prévue tracée, retirée, refusée pour une phase passée', async () => {
    let o = await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-11-15' });
    expect(o.phases.find((p) => p.key === 'cadrage')!.plannedEnd).toBe('2026-11-15');
    o = await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-11-30' });
    expect(o.phases.find((p) => p.key === 'cadrage')!.plannedEnd).toBe('2026-11-30');
    const planned = (await app.call('history.list', { projectId })).filter((e) => e.action === 'milestone_planned');
    expect(planned.map((e) => (e.data as { summary: string }).summary)).toEqual([
      'Jalon « Validation du cadrage » prévu le 30/11/2026 (au lieu du 15/11/2026)',
      'Jalon « Validation du cadrage » prévu le 15/11/2026',
    ]);
    await app.call('phases.plan', { projectId, phaseKey: 'realisation', plannedEnd: '2027-03-01' });
    o = await app.call('phases.plan', { projectId, phaseKey: 'realisation', plannedEnd: null });
    expect(o.phases.find((p) => p.key === 'realisation')!.plannedEnd).toBeNull();
    await expect(app.call('phases.plan', { projectId, phaseKey: 'inconnue', plannedEnd: '2026-12-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Une phase passée n'est plus planifiable ; sa date prévue reste consultable.
    await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Urgence' });
    await expect(app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-12-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('phases.overview', { projectId })).phases[0]).toMatchObject({ status: 'passed', plannedEnd: '2026-11-30' });
  });

  it('contrôle les prérequis, explique les manques et refuse la validation simple', async () => {
    const l = await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Note d’objectifs' });
    const o = await app.call('phases.overview', { projectId });
    expect(o.canApprove).toBe(false);
    expect(o.checks.map((c) => [c.message, c.ok])).toEqual([
      ['Au moins un livrable du cadrage est validé.', false],
      ['Tous les livrables du cadrage sont validés ou abandonnés.', false],
    ]);
    expect(o.checks[1]!.failing.map((f) => f.ref)).toEqual([l.ref]);
    await expect(app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'approved' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('refus motivé : la phase reste courante ; validation avec réserves : passage à la phase suivante', async () => {
    const l = await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Note d’objectifs' });
    await expect(app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'rejected' })).rejects.toMatchObject({ code: 'VALIDATION' });
    let o = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'rejected', comment: 'Périmètre à préciser' });
    expect(o.current).toBe('cadrage');
    await app.call('items.transition', { id: l.id, rev: l.rev, to: 'valide' });
    o = await app.call('phases.overview', { projectId });
    expect(o.canApprove).toBe(true);
    await expect(app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'approved_with_reserves' })).rejects.toMatchObject({ code: 'VALIDATION' });
    o = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'approved_with_reserves', reserves: 'Budget à confirmer' });
    expect(o.current).toBe('realisation');
    expect(o.phases.map((p) => p.status)).toEqual(['passed', 'active', 'pending']);
    expect(o.decisions.map((d) => [d.kind, d.decidedBy, d.reserves ?? d.comment])).toEqual([
      ['approved_with_reserves', 'Testeur', 'Budget à confirmer'],
      ['rejected', 'Testeur', 'Périmètre à préciser'],
    ]);
    // Seul le jalon de la phase courante se décide ; les décisions sont immuables.
    await expect(app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'approved' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(() => app.requireSession().db.run(`UPDATE milestone_decisions SET kind = 'approved'`)).toThrow(/IMMUTABLE/);
  });

  it('dérogation : motif obligatoire, prérequis non remplis tracés ; interdite si la méthode ne l’autorise pas', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Action ouverte', phase: 'realisation' });
    await expect(app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation' })).rejects.toMatchObject({ code: 'VALIDATION' });
    let o = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Démarrage imposé par le calendrier' });
    expect(o.current).toBe('realisation');
    const [ev] = await app.call('history.list', { projectId, limit: 1 });
    expect(ev).toMatchObject({ action: 'milestone_decided', data: { kind: 'derogation', unmet: expect.arrayContaining(['Au moins un livrable du cadrage est validé.']) } });
    o = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'realisation', kind: 'derogation', comment: 'Report assumé' });
    expect(o.current).toBe('cloture');
    // Le jalon de clôture de phase n'est pas dérogeable dans cette méthode, mais sans livrable il est satisfait.
    o = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: 'cloture', kind: 'approved' });
    expect(o.current).toBeNull();
    expect(o.phases.every((p) => p.status === 'passed')).toBe(true);
  });
});

describe('clôture et archivage (UC-22)', () => {
  async function passAllPhases() {
    for (const phaseKey of ['cadrage', 'realisation', 'cloture']) {
      const o = await app.call('phases.overview', { projectId });
      const kind = o.canApprove ? 'approved' : 'derogation';
      await app.call('phases.decide', { projectId, rev: await rev(), phaseKey, kind, comment: 'test' });
    }
  }

  it('exige les phases passées et les prérequis, puis rend le projet consultable en lecture seule', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'À terminer' });
    let c = await app.call('projects.closureOverview', { id: projectId });
    expect(c).toMatchObject({ status: 'active', phasesComplete: false, canClose: false });
    await expect(app.call('projects.close', { id: projectId, rev: await rev(), kind: 'approved', comment: 'Bilan' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await passAllPhases();
    c = await app.call('projects.closureOverview', { id: projectId });
    expect(c.phasesComplete).toBe(true);
    expect(c.checks.find((x) => !x.ok)?.failing.map((f) => f.ref)).toEqual([a.ref]);
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    c = await app.call('projects.closureOverview', { id: projectId });
    expect(c.canClose).toBe(true);
    const closed = await app.call('projects.close', { id: projectId, rev: await rev(), kind: 'approved', comment: 'Objectifs atteints, délais tenus.' });
    expect(closed.status).toBe('closed');
    // Lecture seule : aucune écriture possible, mais tout reste consultable.
    await expect(app.call('items.create', { projectId, typeKey: 'action', title: 'Trop tard' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await app.call('items.list', { projectId })).toHaveLength(1);
    expect((await app.call('projects.closureOverview', { id: projectId })).decisions[0]).toMatchObject({ kind: 'approved', comment: 'Objectifs atteints, délais tenus.' });
    // Archivage puis réouverture motivée.
    const archived = await app.call('projects.archive', { id: projectId, rev: closed.rev });
    expect(archived.status).toBe('archived');
    await expect(app.call('projects.reopen', { id: projectId, rev: archived.rev, reason: 'x' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const back = await app.call('projects.unarchive', { id: projectId, rev: archived.rev });
    const reopened = await app.call('projects.reopen', { id: projectId, rev: back.rev, reason: 'Réserve levée tardivement' });
    expect(reopened.status).toBe('active');
    const [ev] = await app.call('history.list', { projectId, limit: 1 });
    expect(ev).toMatchObject({ action: 'reopened', data: { reason: 'Réserve levée tardivement' } });
  });

  it('clôture par dérogation motivée d’un projet sans phases', async () => {
    const p = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    const c = await app.call('projects.closureOverview', { id: p.id });
    expect(c).toMatchObject({ phasesComplete: true, checks: [], canClose: true, derogable: false });
    const closed = await app.call('projects.close', { id: p.id, rev: p.rev, kind: 'approved', comment: 'Terminé.' });
    expect(closed.status).toBe('closed');
  });
});
