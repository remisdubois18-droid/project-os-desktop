/**
 * T10b : commentaires et notes de réunion. Le texte d'un commentaire non supprimé se cherche (le nom de l'auteur ne se cherche ni ne
 * se rend) ; droit : `items.get` **et** `comment.list` sur la carte. Notes générales et points de l'ordre du jour d'une réunion : avec le
 * droit ordinaire `meetings.get` sur elle (jamais par la seule permission d'invité). Jumeaux : un compte qui lit la carte sans ses
 * commentaires ne trouve jamais un mot du commentaire. Aucun essai ne dépend du jour.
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
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const seen = (r: SearchResult) => ({ hits: r.hits.map((h) => ({ kind: h.kind, title: h.title, ref: h.ref, state: h.state, project: h.projectName, snippet: h.snippet, field: h.snippetField })), total: r.total, more: r.more, capped: r.capped });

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

describe('t10b — commentaires (mode individuel)', () => {
  it('un commentaire est trouvé (texte, carte, extrait) ; l’auteur ne se cherche ni ne se rend ; supprimé : jamais trouvé ; modifié : le nouveau texte seul', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte sans rapport' });
    const t = await app.call('comment.add', { itemId: carte.id, text: 'Il faut relancer le fournisseur de cartons demain.' });
    const r = await run(app, 'fournisseur');
    expect(r.hits).toMatchObject([{ kind: 'comment', itemId: carte.id, title: 'Carte sans rapport', ref: carte.ref, projectName: 'Projet', snippetField: 'comment' }]);
    expect(r.hits[0]!.snippet).toContain('fournisseur');
    expect(r.hits[0]!.id).toBe(t.comments[0]!.id);
    expect(JSON.stringify(r)).not.toContain('Testeur');
    expect((await run(app, 'testeur')).total).toBe(0);
    // Familles : la carte n'est pas trouvée par un mot de son commentaire.
    expect((await run(app, 'fournisseur', { kinds: ['card'] })).total).toBe(0);
    expect((await run(app, 'fournisseur', { kinds: ['comment'] })).total).toBe(1);
    // Modifié : seul le nouveau texte est trouvé.
    await app.call('comment.edit', { id: t.comments[0]!.id, text: 'Finalement c’est la comptabilité qui relance.' });
    expect((await run(app, 'fournisseur')).total).toBe(0);
    expect((await run(app, 'comptabilité')).total).toBe(1);
    // Supprimé : le texte est vidé, jamais trouvé.
    await app.call('comment.remove', { id: t.comments[0]!.id });
    expect((await run(app, 'comptabilité')).total).toBe(0);
  });

  it('carte archivée ou supprimée : le commentaire suit l’état de sa carte ; commentaire discordant : ignoré', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const q = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte A' });
    const b = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte B' });
    await app.call('comment.add', { itemId: a.id, text: 'mot kiwi archivé' });
    await app.call('comment.add', { itemId: b.id, text: 'mot kiwi supprimé' });
    await app.call('board.archiveCards', { projectId: p.id, viewKey: 'kanban', itemIds: [a.id] });
    await app.call('items.delete', { id: b.id, rev: b.rev });
    expect((await run(app, 'kiwi')).total).toBe(0);
    expect((await run(app, 'kiwi', { includeArchived: true })).hits.map((h) => [h.title, h.state])).toEqual([['Carte A', 'archived']]);
    expect((await run(app, 'kiwi', { includeTrash: true })).hits.map((h) => [h.title, h.state])).toEqual([['Carte B', 'trash']]);
    // Commentaire forgé : son projet n'est pas celui de sa carte.
    app.requireSession().db.run('UPDATE card_comments SET project_id = ? WHERE item_id = ?', q.id, a.id);
    expect((await run(app, 'kiwi', { includeArchived: true })).total).toBe(0);
  });

  it('une carte copiée ne copie pas ses commentaires : aucun résultat dupliqué ; volume exact sur 2 000 commentaires', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte' });
    await app.call('comment.add', { itemId: carte.id, text: 'un mot rare : zébulon' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte (copie)' });
    expect((await run(app, 'zebulon')).total).toBe(1);
    const db = app.requireSession().db;
    db.transaction(() => {
      for (let i = 0; i < 2000; i += 1) {
        db.run(
          "INSERT INTO card_comments (id, item_id, project_id, author_id, text, edited_at, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, 'x', ?, NULL, NULL, NULL, '2026-01-01T00:00:00.000Z', 'x', '2026-01-01T00:00:00.000Z', 'x')",
          `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`, carte.id, p.id, i % 100 === 0 ? `volume zébulon ${i}` : `volume courant ${i}`,
        );
      }
    });
    expect((await run(app, 'zébulon', { kinds: ['comment'] })).total).toBe(21);
    expect((await run(app, 'volume', { kinds: ['comment'], limit: 100 }))).toMatchObject({ total: 2000, more: true });
  });
});

describe('t10b — notes et ordre du jour d’une réunion (mode individuel)', () => {
  it('notes générales, titre et notes d’un point : trouvés sur la réunion ; l’extrait vient du champ lu', async () => {
    const app = await espace();
    const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const m = (await app.call('meetings.schedule', { projectId: p.id, title: 'Comité', date: '2026-10-10' })).meeting;
    await app.call('meetings.updateNotes', { meetingId: m.id, generalNotes: 'Décision sur le plan de bascule.' });
    const point = await app.call('meetings.addAgendaPoint', { meetingId: m.id, title: 'Budget des licences' });
    await app.call('meetings.updateAgendaPoint', { id: point.id, notes: 'voir le devis' });
    expect((await run(app, 'bascule')).hits).toMatchObject([{ kind: 'meeting', title: 'Comité', snippetField: 'note' }]);
    expect((await run(app, 'licences')).hits).toMatchObject([{ kind: 'meeting', id: m.id }]);
    expect((await run(app, 'devis')).hits).toMatchObject([{ kind: 'meeting', id: m.id }]);
    expect((await run(app, 'comité bascule')).total).toBe(1);
    // Les comptes rendus (`meeting_minutes`) ne sont pas cherchés.
    expect((await run(app, 'absentzz')).total).toBe(0);
  });
});

/** Deux espaces identiques à ceci près d'un commentaire, ou de notes de réunion, que le compte ne lit pas. */
async function twin(extra: boolean) {
  const app = await espace();
  const p = await app.call('projects.create', { name: 'Projet pomme', methodKey: 'builtin.simple' });
  const carte = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte pomme un' });
  const autre = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte poire deux' });
  const m = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion pomme', date: '2026-10-10' })).meeting;
  await app.call('comment.add', { itemId: carte.id, text: 'commentaire lisible ordinaire' });
  if (extra) {
    await app.call('comment.add', { itemId: carte.id, text: 'commentaire illisible pomme zorglub' });
    await app.call('comment.add', { itemId: autre.id, text: 'autre commentaire pomme zorglub' });
    await app.call('meetings.updateNotes', { meetingId: m.id, generalNotes: 'notes pomme zorglub' });
    await app.call('meetings.addAgendaPoint', { meetingId: m.id, title: 'point pomme zorglub' });
  }
  return { app, p, carte, m };
}

