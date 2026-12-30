/** D-1130 et D-1131 dans le vrai espace : page à emporter, notes rapportées du téléphone, import repris sans doublon, page de la journée. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { fileLinkName, fileLinks } from '../../src/core/domain/link-fields';
import { simpleMethod_1_17_0 } from '../../src/core/methods/builtin/simple-1.17.0';
import { parseFieldNotes, readGrid, withRecommendedVisits, writeGrid } from '../../src/core/visits';
import { testEnv, type TestEnv } from '../helpers/backend';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]).toString('base64');
const mark = (n: number) => n.toString(16).padStart(32, '0');
const photo = (n: number, data = JPEG) => ({ id: `${mark(n).slice(16)}${mark(0).slice(16)}`, data });
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let visit: Item;
let n = 0;
const def = withRecommendedVisits({ ...simpleMethod_1_17_0, key: 'test.visites', name: 'Méthode avec visites', version: '1.0.0' });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Visites' });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Alpha <b>', methodKey: 'test.visites' })).id;
  visit = await make('visite', 'Visite du hall', { date_visite: '2026-12-15', lieu: 'Hall', constats: writeGrid('Temps sec.', [{ text: 'Issue dégagée', state: 'todo' }, { text: 'Éclairage', state: 'ok' }]) });
});
afterEach(() => env.cleanup());

const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
const get = (id: string) => app.call('items.get', { id });
const reserves = async () => (await app.call('items.list', { projectId, typeKeys: ['reserve'] } as never)) as Item[];
const notes = (over: Record<string, unknown> = {}) => ({
  format: 'project-os/notes-de-visite',
  version: 1,
  projectId,
  visitId: visit.id,
  notesId: mark(1),
  title: '',
  date: null,
  notes: 'Porte rayée.',
  points: [{ text: 'Issue dégagée', state: 'ko' }],
  reserves: [{ id: mark(2), title: 'Joint à refaire', place: 'Hall', company: 'Société Exemple', photos: [photo(3), photo(4)] }],
  photos: [photo(5)],
  ...over,
});
const put = (content: unknown) => {
  const path = join(env.root, `notes-${++n}.posvisite`);
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
  return path;
};
const bring = async (content: unknown, skip: string[] = []) => {
  const filePath = put(content);
  const { digest } = await app.call('visits.readNotes', { projectId, filePath });
  return app.call('visits.importNotes', { projectId, filePath, digest, skip });
};

describe('page à emporter', () => {
  it('porte la visite, ses points et ce qui reste à lever, sans rien laisser passer d’actif', async () => {
    await make('reserve', '</script><img src=x onerror=alert(1)>', { entreprise: 'Société Exemple' });
    const { path } = await app.call('visits.exportSheet', { projectId, visitId: visit.id, withOpen: true, targetPath: join(env.root, 'v.html') });
    const html = readFileSync(path, 'utf8');
    expect(html).toContain('data-point="Issue dégagée"');
    expect(html).toContain('<option value="Société Exemple">');
    expect(html).toContain('&lt;/script&gt;&lt;img');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('Alpha <b>');
    expect(html).toMatch(/default-src 'none'; img-src blob: data:; script-src 'sha256-/);
    const bare = await app.call('visits.exportSheet', { projectId, visitId: null, withOpen: false, targetPath: join(env.root, 'n.html') });
    expect(readFileSync(bare.path, 'utf8')).not.toContain('alert(1)');
    await expect(app.call('visits.exportSheet', { projectId, visitId: (await reserves())[0]!.id, withOpen: false, targetPath: join(env.root, 'x.html') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('retour des notes', () => {
  it('se relit sans rien écrire, puis entre dans la visite avec ses photos', async () => {
    const filePath = put(notes());
    const before = (await get(visit.id)).rev;
    const plan = await app.call('visits.readNotes', { projectId, filePath });
    expect(plan).toMatchObject({ visit: { id: visit.id, ref: visit.ref }, points: [{ text: 'Issue dégagée', from: 'todo', to: 'ko' }], notes: 'Porte rayée.', visitPhotos: 1, problems: [], reserves: [{ photos: 2, unmatched: [], known: null }] });
    expect((await get(visit.id)).rev).toBe(before);
    expect(await reserves()).toHaveLength(0);

    const done = await app.call('visits.importNotes', { projectId, filePath, digest: plan.digest, skip: [] });
    expect(done).toMatchObject({ visit: { id: visit.id, created: false }, photos: 3, failed: [] });
    const [reserve] = await reserves();
    expect(reserve!.fields).toMatchObject({ visite: visit.id, lieu: 'Hall', entreprise: 'Société Exemple' });
    expect(fileLinks(reserve!.fields.photos).map(fileLinkName)).toHaveLength(2);
    const seen = await get(visit.id);
    const constats = String(seen.fields.constats);
    expect(constats).toContain('Temps sec.');
    expect(constats).toContain('Porte rayée.');
    expect(readGrid(constats).points).toEqual([{ text: 'Issue dégagée', state: 'ko' }, { text: 'Éclairage', state: 'ok' }]);
    expect(fileLinks(seen.fields.photos)).toHaveLength(1);
    expect(readdirSync(tmpdir()).filter((f) => f.startsWith(`pos-visite-p${process.pid}-`))).toEqual([]);
  });

  it('la même réserve notée par un second téléphone se signale, sans être bloquée (D-1408)', async () => {
    await bring(notes());
    const [first] = await reserves();
    const second = (title: string, place: string) => notes({ notesId: mark(21), notes: '', points: [], photos: [], reserves: [{ id: mark(22), title, place, company: '', photos: [] }] });
    const read = async (content: unknown) => (await app.call('visits.readNotes', { projectId, filePath: put(content) })).reserves[0]!.twin;
    expect(await read(second('Joints à refaire', 'hall'))).toEqual({ ref: first!.ref, title: 'Joint à refaire' });
    expect(await read(second('Joint à refaire', ''))).toEqual({ ref: first!.ref, title: 'Joint à refaire' });
    expect(await read(second('Joint à refaire', 'Cuisine'))).toBeNull();
    expect(await read(second('Plinthe manquante', 'Hall'))).toBeNull();
    // Le même fichier relu ne se compare pas à ce qu'il a déjà créé.
    expect(await read(notes())).toBeNull();
    expect(await bring(second('Joint à refaire', 'Hall'))).toMatchObject({ reserves: [expect.any(String)] });
    expect(await reserves()).toHaveLength(2);
  });

  it('importé deux fois, ou complété sur place, n’ajoute que ce qui manque', async () => {
    await bring(notes());
    const again = await bring(notes());
    expect(again).toMatchObject({ reserves: [], photos: 0, failed: [] });
    expect(await reserves()).toHaveLength(1);
    const constats = (await get(visit.id)).fields.constats;
    const more = notes();
    more.reserves[0]!.photos.push(photo(9));
    more.reserves.push({ id: mark(7), title: 'Plinthe manquante', place: '', company: '', photos: [] });
    expect(await bring(more)).toMatchObject({ reserves: [expect.any(String)], photos: 1 });
    expect(await reserves()).toHaveLength(2);
    expect((await get(visit.id)).fields.constats).toBe(constats);
    expect((await app.call('cardfile.list', { itemId: (await reserves()).find((r) => r.title === 'Joint à refaire')!.id })).files).toHaveLength(3);
  });

  it('une réserve supprimée ici ne revient pas, une réserve écartée peut revenir', async () => {
    await bring(notes());
    const [reserve] = await reserves();
    await app.call('items.delete', { id: reserve!.id, rev: reserve!.rev });
    const plan = await app.call('visits.readNotes', { projectId, filePath: put(notes()) });
    expect(plan.reserves[0]!.known).toMatchObject({ gone: true });
    expect(await bring(notes())).toMatchObject({ reserves: [], failed: [] });
    const other = notes({ notesId: mark(20), reserves: [{ id: mark(21), title: 'À voir', place: '', company: '', photos: [] }] });
    expect(await bring(other, [mark(21)])).toMatchObject({ reserves: [] });
    expect(await bring(other)).toMatchObject({ reserves: [expect.any(String)] });
  });

  it('un second import ne défait pas une correction faite dans le projet', async () => {
    await bring(notes());
    const seen = await get(visit.id);
    const fixed = String(seen.fields.constats).replace('Porte rayée.', 'Porte très rayée.').replace('Non conforme : Issue dégagée', 'Conforme : Issue dégagée');
    await app.call('items.update', { id: visit.id, rev: seen.rev, fields: { constats: fixed, photos: null } });
    expect(await bring(notes())).toMatchObject({ reserves: [], photos: 0, failed: [] });
    const after = await get(visit.id);
    expect(after.fields.constats).toBe(fixed);
    expect(fileLinks(after.fields.photos)).toHaveLength(0);
    // Remis à son premier état sur le téléphone après l'import, un point suit.
    await bring(notes({ points: [{ text: 'Issue dégagée', state: 'todo' }] }));
    expect(readGrid(String((await get(visit.id)).fields.constats)).points[0]).toEqual({ text: 'Issue dégagée', state: 'todo' });
  });

  it('garde chaque ligne du téléphone, même déjà écrite par quelqu’un d’autre', async () => {
    const own = 'Salle 1\nTemps sec.\n\nSalle 2\nTemps sec.';
    await bring(notes({ notes: own, points: [] }));
    expect(String((await get(visit.id)).fields.constats)).toContain(own);
    await bring(notes({ notes: `${own}\nTemps sec.\nFuite`, points: [] }));
    expect(String((await get(visit.id)).fields.constats)).toContain(`${own}\n\nTemps sec.\nFuite`);
  });

  it('deux points du même texte gardent chacun leur état (D-1257)', async () => {
    const twice = await make('visite', 'Deux étages', { date_visite: '2026-12-15', constats: writeGrid('', [{ text: 'Éclairage', state: 'todo' }, { text: 'Éclairage', state: 'todo' }, { text: 'Issue', state: 'todo' }]) });
    const { path } = await app.call('visits.exportSheet', { projectId, visitId: twice.id, withOpen: false, targetPath: join(env.root, 'd.html') });
    expect([...readFileSync(path, 'utf8').matchAll(/data-point="([^"]*)"/g)].map((m) => m[1])).toEqual(['Éclairage', 'Éclairage (2)', 'Issue']);
    const back = notes({ visitId: twice.id, notes: '', reserves: [], photos: [], points: [{ text: 'Éclairage (2)', state: 'ko' }] });
    expect((await app.call('visits.readNotes', { projectId, filePath: put(back) })).points).toEqual([{ text: 'Éclairage (2)', from: 'todo', to: 'ko' }]);
    await bring(back);
    const grid = async () => readGrid(String((await get(twice.id)).fields.constats)).points;
    expect(await grid()).toEqual([{ text: 'Éclairage', state: 'todo' }, { text: 'Éclairage', state: 'ko' }, { text: 'Issue', state: 'todo' }]);
    await bring({ ...back, points: [{ text: 'Éclairage', state: 'ok' }, { text: 'Éclairage (2)', state: 'ko' }] });
    expect((await grid()).map((p) => p.state)).toEqual(['ok', 'ko', 'todo']);
  });

  it('dit une réserve corrigée sur le téléphone après son import', async () => {
    await bring(notes());
    const later = notes();
    later.reserves[0]!.title = 'Joint et seuil à refaire';
    const plan = await app.call('visits.readNotes', { projectId, filePath: put(later) });
    expect(plan.reserves[0]!.known).toMatchObject({ changed: true });
    expect((await app.call('visits.readNotes', { projectId, filePath: put(notes()) })).reserves[0]!.known).toMatchObject({ changed: false });
    later.reserves.push({ id: mark(7), title: 'Plinthe', place: '', company: '', photos: [] });
    expect(await bring(later)).toMatchObject({ reserves: [expect.any(String)], changed: [expect.stringContaining('Joint et seuil à refaire')] });
  });

  it('crée la visite commencée sur le téléphone, une seule fois', async () => {
    const own = notes({ visitId: null, title: 'Visite surprise', date: '2026-12-20', points: [] });
    const done = await bring(own);
    expect(done.visit.created).toBe(true);
    const made = await get(done.visit.id);
    expect(made).toMatchObject({ title: 'Visite surprise', typeKey: 'visite', fields: { date_visite: '2026-12-20', constats: 'Porte rayée.' } });
    expect((await reserves())[0]!.fields.visite).toBe(made.id);
    expect(await bring(own)).toMatchObject({ visit: { id: made.id, created: false }, reserves: [], photos: 0 });
    const renamed = await app.call('visits.readNotes', { projectId, filePath: put({ ...own, title: 'Une autre' }) });
    expect(renamed.renamed).toBe('Une autre, 20/12/2026');
    // Deuxième page ouverte sur la même nouvelle visite : même repère, autres notes (D-1257). Une seule visite, rien en double.
    const twin = { ...own, title: '', notes: 'Sol propre.', photos: [], reserves: [{ id: mark(12), title: 'Vitre fêlée', place: '', company: '', photos: [] }] };
    expect((await app.call('visits.readNotes', { projectId, filePath: put(twin) })).renamed).toBeNull();
    expect((await app.call('visits.readNotes', { projectId, filePath: put({ ...twin, date: '2026-12-21' }) })).renamed).toBe('21/12/2026');
    const other = await bring(twin);
    expect(other).toMatchObject({ visit: { id: made.id, created: false }, reserves: [expect.any(String)] });
    expect(await reserves()).toHaveLength(2);
    expect((await get(made.id)).fields.constats).toContain('Porte rayée.');
    expect((await get(made.id)).fields.constats).toContain('Sol propre.');
  });

  it('nomme une photo illisible et garde le reste', async () => {
    const done = await bring(notes({ photos: [photo(5, Buffer.from('<script>alert(1)</script>').toString('base64'))] }));
    expect(done.photos).toBe(2);
    expect(done.failed).toEqual([expect.stringContaining('ce n’est pas une photo')]);
  });

  it('refuse un fichier d’ailleurs, abîmé, changé, ou un projet clôturé', async () => {
    const other = (await app.call('projects.create', { name: 'Beta', methodKey: 'test.visites' })).id;
    const filePath = put(notes());
    await expect(app.call('visits.readNotes', { projectId: other, filePath })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('autre projet') });
    for (const bad of ['{', '[]', notes({ version: 2 }), notes({ extra: 1 }), notes({ visitId: '../x' }), notes({ photos: [photo(3)] }), notes({ photos: [{ id: mark(9), data: 'pas du base64 !' }] }), notes({ date: '2026-02-31' })]) {
      await expect(app.call('visits.readNotes', { projectId, filePath: put(bad) })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    const { digest } = await app.call('visits.readNotes', { projectId, filePath });
    writeFileSync(filePath, JSON.stringify(notes({ notes: 'Autre' })));
    await expect(app.call('visits.importNotes', { projectId, filePath, digest, skip: [] })).rejects.toMatchObject({ code: 'CONFLICT' });
    const { digest: now } = await app.call('visits.readNotes', { projectId, filePath });
    await app.call('projects.close', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, kind: 'approved', comment: 'Bilan' });
    await expect(app.call('visits.importNotes', { projectId, filePath, digest: now, skip: [] })).rejects.toMatchObject({ code: expect.any(String) });
    expect(await reserves()).toHaveLength(0);
  });

  it('une visite supprimée arrête l’import, avec la raison', async () => {
    const filePath = put(notes());
    await app.call('items.delete', { id: visit.id, rev: visit.rev });
    const plan = await app.call('visits.readNotes', { projectId, filePath });
    expect(plan.problems).toEqual([expect.stringContaining('corbeille')]);
    await expect(app.call('visits.importNotes', { projectId, filePath, digest: plan.digest, skip: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('retire les signes invisibles et refuse une clé piégée', () => {
    const read = parseFieldNotes(JSON.stringify(notes({ notes: 'a\u202eb\u200ec' })));
    expect(read?.notes).toBe('abc');
    expect(parseFieldNotes(JSON.stringify(notes()).replace('"version":1', '"version":1,"__proto__":{"x":1}'))).toBeNull();
  });
});

describe('ma journée à emporter', () => {
  const line = { title: 'Appeler <i>', ref: null, notes: '30 min', late: true };
  const page = { today: '2026-12-29', days: [{ date: '2026-12-29', off: false, meetings: [{ title: 'Comité', ref: 'RE-1', hours: '14 h 00 – 15 h 00', place: 'Horizon', project: 'Alpha', link: 'https://exemple.test/a?b=1&c="2"', agenda: ['Budget'] }], tasks: [line] }], late: [], left: 0 };
  it('écrit une page sans script, textes échappés', async () => {
    const { path } = await app.call('myday.exportPage', { page, targetPath: join(env.root, 'jour') });
    expect(path).toMatch(/jour\.html$/);
    const html = readFileSync(path, 'utf8');
    expect(html).toContain('Mardi 29 décembre');
    expect(html).toContain('Appeler &lt;i&gt;');
    expect(html).toContain('En retard');
    expect(html).not.toContain('<script');
    expect(html).toContain('Rejoindre à distance');
  });
  it('refuse une adresse qui n’est pas https', async () => {
    const bad = structuredClone(page);
    bad.days[0]!.meetings[0]!.link = 'javascript:alert(1)';
    await expect(app.call('myday.exportPage', { page: bad, targetPath: join(env.root, 'x.html') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
