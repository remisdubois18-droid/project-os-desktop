/**
 * D-1390 : répondre à un commentaire, marquer un fil réglé, le rouvrir. API réelle, bases temporaires : rangement, droits, suppression d'un
 * commentaire qui a des réponses, compte, Journal, recherche, fichier de projet (neuf et ancien), export anonymisé et équipe.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { computeForYou } from '../../src/core/activity';
import { newId } from '../../src/core/domain/ids';
import { commentGroups, settledIds, threadRoots, threadSettled, threadView, type ThreadMember } from '../../src/core/domain/card-notes';
import { simpleMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admet, ana, equipeAssemblee, membre, ordinateur, parFichier, profil, projetPartage, soi, tour } from '../helpers/equipe-assemblee';
import { fermerPostes, partage, type Envoi } from '../helpers/postes';

describe('ranger et régler, sans base', () => {
  const m = (id: string, parentId: string | null = null, deletedAt: string | null = null): ThreadMember => ({ id, parentId, deletedAt });
  it('un seul niveau ; parent absent, soi-même ou en rond : à la première place, jamais caché', () => {
    expect([...threadRoots([m('a'), m('b', 'a'), m('c', 'b'), m('d', 'absent')])]).toEqual([['a', 'a'], ['b', 'a'], ['c', 'a'], ['d', 'd']]);
    expect([...threadRoots([m('x', 'x'), m('y', 'z'), m('z', 'y')])]).toEqual([['x', 'x'], ['y', 'y'], ['z', 'z']]);
  });
  it('réglé, sauf si une réponse n’était pas lue ou si tout est supprimé', () => {
    expect(threadSettled([m('a'), m('b', 'a')], ['a', 'b'])).toBe(true);
    expect(threadSettled([m('a'), m('b', 'a')], ['a'])).toBe(false);
    expect(threadSettled([m('a'), m('b', 'a', '4')], ['a'])).toBe(true);
    expect(threadSettled([m('a', null, '2')], ['a'])).toBe(false);
    expect(threadSettled([m('a')], null)).toBe(false);
    // Une réponse lue puis retirée ne compense pas une réponse jamais lue.
    expect(threadSettled([m('a'), m('c', 'a')], ['a', 'b'])).toBe(false);
  });
  it('une liste illisible ne cache rien', () => {
    expect([null, '["a",3]', '{}', 'x'].map(settledIds)).toEqual([null, ['a'], [], []]);
  });
  it('chaque commentaire se montre une fois, dans l’ordre', () => {
    const groups = commentGroups([{ id: 'a' }, { id: 'b' }, { id: 'c', replyTo: 'a' }, { id: 'd', replyTo: 'absent' }, { id: 'e', replyTo: 'a' }, { id: 'f', replyTo: 'c' }]);
    expect(groups.map((g) => [g.root.id, g.replies.map((r) => r.id)])).toEqual([['a', ['c', 'e']], ['b', []], ['d', []], ['f', []]]);
  });
});

describe('un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let fiche: { id: string; ref: string };
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Fils' });
    projectId = (await app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    fiche = await app.call('items.create', { projectId, typeKey: 'action', title: 'Commander les postes' });
  });
  afterEach(() => env.cleanup());

  const lire = async () => (await app.call('comment.list', { itemId: fiche.id })).comments;
  const ecrire = async (text: string, replyTo?: string) => {
    const avant = new Set((await lire()).map((c) => c.id));
    return (await app.call('comment.add', { itemId: fiche.id, text, ...(replyTo ? { replyTo } : {}) })).comments.find((c) => !avant.has(c.id))!;
  };
  const traces = async () => (await app.call('history.list', { projectId, kinds: ['comment'] })).map((e) => [e.action, (e.data as { summary: string }).summary]);
  const autrePersonne = (id: string) => app.requireSession().db.run("UPDATE card_comments SET author_id = 'autre', created_by = 'Inès Moreau' WHERE id = ?", id);

  it('une réponse à une réponse se range sous le même commentaire ; la fiche ne change pas', async () => {
    const avant = await app.call('items.get', { id: fiche.id });
    const premier = await ecrire('Quel modèle ?');
    const autre = await ecrire('Autre sujet');
    const une = await ecrire('Le petit', premier.id);
    const deux = await ecrire('Le grand', une.id);
    expect((await lire()).map((c) => [c.text, c.replyTo])).toEqual([['Quel modèle ?', undefined], ['Autre sujet', undefined], ['Le petit', premier.id], ['Le grand', premier.id]]);
    expect(deux.replyTo).toBe(premier.id);
    expect(autre).not.toHaveProperty('replyTo');
    expect(await app.call('items.get', { id: fiche.id })).toEqual(avant);
    expect((await traces())[0]).toEqual(['comment.added', `Réponse ajoutée sur ${fiche.ref}`]);
  });

  it('refusé, rien d’écrit : commentaire supprimé, inconnu, d’une autre fiche, réponse posée à un endroit', async () => {
    const ailleurs = await app.call('items.create', { projectId, typeKey: 'action', title: 'Ailleurs' });
    const la = (await app.call('comment.add', { itemId: ailleurs.id, text: 'Là' })).comments[0]!;
    const premier = await ecrire('À supprimer');
    await app.call('comment.remove', { id: premier.id });
    await expect(ecrire('Trop tard', premier.id)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ce commentaire a été supprimé : répondez à un autre commentaire.' });
    await expect(ecrire('Là-bas', la.id)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(ecrire('Personne', newId())).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const vivant = await ecrire('Vivant');
    await expect(app.call('comment.add', { itemId: fiche.id, text: 'Ici', replyTo: vivant.id, place: { versionId: newId(), page: 1, x: 0, y: 0 } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await lire()).toHaveLength(2);
  });

  it('réglé puis rouvert : par qui, quand, au Journal ; deux fois de suite, rien de plus ; le commentaire ne change pas', async () => {
    const premier = await ecrire('Quel modèle ?');
    autrePersonne(premier.id);
    const une = await ecrire('Le petit', premier.id);
    const avant = app.requireSession().db.all('SELECT * FROM card_comments ORDER BY id');
    const regle = await app.call('comment.settle', { id: une.id, settled: true });
    expect(regle.comments[0]!.settled).toEqual({ at: expect.stringMatching(/^\d{4}-/), by: app.requireSession().actor.name });
    expect(regle.comments[1]).not.toHaveProperty('settled');
    expect(regle.count).toBe(2);
    expect((await app.call('comment.counts', { projectId })).counts).toEqual({ [fiche.id]: 2 });
    expect(await app.call('comment.settle', { id: premier.id, settled: true })).toEqual(regle);
    expect((await app.call('comment.settle', { id: premier.id, settled: false })).comments[0]).not.toHaveProperty('settled');
    await app.call('comment.settle', { id: premier.id, settled: false });
    expect(app.requireSession().db.all('SELECT * FROM card_comments ORDER BY id')).toEqual(avant);
    expect((await traces()).slice(0, 3)).toEqual([
      ['comment.reopened', `Commentaire rouvert sur ${fiche.ref}`],
      ['comment.settled', `Commentaire réglé sur ${fiche.ref}`],
      ['comment.added', `Réponse ajoutée sur ${fiche.ref}`],
    ]);
  });

  it('répondre rouvre un fil réglé, et le Journal le dit ; le corriger ne le rouvre pas', async () => {
    const premier = await ecrire('Quel modèle ?');
    await app.call('comment.settle', { id: premier.id, settled: true });
    expect((await app.call('comment.edit', { id: premier.id, text: 'Quel modèle, au juste ?' })).comments[0]).toHaveProperty('settled');
    await ecrire('En fait non', premier.id);
    expect((await lire())[0]).not.toHaveProperty('settled');
    expect((await traces())[0]![1]).toBe(`Réponse ajoutée sur ${fiche.ref} : le commentaire réglé est rouvert`);
    expect((await app.call('comment.settle', { id: premier.id, settled: true })).comments[0]).toHaveProperty('settled');
  });

  it('l’heure d’un autre ordinateur ne compte pas : une réponse lue se règle, même datée en avance', async () => {
    const premier = await ecrire('Quel modèle ?');
    const une = await ecrire('Le petit', premier.id);
    app.requireSession().db.run("UPDATE card_comments SET created_at = '2099-01-01T00:00:00.000Z' WHERE id = ?", une.id);
    const [racine] = (await app.call('comment.settle', { id: premier.id, settled: true })).comments;
    expect(racine!.settled!.at < '2099').toBe(true);
  });

  it('un geste dit ce que la personne lisait : changé depuis, il est refusé et rien ne s’écrit', async () => {
    const premier = await ecrire('Quel modèle ?');
    const lu = async () => threadView(await lire(), premier.id);
    const vide = await lu();
    await ecrire('Le petit', premier.id);
    await expect(app.call('comment.settle', { id: premier.id, settled: true, from: vide })).rejects.toMatchObject({ code: 'CONFLICT', message: 'Ce commentaire a changé entre-temps : relisez-le avant de le marquer comme réglé.' });
    expect((await lire())[0]).not.toHaveProperty('settled');
    await app.call('comment.settle', { id: premier.id, settled: true, from: await lu() });
    const regle = await lu();
    expect(regle.settledAt).not.toBeNull();
    // Rouvert, une réponse arrive, puis « Annuler » : le fil ne se referme pas sur elle.
    const rouvert = threadView((await app.call('comment.settle', { id: premier.id, settled: false, from: regle })).comments, premier.id);
    expect(rouvert).toEqual({ settledAt: null, ids: regle.ids });
    await ecrire('Attends', premier.id);
    await expect(app.call('comment.settle', { id: premier.id, settled: true, from: rouvert })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Réglé, puis rouvert par une réponse : « Annuler » n'a plus rien à défaire, et ne s'en plaint pas.
    const encore = threadView((await app.call('comment.settle', { id: premier.id, settled: true })).comments, premier.id);
    await ecrire('Encore', premier.id);
    expect((await app.call('comment.settle', { id: premier.id, settled: false, from: encore })).comments[0]).not.toHaveProperty('settled');
    // Réglé de nouveau, autrement : l'annulation d'avant ne le rouvre pas.
    await app.call('comment.settle', { id: premier.id, settled: true });
    await expect(app.call('comment.settle', { id: premier.id, settled: false, from: encore })).rejects.toMatchObject({ code: 'CONFLICT', message: 'Ce commentaire a changé entre-temps : relisez-le avant de le rouvrir.' });
  });

  it('un commentaire supprimé garde ses réponses sous sa ligne ; on y répond encore ; tout supprimé, rien n’est à régler', async () => {
    const premier = await ecrire('Quel modèle ?');
    const une = await ecrire('Le petit', premier.id);
    await app.call('comment.settle', { id: premier.id, settled: true });
    const apres = await app.call('comment.remove', { id: premier.id });
    expect(apres.comments.map((c) => [c.text, c.deletedBy !== null, c.replyTo ?? null])).toEqual([['', true, null], ['Le petit', false, premier.id]]);
    expect(apres.comments[0]).toHaveProperty('settled');
    expect(apres.count).toBe(1);
    const deux = await ecrire('Et l’écran ?', une.id);
    expect(deux.replyTo).toBe(premier.id);
    for (const id of [une.id, deux.id]) await app.call('comment.remove', { id });
    expect((await lire())[0]).not.toHaveProperty('settled');
    await expect(app.call('comment.settle', { id: premier.id, settled: true })).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });

  it('projet clôturé, fiche supprimée : ni réponse, ni fil réglé ou rouvert', async () => {
    const premier = await ecrire('Quel modèle ?');
    const supprimer = await app.call('items.delete', { id: fiche.id, rev: (await app.call('items.get', { id: fiche.id })).rev });
    await expect(ecrire('Non', premier.id)).rejects.toThrow(/restaurez-le/);
    await expect(app.call('comment.settle', { id: premier.id, settled: true })).rejects.toThrow(/restaurez-le/);
    await app.call('items.restore', { id: fiche.id, rev: supprimer.rev });
    await app.call('projects.close', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, kind: 'approved', comment: 'Terminé' });
    await expect(ecrire('Non', premier.id)).rejects.toThrow();
    await expect(app.call('comment.settle', { id: premier.id, settled: true })).rejects.toThrow();
    expect(app.requireSession().db.all('SELECT * FROM card_comment_threads')).toEqual([]);
  });

  it('la recherche trouve une réponse, même dans un fil réglé', async () => {
    const premier = await ecrire('Quel modèle ?');
    await ecrire('Le modèle zorglub', premier.id);
    await app.call('comment.settle', { id: premier.id, settled: true });
    const found = await app.call('search.run', { query: 'zorglub' });
    expect(JSON.stringify(found)).toContain(fiche.id);
  });

  it('export anonymisé : qui a répondu et qui a réglé n’y sont plus', async () => {
    const premier = await ecrire('Quel modèle ?');
    autrePersonne(premier.id);
    await ecrire('Le petit', premier.id);
    await app.call('comment.settle', { id: premier.id, settled: true });
    const s = app.requireSession();
    s.db.run("UPDATE card_comment_threads SET updated_by = 'Inès Moreau'");
    const chemin = join(env.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: chemin, plain: true, privacy: { anonymizeOthers: true } });
    const { readFileSync } = await import('node:fs');
    const texte = readFileSync(chemin, 'utf8');
    expect(texte).toContain('card_comment_threads');
    expect(texte).not.toContain('Moreau');
  });
});

describe('fichier de projet', () => {
  equipeAssemblee();
  it('réponses et fils réglés partent avec le projet, et reviennent', async () => {
    const bo = await ordinateur('Bo');
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const itemId = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' })).id;
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await ana.call('comment.add', { itemId, text: 'Le petit', replyTo: premier.id });
    await ana.call('comment.settle', { id: premier.id, settled: true });
    await parFichier(ana, bo, projet);
    const sans = (c: { mine?: boolean }) => ({ ...c, mine: null });
    expect((await bo.call('comment.list', { itemId })).comments.map(sans)).toEqual((await ana.call('comment.list', { itemId })).comments.map(sans));
  }, 120_000);

  it('un fichier fait avant cette évolution se reprend : commentaires simples, aucun fil', async () => {
    const env2 = testEnv();
    try {
      const vieux = env2.makeApp({ modules: BACKEND_MODULES.map((x) => (x.id === 'comments' ? { ...x, migrations: x.migrations!.slice(0, 2), replication: { replicatedTables: ['card_comments'] }, tableScopes: { card_comments: x.tableScopes!.card_comments! } } : x)) });
      await vieux.call('workspace.create', { directory: join(env2.workspacesDir, 'vieux'), name: 'Vieux' });
      const projet = (await vieux.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
      const itemId = (await vieux.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' })).id;
      const s = vieux.requireSession();
      s.db.run("INSERT INTO card_comments (id, item_id, project_id, author_id, text, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, 'a', 'Écrit avant', '2026-12-01T08:00:00.000Z', 'Camille', '2026-12-01T08:00:00.000Z', 'Camille')", newId(), itemId, projet);
      const filePath = join(env2.root, 'vieux.posprojet');
      await vieux.call('projectfile.createSigner', {}).catch(() => undefined);
      await vieux.call('projectfile.build', { projectId: projet, filePath, plain: true });
      await ana.call('projectfile.recognize', { filePath, name: 'Vieux' });
      const vu = await ana.call('projectfile.inspect', { filePath });
      await ana.call('projectfile.take', { filePath, expected: { bodySha256: vu.bodySha256, offerId: vu.relay.offer?.relayId ?? null, motiveRequired: vu.relay.motiveRequired, signerFingerprint: vu.signature.fingerprint! }, ...(vu.relay.motiveRequired && { motive: 'Reprise' }) });
      const [seul] = (await ana.call('comment.list', { itemId })).comments;
      expect(seul).toMatchObject({ text: 'Écrit avant' });
      expect((await ana.call('comment.add', { itemId, text: 'Réponse', replyTo: seul!.id })).comments[1]!.replyTo).toBe(seul!.id);
    } finally {
      env2.cleanup();
    }
  }, 120_000);
});

describe('équipe', () => {
  equipeAssemblee();
  const vue = async (o: typeof ana, itemId: string) => (await o.call('comment.list', { itemId })).comments.map((c) => [c.text, c.replyTo ?? null, c.settled?.by ?? null]);

  it('en Lecture : Bo répond et règle le fil d’Ana ; Ana le voit, est prévenue, et le rouvre', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const itemId = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' })).id;
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await tour(ana, bo);
    await bo.call('comment.add', { itemId, text: 'Le petit', replyTo: premier.id });
    await bo.call('comment.settle', { id: premier.id, settled: true });
    await tour(bo, ana);
    expect(await vue(ana, itemId)).toEqual([['Quel modèle ?', null, 'Bo'], ['Le petit', premier.id, null]]);
    const events = await ana.call('history.list', { projectId: projet, limit: 200 });
    const moi = { actorId: ana.s.actor.id, name: 'Ana' };
    expect(computeForYou([{ id: projet, name: 'Site', definition: simpleMethod, events }], moi, [{ name: 'Ana' }, { name: 'Bo' }]).lines.map((l) => [l.kind, l.by])).toEqual([['reply', 'Bo']]);
    // Le commentaire d'Ana n'est plus parmi ce qui est lu : la réponse le nomme quand même.
    expect(computeForYou([{ id: projet, name: 'Site', definition: simpleMethod, events: events.filter((e) => e.actorName === 'Bo') }], moi, []).lines.map((l) => l.kind)).toEqual(['reply']);
    await ana.call('comment.settle', { id: premier.id, settled: false });
    await tour(ana, bo);
    expect((await vue(bo, itemId))[0]).toEqual(['Quel modèle ?', null, null]);
  }, 120_000);

  it.each([['avant', false], ['après', true]])('réglé ici pendant une réponse là-bas, écrite %s : le fil reste ouvert chez les deux, la réponse ne se manque pas', async (_quand, after) => {
    const { bo, fiche: itemId } = await projetPartage();
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await tour(ana, bo);
    const regler = () => ana.call('comment.settle', { id: premier.id, settled: true });
    if (after) await regler();
    await new Promise((fait) => setTimeout(fait, 5));
    await bo.call('comment.add', { itemId, text: 'Attends', replyTo: premier.id });
    await new Promise((fait) => setTimeout(fait, 5));
    if (!after) await regler();
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect(await vue(o, itemId), o.nom).toEqual([['Quel modèle ?', null, null], ['Attends', premier.id, null]]);
    // Lue, elle se règle avec le reste.
    await regler();
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect((await vue(o, itemId))[0], o.nom).toEqual(['Quel modèle ?', null, 'Ana']);
  }, 120_000);

  it('une réponse prévient l’auteur du commentaire et ceux qui y ont répondu, chacun avec ses mots', async () => {
    const { bo, fiche: itemId, projet } = await projetPartage();
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await tour(ana, bo);
    await bo.call('comment.add', { itemId, text: 'Le petit', replyTo: premier.id });
    await tour(bo, ana);
    await ana.call('comment.add', { itemId, text: 'D’accord', replyTo: premier.id });
    await tour(ana, bo);
    const pour = async (o: typeof ana, seulement?: string) => {
      const events = (await o.call('history.list', { projectId: projet, limit: 200 })).filter((e) => seulement === undefined || e.actorName === seulement);
      return computeForYou([{ id: projet, name: 'Site', definition: simpleMethod, events }], { actorId: o.s.actor.id, name: o.nom }, []).lines.filter((l) => l.kind === 'reply').map((l) => [l.by, l.alsoReplied ?? false]);
    };
    expect(await pour(ana)).toEqual([['Bo', false]]);
    expect(await pour(bo)).toEqual([['Ana', true]]);
    // Sa propre réponse n'est plus parmi ce qui est lu : la nouvelle réponse le nomme quand même.
    expect(await pour(bo, 'Ana')).toEqual([['Ana', true]]);
  }, 120_000);

  it('réglé par les deux en même temps, ou réglé et rouvert : même état partout, aucun désaccord à trancher', async () => {
    const { bo, fiche: itemId } = await projetPartage();
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await tour(ana, bo);
    await ana.call('comment.settle', { id: premier.id, settled: true });
    await bo.call('comment.settle', { id: premier.id, settled: true });
    await tour(ana, bo, ana, bo);
    expect(await vue(ana, itemId)).toEqual(await vue(bo, itemId));
    expect((await vue(ana, itemId))[0]![2]).not.toBeNull();
    await ana.call('comment.settle', { id: premier.id, settled: false });
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) {
      expect((await vue(o, itemId))[0]![2], o.nom).toBeNull();
      expect(o.s.db.all('SELECT * FROM team_conflicts'), o.nom).toEqual([]);
      expect(o.s.db.all("SELECT * FROM team_ops WHERE state = 'refused'"), o.nom).toEqual([]);
    }
    expect(soi(bo).device_id).not.toBe(soi(ana).device_id);
  }, 120_000);

  it('réglé en même temps sans avoir lu la même chose : ouvert partout tant qu’une réponse n’est pas lue, et rien à trancher', async () => {
    const { bo, fiche: itemId } = await projetPartage();
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await tour(ana, bo);
    for (const [o, text] of [[ana, 'Le petit'], [bo, 'Le grand']] as const) {
      await o.call('comment.add', { itemId, text, replyTo: premier.id });
      await o.call('comment.settle', { id: premier.id, settled: true });
    }
    await tour(ana, bo, ana, bo);
    const rienATrancher = async () => {
      for (const o of [ana, bo]) {
        expect(o.s.db.all('SELECT * FROM team_conflicts'), o.nom).toEqual([]);
        expect((await o.call('team.review', {})).total, o.nom).toBe(0);
      }
    };
    for (const o of [ana, bo]) expect((await vue(o, itemId)).map((v) => v[2]), o.nom).toEqual([null, null, null]);
    await rienATrancher();
    // Ana le règle après avoir tout lu, pendant que Bo le règle puis le rouvre.
    await ana.call('comment.settle', { id: premier.id, settled: true });
    await bo.call('comment.settle', { id: premier.id, settled: true });
    await bo.call('comment.settle', { id: premier.id, settled: false });
    await tour(ana, bo, ana, bo);
    expect(await vue(ana, itemId)).toEqual(await vue(bo, itemId));
    await rienATrancher();
  }, 120_000);

  it('commentaire supprimé ici pendant une réponse là-bas : la réponse arrive sous la ligne « supprimé »', async () => {
    const { bo, fiche: itemId } = await projetPartage();
    const premier = (await ana.call('comment.add', { itemId, text: 'Quel modèle ?' })).comments[0]!;
    await tour(ana, bo);
    await ana.call('comment.remove', { id: premier.id });
    await bo.call('comment.add', { itemId, text: 'Le petit', replyTo: premier.id });
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect(await vue(o, itemId), o.nom).toEqual([['', null, null], ['Le petit', premier.id, null]]);
  }, 120_000);
});

describe('poste resté à une version plus ancienne', () => {
  afterEach(fermerPostes);
  it('un fil réglé et un commentaire de la version suivante l’attendent, sans refus ni perte', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    const premier = ((await b!.app.call('comment.add', { itemId: fiche, text: 'Quel modèle ?' })) as { comments: { id: string }[] }).comments[0]!;
    await b!.app.call('comment.settle', { id: premier.id, settled: true });
    const lots = b!.envoyer() as Envoi[];
    // Ce que ce poste-ci ne connaît pas encore, tel qu'il le verrait : une table et une colonne d'un autre nom.
    const venu = lots.map((lot) => {
      const copie = structuredClone(lot);
      copie.op.schema = 'f'.repeat(64);
      for (const r of copie.op.rows) {
        if (r.table === 'card_comment_threads') r.table = 'fils_d_apres';
        for (const c of r.cells) if (c.column === 'parent_id' && r.table === 'card_comments') c.column = 'colonne_d_apres';
      }
      return copie;
    });
    a!.recevoir(venu);
    const etats = a!.s.db.all<{ state: string; reason: string }>('SELECT state, reason FROM team_ops');
    expect(etats.filter((e) => e.state === 'refused')).toEqual([]);
    expect(etats.filter((e) => e.state === 'waiting')).not.toEqual([]);
    expect(a!.s.db.all('SELECT * FROM card_comments')).toEqual([]);
    a!.s.db.run("DELETE FROM team_ops WHERE state = 'waiting'");
    a!.recevoir(lots);
    expect(((await a!.app.call('comment.list', { itemId: fiche })) as { comments: { settled?: unknown }[] }).comments[0]).toHaveProperty('settled');
  }, 90_000);
});
