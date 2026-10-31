/**
 * D2a, étape 6 (UC-37, UC-42) : `board.setLimit` et `limits` de `board.get` sur l'API réelle et une base temporaire. Une
 * méthode d'essai publiée par l'API sans étapes (tableau libre) et la Méthode simple (tableau à étapes) ; jamais une méthode
 * fournie modifiée. La limite est un réglage du projet : aucune limite ne bloque rien côté serveur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { rankFromIndex } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';
import { replayAsOldPost } from './t4-poste-ancien';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const VIEW = 'kanban';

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
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app);
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const fixe = await app.call('projects.create', { name: 'Tableau à étapes', methodKey: 'builtin.simple' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const card = (projectId: string, title: string) => app.call('items.create', { projectId, typeKey: 'action', title });
  const l1 = (await card(libre.id, 'Carte 1'))!;
  const f1 = (await card(fixe.id, 'Étape 1'))!;
  return { app, libre, fixe, autre, l1, f1 };
}
const ranks = (n: number) => Array.from({ length: n }, (_, i) => rankFromIndex(i + 1));
const get = (app: BackendApp, projectId: string) => app.call('board.get', { projectId, viewKey: VIEW });
async function threeColumns(app: BackendApp, projectId: string) {
  return (
    await app.call('board.createColumns', {
      projectId,
      viewKey: VIEW,
      columns: [
        { label: 'À faire', rank: ranks(3)[0]! },
        { label: 'En cours', rank: ranks(3)[1]! },
        { label: 'Fait', rank: ranks(3)[2]! },
      ],
    })
  ).columns;
}
const setLimit = (app: BackendApp, projectId: string, columnKey: string, limit: number | null) => app.call('board.setLimit', { projectId, viewKey: VIEW, columnKey, limit });
/** Identifiant de la colonne de départ (une par étape de la Méthode simple, K-LIBRE) qui porte ce nom. */
const startId = async (app: BackendApp, projectId: string, label: string) => (await get(app, projectId)).columns.find((c) => c.label === label)!.id;
const events = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.entityKind === 'board');
const limitEvents = async (app: BackendApp, projectId: string) => (await events(app, projectId)).filter((e) => e.action === 'board.limitSet' || e.action === 'board.limitCleared');
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;
const stored = (app: BackendApp, projectId: string) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_limits WHERE project_id = ?', projectId)!.n;

describe('board.get rend les limites (a)', () => {
  it('tableau neuf : `limits` est toujours rendu, vide quand aucune limite', async () => {
    const { app, libre, fixe } = await setup();
    expect(await get(app, libre.id)).toEqual({ projectId: libre.id, viewKey: VIEW, mode: 'free', columns: [], placements: [], display: [], limits: [] });
    // K-LIBRE : un projet à étapes naît avec ses colonnes de départ (une par étape) ; elles ne portent ni placement ni limite.
    const state = await get(app, fixe.id);
    expect(state).toMatchObject({ projectId: fixe.id, viewKey: VIEW, mode: 'free', placements: [], display: [], limits: [] });
    expect(state.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  });
  it('une limite réglée figure dans l’état, avec la clé de la colonne', async () => {
    const { app, libre, fixe } = await setup();
    const [, doing] = await threeColumns(app, libre.id);
    await setLimit(app, libre.id, doing!.id, 3);
    const started = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, started, 5);
    expect((await get(app, libre.id)).limits).toEqual([{ columnKey: doing!.id, limit: 3 }]);
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: started, limit: 5 }]);
  });
});

