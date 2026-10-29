/**
 * K-LIBRE, étape 1 (UC-16, UC-37, UC-42) : colonnes libres sur tous les projets, sur l'API réelle et une base temporaire.
 * Le tableau range les cartes, il ne change jamais l'étape (D-66) : `board.placeCard` d'une carte à étapes ne touche ni `state`,
 * ni `rev`, ni `updated_*`, et rien du projet (cartes, passages permis, liste des projets, portefeuille) ne bouge.
 * Méthodes d'essai **publiées par l'API** (jamais une méthode fournie modifiée) ; la « Méthode simple » pour le crochet.
 * Cet essai tient la règle d'arbitrage de l'intervalle (choix 2) : `board.get` d'un tableau à étapes rend `mode` et `display`
 * inchangés et, en plus, `columns`, `placements` et `limits`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { rankFromIndex } from '../../src/core/domain/rank';
import { boardsMigrations, startColumnId } from '../../src/backend/modules/boards/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const VIEW = 'kanban';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIMPLE_STATES = ['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée'];

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

/** Méthode d'essai : la Méthode simple dont on retouche la définition (ex. une seconde vue Kanban). */
async function publishFrom(app: BackendApp, key: string, edit: (def: MethodDefinition) => void): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.6.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  edit(def);
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const simple = await app.call('projects.create', { name: 'Projet à étapes', methodKey: 'builtin.simple' });
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'builtin.board' });
  const card = (projectId: string, typeKey: string, title: string) => app.call('items.create', { projectId, typeKey, title });
  const a = await card(simple.id, 'action', 'Carte A');
  const b = await card(simple.id, 'action', 'Carte B');
  const l1 = await card(libre.id, 'carte', 'Libre 1');
  return { app, dir, simple, libre, a, b, l1, card };
}

const get = (app: BackendApp, projectId: string, viewKey = VIEW) => app.call('board.get', { projectId, viewKey });
const dbOf = (app: BackendApp) => app.requireSession().db;
const boardEvents = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 200 })).filter((e) => e.entityKind === 'board');

describe('K-LIBRE (a) : colonnes de départ à la création d’un projet', () => {
  it('« Méthode simple » : une colonne par étape, noms et ordre de la méthode, identifiants d’UUID, ni placement ni événement', async () => {
    const { app, simple } = await setup();
    const s = await get(app, simple.id);
    expect(s.columns.map((c) => c.label)).toEqual(SIMPLE_STATES);
    expect(s.columns.map((c) => c.rank)).toEqual([1, 2, 3, 4, 5].map(rankFromIndex));
    for (const c of s.columns) expect(c.id).toMatch(UUID);
    expect(new Set(s.columns.map((c) => c.id)).size).toBe(5);
    expect(s.placements).toEqual([]);
    expect(await boardEvents(app, simple.id)).toEqual([]);
  });

  it('identifiants calculés (décision A d’ORCH) : ceux de la migration pour la même étape, sans appel à newEntityId', async () => {
    const { app, simple } = await setup();
    const s = await get(app, simple.id);
    const def = await app.call('methods.get', { key: simple.methodKey, version: simple.methodVersion });
    const flow = def.definition.workflows[0]!;
    const view = def.definition.views.find((v) => v.key === s.viewKey)!;
    expect(view.kind).toBe('kanban');
    const expected = flow.states.map((st) => startColumnId(simple.id, s.viewKey, st.key));
    expect(s.columns.map((c) => c.id).sort()).toEqual([...expected].sort());
  });

  it('« Tableau libre » (cartes sans étapes) : aucune colonne créée', async () => {
    const { app, libre } = await setup();
    expect((await get(app, libre.id)).columns).toEqual([]);
  });

  it('une méthode à deux vues Kanban à étapes : des colonnes pour chacune', async () => {
    const { app } = await setup();
    await publishFrom(app, 'essai.deux', (def) => {
      def.views.push({ key: 'kanban2', label: 'Second tableau', kind: 'kanban', typeKeys: ['action'] } as never);
    });
    const p = await app.call('projects.create', { name: 'Deux tableaux', methodKey: 'essai.deux' });
    expect((await get(app, p.id, 'kanban')).columns.map((c) => c.label)).toEqual(SIMPLE_STATES);
    expect((await get(app, p.id, 'kanban2')).columns.map((c) => c.label)).toEqual(SIMPLE_STATES);
  });

  it('un projet dont la création est refusée ne laisse aucune colonne', async () => {
    const { app } = await setup();
    const before = dbOf(app).get<{ n: number }>('SELECT COUNT(*) AS n FROM board_columns')!.n;
    await rejected(app.call('projects.create', { name: '   ', methodKey: 'builtin.simple' }), 'VALIDATION');
    await rejected(app.call('projects.create', { name: 'X', methodKey: 'methode.inconnue' }), 'VALIDATION');
    expect(dbOf(app).get<{ n: number }>('SELECT COUNT(*) AS n FROM board_columns')!.n).toBe(before);
  });

  it('changement de méthode (UC-14) : les colonnes et les placements du projet ne sont ni touchés ni recréés', async () => {
    const { app, simple, a } = await setup();
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[3]!.id });
    const rows = () => ({
      columns: dbOf(app).all('SELECT * FROM board_columns WHERE project_id = ? ORDER BY id', simple.id),
      placements: dbOf(app).all('SELECT * FROM board_placements WHERE project_id = ? ORDER BY item_id', simple.id),
    });
    const before = rows();
    await publishFrom(app, 'essai.sans_etapes', (def) => {
      delete (def.objectTypes.find((t) => t.key === 'action') as { workflow?: string }).workflow;
      def.workflows = def.workflows.filter((w) => w.key !== 'action');
    });
    const p0 = (await app.call('projects.get', { id: simple.id })).project;
    await app.call('projects.migrate', { id: simple.id, rev: p0.rev, toVersion: '1.0.0', toKey: 'essai.sans_etapes', acceptDataLoss: true });
    expect(rows()).toEqual(before);
  });
});

