/**
 * D1B, étape 2 (UC-16, UC-37, UC-42) : module `boards` sur l'API réelle et une base temporaire. Deux méthodes d'essai
 * **publiées par l'API** (jamais une méthode fournie modifiée) : une dont le type n'a pas de flux (tableau libre), et la
 * Méthode simple telle quelle (tableau à étapes). Colonnes libres, rangement des cartes, réglage d'affichage, droits en
 * équipe, Journal, export anonymisé, sauvegarde, migration de méthode (UC-14, non-régression) et méthode inchangée (UC-13).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { rankBetween, rankFromIndex } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const VIEW = 'kanban';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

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

/** Méthode d'essai « libre » : la Méthode vierge dont le type n'a plus de flux (la vue Kanban reste valide, étape 1). */
async function publishFree(app: BackendApp, key = 'essai.libre'): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  await publishFree(app);
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const fixe = await app.call('projects.create', { name: 'Tableau à étapes', methodKey: 'builtin.simple' });
  const cardOf = (p: Project, title: string) => app.call('items.create', { projectId: p.id, typeKey: 'action', title });
  const [l1, l2, l3] = [await cardOf(libre, 'Carte 1'), await cardOf(libre, 'Carte 2'), await cardOf(libre, 'Carte 3')];
  const f1 = await cardOf(fixe, 'Étape 1');
  return { app, dir, libre, fixe, l1: l1!, l2: l2!, l3: l3!, f1 };
}

const ranks = (n: number) => Array.from({ length: n }, (_, i) => rankFromIndex(i + 1));
const get = (app: BackendApp, projectId: string) => app.call('board.get', { projectId, viewKey: VIEW });
async function threeColumns(app: BackendApp, projectId: string) {
  const s = await app.call('board.createColumns', {
    projectId,
    viewKey: VIEW,
    columns: [
      { label: 'À faire', rank: ranks(3)[0]! },
      { label: 'En cours', rank: ranks(3)[1]! },
      { label: 'Fait', rank: ranks(3)[2]! },
    ],
  });
  return s.columns;
}
const eventsOf = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 200 })).filter((e) => e.entityKind === 'board');

