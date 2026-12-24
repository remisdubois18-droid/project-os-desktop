/**
 * Relecture du module Réunions, constat 8 : « Suites des réunions » et « Éléments produits par cette réunion » montrent aussi un élément
 * saisi en séance (« Saisir un élément ») et une décision prise en séance, une seule fois chacun, sans rien changer au compte rendu.
 * Par l'API réelle ; le geste de l'écran passe par le vrai lot de l'écran (`lotOf`).
 */
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const DIALOG = '../../src/renderer/features/meetings/QuickObjectDialog';
type Call = (method: string, params?: unknown) => Promise<unknown>;
type Atomic = <T>(fn: (call: Call) => Promise<T>) => Promise<T>;
type Create = (
  input: { projectId: string; meetingId: string; typeKey: string; title: string; fields: FieldValues; presented: null },
  progress: object,
  ask: Call,
  atomic: Atomic,
) => Promise<{ item: Item }>;
let createQuickObject: Create;
beforeAll(async () => {
  (globalThis as unknown as { window: object }).window ??= { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } };
  ({ createQuickObject } = (await import(DIALOG)) as { createQuickObject: Create });
});

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const plan = async (title: string, date: string, more: object = {}) => (await app.call('meetings.schedule', { projectId, title, date, ...more })).meeting;
const followUps = () => app.call('meetings.followUps', { projectId });
const produced = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).produced.map((i) => i.ref);
const linksTo = async (meetingId: string, kind: string) => (await app.call('links.list', { projectId, itemId: meetingId, kind })).map((l) => [l.fromId, l.toId]);
const create = (typeKey: string, title: string, fields: FieldValues = {}) => app.call('items.create', { projectId, typeKey, title, fields });
const ask: Call = (method, params) => app.call(method as never, params as never) as Promise<unknown>;

async function quick(meetingId: string, typeKey: string, title: string, fields: FieldValues = {}, progress: object = {}, atomic?: Atomic) {
  return (await createQuickObject({ projectId, meetingId, typeKey, title, fields, presented: null }, progress, ask, atomic ?? (await lotOf<Call>(app)))).item;
}
async function decideHere(decision: Item, meetingId: string) {
  const ready = await app.call('items.update', { id: decision.id, rev: decision.rev, fields: { date_decision: '2027-01-14', decideur: 'Claire Martin' } });
  const done = await app.call('items.transition', { id: ready.id, rev: ready.rev, to: 'prise' });
  await app.call('links.create', { projectId, fromId: done.id, toId: meetingId, kind: 'decided_in' });
  return done;
}

describe('« Saisir un élément » en séance', () => {
  it('l’élément est une suite de la réunion, avec son échéance, et y reste compté une fois au compte rendu', async () => {
    const m = await plan('Comité', '2027-01-14');
    const a = await quick(m.id, 'action', 'Relancer le fournisseur', { echeance: '2027-01-20' });
    expect(await linksTo(m.id, 'produced_by')).toEqual([[a.id, m.id]]);
    expect(await followUps()).toMatchObject([{ itemId: a.id, due: '2027-01-20', meeting: { id: m.id, date: '2027-01-14' } }]);
    expect(await produced(m.id)).toEqual([a.ref]);
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.id });
    for (const s of draft.sections) expect(s.body.split(a.ref).length - 1, s.key).toBeLessThanOrEqual(1);
    expect(draft.sections.find((s) => s.kind === 'validated')!.body).not.toContain(a.ref);
  });

  it('coupure pendant la création : ni élément ni lien ; un nouvel essai ne crée qu’un élément et qu’un lien', async () => {
    const m = await plan('Comité', '2027-01-14');
    const progress = {};
    await expect(quick(m.id, 'action', 'Relancer', {}, progress, await lotOf<Call>(app, { cut: true }))).rejects.toThrow('Coupure simulée');
    expect(await app.call('items.list', { projectId, typeKeys: ['action'] })).toEqual([]);
    const a = await quick(m.id, 'action', 'Relancer', {}, progress);
    expect((await app.call('items.list', { projectId, typeKeys: ['action'] })).map((i) => i.id)).toEqual([a.id]);
    expect(await linksTo(m.id, 'produced_by')).toEqual([[a.id, m.id]]);
  });

  it('une réunion de la série où un élément a été saisi est gardée quand la série s’arrête', async () => {
    const m = await plan('Point', '2027-01-05', { repeat: { unit: 'week', interval: 1, count: 3 } });
    const [, second] = (await app.call('meetings.get', { meetingId: m.id })).series!.meetings;
    const a = await quick(second!.id, 'action', 'Préparer la suite');
    expect(await app.call('meetings.removeFollowing', { meetingId: m.id })).toEqual({ removed: 1, kept: 1 });
    expect(await followUps()).toMatchObject([{ itemId: a.id, meeting: { id: second!.id } }]);
  });

  it('élément à la corbeille : il quitte les suites ; réunion à la corbeille puis restaurée : ses suites reviennent', async () => {
    const m = await plan('Comité', '2027-01-14');
    const a = await quick(m.id, 'action', 'Garder');
    const b = await quick(m.id, 'action', 'Jeter');
    await app.call('items.delete', { id: b.id, rev: b.rev });
    expect((await followUps()).map((f) => f.itemId)).toEqual([a.id]);
    expect(await produced(m.id)).toEqual([a.ref]);
    const trashed = await app.call('items.delete', { id: m.id, rev: (await app.call('items.get', { id: m.id })).rev });
    expect(await followUps()).toEqual([]);
    await app.call('items.restore', { id: m.id, rev: trashed.rev });
    expect((await followUps()).map((f) => f.itemId)).toEqual([a.id]);
  });
});