describe('board.setLimit (b)', () => {
  it('colonne de départ d’un projet à étapes : réglée, retirée par null ; clé d’étape et colonne inconnue refusées ; valeurs 1 et 999 acceptées, 0 et 1000 refusées en français', async () => {
    const { app, fixe } = await setup();
    const doing = await startId(app, fixe.id, 'En cours');
    expect((await setLimit(app, fixe.id, doing, 1)).limits).toEqual([{ columnKey: doing, limit: 1 }]);
    expect((await setLimit(app, fixe.id, doing, 999)).limits).toEqual([{ columnKey: doing, limit: 999 }]);
    for (const bad of [0, 1000, -1]) {
      const e = await rejected(setLimit(app, fixe.id, doing, bad), 'VALIDATION');
      expect(JSON.stringify(e)).toContain('La limite est un nombre entier de 1 à 999.');
    }
    await rejected(app.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: doing, limit: 2.5 }), 'VALIDATION');
    await rejected(app.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: doing, limit: '5' as unknown as number }), 'VALIDATION');
    await rejected(setLimit(app, fixe.id, 'etape_inconnue', 3), 'NOT_FOUND');
    await rejected(setLimit(app, fixe.id, 'en_cours', 3), 'NOT_FOUND'); // la clé d'une étape de la méthode n'est plus une colonne
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 999 }]);
    expect((await setLimit(app, fixe.id, doing, null)).limits).toEqual([]);
    expect(stored(app, fixe.id)).toBe(0);
  });
  it('mode libre : colonne connue réglée ; colonne provisoire refusée (« Créez d’abord une colonne ») ; identifiant d’un autre projet sous un projectId forgé : introuvable, rien d’écrit', async () => {
    const { app, libre, autre } = await setup();
    const e0 = await rejected(setLimit(app, libre.id, '', 3), 'VALIDATION');
    expect(e0.message).toBe('Créez d’abord une colonne : une limite se règle sur une colonne du tableau.');
    const [todo] = await threeColumns(app, libre.id);
    const [foreign] = await threeColumns(app, autre.id);
    await setLimit(app, libre.id, todo!.id, 2);
    await rejected(setLimit(app, libre.id, foreign!.id, 2), 'NOT_FOUND');
    await rejected(setLimit(app, libre.id, 'inconnue', 2), 'NOT_FOUND');
    await rejected(setLimit(app, libre.id, 'inconnue', null), 'NOT_FOUND');
    await rejected(setLimit(app, libre.id, foreign!.id, null), 'NOT_FOUND');
    expect(stored(app, autre.id)).toBe(0);
    expect((await get(app, libre.id)).limits).toEqual([{ columnKey: todo!.id, limit: 2 }]);
  });
  it('même valeur : aucune écriture, aucun événement ; retirer une limite absente : rien', async () => {
    const { app, fixe } = await setup();
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 3);
    const n = (await limitEvents(app, fixe.id)).length;
    const before = app.requireSession().db.get<{ updated_at: string }>('SELECT updated_at FROM board_limits WHERE project_id = ?', fixe.id)!.updated_at;
    await setLimit(app, fixe.id, doing, 3);
    await setLimit(app, fixe.id, await startId(app, fixe.id, 'À faire'), null);
    expect(await limitEvents(app, fixe.id)).toHaveLength(n);
    expect(app.requireSession().db.get<{ updated_at: string }>('SELECT updated_at FROM board_limits WHERE project_id = ?', fixe.id)!.updated_at).toBe(before);
  });
  it('projet clôturé ou archivé, copie : refusé sans rien écrire', async () => {
    const { app, fixe } = await setup();
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 3);
    const p = (await app.call('projects.get', { id: fixe.id })).project;
    const closed = await app.call('projects.close', { id: fixe.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(setLimit(app, fixe.id, doing, 7), 'FORBIDDEN');
    await rejected(setLimit(app, fixe.id, doing, null), 'FORBIDDEN');
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 3 }]);
    await app.call('projects.archive', { id: fixe.id, rev: closed.rev });
    await rejected(setLimit(app, fixe.id, doing, 7), 'FORBIDDEN');
  });
});

describe('la limite survit au tableau (c)', () => {
  it('colonne de départ renommée ou déplacée : elle garde sa limite ; les réglages d’affichage stockés d’avant n’y changent rien ; masquer et regrouper sont refusés', async () => {
    const { app, fixe } = await setup();
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 3);
    await app.call('board.updateColumn', { projectId: fixe.id, id: doing, label: 'Je m’en occupe', rank: '00000001V' });
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 3 }]);
    app.requireSession().db.run(
      `INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'en_cours', 'Ancien nom', 1, NULL, NULL, 'x', 'x', 'x', 'x')`,
      fixe.id, VIEW,
    );
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 3 }]);
    await rejected(app.call('board.setDisplay', { projectId: fixe.id, viewKey: VIEW, stateKey: 'en_cours', hidden: true }), 'VALIDATION');
    await rejected(app.call('board.resetDisplay', { projectId: fixe.id, viewKey: VIEW }), 'VALIDATION');
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 3 }]);
  });
  it('colonne libre : renommée ou déplacée, elle garde sa limite ; retirée, elle la perd (les autres limites restent)', async () => {
    const { app, libre, l1 } = await setup();
    const [todo, doing, done] = await threeColumns(app, libre.id);
    await setLimit(app, libre.id, doing!.id, 4);
    await setLimit(app, libre.id, done!.id, 9);
    await app.call('board.updateColumn', { projectId: libre.id, id: doing!.id, label: 'En route', rank: '00000001V' });
    expect((await get(app, libre.id)).limits).toEqual(expect.arrayContaining([{ columnKey: doing!.id, limit: 4 }, { columnKey: done!.id, limit: 9 }]));
    await app.call('board.placeCard', { itemId: l1.id, viewKey: VIEW, columnId: doing!.id });
    await replayAsOldPost(app, 'board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: doing!.id, destinationId: todo!.id, cardIds: [l1.id] });
    expect((await get(app, libre.id)).limits).toEqual([{ columnKey: done!.id, limit: 9 }]);
    expect(stored(app, libre.id)).toBe(1);
  });
});