describe('K-LIBRE (b) : board.get rend les colonnes et les placements de tout tableau', () => {
  it('tableau à étapes : mode libre, aucun réglage d’affichage, colonnes et limites rendues (les colonnes sont libres sur tous les projets)', async () => {
    const { app, simple } = await setup();
    const s = await get(app, simple.id);
    expect(s.mode).toBe('free');
    expect(s.display).toEqual([]);
    expect(s.columns).toHaveLength(5);
    expect(s.limits).toEqual([]);
  });
  it('tableau sans étapes neuf : mode libre, aucune colonne', async () => {
    const { app, libre } = await setup();
    expect(await get(app, libre.id)).toEqual({ projectId: libre.id, viewKey: VIEW, mode: 'free', columns: [], placements: [], display: [], limits: [] });
  });
});

describe('K-LIBRE (c) : ranger une carte à étapes ne change jamais son étape (D-66)', () => {
  it('state, rev, updated_*, passages permis, liste des projets et portefeuille identiques avant et après ; une ligne « carte rangée », aucune ligne de passage', async () => {
    const { app, simple, a, b } = await setup();
    const cols = (await get(app, simple.id)).columns;
    const snapshot = async () => ({
      items: await app.call('items.list', { projectId: simple.id }),
      transitions: await Promise.all([a, b].map((c) => app.call('items.availableTransitions', { id: c.id }))),
      projects: await app.call('projects.list', {}),
      portfolio: (await app.call('portfolio.overview', { today: '2026-10-20' })).rows.map(({ lastActivity: _l, ...row }) => row),
      done: await app.call('board.getDone', { projectId: simple.id }),
    });
    const before = await snapshot();
    const eventsBefore = (await app.call('history.list', { projectId: simple.id, limit: 200 })).length;
    const s = await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[3]!.id, rank: 'M' });
    expect(s.placements).toEqual([{ itemId: a.id, columnId: cols[3]!.id }]);
    const after = await snapshot();
    const { rank: _r, ...cardBefore } = before.items.find((i) => i.id === a.id)!;
    const { rank: _r2, ...cardAfter } = after.items.find((i) => i.id === a.id)!;
    expect(cardAfter).toEqual(cardBefore); // state, rev, updated_at, updated_by compris (seule la place `rank` change, par `items.reorder`)
    expect(after.items.find((i) => i.id === a.id)!.rank).toBe('M');
    expect(after.items.find((i) => i.id === a.id)!.state).toBe(before.items.find((i) => i.id === a.id)!.state);
    expect(after.items.find((i) => i.id === b.id)).toEqual(before.items.find((i) => i.id === b.id));
    expect(after.transitions).toEqual(before.transitions);
    expect(after.projects).toEqual(before.projects);
    expect(after.portfolio).toEqual(before.portfolio);
    expect(after.done).toEqual(before.done);
    const events = await app.call('history.list', { projectId: simple.id, limit: 200 });
    expect(events.length).toBe(eventsBefore + 2); // carte rangée + changement de place de D1A
    expect(events.filter((e) => e.entityKind === 'item' && e.action === 'transitioned')).toEqual([]);
    expect(events.filter((e) => e.entityKind === 'board').map((e) => e.action)).toEqual(['board.cardPlaced']);
  });

  it('rangée dans une colonne nommée « Terminée » : l’étape de la carte reste celle d’avant', async () => {
    const { app, simple, a } = await setup();
    const done = (await get(app, simple.id)).columns.find((c) => c.label === 'Terminée')!;
    const before = await app.call('items.get', { id: a.id });
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: done.id });
    expect(await app.call('items.get', { id: a.id })).toEqual(before);
  });

  it('la méthode n’a pas bougé : même empreinte, aucune version ni brouillon ; un passage refusé par la méthode l’est toujours, quelle que soit la colonne', async () => {
    const { app, simple, a } = await setup();
    const methodsBefore = await app.call('methods.list', {});
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.updateColumn', { projectId: simple.id, id: cols[0]!.id, label: 'Je démarre' });
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[3]!.id });
    expect(await app.call('methods.list', {})).toEqual(methodsBefore);
    const options = await app.call('items.availableTransitions', { id: a.id });
    const item = await app.call('items.get', { id: a.id });
    const forbidden = ['a_faire', 'en_cours', 'bloquee', 'terminee', 'annulee'].find((k) => k !== item.state && !options.some((o) => o.to === k));
    if (forbidden) await rejected(app.call('items.transition', { id: a.id, rev: item.rev, to: forbidden }), 'VALIDATION');
  });

  it('refus en français, rien d’écrit : carte supprimée, carte d’un autre projet, vue ou colonne inconnues, colonne d’un autre projet', async () => {
    const { app, simple, a, b } = await setup();
    const cols = (await get(app, simple.id)).columns;
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const otherCols = (await get(app, other.id)).columns;
    const gone = await app.call('items.get', { id: b.id });
    await app.call('items.delete', { id: b.id, rev: gone.rev });
    await rejected(app.call('board.placeCard', { itemId: b.id, viewKey: VIEW, columnId: cols[1]!.id }), 'IMMUTABLE');
    await rejected(app.call('board.placeCard', { itemId: a.id, viewKey: 'inconnue', columnId: cols[1]!.id }), 'NOT_FOUND');
    await rejected(app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: 'inconnue' }), 'NOT_FOUND');
    await rejected(app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: otherCols[1]!.id }), 'NOT_FOUND');
    await rejected(app.call('board.placeCard', { itemId: 'inconnue', viewKey: VIEW, columnId: cols[1]!.id }), 'NOT_FOUND');
    expect((await get(app, simple.id)).placements).toEqual([]);
    expect((await get(app, other.id)).placements).toEqual([]);
  });

  it('projet clôturé : ranger une carte et régler les colonnes sont refusés', async () => {
    const { app, simple, a } = await setup();
    const cols = (await get(app, simple.id)).columns;
    const p = (await app.call('projects.get', { id: simple.id })).project;
    await app.call('projects.close', { id: simple.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[1]!.id }), 'FORBIDDEN');
    await rejected(app.call('board.updateColumn', { projectId: simple.id, id: cols[1]!.id, label: 'Non' }), 'FORBIDDEN');
    await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'Non', rank: 'z' }), 'FORBIDDEN');
  });

  it('corbeille (A4) : une carte supprimée puis restaurée retrouve sa colonne ; une colonne retirée avec une carte supprimée dedans la range dans la destination', async () => {
    const { app, simple, a, b } = await setup();
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[3]!.id });
    await app.call('board.placeCard', { itemId: b.id, viewKey: VIEW, columnId: cols[3]!.id });
    const gone = await app.call('items.get', { id: a.id });
    await app.call('items.delete', { id: a.id, rev: gone.rev });
    expect((await get(app, simple.id)).placements.find((p) => p.itemId === a.id)!.columnId).toBe(cols[3]!.id);
    const del = await app.call('items.get', { id: a.id });
    await app.call('items.restore', { id: a.id, rev: del.rev });
    expect((await get(app, simple.id)).placements.find((p) => p.itemId === a.id)!.columnId).toBe(cols[3]!.id);
    // retrait de la colonne alors que la carte A est supprimée : le retrait la compte, elle arrive dans la destination
    const again = await app.call('items.get', { id: a.id });
    await app.call('items.delete', { id: a.id, rev: again.rev });
    const s = await app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[3]!.id, destinationId: cols[1]!.id, cardIds: [a.id, b.id] });
    expect(s.placements.map((p) => [p.itemId, p.columnId]).sort()).toEqual([a.id, b.id].map((id) => [id, cols[1]!.id]).sort());
    const back = await app.call('items.get', { id: a.id });
    await app.call('items.restore', { id: a.id, rev: back.rev });
    expect((await get(app, simple.id)).placements.find((p) => p.itemId === a.id)!.columnId).toBe(cols[1]!.id);
    const rows = dbOf(app).all<{ column_id: string }>('SELECT column_id FROM board_placements WHERE project_id = ?', simple.id);
    expect(rows.every((r) => (s.columns.some((c) => c.id === r.column_id)))).toBe(true);
  });
});

