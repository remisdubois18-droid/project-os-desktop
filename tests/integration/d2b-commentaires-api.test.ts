/**
 * D2B, étape 1 (UC-37, UC-42 ; UC-16 en partie : le compteur) : module `comments` sur l'API réelle et une base temporaire,
 * projet de la Méthode simple. Ajout, modification et suppression d'un commentaire d'une carte, auteur seul, texte effacé de
 * la table à la suppression, carte intacte (rev, dates), carte supprimée ou projet clos, trace au Journal (ancienne et nouvelle
 * valeur), droits en équipe, compteurs, export anonymisé, sauvegarde, auteur en espace individuel.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { COMMENT_MAX_PER_ITEM, COMMENT_TEXT_MAX } from '../../src/core/domain/card-notes';
import { journalActionText } from '../../src/core/journal/action-labels';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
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

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte 1' });
  const a2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte 2' });
  const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte de Bêta' });
  return { app, dir, alpha, beta, a1, a2, b1 };
}

const rawRows = (app: BackendApp) => app.requireSession().db.all<Record<string, unknown>>('SELECT * FROM card_comments ORDER BY id');
const eventsOf = async (app: BackendApp, entityId: string) => (await app.call('history.list', { entityId, limit: 200 })).filter((e) => e.entityKind === 'comment');

describe('ajout, lecture, bornes (a)', () => {
  it('comment.add : le commentaire est dans comment.list, avec auteur et date ; texte nettoyé, retour à la ligne gardé, identifiant d’une forme UUID', async () => {
    const { app, a1 } = await setup();
    expect(await app.call('comment.list', { itemId: a1.id })).toMatchObject({ itemId: a1.id, comments: [], count: 0 });
    const t = await app.call('comment.add', { itemId: a1.id, text: '  Première ligne\r\nSeconde ligne  ' });
    expect(t.count).toBe(1);
    const c = t.comments[0]!;
    expect(c.id).toMatch(UUID);
    expect(c).toMatchObject({ itemId: a1.id, text: 'Première ligne\nSeconde ligne', authorName: 'Testeur', editedAt: null, deletedAt: null, deletedBy: null, mine: true });
    expect(c.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await app.call('comment.list', { itemId: a1.id })).toEqual(t);
  });
  it('vide refusé (VALIDATION, en français) ; 2 000 caractères acceptés, 2 001 refusés ; le 501ᵉ commentaire refusé avec la borne', async () => {
    const { app, a1, a2 } = await setup();
    for (const bad of ['', '   ', '\n \n']) {
      const e = await rejected(app.call('comment.add', { itemId: a1.id, text: bad }), 'VALIDATION');
      expect(e.message).toMatch(/vide/);
    }
    await app.call('comment.add', { itemId: a1.id, text: 'a'.repeat(COMMENT_TEXT_MAX) });
    const tooLong = await rejected(app.call('comment.add', { itemId: a1.id, text: 'a'.repeat(COMMENT_TEXT_MAX + 1) }), 'VALIDATION');
    expect(tooLong.message).toMatch(/2\s?000/);
    expect((await app.call('comment.list', { itemId: a1.id })).count).toBe(1);
    // borne du nombre : remplie par SQL (500 appels seraient longs), refusée ensuite par l'API
    const db = app.requireSession().db;
    const ids = db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', a2.id)!;
    for (let i = 0; i < COMMENT_MAX_PER_ITEM; i++) {
      db.run(
        `INSERT INTO card_comments (id, item_id, project_id, author_id, text, edited_at, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, 'x', ?, NULL, NULL, NULL, 'now', 'x', 'now', 'x')`,
        `01990000-0000-7000-8000-${String(i).padStart(12, '0')}`, a2.id, ids.project_id, `c${i}`,
      );
    }
    const full = await rejected(app.call('comment.add', { itemId: a2.id, text: 'Un de trop' }), 'VALIDATION');
    expect(full.message).toMatch(/500/);
    await rejected(app.call('comment.list', { itemId: '01990000-0000-7000-8000-00000000000c' }), 'NOT_FOUND');
  });
});

describe('modification et suppression (b, c, d)', () => {
  it('comment.edit : « modifié » posé ; même texte : aucune écriture, aucun événement ; vide refusé', async () => {
    const { app, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Avant' })).comments[0]!;
    const before = (await eventsOf(app, a1.id)).length;
    const same = await app.call('comment.edit', { id: c.id, text: ' Avant ' });
    expect(same.comments[0]!.editedAt).toBeNull();
    expect((await eventsOf(app, a1.id)).length).toBe(before);
    const t = await app.call('comment.edit', { id: c.id, text: 'Après' });
    expect(t.comments[0]).toMatchObject({ id: c.id, text: 'Après', editedAt: expect.any(String) });
    expect(t.comments[0]!.createdAt).toBe(c.createdAt);
    await rejected(app.call('comment.edit', { id: c.id, text: '  ' }), 'VALIDATION');
    await rejected(app.call('comment.edit', { id: '01990000-0000-7000-8000-00000000000c', text: 'x' }), 'NOT_FOUND');
  });
  it('comment.remove : ligne « supprimée », texte effacé de la table (lecture SQL), compteur qui baisse, retrait répété sans effet ni échec', async () => {
    const { app, alpha, a1 } = await setup();
    await app.call('comment.add', { itemId: a1.id, text: 'Gardé' });
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Secret à effacer' })).comments[1]!;
    expect((await app.call('comment.counts', { projectId: alpha.id })).counts).toEqual({ [a1.id]: 2 });
    const t = await app.call('comment.remove', { id: c.id });
    expect(t.count).toBe(1);
    expect(t.comments).toHaveLength(2); // la ligne reste dans le fil
    expect(t.comments[1]).toMatchObject({ id: c.id, text: '', deletedAt: expect.any(String), deletedBy: 'Testeur' });
    const row = rawRows(app).find((r) => r.id === c.id)!;
    expect(row.text).toBe('');
    expect(JSON.stringify(rawRows(app))).not.toContain('Secret à effacer');
    expect((await app.call('comment.counts', { projectId: alpha.id })).counts).toEqual({ [a1.id]: 1 });
    const n = (await eventsOf(app, a1.id)).length;
    const again = await app.call('comment.remove', { id: c.id });
    expect(again).toEqual(t);
    expect((await eventsOf(app, a1.id)).length).toBe(n);
  });
  it('modification d’un commentaire supprimé refusée (phrase du choix 4), aucun texte écrit, aucun événement', async () => {
    const { app, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'À supprimer' })).comments[0]!;
    await app.call('comment.remove', { id: c.id });
    const n = (await eventsOf(app, a1.id)).length;
    const e = await rejected(app.call('comment.edit', { id: c.id, text: 'Ressuscité' }), 'IMMUTABLE');
    expect(e.message).toBe('Ce commentaire a été supprimé : il ne peut plus être modifié.');
    expect(JSON.stringify(rawRows(app))).not.toContain('Ressuscité');
    expect(rawRows(app)[0]!.text).toBe('');
    expect((await eventsOf(app, a1.id)).length).toBe(n);
  });
  it('la carte n’est pas touchée : rev, updated_at, updated_by inchangés ; une fiche ouverte avant le commentaire s’enregistre sans CONFLICT', async () => {
    const { app, a1 } = await setup();
    const opened = await app.call('items.get', { id: a1.id });
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Un' })).comments[0]!;
    await app.call('comment.edit', { id: c.id, text: 'Deux' });
    await app.call('comment.remove', { id: c.id });
    const after = await app.call('items.get', { id: a1.id });
    expect([after.rev, after.updatedAt, after.updatedBy]).toEqual([opened.rev, opened.updatedAt, opened.updatedBy]);
    const saved = await app.call('items.update', { id: a1.id, rev: opened.rev, title: 'Carte 1 renommée' });
    expect(saved.title).toBe('Carte 1 renommée');
  });
});

describe('carte supprimée, projet clos (e)', () => {
  it('carte supprimée : lecture permise, écritures refusées (IMMUTABLE, « restaurez-la ») ; restaurée : fil intact', async () => {
    const { app, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Gardé' })).comments[0]!;
    const cur = await app.call('items.get', { id: a1.id });
    const deleted = await app.call('items.delete', { id: a1.id, rev: cur.rev });
    expect((await app.call('comment.list', { itemId: a1.id })).count).toBe(1);
    const e = await rejected(app.call('comment.add', { itemId: a1.id, text: 'Après' }), 'IMMUTABLE');
    expect(e.message).toMatch(/restaurez/);
    await rejected(app.call('comment.edit', { id: c.id, text: 'Après' }), 'IMMUTABLE');
    await rejected(app.call('comment.remove', { id: c.id }), 'IMMUTABLE');
    await app.call('items.restore', { id: a1.id, rev: deleted.rev });
    expect((await app.call('comment.list', { itemId: a1.id })).comments.map((x) => x.text)).toEqual(['Gardé']);
    await app.call('comment.add', { itemId: a1.id, text: 'Après restauration' });
  });
  it('projet clôturé ou archivé : lecture permise, écritures refusées sans rien écrire', async () => {
    const { app, alpha, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Avant clôture' })).comments[0]!;
    const before = (await app.call('history.list', { projectId: alpha.id, limit: 300 })).length;
    const p = (await app.call('projects.get', { id: alpha.id })).project;
    const closed = await app.call('projects.close', { id: alpha.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    const closedCount = (await app.call('history.list', { projectId: alpha.id, limit: 300 })).length;
    expect(closedCount).toBeGreaterThan(before);
    await rejected(app.call('comment.add', { itemId: a1.id, text: 'Après' }), 'FORBIDDEN');
    await rejected(app.call('comment.edit', { id: c.id, text: 'Après' }), 'FORBIDDEN');
    await rejected(app.call('comment.remove', { id: c.id }), 'FORBIDDEN');
    expect((await app.call('comment.list', { itemId: a1.id })).comments.map((x) => x.text)).toEqual(['Avant clôture']);
    expect((await app.call('history.list', { projectId: alpha.id, limit: 300 })).length).toBe(closedCount);
    await app.call('projects.archive', { id: alpha.id, rev: closed.rev });
    await rejected(app.call('comment.add', { itemId: a1.id, text: 'Archivé' }), 'FORBIDDEN');
    expect((await app.call('comment.list', { itemId: a1.id })).count).toBe(1);
  });
});

describe('trace au Journal (f)', () => {
  it('libellés français, data.summary clair, ancienne et nouvelle valeur dans data sous des clés lisibles, dernière activité du portefeuille', async () => {
    const { app, alpha, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Premier jet' })).comments[0]!;
    await app.call('comment.edit', { id: c.id, text: 'Version finale' });
    await app.call('comment.remove', { id: c.id });
    const events = (await eventsOf(app, a1.id)).sort((x, y) => x.seq - y.seq);
    expect(events.map((e) => e.action)).toEqual(['comment.added', 'comment.edited', 'comment.removed']);
    expect(events.map((e) => (e.data as { summary: string }).summary)).toEqual([
      `Commentaire ajouté sur ${a1.ref}`,
      `Commentaire modifié sur ${a1.ref}`,
      `Commentaire supprimé sur ${a1.ref}`,
    ]);
    expect(events.every((e) => e.entityId === a1.id && e.projectId === alpha.id)).toBe(true);
    // Le texte d'avant et celui d'après sont dans `data` sous des clés lisibles, jamais dans `changes` (le point les lirait comme
    // des champs de la carte : deux commentaires simultanés y seraient un conflit « même champ »).
    expect(events.every((e) => e.changes.length === 0)).toBe(true);
    expect(events[0]!.data).toMatchObject({ 'Texte après': 'Premier jet' });
    expect(events[1]!.data).toMatchObject({ 'Texte avant': 'Premier jet', 'Texte après': 'Version finale' });
    expect(events[2]!.data).toMatchObject({ 'Texte avant': 'Version finale' });
    expect(events[2]!.data).not.toHaveProperty('Texte après');
    for (const e of events) {
      const keys = Object.keys(e.data as Record<string, unknown>).filter((k) => !['commentId', 'ref', 'summary', 'title'].includes(k));
      expect(keys.every((k) => k === 'Texte avant' || k === 'Texte après'), e.action).toBe(true);
      expect(JSON.stringify(Object.keys(e.data as object))).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
      expect(journalActionText(e.action, e.entityKind), e.action).not.toMatch(/comment\./);
    }
    expect(journalActionText('comment.added', 'comment')).toBe('Commentaire ajouté');
    expect(journalActionText('comment.edited', 'comment')).toBe('Commentaire modifié');
    expect(journalActionText('comment.removed', 'comment')).toBe('Commentaire supprimé');
    // le fil se lit dans l'historique du projet comme dans celui de la carte
    expect((await app.call('history.list', { projectId: alpha.id, limit: 300 })).filter((e) => e.entityKind === 'comment')).toHaveLength(3);
    const row = (await app.call('portfolio.overview', { today: new Date().toISOString().slice(0, 10) })).rows.find((r) => r.projectId === alpha.id)!;
    expect(row.lastActivity?.summary).toBe(`Commentaire supprimé sur ${a1.ref}`);
  });
  it('le genre « comment » s’écrit « Commentaire » dans l’historique, le Journal de l’espace et son filtre', () => {
    const history = readFileSync(new URL('../../src/renderer/features/projects/history-text.ts', import.meta.url), 'utf8');
    expect(history).toMatch(/MODULE_KIND_LABELS[^=]*=\s*\{[\s\S]*?\bcomment:\s*'Commentaire'/);
    const page = readFileSync(new URL('../../src/renderer/features/history/JournalPage.tsx', import.meta.url), 'utf8');
    expect(page).toMatch(/KIND_LABELS[^=]*=\s*\{[\s\S]*?\bcomment:\s*'Commentaire'/);
  });
});

describe('droits en équipe (b, g)', () => {
  async function team() {
    const x = await setup();
    const { app, alpha, beta } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [alpha, beta].map((project) => ({ kind: 'project' as const, projectId: project.id }));
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! });
    return { ...x, as, owner: status.currentAccount!, accounts };
  }

  it('Contributeur et Responsable de projet commentent ; Valideur et Observateur lisent sans écrire ; seul l’auteur modifie ou supprime (même un Responsable ou un administrateur)', async () => {
    const { app, alpha, a1, as } = await team();
    await as('contributeur');
    const mine = (await app.call('comment.add', { itemId: a1.id, text: 'Du Contributeur' })).comments[0]!;
    expect(mine.mine).toBe(true);
    expect(mine.authorName).toBe('Compte Contributeur');
    await app.call('comment.edit', { id: mine.id, text: 'Du Contributeur, corrigé' });

    await as('responsable-projet');
    const seen = await app.call('comment.list', { itemId: a1.id });
    expect(seen.comments[0]).toMatchObject({ text: 'Du Contributeur, corrigé', mine: false });
    const e1 = await rejected(app.call('comment.edit', { id: mine.id, text: 'Non' }), 'FORBIDDEN');
    expect(e1.message).toMatch(/seul son auteur/);
    await rejected(app.call('comment.remove', { id: mine.id }), 'FORBIDDEN');
    const chef = (await app.call('comment.add', { itemId: a1.id, text: 'Du Responsable' })).comments[1]!;

    await as('administrateur');
    await rejected(app.call('comment.edit', { id: chef.id, text: 'Non' }), 'FORBIDDEN');
    await rejected(app.call('comment.remove', { id: chef.id }), 'FORBIDDEN');
    await app.call('comment.add', { itemId: a1.id, text: 'De l’administrateur' });
    expect(rawRows(app).map((r) => r.text)).toEqual(['Du Contributeur, corrigé', 'Du Responsable', 'De l’administrateur']);

    for (const key of ['valideur', 'observateur']) {
      await as(key);
      expect((await app.call('comment.list', { itemId: a1.id })).count).toBe(3);
      expect((await app.call('comment.counts', { projectId: alpha.id })).counts[a1.id]).toBe(3);
      await rejected(app.call('comment.add', { itemId: a1.id, text: 'Non' }), 'FORBIDDEN');
      await rejected(app.call('comment.edit', { id: mine.id, text: 'Non' }), 'FORBIDDEN');
      await rejected(app.call('comment.remove', { id: mine.id }), 'FORBIDDEN');
    }
    expect(rawRows(app)).toHaveLength(3);
  });

  it('un compte sans droit sur un projet ne commente pas, ne lit pas, et ne reçoit pas ses compteurs', async () => {
    const { app, alpha, a1, b1, as, owner } = await team();
    await app.call('access.selectAccount', { accountId: owner.id });
    const only = await app.call('access.createAccount', { name: 'Seul sur Bêta' });
    const role = (await app.call('access.roles')).find((r) => r.fromPreset === 'contributeur')!;
    await app.call('access.assign', { accountId: only.id, roleId: role.id, scope: { kind: 'project', projectId: b1.projectId } });
    await app.call('access.selectAccount', { accountId: only.id });
    await app.call('comment.add', { itemId: b1.id, text: 'Chez moi' });
    await rejected(app.call('comment.add', { itemId: a1.id, text: 'Chez les autres' }), 'FORBIDDEN');
    await rejected(app.call('comment.list', { itemId: a1.id }), 'FORBIDDEN');
    await rejected(app.call('comment.counts', { projectId: alpha.id }), 'FORBIDDEN');
    void as;
  });

  it('lecture limitée (type, objets, règle « @moi ») : comment.counts refusé, aucune écriture ; l’historique ne rend l’événement qu’aux lecteurs de la carte', async () => {
    const { app, alpha, a1, a2, owner } = await team();
    await app.call('comment.add', { itemId: a1.id, text: 'Secret de a1' });
    await app.call('comment.add', { itemId: a2.id, text: 'Secret de a2' });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const byType = await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const byObject = await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: a1.id } }]);
    const byRule = await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    for (const id of [byType, byObject, byRule]) {
      await app.call('access.selectAccount', { accountId: id });
      const e = await rejected(app.call('comment.counts', { projectId: alpha.id }), 'FORBIDDEN');
      expect(JSON.stringify(e)).not.toMatch(/Secret/);
      await rejected(app.call('comment.add', { itemId: a1.id, text: 'Interdit' }), 'FORBIDDEN');
      const history = await app.call('history.list', { projectId: alpha.id, limit: 300 }).catch(() => []);
      for (const ev of history.filter((x) => x.entityKind === 'comment')) expect(ev.entityId).not.toBe(alpha.id);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    const historian = await scoped('Historien', [
      { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'project', projectId: alpha.id } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: a1.id } },
    ]);
    await app.call('access.selectAccount', { accountId: historian });
    const seen = (await app.call('history.list', { projectId: alpha.id, limit: 300 })).filter((ev) => ev.entityKind === 'comment');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((ev) => ev.entityId === a1.id)).toBe(true);
    expect(JSON.stringify(seen)).not.toContain(a2.ref);
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('constat (Demandes 7) : le Contributeur et le groupe « checklist » — résultat relevé tel quel', async () => {
    const { app, a1, as } = await team();
    await as('contributeur');
    let outcome = 'accordé';
    try {
      await app.call('checklist.add', { itemId: a1.id, text: 'Case' });
    } catch (e) {
      outcome = `refusé : ${(e as PosError).code}`;
    }
    // Constat de l'étape 1 (Demandes 7) : le préréglage Contributeur ne couvre pas le groupe « checklist » ; D2B met ses lignes
    // dans le groupe « items » justement pour que le Contributeur commente. Hors mission : `presets.ts` n'est pas touché.
    expect(outcome).toBe('refusé : FORBIDDEN');
  });
});

describe('compteurs (h)', () => {
  it('nombre par carte, sans les commentaires supprimés, cartes sans commentaire absentes', async () => {
    const { app, alpha, beta, a1, a2, b1 } = await setup();
    expect((await app.call('comment.counts', { projectId: alpha.id })).counts).toEqual({});
    await app.call('comment.add', { itemId: a1.id, text: 'un' });
    const two = (await app.call('comment.add', { itemId: a1.id, text: 'deux' })).comments[1]!;
    await app.call('comment.add', { itemId: a2.id, text: 'trois' });
    await app.call('comment.add', { itemId: b1.id, text: 'autre projet' });
    expect((await app.call('comment.counts', { projectId: alpha.id })).counts).toEqual({ [a1.id]: 2, [a2.id]: 1 });
    await app.call('comment.remove', { id: two.id });
    expect((await app.call('comment.counts', { projectId: alpha.id })).counts).toEqual({ [a1.id]: 1, [a2.id]: 1 });
    expect((await app.call('comment.counts', { projectId: beta.id })).counts).toEqual({ [b1.id]: 1 });
  });
});

describe('export, sauvegarde (i)', () => {
  const PW = 'mot-de-passe-de-test';
  const tableOf = (doc: { tables: { name: string; rows: Record<string, unknown>[] }[] }, name: string) => doc.tables.find((t) => t.name === name)!;

  it('la table figure dans l’export ; created_by, updated_by, deleted_by et l’identifiant d’auteur pseudonymisés dans l’export anonymisé', async () => {
    const { app, a1 } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    await app.call('comment.add', { itemId: a1.id, text: 'Un commentaire de Bernard' });
    const gone = (await app.call('comment.add', { itemId: a1.id, text: 'Supprimé par Bernard' })).comments[1]!;
    await app.call('comment.remove', { id: gone.id });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });

    const full = join(out, 'complet.json');
    await app.call('backup.exportData', { destination: full, password: PW });
    const doc = JSON.parse((await decryptPayload(full, { password: PW })).plain.toString('utf8'));
    const rows = tableOf(doc, 'card_comments').rows;
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.created_by === 'Bernard' && r.updated_by === 'Bernard' && r.author_id === bernard.id)).toBe(true);
    expect(rows.find((r) => r.deleted_at)!.deleted_by).toBe('Bernard');

    const anon = join(out, 'anonyme.json');
    await app.call('backup.exportData', { destination: anon, password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(anon, { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    expect(raw).not.toContain(bernard.id);
    const rows2 = tableOf(JSON.parse(raw), 'card_comments').rows;
    expect(rows2).toHaveLength(2);
    for (const r of rows2) {
      expect(r.created_by).toMatch(/^Personne \d+$/);
      expect(r.updated_by).toMatch(/^Personne \d+$/);
    }
    expect(rows2.find((r) => r.deleted_at)!.deleted_by).toMatch(/^Personne \d+$/);
    expect(rows2.find((r) => r.deleted_at)!.text).toBe('');
  });

  it('sauvegarde restaurée et espace rouvert : même fil, même compteur', async () => {
    const { app, alpha, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Un' })).comments[0]!;
    await app.call('comment.add', { itemId: a1.id, text: 'Deux' });
    await app.call('comment.edit', { id: c.id, text: 'Un, corrigé' });
    const gone = (await app.call('comment.add', { itemId: a1.id, text: 'Trois' })).comments[2]!;
    await app.call('comment.remove', { id: gone.id });
    const expected = [await app.call('comment.list', { itemId: a1.id }), await app.call('comment.counts', { projectId: alpha.id })];
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: PW });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    expect([await again.call('comment.list', { itemId: a1.id }), await again.call('comment.counts', { projectId: alpha.id })]).toEqual(expected);
  });
});

describe('auteur en espace individuel (j)', () => {
  it('profil changé (réinstallation, nouveau poste) : modifier et supprimer refusés par une phrase pour la personne ; ajouter, lire et compter fonctionnent', async () => {
    const { app, dir, alpha, a1 } = await setup();
    const c = (await app.call('comment.add', { itemId: a1.id, text: 'Écrit sous le premier profil' })).comments[0]!;
    app.dispose();
    const other = env.makeApp({ settingsDir: join(env.root, 'autres-reglages'), defaultUserName: 'Testeur' });
    await other.call('workspace.open', { directory: dir });
    const t = await other.call('comment.list', { itemId: a1.id });
    expect(t.comments[0]).toMatchObject({ id: c.id, mine: false });
    const e = await rejected(other.call('comment.edit', { id: c.id, text: 'Modifié' }), 'FORBIDDEN');
    expect(e.message).toBe('Ce commentaire a été écrit sous un autre profil de ce poste : seul son auteur peut le modifier.');
    await rejected(other.call('comment.remove', { id: c.id }), 'FORBIDDEN');
    const mine = (await other.call('comment.add', { itemId: a1.id, text: 'Sous le nouveau profil' })).comments[1]!;
    expect(mine.mine).toBe(true);
    await other.call('comment.edit', { id: mine.id, text: 'Corrigé' });
    expect((await other.call('comment.counts', { projectId: alpha.id })).counts[a1.id]).toBe(2);
  });
});