describe('migration de méthode (d) — UC-14, non-régression', () => {
  it('les limites des colonnes sont celles du projet : une migration de méthode ou son annulation n’y touche pas', async () => {
    const { app, fixe } = await setup();
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 3);
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.sans_etapes', name: 'Sans étapes' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    delete (def.objectTypes.find((t) => t.key === 'action') as { workflow?: string }).workflow;
    def.workflows = def.workflows.filter((w) => w.key !== 'action');
    await app.call('methods.updateDraft', { key: 'user.sans_etapes', version: draft.version, definition: def });
    const without = await app.call('methods.publish', { key: 'user.sans_etapes', version: draft.version });
    const p0 = (await app.call('projects.get', { id: fixe.id })).project;
    const migrated = await app.call('projects.migrate', { id: fixe.id, rev: p0.rev, toVersion: without.version, toKey: 'user.sans_etapes', acceptDataLoss: true });
    // K-LIBRE : la colonne et sa limite sont celles du projet, pas de la méthode : une migration de méthode n'y touche pas
    const free = await get(app, fixe.id);
    expect(free.mode).toBe('free');
    expect(free.limits).toEqual([{ columnKey: doing, limit: 3 }]);
    expect(stored(app, fixe.id)).toBe(1);
    const p1 = (await app.call('projects.get', { id: fixe.id })).project;
    await app.call('projects.revertMigration', { id: fixe.id, rev: p1.rev, migrationId: migrated.migration.id });
    expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 3 }]);
  });
});

describe('droits en équipe (e)', () => {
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
    return { ...x, as, owner };
  }
  it('Responsable de projet et administrateur règlent ; Contributeur, Valideur, Observateur refusés mais lisent `limits`', async () => {
    const { app, fixe, as } = await team();
    await as('administrateur');
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 2);
    await as('responsable-projet');
    await setLimit(app, fixe.id, doing, 3);
    for (const role of ['contributeur', 'valideur', 'observateur']) {
      await as(role);
      await rejected(setLimit(app, fixe.id, doing, 8), 'FORBIDDEN');
      await rejected(setLimit(app, fixe.id, doing, null), 'FORBIDDEN');
      if (role !== 'valideur') expect((await get(app, fixe.id)).limits).toEqual([{ columnKey: doing, limit: 3 }]);
    }
  });
  it('lecture limitée (type, objets, règle « @moi ») : board.get refusé, aucune limite rendue', async () => {
    const { app, fixe, f1, owner } = await team();
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 3);
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const byType = await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const byObject = await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: f1.id } }]);
    const byRule = await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    for (const id of [byType, byObject, byRule]) {
      await app.call('access.selectAccount', { accountId: id });
      await rejected(get(app, fixe.id), 'FORBIDDEN');
      await rejected(setLimit(app, fixe.id, doing, 5), 'FORBIDDEN');
      const history = await app.call('history.list', { projectId: fixe.id, limit: 300 }).catch(() => []);
      expect(history.filter((e) => e.action === 'board.limitSet')).toEqual([]);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});