describe('K-LIBRE (d) : créer, renommer, déplacer, retirer sur un tableau à étapes', () => {
  it('créer : bornes de D1B inchangées (30 colonnes, 60 signes, 10 d’un coup)', async () => {
    const { app, simple } = await setup();
    const s = await app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: '  Revue  ', rank: 'zz' });
    expect(s.mode).toBe('free');
    expect(s.columns.map((c) => c.label)).toEqual([...SIMPLE_STATES, 'Revue']);
    await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'x'.repeat(61), rank: 'zz1' }), 'VALIDATION');
    await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: '   ', rank: 'zz2' }), 'VALIDATION');
    for (let i = 0; i < 24; i++) await app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: `C${i}`, rank: `zzz${rankFromIndex(i + 1)}` });
    expect((await get(app, simple.id)).columns).toHaveLength(30);
    expect((await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'Trente et une', rank: 'zzzz' }), 'VALIDATION')).message).toMatch(/30 colonnes au plus/);
  });

  it('retirer : première colonne refusée, destination obligatoire, liste de cartes comparée à l’ensemble réel ; la limite part avec la colonne', async () => {
    const { app, simple, a, b } = await setup();
    const cols = (await get(app, simple.id)).columns;
    await rejected(app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[0]!.id, cardIds: [] }), 'VALIDATION');
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[2]!.id });
    await app.call('board.placeCard', { itemId: b.id, viewKey: VIEW, columnId: cols[2]!.id });
    await app.call('board.setLimit', { projectId: simple.id, viewKey: VIEW, columnKey: cols[2]!.id, limit: 3 });
    expect((await get(app, simple.id)).limits).toEqual([{ columnKey: cols[2]!.id, limit: 3 }]);
    expect((await rejected(app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[2]!.id, cardIds: [a.id, b.id] }), 'VALIDATION')).message).toBe('La colonne « Bloquée » contient 2 cartes. Où les mettre ?');
    await rejected(app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[2]!.id, destinationId: cols[1]!.id, cardIds: [a.id] }), 'VALIDATION');
    const s = await app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[2]!.id, destinationId: cols[1]!.id, cardIds: [a.id, b.id] });
    expect(s.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Terminée', 'Annulée']);
    expect(s.placements.every((p) => p.columnId === cols[1]!.id)).toBe(true);
    expect(s.limits).toEqual([]);
    // aucune carte n'a changé d'étape
    expect((await app.call('items.get', { id: a.id })).state).toBe('a_faire');
  });

  it('renommer et déplacer : valeurs absolues, un événement par geste, aucun champ technique', async () => {
    const { app, simple } = await setup();
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.updateColumn', { projectId: simple.id, id: cols[1]!.id, label: 'Je m’en occupe', rank: 'zz' });
    const summaries = (await boardEvents(app, simple.id)).map((e) => (e.data as { summary: string }).summary);
    expect(summaries).toEqual(['Colonne « En cours » renommée « Je m’en occupe » et déplacée']);
    for (const e of await boardEvents(app, simple.id)) expect(e.changes).toEqual([]);
  });
});

