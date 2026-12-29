/** D-1110 à D-1114 dans le vrai espace : invités ajoutés, export relu dans le fichier, noms retirés avec l'élément effacé ; adresse et convocation d'une inscription. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { GUEST_TITLE, guestFields, guestsOverview, planGuests, readGuestLines, resolveGuestsConfig } from '../../src/core/guests';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { calledFields, enroll, peopleFrom, planRegistrations, resolveTrainingConfig, trainingOverview, type TrainingCall } from '../../src/core/training';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2026-12-28';
let env: TestEnv;
let app: BackendApp;
let printer: ReturnType<typeof fakePrinter>;
let projectId: string;
const latest = (key: string): MethodDefinition => METHOD_LIBRARY.filter((e) => e.definition.key === key).at(-1)!.definition;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

async function open(def: MethodDefinition) {
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Portes ouvertes', methodKey: def.key })).id;
}
const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
const items = () => app.call('items.list', { projectId });

it('invités : une liste collée, une réponse, puis les deux exports ; les noms ne vont pas dans la liste des personnes', async () => {
  const def = latest('pret.evenement');
  await open(def);
  const config = resolveGuestsConfig(def).config!;
  const moment = await make('temps_fort', 'Visite guidée', { date_temps: '2027-01-15', horaire: '9 h – 10 h', lieu: 'Salle A' });
  const plan = planGuests(guestsOverview(def, config.guests!, await items()), readGuestLines('Alix Martin ; Atelier du Lac ; alix@exemple.test\nBo Lambert').lines);
  const made: Item[] = [];
  for (const l of plan.create) made.push(await make('invite', GUEST_TITLE, guestFields(def, config.guests!, l, [moment.id])));
  await app.call('items.transition', { id: made[0]!.id, rev: made[0]!.rev, to: 'vient' });

  expect((await app.call('people.list', {})).people.map((p) => p.name)).not.toContain('Alix Martin');
  expect((await items()).filter((i) => i.typeKey === 'invite').map((i) => i.title)).toEqual([GUEST_TITLE, GUEST_TITLE]);

  const out = await app.call('documents.exportRegister', { projectId, register: 'guests', today: TODAY, format: 'xlsx', targetPath: join(env.root, 'invites.xlsx') });
  const xml = zipEntries(out.path).filter((e) => /sheet\d+\.xml$/.test(e.name)).map((e) => e.data.toString('utf8')).join('');
  for (const said of ['Alix Martin', 'Atelier du Lac', 'Bo Lambert', 'Visite guidée']) expect(xml).toContain(said);

  // Feuille d'accueil : seulement les personnes qui viennent.
  await app.call('documents.exportRegister', { projectId, register: 'guests', arrivals: true, today: TODAY, format: 'pdf', targetPath: join(env.root, 'accueil.pdf') });
  const html = printer.calls.at(-1)!.html;
  expect(html).toContain('Alix Martin');
  expect(html).not.toContain('Bo Lambert');
  expect(html).not.toContain('alix@exemple.test');

  // Tableau de bord exporté : des nombres, aucun nom.
  await app.call('items.delete', { id: made[1]!.id, rev: made[1]!.rev });
  expect(guestsOverview(def, config.guests!, await items()).counts.guests).toBe(1);
});

it('export anonymisé : le nom d’un invité, même en un mot ou changé depuis, n’en sort pas ; ni son adresse', async () => {
  const def = latest('pret.evenement');
  await open(def);
  const guest = await make('invite', GUEST_TITLE, { nom: 'zébulon', courriel: 'zebulon@exemple.test' });
  await app.call('items.update', { id: guest.id, rev: guest.rev, fields: { nom: 'Marie Ville' } });
  await make('invite', GUEST_TITLE, { nom: 'Zoltan Quintrec' });
  const file = (name: string, privacy: object) => app.call('backup.exportData', { destination: join(env.root, name), plain: true, ...privacy } as never).then(() => readFileSync(join(env.root, name), 'utf8'));
  const whole = await file('entier.json', {});
  const hidden = await file('anonyme.json', { privacy: { anonymizeOthers: true } });
  for (const said of ['zébulon', 'Marie Ville', 'Quintrec', 'zebulon@exemple.test']) {
    expect(whole, said).toContain(said);
    expect(hidden, said).not.toContain(said);
  }
}, 60_000);

it('sans invité ni programme, ou dans une méthode sans ce réglage, l’export le dit', async () => {
  await open(latest('pret.evenement'));
  const ask = (more: object = {}) => app.call('documents.exportRegister', { projectId, register: 'guests', today: TODAY, format: 'xlsx', targetPath: join(env.root, 'x.xlsx'), ...more });
  await expect(ask()).rejects.toThrow('Cette liste est vide : rien à exporter.');
  await expect(ask({ arrivals: true })).rejects.toThrow('Cette liste est vide : rien à exporter.');
  projectId = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
  await expect(ask()).rejects.toThrow('ne règle pas');
});

it.each(['pret.deploiement', 'pret.accompagnement'])('%s : l’adresse entre avec l’inscription, la convocation s’y note', async (key) => {
  const def = latest(key);
  await open(def);
  const config = resolveTrainingConfig(def).config!;
  const course = await make('formation', 'Prise en main');
  const session = await make('session_formation', 'Groupe 1', { formation: course.id, date_session: '2027-01-15', horaires: '9 h – 12 h' });
  const call: TrainingCall = (method, params) => app.call(method, params);
  const overview = async () => trainingOverview(def, config, await items(), TODAY);
  const read = peopleFrom('Alix Martin <alix@exemple.test>\nBo Lambert');
  const plan = { ...planRegistrations(await overview(), course.id, session.id, read.names), emails: read.emails };
  await enroll(call, config, await items(), plan, course, session.id, projectId);
  const rows = (await overview()).courses[0]!.sessions[0]!.registrations;
  expect(rows.map((r) => [r.person, r.email])).toEqual([['Alix Martin', 'alix@exemple.test'], ['Bo Lambert', null]]);
  const item = await app.call('items.get', { id: rows[1]!.id });
  await app.call('items.update', { id: item.id, rev: item.rev, fields: calledFields(config, TODAY, 'bo@exemple.test')! });
  expect((await overview()).courses[0]!.sessions[0]!.registrations[1]).toMatchObject({ email: 'bo@exemple.test', calledOn: TODAY });
});
