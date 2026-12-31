/**
 * Import d'une tâche tenue par plusieurs personnes (D-1525 ; UC-06, UC-16, UC-18), API réelle :
 * - la première personne devient responsable, les autres ont leur part de la charge ; aucune personne inventée n'entre dans la liste ;
 * - le fichier relu ne change rien, un partage changé dans le fichier se voit dans l'aperçu, un partage réglé à la main reste ;
 * - l'annulation remet les parts d'avant, sauf celles que quelqu'un a changées depuis ;
 * - l'export vers Microsoft Project garde toutes les personnes (D-1527), et son retour ne change rien.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Ouverture du local', code: 'OL', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const RESOURCES = ['Camille Martin', 'Karim Haddad', 'Inès Petit', 'Béton'];
/** Affectation : ressource (numéro dans `RESOURCES`, dès 1), part du temps, heures. */
type Assigned = [resource: number, units?: number, hours?: number];

function planning(tasks: { name: string; who: Assigned[]; extra?: string }[], name = 'planning.xml'): string {
  const path = join(env.root, name);
  const task = (t: { name: string; extra?: string }, i: number) => `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${t.name}</Name><OutlineLevel>1</OutlineLevel><Start>2027-03-01T08:00:00</Start><Finish>2027-03-05T17:00:00</Finish><Duration>PT40H0M0S</Duration>${t.extra ?? ''}</Task>`;
  const assignment = (task: number, [who, units, hours]: Assigned) => `<Assignment><TaskUID>${task}</TaskUID><ResourceUID>${who}</ResourceUID>${units === undefined ? '' : `<Units>${units}</Units>`}${hours === undefined ? '' : `<Work>PT${hours}H0M0S</Work>`}</Assignment>`;
  writeFileSync(
    path,
    `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Name>Local</Name><MinutesPerDay>480</MinutesPerDay><Tasks>${tasks.map(task).join('')}</Tasks><Resources>${RESOURCES.map((r, i) => `<Resource><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${r}</Name><Type>${r === 'Béton' ? 0 : 1}</Type></Resource>`).join('')}</Resources><Assignments>${tasks.flatMap((t, i) => t.who.map((w) => assignment(i + 1, w))).join('')}</Assignments></Project>`,
  );
  return path;
}
function csv(lines: string[], name = 'suivi.csv'): string {
  const path = join(env.root, name);
  writeFileSync(path, `\uFEFF${lines.join('\r\n')}\r\n`);
  return path;
}

const preview = (sourcePath: string, settings: ImportSettings = {}) => app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
async function run(sourcePath: string, settings: ImportSettings = {}) {
  const p = await preview(sourcePath, settings);
  expect(p.problems).toEqual([]);
  return app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: p.fingerprint });
}
const people = async () => (await app.call('people.list')).people.map((p) => p.name).sort();
/** Responsable, puis parts, par titre. */
const shares = async () => Object.fromEntries((await app.call('resources.project', { projectId })).items.map((i) => [i.title, [i.person, ...i.parts.map((p) => `${p.name} ${p.percent}`).sort()]]));
const itemOf = async (title: string) => (await app.call('items.list', { projectId })).find((i) => i.title === title)!;
const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
const share = async (title: string, parts: [string, number][]) =>
  app.call('resources.assign', { projectId, itemId: (await itemOf(title)).id, parts: await Promise.all(parts.map(async ([name, percent]) => ({ personId: await idOf(name), percent }))) });

