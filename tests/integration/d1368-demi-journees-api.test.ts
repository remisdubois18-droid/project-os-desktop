/**
 * Durées en demi-journées (D-1368 ; UC-16, UC-18, UC-21), API réelle : enregistrées, inscrites à l'historique, comptées dans la charge, gardées dans une
 * copie, une variante, un prêt, l'équipe et l'aller et retour avec Microsoft Project. Dates comptées à la main, octobre 2031 : lundi 13 au vendredi 17.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { halvesOf, type DayHalves } from '../../src/core/domain/day-halves';
import { EMPTY_VARIANT } from '../../src/core/whatif/model';
import { overlayItem, setHalves, variantChanges } from '../../src/core/whatif/variant';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { performProjectCopy } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { adoptChanges, undoAdopted } from '../../src/renderer/features/projects/views/variant-adopt';
import { revertGesture, writeShift, type Atomic, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { creer, echanger, fermerPostes, lire, partage } from '../helpers/postes';
import { call as post, relayKit, type RelayKit } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';

let env: TestEnv | null = null;
let kit: RelayKit | null = null;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = kit = null;
  fermerPostes();
});

const AFTERNOON: DayHalves = { start: true, end: false };
const NOON: DayHalves = { start: false, end: true };
async function station() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Demi' });
  return { app, projectId: (await app.call('projects.create', { name: 'Chantier', code: 'CH', methodKey: 'builtin.simple' })).id };
}
const add = (app: BackendApp, projectId: string, title: string, debut: string, echeance: string, more: Record<string, unknown> = {}) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance, ...more } as never }) as Promise<Item>;
const mark = (app: BackendApp, id: string, halves: DayHalves) => app.call('items.setScheduling', { id, halves });
const events = (app: BackendApp) => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item'")!.n;

describe('enregistrement', () => {
  it('posées, ôtées, gardées quand un autre réglage change ; une seule trace par changement, écrite en mots', async () => {
    const { app, projectId } = await station();
    const a = await add(app, projectId, 'Pose', '2031-10-13', '2031-10-14');
    expect(halvesOf(a)).toBeUndefined();
    const n = events(app);
    expect(await mark(app, a.id, AFTERNOON)).toMatchObject({ startHalf: true, rev: a.rev });
    await mark(app, a.id, AFTERNOON);
    expect(events(app)).toBe(n + 1);
    // Une date limite seule ne touche pas aux demi-journées, et inversement.
    expect(halvesOf(await app.call('items.setScheduling', { id: a.id, deadline: '2031-10-20' }))).toEqual(AFTERNOON);
    expect(await mark(app, a.id, NOON)).toMatchObject({ endHalf: true, deadline: '2031-10-20' });
    const bare = await mark(app, a.id, { start: false, end: false });
    expect('startHalf' in bare || 'endHalf' in bare).toBe(false);
    const { method } = await app.call('projects.get', { id: projectId });
    const said = (await app.call('history.list', { entityId: a.id })).filter((e) => e.changes.some((c) => c.field.endsWith('Half'))).map((e) => describeItemEvent(e, method.definition.objectTypes.find((t) => t.key === 'action'), method, 'action'));
    expect(said).toHaveLength(3);
    expect(said.join('\n')).toMatch(/après-midi/);
    expect(said.join('\n')).not.toMatch(/startHalf|endHalf|true|null/);
  });

  it('la charge d’une semaine et sa simulation lisent les demi-journées', async () => {
    const { app, projectId } = await station();
    const person = (await app.call('people.add', { name: 'Camille' })).people.find((p) => p.name === 'Camille')!;
    await app.call('resources.setCapacity', { personId: person.id, unit: 'j', period: 'week', capacity: 5 });
    // Du vendredi 17 au lundi 20, un jour et demi de charge : moitié de chaque côté en journées, un tiers et deux tiers si elle commence le vendredi après-midi.
    const a = await add(app, projectId, 'Bascule', '2031-10-17', '2031-10-20', { responsable: 'Camille', charge: 1.5 });
    const weeks = async () => {
      const { load } = (await app.call('portfolio.workload', { period: 'week' })) as unknown as { load: unknown };
      return JSON.stringify(load ?? (await app.call('portfolio.workload', { period: 'week' })));
    };
    const whole = await weeks();
    await mark(app, a.id, AFTERNOON);
    const half = await weeks();
    expect(half).not.toBe(whole);
    expect(whole).toContain('0.75');
    expect(half).toContain('0.5');
  });
});

describe('ailleurs que dans la fiche', () => {
  it('copie d’un projet : les demi-journées suivent leurs dates', async () => {
    const { app, projectId } = await station();
    await mark(app, (await add(app, projectId, 'Pose', '2031-10-13', '2031-10-14')).id, NOON);
    const out = await performProjectCopy(app.call.bind(app) as never, { sourceId: projectId, name: 'Suite', typeKeys: ['action'], dates: { mode: 'start', on: '2031-11-03' } } as never);
    expect(out.refusal).toBeNull();
    const [copy] = await app.call('items.list', { projectId: out.result!.project!.id });
    expect([copy!.fields.debut, copy!.fields.echeance, halvesOf(copy!)]).toEqual(['2031-11-03', '2031-11-04', NOON]);
  });

  it('variante : essayées sans toucher au projet, reprises avec les dates, puis annulées', async () => {
    const { app, projectId } = await station();
    const a = await add(app, projectId, 'Pose', '2031-10-13', '2031-10-14');
    const { method } = await app.call('projects.get', { id: projectId });
    const content = setHalves(EMPTY_VARIANT, a, NOON);
    expect(halvesOf(overlayItem(a, content))).toEqual(NOON);
    expect(halvesOf(await app.call('items.get', { id: a.id }))).toBeUndefined();
    const real = await app.call('items.list', { projectId });
    const changes = variantChanges(method.definition, real, [], content);
    expect(changes).toHaveLength(1);
    const atomic = (await lotOf<GanttCall>(app)) as Atomic<GanttCall>;
    const done = await adoptChanges(atomic, projectId, changes, () => a.ref);
    if (!done.ok) throw new Error(done.why);
    expect(halvesOf(await app.call('items.get', { id: a.id }))).toEqual(NOON);
    expect(await undoAdopted(atomic, done.undos, () => a.ref)).toMatchObject({ ok: true });
    expect(halvesOf(await app.call('items.get', { id: a.id }))).toBeUndefined();
  });

  it('« Annuler » d’un geste composé (D-1366) : un seul lot ; une tâche changée depuis est gardée et dite ; lot perdu, rien ne bouge et le geste reste', async () => {
    const { app, projectId } = await station();
    const items: Item[] = [];
    for (const title of ['A', 'B', 'C']) items.push(await add(app, projectId, title, '2031-10-13', '2031-10-14'));
    const gcall = app.call.bind(app) as unknown as GanttCall;
    const push = async (atomic: Atomic<GanttCall>) =>
      writeShift(
        gcall,
        await Promise.all(items.map(async (i) => ({ item: await app.call('items.get', { id: i.id }), fields: { debut: '2031-10-14', echeance: '2031-10-15' }, before: { debut: '2031-10-13', echeance: '2031-10-14' }, halves: { before: { start: false, end: false }, after: NOON } }))),
        undefined,
        atomic,
      );
    const place = async () => Promise.all(items.map(async (i) => app.call('items.get', { id: i.id }).then((x) => `${String(x.fields.debut)}${x.endHalf ? ' midi' : ''}`)));
    let lots = 0;
    const lot = (await lotOf<GanttCall>(app)) as Atomic<GanttCall>;
    const counted: Atomic<GanttCall> = (fn) => ((lots += 1), lot(fn));
    const { steps } = await push(lot);
    expect(await place()).toEqual(['2031-10-14 midi', '2031-10-14 midi', '2031-10-14 midi']);
    const lost = await revertGesture(gcall, { kind: 'shift', steps }, { atomic: (await lotOf<GanttCall>(app, { cut: true })) as Atomic<GanttCall> });
    expect(lost).toMatchObject({ ok: false, again: true });
    expect(await place()).toEqual(['2031-10-14 midi', '2031-10-14 midi', '2031-10-14 midi']);
    const b = await app.call('items.get', { id: items[1]!.id });
    await app.call('items.update', { id: b.id, rev: b.rev, fields: { debut: '2031-10-15' } });
    const seen: string[] = [];
    const back = await revertGesture(gcall, { kind: 'shift', steps }, { atomic: counted, onSaved: (i) => seen.push(i.title) });
    expect(back).toMatchObject({ ok: true, report: { restored: 2, kept: [{ itemId: b.id }] } });
    expect([lots, seen.sort()]).toEqual([1, ['A', 'C']]);
    expect(await place()).toEqual(['2031-10-13', '2031-10-15 midi', '2031-10-13']);
  });

  it('équipe : une demi-journée arrive chez l’autre membre ; deux réglages différents se disent dans « À vérifier »', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    const { id } = await creer(a!, projet, 'Pose');
    await mark(a!.app, id, AFTERNOON);
    echanger([a!, b!]);
    expect(halvesOf(lire(b!, id))).toEqual(AFTERNOON);
    // Chacun change un bout : les deux restent.
    await mark(a!.app, id, { start: false, end: false });
    await mark(b!.app, id, { start: true, end: true });
    echanger([a!, b!]);
    expect(halvesOf(lire(a!, id))).toEqual(halvesOf(lire(b!, id)));
    expect(halvesOf(lire(a!, id))).toEqual(NOON);
  });

  it('prêt : les demi-journées partent avec le projet', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    const id = kit.seed.projectId;
    const [first] = await kit.paul.app.call('items.list', { projectId: id });
    await mark(kit.paul.app, first!.id, AFTERNOON);
    const gift = await post(kit.paul.app, 'projectfile.give', { projectId: id, plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    expect(halvesOf(await kit.marie.app.call('items.get', { id: first!.id }))).toEqual(AFTERNOON);
  });
});

describe('Microsoft Project', () => {
  it('heures écrites, puis relues à l’identique dans un autre projet ; une seconde lecture ne change rien', async () => {
    const { app, projectId } = await station();
    const CASES: [string, string, string, DayHalves | undefined][] = [
      ['Entière', '2031-10-13', '2031-10-14', undefined],
      ['Matinée', '2031-10-13', '2031-10-13', NOON],
      ['Après-midi', '2031-10-13', '2031-10-13', AFTERNOON],
      ['Deux jours', '2031-10-14', '2031-10-16', { start: true, end: true }],
    ];
    const ids: string[] = [];
    for (const [title, from, to, halves] of CASES) {
      const item = await add(app, projectId, title, from, to);
      if (halves) await mark(app, item.id, halves);
      ids.push(item.id);
    }
    await app.call('links.create', { projectId, fromId: ids[2]!, toId: ids[1]!, kind: 'depends_on', dependencyType: 'fs' });
    const file = join(env!.root, 'planning.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: file });
    const xml = readFileSync(file, 'utf8');
    if (process.env.GARDER_XML) writeFileSync(process.env.GARDER_XML, xml);
    const of = (name: string) => xml.slice(xml.indexOf(`<Name>${name}</Name>`), xml.indexOf('</Task>', xml.indexOf(`<Name>${name}</Name>`)));
    const place = (name: string) => ['Start', 'Finish', 'Duration'].map((k) => new RegExp(`<${k}>([^<]*)<`).exec(of(name))?.[1]);
    expect(CASES.map(([name]) => place(name))).toEqual([
      ['2031-10-13T08:00:00', '2031-10-14T17:00:00', 'PT16H0M0S'],
      ['2031-10-13T08:00:00', '2031-10-13T12:00:00', 'PT4H0M0S'],
      ['2031-10-13T13:00:00', '2031-10-13T17:00:00', 'PT4H0M0S'],
      ['2031-10-14T13:00:00', '2031-10-16T12:00:00', 'PT16H0M0S'],
    ]);
    const to = (await app.call('projects.create', { name: 'Arrivée', code: 'ARR', methodKey: 'builtin.simple' })).id;
    const read = async () => {
      const p0 = await app.call('imports.preview', { target: { projectId: to }, sourcePath: file, typeKey: 'action' });
      const mapping = p0.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
      const settings: ImportSettings = { mapping, keepHierarchy: true, keepProgress: true };
      return { settings, p: await app.call('imports.preview', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings }) };
    };
    const first = await read();
    expect(first.p.rows.flatMap((r) => r.warnings ?? [])).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings: first.settings, fingerprint: first.p.fingerprint });
    const items = await app.call('items.list', { projectId: to });
    const seen = (title: string) => items.find((i) => i.title === title)!;
    expect(CASES.map(([title]) => [title, seen(title).fields.debut, seen(title).fields.echeance, halvesOf(seen(title))])).toEqual(CASES);
    expect((await read()).p.rows.map((r) => r.status)).toEqual(CASES.map(() => 'unchanged'));
    // Ôtée ici, elle est proposée de nouveau, et le fichier le dit.
    await mark(app, seen('Matinée').id, { start: false, end: false });
    const again = (await read()).p.rows.find((r) => r.title === 'Matinée')!;
    expect(again.status).toBe('update');
    expect(JSON.stringify(again.changes)).toContain('finit à midi');
    expect(batch.id).toBeTruthy();
  });
});
