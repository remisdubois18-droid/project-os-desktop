/** D-791 à D-794 dans le vrai espace : compte rendu avec ses photos, clôture et suites en un seul lot, ce qui reste permis une fois le projet clôturé. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { fileLink } from '../../src/core/domain/link-fields';
import { withRecommendedFollowups } from '../../src/core/followups';
import { simpleMethod_1_17_0 } from '../../src/core/methods/builtin/simple-1.17.0';
import { withRecommendedVisits } from '../../src/core/visits';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2026-12-28';
/** Un point rouge, en PNG. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
let env: TestEnv;
let app: BackendApp;
let printer: ReturnType<typeof fakePrinter>;
let projectId: string;
let n = 0;
const def = withRecommendedFollowups(withRecommendedVisits({ ...simpleMethod_1_17_0, key: 'test.suites', name: 'Méthode avec suites', version: '1.0.0' }));

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Suites' });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'test.suites' })).id;
});
afterEach(() => env.cleanup());

const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
const get = (id: string) => app.call('items.get', { id });
const close = async () => app.call('projects.close', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, kind: 'approved', comment: 'Bilan' });
const refused = { code: expect.stringMatching(/VALIDATION|CONFLICT|READ_ONLY|FORBIDDEN|STATE/) };

describe('compte rendu de visite', () => {
  it('porte les photos de la visite, nomme celle qui manque et ignore une photo étrangère', async () => {
    const visit = await make('visite', 'Visite de réception', { date_visite: '2026-12-15', lieu: 'Bâtiment A' });
    const reserve = await make('reserve', 'Joint à refaire', { visite: visit.id, entreprise: 'Société Exemple', echeance: '2026-12-20' });
    const other = await make('reserve', 'Ailleurs', {});
    const attach = async (item: Item, name: string) => {
      const path = join(env.root, name);
      writeFileSync(path, Buffer.from(PNG, 'base64'));
      const file = (await app.call('cardfile.add', { itemId: item.id, sourcePath: path })).files.find((f) => f.fileName === name)!;
      return { id: file.id, link: fileLink(file.id, name) };
    };
    const [seen, lost, foreign] = [await attach(reserve, 'joint.png'), await attach(reserve, 'mur.png'), await attach(other, 'secret.png')];
    await app.call('items.update', { id: reserve.id, rev: (await get(reserve.id)).rev, fields: { photos: [seen.link, lost.link] } });
    const ask = (format: 'pdf' | 'xlsx', visitId = visit.id) =>
      app.call('documents.exportRegister', { projectId, register: 'visits', today: TODAY, format, targetPath: join(env.root, `cr-${++n}.${format}`), visit: { id: visitId, photos: [seen, foreign].map(({ id }) => ({ id, data: PNG })) } });
    await ask('pdf');
    const { html, options } = printer.calls.at(-1)!;
    expect(options.orientation).toBe('portrait');
    expect(html).toContain('Compte rendu de visite');
    expect(html).toContain('Visite du 15/12/2026, Bâtiment A.');
    expect(html).toContain('Entreprise : Société Exemple');
    expect(html.match(/<img /g)).toHaveLength(1);
    expect(html).toContain('Photo de RS-1 : joint.png');
    expect(html).toContain('mur.png');
    expect(html).not.toContain('secret.png');
    const xml = zipEntries((await ask('xlsx')).path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    expect(xml).toContain('Joint à refaire');
    await expect(ask('pdf', reserve.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('un texte envoyé à la place d’une photo n’entre pas dans le fichier', async () => {
    const visit = await make('visite', 'Visite', {});
    const reserve = await make('reserve', 'Joint', { visite: visit.id });
    const path = join(env.root, 'a.png');
    writeFileSync(path, Buffer.from(PNG, 'base64'));
    const [file] = (await app.call('cardfile.add', { itemId: reserve.id, sourcePath: path })).files;
    await app.call('items.update', { id: reserve.id, rev: (await get(reserve.id)).rev, fields: { photos: [fileLink(file!.id, 'a.png')] } });
    await app.call('documents.exportRegister', { projectId, register: 'visits', today: TODAY, format: 'pdf', targetPath: join(env.root, 'x.pdf'), visit: { id: visit.id, photos: [{ id: file!.id, data: Buffer.from('<script>').toString('base64') }] } });
    expect(printer.calls.at(-1)!.html).not.toContain('<img');
  });
});

describe('suites après la clôture', () => {
  it('suites, liens et clôture en un seul lot ; une clôture refusée ne laisse aucune suite', async () => {
    const reserve = await make('reserve', 'Joint');
    const lot = async (rev: number) => {
      const { id } = await app.call('batch.begin');
      const inBatch = (method: string, params: unknown) => app.invoke(method, params, { batch: id }) as Promise<{ ok: boolean; data: Item }>;
      const suite = (await inBatch('items.create', { projectId, typeKey: 'suite', title: 'Réserve à lever : Joint', fields: {} })).data;
      expect((await inBatch('links.create', { projectId, fromId: suite.id, toId: reserve.id, kind: 'relates' })).ok).toBe(true);
      const { ok } = await inBatch('projects.close', { id: projectId, rev, kind: 'approved', comment: 'Bilan' });
      await app.call(ok ? 'batch.commit' : 'batch.abort', { id });
      return ok;
    };
    const { rev } = (await app.call('projects.get', { id: projectId })).project;
    const suites = () => app.call('items.list', { projectId, typeKeys: ['suite'] });
    expect(await lot(rev + 7)).toBe(false);
    expect(await suites()).toEqual([]);
    expect(await lot(rev)).toBe(true);
    expect(await suites()).toHaveLength(1);
    expect((await app.call('projects.get', { id: projectId })).project.status).toBe('closed');
  });

  it('projet clôturé puis archivé : la suite se crée, se modifie et se termine ; tout le reste est refusé', async () => {
    const suite = await make('suite', 'Garantie des écrans', { echeance: '2027-01-15' });
    const reserve = await make('reserve', 'Joint');
    await close();
    const changed = await app.call('items.update', { id: suite.id, rev: suite.rev, fields: { suivi_par: 'Alix Martin' } });
    expect(changed.fields.suivi_par).toBe('Alix Martin');
    const added = await make('suite', 'Mesurer le résultat', { nature: 'resultat', echeance: '2027-06-01' });
    expect(await app.call('followups.projects', {})).toEqual([{ id: projectId, typeKey: 'suite' }]);

    await expect(app.call('items.update', { id: reserve.id, rev: reserve.rev, title: 'X' })).rejects.toMatchObject(refused);
    await expect(app.call('items.transition', { id: reserve.id, rev: reserve.rev, to: 'levee' })).rejects.toMatchObject(refused);
    await expect(make('reserve', 'Nouvelle')).rejects.toMatchObject(refused);
    await expect(app.call('items.transition', { id: suite.id, rev: changed.rev, to: 'terminee', undo: true })).rejects.toMatchObject(refused);
    await expect(app.call('items.delete', { id: added.id, rev: added.rev })).rejects.toMatchObject(refused);
    await expect(app.call('links.create', { projectId, fromId: added.id, toId: reserve.id, kind: 'relates' })).rejects.toMatchObject(refused);

    await app.call('projects.archive', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev });
    for (const s of [changed, added]) await app.call('items.transition', { id: s.id, rev: s.rev, to: 'terminee' });
    // Plus rien à suivre : le projet ne rappelle plus rien.
    expect(await app.call('followups.projects', {})).toEqual([]);
  });

  it('un projet supprimé ne se rappelle pas et ne s’écrit plus', async () => {
    const suite = await make('suite', 'Garantie', { echeance: '2027-01-15' });
    await close();
    await app.call('projects.delete', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev });
    expect(await app.call('followups.projects', {})).toEqual([]);
    await expect(app.call('items.update', { id: suite.id, rev: suite.rev, title: 'X' })).rejects.toMatchObject(refused);
  });

  it('un rappel personnel lié à l’échéance d’une suite sonne encore', async () => {
    const suite = await make('suite', 'Garantie', { echeance: '2099-01-15' });
    const { id } = await app.call('reminder.create', { itemId: suite.id, when: { kind: 'due', daysBefore: 7, time: '09:00' } });
    await close();
    const r = (await app.call('reminder.list', {})).find((x) => x.id === id)!;
    expect(r.waiting).toBeUndefined();
    expect(r.at).not.toBeNull();
  });
});