describe('t10b — jumeaux : ce qu’on ne lit pas ne se cherche pas', () => {
  it('un compte qui lit la carte et la réunion sans leurs commentaires ni leurs notes : réponse identique avec ou sans eux', async () => {
    const results: ReturnType<typeof seen>[][] = [];
    for (const extra of [false, true]) {
      const { app } = await twin(extra);
      const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
      const dana = await member(app, owner.id, 'Dana', [cap('items.get'), cap('projects.get'), cap('items.list')]);
      await app.call('access.selectAccount', { accountId: dana.id });
      const out: ReturnType<typeof seen>[] = [];
      for (const q of ['pomme', 'zorglub', 'pomme zorglub', 'commentaire', 'ordinaire', 'carte pomme']) for (const sort of SEARCH_SORTS) out.push(seen(await run(app, q, { sort })));
      results.push(out);
      // Mot présent seulement dans un commentaire ou des notes illisibles : aucune ligne ; titre lisible + mot caché : aucune ligne.
      expect((await run(app, 'zorglub')).total).toBe(0);
      expect((await run(app, 'pomme zorglub')).total).toBe(0);
      expect((await run(app, 'commentaire')).total).toBe(0);
    }
    expect(results[1]).toEqual(results[0]);
    // Il voit bien ce qu'il lit (pas vert par défaut).
    expect(results[0]!.some((r) => r.total > 0)).toBe(true);
  }, 120_000);

  it('avec le droit de lire les commentaires puis celui de lire la réunion : ils apparaissent, et seulement alors', async () => {
    const { app } = await twin(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const base = [cap('items.get'), cap('projects.get'), cap('items.list')];
    const lecteur = await member(app, owner.id, 'Lecteur', [...base, cap('comment.list')]);
    await app.call('access.selectAccount', { accountId: lecteur.id });
    expect((await run(app, 'zorglub', { kinds: ['comment'] })).total).toBe(2);
    expect((await run(app, 'zorglub', { kinds: ['meeting'] })).total).toBe(0);
    const reunions = await member(app, owner.id, 'Réunions', [...base, cap('meetings.get')]);
    await app.call('access.selectAccount', { accountId: reunions.id });
    expect((await run(app, 'zorglub', { kinds: ['comment'] })).total).toBe(0);
    expect((await run(app, 'zorglub', { kinds: ['meeting'] })).hits).toMatchObject([{ kind: 'meeting', title: 'Réunion pomme', snippetField: 'note' }]);
  });

  it('commentaire d’une carte que le compte ne lit pas : ni ligne, ni titre de carte, ni nombre', async () => {
    const { app, carte } = await twin(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Lit seulement la carte « poire » (pas « pomme un » ni son commentaire).
    const poire = (await app.call('items.list', { projectId: (await app.call('projects.list'))[0]!.id, typeKeys: ['action'] })).find((i) => i.title === 'Carte poire deux')!;
    const dana = await member(app, owner.id, 'Dana', [cap('comment.list'), { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: poire.id } }]);
    await app.call('access.selectAccount', { accountId: dana.id });
    const r = await run(app, 'zorglub');
    // Seul le commentaire de la carte qu'il lit ; ceux de l'autre carte (illisible) n'existent pas pour lui.
    expect(r.hits.map((h) => h.kind + ':' + h.title)).toEqual(['comment:Carte poire deux']);
    expect(await run(app, 'commentaire', { kinds: ['comment'] })).toMatchObject({ total: 1 });
    expect(JSON.stringify(r)).not.toContain(carte.id);
  });
});

describe('t10b — invité d’une réunion', () => {
  it('l’invité trouve sa réunion par son titre, ne lit pas l’ordre du jour par la recherche, et le nom du projet n’est rendu que si le projet figure dans sa liste', async () => {
    const { app, m } = await twin(true);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await app.call('access.selectAccount', { accountId: owner.id });
    const invite = await app.call('access.createAccount', { name: 'Invité' });
    await app.call('meetings.addParticipant', { meetingId: m.id, accountId: invite.id });
    await app.call('access.selectAccount', { accountId: invite.id });
    const r = await run(app, 'pomme');
    expect(r.hits.map((h) => `${h.kind}:${h.title}`)).toEqual(['meeting:Réunion pomme']);
    expect(r.hits[0]!.snippetField).not.toBe('note');
    // Mot de l'ordre du jour seul : rien (comme il ne le lit pas dans le détail).
    expect((await run(app, 'zorglub')).total).toBe(0);
    // Le nom du projet : seulement s'il figure dans sa liste.
    const listed = (await app.call('projects.list')).some((p) => p.name === 'Projet pomme');
    expect(r.hits[0]!.projectName).toBe(listed ? 'Projet pomme' : null);
  });
});
