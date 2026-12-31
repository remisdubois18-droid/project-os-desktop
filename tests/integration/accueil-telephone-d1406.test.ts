/** D-1406 dans le vrai espace : la page d'accueil écrite, les arrivées rapportées, relues, importées une seule fois. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { GUEST_TITLE } from '../../src/core/guests';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

const mark = (n: number) => n.toString(16).padStart(32, '0');
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let alix: Item;
let bo: Item;
let n = 0;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition;
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Fête <b>', methodKey: def.key })).id;
  alix = await make({ nom: 'Alix <script>', organisation: 'Atelier', courriel: 'alix@exemple.test', accompagnants: 3 });
  bo = await make({ nom: 'Bo Lambert' });
});
afterEach(() => env.cleanup());

const make = (fields: Record<string, unknown>) => app.call('items.create', { projectId, typeKey: 'invite', title: GUEST_TITLE, fields } as never) as Promise<Item>;
const get = (id: string) => app.call('items.get', { id });
const guests = () => app.call('items.list', { projectId, typeKeys: ['invite'] } as never) as Promise<Item[]>;
const put = (over: object) => {
  const path = join(env.root, `accueil-${++n}.posaccueil`);
  writeFileSync(path, JSON.stringify({ format: 'project-os/accueil', version: 1, projectId, arrived: [], added: [], ...over }));
  return path;
};
const bring = async (filePath: string, more: { companions?: boolean; skip?: string[] } = {}) => {
  const { digest } = await app.call('guests.readArrivals', { projectId, filePath });
  return app.call('guests.importArrivals', { projectId, filePath, digest, companions: true, skip: [], ...more });
};

it('la page porte les noms, jamais une adresse, et rien d’actif venu du projet', async () => {
  const out = await app.call('guests.exportDoor', { projectId, targetPath: join(env.root, 'accueil.html') });
  expect(out).toMatchObject({ guests: 2, left: 0 });
  const html = readFileSync(out.path, 'utf8');
  expect(html).toContain('Alix &lt;script&gt;');
  expect(html).toContain('Fête &lt;b&gt;');
  expect(html).not.toContain('exemple.test');
  expect(html.toLowerCase().split('<script')).toHaveLength(2);
  expect(html).toContain("default-src 'none'; script-src 'sha256-");
});

it('arrivées et accompagnants notés, personne ajoutée ; le même fichier repris ne change plus rien', async () => {
  const filePath = put({ arrived: [{ id: alix.id, companions: 2 }], added: [{ id: mark(1), name: 'Eli Roux', organisation: 'Asso', companions: 1 }] });
  const plan = await app.call('guests.readArrivals', { projectId, filePath });
  expect(plan.arrived).toEqual([{ guestId: alix.id, name: 'Alix <script>', organisation: 'Atelier', already: false, companions: 2, was: 3, by: [] }]);
  const done = await app.call('guests.importArrivals', { projectId, filePath, digest: plan.digest, companions: true, skip: [] });
  expect(done).toMatchObject({ arrived: 1, corrected: 1 });
  expect(done.added).toHaveLength(1);
  expect((await get(alix.id)).fields).toMatchObject({ arrivee: true, accompagnants: 2 });
  const eli = (await guests()).find((i) => i.fields.nom === 'Eli Roux')!;
  expect(eli).toMatchObject({ title: GUEST_TITLE, fields: { organisation: 'Asso', accompagnants: 1, arrivee: true } });

  expect(await bring(filePath)).toEqual({ arrived: 0, corrected: 0, added: [] });
  // Supprimée ensuite, elle ne revient pas avec le même fichier.
  await app.call('items.delete', { id: eli.id, rev: eli.rev } as never);
  expect(await bring(filePath)).toEqual({ arrived: 0, corrected: 0, added: [] });
  expect(await guests()).toHaveLength(2);

  // Le Journal dit la personne ajoutée au téléphone, sans son nom.
  const events = (await app.call('history.list', { projectId } as never)) as unknown as { action: string; data: unknown }[];
  const said = events.filter((e) => e.action === 'guests.arrival_noted');
  expect(said).toHaveLength(1);
  expect(JSON.stringify(said)).not.toContain('Eli');
});

it('deux téléphones, l’un après l’autre : le nombre que le second n’a pas changé n’efface pas celui du premier', async () => {
  await bring(put({ arrived: [{ id: alix.id, companions: 5 }] }));
  expect(await bring(put({ arrived: [{ id: alix.id }, { id: bo.id }] }))).toEqual({ arrived: 1, corrected: 0, added: [] });
  expect((await get(alix.id)).fields).toMatchObject({ arrivee: true, accompagnants: 5 });
  expect((await get(bo.id)).fields).toMatchObject({ arrivee: true });
});

it('un homonyme ajouté à la porte ne remplace pas l’invité déjà arrivé ; le même fichier, repris, ne le redemande pas', async () => {
  // Reconnu dans la liste une première fois : son arrivée est notée, puis le même fichier ne change plus rien.
  const first = put({ added: [{ id: mark(1), name: 'Bo Lambert', organisation: '', companions: 2 }] });
  expect(await bring(first)).toEqual({ arrived: 1, corrected: 1, added: [] });
  expect(await app.call('guests.readArrivals', { projectId, filePath: first })).toMatchObject({ arrived: [], added: [], known: 1 });

  const second = put({ added: [{ id: mark(2), name: 'Bo Lambert', organisation: '', companions: 0 }] });
  expect(await app.call('guests.readArrivals', { projectId, filePath: second })).toMatchObject({ arrived: [], added: [{ id: mark(2), twin: true }] });
  expect((await bring(second)).added).toHaveLength(1);
  expect((await get(bo.id)).fields).toMatchObject({ arrivee: true, accompagnants: 2 });
  expect(await guests()).toHaveLength(3);
});

it('sans corriger les accompagnants, sans une personne décochée', async () => {
  const filePath = put({ arrived: [{ id: alix.id, companions: 0 }, { id: bo.id, companions: 0 }], added: [{ id: mark(2), name: 'Eli', organisation: '', companions: 0 }] });
  expect(await bring(filePath, { companions: false, skip: [mark(2)] })).toEqual({ arrived: 2, corrected: 0, added: [] });
  expect((await get(alix.id)).fields).toMatchObject({ arrivee: true, accompagnants: 3 });
  expect(await guests()).toHaveLength(2);
});

it('refusés : un autre fichier, un autre projet, un fichier changé entre-temps', async () => {
  const bad = join(env.root, 'x.posaccueil');
  writeFileSync(bad, '{"format":"project-os/notes-de-visite"}');
  await expect(app.call('guests.readArrivals', { projectId, filePath: bad })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('fichier d’accueil') });
  await expect(app.call('guests.readArrivals', { projectId, filePath: put({ projectId: alix.id }) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('autre projet') });
  const filePath = put({ arrived: [{ id: alix.id, companions: 0 }] });
  const { digest } = await app.call('guests.readArrivals', { projectId, filePath });
  writeFileSync(filePath, readFileSync(put({ arrived: [{ id: bo.id, companions: 0 }] })));
  await expect(app.call('guests.importArrivals', { projectId, filePath, digest, companions: true, skip: [] })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect((await get(bo.id)).fields.arrivee ?? null).toBeNull();
});

it('un nombre d’accompagnants que la méthode refuse n’écrit rien du tout', async () => {
  const def = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition;
  const short = { ...def, key: 'test.court', version: '1.0.0', objectTypes: def.objectTypes.map((t) => (t.key === 'invite' ? { ...t, fields: t.fields.map((f) => (f.key === 'accompagnants' ? { ...f, max: 5 } : f)) } : t)) };
  await app.call('methods.importDefinition', { definition: short } as never);
  projectId = (await app.call('projects.create', { name: 'Petit', methodKey: 'test.court' })).id;
  const [one, two] = [await make({ nom: 'Un' }), await make({ nom: 'Deux' })];
  await expect(bring(put({ arrived: [{ id: one.id, companions: 0 }, { id: two.id, companions: 9 }] }))).rejects.toMatchObject({ code: 'VALIDATION' });
  expect((await get(one.id)).fields.arrivee ?? null).toBeNull();
});
