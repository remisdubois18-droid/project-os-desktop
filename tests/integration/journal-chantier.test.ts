/** D-1342 : le journal de chantier dans le vrai espace : refus d'une valeur impossible, export relu dans le fichier, un mois seulement. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedSitelog } from '../../src/core/sitelog';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: ReturnType<typeof fakePrinter>;
let projectId: string;
let n = 0;
const def = withRecommendedSitelog({ ...simpleMethod, key: 'test.journal', name: 'Méthode avec journal', version: '1.0.0' });

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'test.journal' })).id;
});
afterEach(() => env.cleanup());

const note = (jour: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey: 'journee_chantier', title: `Journal du ${jour}`, fields: { jour, ...fields } } as never) as Promise<Item>;
const output = (format: 'xlsx' | 'pdf', month?: string, id = projectId) => app.call('documents.exportRegister', { projectId: id, register: 'sitelog', today: '2027-02-10', format, targetPath: join(env.root, `journal-${++n}.${format}`), ...(month ? { month } : {}) });
async function sheet(month?: string): Promise<(string | number)[][]> {
  const xml = zipEntries((await output('xlsx', month)).path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map((r) =>
    [...r[1]!.matchAll(/<c [^>]*?(?:\/>|>(.*?)<\/c>)/gs)].map((c) => {
      const v = /<v>([^<]*)<\/v>/.exec(c[1] ?? '');
      return v ? Number(v[1]) : [...(c[1] ?? '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join('');
    }),
  );
}

it('exporte les journées dans l’ordre du temps, puis chaque effectif, livraison et incident ; un mois seul sur demande', async () => {
  const b = await note('2027-02-01', { effectifs: 'Maçonnerie : 2', incidents: 'Vitre cassée' });
  const a = await note('2027-01-29', { meteo_matin: 'pluie', heures_perdues: 3, effectifs: 'Maçonnerie : 4\nÉlectricité : 1\nUn stagiaire', travaux: 'Coulage', livraisons: 'Sable\nCiment' });
  const all = await sheet();
  // 46416 et 46419 : le 29 janvier et le 1er février 2027 dans un classeur.
  const journees = all.filter((r) => r[0] === a.ref || r[0] === b.ref);
  expect(journees).toEqual([[a.ref, 46416, 'Pluie le matin', 3, 5, 'Coulage', 0], [b.ref, 46419, '—', 0, 2, '—', 0]]);
  expect(all).toContainEqual([46416, 'Électricité', 1]);
  expect(all).toContainEqual([46416, 'Un stagiaire', '—']);
  expect(all).toContainEqual(['Maçonnerie', 2, 6]);
  expect(all).toContainEqual([46416, 'Ciment', 'Journal']);
  expect(all).toContainEqual([46419, 'Vitre cassée']);
  expect(JSON.stringify(all)).toContain('2 journées notées, 3 h perdues à cause du temps, 1 incident.');

  const january = JSON.stringify(await sheet('2027-01'));
  expect(january).toContain('Janvier 2027 : 1 journée notée');
  expect(january).not.toContain('Vitre cassée');
  await output('pdf');
  expect(printer.calls.at(-1)!.html).toContain('Vitre cassée');
});

it('refus dits : journée sans date, plus de 24 heures perdues, liste vide, méthode sans journal, réglage faux', async () => {
  await expect(note('')).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(note('2027-01-29', { heures_perdues: 25 })).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(output('xlsx')).rejects.toThrow('Cette liste est vide : rien à exporter.');
  await note('2027-01-29');
  await expect(output('xlsx', '2027-03')).rejects.toThrow('Cette liste est vide : rien à exporter.');
  const other = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  await expect(output('xlsx', undefined, other.id)).rejects.toThrow('ne règle pas le journal de chantier');
  const bad = { ...def, key: 'test.fausse', modules: { ...def.modules, sitelog: { typeKey: 'journee_chantier', dateField: 'effectifs' } } };
  await expect(app.call('methods.importDefinition', { definition: bad })).rejects.toMatchObject({ code: 'VALIDATION' });
});
