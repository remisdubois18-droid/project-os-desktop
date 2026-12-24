/**
 * T11b (UC-16, UC-37, UC-42) — l'échéance qui se répète, contre le vrai module, un poste (deux postes : `t11-echeance-deux-postes`).
 * Décision du propriétaire (D-112, modifiée) : la carte cochée « Terminé » est rangée TELLE QUELLE (commentaires, cases cochées, informations ;
 * archive de T4, restaurable, jamais supprimée) et UNE SEULE carte propre reste sur le tableau (échéance suivante, commentaires vides, cases
 * décochées, titre, étiquettes et champs gardés). Dates fixes, « aujourd'hui » injecté. Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AutomationState } from '../../src/core/contracts/api/automations';
import type { Item } from '../../src/core/contracts/entities';
import { DUE_UNDO_NEWER } from '../../src/renderer/features/projects/views/automation-due-messages';
import { runDueRepeat, undoDueRun } from '../../src/renderer/features/projects/views/automation-due';
import { callOf, context, setup, VIEW } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const STATION = 'poste-essai';

async function world() {
  const w = await setup(2);
  env = w.env;
  const [card, other] = w.items as [Item, Item];
  const label = (await w.app.call('label.get', { projectId: w.projectId })).labels[0]!;
  await w.app.call('items.update', { id: card.id, rev: card.rev, fields: { echeance: '2026-03-10' } });
  await w.app.call('label.attach', { itemId: card.id, labelId: label.id });
  await w.app.call('comment.add', { itemId: card.id, text: 'Rapport envoyé le 3' });
  const list = await w.app.call('checklist.add', { itemId: card.id, text: 'Relire le rapport' });
  await w.app.call('checklist.toggle', { id: list.entries[0]!.id, done: true });
  await w.app.call('checklist.add', { itemId: card.id, text: 'Envoyer' });
  await w.app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: w.doing });
  const st = await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: RULE });
  return { ...w, card, other, label, series: st.dueRepeats[0]!.series, state: st };
}

const visible = async (app: BackendApp, projectId: string, title: string) => {
  const archived = new Set((await app.call('board.getArchive', { projectId, viewKey: VIEW })).cards.map((c) => c.itemId));
  return (await app.call('items.list', { projectId })).filter((i) => i.title === title && !i.deletedAt && !archived.has(i.id));
};

async function tick(w: Awaited<ReturnType<typeof world>>, id: string, today: string) {
  await w.app.call('board.setDone', { itemId: id, done: true });
  const state = await w.app.call('automation.list', { projectId: w.projectId });
  const repeat = state.dueRepeats.find((r) => r.cardId === id)!;
  const item = await w.app.call('items.get', { id });
  return runDueRepeat(callOf(w.app), { ctx: await context(w.app, w.projectId), item, series: repeat.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today, station: STATION });
}

describe('T11b — la règle', () => {
  it('se règle sur une carte sans étapes qui a une échéance ; se relit ; se met de côté sans rien supprimer ; se remet', async () => {
    const w = await world();
    expect(w.state.dueRepeats).toEqual([expect.objectContaining({ cardId: w.card.id, unit: 'month', every: 1, anchorDay: 10, paused: false, archivedAt: null, viewKey: VIEW })]);
    let st = await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: { unit: 'week', every: 2, anchorDay: 10 } });
    expect(st.dueRepeats).toHaveLength(1);
    expect(st.dueRepeats[0]).toMatchObject({ series: w.series, unit: 'week', every: 2 });
    st = await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: null });
    expect(st.dueRepeats[0]!.archivedAt).not.toBeNull();
    expect(w.app.requireSession().db.all('SELECT series FROM automation_due_repeats')).toHaveLength(1); // jamais supprimée
    st = await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: RULE });
    expect(st.dueRepeats[0]).toMatchObject({ series: w.series, archivedAt: null, unit: 'month' });
    // Valeur absolue : le même réglage deux fois ne change rien d'autre.
    st = await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: RULE });
    expect(st.dueRepeats).toHaveLength(1);
  }, 120_000);

  it('refus en phrases claires : carte sans échéance, règle hors bornes, carte d’un autre projet, carte supprimée, projet clos', async () => {
    const w = await world();
    const set = (itemId: string, rule: unknown, projectId = w.projectId) => w.app.call('automation.setDueRepeat', { projectId, itemId, rule: rule as never });
    await expect(set(w.other.id, RULE)).rejects.toThrow(/échéance/);
    await expect(set(w.card.id, { unit: 'month', every: 0, anchorDay: 10 })).rejects.toThrow();
    await expect(set(w.card.id, { unit: 'month', every: 1, anchorDay: 32 })).rejects.toThrow();
    const two = await w.app.call('projects.create', { name: 'Autre', methodKey: 'essai.libre' });
    await expect(set(w.card.id, RULE, two.id)).rejects.toThrow(/n’existe pas dans ce projet/);
    expect(w.app.requireSession().db.all('SELECT series FROM automation_due_repeats')).toHaveLength(1);
    // Une carte supprimée (même avec une échéance) ne reçoit pas de répétition ; la corbeille ne perd rien.
    const dated = await w.app.call('items.update', { id: w.other.id, rev: w.other.rev, fields: { echeance: '2026-03-12' } });
    await w.app.call('items.delete', { id: dated.id, rev: dated.rev });
    await expect(set(w.other.id, RULE)).rejects.toThrow(/supprimée/);
  }, 120_000);
});

describe('T11b — cocher « Terminé » : l’occurrence est rangée telle quelle, une carte propre la remplace', () => {
  it('une seule carte propre sur le tableau ; l’occurrence rangée garde tout ; rien n’apparaît deux fois ; un seul +1 carte', async () => {
    const w = await world();
    const before = (await w.app.call('items.list', { projectId: w.projectId })).length;
    const r = await tick(w, w.card.id, '2026-03-10');
    expect(r).toMatchObject({ started: true, status: 'done', archived: true, nextDue: '2026-04-10', skipped: 0, failures: [] });
    const next = r.next!;
    expect(next.id).not.toBe(w.card.id);
    // La carte propre : titre, champ de date suivant, étiquette, case décochée ; commentaires vides ; pas « Terminé » ; au même endroit.
    expect(next).toMatchObject({ title: w.card.title });
    expect((await w.app.call('items.get', { id: next.id })).fields.echeance).toBe('2026-04-10');
    expect((await w.app.call('comment.list', { itemId: next.id })).count).toBe(0);
    const nextList = await w.app.call('checklist.list', { itemId: next.id });
    expect(nextList.entries.map((e) => [e.text, e.done])).toEqual([['Relire le rapport', false], ['Envoyer', false]]);
    expect((await w.app.call('label.get', { projectId: w.projectId })).assignments.filter((a) => a.itemId === next.id)).toHaveLength(1);
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done.map((d) => d.itemId)).not.toContain(next.id);
    const board = await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW });
    expect(board.placements.find((p) => p.itemId === next.id)?.columnId).toBe(w.doing);
    // L'occurrence rangée : TELLE QUELLE (commentaire, cases cochées, échéance d'origine, « Terminé »), archivée, jamais supprimée.
    const old = await w.app.call('items.get', { id: w.card.id });
    expect(old.deletedAt).toBeNull();
    expect(old.fields.echeance).toBe('2026-03-10');
    expect((await w.app.call('comment.list', { itemId: old.id })).count).toBe(1);
    expect((await w.app.call('checklist.list', { itemId: old.id })).entries.map((e) => [e.text, e.done])).toEqual([['Relire le rapport', true], ['Envoyer', false]]);
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done.map((d) => d.itemId)).toContain(old.id);
    expect((await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards.map((c) => c.itemId)).toEqual([old.id]);
    // Rien n'apparaît deux fois sur le tableau ; un seul de plus dans le projet (la carte neuve qui remplace la terminée).
    expect(await visible(w.app, w.projectId, w.card.title)).toHaveLength(1);
    expect((await w.app.call('items.list', { projectId: w.projectId })).length).toBe(before + 1);
    // La série suit la carte propre ; l'occurrence est gardée pour « Mois précédents ».
    const st = await w.app.call('automation.list', { projectId: w.projectId });
    expect(st.dueRepeats[0]).toMatchObject({ series: w.series, cardId: next.id });
    expect(st.dueOccurrences).toEqual([expect.objectContaining({ series: w.series, cardId: old.id, nextCardId: next.id, dueOn: '2026-03-10', undone: false })]);
    expect(st.runs[0]).toMatchObject({ sourceKind: 'due', status: 'done', occurrenceOn: '2026-03-10', cardId: old.id });
  }, 180_000);

  it('en retard de plusieurs périodes : saut jusqu’à la première date à venir, dit ; le jour d’ancrage est gardé', async () => {
    const w = await world();
    const r = await tick(w, w.card.id, '2026-07-02');
    expect(r).toMatchObject({ status: 'done', nextDue: '2026-07-10', skipped: 3 });
    expect((await w.app.call('items.get', { id: r.next!.id })).fields.echeance).toBe('2026-07-10');
  }, 120_000);

  it('cocher deux fois la même échéance n’avance qu’une fois (clé = série + ancienne échéance)', async () => {
    const w = await world();
    const first = await tick(w, w.card.id, '2026-03-10');
    expect(first.started).toBe(true);
    const again = await runDueRepeat(callOf(w.app), { ctx: await context(w.app, w.projectId), item: await w.app.call('items.get', { id: w.card.id }), series: w.series, rule: RULE, today: '2026-03-10', station: STATION });
    expect(again.started).toBe(false);
    expect(again.refusal).toMatch(/déjà avancé|ne porte plus/);
    expect(await visible(w.app, w.projectId, w.card.title)).toHaveLength(1);
    expect(w.app.requireSession().db.all(`SELECT id FROM automation_runs WHERE source_kind = 'due'`)).toHaveLength(1);
  }, 120_000);

  it('Annuler : l’occurrence revient sur le tableau, la carte propre est rangée (jamais supprimée), la série revient ; plus rien n’est visible deux fois', async () => {
    const w = await world();
    const r = await tick(w, w.card.id, '2026-03-10');
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    const out = await undoDueRun(callOf(w.app), { ctx: await context(w.app, w.projectId), run: state.runs[0]!, state });
    expect(out).toMatchObject({ status: 'undone', restored: 2, failure: null });
    const archived = (await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards.map((c) => c.itemId);
    expect(archived).toEqual([r.next!.id]);
    expect((await w.app.call('items.get', { id: r.next!.id })).deletedAt).toBeNull();
    expect(await visible(w.app, w.projectId, w.card.title)).toHaveLength(1);
    const after: AutomationState = await w.app.call('automation.list', { projectId: w.projectId });
    expect(after.dueRepeats[0]!.cardId).toBe(w.card.id);
    expect(after.dueOccurrences[0]).toMatchObject({ undone: true });
    expect(after.runs[0]!.status).toBe('undone');
    // Annuler ne rend pas la carte « non terminée » : on défait l'avance, pas le geste de la personne.
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done.map((d) => d.itemId)).toContain(w.card.id);
  }, 180_000);

  it('annuler, puis cocher de nouveau : l’échéance avance encore ; la carte propre sortie des archives reprend sa place (D-564)', async () => {
    const w = await world();
    const undo = async () => {
      const state = await w.app.call('automation.list', { projectId: w.projectId });
      return undoDueRun(callOf(w.app), { ctx: await context(w.app, w.projectId), run: state.runs.find((r) => r.status === 'done')!, state });
    };
    const first = await tick(w, w.card.id, '2026-03-10');
    expect(await undo()).toMatchObject({ status: 'undone' });
    await w.app.call('board.setDone', { itemId: w.card.id, done: false });
    const second = await tick(w, w.card.id, '2026-03-10');
    expect(second).toMatchObject({ started: true, status: 'done', archived: true, nextDue: '2026-04-10' });
    expect(second.next!.id).not.toBe(first.next!.id);
    expect((await visible(w.app, w.projectId, w.card.title)).map((i) => i.id)).toEqual([second.next!.id]);
    // La personne sort la seconde carte propre des archives : elle sert, aucune troisième n'est créée.
    await undo();
    await w.app.call('board.restoreCards', { projectId: w.projectId, viewKey: VIEW, cards: [{ itemId: second.next!.id, columnId: null }] });
    const third = await tick(w, w.card.id, '2026-03-10');
    expect(third).toMatchObject({ status: 'done', archived: true, reused: true, next: { id: second.next!.id } });
    expect((await visible(w.app, w.projectId, w.card.title)).map((i) => i.id)).toEqual([second.next!.id]);
    expect(await undo()).toMatchObject({ status: 'undone', failure: null });
    expect((await w.app.call('automation.list', { projectId: w.projectId })).dueRepeats[0]!.cardId).toBe(w.card.id);
  }, 240_000);

  it('annuler alors que la carte propre a été supprimée : la répétition revient sur la carte cochée (D-564)', async () => {
    const w = await world();
    const r = await tick(w, w.card.id, '2026-03-10');
    await w.app.call('items.delete', { id: r.next!.id, rev: (await w.app.call('items.get', { id: r.next!.id })).rev });
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    const out = await undoDueRun(callOf(w.app), { ctx: await context(w.app, w.projectId), run: state.runs[0]!, state });
    expect(out).toMatchObject({ status: 'undone', kept: [], failure: null });
    expect((await w.app.call('automation.list', { projectId: w.projectId })).dueRepeats[0]!.cardId).toBe(w.card.id);
    expect((await visible(w.app, w.projectId, w.card.title)).map((i) => i.id)).toEqual([w.card.id]);
  }, 180_000);

  it('annuler une avance plus ancienne alors qu’une plus récente existe : refusé sans rien écrire', async () => {
    const w = await world();
    const first = await tick(w, w.card.id, '2026-03-10');
    const second = await tick(w, first.next!.id, '2026-04-10');
    expect(second.status).toBe('done');
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    const firstRun = state.runs.find((x) => x.occurrenceOn === '2026-03-10')!;
    const ops = (await w.app.call('items.list', { projectId: w.projectId })).length;
    const out = await undoDueRun(callOf(w.app), { ctx: await context(w.app, w.projectId), run: firstRun, state });
    expect(out.failure).toBe(DUE_UNDO_NEWER);
    expect(out.restored).toBe(0);
    expect((await w.app.call('items.list', { projectId: w.projectId })).length).toBe(ops);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs.find((x) => x.id === firstRun.id)!.status).toBe('done');
    // Le serveur refuse aussi, de son côté.
    await expect(w.app.call('automation.markUndone', { projectId: w.projectId, runId: firstRun.id, status: 'undone', restored: 0 })).rejects.toThrow(/plus récente/);
  }, 240_000);
});

describe('T11b — ce qui n’avance rien (la carte reste cochée « Terminé », rien n’est écrit)', () => {
  it('projet en pause, répétition en pause, règle mise de côté', async () => {
    const w = await world();
    const count = async () => (await w.app.call('items.list', { projectId: w.projectId })).length;
    const base = await count();
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: true });
    const paused = await tick(w, w.card.id, '2026-03-10');
    expect(paused).toMatchObject({ started: false });
    expect(paused.refusal).toMatch(/pause/);
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: false });
    await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: RULE, paused: true });
    expect((await tick(w, w.card.id, '2026-03-10')).refusal).toMatch(/pause/);
    await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: RULE, paused: false });
    await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: w.card.id, rule: null });
    expect((await tick(w, w.card.id, '2026-03-10')).refusal).toMatch(/mise de côté/); // l'écran n'appelle rien pour une règle de côté ; le service refuse de toute façon
    expect(await count()).toBe(base);
    expect(w.app.requireSession().db.all(`SELECT id FROM automation_runs`)).toEqual([]);
  }, 180_000);

  it('l’échéance a changé entre-temps, ou la carte n’est pas cochée : refusé par le service', async () => {
    const w = await world();
    const begin = (occurrenceOn: string) => w.app.call('automation.beginRun', { projectId: w.projectId, sourceKind: 'due', sourceId: w.series, cardId: w.card.id, occurrenceOn, today: '2026-03-10', station: STATION });
    await expect(begin('2026-03-10')).rejects.toThrow(/Terminé/); // pas cochée
    await w.app.call('board.setDone', { itemId: w.card.id, done: true });
    await expect(begin('2026-03-09')).rejects.toThrow(/a changé/);
    await expect(begin('pas-une-date')).rejects.toThrow();
    await expect(w.app.call('automation.beginRun', { projectId: w.projectId, sourceKind: 'due', sourceId: w.series, occurrenceOn: '2026-03-10', today: '2026-03-10', station: STATION })).rejects.toThrow(/carte/);
    expect(w.app.requireSession().db.all(`SELECT id FROM automation_runs`)).toEqual([]);
  }, 120_000);

  it('la copie échoue : rien n’est rangé, la ligne dit « partielle », la carte terminée reste sur le tableau', async () => {
    const w = await world();
    await w.app.call('board.setDone', { itemId: w.card.id, done: true });
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    const failing: typeof callOf extends (a: never) => infer C ? C : never = async (m, p) => {
      if (m === 'items.create') throw Object.assign(new Error('Échec simulé.'), { code: 'INTERNAL' });
      return callOf(w.app)(m, p);
    };
    const r = await runDueRepeat(failing, { ctx: await context(w.app, w.projectId), item: await w.app.call('items.get', { id: w.card.id }), series: state.dueRepeats[0]!.series, rule: RULE, today: '2026-03-10', station: STATION });
    expect(r).toMatchObject({ started: true, status: 'partial', archived: false, next: null });
    expect((await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards).toEqual([]);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).dueRepeats[0]!.cardId).toBe(w.card.id);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).dueOccurrences).toEqual([]);
  }, 120_000);

  it('plantage entre la réclamation et le bilan : ligne « démarrée », aucune seconde carte en silence', async () => {
    const w = await world();
    await w.app.call('board.setDone', { itemId: w.card.id, done: true });
    const spyCall: typeof callOf extends (a: never) => infer C ? C : never = async (m, p) => {
      if (m === 'automation.finishRun') throw Object.assign(new Error('Plantage simulé.'), { code: 'INTERNAL' });
      return callOf(w.app)(m, p);
    };
    const r = await runDueRepeat(spyCall, { ctx: await context(w.app, w.projectId), item: await w.app.call('items.get', { id: w.card.id }), series: w.series, rule: RULE, today: '2026-03-10', station: STATION });
    expect(r.failures.map((f) => f.stage)).toContain('finish');
    const st = await w.app.call('automation.list', { projectId: w.projectId });
    expect(st.runs[0]).toMatchObject({ status: 'started', sourceKind: 'due' });
    // Cocher de nouveau la même carte ne recrée rien : la clé est prise.
    const again = await runDueRepeat(callOf(w.app), { ctx: await context(w.app, w.projectId), item: await w.app.call('items.get', { id: w.card.id }), series: w.series, rule: RULE, today: '2026-03-10', station: STATION });
    expect(again.started).toBe(false);
  }, 180_000);
});