describe('K-LIBRE (e) : réglage d’affichage et limites (étape 3)', () => {
  const GONE = 'Les colonnes de ce tableau sont à vous : masquer et regrouper n’existent plus, retirez ou déplacez la colonne.';
  it('setDisplay et resetDisplay refusés à l’origine, en français, rien d’écrit ; les réglages déjà stockés restent', async () => {
    const { app, simple } = await setup();
    dbOf(app).run(`INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'en_cours', 'Ancien nom', 1, NULL, NULL, 'x', 'x', 'x', 'x')`, simple.id, VIEW);
    const before = JSON.stringify([await get(app, simple.id), await boardEvents(app, simple.id)]);
    for (const patch of [{ label: 'En route' }, { hidden: true }, { mergedInto: 'a_faire' }, { rank: 'zz' }]) {
      const e = await rejected(app.call('board.setDisplay', { projectId: simple.id, viewKey: VIEW, stateKey: 'en_cours', ...patch }), 'VALIDATION');
      expect(e.message).toBe(GONE);
    }
    expect((await rejected(app.call('board.resetDisplay', { projectId: simple.id, viewKey: VIEW }), 'VALIDATION')).message).toBe(GONE);
    expect(JSON.stringify([await get(app, simple.id), await boardEvents(app, simple.id)])).toBe(before);
    expect(dbOf(app).all(`SELECT state_key, label, hidden FROM board_display WHERE project_id = ?`, simple.id)).toEqual([{ state_key: 'en_cours', label: 'Ancien nom', hidden: 1 }]);
  });
  it('setLimit par identifiant de colonne seulement : posée, retirée ; colonne d’un autre projet ou clé d’étape introuvables', async () => {
    const { app, simple } = await setup();
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const cols = (await get(app, simple.id)).columns;
    const otherCols = (await get(app, other.id)).columns;
    await app.call('board.setLimit', { projectId: simple.id, viewKey: VIEW, columnKey: cols[1]!.id, limit: 4 });
    expect((await get(app, simple.id)).limits).toEqual([{ columnKey: cols[1]!.id, limit: 4 }]);
    await app.call('board.setLimit', { projectId: simple.id, viewKey: VIEW, columnKey: cols[1]!.id, limit: null });
    expect((await get(app, simple.id)).limits).toEqual([]);
    await rejected(app.call('board.setLimit', { projectId: simple.id, viewKey: VIEW, columnKey: otherCols[1]!.id, limit: 2 }), 'NOT_FOUND');
    await rejected(app.call('board.setLimit', { projectId: simple.id, viewKey: VIEW, columnKey: 'en_cours', limit: 5 }), 'NOT_FOUND');
    expect((await get(app, simple.id)).limits).toEqual([]);
  });
});

