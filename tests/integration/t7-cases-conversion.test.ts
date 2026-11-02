/**
 * T7b, étape 10 (UC-16 partiel, UC-42) : « Créer une carte » depuis une case, suite sans React (`case-convert-run.ts`) contre le vrai module.
 * La carte existe dans la bonne colonne, sous la carte d'origine, avec le texte de la case pour titre (500 signes : aucune coupe), le
 * responsable et l'échéance repris quand le type les a ; +1 carte exactement ; l'échec de la 2ᵉ opération laisse une carte non rangée,
 * celui de la 3ᵉ une case sans référence, et les phrases le disent. Aucune date du jour : dates fixes, « aujourd'hui » injecté.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { planCopyPlacements, type CopyCall } from '../../src/renderer/features/projects/views/card-copy-run';
import { missingConvertRights, runCaseConvert, type ConvertRights } from '../../src/renderer/features/projects/views/case-convert-run';
import { convertOutcome } from '../../src/renderer/features/projects/checklist-text';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';
const TODAY = '2026-10-29';
const ALL: ConvertRights = { create: true, placeCard: true, reorder: true, markConverted: true };
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
const typeOf = async (app: BackendApp, projectId: string): Promise<ObjectTypeDef> =>
  ((await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action') as ObjectTypeDef;

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const libre = await app.call('projects.create', { name: 'Tableau', methodKey: 'essai.libre' });
  const simple = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
  const cols = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  return { app, libre, simple, cols: cols as { id: string }[] };
}

describe('T7b : créer une carte depuis une case', () => {
  it('colonne et rang : sous la carte d’origine, dans sa colonne ; titre de 500 signes sans coupe ; responsable et échéance repris ; la case reste non cochée avec la référence', async () => {
    const { app, libre, cols } = await setup();
    const type = await typeOf(app, libre.id);
    const origin = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Carte d’origine' }))!;
    const neighbour = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Voisine' }))!;
    await app.call('board.placeCard', { itemId: origin.id, viewKey: VIEW, columnId: cols[1]!.id, rank: 'a1' });
    await app.call('board.placeCard', { itemId: neighbour.id, viewKey: VIEW, columnId: cols[1]!.id, rank: 'a2' });
    const long = 'é'.repeat(500);
    const entry = (await app.call('checklist.add', { itemId: origin.id, text: long })).entries[0]!;
    await app.call('checklist.setDetails', { id: entry.id, assignee: 'Camille', dueOn: '2026-12-01' });
    const state = await app.call('board.get', { projectId: libre.id, viewKey: VIEW });
    const items = await app.call('items.list', { projectId: libre.id });
    const plan = planCopyPlacements(
      { viewKey: VIEW, columns: state.columns, placements: state.placements, limits: [], archivedColumnIds: new Set(), archivedCardIds: new Set(), intakeId: null, items, doneIds: new Set() },
      [origin.id],
    );
    const before = (await app.call('items.list', { projectId: libre.id })).length;
    const r = await runCaseConvert(callOf(app), origin as Item, type, { id: entry.id, text: long, assignee: 'Camille', dueOn: '2026-12-01' }, plan.byOriginal.get(origin.id) ?? null, ALL);
    expect(r.failures).toEqual([]);
    expect(r).toMatchObject({ placed: true, marked: true });
    const made = (await app.call('items.get', { id: r.item!.id }))!;
    expect(made.title).toBe(long);
    expect(made.title.length).toBe(500);
    expect(made.typeKey).toBe(origin.typeKey);
    expect(made.fields).toMatchObject(r.plan.fields);
    expect(Object.values(made.fields)).toContain('2026-12-01');
    const after = await app.call('items.list', { projectId: libre.id });
    expect(after.length).toBe(before + 1);
    const rank = (id: string) => after.find((i) => i.id === id)!.rank;
    expect(rank(origin.id)! < rank(made.id)! && rank(made.id)! < rank(neighbour.id)!).toBe(true);
    const now = await app.call('board.get', { projectId: libre.id, viewKey: VIEW });
    expect(now.placements.find((p) => p.itemId === made.id)?.columnId).toBe(cols[1]!.id);
    const list = await app.call('checklist.list', { itemId: origin.id });
    expect(list.entries[0]).toMatchObject({ converted: true, convertedItemId: made.id, done: false, text: long });
    expect(list.total).toBe(1);
    expect(convertOutcome({ itemRef: made.ref, placed: r.placed, marked: r.marked, failures: r.failures })).toBe(`Carte créée : ${made.ref}, notée sur la case.`);
    // Rien d'autre n'est copié : aucune case, aucun commentaire sur la carte créée.
    expect((await app.call('checklist.list', { itemId: made.id })).total).toBe(0);
    expect((await app.call('comment.list', { itemId: made.id })).count).toBe(0);
  });

  it('+1 carte exactement, rien d’autre ne bouge dans les nombres du projet pour une échéance à venir', async () => {
    const { app, simple } = await setup();
    const type = await typeOf(app, simple.id);
    const origin = (await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Origine' }))!;
    const entry = (await app.call('checklist.add', { itemId: origin.id, text: 'Une case' })).entries[0]!;
    await app.call('checklist.setDetails', { id: entry.id, assignee: null, dueOn: '2027-06-01' });
    const measure = async () => {
      const detail = await app.call('projects.get', { id: simple.id });
      const items = await app.call('items.list', { projectId: simple.id });
      const cockpit = computeCockpit(detail.method.definition, items, TODAY);
      return { items: items.length, overdue: cockpit.overdue.length, closure: JSON.stringify(await app.call('projects.closureOverview', { id: simple.id })), steps: items.find((i) => i.id === origin.id)!.state };
    };
    const was = await measure();
    const r = await runCaseConvert(callOf(app), origin as Item, type, { id: entry.id, text: 'Une case', assignee: null, dueOn: '2027-06-01' }, null, ALL);
    expect(r.failures).toEqual([]);
    const now = await measure();
    expect(now.items).toBe(was.items + 1);
    expect(now.overdue).toBe(was.overdue);
    expect(now.steps).toBe(was.steps);
  });

  it('échéance passée sur un type à échéance de tâche : +1 retard au cockpit, comme toute carte neuve (la fenêtre le dit avant)', async () => {
    const { app, simple } = await setup();
    const type = await typeOf(app, simple.id);
    const origin = (await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Origine' }))!;
    const entry = (await app.call('checklist.add', { itemId: origin.id, text: 'Case en retard' })).entries[0]!;
    const overdue = async () => computeCockpit((await app.call('projects.get', { id: simple.id })).method.definition, await app.call('items.list', { projectId: simple.id }), TODAY).overdue.length;
    const was = await overdue();
    const r = await runCaseConvert(callOf(app), origin as Item, type, { id: entry.id, text: 'Case en retard', assignee: null, dueOn: '2026-09-01' }, null, ALL);
    expect(r.plan.dueRole).toBe('due');
    expect(await overdue()).toBe(was + 1);
  });

  it('échec du rangement (2ᵉ opération) : la carte existe non rangée, la case porte sa référence, la phrase le dit', async () => {
    const { app, libre, cols } = await setup();
    const type = await typeOf(app, libre.id);
    const origin = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Origine' }))!;
    await app.call('board.placeCard', { itemId: origin.id, viewKey: VIEW, columnId: cols[0]!.id, rank: 'a1' });
    const entry = (await app.call('checklist.add', { itemId: origin.id, text: 'Case' })).entries[0]!;
    const flaky: CopyCall = async (m, p) => {
      if (m === 'board.placeCard') throw Object.assign(new Error('Refus simulé'), { code: 'FORBIDDEN' });
      return callOf(app)(m, p);
    };
    const r = await runCaseConvert(flaky, origin as Item, type, { id: entry.id, text: 'Case', assignee: null, dueOn: null }, { viewKey: VIEW, columnId: cols[0]!.id, rank: 'a2' }, ALL);
    expect(r.failures.map((f) => f.stage)).toEqual(['place']);
    expect(r).toMatchObject({ placed: false, marked: true });
    expect((await app.call('checklist.list', { itemId: origin.id })).entries[0]!.convertedItemId).toBe(r.item!.id);
    const sentence = convertOutcome({ itemRef: r.item!.ref, placed: r.placed, marked: r.marked, failures: r.failures });
    expect(sentence).toContain(`La carte ${r.item!.ref} a été créée.`);
    expect(sentence).toContain('Elle n’a pas été rangée sous la carte d’origine');
  });

  it('échec de la note sur la case (3ᵉ opération) : la carte existe, la case reste sans référence et peut encore être convertie, la phrase le dit', async () => {
    const { app, simple } = await setup();
    const type = await typeOf(app, simple.id);
    const origin = (await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Origine' }))!;
    const entry = (await app.call('checklist.add', { itemId: origin.id, text: 'Case' })).entries[0]!;
    const flaky: CopyCall = async (m, p) => {
      if (m === 'checklist.markConverted') throw Object.assign(new Error('Refus simulé'), { code: 'FORBIDDEN' });
      return callOf(app)(m, p);
    };
    const r = await runCaseConvert(flaky, origin as Item, type, { id: entry.id, text: 'Case', assignee: null, dueOn: null }, null, ALL);
    expect(r.failures.map((f) => f.stage)).toEqual(['mark']);
    expect(r.marked).toBe(false);
    expect((await app.call('checklist.list', { itemId: origin.id })).entries[0]).toMatchObject({ converted: false, convertedItemId: null });
    const sentence = convertOutcome({ itemRef: r.item!.ref, placed: r.placed, marked: r.marked, failures: r.failures });
    expect(sentence).toContain('La case ne porte pas sa référence');
    expect(sentence).toContain('rien n’est perdu');
  });

  it('création refusée : rien n’est écrit, la phrase dit pourquoi ; droits manquants dits avant', async () => {
    const { app, simple } = await setup();
    const type = await typeOf(app, simple.id);
    const origin = (await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Origine' }))!;
    const entry = (await app.call('checklist.add', { itemId: origin.id, text: 'Case' })).entries[0]!;
    const refuse: CopyCall = async (m, p) => {
      if (m === 'items.create') throw Object.assign(new Error('Création refusée.'), { code: 'FORBIDDEN' });
      return callOf(app)(m, p);
    };
    const before = (await app.call('items.list', { projectId: simple.id })).length;
    const r = await runCaseConvert(refuse, origin as Item, type, { id: entry.id, text: 'Case', assignee: null, dueOn: null }, null, ALL);
    expect(r.item).toBeNull();
    expect((await app.call('items.list', { projectId: simple.id })).length).toBe(before);
    expect(convertOutcome({ itemRef: null, placed: false, marked: false, failures: r.failures })).toBe('La carte n’a pas été créée : Création refusée.');
    expect(missingConvertRights({ create: false, placeCard: false, reorder: false, markConverted: true }, true)).toEqual(['créer une carte', 'ranger la carte']);
    expect(missingConvertRights(ALL, true)).toEqual([]);
  });
});