describe('board.get (a)', () => {
  it('tableau libre neuf : mode libre, aucune colonne, aucun placement', async () => {
    const { app, libre } = await setup();
    // D2a : `board.get` rend aussi `limits` (vide quand aucune limite).
    expect(await get(app, libre.id)).toEqual({ projectId: libre.id, viewKey: VIEW, mode: 'free', columns: [], placements: [], display: [], limits: [] });
  });
  it('tableau à étapes neuf : mode fixe, aucun réglage', async () => {
    const { app, fixe } = await setup();
    // K-LIBRE : un projet à étapes naît avec ses colonnes de départ (une par étape) ; ni placement ni réglage.
    const state = await get(app, fixe.id);
    expect(state).toMatchObject({ projectId: fixe.id, viewKey: VIEW, mode: 'fixed', placements: [], display: [], limits: [] });
    expect(state.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  });
  it('vue inconnue, vue qui n’est pas un tableau ou projet inconnu : NOT_FOUND', async () => {
    const { app, libre } = await setup();
    await rejected(app.call('board.get', { projectId: libre.id, viewKey: 'inconnue' }), 'NOT_FOUND');
    await rejected(app.call('board.get', { projectId: libre.id, viewKey: 'liste' }), 'NOT_FOUND');
    await rejected(app.call('board.get', { projectId: 'projet-inconnu', viewKey: VIEW }), 'NOT_FOUND');
  });
});

describe('colonnes libres (b)', () => {
  it('createColumn : identifiant de forme d’UUID, rang, bornes ; le nom est rogné ; les doublons sont permis', async () => {
    const { app, libre } = await setup();
    const s = await app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: '  Idées  ', rank: 'V' });
    expect(s.mode).toBe('free');
    expect(s.columns).toHaveLength(1);
    expect(s.columns[0]).toMatchObject({ label: 'Idées', rank: 'V' });
    expect(s.columns[0]!.id).toMatch(UUID);
    // double appel : deux colonnes distinctes (doublons de nom permis, choix 6 i)
    const again = await app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Idées', rank: 'W' });
    expect(again.columns.map((c) => c.label)).toEqual(['Idées', 'Idées']);
    expect(new Set(again.columns.map((c) => c.id)).size).toBe(2);
  });
  it('tableau à étapes : la création de colonne n’est plus refusée (K-LIBRE : colonnes libres sur tous les projets)', async () => {
    const { app, fixe } = await setup();
    const s = await app.call('board.createColumn', { projectId: fixe.id, viewKey: VIEW, label: 'Neuve', rank: 'V' });
    expect(s.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée', 'Neuve']);
  });
  it('libellé vide ou trop long, rang mal formé, plafond de 30 colonnes : refusés sans rien écrire', async () => {
    const { app, libre } = await setup();
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: '   ', rank: 'V' }), 'VALIDATION');
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'x'.repeat(61), rank: 'V' }), 'VALIDATION');
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Ok', rank: '../x' }), 'VALIDATION');
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Ok', rank: '' }), 'VALIDATION');
    expect((await get(app, libre.id)).columns).toEqual([]);
    for (let i = 0; i < 30; i++) await app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: `C${i}`, rank: rankFromIndex(i + 1) });
    const e = await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Trente et une', rank: 'z' }), 'VALIDATION');
    expect(e.message).toMatch(/30 colonnes au plus/);
    expect((await get(app, libre.id)).columns).toHaveLength(30);
  });
  it('projet clôturé ou archivé : refusé sans rien écrire', async () => {
    const { app, libre } = await setup();
    await threeColumns(app, libre.id);
    const before = await eventsOf(app, libre.id);
    const p = (await app.call('projects.get', { id: libre.id })).project;
    const closed = await app.call('projects.close', { id: libre.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Après', rank: 'z' }), 'FORBIDDEN');
    await rejected(app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'Après', rank: 'z' }] }), 'FORBIDDEN');
    const col = (await get(app, libre.id)).columns[0]!;
    await rejected(app.call('board.updateColumn', { projectId: libre.id, id: col.id, label: 'Autre' }), 'FORBIDDEN');
    await rejected(app.call('board.placeCard', { itemId: (await app.call('items.list', { projectId: libre.id }))[0]!.id, viewKey: VIEW, columnId: col.id }), 'FORBIDDEN');
    expect((await get(app, libre.id)).columns).toHaveLength(3);
    expect(await eventsOf(app, libre.id)).toHaveLength(before.length);
    await app.call('projects.archive', { id: libre.id, rev: closed.rev });
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Après', rank: 'z' }), 'FORBIDDEN');
  });
  it('createColumns : une seule transaction, une seule ligne au Journal, tout ou rien', async () => {
    const { app, libre } = await setup();
    const s = await app.call('board.createColumns', {
      projectId: libre.id,
      viewKey: VIEW,
      columns: [
        { label: 'À faire', rank: ranks(3)[0]! },
        { label: 'En cours', rank: ranks(3)[1]! },
        { label: 'Fait', rank: ranks(3)[2]! },
      ],
    });
    expect(s.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Fait']);
    expect(new Set(s.columns.map((c) => c.id)).size).toBe(3);
    s.columns.forEach((c) => expect(c.id).toMatch(UUID));
    const events = await eventsOf(app, libre.id);
    expect(events).toHaveLength(1);
    expect((events[0]!.data as { summary: string }).summary).toBe('Colonnes « À faire », « En cours » et « Fait » ajoutées');
    // plafond compté sur l'ensemble : 28 colonnes de plus font 31 → rien du tout
    for (let i = 0; i < 27; i++) await app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: `X${i}`, rank: rankFromIndex(10 + i) });
    const e = await rejected(
      app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'A', rank: 'a1' }, { label: 'B', rank: 'a2' }, { label: 'C', rank: 'a3' }, { label: 'D', rank: 'a4' }] }),
      'VALIDATION',
    );
    expect(e.message).toMatch(/30 colonnes au plus/);
    expect((await get(app, libre.id)).columns).toHaveLength(30);
    // 0 ou 11 colonnes : refusé par le contrat
    await rejected(app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [] }), 'VALIDATION');
    await rejected(app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: Array.from({ length: 11 }, (_, i) => ({ label: `L${i}`, rank: `a${i}` })) }), 'VALIDATION');
  });
  it('createColumns : un libellé invalide dans la liste fait tout refuser', async () => {
    const { app, libre } = await setup();
    await rejected(app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'Bon', rank: 'V' }, { label: '  ', rank: 'W' }] }), 'VALIDATION');
    expect((await get(app, libre.id)).columns).toEqual([]);
  });
});

