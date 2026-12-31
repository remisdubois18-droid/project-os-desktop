/** D-1560 et D-1561 dans le vrai espace : page du journal à emporter, journées rapportées du téléphone, retour complété sans doublon ni écrasement. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { fileLinks } from '../../src/core/domain/link-fields';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { simpleMethod } from '../../src/core/methods/builtin';
import { parseSiteNotes, siteDayTitle, withRecommendedSitelog } from '../../src/core/sitelog';
import { testEnv, type TestEnv } from '../helpers/backend';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]).toString('base64');
const mark = (n: number) => n.toString(16).padStart(32, '0');
const photo = (n: number, data = JPEG) => ({ id: `${mark(n).slice(16)}${mark(0).slice(16)}`, data });
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let n = 0;
const def = withRecommendedSitelog({ ...simpleMethod, key: 'test.journal', name: 'Méthode avec journal', version: '1.0.0' });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Alpha <b>', methodKey: 'test.journal' })).id;
});
afterEach(() => env.cleanup());

const day = (over: Record<string, unknown> = {}) => ({
  id: mark(1),
  date: '2026-12-15',
  morning: 'Pluie',
  afternoon: '',
  low: '-2',
  high: '4,5',
  lost: '',
  crew: [{ company: 'Maçonnerie', people: '4' }],
  work: 'Coulage de la dalle',
  deliveries: 'Sable\nCiment',
  incidents: '',
  photos: [photo(3), photo(4)],
  ...over,
});
const notes = (...days: ReturnType<typeof day>[]) => ({ format: 'project-os/journal-de-chantier', version: 1, projectId, notesId: mark(99), days });
const put = (content: unknown) => {
  const path = join(env.root, `notes-${++n}.posjournal`);
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content));
  return path;
};
const read = (content: unknown) => app.call('sitelog.readNotes', { projectId, filePath: put(content) });
const bring = async (content: unknown, skip: string[] = []) => {
  const filePath = put(content);
  const { digest } = await app.call('sitelog.readNotes', { projectId, filePath });
  return app.call('sitelog.importNotes', { projectId, filePath, digest, skip });
};
const days = async () => (await app.call('items.list', { projectId, typeKeys: ['journee_chantier'] } as never)) as Item[];
const only = async () => {
  const all = await days();
  expect(all).toHaveLength(1);
  return all[0]!;
};
const write = (jour: string, fields: Record<string, unknown>) => app.call('items.create', { projectId, typeKey: 'journee_chantier', title: siteDayTitle(jour), fields: { jour, ...fields } } as never) as Promise<Item>;
const change = async (fields: Record<string, unknown>) => {
  const it = await only();
  await app.call('items.update', { id: it.id, rev: it.rev, fields } as never);
};

describe('page à emporter', () => {
  it('demande ce que la méthode suit, propose les entreprises, et ne laisse rien passer d’actif', async () => {
    await write('2026-12-14', { effectifs: '</script><img src=x onerror=alert(1)> : 2', travaux: 'Travail confidentiel' });
    const { path } = await app.call('sitelog.exportSheet', { projectId, targetPath: join(env.root, 'j.html') });
    const html = readFileSync(path, 'utf8');
    for (const name of ['date', 'morning', 'low', 'work', 'incidents']) expect(html).toContain(`data-name="${name}"`);
    expect(html).toContain('<option>Pluie</option>');
    expect(html).toContain('&lt;/script&gt;&lt;img');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('Alpha <b>');
    expect(html).not.toContain('Travail confidentiel');
    expect(html).toMatch(/default-src 'none'; img-src blob: data:; script-src 'sha256-/);
  });
  it('se refuse si la méthode exige ce que la page ne demande pas, ou n’a pas de journal', async () => {
    const strict = structuredClone(def) as MethodDefinition;
    strict.key = 'test.exigeante';
    strict.objectTypes.find((t) => t.key === 'journee_chantier')!.fields.push({ key: 'visa', label: 'Visa', type: 'text', required: true });
    await app.call('methods.importDefinition', { definition: strict });
    const other = (await app.call('projects.create', { name: 'Strict', methodKey: 'test.exigeante' })).id;
    await expect(app.call('sitelog.exportSheet', { projectId: other, targetPath: join(env.root, 'x.html') })).rejects.toThrow('« Visa » est obligatoire');
    const plain = (await app.call('projects.create', { name: 'Sans', methodKey: 'builtin.simple' })).id;
    await expect(app.call('sitelog.exportSheet', { projectId: plain, targetPath: join(env.root, 'y.html') })).rejects.toThrow('n’est pas réglé');
  });
});

describe('retour du journal', () => {
  it('se relit sans rien écrire, puis crée les journées avec leurs photos', async () => {
    const file = notes(day(), day({ id: mark(2), date: '2026-12-16', photos: [], crew: [], work: 'Séchage' }));
    const plan = await read(file);
    expect(plan.problems).toEqual([]);
    expect(plan.days[0]).toMatchObject({ itemId: null, photos: 2, toReport: [], problems: [] });
    expect(plan.days[0]!.adds).toContainEqual({ label: 'Température la plus haute (°C)', text: '4,5' });
    expect(await days()).toHaveLength(0);
    expect(await bring(file)).toEqual({ created: ['2026-12-15', '2026-12-16'], completed: [], toReport: [], photos: 2, failed: [] });
    const first = (await days()).find((d) => d.fields.jour === '2026-12-15')!;
    expect(first).toMatchObject({ title: 'Journal du 15/12/2026', fields: { meteo_matin: 'pluie', temperature_basse: -2, temperature_haute: 4.5, effectifs: 'Maçonnerie : 4', travaux: 'Coulage de la dalle', livraisons: 'Sable\nCiment' } });
    expect(first.fields).not.toHaveProperty('incidents');
    expect(fileLinks(first.fields.photos)).toHaveLength(2);
  });

  it('le lendemain, le même fichier complété n’ajoute que ce qui est nouveau', async () => {
    await bring(notes(day()));
    const rev = (await only()).rev;
    expect(await bring(notes(day()))).toEqual({ created: [], completed: [], toReport: [], photos: 0, failed: [] });
    expect((await only()).rev).toBe(rev);
    const more = notes(day({ photos: [photo(3), photo(4), photo(5)] }), day({ id: mark(2), date: '2026-12-16', photos: [] }));
    expect(await bring(more)).toMatchObject({ created: ['2026-12-16'], completed: ['2026-12-15'], photos: 1 });
    expect(await days()).toHaveLength(2);
  });

  it('complète une journée déjà notée sur l’ordinateur, sans rien écraser', async () => {
    await write('2026-12-15', { meteo_matin: 'nuages', effectifs: 'maçonnerie : 3\nÉlectricité : 1\nUn stagiaire', travaux: 'Coffrage', livraisons: 'Sable' });
    const done = await bring(notes(day({ crew: [{ company: 'Maçonnerie', people: '4' }, { company: 'Peinture', people: '2' }] })));
    expect(done).toMatchObject({ created: [], completed: ['2026-12-15'], photos: 2 });
    expect(done.toReport).toEqual([expect.stringContaining('Météo du matin : Pluie sur le téléphone, Nuages dans le projet.'), expect.stringContaining('Effectifs : Maçonnerie : 4 sur le téléphone, 3 dans le projet.')]);
    const it = await only();
    expect(it.fields).toMatchObject({ meteo_matin: 'nuages', temperature_basse: -2, effectifs: 'maçonnerie : 3\nÉlectricité : 1\nPeinture : 2\nUn stagiaire', travaux: 'Coffrage\nCoulage de la dalle', livraisons: 'Sable\nCiment' });
    // Ce qui reste à reporter se redit tant que les deux diffèrent, puis se tait.
    const same = notes(day({ crew: [{ company: 'Maçonnerie', people: '4' }, { company: 'Peinture', people: '2' }] }));
    expect((await read(same)).days[0]).toMatchObject({ fields: {}, toReport: [expect.any(String), expect.any(String)] });
    await change({ meteo_matin: 'pluie', effectifs: 'Maçonnerie : 4\nPeinture : 2' });
    expect((await read(same)).days[0]).toMatchObject({ fields: {}, toReport: [] });
  });

  it('une correction faite sur le téléphone remplace ce que lui seul avait écrit', async () => {
    await bring(notes(day({ photos: [] })));
    const fixed = day({ photos: [], morning: 'Neige', crew: [{ company: 'Maçonnerie', people: '5' }], work: 'Coulage de la dalle nord' });
    expect(await bring(notes(fixed))).toMatchObject({ completed: ['2026-12-15'], toReport: [expect.stringContaining("« Coulage de la dalle » n’est pas dans ces notes")] });
    expect((await only()).fields).toMatchObject({ meteo_matin: 'neige', effectifs: 'Maçonnerie : 5', travaux: 'Coulage de la dalle\nCoulage de la dalle nord' });
  });

  it('deux fichiers des mêmes notes se réunissent ; ce qui manque au second est dit, jamais retiré', async () => {
    const [une, autre] = [day({ photos: [], work: 'A\nB', crew: [{ company: 'X', people: '4' }, { company: 'Y', people: '2' }] }), day({ photos: [], work: 'A\nC', crew: [{ company: 'X', people: '5' }] })];
    await bring(notes(une));
    const plan = (await read(notes(autre))).days[0]!;
    expect(plan.adds).toEqual([{ label: 'Effectifs', text: 'X : 5 (remplace 4)' }, { label: 'Travaux du jour', text: 'C' }]);
    expect(plan.toReport).toEqual([expect.stringContaining('Y : 2 n’est pas dans ces notes'), expect.stringContaining('« B » n’est pas dans ces notes')]);
    await bring(notes(autre));
    expect((await only()).fields).toMatchObject({ travaux: 'A\nB\nC', effectifs: 'X : 5\nY : 2' });
    // Dit une fois : la page de tous les jours ne le répète pas.
    expect((await read(notes(autre))).days[0]).toMatchObject({ fields: {}, toReport: [] });
  });

  it('ce qu’une personne avait saisi pareil reste à elle : une correction du téléphone ne le remplace pas', async () => {
    await write('2026-12-15', { meteo_matin: 'pluie', travaux: 'Bureau', effectifs: 'X : 4' });
    const base = { photos: [], low: '', high: '', deliveries: '' };
    expect(await bring(notes(day({ ...base, work: 'Bureau', crew: [{ company: 'X', people: '4' }] })))).toMatchObject({ completed: [] });
    const done = await bring(notes(day({ ...base, morning: 'Neige', work: 'Tel', crew: [{ company: 'X', people: '9' }] })));
    expect(done.toReport).toHaveLength(2);
    expect((await only()).fields).toMatchObject({ meteo_matin: 'pluie', travaux: 'Bureau\nTel', effectifs: 'X : 4' });
  });

  it('un champ vidé dans le projet ne reçoit que les lignes nouvelles', async () => {
    await bring(notes(day({ photos: [], work: 'A\nB' })));
    await change({ travaux: null, effectifs: null });
    await bring(notes(day({ photos: [], work: 'A\nB\nC', crew: [{ company: 'Maçonnerie', people: '4' }, { company: 'Peinture', people: '1' }] })));
    expect((await only()).fields).toMatchObject({ travaux: 'C', effectifs: 'Peinture : 1' });
  });

  it('décocher une journée ne change pas où va une autre', async () => {
    await bring(notes(day({ photos: [], work: 'A' })));
    const moved = day({ photos: [], date: '2026-12-14', work: 'A\nB' });
    const other = day({ id: mark(2), photos: [], work: 'Quinze' });
    expect((await read(notes(moved, other))).days[1]).toMatchObject({ itemId: null });
    expect(await bring(notes(moved, other), [mark(1)])).toMatchObject({ created: ['2026-12-15'], completed: [] });
    expect((await days()).map((d) => d.fields.travaux).sort()).toEqual(['A', 'Quinze']);
  });

  it('une correction ou un retrait fait dans le projet n’est pas défait', async () => {
    await bring(notes(day({ photos: [] })));
    await change({ meteo_matin: 'gel', effectifs: 'Maçonnerie : 6', livraisons: 'Ciment', travaux: null });
    expect(await bring(notes(day({ photos: [] })))).toMatchObject({ completed: [], toReport: [] });
    // Une ligne de plus sur le téléphone : elle seule entre ; la livraison retirée ici ne revient pas.
    await bring(notes(day({ photos: [], deliveries: 'Sable\nCiment\nBois', crew: [{ company: 'Maçonnerie', people: '4' }, { company: 'Peinture', people: '1' }] })));
    expect((await only()).fields).toMatchObject({ meteo_matin: 'gel', effectifs: 'Maçonnerie : 6\nPeinture : 1', livraisons: 'Ciment\nBois' });
    expect((await only()).fields).not.toHaveProperty('travaux');
  });

  it('un champ effacé sur le téléphone est dit, jamais effacé ici', async () => {
    await bring(notes(day({ photos: [] })));
    expect((await read(notes(day({ photos: [], work: '' })))).days[0]!.toReport).toEqual(['Travaux du jour : « Coulage de la dalle » n’est pas dans ces notes du téléphone, gardé dans le projet.']);
  });

  it('une journée supprimée ne revient pas, une journée décochée peut revenir', async () => {
    const two = notes(day({ photos: [] }), day({ id: mark(2), date: '2026-12-16', photos: [] }));
    expect(await bring(two, [mark(2)])).toMatchObject({ created: ['2026-12-15'] });
    const it = await only();
    await app.call('items.delete', { id: it.id, rev: it.rev });
    expect((await read(two)).days.map((d) => d.gone)).toEqual([true, false]);
    expect(await bring(two)).toMatchObject({ created: ['2026-12-16'] });
  });

  it('un choix ou un nombre refusé est dit ; une journée fautive décochée laisse entrer les autres', async () => {
    const bad = notes(day({ morning: 'Grêle', photos: [] }), day({ id: mark(2), date: '2026-12-16', low: '-80', photos: [] }), day({ id: mark(6), date: addDays(toIsoDate(new Date()), 3), photos: [] }));
    const plan = await read(bad);
    expect(plan.days[0]!.toReport).toEqual(['Météo du matin : « Grêle » n’est pas un choix de ce projet.']);
    expect(plan.days[1]!.problems).toHaveLength(1);
    expect(plan.days[2]!.problems).toEqual(['Cette date n’est pas encore passée.']);
    await expect(bring(bad)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await days()).toHaveLength(0);
    expect(await bring(bad, [mark(2), mark(6)])).toMatchObject({ created: ['2026-12-15'] });
  });

  it('nomme une photo illisible et garde le reste', async () => {
    const done = await bring(notes(day({ photos: [photo(3), photo(5, Buffer.from('<script>alert(1)</script>').toString('base64'))] })));
    expect(done.photos).toBe(1);
    expect(done.failed).toEqual([expect.stringContaining('ce n’est pas une photo')]);
  });

  it('refuse un fichier d’ailleurs, abîmé, changé, ou un projet clôturé', async () => {
    const other = (await app.call('projects.create', { name: 'Beta', methodKey: 'test.journal' })).id;
    const filePath = put(notes(day()));
    await expect(app.call('sitelog.readNotes', { projectId: other, filePath })).rejects.toThrow('autre projet');
    const wrong = [{ date: '2026-02-31' }, { date: '1999-12-31' }, { low: '1e3' }, { extra: 1 }, { photos: [photo(3), photo(3)] }, { photos: [{ id: mark(9), data: 'pas du base64 !' }] }, { crew: [{ company: 'X', people: '12345' }] }];
    for (const bad of ['{', '[]', notes(), { ...notes(day()), version: 2 }, notes(day(), day({ id: mark(2), photos: [] })), ...wrong.map((w) => notes(day(w)))]) await expect(read(bad)).rejects.toMatchObject({ code: 'VALIDATION' });
    const { digest } = await app.call('sitelog.readNotes', { projectId, filePath });
    writeFileSync(filePath, JSON.stringify(notes(day({ work: 'Autre' }))));
    await expect(app.call('sitelog.importNotes', { projectId, filePath, digest, skip: [] })).rejects.toMatchObject({ code: 'CONFLICT' });
    const { digest: now } = await app.call('sitelog.readNotes', { projectId, filePath });
    await app.call('projects.close', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, kind: 'approved', comment: 'Bilan' });
    await expect(app.call('sitelog.importNotes', { projectId, filePath, digest: now, skip: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await days()).toHaveLength(0);
  });

  it('le Journal garde des empreintes, jamais les textes ; les signes invisibles sont retirés', async () => {
    await bring(notes(day({ photos: [] })));
    const rows = JSON.stringify((await app.call('history.list', { projectId, limit: 200 } as never) as { action: string }[]).filter((e) => e.action === 'sitelog.notes_imported'));
    expect(rows).toContain('Journal de chantier rempli sur un téléphone');
    expect(rows).not.toMatch(/Coulage|Maçonnerie|Ciment/);
    expect(parseSiteNotes(JSON.stringify(notes(day({ work: 'a\u202eb\u200ec' }))))?.days[0]!.work).toBe('abc');
  });
});