describe('planning de Microsoft Project', () => {
  it('la première personne est responsable, les autres gardent leur part ; un matériel n’est pas une personne', async () => {
    const path = planning([
      { name: 'Peindre', who: [[1, 1], [2, 0.5], [4, 3]] },
      { name: 'Poser', who: [[3, 1, 30], [1, 1, 10]] },
      { name: 'Couler', who: [[4, 1]] },
    ]);
    const p = await preview(path);
    expect(p.rows.map((r) => r.cells.find((c) => c.target === 'field:responsable')?.display)).toEqual(['Camille Martin', 'Inès Petit', '']);
    expect(p.rows[0]!.shares).toEqual([{ name: 'Camille Martin', percent: 66.67 }, { name: 'Karim Haddad', percent: 33.33 }]);
    // Dit une seule fois, sur la première tâche concernée.
    expect(p.rows.map((r) => r.warnings)).toEqual([[expect.stringContaining('« Béton »')], [], []]);

    const batch = await run(path);
    expect(await shares()).toEqual({ Peindre: ['Camille Martin', 'Karim Haddad 33.33'], Poser: ['Inès Petit', 'Camille Martin 25'], Couler: [null] });
    expect(await people()).toEqual(['Camille Martin', 'Inès Petit', 'Karim Haddad']);
    const events = (await app.call('history.list', { projectId })).filter((e) => e.action === 'resources.assignment_set');
    expect(events.map((e) => e.correlationId)).toEqual([batch.id, batch.id]);

    // Relu tel quel, rien ne change.
    expect((await preview(path)).counts).toMatchObject({ create: 0, update: 0, unchanged: 3 });
  });

  it('au second import, un partage changé se voit ; un partage réglé à la main reste si le fichier ne donne que des noms', async () => {
    await run(planning([{ name: 'Peindre', who: [[1], [2]] }]));
    expect(await shares()).toEqual({ Peindre: ['Camille Martin', 'Karim Haddad 50'] });
    await share('Peindre', [['Karim Haddad', 20]]);
    // Mêmes personnes, sans parts dans le fichier, et dans un autre ordre.
    expect((await preview(planning([{ name: 'Peindre', who: [[2], [1]] }]))).counts).toMatchObject({ unchanged: 1 });
    // Une personne de moins : le partage reste, et l'aperçu le dit.
    const less = await preview(planning([{ name: 'Peindre', who: [[1]] }]));
    expect(less.rows[0]).toMatchObject({ status: 'unchanged', warnings: ['Partage gardé : Camille Martin 80 %, Karim Haddad 20 %. Dans le fichier, la tâche n’a plus que Camille Martin.'] });
    // Une personne de plus, et des parts.
    const path = planning([{ name: 'Peindre', who: [[1, 0.5], [2, 0.25], [3, 0.25]] }]);
    const p = await preview(path);
    expect(p.rows[0]).toMatchObject({ status: 'update', changes: [{ label: 'Partage de la charge', before: 'Camille Martin 80 %, Karim Haddad 20 %', after: 'Camille Martin 50 %, Karim Haddad 25 %, Inès Petit 25 %' }] });
    const batch = await run(path);
    expect(await shares()).toEqual({ Peindre: ['Camille Martin', 'Inès Petit 25', 'Karim Haddad 25'] });

    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect(await shares()).toEqual({ Peindre: ['Camille Martin', 'Karim Haddad 20'] });
  });

  it('l’annulation laisse un partage changé depuis', async () => {
    await run(planning([{ name: 'Peindre', who: [[1], [2]] }]));
    const batch = await run(planning([{ name: 'Peindre', who: [[1, 1], [2, 1], [3, 2]] }]));
    await share('Peindre', [['Inès Petit', 10]]);
    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect(await shares()).toEqual({ Peindre: ['Camille Martin', 'Inès Petit 10'] });
  });

  it('l’annulation retrouve une personne dont la fiche a été fusionnée depuis', async () => {
    const keep = (kept: string, absorb: string) => app.call('people.merge', { keep: kept, absorb, confirmed: true });
    // La personne d'avant l'import, absorbée depuis.
    await run(planning([{ name: 'Peindre', who: [[1], [3]] }, { name: 'Ranger', who: [[4], [1]] }, { name: 'Poser', who: [] }]));
    const first = await run(planning([{ name: 'Peindre', who: [[1], [2]] }, { name: 'Ranger', who: [[4], [1]] }, { name: 'Poser', who: [[1]] }]));
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Autre', fields: { responsable: 'Inès Petit-Jean' } });
    await keep('Inès Petit-Jean', 'Inès Petit');
    await app.call('imports.revert', { id: first.id, reason: 'Essai' });
    expect((await shares()).Peindre).toEqual(['Camille Martin', 'Inès Petit-Jean 50']);
    // Deux personnes de l'import, réunies depuis.
    const second = await run(planning([{ name: 'Peindre', who: [[1, 0.5], [2, 0.25], [3, 0.25]] }, { name: 'Ranger', who: [[4], [1]] }, { name: 'Poser', who: [] }]));
    expect((await shares()).Peindre).toEqual(['Camille Martin', 'Inès Petit-Jean 25', 'Karim Haddad 25']);
    await keep('Karim Haddad', 'Inès Petit-Jean');
    expect((await shares()).Peindre).toEqual(['Camille Martin', 'Karim Haddad 50']);
    await share('Peindre', [['Karim Haddad', 50]]);
    await app.call('imports.revert', { id: second.id, reason: 'Essai' });
    expect((await shares()).Peindre).toEqual(['Camille Martin', 'Karim Haddad 50']);
  });

  it('des parts égales écrites dans le fichier l’emportent sur un partage réglé à la main', async () => {
    await run(planning([{ name: 'Peindre', who: [[1], [2]] }]));
    await share('Peindre', [['Karim Haddad', 20]]);
    expect((await preview(planning([{ name: 'Peindre', who: [[1, 1, 20], [2, 1, 20]] }]))).counts).toMatchObject({ unchanged: 1 });
    const p = await preview(planning([{ name: 'Peindre', who: [[1, 0.5], [2, 0.5]] }]));
    expect(p.rows[0]!.changes).toEqual([{ label: 'Partage de la charge', before: 'Camille Martin 80 %, Karim Haddad 20 %', after: 'Camille Martin 50 %, Karim Haddad 50 %' }]);
  });

  it('au-delà du nombre permis, l’aperçu dit pourquoi les derniers noms ne sont pas repris', async () => {
    const names = Array.from({ length: 25 }, (_, i) => `Camille Martin ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]}`);
    const p = await preview(csv(['Titre;Responsable', `Fête;"${names.join(';')}"`]));
    expect(p.rows[0]!.shares).toHaveLength(21);
    expect(p.rows[0]!.warnings).toEqual(['Le fichier cite aussi Camille Martin V, Camille Martin W, Camille Martin X et Camille Martin Y : ces noms ne sont pas repris. Une charge se partage entre 21 personnes au plus.']);
  });

  it('en équipe, sans le droit sur le temps : seul le responsable est repris, et l’annulation dit ce qui restera', async () => {
    const rights = (temps: string) => {
      (app.requireSession() as unknown as { teamRightsOf: unknown }).teamRightsOf = () => ({ owner: false, rights: { pilotage: 'edit', taches: 'edit', risques: 'edit', decisions: 'edit', budget: 'edit', temps, reunions: 'edit', documents: 'edit', autres: 'edit' } });
    };
    await run(planning([{ name: 'Peindre', who: [[1]] }]));
    const path = planning([{ name: 'Peindre', who: [[1], [2]] }]);
    rights('read');
    const p = await preview(path);
    expect(p.rows[0]).toMatchObject({ status: 'unchanged', warnings: [expect.stringContaining('Vous n’avez pas le droit de partager la charge')] });
    rights('edit');
    const batch = await run(path);
    rights('read');
    expect((await app.call('imports.list', { projectId })).find((b) => b.id === batch.id)!.revertible).toMatchObject({ ok: true, kept: [expect.stringContaining('partage de la charge')] });
    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect(await shares()).toEqual({ Peindre: ['Camille Martin', 'Karim Haddad 50'] });
  });

  it('le responsable change dans le fichier : le partage suit', async () => {
    await run(planning([{ name: 'Peindre', who: [[1], [2]] }]));
    const p = await preview(planning([{ name: 'Peindre', who: [[2], [3]] }]));
    expect(p.rows[0]!.changes).toEqual([
      { label: 'Responsable', before: 'Camille Martin', after: 'Karim Haddad' },
      { label: 'Partage de la charge', before: 'Camille Martin 50 %, Karim Haddad 50 %', after: 'Karim Haddad 50 %, Inès Petit 50 %' },
    ]);
  });
});

