/**
 * T10a étape 3 : les droits au point de lecture, cœur du lot. Un compte à lecture partielle ne voit jamais, dans `search.run`, ni
 * titre, ni référence, ni extrait, ni nom de projet, ni compteur (`total`, `more`), ni ordre qui dépende d'un objet ou d'un champ
 * qu'il ne lit pas. Preuve par **jumeaux** : deux espaces identiques à ceci près qu'un seul contient en plus ce que le compte ne lit
 * pas ; la réponse du compte est la même (identifiants mis à part). Aucun essai ne dépend du jour : les dates de modification sont
 * posées explicitement.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { SEARCH_SORTS } from '../../src/core/domain/search-rank';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };

interface Flags {
  /** Actions A2 et A3 d'Alpha. */
  actions: boolean;
  /** Décision et réunion d'Alpha. */
  decisionsMeetings: boolean;
  /** Projet Gamma entier (une action, une décision, une réunion). */
  gamma: boolean;
  /** Description et code d'Alpha (champs d'un projet lu en résumé), et sa date de modification. */
  alphaRich?: boolean;
}

/** Date de modification posée à la main : jamais l'horloge, jamais l'ordre de création. */
const at = (n: number) => `2026-03-01T00:${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}.000Z`;

async function world(flags: Flags) {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await app.call('projects.create', {
    name: 'Alpha pomme',
    ...(flags.alphaRich ? { code: 'ZORGLUB', description: 'zorglub zorglub pomme pomme pomme' } : { code: 'ALP', description: 'description ordinaire' }),
    methodKey: 'builtin.simple',
  });
  const mk = (typeKey: string, title: string, fields?: Record<string, unknown>, projectId = alpha.id) => app.call('items.create', { projectId, typeKey, title, ...(fields ? { fields: fields as never } : {}) });
  const a1 = await mk('action', 'Action pomme un', { description: 'texte neutre' });
  const all: { id: string; n: number }[] = [{ id: a1.id, n: 1 }];
  const ids: Record<string, string> = { a1: a1.id };
  if (flags.actions) {
    const a2 = await mk('action', 'Action poire deux', { description: 'avec une pomme dedans' });
    const a3 = await mk('action', 'Action pomme trois', { responsable: 'Marie' });
    ids.a2 = a2.id;
    ids.a3 = a3.id;
    all.push({ id: a2.id, n: 2 }, { id: a3.id, n: 3 });
  }
  if (flags.decisionsMeetings) {
    const d1 = await mk('decision', 'Décision pomme');
    const m1 = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Réunion pomme', date: '2026-10-10' })).meeting;
    ids.d1 = d1.id;
    ids.m1 = m1.id;
    all.push({ id: d1.id, n: 4 }, { id: m1.id, n: 5 });
  }
  let gammaId: string | null = null;
  if (flags.gamma) {
    const gamma = await app.call('projects.create', { name: 'Gamma pomme', code: 'GAM', description: 'pomme gamma', methodKey: 'builtin.simple' });
    gammaId = gamma.id;
    const g1 = await mk('action', 'Action pomme gamma', undefined, gamma.id);
    const g2 = await mk('decision', 'Décision pomme gamma', undefined, gamma.id);
    const g3 = (await app.call('meetings.schedule', { projectId: gamma.id, title: 'Réunion pomme gamma', date: '2026-10-11' })).meeting;
    all.push({ id: g1.id, n: 6 }, { id: g2.id, n: 7 }, { id: g3.id, n: 8 });
  }
  const db = app.requireSession().db;
  for (const { id, n } of all) db.run('UPDATE items SET updated_at = ? WHERE id = ?', at(n), id);
  db.run('UPDATE projects SET updated_at = ? WHERE id = ?', at(flags.alphaRich ? 50 : 10), alpha.id);
  if (gammaId) db.run('UPDATE projects SET updated_at = ? WHERE id = ?', at(20), gammaId);
  return { app, alpha, ids, gammaId };
}

/** Compte créé par l'administrateur, avec un rôle à ces permissions, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return acc;
}
const enableTeam = async (app: BackendApp) => (await app.call('access.enableTeam', { confirm: true })).currentAccount!;

/** Réponse sans identifiants : ce que la personne voit. */
const seen = (r: SearchResult) => ({
  hits: r.hits.map((h) => ({ kind: h.kind, title: h.title, ref: h.ref, type: h.typeLabel, state: h.state, project: h.projectName, snippet: h.snippet, field: h.snippetField })),
  total: r.total,
  more: r.more,
  capped: r.capped,
});
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });

const QUERIES = ['pomme', 'pom', 'action pomme', 'alpha', 'pomme marie', 'description'];
const PAGES: Record<string, unknown>[] = [{}, { limit: 1 }, { limit: 2, offset: 1 }];