describe('K-LIBRE (g) : droits par rôles prédéfinis et comptes à lecture limitée', () => {
  async function team() {
    const x = await setup();
    const status = await x.app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await x.app.call('access.presets')) {
      const acc = await x.app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await x.app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [x.simple, x.libre].map((project) => ({ kind: 'project' as const, projectId: project.id }));
      for (const scope of scopes) await x.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => x.app.call('access.selectAccount', { accountId: accounts[key]! });
    return { ...x, as, owner: status.currentAccount! };
  }

  it('Responsable et administrateur règlent ; Contributeur place sans régler ; Valideur change l’étape sans placer ni régler ; Observateur lit seulement', async () => {
    const { app, simple, a, as } = await team();
    await as('administrateur');
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'Admin', rank: 'zz' });
    await as('responsable-projet');
    await app.call('board.updateColumn', { projectId: simple.id, id: cols[1]!.id, label: 'Chef' });
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[1]!.id });
    await as('contributeur');
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[2]!.id, rank: 'M' });
    await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'Non', rank: 'zy' }), 'FORBIDDEN');
    await rejected(app.call('board.updateColumn', { projectId: simple.id, id: cols[1]!.id, label: 'Non' }), 'FORBIDDEN');
    await rejected(app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[2]!.id, destinationId: cols[1]!.id, cardIds: [a.id] }), 'FORBIDDEN');
    await as('valideur');
    expect((await get(app, simple.id)).columns.length).toBeGreaterThan(0);
    await rejected(app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[0]!.id }), 'FORBIDDEN');
    await rejected(app.call('board.updateColumn', { projectId: simple.id, id: cols[1]!.id, label: 'Non' }), 'FORBIDDEN');
    // le Valideur change l'étape par la fiche : le passage est une autre voie, essayée par `rules.spec.ts`
    expect((await app.call('items.availableTransitions', { id: a.id })).length).toBeGreaterThan(0);
    await as('observateur');
    expect((await get(app, simple.id)).columns.length).toBeGreaterThan(0);
    await rejected(app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[0]!.id }), 'FORBIDDEN');
    await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'Non', rank: 'zx' }), 'FORBIDDEN');
  });

  it('lecture limitée (type, objets, règle « @moi ») : board.get refusé avec le message habituel, aucun nom de colonne rendu', async () => {
    const { app, simple, a, owner } = await team();
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.updateColumn', { projectId: simple.id, id: cols[1]!.id, label: 'Secret' });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const byType = await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const byObject = await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: a.id } }]);
    const byRule = await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    for (const id of [byType, byObject, byRule]) {
      await app.call('access.selectAccount', { accountId: id });
      const e = await rejected(app.call('board.get', { projectId: simple.id, viewKey: VIEW }), 'FORBIDDEN');
      expect(JSON.stringify(e)).not.toMatch(/Secret|À faire|En cours/);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});

describe('K-LIBRE (h) : leçon 1 — le placement n’est cité qu’à qui lit la carte', () => {
  it('référence, titre et nom de colonne absents de l’historique du projet, de la synthèse du portefeuille et de l’export du Journal pour une carte non lue', async () => {
    const { app, simple, a, b } = await setup();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.updateColumn', { projectId: simple.id, id: cols[2]!.id, label: 'Colonne SECRETE' });
    const tia = await app.call('access.createAccount', { name: 'Tia' });
    const role = await app.call('access.createRole', {
      name: 'Rôle Tia',
      permissions: [
        { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId: simple.id } },
        { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: simple.id } },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: b.id } },
      ],
    });
    await app.call('access.assign', { accountId: tia.id, roleId: role.id, scope: WS });
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[2]!.id });
    const secrets = [a.ref, 'Carte A', 'Colonne SECRETE'];
    // contrôle positif : le propriétaire, lui, lit la référence et le nom de colonne dans l'historique du projet
    const ownerHistory = JSON.stringify(await app.call('history.list', { projectId: simple.id, limit: 200 }));
    expect(ownerHistory).toContain(a.ref);
    expect(ownerHistory).toContain('Colonne SECRETE');
    const summaryOf = async () => (await app.call('portfolio.overview', { today: '2026-10-20' })).rows.find((r) => r.projectId === simple.id)!.lastActivity?.summary ?? '';
    expect(await summaryOf()).toContain(a.ref); // le propriétaire lit tout
    await app.call('access.selectAccount', { accountId: tia.id });
    await rejected(app.call('items.get', { id: a.id }), 'FORBIDDEN');
    const history = JSON.stringify(await app.call('history.list', { projectId: simple.id, limit: 200 }));
    const portfolio = await summaryOf();
    const audit = JSON.stringify((await app.call('backup.auditQuery', { projectId: simple.id, limit: 200 }).catch(() => ({ events: [] }))));
    const csv = join(env.root, 'sorties');
    mkdirSync(csv, { recursive: true });
    const file = join(csv, 'journal.csv');
    let exported = '';
    try {
      await app.call('backup.auditExportCsv', { projectId: simple.id, destination: file, password: 'mot-de-passe-de-test' });
      const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
      exported = (await decryptPayload(file, { password: 'mot-de-passe-de-test' })).plain.toString('utf8');
    } catch {
      exported = ''; // compte sans droit d'export : rien n'est cité non plus
    }
    for (const secret of secrets) {
      expect(history, `historique : ${secret}`).not.toContain(secret);
      expect(portfolio, `portefeuille : ${secret}`).not.toContain(secret);
      expect(audit, `Journal : ${secret}`).not.toContain(secret);
      expect(exported, `export du Journal : ${secret}`).not.toContain(secret);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
  }, 60_000);
});