describe('modifier, ranger, retirer (c)', () => {
  it('updateColumn : nom et rang ; sans changement, aucune écriture ni événement', async () => {
    const { app, libre } = await setup();
    const [a, b] = await threeColumns(app, libre.id);
    const before = (await eventsOf(app, libre.id)).length;
    const renamed = await app.call('board.updateColumn', { projectId: libre.id, id: b!.id, label: '  Je m’en occupe ' });
    expect(renamed.columns.find((c) => c.id === b!.id)!.label).toBe('Je m’en occupe');
    const first = rankBetween(null, a!.rank);
    const moved = await app.call('board.updateColumn', { projectId: libre.id, id: b!.id, rank: first });
    expect(moved.columns.map((c) => c.label)).toEqual(['Je m’en occupe', 'À faire', 'Fait']);
    expect((await eventsOf(app, libre.id)).length).toBe(before + 2);
    await app.call('board.updateColumn', { projectId: libre.id, id: b!.id, label: 'Je m’en occupe', rank: first });
    expect((await eventsOf(app, libre.id)).length).toBe(before + 2);
    await rejected(app.call('board.updateColumn', { projectId: libre.id, id: b!.id, label: '' }), 'VALIDATION');
    await rejected(app.call('board.updateColumn', { projectId: libre.id, id: b!.id }), 'VALIDATION');
    await rejected(app.call('board.updateColumn', { projectId: libre.id, id: 'inconnue', label: 'X' }), 'NOT_FOUND');
  });

  it('removeColumn : colonne vide retirée ; la première colonne est refusée', async () => {
    const { app, libre } = await setup();
    const [a, , c] = await threeColumns(app, libre.id);
    const e = await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: a!.id, cardIds: [] }), 'VALIDATION');
    expect(e.message).toBe('La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.');
    const s = await app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, cardIds: [] });
    expect(s.columns.map((x) => x.label)).toEqual(['À faire', 'En cours']);
  });

  it('removeColumn : non vide sans destination refusée (le message dit combien), avec destination les cartes — supprimées comprises — y vont', async () => {
    const { app, libre, l1, l2, l3 } = await setup();
    const [, b, c] = await threeColumns(app, libre.id);
    for (const card of [l1, l2, l3]) await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: c!.id });
    const gone = await app.call('items.get', { id: l3.id });
    await app.call('items.delete', { id: l3.id, rev: gone.rev });
    const e = await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, cardIds: [l1.id, l2.id, l3.id] }), 'VALIDATION');
    expect(e.message).toBe('La colonne « Fait » contient 3 cartes. Où les mettre ?');
    expect((await get(app, libre.id)).columns).toHaveLength(3);
    const s = await app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: b!.id, cardIds: [l1.id, l2.id, l3.id] });
    expect(s.columns.map((x) => x.label)).toEqual(['À faire', 'En cours']);
    expect(s.placements.map((p) => [p.itemId, p.columnId]).sort()).toEqual([l1, l2, l3].map((x) => [x.id, b!.id]).sort());
    // la carte supprimée puis restaurée ne pointe pas dans le vide
    const del = await app.call('items.get', { id: l3.id });
    await app.call('items.restore', { id: l3.id, rev: del.rev });
    expect((await get(app, libre.id)).placements.find((p) => p.itemId === l3.id)!.columnId).toBe(b!.id);
  });

  it('removeColumn : liste de cartes différente de l’ensemble (en trop, oubliée) ou destination invalide : refusée, rien d’écrit', async () => {
    const { app, libre, l1, l2, l3 } = await setup();
    const [a, b, c] = await threeColumns(app, libre.id);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: c!.id });
    await app.call('board.placeCard', { itemId: l2.id, viewKey: VIEW, columnId: c!.id });
    const before = JSON.stringify(await get(app, libre.id));
    const eventsBefore = (await eventsOf(app, libre.id)).length;
    const stale = 'La colonne « Fait » a changé depuis que vous l’avez affichée : rouvrez la fenêtre et recommencez.';
    expect((await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: b!.id, cardIds: [l1.id] }), 'VALIDATION')).message).toBe(stale);
    expect((await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: b!.id, cardIds: [l1.id, l2.id, l3.id] }), 'VALIDATION')).message).toBe(stale);
    await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: c!.id, cardIds: [l1.id, l2.id] }), 'VALIDATION');
    await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: 'inconnue', cardIds: [l1.id, l2.id] }), 'VALIDATION');
    // plus de 500 cartes : refusé par le contrat, jamais coupé
    await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: a!.id, cardIds: Array.from({ length: 501 }, (_, i) => `c${i}`) }), 'VALIDATION');
    expect(JSON.stringify(await get(app, libre.id))).toBe(before);
    expect((await eventsOf(app, libre.id)).length).toBe(eventsBefore);
  });

  it('destination d’un autre projet ou d’un autre tableau refusée ; colonne d’un autre projet sous un projectId forgé : introuvable, rien d’écrit', async () => {
    const { app, libre, l1 } = await setup();
    await publishFree(app, 'essai.libre2');
    const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre2' });
    const [, , c] = await threeColumns(app, libre.id);
    const otherCols = await threeColumns(app, autre.id);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: c!.id });
    await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: otherCols[1]!.id, cardIds: [l1.id] }), 'VALIDATION');
    // projectId forgé : l'identifiant de colonne est celui du projet « libre », le projectId annoncé est « autre »
    await rejected(app.call('board.removeColumn', { projectId: autre.id, viewKey: VIEW, id: c!.id, destinationId: otherCols[1]!.id, cardIds: [l1.id] }), 'NOT_FOUND');
    await rejected(app.call('board.updateColumn', { projectId: autre.id, id: c!.id, label: 'Forgé' }), 'NOT_FOUND');
    const s = await get(app, libre.id);
    expect(s.columns.map((x) => x.label)).toEqual(['À faire', 'En cours', 'Fait']);
    expect(s.placements).toHaveLength(1);
    expect((await get(app, autre.id)).columns.map((x) => x.label)).toEqual(['À faire', 'En cours', 'Fait']);
  });
});

