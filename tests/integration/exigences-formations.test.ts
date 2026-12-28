/** D-799 à D-802 : exigences, preuves et formations dans le vrai espace : gestes en un lot (tout ou rien), export relu dans le fichier, feuille à signer. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { resolveComplianceConfig, renewalPreset, withRecommendedCompliance } from '../../src/core/compliance';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { enroll, planRegistrations, recordAttendance, resolveTrainingConfig, trainingOverview, withRecommendedTraining, type TrainingCall } from '../../src/core/training';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2026-12-28';
let env: TestEnv;
let app: BackendApp;
let printer: ReturnType<typeof fakePrinter>;
let projectId: string;
let n = 0;
const def: MethodDefinition = withRecommendedTraining(withRecommendedCompliance({ ...simpleMethod, key: 'test.espaces', name: 'Méthode avec espaces', version: '1.0.0' }));

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espaces' });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'test.espaces' })).id;
});
afterEach(() => env.cleanup());

const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
const items = () => app.call('items.list', { projectId });
const go = async (item: Item, to: string) => app.call('items.transition', { id: item.id, rev: item.rev, to });
const target = (format: string) => join(env.root, `liste-${++n}.${format}`);
async function exported(register: 'compliance' | 'training', more: { sessionId?: string } = {}): Promise<(string | number)[][]> {
  const out = await app.call('documents.exportRegister', { projectId, register, today: TODAY, format: 'xlsx', targetPath: target('xlsx'), ...more });
  const xml = zipEntries(out.path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map((r) =>
    [...r[1]!.matchAll(/<c [^>]*?(?:\/>|>(.*?)<\/c>)/gs)].map((c) => {
      const v = /<v>([^<]*)<\/v>/.exec(c[1] ?? '');
      return v ? Number(v[1]) : [...(c[1] ?? '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join('');
    }),
  );
}

it('exigences : preuve acceptée, renouvelée avec les champs proposés, puis exportée avec ses dates', async () => {
  const ex = await make('exigence', 'Être assuré', { prochain_controle: '2026-12-01' });
  const old = await go(await make('preuve', 'Assurance 2026', { exigences: [ex.id], valable_au: '2026-12-31', responsable: 'Alix Martin' }), 'acceptee');
  const preset = renewalPreset(def, resolveComplianceConfig(def).config!, old, TODAY)!;
  const next = await make('preuve', preset.title, preset.fields);
  expect(next.fields).toMatchObject({ exigences: [ex.id], remplace: old.id, valable_du: '2027-01-01', attendue_le: '2026-12-31', responsable: 'Alix Martin' });

  const rows = await exported('compliance');
  // 46387 : le 31 décembre 2026 dans un classeur.
  expect(rows).toContainEqual([ex.ref, 'Être assuré', 'À satisfaire', '—', 'Bientôt sans preuve', 46387, `${old.ref}, ${next.ref}`, '—', 46357, 'En retard']);
  expect(rows).toContainEqual([old.ref, 'Assurance 2026', ex.ref, 'Alix Martin', '—', 46387, 'À renouveler', '—', `${next.ref} (en cours)`]);
  expect(JSON.stringify(rows)).toContain('1 sur 1 exigence couverte, 0 preuve échue, 1 à renouveler.');
});

it('formations : inscrire au-delà des places, noter les présences, exporter la liste et la feuille à signer', async () => {
  const config = resolveTrainingConfig(def).config!;
  const course = await make('formation', 'Premiers secours', { validite_mois: 24 });
  const session = await make('session_formation', 'Groupe 1', { formation: course.id, date_session: '2026-12-10', places: 2, lieu: 'Salle A' });
  const call: TrainingCall = (method, params) => app.call(method, params);
  const overview = async () => trainingOverview(def, config, await items(), TODAY);
  const plan = planRegistrations(await overview(), course.id, session.id, ['Alix Martin', 'Bo Lambert', 'Cam Petit']);
  expect(await enroll(call, config, await items(), plan, course, session.id, projectId)).toEqual({ registered: 2, waiting: 1 });
  let o = await overview();
  expect(o.courses[0]!.sessions[0]).toMatchObject({ taken: 2, left: 0 });
  expect(o.registrations.map((r) => [r.person, r.status])).toEqual([['Alix Martin', 'pending'], ['Bo Lambert', 'pending'], ['Cam Petit', 'to_place']]);
  // Le titre ne garde pas le nom ; la personne est entrée dans la liste.
  expect((await items()).filter((i) => i.typeKey === 'inscription').map((i) => i.title)).toEqual(Array(3).fill('Inscription : Premiers secours'));
  expect((await app.call('people.list', {})).people.map((p) => p.name)).toEqual(expect.arrayContaining(['Alix Martin', 'Bo Lambert', 'Cam Petit']));

  const [alix, bo] = o.registrations;
  await recordAttendance(call, config, await items(), new Map([[alix!.id, 'present'], [bo!.id, 'absent']]), '2026-12-10');
  o = await overview();
  expect(o.counts).toMatchObject({ people: 3, upToDate: 1, trained: 1, toPlace: 2, pending: 0 });

  const rows = await exported('training');
  expect(rows).toContainEqual([course.ref, 'Premiers secours', 3, 1, 2, 24]);
  expect(rows).toContainEqual([session.ref, 'Groupe 1', 'Premiers secours', 46366, '—', 'Salle A', '—', 2, 2, 0]);
  expect(rows).toContainEqual(['Alix Martin', 'Premiers secours', 'Formation suivie', 46366, 47097]);

  await app.call('documents.exportRegister', { projectId, register: 'training', sessionId: session.id, today: TODAY, format: 'pdf', targetPath: target('pdf') });
  const html = printer.calls.at(-1)!.html;
  expect(html).toContain('Signature');
  expect(html).toContain('Bo Lambert');
  expect(html).not.toContain('Cam Petit');
});

it('refus dits, sans fichier : liste vide, session vide ou inconnue, méthode sans cet espace, bloc faux', async () => {
  await expect(exported('compliance')).rejects.toThrow('Cette liste est vide : rien à exporter.');
  const course = await make('formation', 'Outil', {});
  const session = await make('session_formation', 'Groupe 1', { formation: course.id });
  await expect(exported('training', { sessionId: session.id })).rejects.toThrow('Cette liste est vide : rien à exporter.');
  await expect(exported('training', { sessionId: course.id })).rejects.toThrow('Cette session n’existe plus');
  const other = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  for (const [register, words] of [['compliance', 'les exigences et les preuves'], ['training', 'les formations']] as const) {
    await expect(app.call('documents.exportRegister', { projectId: other.id, register, today: TODAY, format: 'xlsx', targetPath: target('xlsx') })).rejects.toThrow(`ne règle pas ${words}`);
  }
  const bad = { ...def, key: 'test.fausse', modules: { ...def.modules, compliance: { proofs: [{ typeKey: 'preuve', endField: 'fichier' }] } } };
  await expect(app.call('methods.importDefinition', { definition: bad })).rejects.toMatchObject({ code: 'VALIDATION' });
});

it('présences : une fiche modifiée entre-temps fait refuser tout le lot, rien n’est écrit', async () => {
  const config = resolveTrainingConfig(def).config!;
  const course = await make('formation', 'Outil', {});
  const session = await make('session_formation', 'Groupe 1', { formation: course.id, date_session: '2026-12-10' });
  const [a, b] = [await make('inscription', 'Inscription : Outil', { personne: 'Alix Martin', formation: course.id, session: session.id }), await make('inscription', 'Inscription : Outil', { personne: 'Bo Lambert', formation: course.id, session: session.id })];
  const opened = await items();
  await go(b, 'absence');
  /** Même suite que l'écran : ouvrir un lot, tout écrire dedans, garder ou annuler. */
  const lot = async (fn: (call: TrainingCall) => Promise<unknown>) => {
    const { id } = await app.call('batch.begin', {});
    const call = (async (method: string, params: unknown) => {
      const r = await app.invoke(method as never, params as never, { batch: id });
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.data;
    }) as TrainingCall;
    try {
      await fn(call);
    } catch (e) {
      await app.invoke('batch.abort', { id }, { batch: id });
      throw e;
    }
    expect(await app.invoke('batch.commit', { id }, { batch: id })).toMatchObject({ ok: true });
  };
  const marks = new Map([[a.id, 'present'], [b.id, 'present']] as const);
  await expect(lot((call) => recordAttendance(call, config, opened, marks, '2026-12-10'))).rejects.toMatchObject({ code: 'CONFLICT' });
  expect((await items()).filter((i) => i.typeKey === 'inscription').map((i) => [i.state, i.fields.formee_le ?? null])).toEqual([['inscrite', null], ['absence', null]]);
  const now = await items();
  await lot((call) => recordAttendance(call, config, now, marks, '2026-12-10'));
  expect((await items()).filter((i) => i.typeKey === 'inscription').map((i) => i.state)).toEqual(['suivie', 'suivie']);
});
