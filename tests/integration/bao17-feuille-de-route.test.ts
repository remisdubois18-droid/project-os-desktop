/**
 * BAO-17 (D-259), étape 1 — `portfolio.roadmap` sur le produit assemblé (backend réel, base réelle) :
 * - mode individuel : une ligne par projet actif, période, étapes et fins prévues, jalons datés, conflits égaux à ceux
 *   de `portfolio.overview` ; projet sans élément daté : « Aucune date » ; projet clôturé hors du filtre, puis avec ;
 * - lecture seule : rien n'est écrit en base par l'appel.
 * (Les essais à deux comptes ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { ROADMAP_METHOD_KEY, roadmapMethod } from '../fixtures/bao17/methods';

let env: TestEnv;
afterEach(() => env?.cleanup());

const today = '2026-06-15';

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: roadmapMethod() });
  const methodKey = ROADMAP_METHOD_KEY;
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey, code: 'TRV' });
  const voirie = await app.call('projects.create', { name: 'Voirie', methodKey });
  const vide = await app.call('projects.create', { name: 'Vide', methodKey });
  const clos = await app.call('projects.create', { name: 'Clos', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Terrassement', fields: { debut: '2026-03-02', echeance: '2026-04-30' } });
  await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Enrobé', fields: { debut: '2026-05-04', echeance: '2026-09-30' } });
  const j1 = await app.call('items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Réception', fields: { date_jalon: '2026-10-15' } });
  await app.call('items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Jalon sans date' });
  await app.call('phases.plan', { projectId: travaux.id, phaseKey: 'cadrage', plannedEnd: '2026-03-31', previousPlannedEnd: null });
  const v1 = await app.call('items.create', { projectId: voirie.id, typeKey: 'action', title: 'Action SECRET-V', fields: { debut: '2025-11-03', echeance: '2026-02-27' } });
  await app.call('items.create', { projectId: voirie.id, typeKey: 'jalon', title: 'Jalon SECRET-J', fields: { date_jalon: '2027-01-15' } });
  await app.call('phases.plan', { projectId: voirie.id, phaseKey: 'cadrage', plannedEnd: '2027-03-31', previousPlannedEnd: null });
  // A-1 (Travaux) dépend de l'action de Voirie, qui finit après son début : conflit.
  await app.call('links.create', { projectId: travaux.id, fromId: a1.id, toId: v1.id, kind: 'depends_on' });
  await app.call('items.create', { projectId: clos.id, typeKey: 'action', title: 'Bilan', fields: { echeance: '2026-01-15' } });
  const closRev = (await app.call('projects.get', { id: clos.id })).project.rev;
  await app.call('projects.close', { id: clos.id, rev: closRev, kind: 'approved', comment: 'Clôture pour l’essai.' });
  return { app, travaux, voirie, vide, clos, j1 };
}

const stamp = (app: BackendApp) => {
  const s = app.requireSession();
  return `${s.db.get<{ n: number }>('SELECT total_changes() AS n')!.n}/${s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n}`;
};
describe('BAO-17 — portfolio.roadmap (feuille de route)', () => {
  it('mode individuel : lignes, période, étapes, jalons datés, conflits de la synthèse, filtre des clôturés ; rien d’écrit', async () => {
    const w = await world();
    const before = stamp(w.app);
    const rm = await w.app.call('portfolio.roadmap', { today });
    expect(stamp(w.app)).toBe(before);
    expect(rm.rows.map((r) => r.name)).toEqual(['Travaux', 'Vide', 'Voirie']);
    expect(rm.excluded.count).toBe(1);
    const trv = rm.rows.find((r) => r.name === 'Travaux')!;
    expect(trv.code).toBe('TRV');
    expect(trv.span).toEqual({ start: '2026-03-02', end: '2026-10-15' });
    expect(trv.milestones).toEqual([{ itemId: w.j1.id, ref: w.j1.ref, title: 'Réception', date: '2026-10-15' }]);
    expect(trv.phases.applicable && trv.phases.value.map((p) => [p.key, p.plannedEnd, p.state, p.late])).toEqual([
      ['cadrage', '2026-03-31', 'current', true],
      ['realisation', null, 'upcoming', false],
      ['cloture', null, 'upcoming', false],
    ]);
    const overview = await w.app.call('portfolio.overview', { today });
    for (const r of rm.rows) expect([r.name, r.dependencyConflicts]).toEqual([r.name, overview.rows.find((o) => o.projectId === r.projectId)!.dependencyConflicts]);
    expect(trv.dependencyConflicts).toBe(1);
    expect(rm.rows.find((r) => r.name === 'Vide')!.span).toBeNull();
    expect(rm.range).toEqual({ start: '2025-11-03', end: '2027-03-31' });
    const all = await w.app.call('portfolio.roadmap', { today, includeClosed: true });
    expect(all.rows.map((r) => [r.name, r.status])).toEqual([
      ['Clos', 'closed'],
      ['Travaux', 'active'],
      ['Vide', 'active'],
      ['Voirie', 'active'],
    ]);
    expect(all.excluded.count).toBe(0);
  }, 60_000);

});
