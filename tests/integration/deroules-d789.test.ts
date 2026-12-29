/** D-789, D-790 : déroulé heure par heure, par l'API réelle. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Runsheet } from '../../src/core/runsheets/model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const START = '2026-12-28T21:00:00.000Z';

const open = () => env.makeApp({ settingsDir: join(env.root, 'settings'), defaultWorkspacesDir: join(env.root, 'ws'), defaultUserName: 'Camille Roy' });
beforeEach(async () => {
  env = testEnv();
  app = open();
  await app.call('workspace.create', { directory: join(env.root, 'ws', 'espace'), name: 'Essai' });
  projectId = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const refused = (p: Promise<unknown>, message: string) => expect(p).rejects.toMatchObject({ message: expect.stringContaining(message) });
const named = (r: Runsheet, title: string) => r.steps.find((s) => s.title === title)!;
const add = (id: string, title: string, offsetMin: number, durationMin: number, more: { kind?: 'step' | 'gate'; track?: 'main' | 'back'; assignee?: string } = {}) =>
  app.call('runsheet.addStep', { id, track: 'main', kind: 'step', title, offsetMin, durationMin, ...more });

async function bascule(): Promise<Runsheet> {
  const { id } = await app.call('runsheet.create', { projectId, title: ' Bascule de la messagerie ', startAt: '2026-12-28T21:00:42.000Z' });
  await add(id, 'Couper les accès', 0, 10, { assignee: 'Camille Roy' });
  await add(id, 'Copier les boîtes', 10, 60);
  await add(id, 'Copie complète ?', 70, 5, { kind: 'gate' });
  await add(id, 'Ouvrir les accès', 75, 10);
  return add(id, 'Remettre l’ancien serveur', 0, 20, { track: 'back' });
}

describe('préparer', () => {
  it('range les étapes par heure prévue, à la minute, et survit à la réouverture', async () => {
    const r = await bascule();
    expect(r).toMatchObject({ title: 'Bascule de la messagerie', startAt: START, startedAt: null, itemId: null });
    expect(r.steps.filter((s) => s.track === 'main').map((s) => s.title)).toEqual(['Couper les accès', 'Copier les boîtes', 'Copie complète ?', 'Ouvrir les accès']);
    await app.call('workspace.close', undefined);
    app = open();
    await app.call('workspace.open', { directory: join(env.root, 'ws', 'espace') });
    expect(await app.call('runsheet.list', { projectId })).toEqual([r]);
    const history = await app.call('history.list', { projectId, kinds: ['runsheet'] });
    expect(JSON.stringify(history)).toContain('Étape ajoutée');
    expect(JSON.stringify(history)).toContain('Point de décision ajouté');
  });

  it('refuse un nom vide, un élément d’ailleurs, une décision dans le retour, une révision dépassée', async () => {
    await refused(app.call('runsheet.create', { projectId, title: '  ', startAt: START }), 'Donnez un nom au déroulé');
    await refused(app.call('runsheet.create', { projectId, title: 'X', startAt: START, itemId: 'ailleurs' }), 'n’est plus dans ce projet');
    const r = await bascule();
    await refused(add(r.id, 'Point', 5, 0, { kind: 'gate', track: 'back' }), 'pas dans le retour en arrière');
    const s = named(r, 'Copier les boîtes');
    const change = { id: r.id, stepId: s.id, rev: s.rev, title: 'Copier toutes les boîtes', offsetMin: 10, durationMin: 45 };
    expect(named(await app.call('runsheet.updateStep', change), 'Copier toutes les boîtes')).toMatchObject({ durationMin: 45, rev: 2 });
    await refused(app.call('runsheet.updateStep', change), 'vient de changer ce déroulé');
  });

  it('décale une étape et les suivantes, jamais avant le début', async () => {
    const r = await bascule();
    const moved = await app.call('runsheet.shift', { id: r.id, stepId: named(r, 'Copie complète ?').id, minutes: 15 });
    expect(moved.steps.map((s) => [s.title, s.offsetMin])).toEqual(expect.arrayContaining([['Copier les boîtes', 10], ['Copie complète ?', 85], ['Ouvrir les accès', 90], ['Remettre l’ancien serveur', 0]]));
    await refused(app.call('runsheet.shift', { id: r.id, stepId: named(r, 'Copier les boîtes').id, minutes: -11 }), 'avant le début');
  });

  it('copie les étapes sans heure réelle, et supprime tout avec le déroulé', async () => {
    const r = await bascule();
    await app.call('runsheet.start', { id: r.id });
    await app.call('runsheet.startStep', { id: r.id, stepId: named(r, 'Couper les accès').id });
    const copy = await app.call('runsheet.duplicate', { id: r.id, title: 'Répétition', startAt: '2026-12-20T13:00:00.000Z' });
    expect(copy.steps).toHaveLength(5);
    expect(copy.steps.every((s) => s.startedAt === null)).toBe(true);
    expect(copy.startedAt).toBeNull();
    await app.call('runsheet.remove', { id: r.id });
    expect((await app.call('runsheet.list', { projectId })).map((x) => x.title)).toEqual(['Répétition']);
  });
});

describe('dérouler', () => {
  it('de l’étape à la décision, puis au retour en arrière et à la fin', async () => {
    let r = await bascule();
    const go = (method: 'startStep' | 'endStep' | 'reopenStep', title: string) => app.call(`runsheet.${method}`, { id: r.id, stepId: named(r, title).id });
    await refused(go('startStep', 'Couper les accès'), 'Lancez d’abord');
    r = await app.call('runsheet.start', { id: r.id });
    expect(r.startedAt).not.toBeNull();
    await refused(app.call('runsheet.start', { id: r.id }), 'déjà lancé');
    await refused(app.call('runsheet.update', { id: r.id, rev: r.rev, title: r.title, startAt: '2026-12-29T21:00:00.000Z', itemId: null, notes: '' }), 'son heure de début ne change plus');
    await refused(go('startStep', 'Ouvrir les accès'), 'Décidez d’abord au point « Copie complète ? »');
    await refused(go('startStep', 'Copie complète ?'), 'se tranche');
    r = await go('endStep', 'Couper les accès');
    expect(named(r, 'Couper les accès')).toMatchObject({ startedAt: named(r, 'Couper les accès').endedAt });
    r = await go('startStep', 'Copier les boîtes');
    await refused(app.call('runsheet.close', { id: r.id }), 'est en cours');
    await refused(app.call('runsheet.removeStep', { id: r.id, stepId: named(r, 'Copier les boîtes').id }), 'est commencée');
    r = await go('endStep', 'Copier les boîtes');
    const gate = named(r, 'Copie complète ?').id;
    r = await app.call('runsheet.decide', { id: r.id, stepId: gate, decision: 'back', note: 'Boîtes manquantes' });
    expect(named(r, 'Copie complète ?')).toMatchObject({ decision: 'back', decidedBy: 'Camille Roy', note: 'Boîtes manquantes', endedAt: r.backAt });
    await refused(go('startStep', 'Ouvrir les accès'), 'suivez ses étapes');
    // Une décision prise trop vite s'annule tant que le retour n'est pas commencé.
    r = await go('reopenStep', 'Copie complète ?');
    expect(r.backAt).toBeNull();
    r = await app.call('runsheet.decide', { id: r.id, stepId: gate, decision: 'back' });
    r = await go('endStep', 'Remettre l’ancien serveur');
    await refused(go('reopenStep', 'Copie complète ?'), 'ne s’annule plus');
    r = await app.call('runsheet.close', { id: r.id });
    expect(r.endedAt).not.toBeNull();
    await refused(add(r.id, 'Trop tard', 0, 1), 'est terminé');
    expect((await app.call('runsheet.reopen', { id: r.id })).endedAt).toBeNull();
  });

  it('une étape se passe avec une raison ; une heure réelle se corrige, jamais dans l’avenir', async () => {
    let r = await bascule();
    await app.call('runsheet.start', { id: r.id });
    const s = named(r, 'Couper les accès');
    await refused(app.call('runsheet.skipStep', { id: r.id, stepId: s.id, note: ' ' }), 'Écrivez pourquoi');
    r = await app.call('runsheet.skipStep', { id: r.id, stepId: s.id, note: 'Déjà coupés' });
    expect(named(r, s.title)).toMatchObject({ skipped: true, note: 'Déjà coupés' });
    r = await app.call('runsheet.endStep', { id: r.id, stepId: named(r, 'Copier les boîtes').id });
    const done = named(r, 'Copier les boîtes');
    const at = (min: number) => new Date(Date.parse(done.endedAt!) + min * 60_000).toISOString();
    const fix = (startedAt: string | null, endedAt: string | null) => app.call('runsheet.correctStep', { id: r.id, stepId: done.id, rev: done.rev, startedAt, endedAt, note: 'Relevé au journal du serveur' });
    await refused(fix(at(-10), at(60)), 'à venir');
    await refused(fix(at(-5), at(-10)), 'avant le début');
    await refused(fix(null, done.endedAt), 'Seule une heure déjà écrite');
    r = await fix(at(-40), at(-3));
    expect(named(r, 'Copier les boîtes')).toMatchObject({ startedAt: at(-40), endedAt: at(-3), note: 'Relevé au journal du serveur' });
  });

  it('revient en arrière sans point de décision, puis l’annule', async () => {
    const r = await bascule();
    await app.call('runsheet.start', { id: r.id });
    expect((await app.call('runsheet.goBack', { id: r.id })).backAt).not.toBeNull();
    expect(await app.call('runsheet.reopen', { id: r.id })).toMatchObject({ backAt: null });
    expect(await app.call('runsheet.reopen', { id: r.id })).toMatchObject({ startedAt: null });
  });
});

describe('corrections de la relecture', () => {
  it('une étape placée après un point de décision l’attend, même si leurs heures se chevauchent', async () => {
    const { id } = await app.call('runsheet.create', { projectId, title: 'Coupure', startAt: START });
    await add(id, 'On coupe ?', 10, 15, { kind: 'gate' });
    let r = await add(id, 'Couper', 20, 5);
    await app.call('runsheet.start', { id });
    await refused(app.call('runsheet.startStep', { id, stepId: named(r, 'Couper').id }), 'Décidez d’abord');
    await app.call('runsheet.decide', { id, stepId: named(r, 'On coupe ?').id, decision: 'continue' });
    r = await app.call('runsheet.startStep', { id, stepId: named(r, 'Couper').id });
    expect(named(r, 'Couper').startedAt).not.toBeNull();
  });

  it('un responsable absent de l’appel reste, et le renommage change la version de l’étape', async () => {
    let r = await bascule();
    const before = named(r, 'Couper les accès');
    r = await app.call('runsheet.updateStep', { id: r.id, stepId: before.id, rev: before.rev, title: before.title, offsetMin: 0, durationMin: 12 });
    expect(named(r, 'Couper les accès')).toMatchObject({ assignee: 'Camille Roy', durationMin: 12 });
    const camille = (await app.call('people.list', undefined)).people.find((p) => p.name === 'Camille Roy')!;
    await app.call('people.rename', { id: camille.id, name: 'Camille Leroy' });
    expect(named((await app.call('runsheet.list', { projectId }))[0]!, 'Couper les accès').rev).toBe(before.rev + 2);
  });

  it('un retour commencé ne s’annule qu’après avoir remis ses étapes à faire', async () => {
    const r = await bascule();
    const back = named(r, 'Remettre l’ancien serveur').id;
    await app.call('runsheet.start', { id: r.id });
    await app.call('runsheet.goBack', { id: r.id });
    await app.call('runsheet.startStep', { id: r.id, stepId: back });
    await refused(app.call('runsheet.reopen', { id: r.id }), 'remettez-la d’abord à faire');
    await app.call('runsheet.reopenStep', { id: r.id, stepId: back });
    expect(await app.call('runsheet.reopen', { id: r.id })).toMatchObject({ backAt: null });
  });

  it('une fin corrigée dans la minute du début est acceptée', async () => {
    let r = await bascule();
    await app.call('runsheet.start', { id: r.id });
    r = await app.call('runsheet.endStep', { id: r.id, stepId: named(r, 'Couper les accès').id });
    const s = named(r, 'Couper les accès');
    const minute = new Date(Math.floor(Date.parse(s.startedAt!) / 60_000) * 60_000).toISOString();
    r = await app.call('runsheet.correctStep', { id: r.id, stepId: s.id, rev: s.rev, startedAt: s.startedAt, endedAt: minute, note: '' });
    expect(named(r, 'Couper les accès').endedAt).toBe(s.startedAt);
  });
});

describe('avec le reste du projet', () => {
  it('cite un élément sans le changer, et le perd quand il est effacé pour de bon', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'mise_en_production', title: 'Bascule', fields: {} });
    const r = await app.call('runsheet.create', { projectId, title: 'Bascule', startAt: START, itemId: item.id });
    expect(r.itemLabel).toBe(`${item.ref} — Bascule`);
    expect(await app.call('runsheet.list', { projectId, itemId: item.id })).toHaveLength(1);
    expect((await app.call('items.get', { id: item.id })).rev).toBe(item.rev);
    await app.call('items.delete', { id: item.id, rev: item.rev });
    expect((await app.call('runsheet.list', { projectId }))[0]).toMatchObject({ itemId: item.id, itemLabel: null });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: item.id }] });
    expect((await app.call('runsheet.list', { projectId }))[0]).toMatchObject({ itemId: null });
  });

  it('se lit seul dans un projet clôturé, et l’espace du projet se montre dès le premier déroulé', async () => {
    expect((await app.call('projects.get', { id: projectId })).moduleData.runsheets).toBe(false);
    const r = await bascule();
    expect((await app.call('projects.get', { id: projectId })).moduleData.runsheets).toBe(true);
    const rev = (await app.call('projects.get', { id: projectId })).project.rev;
    await app.call('projects.close', { id: projectId, rev, kind: 'approved', comment: 'Fin' });
    await refused(app.call('runsheet.start', { id: r.id }), 'clôturé');
    expect(await app.call('runsheet.list', { projectId })).toHaveLength(1);
  });

  it('un responsable renommé change aussi dans ses étapes', async () => {
    const r = await bascule();
    const people = (await app.call('people.list', undefined)).people;
    const camille = people.find((p) => p.name === 'Camille Roy')!;
    await app.call('people.rename', { id: camille.id, name: 'Camille Leroy' });
    expect(named((await app.call('runsheet.list', { projectId }))[0]!, 'Couper les accès').assignee).toBe('Camille Leroy');
    expect(r.id).toBeTruthy();
  });

  it('s’exporte en classeur, seul ou avec les autres', async () => {
    const r = await bascule();
    const targetPath = join(env.root, 'deroule.xlsx');
    const out = await app.call('documents.exportRegister', { projectId, register: 'runsheets', runsheetId: r.id, today: '2026-12-28', format: 'xlsx', targetPath });
    expect(out.rows).toBe(5);
    expect(existsSync(targetPath) && readFileSync(targetPath).length > 1000).toBe(true);
  });
});

describe('règles gardées (VIT-10)', () => {
  it('une étape commencée ne se commence pas deux fois, et garde son heure prévue', async () => {
    const r = await bascule();
    await app.call('runsheet.start', { id: r.id });
    const id = named(r, 'Couper les accès').id;
    const began = named(await app.call('runsheet.startStep', { id: r.id, stepId: id }), 'Couper les accès');
    await refused(app.call('runsheet.startStep', { id: r.id, stepId: id }), 'déjà commencée');
    const change = { id: r.id, stepId: id, rev: began.rev, title: 'Couper tous les accès', durationMin: 10 };
    await refused(app.call('runsheet.updateStep', { ...change, offsetMin: 5 }), 'son heure prévue ne change plus');
    expect(named(await app.call('runsheet.updateStep', { ...change, offsetMin: 0 }), 'Couper tous les accès')).toMatchObject({ offsetMin: 0, startedAt: began.startedAt });
  });

  it('changer l’heure prévue d’une étape pas commencée : gardé, et écrit à l’historique', async () => {
    const r = await bascule();
    const s = named(r, 'Copier les boîtes');
    expect(named(await app.call('runsheet.updateStep', { id: r.id, stepId: s.id, rev: s.rev, title: s.title, offsetMin: 20, durationMin: s.durationMin }), s.title)).toMatchObject({ offsetMin: 20 });
    expect(JSON.stringify(await app.call('history.list', { projectId, kinds: ['runsheet'] }))).toContain('heure prévue');
  });

  it('une personne remplacée par une autre : ses étapes la suivent, celles des autres non', async () => {
    const r = await bascule();
    const s = named(r, 'Copier les boîtes');
    await app.call('people.add', { name: 'Alix Martin' });
    await app.call('runsheet.updateStep', { id: r.id, stepId: s.id, rev: s.rev, title: s.title, offsetMin: s.offsetMin, durationMin: s.durationMin, assignee: 'A. Martin' });
    await app.call('people.merge', { keep: 'Alix Martin', absorb: 'A. Martin', confirmed: true });
    const [after] = await app.call('runsheet.list', { projectId });
    expect(named(after!, 'Copier les boîtes').assignee).toBe('Alix Martin');
    expect(named(after!, 'Couper les accès').assignee).toBe('Camille Roy');
  });
});
