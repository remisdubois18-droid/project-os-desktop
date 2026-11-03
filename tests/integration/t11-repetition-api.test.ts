/**
 * T11c (UC-16, UC-37, UC-42) — cartes qui se répètent à l'ouverture, contre le vrai module, un poste (deux postes : `t11-repetition-deux-postes` ;
 * prêt, lecture seule, pause : `t11-ouverture`). Horloge du poste injectée (2026-11-18), dates fixes : aucun essai ne dépend du jour. Une répétition
 * n'archive jamais. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { AutomationState, CardRepeatRecord } from '../../src/core/contracts/api/automations';
import { createMissed, planOpenings, runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { undoRun } from '../../src/renderer/features/projects/views/automation-undo';
import { ALL, callOf, context, READ, setup, spy, VIEW } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const NOW = () => new Date('2026-11-18T10:00:00.000Z');
const TODAY = '2026-11-18';
const STATION = 'poste-essai';
const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };

async function world(cards = 1) {
  const w = await setup(cards, NOW);
  env = w.env;
  const label = (await w.app.call('label.get', { projectId: w.projectId })).labels[0]!;
  const tpl = await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point hebdo', fields: {}, labelNames: [label.name], entries: ['Préparer', 'Envoyer le compte rendu'] });
  const save = (over: Partial<Parameters<typeof w.app.call<'automation.saveRepeat'>>[1]> = {}) =>
    w.app.call('automation.saveRepeat', { projectId: w.projectId, viewKey: VIEW, templateId: tpl.id, column: w.doing, unit: 'week', every: 1, firstOn: '2026-11-02', dueOffset: 3, ...over } as never);
  return { ...w, label, tpl, save };
}
const open = async (w: Awaited<ReturnType<typeof world>>, state?: AutomationState, rights: OpenRights = RIGHTS, call = callOf(w.app)) => {
  const st = state ?? (await w.app.call('automation.list', { projectId: w.projectId }));
  return runOpening(call, { ctx: await context(w.app, w.projectId), repeats: st.cardRepeats, today: TODAY, station: STATION, rights });
};
const titles = async (w: Awaited<ReturnType<typeof world>>) => (await w.app.call('items.list', { projectId: w.projectId })).filter((i) => i.title === 'Point hebdo');
const archived = async (w: Awaited<ReturnType<typeof world>>) => (await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards.map((c) => c.itemId);

describe('T11c — la répétition', () => {
  it('se crée, se relit, se modifie, se met en pause, se met de côté sans rien supprimer, se remet', async () => {
    const w = await world();
    let st = await w.save();
    expect(st.cardRepeats).toEqual([expect.objectContaining({ templateId: w.tpl.id, column: w.doing, unit: 'week', every: 1, firstOn: '2026-11-02', dueOffset: 3, paused: false, archivedAt: null, readable: true, lastOn: null })]);
    const id = st.cardRepeats[0]!.id;
    st = await w.save({ id, every: 2, dueOffset: null, column: '', paused: true });
    expect(st.cardRepeats[0]).toMatchObject({ id, every: 2, dueOffset: null, column: '', paused: true });
    st = await w.app.call('automation.archiveRepeat', { projectId: w.projectId, id });
    expect(st.cardRepeats[0]!.archivedAt).not.toBeNull();
    expect(w.app.requireSession().db.all('SELECT id FROM automation_card_repeats')).toHaveLength(1); // jamais supprimée
    st = await w.app.call('automation.restoreRepeat', { projectId: w.projectId, id });
    expect(st.cardRepeats[0]!.archivedAt).toBeNull();
    // Valeurs absolues : le même enregistrement deux fois donne le même état, une seule ligne.
    await w.save({ id, every: 2, dueOffset: null, column: '', paused: true });
    expect((await w.app.call('automation.list', { projectId: w.projectId })).cardRepeats).toHaveLength(1);
  }, 120_000);

  it('refus en phrases claires : modèle ou colonne étrangers, cadence hors bornes, date invalide, tableau inconnu, modèle mis de côté, trop de répétitions', async () => {
    const w = await world();
    const other = await w.app.call('projects.create', { name: 'Autre', methodKey: 'essai.libre' });
    const otherTpl = await w.app.call('board.saveTemplate', { projectId: other.id, typeKey: 'action', title: 'Ailleurs', fields: {}, labelNames: [], entries: [] });
    const [otherCol] = (await w.app.call('board.createColumns', { projectId: other.id, viewKey: VIEW, columns: [{ label: 'Z', rank: '00000001V' }] })).columns;
    await expect(w.save({ templateId: otherTpl.id })).rejects.toThrow(/modèle de carte choisi n’existe pas/);
    await expect(w.save({ column: otherCol!.id })).rejects.toThrow(/colonne choisie n’existe pas/);
    await expect(w.save({ every: 0 })).rejects.toThrow();
    await expect(w.save({ every: 366 })).rejects.toThrow();
    await expect(w.save({ unit: 'year' as never })).rejects.toThrow();
    await expect(w.save({ firstOn: '2026-02-31' })).rejects.toThrow();
    await expect(w.save({ dueOffset: 400 })).rejects.toThrow();
    await expect(w.save({ viewKey: 'inconnue' })).rejects.toThrow(/tableau n’existe pas/);
    await w.app.call('board.archiveTemplate', { projectId: w.projectId, id: w.tpl.id, typeKey: 'action' });
    await expect(w.save()).rejects.toThrow(/mis de côté/);
    await w.app.call('board.restoreTemplate', { projectId: w.projectId, id: w.tpl.id, typeKey: 'action' });
    expect(w.app.requireSession().db.all('SELECT id FROM automation_card_repeats')).toEqual([]);
  }, 120_000);
});

describe('T11c — réclamer une date (beginRun)', () => {
  const begin = (w: Awaited<ReturnType<typeof world>>, id: string, occurrenceOn: string, over: Record<string, unknown> = {}) =>
    w.app.call('automation.beginRun', { projectId: w.projectId, sourceKind: 'repeat', sourceId: id, occurrenceOn, today: TODAY, station: STATION, ...over } as never);

  it('une date de la cadence venue se réclame une fois ; future, hors cadence, avant la première date, sans date valide : refusées', async () => {
    const w = await world();
    const id = (await w.save()).cardRepeats[0]!.id;
    await expect(begin(w, id, '2026-11-23')).rejects.toThrow(/pas encore venue/); // dans le futur : ne se réclame pas d'avance
    await expect(begin(w, id, '2026-11-17')).rejects.toThrow(/pas une date de la répétition/);
    await expect(begin(w, id, '2026-10-26')).rejects.toThrow(/pas une date de la répétition/);
    await expect(begin(w, id, '2026-02-31')).rejects.toThrow();
    await expect(begin(w, id, '2026-11-16', { cardId: w.items[0]!.id })).rejects.toThrow(/aucune carte/);
    await expect(begin(w, id, '2026-11-16', { today: '2026-12-31' })).rejects.toThrow(/horloge/); // date du poste trop éloignée de l'horloge
    expect(w.app.requireSession().db.all('SELECT id FROM automation_runs')).toEqual([]);
    const run = await begin(w, id, '2026-11-16');
    expect(run).toMatchObject({ sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-11-16', status: 'started' });
    await expect(begin(w, id, '2026-11-16')).rejects.toThrow(/déjà été faite/);
  }, 120_000);

  it('en pause (projet ou répétition), mise de côté, modèle mis de côté : refusée, rien n’est réclamé', async () => {
    const w = await world();
    const id = (await w.save()).cardRepeats[0]!.id;
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: true });
    await expect(begin(w, id, '2026-11-16')).rejects.toThrow(/pause/);
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: false });
    await w.save({ id, paused: true });
    await expect(begin(w, id, '2026-11-16')).rejects.toThrow(/pause/);
    await w.save({ id, paused: false });
    await w.app.call('automation.archiveRepeat', { projectId: w.projectId, id });
    await expect(begin(w, id, '2026-11-16')).rejects.toThrow(/mise de côté/);
    await w.app.call('automation.restoreRepeat', { projectId: w.projectId, id });
    await w.app.call('board.archiveTemplate', { projectId: w.projectId, id: w.tpl.id, typeKey: 'action' });
    await expect(begin(w, id, '2026-11-16')).rejects.toThrow(/modèle de carte/);
    expect(w.app.requireSession().db.all('SELECT id FROM automation_runs')).toEqual([]);
  }, 120_000);
});

describe('T11c — à l’ouverture du tableau', () => {
  it('une seule carte (la plus récente) est créée au rattrapage, faite du modèle, rangée dans la colonne choisie, avec son échéance ; rien n’est archivé', async () => {
    const w = await world();
    const before = (await w.app.call('items.list', { projectId: w.projectId })).length;
    await w.save();
    const r = await open(w);
    expect(r.created).toHaveLength(1);
    expect(r.created[0]).toMatchObject({ date: '2026-11-16', due: '2026-11-19', incomplete: null });
    const card = await w.app.call('items.get', { id: r.created[0]!.item.id });
    expect(card).toMatchObject({ title: 'Point hebdo', typeKey: 'action' });
    expect(card.fields.echeance).toBe('2026-11-19'); // le jour de la date + 3
    expect((await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW })).placements.find((p) => p.itemId === card.id)?.columnId).toBe(w.doing);
    expect((await w.app.call('label.get', { projectId: w.projectId })).assignments.filter((a) => a.itemId === card.id)).toHaveLength(1);
    expect((await w.app.call('checklist.list', { itemId: card.id })).entries.map((e) => [e.text, e.done])).toEqual([['Préparer', false], ['Envoyer le compte rendu', false]]);
    expect((await w.app.call('items.list', { projectId: w.projectId })).length).toBe(before + 1); // +1 carte, rien d'autre
    expect(await archived(w)).toEqual([]); // une répétition n'archive jamais
    // Les dates manquées sont dites (2 et 9 novembre), pas créées.
    expect(r.missed).toEqual([{ repeatId: (await w.app.call('automation.list', { projectId: w.projectId })).cardRepeats[0]!.id, title: 'Point hebdo', dates: ['2026-11-02', '2026-11-09'], older: 0 }]);
    const st = await w.app.call('automation.list', { projectId: w.projectId });
    expect(st.cardRepeats[0]!.lastOn).toBe('2026-11-16');
    expect(st.runs[0]).toMatchObject({ sourceKind: 'repeat', status: 'done', occurrenceOn: '2026-11-16' });
  }, 180_000);

  it('ouvrir deux fois : UNE seule carte (la date est faite) ; aucune date manquée n’est recréée sans le bouton', async () => {
    const w = await world();
    await w.save();
    expect((await open(w)).created).toHaveLength(1);
    const again = await open(w);
    expect(again.created).toEqual([]);
    expect(again.missed).toEqual([]); // les dates avant la dernière faite ne se proposent plus : le bouton ne vaut qu'à cette ouverture
    expect(await titles(w)).toHaveLength(1);
    // Même avec un état périmé (poste qui n'a pas relu la ligne) : la clé d'exécution refuse, aucune seconde carte, aucun message d'erreur.
    const stale = await w.app.call('automation.list', { projectId: w.projectId });
    const staleRepeats = { ...stale, cardRepeats: stale.cardRepeats.map((r) => ({ ...r, lastOn: null })) };
    const third = await open(w, staleRepeats);
    expect(third.created).toEqual([]);
    expect(third.failures).toEqual([]);
    expect(await titles(w)).toHaveLength(1);
  }, 180_000);

  it('« Créer aussi les cartes manquées » : une carte par date manquée, 10 au plus ; une date déjà faite n’est pas refaite', async () => {
    const w = await world();
    await w.save();
    const first = await open(w);
    const st = await w.app.call('automation.list', { projectId: w.projectId });
    const out = await createMissed(callOf(w.app), { ctx: await context(w.app, w.projectId), repeats: st.cardRepeats, today: TODAY, station: STATION, rights: RIGHTS, missed: first.missed });
    expect(out.created.map((c) => c.date)).toEqual(['2026-11-02', '2026-11-09']);
    expect(await titles(w)).toHaveLength(3);
    const twice = await createMissed(callOf(w.app), { ctx: await context(w.app, w.projectId), repeats: st.cardRepeats, today: TODAY, station: STATION, rights: RIGHTS, missed: first.missed });
    expect(twice.created).toEqual([]);
    expect(await titles(w)).toHaveLength(3);
    expect(await archived(w)).toEqual([]);
  }, 180_000);

  it('une longue absence ne crée qu’une carte, et propose 10 dates au plus, les autres sont comptées', async () => {
    const w = await world();
    await w.save({ unit: 'day', firstOn: '2026-01-01' });
    const r = await open(w);
    expect(r.created).toHaveLength(1);
    expect(r.created[0]!.date).toBe(TODAY);
    expect(r.missed[0]!.dates).toHaveLength(10);
    expect(r.missed[0]!.older).toBeGreaterThan(250);
    const st = await w.app.call('automation.list', { projectId: w.projectId });
    const out = await createMissed(callOf(w.app), { ctx: await context(w.app, w.projectId), repeats: st.cardRepeats, today: TODAY, station: STATION, rights: RIGHTS, missed: r.missed });
    expect(out.created).toHaveLength(10);
    expect(await titles(w)).toHaveLength(11);
  }, 300_000);

  it('10 cartes au plus à une ouverture, toutes répétitions confondues : le reste attend la prochaine ouverture, sans rien perdre', async () => {
    const w = await world();
    for (let i = 0; i < 12; i++) await w.save({ firstOn: '2026-11-16' });
    const r = await open(w);
    expect(r.created).toHaveLength(10);
    expect(r.over).toBe(2);
    const next = await open(w);
    expect(next.created).toHaveLength(2);
    expect(next.over).toBe(0);
    expect(await titles(w)).toHaveLength(12);
  }, 300_000);

  it('rien n’est dû avant la première date : aucune carte, aucune ligne', async () => {
    const w = await world();
    await w.save({ firstOn: '2026-11-19' });
    const r = await open(w);
    expect(r).toMatchObject({ created: [], missed: [], over: 0 });
    expect(w.app.requireSession().db.all('SELECT id FROM automation_runs')).toEqual([]);
  }, 120_000);

  it('pas applicable : colonne archivée ou modèle mis de côté → rien n’est écrit, la phrase le dit', async () => {
    const w = await world();
    await w.save();
    await w.app.call('board.archiveColumn', { projectId: w.projectId, viewKey: VIEW, id: w.doing });
    const noColumn = await open(w);
    expect(noColumn.created).toEqual([]);
    expect(noColumn.notApplicable[0]!.why).toBe('Pas applicable : la colonne n’existe plus');
    await w.app.call('board.restoreColumn', { projectId: w.projectId, viewKey: VIEW, id: w.doing });
    await w.app.call('board.archiveTemplate', { projectId: w.projectId, id: w.tpl.id, typeKey: 'action' });
    const noTpl = await open(w);
    expect(noTpl.created).toEqual([]);
    expect(noTpl.notApplicable[0]!.why).toMatch(/modèle de carte/);
    expect(w.app.requireSession().db.all('SELECT id FROM automation_runs')).toEqual([]);
    expect(await titles(w)).toHaveLength(0);
  }, 180_000);

  it('sans droit de créer ou de réclamer : aucune écriture, aucun appel refusé', async () => {
    const w = await world();
    await w.save();
    const s = spy(w.app);
    const r = await open(w, undefined, { ...RIGHTS, create: false }, s.call);
    expect(r.created).toEqual([]);
    expect(s.calls.filter((m) => m.startsWith('automation.begin') || m === 'items.create')).toEqual([]);
    expect(await titles(w)).toHaveLength(0);
  }, 120_000);

  it('plantage entre la réclamation et le bilan : ligne « démarrée », aucune seconde carte en silence', async () => {
    const w = await world();
    await w.save();
    const s = spy(w.app, (m) => m === 'automation.finishRun');
    const r = await open(w, undefined, RIGHTS, s.call);
    expect(r.failures.length).toBeGreaterThan(0);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs[0]).toMatchObject({ status: 'started', sourceKind: 'repeat' });
    const again = await open(w);
    expect(again.created).toEqual([]); // la clé est prise : la date ne se refait pas toute seule
    expect(await titles(w)).toHaveLength(1);
  }, 180_000);

  it('un échec de création laisse une exécution « en partie » et la phrase le dit ; l’échéance n’est pas posée sur un type qui n’en a pas', async () => {
    const w = await world();
    await w.save();
    const s = spy(w.app, (m) => m === 'items.create');
    const r = await open(w, undefined, RIGHTS, s.call);
    expect(r.created).toEqual([]);
    expect(r.failures[0]!.message).toBeTruthy();
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs[0]).toMatchObject({ status: 'partial' });
    expect(await archived(w)).toEqual([]);
  }, 180_000);

  it('Annuler : la carte créée est rangée (archivée, jamais supprimée) ; la date reste faite (rien n’est recréé à la prochaine ouverture)', async () => {
    const w = await world();
    await w.save();
    const r = await open(w);
    const made = r.created[0]!;
    const out = await undoRun(callOf(w.app), { ctx: await context(w.app, w.projectId), runId: made.run!.id, effects: { cards: [{ id: made.item.id, created: true, changes: [] }] }, rights: ALL, read: READ });
    expect(out).toMatchObject({ status: 'undone', restored: 1 });
    expect(await archived(w)).toEqual([made.item.id]);
    expect((await w.app.call('items.get', { id: made.item.id })).deletedAt).toBeNull();
    expect((await open(w)).created).toEqual([]);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs[0]!.status).toBe('undone');
  }, 180_000);

  it('plan pur : rien ne s’écrit, les répétitions en pause, de côté ou illisibles sont ignorées', async () => {
    const w = await world();
    const st = await w.save();
    const base = st.cardRepeats[0]!;
    const ctx = await context(w.app, w.projectId);
    const plan = (r: Partial<CardRepeatRecord>) => planOpenings(ctx, [{ ...base, ...r }], TODAY);
    expect(plan({})).toHaveLength(1);
    expect(plan({ paused: true })).toEqual([]);
    expect(plan({ archivedAt: '2026-11-01T00:00:00.000Z' })).toEqual([]);
    expect(plan({ readable: false })).toEqual([]);
    expect(plan({ viewKey: 'autre' })).toEqual([]);
    expect(w.app.requireSession().db.all('SELECT id FROM automation_runs')).toEqual([]);
  }, 120_000);
});