describe('placer une carte (d)', () => {
  it('carte posée avec son rang ; rev, updated_at, updated_by de la carte inchangés ; aucune étape écrite', async () => {
    const { app, libre, l1 } = await setup();
    const [, b] = await threeColumns(app, libre.id);
    const before = await app.call('items.get', { id: l1.id });
    const s = await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id, rank: 'M' });
    expect(s.placements).toEqual([{ itemId: l1.id, columnId: b!.id }]);
    const after = await app.call('items.get', { id: l1.id });
    expect(after).toMatchObject({ rev: before.rev, updatedAt: before.updatedAt, updatedBy: before.updatedBy, state: null, rank: 'M' });
  });
  it('carte d’un type à étapes : rangée sans toucher à son étape (K-LIBRE, D-66 : aucune règle de passage en jeu)', async () => {
    const { app, fixe, f1 } = await setup();
    const before = await app.call('items.get', { id: f1.id });
    // une colonne inconnue reste refusée ; une colonne du tableau range la carte, l'étape ne bouge pas
    await rejected(app.call('board.placeCard', { itemId: f1.id, viewKey: VIEW, columnId: 'nimporte' }), 'NOT_FOUND');
    expect(await app.call('items.get', { id: f1.id })).toEqual(before);
    const done = (await get(app, fixe.id)).columns.find((c) => c.label === 'Terminée')!;
    await app.call('board.placeCard', { itemId: f1.id, viewKey: VIEW, columnId: done.id });
    expect(await app.call('items.get', { id: f1.id })).toEqual(before);
    expect((await get(app, fixe.id)).placements).toEqual([{ itemId: f1.id, columnId: done.id }]);
  });
  it('carte supprimée, d’un autre projet, d’un type absent de la vue, ou colonne d’un autre projet : refusées', async () => {
    const { app, libre, l1, l2 } = await setup();
    await publishFree(app, 'essai.libre2');
    const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre2' });
    const autreCard = await app.call('items.create', { projectId: autre.id, typeKey: 'action', title: 'Ailleurs' });
    const [, b] = await threeColumns(app, libre.id);
    const gone = await app.call('items.get', { id: l2.id });
    await app.call('items.delete', { id: l2.id, rev: gone.rev });
    await rejected(app.call('board.placeCard', { itemId: l2.id, viewKey: VIEW, columnId: b!.id }), 'IMMUTABLE');
    await rejected(app.call('board.placeCard', { itemId: autreCard.id, viewKey: VIEW, columnId: b!.id }), 'NOT_FOUND');
    await rejected(app.call('board.placeCard', { itemId: 'inconnue', viewKey: VIEW, columnId: b!.id }), 'NOT_FOUND');
    await rejected(app.call('board.placeCard', { itemId: l1.id, viewKey: 'inconnue', columnId: b!.id }), 'NOT_FOUND');
    expect((await get(app, libre.id)).placements).toEqual([]);
  });
  it('même colonne et même rang : aucune écriture, aucun événement ; changement de colonne avec rang : deux événements ; sans rang : un seul', async () => {
    const { app, libre, l1, l2 } = await setup();
    const [, b, c] = await threeColumns(app, libre.id);
    const count = async () => (await app.call('history.list', { limit: 500 })).length;
    let n = await count();
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id });
    expect(await count()).toBe(n + 1);
    n = await count();
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id });
    expect(await count()).toBe(n);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id, rank: 'M' });
    expect(await count()).toBe(n + 1); // même colonne, nouveau rang : la place seule (item/reordered)
    n = await count();
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id, rank: 'M' });
    expect(await count()).toBe(n);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: c!.id, rank: 'N' });
    expect(await count()).toBe(n + 2); // placement + changement de place de D1A
    const kinds = (await app.call('history.list', { limit: 2 })).map((e) => `${e.entityKind}/${e.action}`).sort();
    expect(kinds).toEqual(['board/board.cardPlaced', 'item/reordered']);
    void l2;
  });
  it('carte sans placement : première colonne ; carte placée dans une colonne retirée : lue dans la première, aucune ligne orpheline', async () => {
    const { app, libre, l1, l2 } = await setup();
    const [a, , c] = await threeColumns(app, libre.id);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: c!.id });
    await app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: a!.id, cardIds: [l1.id] });
    const s = await get(app, libre.id);
    const rows = app.requireSession().db.all<{ column_id: string }>('SELECT column_id FROM board_placements');
    expect(rows.every((r) => s.columns.some((col) => col.id === r.column_id))).toBe(true);
    void l2;
  });
});

