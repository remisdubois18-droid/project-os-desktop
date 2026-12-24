/**
 * Défaut coherence-3 : une tâche terminée partait à 0 % vers Microsoft Project. Elle part à 100 %, avec le début et la fin réels que ce format demande ;
 * au retour, ces dates que personne n'a saisies ne passent jamais pour une saisie. API réelle.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview, ImportSettings } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let xmlPath: string;
const ON: ImportSettings = { keepHierarchy: true, keepProgress: true, keepLinks: true };
const TODAY = toIsoDate(new Date());
const NEXT = addDays(TODAY, 30);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Échange', code: 'E', methodKey: 'builtin.simple' })).id;
  xmlPath = join(env.root, 'Échange.xml');
});
afterEach(() => env.cleanup());

const add = (title: string, fields: Item['fields'], parentId?: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields, ...(parentId ? { parentId } : {}) });
const read = (id: string) => app.call('items.get', { id });
const finish = async (id: string) => app.call('items.transition', { id, rev: (await read(id)).rev, to: 'terminee' });
const exportXml = () => app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: xmlPath, overwrite: true });
const preview = (target = projectId) => app.call('imports.preview', { target: { projectId: target }, sourcePath: xmlPath, typeKey: 'action', settings: ON });
const execute = (p: ImportPreview, target = projectId) => app.call('imports.execute', { target: { projectId: target }, sourcePath: xmlPath, typeKey: 'action', settings: ON, fingerprint: p.fingerprint });
const said = (p: ImportPreview) => p.rows.flatMap((r) => [...r.changes.map((c) => `${r.title} ${c.label} : ${c.before} → ${c.after}`), ...r.warnings, ...r.errors.map((e) => e.message)]);
/** Change le texte d'une tâche du fichier, comme une modification faite dans Microsoft Project puis enregistrée en XML. */
const editTask = (name: string, change: (task: string) => string) => {
  const xml = readFileSync(xmlPath, 'utf8');
  const at = xml.lastIndexOf('<Task>', xml.indexOf(`<Name>${name}</Name>`));
  const end = xml.indexOf('</Task>', at);
  writeFileSync(xmlPath, xml.slice(0, at) + change(xml.slice(at, end)) + xml.slice(end));
};

async function finished() {
  const past = await add('Domaine', { debut: '2026-01-05', echeance: '2026-01-09' });
  const dueOnly = await add('Contrat', { echeance: '2026-01-14' });
  const partial = await add('Maquette', { debut: '2026-01-05', echeance: '2026-01-16' });
  const early = await add('En avance', { debut: NEXT, echeance: addDays(NEXT, 4) });
  const lot = await add('Lot', { echeance: '2026-02-20' });
  const sub = await add('Écrire', { debut: '2026-02-02', echeance: '2026-02-06' }, lot.id);
  const typed = await add('Relevé', { debut: '2026-01-05', echeance: '2026-01-09' });
  const open = await add('Ouverte', { debut: '2026-01-05', echeance: '2026-01-09' });
  await app.call('items.setProgress', { id: partial.id, percentComplete: 80, actualStart: '2026-01-06', actualEnd: null });
  await app.call('items.setProgress', { id: typed.id, percentComplete: 100, actualStart: '2026-01-06', actualEnd: '2026-01-08' });
  for (const i of [past, dueOnly, partial, early, sub, typed]) await finish(i.id);
  return { past, dueOnly, partial, early, lot, sub, typed, open };
}

it('le fichier porte 100 % et des dates réelles jamais après aujourd’hui ; une valeur saisie est gardée', async () => {
  await finished();
  await exportXml();
  const tasks = new Map(parseMspdi(readFileSync(xmlPath, 'utf8')).tasks.map((t) => [t.name, [t.percentComplete, t.actualStart, t.actualFinish]]));
  expect(tasks.get('Domaine')).toEqual([100, '2026-01-05', '2026-01-09']);
  expect(tasks.get('Contrat')).toEqual([100, '2026-01-14', '2026-01-14']);
  expect(tasks.get('Maquette')).toEqual([100, '2026-01-06', '2026-01-16']);
  expect(tasks.get('En avance')).toEqual([100, TODAY, TODAY]);
  expect(tasks.get('Écrire')).toEqual([100, '2026-02-02', '2026-02-06']);
  expect(tasks.get('Relevé')).toEqual([100, '2026-01-06', '2026-01-08']);
  expect(tasks.get('Ouverte')).toEqual([0, null, null]);
  expect(tasks.get('Lot')).toEqual([null, null, null]);
});

it('réimporté dans le même projet : rien à changer, aucun avertissement, aucune date réelle écrite', async () => {
  const x = await finished();
  const before = await app.call('items.list', { projectId });
  await exportXml();
  const p = await preview();
  expect(said(p)).toEqual([]);
  expect(p.counts).toEqual({ create: 0, update: 0, unchanged: 8, skip: 0, error: 0 });
  // Une autre tâche change : l'import s'exécute, les tâches terminées ne reçoivent rien.
  editTask('Ouverte', (t) => t.replace(/<Name>Ouverte<\/Name>/, '<Name>Ouverte bis</Name>'));
  await execute(await preview());
  for (const i of [x.past, x.dueOnly, x.partial, x.early, x.sub, x.typed]) expect(await read(i.id)).toEqual(before.find((b) => b.id === i.id));
  expect(await read(x.past.id)).not.toHaveProperty('actualStart');
});

it('Microsoft Project ramène une tâche finie en avance à ses dates réelles : ses dates prévues ne changent pas ici', async () => {
  await finished();
  await exportXml();
  editTask('En avance', (t) => t.replace(/<Start>[^<]*<\/Start><Finish>[^<]*<\/Finish>/, `<Start>${TODAY}T08:00:00</Start><Finish>${TODAY}T17:00:00</Finish>`));
  expect(said(await preview())).toEqual([]);
});

it('la vraie fin saisie dans Microsoft Project est reprise', async () => {
  const x = await finished();
  await exportXml();
  editTask('Domaine', (t) => t.replace(/<ActualFinish>[^<]*</, '<ActualFinish>2026-01-08T17:00:00<'));
  const p = await preview();
  expect(said(p)).toEqual(['Domaine Avancement : — → 100 %, début réel 05/01/2026, fin réelle 08/01/2026']);
  await execute(p);
  expect(await read(x.past.id)).toMatchObject({ percentComplete: 100, actualStart: '2026-01-05', actualEnd: '2026-01-08' });
});

it('importé dans un autre projet : les dates remplies par l’export ne sont pas écrites, et l’aperçu le dit ; celles saisies le sont', async () => {
  await finished();
  await exportXml();
  const other = (await app.call('projects.create', { name: 'Autre', code: 'AU', methodKey: 'builtin.simple' })).id;
  const p = await preview(other);
  const row = (title: string) => p.rows.find((r) => r.title === title)!;
  expect(row('Domaine').warnings.join(' ')).toContain('Avancement non repris');
  expect(row('Relevé').warnings).toEqual([]);
  await execute(p, other);
  const items = await app.call('items.list', { projectId: other });
  expect(items.find((i) => i.title === 'Domaine')).not.toHaveProperty('actualEnd');
  expect(items.find((i) => i.title === 'Relevé')).toMatchObject({ percentComplete: 100, actualStart: '2026-01-06', actualEnd: '2026-01-08' });
});
