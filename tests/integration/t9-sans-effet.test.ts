/**
 * T9a — non-effet (D-66, D-69) : des favoris, des récents et une recherche ne changent ni un projet, ni son avancement,
 * ni le portefeuille, ni la clôture, ni le Journal. Seule la ligne de préférences du compte change ; toutes les autres
 * tables de l'espace sont identiques, ligne pour ligne (empreinte). Aucun essai ne dépend du jour (date fixe).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { addFavorite, matchesProjectSearch, touchRecent } from '../../src/core/domain/project-marks';
import { testEnv, type TestEnv } from '../helpers/backend';
import { spaceFingerprint } from './f1a-montage';

let env: TestEnv;
let app: BackendApp;
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const TODAY = '2026-06-15';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

async function seed() {
  const a = await call(app, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await call(app, 'items.create', { projectId: a.id, typeKey: 'action', title: 'En retard', fields: { echeance: '2026-06-01' } });
  await call(app, 'items.create', { projectId: a.id, typeKey: 'action', title: 'À venir', fields: { echeance: '2026-06-30' } });
  const b = await call(app, 'projects.create', { name: 'Bêta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await call(app, 'projects.close', { id: b.id, rev: b.rev, kind: 'approved', comment: 'Terminé' });
  return { a: a.id as string, b: b.id as string };
}

/** Tout ce que l'écran lit pour dessiner la page des projets et les chiffres du projet. */
async function readings(ids: { a: string; b: string }) {
  return JSON.stringify({
    list: await call(app, 'projects.list', {}),
    overview: await call(app, 'portfolio.overview', { today: TODAY, includeClosed: true }),
    alpha: await call(app, 'projects.get', { id: ids.a }),
    beta: await call(app, 'projects.get', { id: ids.b }),
    items: await call(app, 'items.list', { projectId: ids.a }),
    journal: (await call(app, 'history.list', { limit: 1000 })).length,
  });
}

describe('favoris, récents et recherche : aucun effet sur les projets', () => {
  it('cockpit, portefeuille, clôture, nombres et Journal identiques ; une seule ligne de préférences change', async () => {
    const ids = await seed();
    const before = await readings(ids);
    const tables = spaceFingerprint(app.requireSession().db, ['ui_preferences']);

    // Les gestes de l'écran : favoris, récents (déjà premier, puis autre), recherche (fonction pure, rien d'écrit).
    let marks = { favorites: [] as string[], recent: [] as string[] };
    marks = addFavorite(marks, ids.a, new Set([ids.a, ids.b])).marks;
    marks = addFavorite(marks, ids.b, new Set([ids.a, ids.b])).marks;
    marks = { ...marks, recent: touchRecent(marks.recent, ids.a) };
    marks = { ...marks, recent: touchRecent(marks.recent, ids.b) };
    await call(app, 'ui.setPreferences', { scope: 'projects', data: { format: 'project-os/ui-projects', version: 1, ...marks } });
    expect(matchesProjectSearch('alpha', { name: 'Alpha', code: null })).toBe(true);

    expect(await readings(ids)).toBe(before);
    expect(spaceFingerprint(app.requireSession().db, ['ui_preferences'])).toBe(tables);
    // Retirer, vider : même résultat.
    await call(app, 'ui.setPreferences', { scope: 'projects', data: { format: 'project-os/ui-projects', version: 1, favorites: [], recent: [] } });
    expect(await readings(ids)).toBe(before);
    expect(spaceFingerprint(app.requireSession().db, ['ui_preferences'])).toBe(tables);
  });

  it('un projet clôturé garde sa clôture, un projet en favori reste supprimable puis restaurable : rien n’est lié', async () => {
    const ids = await seed();
    await call(app, 'ui.setPreferences', { scope: 'projects', data: { format: 'project-os/ui-projects', version: 1, favorites: [ids.a, ids.b], recent: [ids.b] } });
    const beta = await call(app, 'projects.get', { id: ids.b });
    expect(beta.project.status).toBe('closed');
    // Supprimé : plus dans la liste (l’écran ignore l’identifiant, sans le dire) ; restauré : de retour dans la liste, favoris inchangés.
    await call(app, 'projects.delete', { id: ids.a, rev: (await call(app, 'projects.get', { id: ids.a })).project.rev });
    expect((await call(app, 'projects.list', {})).map((p: { id: string }) => p.id)).not.toContain(ids.a);
    const stored = (await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'projects')!;
    expect(stored.data).toMatchObject({ favorites: [ids.a, ids.b] });
    await call(app, 'projects.restore', { id: ids.a, rev: (await call(app, 'projects.get', { id: ids.a })).project.rev });
    expect((await call(app, 'projects.list', {})).map((p: { id: string }) => p.id)).toContain(ids.a);
  });
});
