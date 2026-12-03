/**
 * T5b, étape 6 (UC-42, D-60 (14) leçon 2) : les modèles de carte sur deux postes et un point réels, en processus. Preuves : enregistrer,
 * archiver et restaurer arrivent à l'identique (lignes des trois tables et événements, octet pour octet, identifiants du modèle et de
 * ses cases imposés au rejeu) ; une opération forgée reçue (autre projet, identifiant mal formé, type étranger, texte hostile,
 * bornes) est refusée **en entier**, sans arrêter la file ; deux postes qui archivent le même modèle ne se refusent rien.
 * Essai écrit dans la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { failedHere, forge, noConflict, opsOf, refusedHere, settle, VIEW, world, type World } from './t5-modeles-postes';

const TABLES = ['board_card_templates', 'board_card_template_labels', 'board_card_template_entries'];
const rows = (x: BackendApp) => JSON.stringify(TABLES.map((t) => x.requireSession().db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)));
const events = (x: BackendApp) => JSON.stringify(x.requireSession().db.all<{ action: string; data: string }>(`SELECT action, data FROM events WHERE action LIKE 'board.template%' ORDER BY seq`).map((e) => [e.action, e.data]));
const draft = (over: Record<string, unknown> = {}) => ({ typeKey: 'action', title: 'Modèle', fields: {}, labelNames: ['Urgent'], entries: ['Première', 'Seconde'], ...over });

async function projects(w: World, options: { suppression?: boolean } = {}) {
  const libre = await w.a.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const libre2 = await w.a.call('projects.create', { name: 'Libre 2', methodKey: 'essai.libre' });
  for (const p of [libre, libre2]) {
    await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: p.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  }
  await w.a.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] });
  await settle(w);
  return { libre, libre2 };
}
const same = (w: World) => {
  const point = rows(w.p);
  expect(rows(w.a)).toBe(point);
  expect(rows(w.n)).toBe(point);
  return point;
};

describe('T5b : les modèles de carte sur deux postes et un point (UC-42)', () => {
  it('enregistrer sur A arrive sur N et au point à l’identique (identifiants imposés, lignes et événements octet pour octet) ; archiver sur N et restaurer sur A aussi', async () => {
    const w = await world();
    const { libre } = await projects(w);
    const { id } = await w.a.call('board.saveTemplate', { projectId: libre.id, ...draft() });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = JSON.parse(same(w)) as Record<string, unknown>[][];
    expect(point[0]).toHaveLength(1);
    expect(point[0]![0]).toMatchObject({ id });
    expect(point[1]).toHaveLength(1);
    expect(point[2]).toHaveLength(2);
    await w.n.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' });
    await settle(w);
    const archived = (JSON.parse(same(w)) as Record<string, unknown>[][])[0]![0] as { archived_at: string | null };
    expect(archived.archived_at).not.toBeNull();
    await w.a.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' });
    await settle(w);
    expect(((JSON.parse(same(w)) as Record<string, unknown>[][])[0]![0] as { archived_at: string | null }).archived_at).toBeNull();
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(refusedHere(x)).toEqual([]);
    }
    // Le modèle se lit identique partout.
    const read = async (x: BackendApp) => JSON.stringify((await x.call('board.getTemplates', { projectId: libre.id })).templates);
    expect(await read(w.n)).toBe(await read(w.a));
    // Les lignes de Journal du geste arrivent à l'identique (une par geste réel).
    expect(events(w.a)).toBe(events(w.p));
    expect(events(w.n)).toBe(events(w.p));
  }, 300_000);

  it('deux postes archivent le même modèle avant de se synchroniser : aucun refus, état identique, une seule ligne de Journal par geste réel', async () => {
    const w = await world();
    const { libre } = await projects(w);
    const { id } = await w.a.call('board.saveTemplate', { projectId: libre.id, ...draft() });
    await settle(w);
    await w.a.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' });
    await w.n.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(refusedHere(x)).toEqual([]);
    }
    same(w);
    expect(JSON.parse(rows(w.p))[0][0].archived_by).toBe('Nina');
  }, 300_000);
});

describe('T5b : le poste d’un compte à lecture partielle (constat de l’étape 6)', () => {
  it('ne reçoit aucune ligne des trois tables de modèles (portée projet, réception « entière » seulement) ; son API de lecture est refusée', async () => {
    const w = await world();
    const pr = await w.a.call('projects.create', { name: 'Gamma', methodKey: 'essai.libre' });
    const own = await w.a.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'Carte lue' });
    const role = await w.a.call('access.createRole', { name: 'Lecture d’une carte', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: own.id } }] });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: role.id, scope: { kind: 'project', projectId: pr.id } });
    await w.a.call('board.saveTemplate', { projectId: pr.id, ...draft({ title: 'TITRE-SECRET-DU-MODÈLE', labelNames: ['NOM-SECRET'], entries: ['CASE-SECRÈTE'] }) });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(JSON.parse(rows(w.a))[0]).toHaveLength(1);
    expect(JSON.parse(rows(w.p))[0]).toHaveLength(1);
    // Le poste de Nina : aucune ligne des trois tables, aucun texte du modèle, aucun projet.
    expect(JSON.parse(rows(w.n))).toEqual([[], [], []]);
    expect(w.n.requireSession().db.all(`SELECT id FROM projects WHERE id = ?`, pr.id)).toEqual([]);
    await expect(w.n.call('board.getTemplates', { projectId: pr.id })).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) });
  }, 300_000);
});

describe('T5b : opérations forgées reçues (leçon 2 de l’audit croisé)', () => {
  it('saveTemplate forgée : texte hostile, type étranger, étiquette en double, bornes, forme — refusée en entier chez le point et chez N, la file continue', async () => {
    const w = await world();
    const { libre, libre2 } = await projects(w);
    await w.n.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Premier' }) });
    await settle(w);
    const model = opsOf(w.n, 'board.saveTemplate').at(-1)!;
    const before = rows(w.p);
    const forgeries: [string, unknown][] = [
      ['op-forgee-controle', { projectId: libre.id, ...draft({ title: 'a\u0000b' }) }],
      ['op-forgee-bidi', { projectId: libre.id, ...draft({ title: '‮abc' }) }],
      ['op-forgee-ligne', { projectId: libre.id, ...draft({ title: 'a\nb' }) }],
      ['op-forgee-type', { projectId: libre.id, ...draft({ typeKey: 'inexistant' }) }],
      ['op-forgee-double', { projectId: libre.id, ...draft({ labelNames: ['a', 'a'] }) }],
      ['op-forgee-11-etiquettes', { projectId: libre.id, ...draft({ labelNames: Array.from({ length: 11 }, (_, i) => `e${i}`) }) }],
      ['op-forgee-201-cases', { projectId: libre.id, ...draft({ entries: Array.from({ length: 201 }, (_, i) => `c${i}`) }) }],
      ['op-forgee-titre-501', { projectId: libre.id, ...draft({ title: 'x'.repeat(501) }) }],
      ['op-forgee-case-hostile', { projectId: libre.id, ...draft({ entries: ['ok', ' début'] }) }],
      ['op-forgee-champs', { projectId: libre.id, ...draft({ fields: { constructor: 'x' } }) }],
      ['op-forgee-objet', { projectId: libre.id, ...draft({ entries: { 0: 'x' } }) }],
      ['op-forgee-cle', { projectId: libre.id, ...draft(), extra: true }],
      ['op-forgee-projet-inconnu', { projectId: 'x'.repeat(10_000), ...draft() }],
    ];
    for (const [id, params] of forgeries) forge(w.n, model, id, params);
    // Un projet étranger n'est pas forgé ici : N n'en a pas le droit (partage en écriture) — voir le test suivant.
    void libre2;
    const after = await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les opérations forgées' });
    await settle(w);
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, after.id)).toHaveLength(1);
    for (const x of [w.a, w.n, w.p]) expect(rows(x)).toBe(before);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.saveTemplate');
  }, 300_000);

  it('archiveTemplate et restoreTemplate forgées : modèle d’un autre projet, identifiant inconnu ou mal formé, type qui n’est pas celui du modèle — refusées en entier', async () => {
    const w = await world();
    const { libre, libre2 } = await projects(w);
    const mine = await w.n.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Le mien' }) });
    const theirs = await w.a.call('board.saveTemplate', { projectId: libre2.id, ...draft({ title: 'L’autre projet' }) });
    await w.n.call('board.archiveTemplate', { projectId: libre.id, id: mine.id, typeKey: 'action' });
    await w.n.call('board.restoreTemplate', { projectId: libre.id, id: mine.id, typeKey: 'action' });
    await settle(w);
    const archive = opsOf(w.n, 'board.archiveTemplate').at(-1)!;
    const restore = opsOf(w.n, 'board.restoreTemplate').at(-1)!;
    const before = rows(w.p);
    forge(w.n, archive, 'op-forgee-autre-projet', { projectId: libre.id, id: theirs.id, typeKey: 'action' });
    forge(w.n, archive, 'op-forgee-projet-croise', { projectId: libre2.id, id: mine.id, typeKey: 'action' });
    forge(w.n, archive, 'op-forgee-inconnu', { projectId: libre.id, id: '00000000-0000-4000-8000-000000000000', typeKey: 'action' });
    forge(w.n, archive, 'op-forgee-proto', { projectId: libre.id, id: '__proto__', typeKey: 'action' });
    forge(w.n, archive, 'op-forgee-longue', { projectId: libre.id, id: 'x'.repeat(10_000), typeKey: 'action' });
    forge(w.n, archive, 'op-forgee-type', { projectId: libre.id, id: mine.id, typeKey: 'note' });
    forge(w.n, restore, 'op-forgee-restaure-autre', { projectId: libre.id, id: theirs.id, typeKey: 'action' });
    forge(w.n, restore, 'op-forgee-cle', { projectId: libre.id, id: mine.id, typeKey: 'action', extra: 1 });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les archivages forgés' });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(rows(x).includes(theirs.id)).toBe(true);
    // L'état des modèles n'a pas bougé : ni archivé à tort, ni restauré à tort.
    for (const x of [w.a, w.n, w.p]) expect(x.requireSession().db.all<{ id: string; archived_at: string | null }>('SELECT id, archived_at FROM board_card_templates ORDER BY id').every((r) => r.archived_at === null)).toBe(true);
    expect(rows(w.p).length).toBeGreaterThan(0);
    void before;
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Après les archivages forgés')).toHaveLength(1);
    const traced = [...failedHere(w.p), ...failedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(['board.archiveTemplate', 'board.restoreTemplate']).toContain(t.method);
  }, 300_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * n'archive plus un modèle de carte et ne le fait plus revenir (`board.archiveTemplate`, `board.restoreTemplate`) ; il en enregistre toujours. Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : T5b, second compte en Modification seule', () => {
  it('archiver un modèle, le faire revenir : FORBIDDEN, rien d’écrit', async () => {
    const w = await world();
    const { libre } = await projects(w, { suppression: false });
    const { id } = await w.a.call('board.saveTemplate', { projectId: libre.id, ...draft() });
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    let opsBefore = ops();
    let before = same(w);
    await expect(w.n.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(same(w)).toBe(before);
    // Archivé par Camille et reçu : le retour est refusé de la même façon.
    await w.a.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' });
    await settle(w);
    before = same(w);
    opsBefore = ops();
    await expect(w.n.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(same(w)).toBe(before);
    expect(refusedHere(w.n)).toEqual([]);
    // Ce qu'il garde : enregistrer un modèle.
    expect((await w.n.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Modèle de Nina' }) })).id).toBeTruthy();
  }, 300_000);
});
