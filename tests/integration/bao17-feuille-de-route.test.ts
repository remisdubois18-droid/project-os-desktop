/**
 * BAO-17 (D-259), étape 1 — `portfolio.roadmap` sur le produit assemblé (backend réel, base réelle) :
 * - mode individuel : une ligne par projet actif, période, étapes et fins prévues, jalons datés, conflits égaux à ceux
 *   de `portfolio.overview` ; projet sans élément daté : « Aucune date » ; projet clôturé hors du filtre, puis avec ;
 * - deux comptes (modèle `sec-portfolio-lectures.test.ts`, `sec2a-portefeuille-totaux.test.ts`) : un compte qui lit
 *   le seul type « action » de Travaux voit la ligne de Travaux **sans** étape, fin prévue, jalon de phase ni code
 *   (« Étapes non lues »), ne voit ni la ligne ni les dates de Voirie ; l'appel n'écrit aucun `access.denied` ;
 * - compte sans le groupe portefeuille : refus (droit), la règle du catalogue tient ;
 * - lecture seule : rien n'est écrit en base par l'appel.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';
import { ROADMAP_METHOD_KEY, roadmapMethod } from '../fixtures/bao17/methods';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string, projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey, projectId } });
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
  await app.call('phases.plan', { projectId: travaux.id, phaseKey: 'cadrage', plannedEnd: '2026-03-31' });
  const v1 = await app.call('items.create', { projectId: voirie.id, typeKey: 'action', title: 'Action SECRET-V', fields: { debut: '2025-11-03', echeance: '2026-02-27' } });
  await app.call('items.create', { projectId: voirie.id, typeKey: 'jalon', title: 'Jalon SECRET-J', fields: { date_jalon: '2027-01-15' } });
  await app.call('phases.plan', { projectId: voirie.id, phaseKey: 'cadrage', plannedEnd: '2027-03-31' });
  // A-1 (Travaux) dépend de l'action de Voirie, qui finit après son début : conflit.
  await app.call('links.create', { projectId: travaux.id, fromId: a1.id, toId: v1.id, kind: 'depends_on' });
  await app.call('items.create', { projectId: clos.id, typeKey: 'action', title: 'Bilan', fields: { echeance: '2026-01-15' } });
  const closRev = (await app.call('projects.get', { id: clos.id })).project.rev;
  await app.call('projects.close', { id: clos.id, rev: closRev, kind: 'approved', comment: 'Clôture pour l’essai.' });
  return { app, travaux, voirie, vide, clos, j1 };
}

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

const stamp = (app: BackendApp) => {
  const s = app.requireSession();
  return `${s.db.get<{ n: number }>('SELECT total_changes() AS n')!.n}/${s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n}`;
};
const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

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

  it('deux comptes : le compte partiel ne voit ni la ligne ni les dates de Voirie ; Travaux sans étape ni code ; aucun refus inscrit', async () => {
    const w = await world();
    const owner = (await w.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Propriétaire : tout, comme en mode individuel.
    const full = await w.app.call('portfolio.roadmap', { today });
    expect(full.rows.map((r) => r.name)).toEqual(['Travaux', 'Vide', 'Voirie']);
    await member(w.app, owner.id, 'Tia', [group('portfolio'), readType('action', w.travaux.id)]);
    const refusals = denials(w.app);
    const before = stamp(w.app);
    const rm = await w.app.call('portfolio.roadmap', { today, includeClosed: true });
    expect(denials(w.app)).toBe(refusals);
    expect(stamp(w.app)).toBe(before);
    expect(rm.rows.map((r) => r.name)).toEqual(['Travaux']);
    const text = JSON.stringify(rm);
    expect(text).not.toMatch(/SECRET|Voirie|Vide|"Clos"|TRV/);
    // Dates de Voirie (action, jalon, fin prévue d'étape) : jamais rendues, ni dans l'échelle.
    for (const d of ['2025-11-03', '2026-02-27', '2027-01-15', '2027-03-31']) expect(text).not.toContain(d);
    const trv = rm.rows[0]!;
    expect(trv.code).toBeNull();
    expect(trv.phases).toEqual({ applicable: false, reason: 'Étapes non lues' });
    // Jalons : Tia ne lit pas le type « jalon » ; période : ses seules actions.
    expect(trv.milestones).toEqual([]);
    expect(trv.span).toEqual({ start: '2026-03-02', end: '2026-09-30' });
    expect(text).not.toContain('2026-03-31'); // fin prévue de l'étape de Travaux : fiche non lue
    expect(trv.dependencyConflicts).toBe(1);
    expect(rm.excluded.count).toBe(0);
  }, 60_000);

  it('compte qui lit la fiche et tout Travaux, rien de Voirie : étapes de Travaux rendues ; compte sans le groupe portefeuille : refus', async () => {
    const w = await world();
    const owner = (await w.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(w.app, owner.id, 'Léo', [group('portfolio'), { grant: READ, scope: { kind: 'project', projectId: w.travaux.id } }]);
    const rm = await w.app.call('portfolio.roadmap', { today });
    expect(rm.rows.map((r) => r.name)).toEqual(['Travaux']);
    const trv = rm.rows[0]!;
    expect(trv.code).toBe('TRV');
    expect(trv.phases.applicable && trv.phases.value[0]!.plannedEnd).toBe('2026-03-31');
    expect(trv.milestones.map((m) => m.title)).toEqual(['Réception']);
    await member(w.app, owner.id, 'Noé', [{ grant: READ, scope: { kind: 'project', projectId: w.travaux.id } }]);
    await expect(w.app.call('portfolio.roadmap', { today })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);
});