type Reader = { name: string; permissions: (w: Awaited<ReturnType<typeof world>>) => AccessPermission[]; base: Flags; full: Flags };
const READERS: Reader[] = [
  // Lit les actions d'Alpha seulement : Alpha est listé en résumé (nom seul).
  { name: 'type action dans Alpha', permissions: (w) => [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }], base: { actions: true, decisionsMeetings: false, gamma: false }, full: { actions: true, decisionsMeetings: true, gamma: true } },
  // Lit tout le projet Alpha (pas Gamma).
  { name: 'projet Alpha entier', permissions: (w) => [{ grant: READ, scope: { kind: 'project', projectId: w.alpha.id } }], base: { actions: true, decisionsMeetings: true, gamma: false }, full: { actions: true, decisionsMeetings: true, gamma: true } },
  // Lit une seule carte.
  { name: 'une seule carte', permissions: (w) => [{ grant: READ, scope: { kind: 'object', objectId: w.ids.a1! } }], base: { actions: false, decisionsMeetings: false, gamma: false }, full: { actions: true, decisionsMeetings: true, gamma: true } },
];

describe('t10 — jumeaux « objets en plus » (forme 1), pour chaque tri et chaque coupe', () => {
  for (const reader of READERS) {
    it(`compte « ${reader.name} » : réponse identique avec ou sans les objets qu’il ne lit pas`, async () => {
      const results: ReturnType<typeof seen>[][] = [];
      for (const flags of [reader.base, reader.full]) {
        const w = await world(flags);
        const owner = await enableTeam(w.app);
        await member(w.app, owner.id, 'Dana', reader.permissions(w));
        const dana = (await w.app.call('access.accounts')).find((a) => a.name === 'Dana')!;
        await w.app.call('access.selectAccount', { accountId: dana.id });
        const out: ReturnType<typeof seen>[] = [];
        for (const q of QUERIES) for (const sort of SEARCH_SORTS) for (const page of PAGES) for (const trash of [false, true]) out.push(seen(await run(w.app, q, { sort, includeTrash: trash, includeArchived: trash, ...page })));
        results.push(out);
      }
      expect(results[1]).toEqual(results[0]);
      // Le compte voit bien quelque chose (l'essai n'est pas vert par défaut).
      expect(results[0]!.some((r) => r.total > 0)).toBe(true);
    }, 120_000);
  }
});

describe('t10 — compte à lecture partielle : ce qu’il voit, ligne par ligne', () => {
  it('type action dans Alpha : ses actions ; Alpha en résumé (nom seul, ni code ni description) ; rien de Gamma ni des décisions', async () => {
    const w = await world({ actions: true, decisionsMeetings: true, gamma: true });
    const owner = await enableTeam(w.app);
    const dana = await member(w.app, owner.id, 'Dana', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }]);
    await w.app.call('access.selectAccount', { accountId: dana.id });
    const r = await run(w.app, 'pomme', { sort: 'title' });
    expect(r.hits.map((h) => `${h.kind}:${h.title}`)).toEqual(['card:Action poire deux', 'card:Action pomme trois', 'card:Action pomme un', 'project:Alpha pomme']);
    expect(r.total).toBe(4);
    const projet = r.hits.find((h) => h.kind === 'project')!;
    expect(projet).toMatchObject({ projectName: 'Alpha pomme', ref: '', snippet: '' });
    expect(JSON.stringify(r)).not.toMatch(/Gamma|GAM|Décision|Réunion|ordinaire|ALP/);
    // Mot présent seulement dans la description ou le code du projet : aucune ligne.
    expect((await run(w.app, 'ordinaire')).total).toBe(0);
    expect((await run(w.app, 'alp')).hits.map((h) => h.title)).toEqual(['Alpha pomme']);
    // Le nom du projet est rendu sur ses cartes (le projet figure dans sa liste).
    expect(r.hits.filter((h) => h.kind === 'card').every((h) => h.projectName === 'Alpha pomme')).toBe(true);
  });
  it('compte sans aucune lecture : réponse vide, identique à celle d’un espace vide', async () => {
    const w = await world({ actions: true, decisionsMeetings: true, gamma: true });
    const owner = await enableTeam(w.app);
    const nul = await member(w.app, owner.id, 'Nul', []);
    await w.app.call('access.selectAccount', { accountId: nul.id });
    for (const sort of SEARCH_SORTS) expect(await run(w.app, 'pomme', { sort, includeTrash: true, includeArchived: true })).toEqual({ hits: [], total: 0, more: false, capped: false });
    const vide = testEnv();
    envs.push(vide);
    const app = vide.makeApp();
    await app.call('workspace.create', { directory: join(vide.workspacesDir, 'ws'), name: 'Vide' });
    expect(await run(app, 'pomme')).toEqual({ hits: [], total: 0, more: false, capped: false });
  });
  it('administrateur et lecteur de tout l’espace : même réponse qu’en mode individuel', async () => {
    const w = await world({ actions: true, decisionsMeetings: true, gamma: true });
    const individual: Record<string, SearchResult> = {};
    for (const q of QUERIES) for (const sort of SEARCH_SORTS) individual[`${q}|${sort}`] = await run(w.app, q, { sort });
    expect(individual['pomme|relevance']!.total).toBeGreaterThan(5);
    const owner = await enableTeam(w.app);
    for (const q of QUERIES) for (const sort of SEARCH_SORTS) expect(await run(w.app, q, { sort }), `admin ${q} ${sort}`).toEqual(individual[`${q}|${sort}`]);
    const lecteur = await member(w.app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    await w.app.call('access.selectAccount', { accountId: lecteur.id });
    for (const q of QUERIES) for (const sort of SEARCH_SORTS) expect(await run(w.app, q, { sort }), `lecteur ${q} ${sort}`).toEqual(individual[`${q}|${sort}`]);
  });
  it('un droit retiré entre deux recherches joue à la recherche suivante (aucun cache)', async () => {
    const w = await world({ actions: true, decisionsMeetings: false, gamma: false });
    const owner = await enableTeam(w.app);
    const dana = await member(w.app, owner.id, 'Dana', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }]);
    await w.app.call('access.selectAccount', { accountId: dana.id });
    expect((await run(w.app, 'pomme')).total).toBeGreaterThan(0);
    await w.app.call('access.selectAccount', { accountId: owner.id });
    const assignments = await w.app.call('access.assignments');
    const mine = assignments.find((a) => a.accountId === dana.id)!;
    await w.app.call('access.unassign', { id: mine.id });
    await w.app.call('access.selectAccount', { accountId: dana.id });
    expect(await run(w.app, 'pomme')).toEqual({ hits: [], total: 0, more: false, capped: false });
  });
  it('projectId d’un projet que le compte ne lit pas ≡ projectId inexistant (pas d’oracle d’existence)', async () => {
    const w = await world({ actions: true, decisionsMeetings: true, gamma: true });
    const owner = await enableTeam(w.app);
    const dana = await member(w.app, owner.id, 'Dana', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }]);
    await w.app.call('access.selectAccount', { accountId: dana.id });
    const gamma = await run(w.app, 'pomme', { projectId: w.gammaId! });
    const absent = await run(w.app, 'pomme', { projectId: '01a19cc2-adcd-79bd-b6b6-cca01ec7d48e' });
    expect(gamma).toEqual(absent);
    expect(gamma.total).toBe(0);
  });
});