describe('K-LIBRE (demande 12) : un nom de colonne sans saut de ligne ni caractère de contrôle', () => {
  it('création, création en lot et renommage refusés à l’origine, rien d’écrit ; une colonne déjà nommée ainsi se lit telle quelle', async () => {
    const { app, simple } = await setup();
    const before = JSON.stringify(await get(app, simple.id));
    for (const bad of ['Deux\nlignes', 'a\u0000b', 'sép\u2028arateur']) {
      await rejected(app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: bad, rank: 'zz' }), 'VALIDATION');
      await rejected(app.call('board.createColumns', { projectId: simple.id, viewKey: VIEW, columns: [{ label: 'Bon', rank: 'zy' }, { label: bad, rank: 'zz' }] }), 'VALIDATION');
      await rejected(app.call('board.updateColumn', { projectId: simple.id, id: (await get(app, simple.id)).columns[0]!.id, label: bad }), 'VALIDATION');
    }
    expect(JSON.stringify(await get(app, simple.id))).toBe(before);
    // Lue telle quelle : aucune migration de nom (la ligne est posée directement, comme une colonne d'avant la règle).
    const col = (await get(app, simple.id)).columns[0]!;
    app.requireSession().db.run('UPDATE board_columns SET label = ? WHERE id = ?', 'Deux\nlignes', col.id);
    expect((await get(app, simple.id)).columns.find((c) => c.id === col.id)!.label).toBe('Deux\nlignes');
  });
});

