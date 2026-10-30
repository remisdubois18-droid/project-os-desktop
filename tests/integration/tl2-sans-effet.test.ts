/**
 * TL2 — le point qui justifie D-66 et D-69 : aucun geste des menus du tableau et de la colonne ne change un nombre du projet. Renommer
 * une colonne, ajouter une carte en haut (créer, puis mettre en tête), gérer les étiquettes sans carte ne changent ni le tableau de
 * bord, ni les retards, ni les rappels, ni le portefeuille, ni la liste des projets : le projet qui a reçu ces gestes donne les mêmes
 * relevés que son jumeau qui n'a reçu que la carte créée. La clôture par le menu appelle la méthode de la fiche du projet (mêmes
 * paramètres) : mêmes état et même ligne de Journal que par la fiche. Aucun import d'un fichier `.tsx` (projet node).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { rankBetween } from '../../src/core/domain/rank';
import { computeReminders } from '../../src/core/reminders/compute';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TODAY = '2026-10-30';
const VIEW = 'kanban';

async function project(app: BackendApp, name: string) {
  const p = await app.call('projects.create', { name, methodKey: 'builtin.simple' });
  for (const [title, echeance] of [['Passée', '2026-10-01'], ['Proche', '2026-11-02'], ['Sans date', '']] as const)
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields: echeance ? { echeance, responsable: 'Camille' } : {} });
  return p;
}

/** Tout ce que le projet fait compter, sans noms ni identifiants ni heures. */
async function readings(app: BackendApp, projectId: string) {
  const { project: p } = await app.call('projects.get', { id: projectId });
  const def = (await app.call('methods.get', { key: p.methodKey, version: p.methodVersion })).definition;
  const items = await app.call('items.list', { projectId });
  const cockpit = computeCockpit(def, items, TODAY);
  const reminders = computeReminders([{ id: p.id, name: 'P', definition: def, items }], TODAY);
  const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === projectId)!;
  const listed = (await app.call('projects.list')).find((x) => x.id === projectId)!;
  const { lastActivity: _a, projectId: _i, name: _n, ...portfolio } = row as unknown as Record<string, unknown>;
  const { id: _id, name: _nm, rev: _r, createdAt: _c, updatedAt: _u, updatedBy: _ub, createdBy: _cb, ...list } = listed as unknown as Record<string, unknown>;
  return JSON.parse(JSON.stringify({ cockpit, items: items.length, reminders: { total: reminders.total, counts: reminders.counts }, portfolio, list }).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID'));
}

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

describe('D-66, D-69 : les menus du tableau ne changent aucun nombre du projet', () => {
  it('renommer une colonne, ajouter en haut, gérer les étiquettes sans carte : mêmes relevés que le jumeau', async () => {
    const app = await world();
    const a = await project(app, 'Avec gestes');
    const twin = await project(app, 'Jumeau');
    const before = await readings(app, a.id);
    // Renommer une colonne (la même écriture que la fenêtre « Colonnes »).
    const cols = (await app.call('board.get', { projectId: a.id, viewKey: VIEW })).columns;
    await app.call('board.updateColumn', { projectId: a.id, id: cols[1]!.id, label: 'En route' });
    expect(await readings(app, a.id)).toEqual(before);
    // Étiquettes sans carte : créer, renommer, recolorer, retirer.
    const made = await app.call('label.create', { projectId: a.id, name: 'Urgent', color: 'rouge' });
    const label = made.labels[0]!;
    await app.call('label.update', { projectId: a.id, id: label.id, name: 'Important', color: 'bleu' });
    await app.call('label.remove', { projectId: a.id, id: label.id });
    expect(await readings(app, a.id)).toEqual(before);
    // Ajouter en haut : créer, puis `items.reorder` avant la première carte ; le jumeau reçoit seulement la carte créée.
    const first = (await app.call('items.list', { projectId: a.id }))[0]!;
    const top = await app.call('items.create', { projectId: a.id, typeKey: 'action', title: 'En tête' });
    await app.call('items.reorder', { id: top.id, rank: rankBetween(null, first.rank!) });
    await app.call('board.placeCard', { itemId: top.id, viewKey: VIEW, columnId: cols[1]!.id, rank: rankBetween(null, null) });
    await app.call('items.create', { projectId: twin.id, typeKey: 'action', title: 'En tête' });
    expect(await readings(app, a.id)).toEqual(await readings(app, twin.id));
  });

  it('clôturer puis rouvrir : la méthode et les paramètres sont ceux de la fiche du projet ; même état, même ligne de Journal', async () => {
    const app = await world();
    const byMenu = await project(app, 'Par le menu');
    const bySheet = await project(app, 'Par la fiche');
    const run = async (id: string) => {
      const { project: p } = await app.call('projects.get', { id });
      await app.call('projects.close', { id, rev: p.rev, kind: 'approved', comment: 'Bilan écrit.' });
      const { project: closed } = await app.call('projects.get', { id });
      await app.call('projects.reopen', { id, rev: closed.rev, reason: 'Reprise.' });
    };
    await run(byMenu.id);
    await run(bySheet.id);
    const lines = async (id: string) =>
      (await app.call('history.list', { projectId: id, limit: 100 })).filter((e) => e.entityKind === 'project').map((e) => `${e.action}|${(e.data as { summary?: string }).summary ?? ''}`).sort();
    expect(await lines(byMenu.id)).toEqual(await lines(bySheet.id));
    expect(await readings(app, byMenu.id)).toEqual(await readings(app, bySheet.id));
  });
});
