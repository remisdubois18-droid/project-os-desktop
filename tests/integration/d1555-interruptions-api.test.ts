/**
 * Tâche interrompue puis reprise (FN-11, D-1555 à D-1557 ; UC-16, UC-18, UC-21), API réelle : enregistrée, inscrite à l'historique, écrite avec la nouvelle
 * fin et annulée d'un geste, comptée dans la charge, gardée dans une copie, un prêt, l'équipe et l'aller et retour avec Microsoft Project. Octobre 2031,
 * lundi 13.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import type { TaskPause } from '../../src/core/domain/task-pauses';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { performProjectCopy } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { revertGesture, writeShift, type Atomic, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';
import { planPauses, planTyped } from '../../src/renderer/features/projects/views/pause-plan';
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

const MID: TaskPause = { from: '2031-10-15', to: '2031-10-16' };
const week = calendarFor(null, { team: null, people: [], project: null }).calendar;
async function station() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Arrêts' });
  const projectId = (await app.call('projects.create', { name: 'Chantier', code: 'CH', methodKey: 'builtin.simple' })).id;
  return { app, projectId, def: (await app.call('projects.get', { id: projectId })).method.definition };
}
const add = (app: BackendApp, projectId: string, title: string, debut: string, echeance: string, more: Record<string, unknown> = {}, parentId?: string) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance, ...more } as never, ...(parentId ? { parentId } : {}) }) as Promise<Item>;
const pause = (app: BackendApp, id: string, pauses: TaskPause[]) => app.call('items.setScheduling', { id, pauses });
const get = (app: BackendApp, id: string) => app.call('items.get', { id }) as Promise<Item>;

describe('enregistrement', () => {
  it('posée, changée, retirée ; gardée quand un autre réglage change ; une trace par changement, écrite en mots', async () => {
    const { app, projectId } = await station();
    const a = await add(app, projectId, 'Pose', '2031-10-13', '2031-10-21');
    expect('pauses' in a).toBe(false);
    expect(await pause(app, a.id, [{ from: '2031-10-16', to: '2031-10-16' }, { from: '2031-10-15', to: '2031-10-15' }])).toMatchObject({ pauses: [MID], rev: a.rev });
    expect((await app.call('items.setScheduling', { id: a.id, deadline: '2031-10-30' })).pauses).toEqual([MID]);
    const n = (await app.call('history.list', { entityId: a.id })).length;
    await pause(app, a.id, [MID]);
    expect((await app.call('history.list', { entityId: a.id })).length).toBe(n);
    expect('pauses' in (await pause(app, a.id, []))).toBe(false);
    const { method } = await app.call('projects.get', { id: projectId });
    const said = (await app.call('history.list', { entityId: a.id })).filter((e) => e.changes.some((c) => c.field === 'pauses')).map((e) => describeItemEvent(e, method.definition.objectTypes.find((t) => t.key === 'action'), method, 'action')).join('\n');
    expect(said).toContain('interrompue du 15/10/2031 au 16/10/2031');
    expect(said).not.toMatch(/pauses|"from"|null/);
  });

  it('refusée sur une tâche découpée, à l’envers, ou sur une tâche supprimée', async () => {
    const { app, projectId } = await station();
    const p = await add(app, projectId, 'Parent', '2031-10-13', '2031-10-21');
    await pause(app, p.id, [MID]);
    await add(app, projectId, 'Enfant', '2031-10-13', '2031-10-21', {}, p.id);
    await expect(pause(app, p.id, [{ from: '2031-10-17', to: '2031-10-17' }])).rejects.toThrow(/suivent ses sous-éléments/);
    expect('pauses' in (await pause(app, p.id, []))).toBe(false);
    const b = await add(app, projectId, 'Autre', '2031-10-13', '2031-10-21');
    await expect(pause(app, b.id, [{ from: MID.to, to: MID.from }])).rejects.toThrow(/reprise doit être après/);
  });

  it('la fin et l’interruption s’écrivent ensemble, « Annuler » rend les deux ; retirée, la fin revient', async () => {
    const { app, projectId, def } = await station();
    const a = await add(app, projectId, 'Pose', '2031-10-13', '2031-10-17');
    const gcall = app.call.bind(app) as unknown as GanttCall;
    const lot = (await lotOf<GanttCall>(app)) as Atomic<GanttCall>;
    const plan = planTyped(def, a, week, '2031-10-15', '2031-10-17', null);
    if (!plan.ok) throw new Error(plan.why);
    const w = { item: a, fields: plan.fields, before: plan.before, pauses: plan.pauses! };
    const { steps, failed } = await writeShift(gcall, [w], undefined, lot);
    expect(failed).toBeFalsy();
    expect(await get(app, a.id)).toMatchObject({ fields: { debut: '2031-10-13', echeance: '2031-10-21' }, pauses: [MID] });
    expect(await revertGesture(gcall, { kind: 'shift', steps }, { atomic: lot })).toMatchObject({ ok: true });
    const back = await get(app, a.id);
    expect([back.fields.echeance, back.pauses]).toEqual(['2031-10-17', undefined]);

    await writeShift(gcall, [{ ...w, item: back }], undefined, lot);
    const cut = await get(app, a.id);
    const off = planPauses(def, cut, week, []);
    if (!off.ok) throw new Error(off.why);
    await writeShift(gcall, [{ item: cut, fields: off.fields, before: off.before, pauses: off.pauses! }], undefined, lot);
    expect(await get(app, a.id)).toMatchObject({ fields: { echeance: '2031-10-17' } });
  });
});

describe('ailleurs que dans la fiche', () => {
  it('la charge n’en met pas dans la semaine d’arrêt', async () => {
    const { app, projectId } = await station();
    const person = (await app.call('people.add', { name: 'Camille' })).people.find((p) => p.name === 'Camille')!;
    await app.call('resources.setCapacity', { personId: person.id, unit: 'j', period: 'week', capacity: 5 });
    const a = await add(app, projectId, 'Pose', '2031-10-13', '2031-10-31', { responsable: 'Camille', charge: 10 });
    await pause(app, a.id, [{ from: '2031-10-20', to: '2031-10-24' }]);
    const text = JSON.stringify(await app.call('portfolio.workload', { period: 'week' }));
    expect(text).not.toContain('3.33');
    expect(text).toMatch(/"load":5\b/);
  });

  it('copie d’un projet : l’interruption suit les dates de la tâche', async () => {
    const { app, projectId } = await station();
    await pause(app, (await add(app, projectId, 'Pose', '2031-10-13', '2031-10-21')).id, [MID]);
    const out = await performProjectCopy(app.call.bind(app) as never, { sourceId: projectId, name: 'Suite', typeKeys: ['action'], dates: { mode: 'start', on: '2031-11-17' } } as never);
    expect(out.refusal).toBeNull();
    const [copy] = await app.call('items.list', { projectId: out.result!.project!.id });
    expect([copy!.fields.debut, copy!.fields.echeance, copy!.pauses]).toEqual(['2031-11-17', '2031-11-25', [{ from: '2031-11-19', to: '2031-11-20' }]]);
  });

  it('équipe : l’interruption arrive chez l’autre membre', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    const { id } = await creer(a!, projet, 'Pose');
    await pause(a!.app, id, [MID]);
    echanger([a!, b!]);
    expect(lire(b!, id).pauses).toEqual([MID]);
  });

  it('prêt : elle part avec le projet', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    const id = kit.seed.projectId;
    const [first] = await kit.paul.app.call('items.list', { projectId: id });
    await pause(kit.paul.app, first!.id, [MID]);
    const gift = await post(kit.paul.app, 'projectfile.give', { projectId: id, plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    expect((await get(kit.marie.app, first!.id)).pauses).toEqual([MID]);
  });
});

describe('Microsoft Project', () => {
  it('la tâche a son calendrier, sa durée sans l’arrêt ; relue à l’identique, une seconde lecture ne change rien', async () => {
    const { app, projectId } = await station();
    const cut = await add(app, projectId, 'Coupée', '2031-10-13', '2031-10-21', { responsable: 'Camille' });
    await pause(app, cut.id, [MID]);
    await add(app, projectId, 'Entière', '2031-10-13', '2031-10-17');
    const file = join(env!.root, 'planning.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: file });
    const xml = readFileSync(file, 'utf8');
    if (process.env.GARDER_XML) writeFileSync(process.env.GARDER_XML, xml);
    const taskOf = (name: string) => /<Task>(?:(?!<\/Task>).)*<\/Task>/gs[Symbol.match](xml)!.find((x) => x.includes(`<Name>${name}</Name>`))!;
    const uid = /<CalendarUID>(\d+)<\/CalendarUID>/.exec(taskOf('Coupée'))?.[1];
    expect(taskOf('Coupée')).toContain('<Duration>PT40H0M0S</Duration>');
    expect(taskOf('Entière')).not.toContain('CalendarUID');
    const own = xml.slice(xml.indexOf(`<Calendar><UID>${uid}</UID>`), xml.indexOf('</Calendar>', xml.indexOf(`<Calendar><UID>${uid}</UID>`)));
    expect(own).toContain('<FromDate>2031-10-15T00:00:00</FromDate><ToDate>2031-10-16T23:59:00</ToDate></TimePeriod><Occurrences>2</Occurrences><Name>Tâche interrompue</Name>');
    expect(new Set([...xml.matchAll(/<Calendar><UID>(\d+)</g)].map((m) => m[1])).size).toBe(3);

    const to = (await app.call('projects.create', { name: 'Arrivée', code: 'ARR', methodKey: 'builtin.simple' })).id;
    const read = async () => {
      const p0 = await app.call('imports.preview', { target: { projectId: to }, sourcePath: file, typeKey: 'action' });
      const mapping = p0.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
      const settings: ImportSettings = { mapping, keepHierarchy: true, keepProgress: true };
      return { settings, p: await app.call('imports.preview', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings }) };
    };
    const first = await read();
    expect(first.p.rows.flatMap((r) => r.warnings ?? [])).toEqual([]);
    await app.call('imports.execute', { target: { projectId: to }, sourcePath: file, typeKey: 'action', settings: first.settings, fingerprint: first.p.fingerprint });
    const seen = (await app.call('items.list', { projectId: to })).map((i) => [i.title, i.fields.echeance, i.pauses]).sort();
    expect(seen).toEqual([['Coupée', '2031-10-21', [MID]], ['Entière', '2031-10-17', undefined]]);
    expect((await read()).p.rows.map((r) => r.status)).toEqual(['unchanged', 'unchanged']);
  });
  it('« Annuler l’import » reste possible quand la tâche est devenue parente', async () => {
    const { app, projectId } = await station();
    const a = await add(app, projectId, 'Coupée', '2031-10-13', '2031-10-21');
    await pause(app, a.id, [MID]);
    const file = join(env!.root, 'planning.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: file });
    await pause(app, a.id, [{ from: '2031-10-16', to: '2031-10-17' }]);
    const at = { target: { projectId }, sourcePath: file, typeKey: 'action' };
    const mapping = (await app.call('imports.preview', at)).columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
    const settings: ImportSettings = { mapping, keepHierarchy: true, keepProgress: true };
    const p = await app.call('imports.preview', { ...at, settings });
    expect(JSON.stringify(p.rows[0]!.changes)).toContain('interrompue du 15/10/2031');
    const batch = await app.call('imports.execute', { ...at, settings, fingerprint: p.fingerprint });
    expect((await get(app, a.id)).pauses).toEqual([MID]);
    await add(app, projectId, 'Enfant', '2031-10-13', '2031-10-14', {}, a.id);
    expect(await app.call('imports.revert', { id: batch.id, reason: 'Essai' })).toBeTruthy();
  });
  it('sans interruption, le fichier ne déclare rien de plus', async () => {
    const { app, projectId } = await station();
    await add(app, projectId, 'Entière', '2031-10-13', '2031-10-17');
    const file = join(env!.root, 'planning.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: file });
    expect(readFileSync(file, 'utf8')).not.toMatch(/Interruption|Text5/);
  });
});