describe('réglage d’affichage (e)', () => {
  const display = async (app: BackendApp, projectId: string) => (await get(app, projectId)).display;
  it('renommer, masquer, déplacer, regrouper une étape connue ; valeurs absolues', async () => {
    const { app, fixe } = await setup();
    let s = await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: '  Je m’en occupe ' });
    expect(s.mode).toBe('fixed');
    expect(s.display).toEqual([{ stateKey: 'en_cours', label: 'Je m’en occupe', hidden: false, rank: null, mergedInto: null }]);
    s = await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', hidden: true });
    expect(s.display.find((d) => d.stateKey === 'annulee')).toMatchObject({ hidden: true });
    s = await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'terminee', rank: '00000001V' });
    expect(s.display.find((d) => d.stateKey === 'terminee')).toMatchObject({ rank: '00000001V' });
    s = await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', hidden: false });
    s = await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', mergedInto: 'terminee' });
    expect(s.display.find((d) => d.stateKey === 'annulee')).toMatchObject({ mergedInto: 'terminee', hidden: false });
    // nom vide = retour au nom de la méthode
    s = await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: '   ' });
    expect(s.display.find((d) => d.stateKey === 'en_cours')!.label).toBeNull();
    // même valeur : aucun événement
    const n = (await eventsOf(app, fixe.id)).length;
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', mergedInto: 'terminee' });
    expect((await eventsOf(app, fixe.id)).length).toBe(n);
  });
  it('étape inconnue refusée ; tableau libre refusé ; masquer la colonne de départ refusé', async () => {
    const { app, libre, fixe } = await setup();
    await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'fantome', label: 'X' }), 'VALIDATION');
    await rejected(app.call('board.setDisplay', { projectId: libre.id, viewKey: VIEW, stateKey: 'a_faire', label: 'X' }), 'VALIDATION');
    const e = await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'a_faire', hidden: true }), 'VALIDATION');
    expect(e.message).toBe('La colonne « À faire » reçoit les cartes nouvelles : elle ne peut pas être masquée.');
    await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'x'.repeat(61) }), 'VALIDATION');
    expect(await display(app, fixe.id)).toEqual([]);
  });
  it('regroupement : chaîne, cycle, vers soi, vers une colonne masquée refusés', async () => {
    const { app, fixe } = await setup();
    const set = (stateKey: string, o: Record<string, unknown>) => app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey, ...o } as never);
    await rejected(set('annulee', { mergedInto: 'annulee' }), 'VALIDATION');
    await set('annulee', { mergedInto: 'terminee' });
    await rejected(set('terminee', { mergedInto: 'en_cours' }), 'VALIDATION'); // accueille déjà
    await rejected(set('bloquee', { mergedInto: 'annulee' }), 'VALIDATION'); // chaîne
    await set('bloquee', { hidden: true });
    await rejected(set('en_cours', { mergedInto: 'bloquee' }), 'VALIDATION'); // hôte masqué
    await rejected(set('a_faire', { mergedInto: 'terminee' }), 'VALIDATION'); // la colonne de départ n'est pas accueillie
    await rejected(set('terminee', { hidden: true }), 'VALIDATION'); // accueille
  });
  it('resetDisplay n’efface que ce tableau (un autre projet garde ses réglages)', async () => {
    const { app, fixe } = await setup();
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Mien' });
    await app.call('board.setDisplay', { projectId: other.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Autre' });
    const s = await app.call('board.resetDisplay', { projectId: fixe.id, viewKey: VIEW });
    expect(s.display).toEqual([]);
    expect((await get(app, other.id)).display).toHaveLength(1);
    const events = await eventsOf(app, fixe.id);
    expect((events[0]!.data as { summary: string }).summary).toBe('Colonnes de la méthode rétablies');
    const n = events.length;
    await app.call('board.resetDisplay', { projectId: fixe.id, viewKey: VIEW });
    expect((await eventsOf(app, fixe.id)).length).toBe(n);
  });
});

describe('la méthode n’a pas bougé (f) — UC-10 et UC-13, non-régressions', () => {
  it('même empreinte, aucune version ni brouillon né ; un passage refusé par la méthode l’est toujours colonne renommée ou regroupée', async () => {
    const { app, fixe, f1 } = await setup();
    const versionsBefore = await app.call('methods.list', {});
    const projectBefore = (await app.call('projects.get', { id: fixe.id })).project;
    const checksumBefore = (await app.call('methods.get', { key: projectBefore.methodKey, version: projectBefore.methodVersion })).checksum;
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'terminee', label: 'Fini' });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', mergedInto: 'terminee' });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'bloquee', hidden: true });
    await app.call('board.resetDisplay', { projectId: fixe.id, viewKey: VIEW });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Je m’en occupe' });
    const projectAfter = (await app.call('projects.get', { id: fixe.id })).project;
    expect([projectAfter.methodKey, projectAfter.methodVersion, projectAfter.rev]).toEqual([projectBefore.methodKey, projectBefore.methodVersion, projectBefore.rev]);
    expect((await app.call('methods.get', { key: projectBefore.methodKey, version: projectBefore.methodVersion })).checksum).toBe(checksumBefore);
    expect(JSON.stringify(await app.call('methods.list', {}))).toBe(JSON.stringify(versionsBefore));
    // Le passage « À faire » → « Terminée » est-il déclaré ? Le même verdict qu'avant les réglages.
    const options = await app.call('items.availableTransitions', { id: f1.id });
    const verdictBefore = JSON.stringify(options);
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'terminee', label: 'Renommée' });
    expect(JSON.stringify(await app.call('items.availableTransitions', { id: f1.id }))).toBe(verdictBefore);
    const item = await app.call('items.get', { id: f1.id });
    const forbiddenTarget = ['a_faire', 'en_cours', 'bloquee', 'terminee', 'annulee'].find((k) => k !== 'a_faire' && !options.some((o) => o.to === k));
    if (forbiddenTarget) await rejected(app.call('items.transition', { id: item.id, rev: item.rev, to: forbiddenTarget }), 'VALIDATION');
  });
});