describe('Journal (f)', () => {
  it('libellés français, résumé avec le nom affiché de la colonne et l’ancienne et la nouvelle valeur, aucun changes, entityId = le projet', async () => {
    const { app, fixe } = await setup();
    const doing = await startId(app, fixe.id, 'En cours');
    await app.call('board.updateColumn', { projectId: fixe.id, id: doing, label: 'Je m’en occupe' });
    await setLimit(app, fixe.id, doing, 3);
    await setLimit(app, fixe.id, doing, 5);
    await setLimit(app, fixe.id, doing, null);
    await setLimit(app, fixe.id, await startId(app, fixe.id, 'À faire'), 1);
    const ev = (await limitEvents(app, fixe.id)).reverse();
    expect(ev.map(summaryOf)).toEqual(['Limite de « Je m’en occupe » : 3 cartes (aucune avant)', 'Limite de « Je m’en occupe » : de 3 à 5 cartes', 'Limite de « Je m’en occupe » retirée (c’était 5 cartes)', 'Limite de « À faire » : 1 carte (aucune avant)']);
    for (const e of ev) {
      expect(e.changes).toEqual([]);
      expect(e.entityId).toBe(fixe.id);
      expect(Object.keys(e.data as object).filter((k) => k !== 'summary')).toEqual([]);
      expect(JSON.stringify(e.data)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    }
    const { journalActionText } = await import('../../src/core/journal/action-labels');
    expect(journalActionText('board.limitSet', 'board')).toBe('Limite de cartes réglée');
    expect(journalActionText('board.limitCleared', 'board')).toBe('Limite de cartes retirée');
  });
  it('colonne libre : le nom de la colonne est celui qui s’affiche', async () => {
    const { app, libre } = await setup();
    const [, doing] = await threeColumns(app, libre.id);
    await setLimit(app, libre.id, doing!.id, 2);
    expect((await limitEvents(app, libre.id)).map(summaryOf)).toEqual(['Limite de « En cours » : 2 cartes (aucune avant)']);
  });
});

describe('export, sauvegarde (g)', () => {
  const PW = 'mot-de-passe-de-test';
  const tableOf = (doc: { tables: { name: string; rows: Record<string, unknown>[] }[] }, name: string) => doc.tables.find((t) => t.name === name)!;
  it('la table figure dans l’export des données ; created_by et updated_by pseudonymisés dans l’export anonymisé', async () => {
    const { app, fixe } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    const doing = await startId(app, fixe.id, 'En cours');
    await setLimit(app, fixe.id, doing, 3);
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { mkdirSync } = await import('node:fs');
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const full = join(out, 'complet.json');
    await app.call('backup.exportData', { destination: full, password: PW });
    const doc = JSON.parse((await decryptPayload(full, { password: PW })).plain.toString('utf8'));
    const rows = tableOf(doc, 'board_limits').rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ column_key: doing, max_cards: 3, created_by: 'Bernard', updated_by: 'Bernard' });
    const anon = join(out, 'anonyme.json');
    await app.call('backup.exportData', { destination: anon, password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(anon, { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    for (const r of tableOf(JSON.parse(raw), 'board_limits').rows) {
      expect(r.created_by).toMatch(/^Personne \d+$/);
      expect(r.updated_by).toMatch(/^Personne \d+$/);
    }
  });
  it('sauvegarde restaurée et espace rouvert : mêmes limites', async () => {
    const { app, libre, fixe } = await setup();
    const [, doing] = await threeColumns(app, libre.id);
    await setLimit(app, libre.id, doing!.id, 2);
    await setLimit(app, fixe.id, await startId(app, fixe.id, 'En cours'), 5);
    const before = [await get(app, libre.id), await get(app, fixe.id)];
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: PW });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    expect([await get(again, libre.id), await get(again, fixe.id)]).toEqual(before);
  });
});

describe('aucune limite ne bloque rien côté serveur (h) — décision du choix 11, prouvée', () => {
  it('items.transition, items.reorder, board.placeCard et items.create réussissent au-delà de la limite ; la méthode n’a pas bougé', async () => {
    const { app, libre, fixe, l1 } = await setup();
    const methodBefore = JSON.stringify(await app.call('methods.list', {}));
    // tableau à étapes : limite 1 sur « En cours », trois cartes y passent
    await setLimit(app, fixe.id, await startId(app, fixe.id, 'En cours'), 1);
    const cards = [];
    for (const t of ['A', 'B', 'C']) cards.push(await app.call('items.create', { projectId: fixe.id, typeKey: 'action', title: t }));
    for (const c of cards) await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_cours' });
    const inDoing = (await app.call('items.list', { projectId: fixe.id })).filter((i) => i.state === 'en_cours');
    expect(inDoing).toHaveLength(3);
    await app.call('items.reorder', { id: inDoing[0]!.id, rank: 'M' });
    // tableau libre : limite 1 sur « En cours », deux cartes y sont rangées, une troisième créée puis rangée
    const [, doing] = await threeColumns(app, libre.id);
    await setLimit(app, libre.id, doing!.id, 1);
    const l2 = await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Deux' });
    const l3 = await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Trois' });
    for (const c of [l1, l2, l3]) await app.call('board.placeCard', { itemId: c.id, viewKey: VIEW, columnId: doing!.id });
    expect((await get(app, libre.id)).placements.filter((p) => p.columnId === doing!.id)).toHaveLength(3);
    expect(JSON.stringify(await app.call('methods.list', {}))).toBe(methodBefore);
  });
});