describe('K-LIBRE (i) : leçon 2 — opérations forgées', () => {
  it('placeCard : carte d’un autre projet sans droit, colonne d’un autre projet, formes hostiles : refus, rien d’écrit', async () => {
    const { app, simple, a, libre, l1 } = await setup();
    const cols = (await get(app, simple.id)).columns;
    const before = JSON.stringify([await get(app, simple.id), await get(app, libre.id)]);
    for (const hostile of ['../x', '..\\x', '', 'x'.repeat(64), 'a\u0000b']) {
      await expect(app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: hostile })).rejects.toBeInstanceOf(PosError);
      await expect(app.call('board.placeCard', { itemId: hostile, viewKey: VIEW, columnId: cols[0]!.id })).rejects.toBeInstanceOf(PosError);
      await expect(app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[1]!.id, destinationId: cols[0]!.id, cardIds: [hostile] })).rejects.toBeInstanceOf(PosError);
    }
    // carte d'un autre projet et colonne de ce projet : la colonne est introuvable dans le projet de la carte
    await rejected(app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: cols[0]!.id }), 'NOT_FOUND');
    await rejected(app.call('board.removeColumn', { projectId: simple.id, viewKey: VIEW, id: cols[1]!.id, destinationId: cols[0]!.id, cardIds: [l1.id] }), 'VALIDATION');
    expect(JSON.stringify([await get(app, simple.id), await get(app, libre.id)])).toBe(before);
  });
});

