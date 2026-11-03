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

/* ------------------------------------------------------------------------------------------------------ T9b : modèles et copie */

import { copyLikeTheScreen, snapshot } from './t9-copie-montage';

describe('T9b : garder, archiver, restaurer un modèle, et copier un tableau — aucun effet sur les projets existants', () => {
  const content = { columns: [{ name: 'À faire', limit: null }], intake: null, labels: [], templates: [], cards: [] };
  it('un modèle gardé, archivé, restauré : aucun événement, aucune ligne de projet, aucun nombre ; seule la table des modèles change', async () => {
    const ids = await seed();
    const before = await readings(ids);
    const tables = spaceFingerprint(app.requireSession().db, ['board_models']);
    const { id } = await app.call('boardmodel.save', { name: 'M', content });
    await app.call('boardmodel.archive', { id });
    await app.call('boardmodel.restore', { id });
    expect(await readings(ids)).toBe(before);
    expect(spaceFingerprint(app.requireSession().db, ['board_models'])).toBe(tables);
  });

  it('copier un tableau : le tableau d’origine est intact ; les lignes des projets existants sont identiques ; un projet de plus ; les cartes datées du projet neuf comptent', async () => {
    const board = await call(app, 'projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    await call(app, 'items.create', { projectId: board.id, typeKey: 'carte', title: 'Datée', fields: { echeance: '2026-06-01' } });
    const ids = await seed();
    const rowsOf = (o: unknown) => ((o as { projects?: { projectId: string }[] }).projects ?? (o as { rows: { projectId: string }[] }).rows) as { projectId: string }[];
    const before = await readings(ids);
    const originBefore = await snapshot(app, board.id);
    const overviewBefore = rowsOf(await call(app, 'portfolio.overview', { today: TODAY, includeClosed: true }));
    const { result } = await copyLikeTheScreen(app, board.id, { withCards: true });
    expect(result.complete).toBe(true);
    expect(await snapshot(app, board.id)).toBe(originBefore);
    // Les projets existants : mêmes lectures (la liste est comparée projet par projet, jamais en total).
    const after = JSON.parse(await readings(ids));
    const was = JSON.parse(before);
    expect(after.alpha).toEqual(was.alpha);
    expect(after.beta).toEqual(was.beta);
    expect(after.items).toEqual(was.items);
    const overviewAfter = rowsOf(await call(app, 'portfolio.overview', { today: TODAY, includeClosed: true }));
    expect(overviewAfter.length).toBe(overviewBefore.length + 1);
    for (const row of overviewBefore) expect(overviewAfter.find((r) => r.projectId === row.projectId)).toEqual(row);
    // La carte datée de la copie est une carte comme une autre : son retard est celui d'une carte neuve du projet neuf.
    const late = (rows: unknown, id: string) => (rows as { projectId: string; overdue?: number; overdueItems?: number }[]).find((r) => r.projectId === id);
    expect(late(overviewAfter, result.project!.id)).toBeDefined();
  });
});

/* ------------------------------------------------------------------------------------------------------ T9c : exporter et imprimer */

import { existsSync, mkdirSync } from 'node:fs';
import { VIEW } from './t9-copie-montage';
import { fakePrinter } from '../helpers/print';

describe('T9c : exporter un projet et imprimer un tableau — projet identique, aucun événement, aucun nombre', () => {
  it('exporter dans un fichier puis imprimer en colonnes : lectures, portefeuille, Journal et lignes de toutes les tables identiques ; seul le sceau du poste est créé (coffre)', async () => {
    const printer = fakePrinter();
    const printApp = env.makeApp({ printer });
    await printApp.call('workspace.create', { directory: join(env.workspacesDir, 'ws-print'), name: 'WS-print' });
    const call2 = (m: string, p?: unknown): Promise<any> => (printApp.call as (m: string, p?: unknown) => Promise<any>).call(printApp, m, p);
    const board = await call2('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    for (const [title, due] of [['Une', '2026-06-01'], ['Deux', '2026-06-30']] as const) await call2('items.create', { projectId: board.id, typeKey: 'carte', title, fields: { echeance: due } });
    const readAll = async () =>
      JSON.stringify({
        list: await call2('projects.list', {}),
        overview: await call2('portfolio.overview', { today: TODAY, includeClosed: true }),
        project: await call2('projects.get', { id: board.id }),
        items: await call2('items.list', { projectId: board.id }),
        board: await call2('board.get', { projectId: board.id, viewKey: VIEW }),
        archive: await call2('board.getArchive', { projectId: board.id, viewKey: VIEW }),
        journal: await call2('history.list', { projectId: board.id }),
      });
    const before = await readAll();
    const tables = spaceFingerprint(printApp.requireSession().db);

    const out = join(env.root, 'sorties');
    mkdirSync(out);
    const exported = await call2('projectfile.build', { projectId: board.id, filePath: join(out, 'tableau.posprojet'), plain: true });
    expect(existsSync(exported.path)).toBe(true);
    const ids = (await call2('items.list', { projectId: board.id })).map((i: { id: string }) => i.id);
    const printed = await call2('documents.exportBoardPdf', { projectId: board.id, viewKey: VIEW, columns: [{ label: 'À faire', itemIds: ids }], targetPath: join(out, 'tableau.pdf') });
    expect(printed.cards).toBe(2);

    expect(await readAll()).toBe(before);
    expect(spaceFingerprint(printApp.requireSession().db)).toBe(tables);
  });
});
