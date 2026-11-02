/**
 * T10c : les cases des listes à cocher. Le texte d'une case se cherche (le titre de sa liste aide à couvrir les autres mots sans faire
 * trouver une case seul) ; ni l'état coché, ni le responsable, ni l'échéance ne sont cherchés. Droit : `items.get` **et**
 * `checklist.list` sur la carte. Jumeaux : un compte qui lit la carte sans sa liste à cocher ne trouve jamais un mot d'une case, ni
 * en ligne ni en nombre. Aucun essai ne dépend du jour ; aucun total de tout le produit n'est figé.
 */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SearchResult } from '../../src/core/contracts/api/search';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { SEARCH_SORTS } from '../../src/core/domain/search-rank';
import { runCardCopy, type CopyCall, type CopyRights } from '../../src/renderer/features/projects/views/card-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});
const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const seen = (r: SearchResult) => ({ hits: r.hits.map((h) => ({ kind: h.kind, title: h.title, ref: h.ref, state: h.state, project: h.projectName, snippet: h.snippet, field: h.snippetField })), total: r.total, more: r.more, capped: r.capped });
const ALL: CopyRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true };
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function espace() {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return acc;
}

describe('t10c — cases (mode individuel)', () => {
  it('une case est trouvée (carte, extrait, famille) ; l’état coché, le responsable et l’échéance ne se cherchent pas ; renommée : le nouveau texte seul ; retirée : plus trouvée', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte sans rapport' });
    const c = await app.call('checklist.add', { itemId: carte.id, text: 'Commander les cartons de déménagement' });
    const caseId = c.lists[0]!.entries[0]!.id;
    const r = await run(app, 'cartons');
    expect(r.hits).toMatchObject([{ kind: 'case', itemId: carte.id, id: caseId, title: 'Carte sans rapport', ref: carte.ref, projectName: 'Projet', snippetField: 'case' }]);
    expect(r.hits[0]!.snippet).toContain('cartons');
    // La carte n'est pas trouvée par le mot de sa case, et inversement.
    expect((await run(app, 'cartons', { kinds: ['card'] })).total).toBe(0);
    expect((await run(app, 'cartons', { kinds: ['case'] })).total).toBe(1);
    expect((await run(app, 'sans rapport', { kinds: ['case'] })).total).toBe(0);
    // Cochée : toujours trouvée (l'état coché n'est pas un champ).
    await app.call('checklist.toggle', { id: caseId, done: true });
    expect((await run(app, 'cartons')).total).toBe(1);
    expect((await run(app, 'cochée')).total).toBe(0);
    // Renommée : seul le nouveau texte est trouvé. Retirée : plus trouvée.
    await app.call('checklist.rename', { id: caseId, text: 'Appeler le transporteur' });
    expect((await run(app, 'cartons')).total).toBe(0);
    expect((await run(app, 'transporteur')).total).toBe(1);
    await app.call('checklist.remove', { id: caseId });
    expect((await run(app, 'transporteur')).total).toBe(0);
  });

  it('plusieurs listes d’une même carte : une ligne par case ; le titre de la liste aide à couvrir les mots mais ne fait jamais trouver une case seul', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Déménagement' });
    const courses = (await app.call('checklist.addList', { itemId: carte.id, title: 'Courses' })).lists[0]!;
    const papiers = (await app.call('checklist.addList', { itemId: carte.id, title: 'Papiers' })).lists[1]!;
    await app.call('checklist.add', { itemId: carte.id, text: 'Acheter du lait', listId: courses.id });
    await app.call('checklist.add', { itemId: carte.id, text: 'Acheter du pain', listId: courses.id });
    await app.call('checklist.add', { itemId: carte.id, text: 'Changer d’adresse', listId: papiers.id });
    await app.call('checklist.add', { itemId: carte.id, text: 'Acheter un timbre', listId: papiers.id });
    expect((await run(app, 'acheter', { kinds: ['case'] })).total).toBe(3);
    // Mot du titre de liste + mot de la case : trouvée ; mot du titre de liste seul : aucune case.
    expect((await run(app, 'courses lait', { kinds: ['case'] })).hits.map((h) => h.snippet)).toEqual([expect.stringContaining('lait')]);
    expect((await run(app, 'courses timbre', { kinds: ['case'] })).total).toBe(0);
    expect((await run(app, 'courses', { kinds: ['case'] })).total).toBe(0);
    // Liste retirée avec ses cases : plus rien. Liste renommée : le nouveau titre aide.
    await app.call('checklist.renameList', { id: papiers.id, title: 'Administration' });
    expect((await run(app, 'administration timbre', { kinds: ['case'] })).total).toBe(1);
    await app.call('checklist.removeList', { id: courses.id });
    expect((await run(app, 'lait')).total).toBe(0);
  });

  it('carte archivée ou supprimée : la case suit l’état de sa carte ; case forgée d’un autre projet : ignorée', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const q = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte A' });
    const b = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte B' });
    await app.call('checklist.add', { itemId: a.id, text: 'mot kiwi archivé' });
    await app.call('checklist.add', { itemId: b.id, text: 'mot kiwi supprimé' });
    await app.call('board.archiveCards', { projectId: p.id, viewKey: 'kanban', itemIds: [a.id] });
    await app.call('items.delete', { id: b.id, rev: b.rev });
    expect((await run(app, 'kiwi')).total).toBe(0);
    expect((await run(app, 'kiwi', { includeArchived: true })).hits.map((h) => [h.title, h.state])).toEqual([['Carte A', 'archived']]);
    expect((await run(app, 'kiwi', { includeTrash: true })).hits.map((h) => [h.title, h.state])).toEqual([['Carte B', 'trash']]);
    app.requireSession().db.run('UPDATE checklist_items SET project_id = ? WHERE item_id = ?', q.id, a.id);
    expect((await run(app, 'kiwi', { includeArchived: true })).total).toBe(0);
  });

  it('case convertie en carte (T7b) : la carte est trouvée comme carte, la case reste trouvée tant qu’elle existe', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const origine = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Origine' });
    const c = await app.call('checklist.add', { itemId: origine.id, text: 'Préparer le zéphyr' });
    const caseId = c.lists[0]!.entries[0]!.id;
    const nee = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Préparer le zéphyr' });
    await app.call('checklist.markConverted', { id: caseId, itemId: nee.id });
    const r = await run(app, 'zéphyr');
    expect(r.hits.map((h) => `${h.kind}:${h.itemId}`).sort()).toEqual([`card:${nee.id}`, `case:${origine.id}`].sort());
    await app.call('checklist.remove', { id: caseId });
    expect((await run(app, 'zéphyr')).hits.map((h) => h.kind)).toEqual(['card']);
  });

  it('carte copiée avec ses listes (T7a) : la copie a ses propres cases, trouvées avec leur carte ; l’original est intact', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const type = ((await app.call('projects.get', { id: p.id })).method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action') as ObjectTypeDef;
    const original = (await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte à copier' }))!;
    const liste = (await app.call('checklist.addList', { itemId: original.id, title: 'Avant' })).lists[0]!;
    await app.call('checklist.add', { itemId: original.id, text: 'Écrire le bilan', listId: liste.id });
    const copie = await runCardCopy(callOf(app), original as Item, type, null, ALL);
    expect(copie.failures).toEqual([]);
    const r = await run(app, 'bilan', { kinds: ['case'] });
    expect(r.total).toBe(2);
    expect(new Set(r.hits.map((h) => h.itemId))).toEqual(new Set([original.id, copie.item!.id]));
    expect(new Set(r.hits.map((h) => h.id)).size).toBe(2);
  });

  it('volume exact sur 2 000 cases réparties sur 40 cartes', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const cartes: string[] = [];
    for (let i = 0; i < 40; i += 1) cartes.push((await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Carte ${i}` })).id);
    await app.call('checklist.add', { itemId: cartes[0]!, text: 'amorce' });
    const db = app.requireSession().db;
    const list = db.get<{ id: string }>('SELECT id FROM checklist_lists WHERE item_id = ?', cartes[0]!)!.id;
    db.transaction(() => {
      for (let i = 0; i < 2000; i += 1) {
        db.run(
          "INSERT INTO checklist_items (id, item_id, project_id, position, text, done, created_at, created_by, updated_at, updated_by, list_id) VALUES (?, ?, ?, ?, ?, 0, '2026-01-01T00:00:00.000Z', 'x', '2026-01-01T00:00:00.000Z', 'x', ?)",
          randomUUID(), cartes[0]!, p.id, i + 10, i % 100 === 0 ? `volume zébulon ${i}` : `volume courant ${i}`, list,
        );
      }
    });
    expect((await run(app, 'zébulon', { kinds: ['case'] })).total).toBe(20);
    expect(await run(app, 'volume', { kinds: ['case'], limit: 100 })).toMatchObject({ total: 2000, more: true });
  });
});

/** Deux espaces identiques à ceci près de cases que le compte ne lit pas. */
async function twin(extra: boolean) {
  const app = await espace();
  const p = await app.call('projects.create', { name: 'Projet pomme', methodKey: 'builtin.simple' });
  const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte pomme un' });
  const autre = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte poire deux' });
  await app.call('checklist.add', { itemId: carte.id, text: 'case lisible ordinaire' });
  if (extra) {
    const l = (await app.call('checklist.addList', { itemId: carte.id, title: 'Liste zorglub' })).lists.at(-1)!;
    await app.call('checklist.add', { itemId: carte.id, text: 'case illisible pomme zorglub', listId: l.id });
    await app.call('checklist.add', { itemId: autre.id, text: 'autre case pomme zorglub' });
  }
  return { app, p, carte, autre };
}

describe('t10c — jumeaux : ce qu’on ne lit pas ne se cherche pas', () => {
  it('un compte qui lit la carte sans sa liste à cocher : réponse identique avec ou sans les cases en plus', async () => {
    const results: ReturnType<typeof seen>[][] = [];
    for (const extra of [false, true]) {
      const { app } = await twin(extra);
      const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
      const dana = await member(app, owner.id, 'Dana', [cap('items.get'), cap('projects.get'), cap('items.list')]);
      await app.call('access.selectAccount', { accountId: dana.id });
      const out: ReturnType<typeof seen>[] = [];
      for (const q of ['pomme', 'zorglub', 'pomme zorglub', 'case', 'ordinaire', 'carte pomme']) for (const sort of SEARCH_SORTS) out.push(seen(await run(app, q, { sort })));
      results.push(out);
      expect((await run(app, 'zorglub')).total).toBe(0);
      expect((await run(app, 'pomme zorglub')).total).toBe(0);
      expect((await run(app, 'case')).total).toBe(0);
    }
    expect(results[1]).toEqual(results[0]);
    expect(results[0]!.some((r) => r.total > 0)).toBe(true);
  }, 120_000);

  it('avec le droit de lire la liste à cocher : les cases apparaissent, et seulement alors', async () => {
    const { app } = await twin(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lecteur = await member(app, owner.id, 'Lecteur', [cap('items.get'), cap('projects.get'), cap('items.list'), cap('checklist.list')]);
    await app.call('access.selectAccount', { accountId: lecteur.id });
    expect((await run(app, 'zorglub', { kinds: ['case'] })).total).toBe(2);
    // Le droit de lire la liste sans lire la carte ne suffit pas.
    const sansCarte = await member(app, owner.id, 'Sans carte', [cap('checklist.list'), cap('projects.get')]);
    await app.call('access.selectAccount', { accountId: sansCarte.id });
    expect((await run(app, 'zorglub')).total).toBe(0);
  });

  it('cases d’une carte que le compte ne lit pas : ni ligne, ni titre de carte, ni nombre', async () => {
    const { app, carte, autre } = await twin(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Lit seulement la carte « poire » et ses cases (droits sur cet objet), pas « pomme un ».
    const dana = await member(app, owner.id, 'Dana', [
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: autre.id } },
      { grant: { kind: 'capability', method: 'checklist.list' }, scope: { kind: 'object', objectId: autre.id } },
    ]);
    await app.call('access.selectAccount', { accountId: dana.id });
    const r = await run(app, 'zorglub');
    expect(r.hits.map((h) => `${h.kind}:${h.title}`)).toEqual(['case:Carte poire deux']);
    expect(r.total).toBe(1);
    expect(JSON.stringify(r)).not.toContain(carte.id);
    expect(JSON.stringify(r)).not.toContain('Carte pomme un');
    // Lecture de la carte mais non de ses cases, sur l'autre carte : aucune trace.
    const elle = await member(app, owner.id, 'Elle', [
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: carte.id } },
    ]);
    await app.call('access.selectAccount', { accountId: elle.id });
    expect((await run(app, 'zorglub')).total).toBe(0);
    expect((await run(app, 'pomme', { kinds: ['card', 'case'] })).hits.map((h) => h.kind)).toEqual(['card']);
  });

  it('plafond de lignes brutes : atteint par des cases, il n’est dit qu’à qui voit au moins un résultat', async () => {
    const { app, carte } = await twin(false);
    const db = app.requireSession().db;
    const list = db.get<{ id: string }>('SELECT id FROM checklist_lists WHERE item_id = ?', carte.id)!.id;
    const project = db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', carte.id)!.project_id;
    db.transaction(() => {
      for (let i = 0; i < 5100; i += 1) {
        db.run(
          "INSERT INTO checklist_items (id, item_id, project_id, position, text, done, created_at, created_by, updated_at, updated_by, list_id) VALUES (?, ?, ?, ?, 'bulk', 0, '2026-01-01T00:00:00.000Z', 'x', '2026-01-01T00:00:00.000Z', 'x', ?)",
          randomUUID(), carte.id, project, i + 10, list,
        );
      }
    });
    expect(await run(app, 'bulk', { kinds: ['case'], limit: 10 })).toMatchObject({ total: 5000, capped: true });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const rien = await member(app, owner.id, 'Rien', [cap('projects.get')]);
    await app.call('access.selectAccount', { accountId: rien.id });
    expect(await run(app, 'bulk', { kinds: ['case'] })).toEqual({ hits: [], total: 0, more: false, capped: false });
  }, 120_000);
});

/**
 * Mesure (étape 12 de la fiche) : 20 000 cartes, 10 000 commentaires, 20 000 cases. Hors preuve : écrit ses chiffres dans le fichier
 * `T10_MESURE` et n'asserte aucune durée (un essai de temps est instable). Lancer :
 * `T10_MESURE=<fichier> npx vitest run tests/integration/t10-cases.test.ts -t mesure`.
 */
describe.skipIf(!process.env.T10_MESURE)('t10c — mesure (hors preuve : écrit ses chiffres, n’asserte aucune durée)', () => {
  it('20 000 cartes, 10 000 commentaires, 20 000 cases : individuel, équipe administrateur, lecteur non administrateur, lecture partielle', async () => {
    const app = await espace();
    const db = app.requireSession().db;
    const now = '2026-01-01T00:00:00.000Z';
    const cartes: { id: string; project: string; list: string }[] = [];
    for (let p = 0; p < 20; p += 1) {
      const project = await app.call('projects.create', { name: `Projet ${p}`, methodKey: 'builtin.simple' });
      db.transaction(() => {
        for (let i = 0; i < 1000; i += 1) {
          const id = randomUUID();
          const description = i % 97 === 0 ? 'contient zébulon rare' : `texte courant numéro ${i}`;
          db.run(
            'INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1)',
            id, project.id, 'action', `A-${i + 1}`, i + 1, `Carte ${p}-${i}`, JSON.stringify({ description }), '{"kind":"manual"}', now, 'x', now, 'x',
          );
          if (i % 10 === 0) {
            const list = randomUUID();
            db.run("INSERT INTO checklist_lists (id, item_id, project_id, position, title, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, 0, 'Liste à cocher', ?, 'x', ?, 'x')", list, id, project.id, now, now);
            cartes.push({ id, project: project.id, list });
          }
        }
      });
    }
    // 10 000 commentaires (une carte sur deux parmi les 2 000 cartes qui ont une liste, cinq chacune) et 20 000 cases (dix chacune).
    db.transaction(() => {
      for (let i = 0; i < 10_000; i += 1) {
        const c = cartes[i % cartes.length]!;
        db.run(
          "INSERT INTO card_comments (id, item_id, project_id, author_id, text, edited_at, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, 'x', ?, NULL, NULL, NULL, ?, 'x', ?, 'x')",
          randomUUID(), c.id, c.project, i % 97 === 0 ? `commentaire zébulon ${i}` : `commentaire courant ${i}`, now, now,
        );
      }
      for (let i = 0; i < 20_000; i += 1) {
        const c = cartes[i % cartes.length]!;
        db.run(
          "INSERT INTO checklist_items (id, item_id, project_id, position, text, done, created_at, created_by, updated_at, updated_by, list_id) VALUES (?, ?, ?, ?, ?, 0, ?, 'x', ?, 'x', ?)",
          randomUUID(), c.id, c.project, Math.floor(i / cartes.length), i % 97 === 0 ? `case zébulon ${i}` : `case courante numéro ${i}`, now, now, c.list,
        );
      }
    });
    const median = async (f: () => Promise<unknown>) => {
      const t: number[] = [];
      for (let i = 0; i < 3; i += 1) {
        const s = performance.now();
        await f();
        t.push(performance.now() - s);
      }
      return t.sort((a, b) => a - b)[1]!;
    };
    const out: Record<string, number | string> = { machine: process.env.T10_MACHINE ?? 'non nommée', cartes: 20_000, commentaires: 10_000, cases: 20_000 };
    const words: [string, string][] = [['mot de deux lettres', 'ca'], ['mot courant', 'courant'], ['mot rare', 'zébulon']];
    const variants: [string, string[] | undefined][] = [['sans commentaires ni cases', ['project', 'card', 'meeting']], ['avec commentaires et cases', undefined]];
    const measure = async (who: string, sorts: readonly string[]) => {
      for (const [vname, kinds] of variants) for (const [wname, q] of words) for (const sort of sorts) {
        out[`${who} · ${wname} · ${vname} · ${sort} (ms)`] = Math.round(await median(() => run(app, q, { sort, ...(kinds ? { kinds } : {}) })));
      }
    };
    await measure('individuel', SEARCH_SORTS);
    // Taille de la réponse avant la coupe (résultat brut du module) et après (50 lignes).
    const { SearchService } = await import('../../src/backend/modules/search/service');
    for (const [wname, q] of words) {
      const raw = await new SearchService(app.requireSession()).run({ query: q, includeTrash: false });
      out[`brut avant coupe · ${wname} (lignes)`] = raw.rows.length;
      out[`brut avant coupe · ${wname} (Ko)`] = Math.round(JSON.stringify(raw).length / 1024);
      out[`rendu après coupe · ${wname} (Ko)`] = Math.round(JSON.stringify(await run(app, q)).length / 1024);
    }
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lecteur = await member(app, owner.id, 'Lecteur', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    const partiel = await member(app, owner.id, 'Partiel', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    for (const [who, id] of [['équipe administrateur', owner.id], ['équipe lecteur non administrateur', lecteur.id], ['équipe lecture partielle', partiel.id]] as const) {
      await app.call('access.selectAccount', { accountId: id });
      await measure(who, ['relevance']);
      out[`${who} · total « courant » (cartes+commentaires+cases)`] = (await run(app, 'courant')).total;
    }
    out['mémoire tas (Mo)'] = Math.round(process.memoryUsage().heapUsed / 1e6);
    out['mémoire rss (Mo)'] = Math.round(process.memoryUsage().rss / 1e6);
    writeFileSync(process.env.T10_MESURE!, JSON.stringify(out, null, 2));
  }, 900_000);
});
