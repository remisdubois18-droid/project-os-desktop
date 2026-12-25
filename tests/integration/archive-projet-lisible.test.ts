/**
 * Archive d'un projet lue sans Project OS : auteur de chaque version, éléments et réunions dans `index.html`, dossiers des documents,
 * et une phrase propre à chaque table qui ne voyage pas (UC-03, UC-22 ; suite de S36-a).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { notCarriedLines, notCarriedText } from '../../src/core/domain/sharing-text';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Atelier', code: 'AT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

/** Archive en clair, extraite : ses fichiers de texte. */
async function archive(): Promise<{ index: string; readme: string; data: string }> {
  const out = join(env.root, 'sorties');
  mkdirSync(out, { recursive: true });
  const zip = join(out, 'atelier.zip');
  await app.call('backup.exportProjectDossier', { projectId, destination: zip, plain: true });
  const dir = join(out, 'lu');
  await app.call('backup.verifyProjectDossier', { path: zip, output: 'directory', destination: dir });
  const read = (n: string) => readFileSync(join(dir, n), 'utf8');
  return { index: read('index.html'), readme: read('LISEZMOI.txt'), data: read('dossier.json') };
}
const section = (html: string, id: string) => {
  const at = html.indexOf(`<h2 id="${id}"`);
  expect(at, id).toBeGreaterThan(-1);
  const next = html.indexOf('<h2 ', at + 4);
  return html.slice(at, next < 0 ? undefined : next);
};

describe('index de l’archive d’un projet', () => {
  it('donne le nom gardé avec chaque version de document, et le dossier où le document est rangé', async () => {
    const source = join(env.root, 'note.txt');
    writeFileSync(source, 'Note\n');
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: source, title: 'Note reçue' });
    const outer = await app.call('documents.createShelf', { projectId, name: 'Marchés', parentId: null });
    const inner = await app.call('documents.createShelf', { projectId, name: 'Lot 2', parentId: outer.id });
    await app.call('documents.shelve', { documentId: doc.item.id, folderId: inner.id });
    const by = app.requireSession().db.get<{ created_by: string }>('SELECT created_by FROM document_versions WHERE document_id = ?', doc.item.id)!.created_by;
    const docs = section((await archive()).index, 'documents');
    expect(docs).not.toContain('personne inconnue');
    expect(docs).toContain(`<td>${by}</td>`);
    expect(docs).toContain('Dossier : Marchés › Lot 2');
  });

  it('montre les actions, les risques et les autres éléments par type, avec leurs champs en mots, sans ceux de la corbeille', async () => {
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Réserver le <camion>', fields: { responsable: 'Camille Martin', echeance: '2026-12-30' } });
    await app.call('items.setScheduling', { id: action.id, constraint: { type: 'fnlt', date: '2026-12-29' }, deadline: '2027-01-04' });
    await app.call('items.create', { projectId, typeKey: 'risque', title: 'Camion indisponible' });
    const gone = await app.call('items.create', { projectId, typeKey: 'action', title: 'Titre jeté' });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    const { index } = await archive();
    const items = section(index, 'elements');
    expect(items).toContain('<h3>Actions (1)</h3>');
    expect(items).toContain('Réserver le &lt;camion&gt;');
    expect(items).toContain('<td>Camille Martin</td>');
    expect(items).toContain('<td>30/12/2026</td>');
    expect(items).toContain('<td>Finir au plus tard le 29/12/2026</td>');
    expect(items).toContain('<td>04/01/2027</td>');
    expect(items).toContain('Camion indisponible');
    expect(items).not.toContain('Titre jeté');
    expect(items).toContain('1 élément à la corbeille n’est pas montré ici.');
    expect(items).not.toMatch(/echeance|responsable|a_faire/);
  });

  it('montre les réunions : date, participants, ordre du jour et notes, compte rendu publié, jamais le lien d’accès', async () => {
    const m = (await app.call('meetings.schedule', { projectId, title: 'Comité de suivi', date: '2026-12-28' })).meeting;
    await app.call('meetings.addParticipant', { meetingId: m.id, name: 'Nadia Petit', attendance: 'present' });
    await app.call('meetings.addAgendaPoint', { meetingId: m.id, title: 'Point sur le camion' });
    await app.call('meetings.updateNotes', { meetingId: m.id, generalNotes: 'Le camion est retenu.' });
    app.requireSession().db.run("UPDATE meeting_details SET access_link = 'https://visio.example/code-1234' WHERE meeting_id = ?", m.id);
    let html = section((await archive()).index, 'reunions');
    expect(html).toContain('Comité de suivi');
    expect(html).toContain('28/12/2026');
    expect(html).toContain('Présents : Nadia Petit');
    expect(html).toContain('Point sur le camion');
    expect(html).toContain('Le camion est retenu.');
    expect(html).not.toContain('Compte rendu, version');
    await app.call('meetings.generateMinutes', { meetingId: m.id });
    await app.call('meetings.publishMinutes', { meetingId: m.id });
    rmSync(join(env.root, 'sorties'), { recursive: true });
    const { index } = await archive();
    html = section(index, 'reunions');
    expect(html).toContain('Compte rendu, version 1');
    expect(index).not.toContain('code-1234');
    // Une réunion n'est pas répétée parmi les éléments.
    expect(section(index, 'elements')).not.toContain('Comité de suivi');
  });
});

describe('« Ce qui n’est pas dans cette archive »', () => {
  it('chaque table du poste ou exclue, comptée pour un projet, a sa phrase', () => {
    const { db } = app.requireSession();
    const schema = readSchema(db);
    const generic = notCarriedText('une_table_inconnue', 2);
    const keys = [...classifyTables(app.modules, schema).classes].flatMap(([name, c]) =>
      c.kind === 'excluded' ? [name] : c.kind === 'station' && schema.get(name)!.columns.some((x) => x.name === 'project_id') ? [`station:${name}`] : [],
    );
    expect(keys.length).toBeGreaterThan(20);
    expect(keys.filter((k) => notCarriedText(k, 2) === generic)).toEqual([]);
  });

  it('ce qui reste inconnu tient en une seule ligne, le rangement du dossier aussi', () => {
    expect(notCarriedLines({ 'station:personal_reminders': 2, 'station:x': 1, 'station:y': 2, 'station:z': 0, 'station:project_folders': 1, 'station:project_folder_files': 12 })).toEqual([
      '2 rappels posés pour soi ne sont pas repris.',
      'Le dossier du projet et ses copies, propres à ce poste, ne sont pas repris.',
      notCarriedText('station:x', 3),
    ]);
  });

  it('l’archive nomme les rappels et les canaux, sans phrase répétée', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Réserver' });
    const { db } = app.requireSession();
    const at = '2026-12-24T09:00:00.000Z';
    for (const id of ['r1', 'r2']) db.run("INSERT INTO personal_reminders (id, project_id, item_id, note, remind_at, rev, created_at, updated_at) VALUES (?, ?, ?, '', ?, 1, ?, ?)", id, projectId, item.id, at, at, at);
    db.run("INSERT INTO portfolio_project_class (project_id, direction, updated_at, updated_by) VALUES (?, 'Achats', ?, 'x')", projectId, at);
    const { readme } = await archive();
    expect(readme).toContain('Le programme et la direction du projet, choisis dans votre portefeuille, ne sont pas repris.');
    expect(readme).toContain('2 rappels posés pour soi ne sont pas repris.');
    expect(readme).not.toContain('autres données propres à ce poste');
  });
});