describe('t10 — champ illisible en plus, deux mots, extrait (formes 2, 3 et 4)', () => {
  it('description et code d’un projet lu en résumé, et sa date : extrait, score et ordre identiques ; un mot caché seul : aucune ligne', async () => {
    const out: ReturnType<typeof seen>[][] = [];
    for (const alphaRich of [false, true]) {
      const w = await world({ actions: true, decisionsMeetings: true, gamma: true, alphaRich });
      const owner = await enableTeam(w.app);
      const dana = await member(w.app, owner.id, 'Dana', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }]);
      await w.app.call('access.selectAccount', { accountId: dana.id });
      const rows: ReturnType<typeof seen>[] = [];
      for (const q of ['pomme', 'alpha', 'alpha pomme', 'zorglub', 'alpha zorglub', 'zorglub pomme']) for (const sort of SEARCH_SORTS) rows.push(seen(await run(w.app, q, { sort })));
      out.push(rows);
      // Le même mot, pour l'administrateur : trouvé dans le champ qu'il lit.
      await w.app.call('access.selectAccount', { accountId: owner.id });
      const admin = await run(w.app, 'alpha zorglub');
      expect(admin.total).toBe(alphaRich ? 1 : 0);
    }
    expect(out[1]).toEqual(out[0]);
    // Deux mots dont l'un n'est que dans un champ illisible : aucune ligne ; l'extrait ne cite jamais le champ caché.
    const zorg = out[1]!.filter((_, i) => i >= 12); // zorglub, alpha zorglub, zorglub pomme
    for (const r of zorg) expect(r.total).toBe(0);
    expect(JSON.stringify(out[1])).not.toContain('zorglub');
    expect(JSON.stringify(out[1])).not.toContain('ZORGLUB');
  }, 120_000);
});

describe('t10 — copies partielles (choix 11) : hors recherche, dit', () => {
  it('un objet servi par recouvrement de copie (`sync_copy_documents`) qui correspond au mot cherché n’est jamais rendu : réponse identique à un espace sans lui', async () => {
    const answers: ReturnType<typeof seen>[][] = [];
    for (const withCopy of [false, true]) {
      const w = await world({ actions: true, decisionsMeetings: false, gamma: false });
      if (withCopy) {
        const db = w.app.requireSession().db;
        for (const kind of ['item', 'project', 'meeting']) {
          db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, 1, ?, ?)', kind, `copie-${kind}`, JSON.stringify({ title: 'Titre cocotier pomme', name: 'cocotier pomme', description: 'cocotier' }), at(1));
        }
      }
      const owner = await enableTeam(w.app);
      const dana = await member(w.app, owner.id, 'Dana', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } }]);
      const rows: ReturnType<typeof seen>[] = [];
      for (const who of [owner.id, dana.id]) {
        await w.app.call('access.selectAccount', { accountId: who });
        for (const q of ['cocotier', 'pomme', 'titre']) for (const sort of SEARCH_SORTS) rows.push(seen(await run(w.app, q, { sort, includeTrash: true })));
      }
      answers.push(rows);
    }
    expect(answers[1]).toEqual(answers[0]);
    expect(JSON.stringify(answers[1])).not.toContain('cocotier');
  });
});