describe('décision prise en séance', () => {
  it('inscrite avant la réunion et prise pendant : elle est une suite et un élément de la réunion, une seule fois au compte rendu', async () => {
    const m = await plan('Comité', '2027-01-14');
    const d = await decideHere(await create('decision', 'Choisir l’hébergeur'), m.id);
    expect(await followUps()).toMatchObject([{ itemId: d.id, category: 'done', meeting: { id: m.id } }]);
    expect(await produced(m.id)).toEqual([d.ref]);
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.id });
    expect(draft.sections.find((s) => s.kind === 'validated')!.body.split(d.ref)).toHaveLength(2);
  });

  it('née et prise en réunion (les deux liens) : une seule ligne, rattachée à la réunion qui l’a fait naître', async () => {
    const first = await plan('Comité 1', '2027-01-07');
    const second = await plan('Comité 2', '2027-01-14');
    const d = await quick(first.id, 'decision', 'Retenir une offre');
    await decideHere(d, second.id);
    expect(await followUps()).toMatchObject([{ itemId: d.id, meeting: { id: first.id } }]);
    expect(await followUps()).toHaveLength(1);
    const both = await quick(second.id, 'decision', 'Fixer la date');
    await decideHere(both, second.id);
    expect((await produced(second.id)).filter((ref) => ref === both.ref)).toHaveLength(1);
    // Proposition acceptée : ses deux liens sont posés ensemble, elle ne compte qu'une fois.
    const p = await app.call('meetings.createProposal', { meetingId: second.id, targetTypeKey: 'decision', title: 'Ouvrir le chantier' });
    const { item } = await app.call('meetings.acceptProposal', { id: p.proposal.id });
    expect((await followUps()).filter((f) => f.itemId === item.id)).toHaveLength(1);
    expect((await produced(second.id)).filter((ref) => ref === item.ref)).toHaveLength(1);
  });

  it('deux réunions le même jour : celle qui commence le plus tôt', async () => {
    const at = (start: string, end: string) => ({ hours: { start, end, timeZone: 'Europe/Paris' } });
    const late = await plan('Soir', '2027-01-14', at('17:00', '18:00'));
    const early = await plan('Matin', '2027-01-14', at('09:00', '10:00'));
    const d = await quick(late.id, 'decision', 'Retenir une offre');
    await decideHere(d, early.id);
    expect(await followUps()).toMatchObject([{ meeting: { id: early.id } }]);
  });

  it('seulement à l’ordre du jour : la décision est citée, elle n’est pas une suite', async () => {
    const m = await plan('Comité', '2027-01-14');
    const d = await create('decision', 'Choisir l’hébergeur');
    await app.call('meetings.addAgendaPoint', { meetingId: m.id, itemId: d.id });
    expect(await followUps()).toEqual([]);
    expect(await produced(m.id)).toEqual([]);
  });

  it('« À décider avant le » est l’échéance d’une décision à prendre ; une fois prise, elle n’en a plus', async () => {
    const m = await plan('Comité', '2027-01-14');
    const d = await quick(m.id, 'decision', 'Choisir l’hébergeur', { date_limite: '2027-02-01' });
    expect(await followUps()).toMatchObject([{ itemId: d.id, due: '2027-02-01' }]);
    await decideHere(d, m.id);
    expect(await followUps()).toMatchObject([{ itemId: d.id, category: 'done', due: null }]);
  });
});