describe('K-LIBRE (j) : export des données', () => {
  it('les colonnes de départ figurent dans l’export ; created_by et updated_by pseudonymisés dans l’export anonymisé', async () => {
    const { app, simple } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    await app.call('board.createColumn', { projectId: simple.id, viewKey: VIEW, label: 'Revue de Bernard', rank: 'zz' });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const PW = 'mot-de-passe-de-test';
    const tableOf = (doc: { tables: { name: string; rows: Record<string, unknown>[] }[] }, name: string) => doc.tables.find((t) => t.name === name)!;
    await app.call('backup.exportData', { destination: join(out, 'complet.json'), password: PW });
    const doc = JSON.parse((await decryptPayload(join(out, 'complet.json'), { password: PW })).plain.toString('utf8'));
    expect(tableOf(doc, 'board_columns').rows.map((r) => r.label)).toEqual(expect.arrayContaining([...SIMPLE_STATES, 'Revue de Bernard']));
    await app.call('backup.exportData', { destination: join(out, 'anonyme.json'), password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(join(out, 'anonyme.json'), { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    for (const r of tableOf(JSON.parse(raw), 'board_columns').rows) {
      expect(typeof r.created_by).toBe('string');
      expect(typeof r.updated_by).toBe('string');
    }
  });

  it('sauvegarde restaurée et espace rouvert : mêmes colonnes et mêmes placements', async () => {
    const { app, simple, a } = await setup();
    const cols = (await get(app, simple.id)).columns;
    await app.call('board.placeCard', { itemId: a.id, viewKey: VIEW, columnId: cols[3]!.id, rank: 'M' });
    const before = await get(app, simple.id);
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: 'mot-de-passe-de-test' });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: 'mot-de-passe-de-test' });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    expect(await get(again, simple.id)).toEqual(before);
  });
});

describe('K-LIBRE (k) : sauvegarde automatique d’avant migration', () => {
  it('produite avant boards.0004, restaurable ; l’espace restauré est migré à sa réouverture', async () => {
    env = testEnv();
    // Espace d'avant : le module `boards` à `boards.0003`, sans le crochet de colonnes de départ.
    const oldBoards = { ...BACKEND_MODULES.find((m) => m.id === 'boards')!, migrations: boardsMigrations.filter((m) => m.id !== 'boards.0004_free_columns'), afterProjectCreate: undefined };
    const oldModules = BACKEND_MODULES.map((m) => (m.id === 'boards' ? oldBoards : m));
    const before = env.makeApp({ modules: oldModules });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const project = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const card = await before.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Une action' });
    expect((await before.call('board.get', { projectId: project.id, viewKey: VIEW })).columns).toEqual([]);
    expect(await before.call('backup.listAutomatic')).toEqual([]);
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const autos = await after.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]).toMatchObject({ valid: true, pendingMigrations: ['boards.0004_free_columns'] });
    expect(autos[0]!.path).toMatch(/avant-migration-/);
    const migrated = await after.call('board.get', { projectId: project.id, viewKey: VIEW });
    expect(migrated.columns.map((c) => c.label)).toEqual(SIMPLE_STATES);
    expect(migrated.placements).toEqual([{ itemId: card.id, columnId: migrated.columns[0]!.id }]);
    expect((await after.call('items.get', { id: card.id })).state).toBe('a_faire');

    // La sauvegarde se restaure avec la version d'avant la migration : aucune colonne ...
    const restored = join(env.root, 'retour-arriere');
    await after.call('backup.restore', { path: autos[0]!.path, directory: restored });
    after.dispose();
    const old = env.makeApp({ modules: oldModules });
    await old.call('workspace.open', { directory: restored });
    expect((await old.call('board.get', { projectId: project.id, viewKey: VIEW })).columns).toEqual([]);
    old.dispose();
    // ... et la migration s'applique à sa réouverture : mêmes colonnes de départ (identifiants calculés), même placement.
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    const redone = await again.call('board.get', { projectId: project.id, viewKey: VIEW });
    expect(redone.columns).toEqual(migrated.columns);
    expect(redone.placements).toEqual(migrated.placements);
  });
});
