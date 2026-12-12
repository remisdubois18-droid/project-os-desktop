/**
 * T10b : commentaires et notes de réunion. Le texte d'un commentaire non supprimé se cherche (le nom de l'auteur ne se cherche ni ne
 * se rend) ; droit : `items.get` **et** `comment.list` sur la carte. Notes générales et points de l'ordre du jour d'une réunion : avec le
 * droit ordinaire `meetings.get` sur elle (jamais par la seule permission d'invité). Jumeaux : un compte qui lit la carte sans ses
 * commentaires ne trouve jamais un mot du commentaire. Aucun essai ne dépend du jour.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

const envs: TestEnv[] = [];
afterEach(() => {
  while (envs.length) envs.pop()!.cleanup();
});
const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });

async function espace() {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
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