describe('migration de méthode (j) — UC-14, non-régression', () => {
  /** Copie publiée de la Méthode simple dont le type « action » n'a plus de flux. */
  async function publishWithoutFlow(app: BackendApp, key = 'user.sans_etapes') {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name: 'Sans étapes' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    delete (def.objectTypes.find((t) => t.key === 'action') as { workflow?: string }).workflow;
    def.workflows = def.workflows.filter((w) => w.key !== 'action');
    await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
    return app.call('methods.publish', { key, version: draft.version });
  }
  const stored = (app: BackendApp, table: string, projectId: string) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE project_id = ?`, projectId)!.n;

  it('à étapes avec réglages → copie sans étapes : cartes sans étape, tableau libre, réglages conservés et ignorés ; puis → copie qui retrouve un flux : le tableau à étapes revient avec ses réglages, les colonnes libres sont conservées et ignorées', async () => {
    const { app, fixe, f1 } = await setup();
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Je m’en occupe' });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', hidden: true });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'terminee', rank: '00000001V' });
    const settings = (await get(app, fixe.id)).display;
    expect(settings).toHaveLength(3);

    const without = await publishWithoutFlow(app);
    const p0 = (await app.call('projects.get', { id: fixe.id })).project;
    await app.call('projects.migrate', { id: fixe.id, rev: p0.rev, toVersion: without.version, toKey: 'user.sans_etapes', acceptDataLoss: true });
    expect((await app.call('items.get', { id: f1.id })).state).toBeNull();
    const free = await get(app, fixe.id);
    expect(free.mode).toBe('free');
    expect(free.display).toEqual([]); // les réglages de l'autre mode ne sont pas rendus ...
    expect(stored(app, 'board_display', fixe.id)).toBe(3); // ... mais restent stockés, aucune ligne effacée
    // K-LIBRE : les 5 colonnes de départ du projet restent (la migration de méthode n'y touche pas) ; deux colonnes s'y ajoutent.
    const created = await app.call('board.createColumns', { projectId: fixe.id, viewKey: VIEW, columns: [{ label: 'À voir', rank: 'G' }, { label: 'Vu', rank: 'P' }] });
    await app.call('board.placeCard', { itemId: f1.id, viewKey: VIEW, columnId: created.columns.find((c) => c.label === 'Vu')!.id });
    await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Non' }), 'VALIDATION');
    expect(stored(app, 'board_display', fixe.id)).toBe(3);

    // Constat : une colonne libre écrite au Journal du projet rend l'annulation automatique de la migration impossible (noyau :
    // « le projet a été modifié depuis la migration »). Le retour se fait alors par une migration vers une copie qui a un flux.
    const p1 = (await app.call('projects.get', { id: fixe.id })).project;
    const [record] = await app.call('projects.migrations', { id: fixe.id });
    expect(record!.revertible).toBe(false);
    await rejected(app.call('projects.revertMigration', { id: fixe.id, rev: p1.rev, migrationId: record!.id }), 'CONFLICT');

    const back = await app.call('methods.createDraft', { from: { key: 'user.sans_etapes', version: without.version }, key: 'user.retour', name: 'Retour aux étapes' });
    const backDef = structuredClone(back.definition) as MethodDefinition;
    const simple = (await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' })).definition as MethodDefinition;
    backDef.workflows = [...backDef.workflows, structuredClone(simple.workflows.find((w) => w.key === 'action')!)];
    backDef.objectTypes.find((t) => t.key === 'action')!.workflow = 'action';
    await app.call('methods.updateDraft', { key: 'user.retour', version: back.version, definition: backDef });
    const withFlow = await app.call('methods.publish', { key: 'user.retour', version: back.version });
    await app.call('projects.migrate', { id: fixe.id, rev: p1.rev, toVersion: withFlow.version, toKey: 'user.retour', acceptDataLoss: true });
    expect((await app.call('items.get', { id: f1.id })).state).toBe('a_faire'); // l'étape de départ du nouveau flux
    const again = await get(app, fixe.id);
    expect(again.mode).toBe('fixed');
    expect(again.display).toEqual(settings); // réglages intacts
    // K-LIBRE : toutes les colonnes du projet sont rendues (cinq de départ, deux créées), à étapes ou non ; rien n'est perdu
    expect(again.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée', 'À voir', 'Vu']);
    expect(stored(app, 'board_columns', fixe.id)).toBe(7);
    expect(stored(app, 'board_placements', fixe.id)).toBe(1);
  });

  it('annulation de la migration avant toute écriture au tableau : le tableau à étapes revient avec ses réglages, les cartes retrouvent leur étape', async () => {
    const { app, fixe, f1 } = await setup();
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Je m’en occupe' });
    const fi = await app.call('items.get', { id: f1.id });
    await app.call('items.transition', { id: f1.id, rev: fi.rev, to: 'en_cours' });
    const without = await publishWithoutFlow(app);
    const p0 = (await app.call('projects.get', { id: fixe.id })).project;
    const migrated = await app.call('projects.migrate', { id: fixe.id, rev: p0.rev, toVersion: without.version, toKey: 'user.sans_etapes', acceptDataLoss: true });
    expect((await get(app, fixe.id)).mode).toBe('free');
    const p1 = (await app.call('projects.get', { id: fixe.id })).project;
    const reverted = await app.call('projects.revertMigration', { id: fixe.id, rev: p1.rev, migrationId: migrated.migration.id });
    expect([reverted.methodKey, reverted.methodVersion]).toEqual([p0.methodKey, p0.methodVersion]); // la méthode d'avant la migration
    expect((await app.call('items.get', { id: f1.id })).state).toBe('en_cours'); // l'instantané de la migration rend l'étape
    const back = await get(app, fixe.id);
    expect(back.mode).toBe('fixed');
    expect(back.display).toEqual([{ stateKey: 'en_cours', label: 'Je m’en occupe', hidden: false, rank: null, mergedInto: null }]);
  });
});

describe('droits en équipe (g)', () => {
  async function team() {
    const x = await setup();
    const { app, libre, fixe } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const owner = status.currentAccount!;
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [libre, fixe].map((project) => ({ kind: 'project' as const, projectId: project.id }));
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! });
    return { ...x, as, owner, accounts };
  }

  it('Responsable de projet et administrateur règlent ; Contributeur place les cartes sans régler ; Valideur ni l’un ni l’autre ; Observateur lit seulement', async () => {
    const { app, libre, fixe, l1, as } = await team();
    await as('administrateur');
    const cols = await threeColumns(app, libre.id);
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Admin' });

    await as('responsable-projet');
    await app.call('board.updateColumn', { projectId: libre.id, id: cols[1]!.id, label: 'Chef' });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Chef' });
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: cols[1]!.id });

    await as('contributeur');
    expect((await get(app, libre.id)).columns).toHaveLength(3);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: cols[2]!.id, rank: 'M' });
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Non', rank: 'z' }), 'FORBIDDEN');
    await rejected(app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'Non', rank: 'z' }] }), 'FORBIDDEN');
    await rejected(app.call('board.updateColumn', { projectId: libre.id, id: cols[1]!.id, label: 'Non' }), 'FORBIDDEN');
    await rejected(app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: cols[2]!.id, destinationId: cols[1]!.id, cardIds: [l1.id] }), 'FORBIDDEN');
    await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Non' }), 'FORBIDDEN');
    await rejected(app.call('board.resetDisplay', { projectId: fixe.id, viewKey: VIEW }), 'FORBIDDEN');

    await as('valideur');
    expect((await get(app, libre.id)).columns).toHaveLength(3);
    await rejected(app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: cols[0]!.id }), 'FORBIDDEN');
    await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Non' }), 'FORBIDDEN');

    await as('observateur');
    expect((await get(app, libre.id)).columns).toHaveLength(3);
    expect((await get(app, fixe.id)).display).toHaveLength(1);
    await rejected(app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: cols[0]!.id }), 'FORBIDDEN');
    await rejected(app.call('board.createColumn', { projectId: libre.id, viewKey: VIEW, label: 'Non', rank: 'z' }), 'FORBIDDEN');
  });

  it('lecture limitée (type, objets, règle « @moi ») : board.get refusé, aucun placement ni nom de colonne rendu ; l’historique du projet ne rend pas les réglages', async () => {
    const { app, libre, fixe, l1, l2, as, owner } = await team();
    const cols = await threeColumns(app, libre.id);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: cols[1]!.id });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Secret' });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const byType = await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const byObject = await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: l1.id } }]);
    const byRule = await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    for (const id of [byType, byObject, byRule]) {
      await app.call('access.selectAccount', { accountId: id });
      const e = await rejected(app.call('board.get', { projectId: libre.id, viewKey: VIEW }), 'FORBIDDEN');
      expect(JSON.stringify(e)).not.toMatch(/Secret|À faire|En cours/);
      await rejected(app.call('board.get', { projectId: fixe.id, viewKey: VIEW }), 'FORBIDDEN');
      // l'historique du projet ne rend aucun événement de colonne ou de réglage
      const history = await app.call('history.list', { projectId: libre.id, limit: 200 }).catch(() => []);
      const board = history.filter((ev) => ev.entityKind === 'board');
      for (const ev of board) expect(ev.entityId).not.toBe(libre.id);
      const fixedHistory = await app.call('history.list', { projectId: fixe.id, limit: 200 }).catch(() => []);
      expect(fixedHistory.filter((ev) => ev.entityKind === 'board')).toEqual([]);
      void l2;
    }
    // Un compte qui lit l'historique du projet mais une seule carte : ni création, ni renommage, ni retrait, ni réglage de
    // colonne ; seul le placement de la carte qu'il lit (le nom de la colonne où est sa carte : limite écrite).
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('board.updateColumn', { projectId: libre.id, id: cols[0]!.id, label: 'Renommée en secret' });
    await app.call('board.placeCard', { itemId: l2.id, viewKey: VIEW, columnId: cols[2]!.id });
    const historian = await scoped('Historien', [
      { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'project', projectId: libre.id } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: l1.id } },
    ]);
    await app.call('access.selectAccount', { accountId: historian });
    const seen = (await app.call('history.list', { projectId: libre.id, limit: 200 })).filter((ev) => ev.entityKind === 'board');
    expect(seen.every((ev) => ev.action === 'board.cardPlaced' && ev.entityId === l1.id)).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
    expect(JSON.stringify(seen)).not.toContain('Renommée en secret');
    expect(JSON.stringify(seen)).not.toContain(l2.ref);
    await rejected(app.call('board.get', { projectId: libre.id, viewKey: VIEW }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    void as;
  });
});

describe('Journal (h)', () => {
  it('libellés français, data.summary clair, aucun champ technique ; entityId : le projet pour les réglages, la carte pour un placement', async () => {
    const { app, libre, fixe, l1 } = await setup();
    const [a, b, c] = await threeColumns(app, libre.id);
    await app.call('board.updateColumn', { projectId: libre.id, id: b!.id, label: 'Je m’en occupe' });
    await app.call('board.updateColumn', { projectId: libre.id, id: b!.id, rank: rankBetween(null, a!.rank) });
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: c!.id });
    await app.call('board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: c!.id, destinationId: a!.id, cardIds: [l1.id] });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'En route' });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'annulee', hidden: true });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'bloquee', mergedInto: 'terminee' });
    await app.call('board.resetDisplay', { projectId: fixe.id, viewKey: VIEW });

    const libreEvents = await eventsOf(app, libre.id);
    const summaries = libreEvents.map((e) => (e.data as { summary: string }).summary);
    expect(summaries).toEqual(
      expect.arrayContaining([
        'Colonnes « À faire », « En cours » et « Fait » ajoutées',
        'Colonne « En cours » renommée « Je m’en occupe »',
        'Colonne « Je m’en occupe » déplacée',
        `${l1.ref} placée dans « Fait »`,
        'Colonne « Fait » retirée ; sa carte est dans « À faire »',
      ]),
    );
    const fixedSummaries = (await eventsOf(app, fixe.id)).map((e) => (e.data as { summary: string }).summary);
    expect(fixedSummaries).toEqual(
      expect.arrayContaining([
        'Colonne « En cours » renommée « En route »',
        'Colonne « Annulée » masquée',
        'Colonne « Bloquée » regroupée avec « Terminée »',
        'Colonnes de la méthode rétablies',
      ]),
    );
    for (const e of [...libreEvents, ...(await eventsOf(app, fixe.id))]) {
      expect(e.changes, e.action).toEqual([]);
      const data = e.data as Record<string, unknown>;
      expect(Object.keys(data).filter((k) => k !== 'summary' && k !== 'ref' && k !== 'title')).toEqual([]);
      expect(JSON.stringify(data)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    }
    // le placement est dans l'historique de la carte, les réglages dans celui du projet
    const cardEvents = await app.call('history.list', { entityId: l1.id });
    expect(cardEvents.some((e) => e.entityKind === 'board')).toBe(true);
    expect(libreEvents.filter((e) => e.action === 'board.cardPlaced').every((e) => e.entityId === l1.id)).toBe(true);
    expect(libreEvents.filter((e) => e.action !== 'board.cardPlaced').every((e) => e.entityId === libre.id)).toBe(true);
    // jamais l'action brute au Journal : tous les libellés sont déclarés
    const { journalActionText } = await import('../../src/core/journal/action-labels');
    for (const e of [...libreEvents, ...(await eventsOf(app, fixe.id))]) expect(journalActionText(e.action, e.entityKind), e.action).not.toMatch(/board\./);
  });
});

describe('export, sauvegarde (i)', () => {
  const PW = 'mot-de-passe-de-test';
  const tableOf = (doc: { tables: { name: string; rows: Record<string, unknown>[] }[] }, name: string) => doc.tables.find((t) => t.name === name)!;

  it('les trois tables figurent dans l’export des données ; created_by et updated_by pseudonymisés table par table dans l’export anonymisé', async () => {
    const { app, libre, fixe, l1 } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    const [, b] = await threeColumns(app, libre.id);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Chez nous' });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { mkdirSync } = await import('node:fs');
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });

    const full = join(out, 'complet.json');
    await app.call('backup.exportData', { destination: full, password: PW });
    const doc = JSON.parse((await decryptPayload(full, { password: PW })).plain.toString('utf8'));
    // K-LIBRE : les colonnes de départ du projet à étapes, créées avant l'équipe, figurent aussi dans l'export (auteur du poste) ;
    // les lignes écrites par Bernard sont celles du tableau libre.
    for (const t of ['board_columns', 'board_placements', 'board_display']) {
      const rows = tableOf(doc, t).rows.filter((r) => t !== 'board_columns' || r.project_id === libre.id);
      expect(rows.length, t).toBeGreaterThan(0);
      expect(rows.every((r) => r.created_by === 'Bernard' && r.updated_by === 'Bernard'), t).toBe(true);
    }
    expect(tableOf(doc, 'board_columns').rows.filter((r) => r.project_id === libre.id).map((r) => r.label)).toEqual(['À faire', 'En cours', 'Fait']);
    expect(tableOf(doc, 'board_columns').rows.filter((r) => r.project_id === fixe.id).map((r) => r.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);

    const anon = join(out, 'anonyme.json');
    await app.call('backup.exportData', { destination: anon, password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(anon, { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    const doc2 = JSON.parse(raw);
    for (const t of ['board_columns', 'board_placements', 'board_display']) {
      // K-LIBRE : les colonnes de départ ont pour auteur la personne qui exporte (non pseudonymisée) ; seules les lignes de Bernard le sont
      const rows = tableOf(doc2, t).rows.filter((r) => t !== 'board_columns' || r.project_id === libre.id);
      expect(rows.length, t).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.created_by, t).toMatch(/^Personne \d+$/);
        expect(r.updated_by, t).toMatch(/^Personne \d+$/);
      }
    }
  });

  it('sauvegarde restaurée et espace rouvert : mêmes colonnes, mêmes placements, mêmes réglages', async () => {
    const { app, libre, fixe, l1, l2 } = await setup();
    const [a, b] = await threeColumns(app, libre.id);
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: b!.id, rank: 'M' });
    await app.call('board.placeCard', { itemId: l2.id, viewKey: VIEW, columnId: a!.id });
    await app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Chez nous' });
    const stateBefore = [await get(app, libre.id), await get(app, fixe.id)];
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: PW });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    expect([await get(again, libre.id), await get(again, fixe.id)]).toEqual(stateBefore);
  });
});
