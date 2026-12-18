/**
 * BAO-7, étape 1, résultat 2 (UC-15) : module `reports` sur une application réelle — création d'un point (cliché pris par
 * le serveur, sans champ ni nom), mise à jour de la météo et du commentaire sans toucher au cliché, révision lue exigée,
 * suppression, refus sur projet clos, ancienne méthode `report.record` inconnue (D-460), historique sans le commentaire.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Livrer', fields: { echeance: '2026-12-01', responsable: 'Zed', description: 'Secret' } });
  const a2 = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Tester' });
  await app.call('items.transition', { id: a2.id, rev: a2.rev, to: 'terminee' });
  const gone = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Supprimée' });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  return { app, project, a1, a2, gone };
}

describe('BAO-7 — points d’avancement', () => {
  it('création : météo choisie, cliché pris par le serveur (éléments non supprimés, sans champ ni nom), lu par get, list et latest', async () => {
    const { app, project, a1, a2, gone } = await setup();
    expect(await app.call('report.latest', { projectId: project.id })).toBeNull();
    const r = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: '  Retard du lot 2  ' });
    expect(r).toMatchObject({ projectId: project.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Retard du lot 2', rev: 1 });
    expect(r.snapshot.map((s) => s.id).sort()).toEqual([a1.id, a2.id].sort());
    expect(r.snapshot.find((s) => s.id === a1.id)).toEqual({ id: a1.id, ref: a1.ref, title: 'Livrer', typeKey: 'action', category: 'todo', due: '2026-12-01' });
    expect(r.snapshot.find((s) => s.id === a2.id)?.category).toBe('done');
    expect(r.snapshot.some((s) => s.id === gone.id)).toBe(false);
    const stored = app.requireSession().db.get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', r.id)!.snapshot;
    expect(stored).not.toContain('Zed');
    expect(stored).not.toContain('Secret');
    expect(await app.call('report.get', { id: r.id })).toEqual(r);
    expect((await app.call('report.list', { projectId: project.id })).map((x) => x.id)).toEqual([r.id]);
    expect((await app.call('report.latest', { projectId: project.id }))?.report.id).toBe(r.id);
  });

  it('le cliché est figé : un élément créé ou terminé après le point n’y entre pas ; la mise à jour ne change que la météo et le commentaire', async () => {
    const { app, project, a1 } = await setup();
    const r = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'good', weatherNote: '' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Plus tard' });
    const cur = await app.call('items.get', { id: a1.id });
    await app.call('items.transition', { id: a1.id, rev: cur.rev, to: 'terminee' });
    const u = await app.call('report.update', { id: r.id, weather: 'bad', weatherNote: 'Fournisseur absent', rev: r.rev });
    expect(u).toMatchObject({ weather: 'bad', weatherNote: 'Fournisseur absent', rev: 2 });
    const again = await app.call('report.get', { id: r.id });
    expect(again.snapshot).toEqual(r.snapshot);
    expect(again.snapshot.find((s) => s.id === a1.id)?.category).toBe('todo');
    // Révision lue exigée (règle commune).
    await expect(app.call('report.update', { id: r.id, weather: 'good', weatherNote: '', rev: r.rev })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Rien de changé : aucune nouvelle révision.
    expect((await app.call('report.update', { id: r.id, weather: 'bad', weatherNote: 'Fournisseur absent', rev: 2 })).rev).toBe(2);
  });

  it('plusieurs points le même jour (ordre de création), suppression, historique sans le commentaire saisi', async () => {
    const { app, project } = await setup();
    const r1 = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'good', weatherNote: 'Note privée un' });
    const r2 = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: 'Note privée deux' });
    const r0 = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-01', weather: 'watch', weatherNote: '' });
    expect((await app.call('report.list', { projectId: project.id })).map((x) => x.id)).toEqual([r2.id, r1.id, r0.id]);
    expect((await app.call('report.latest', { projectId: project.id }))?.report.id).toBe(r2.id);
    expect(await app.call('report.remove', { id: r2.id })).toEqual({ removed: true });
    expect((await app.call('report.latest', { projectId: project.id }))?.report.id).toBe(r1.id);
    await expect(app.call('report.get', { id: r2.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const events = app.requireSession().db.all<{ action: string; data: string }>(`SELECT action, data FROM events WHERE entity_kind = 'report' ORDER BY seq`);
    expect(events.map((e) => e.action)).toEqual(['created', 'created', 'created', 'deleted']);
    expect(events.map((e) => e.data).join(' ')).not.toMatch(/Note privée/);
  });

  it('saisie contrôlée par le serveur : date impossible et commentaire trop long refusés, rien n’est écrit', async () => {
    const { app, project } = await setup();
    await expect(app.call('report.create', { projectId: project.id, reportDate: '2026-02-31', weather: 'good', weatherNote: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'good', weatherNote: 'x'.repeat(2001) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'rouge' as never, weatherNote: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('report.list', { projectId: project.id })).toEqual([]);
  });

  it('projet clos : création, mise à jour et suppression refusées ; lecture permise', async () => {
    const { app, project } = await setup();
    const r = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'good', weatherNote: '' });
    const p = await app.call('projects.get', { id: project.id });
    await app.call('projects.close', { id: project.id, rev: p.project.rev, kind: 'approved', comment: 'Clôture' });
    await expect(app.call('report.create', { projectId: project.id, reportDate: '2026-11-20', weather: 'good', weatherNote: '' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('report.update', { id: r.id, weather: 'bad', weatherNote: '', rev: r.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('report.remove', { id: r.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.call('report.get', { id: r.id })).id).toBe(r.id);
  });

  it('`report.record` (ancienne méthode de rejeu, retirée, D-460) : méthode inconnue, rien n’est écrit', async () => {
    const { app, project } = await setup();
    await expect(
      app.call('report.record' as never, { projectId: project.id, reportDate: '2026-11-19', weather: 'good', weatherNote: '', snapshot: [], snapshotScope: null, baselineId: null, budget: null } as never),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(await app.call('report.list', { projectId: project.id })).toEqual([]);
  });

  it('report.latest : météo en mots, fait depuis le point précédent, écarts à la référence du point (section demandée seulement)', async () => {
    const { app, project, a1, a2 } = await setup();
    const first = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-01', weather: 'good', weatherNote: '' });
    expect((await app.call('report.latest', { projectId: project.id }))?.context).toEqual({
      weather: '☀ Bon (point du 01/11/2026)',
      weatherNote: null,
      since: [],
      sinceEmpty: 'Premier point : rien à comparer.',
      gaps: null,
    });
    await app.call('baselines.capture', { projectId: project.id, label: 'Référence initiale' });
    const cur = await app.call('items.get', { id: a1.id });
    await app.call('items.transition', { id: a1.id, rev: cur.rev, to: 'terminee' });
    const moved = await app.call('items.get', { id: a2.id });
    await app.call('items.update', { id: a2.id, rev: moved.rev, fields: { echeance: '2026-12-20' } });
    const added = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Nouvelle' });
    const second = await app.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Lot 2' });
    expect(second.baselineId).not.toBeNull();
    const latest = await app.call('report.latest', { projectId: project.id });
    expect(latest?.report.id).toBe(second.id);
    expect(latest?.context.weather).toBe('⛅ À surveiller (point du 19/11/2026)');
    expect(latest?.context.since).toEqual([`Terminé : ${a1.ref} — Livrer`, `Nouveau : ${added.ref} — Nouvelle`, `Échéance posée : ${a2.ref} — Tester (le 20/12/2026)`]);
    expect(latest?.context.gaps).toBeNull();
    // Écart à la référence : l'échéance de A-1 change après le point. MANDAT-AUTONOMIE l3-1 (L3.8-b, S07-b ; ajusté par la
    // coordination, CH-329) : les écarts du point sont figés au jour du point ; le changement d'après n'y apparaît plus.
    const a1now = await app.call('items.get', { id: a1.id });
    await app.call('items.update', { id: a1.id, rev: a1now.rev, fields: { echeance: '2026-12-11' } });
    const withGaps = await app.call('report.latest', { projectId: project.id, sections: ['baseline'] });
    expect(withGaps?.context.gaps).toEqual([`Échéance : ${a2.ref} — Tester, posée au 20/12/2026 (aucune date à la référence), référence n° 1`]);
    expect(first.id).not.toBe(second.id);
  });
});