describe('tableau', () => {
  it('sépare les noms d’une case, et reconnaît « Nom, Prénom »', async () => {
    const path = csv(['Titre;Responsable', 'Traiteur;"Camille Martin;Karim Haddad"', 'Salle;"Karim Haddad, Inès Petit"', 'Invitations;Camille Martin']);
    const p = await preview(path);
    expect(p.rows.map((r) => r.shares?.map((s) => s.percent))).toEqual([[50, 50], [50, 50], undefined]);
    await run(path);
    expect(await shares()).toEqual({ Traiteur: ['Camille Martin', 'Karim Haddad 50'], Salle: ['Karim Haddad', 'Inès Petit 50'], Invitations: ['Camille Martin'] });
    expect(await people()).toEqual(['Camille Martin', 'Inès Petit', 'Karim Haddad']);

    const inverse = await preview(csv(['Titre;Responsable', 'A;"Petit, Inès"', 'B;"Haddad, Karim"'], 'inverse.csv'));
    expect(inverse.rows.map((r) => r.cells[1]!.display)).toEqual(['Petit, Inès', 'Haddad, Karim']);
    // Une seule phrase pour la colonne.
    expect(inverse.rows.map((r) => r.warnings.length)).toEqual([1, 0]);
    expect(inverse.rows[0]!.warnings[0]).toContain('point-virgule');
  });

  it('une personne de la liste reste entière ; un découpage deviné est dit une fois', async () => {
    await run(csv(['Titre;Responsable', 'Peindre;"Le Goff, Anne Marie"', 'Poser;"Petit, Inès"']));
    expect(await people()).toEqual(['Le Goff, Anne Marie', 'Petit, Inès']);
    expect((await preview(csv(['Titre;Responsable', 'Peindre;"Le Goff, Anne Marie"']))).rows[0]).toMatchObject({ status: 'unchanged', warnings: [] });
    const p = await preview(csv(['Titre;Responsable', 'Traiteur;"Camille Martin, Karim Haddad"', 'Salle;"Karim Haddad, Inès Petit"']));
    expect(p.rows.map((r) => r.warnings)).toEqual([[expect.stringContaining('est lu comme 2 personnes')], []]);
  });

  it('un responsable donné par un tableau est posé, même si la personne avait déjà une part', async () => {
    await run(csv(['Titre;Responsable', 'Ranger;', 'Poser;Karim Haddad']));
    await share('Ranger', [['Karim Haddad', 40]]);
    expect((await preview(csv(['Titre;Responsable', 'Ranger;Karim Haddad']))).rows[0]).toMatchObject({ status: 'update', changes: [{ label: 'Responsable', before: '', after: 'Karim Haddad' }] });
  });

  it('un type sans charge nomme les personnes qu’il ne garde pas', async () => {
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: csv(['Titre;Responsable', 'Retard de livraison;"Camille Martin;Karim Haddad"']), typeKey: 'risque', settings: { mapping: ['title', 'field:proprietaire'] } });
    const person = p.rows[0]!.cells.find((c) => c.display === 'Camille Martin');
    expect(person).toBeDefined();
    expect(p.rows[0]!.shares).toBeUndefined();
    expect(p.rows[0]!.warnings).toEqual([expect.stringMatching(/^Le fichier cite aussi Karim Haddad : ce nom n’est pas repris\. « .+ » n’a qu’une personne\.$/)]);
  });
});

describe('export vers Microsoft Project (D-1527)', () => {
  const exported = async () => {
    const path = join(env.root, 'export.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: path, overwrite: true });
    return path;
  };

  it('écrit chaque personne avec sa part ; le retour ne change rien', async () => {
    await run(planning([{ name: 'Peindre', who: [[1, 1], [2, 0.5]] }, { name: 'Poser', who: [[3]] }, { name: 'Ranger', who: [] }]));
    await share('Ranger', [['Karim Haddad', 40]]);
    const path = await exported();
    const xml = readFileSync(path, 'utf8');
    expect(xml.match(/<Assignment>.*?<\/Assignment>/g)!.map((a) => /<Units>(.*)<\/Units>/.exec(a)?.[1] ?? null)).toEqual(['0.6667', '0.3333', null, '0.4']);
    const p = await preview(path);
    expect(p.counts).toMatchObject({ create: 0, update: 0, unchanged: 3 });
    expect(p.rows.flatMap((r) => r.warnings)).toEqual([]);
  });

  it('une personne ajoutée dans Microsoft Project revient avec sa part', async () => {
    await run(planning([{ name: 'Peindre', who: [[1]] }]));
    const path = await exported();
    writeFileSync(path, readFileSync(path, 'utf8').replace('</Resources>', '<Resource><UID>9</UID><ID>9</ID><Name>Karim Haddad</Name></Resource></Resources>').replace('</Assignments>', '<Assignment><UID>9</UID><TaskUID>1</TaskUID><ResourceUID>9</ResourceUID></Assignment></Assignments>'));
    expect((await preview(path)).rows[0]).toMatchObject({ status: 'update', changes: [{ label: 'Partage de la charge', before: '', after: 'Camille Martin 50 %, Karim Haddad 50 %' }] });
  });
});
