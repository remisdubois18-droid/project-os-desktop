/**
 * FDP-08 (option A, D-469 ; audit du 21/12/2026) — « Tout ce qui la concerne », sur l'API réelle : champs, commentaires, cases, réunions,
 * comptes rendus, pièces jointes, lignes rattachées à la fiche et Journal ; autres écritures du nom ; données propres au poste gardées
 * hors de l'export ; export chiffré relisible ; rien n'est modifié ; chaque table de l'espace est classée.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { STATION_ONLY_TABLES } from '../../src/backend/modules/backup/export';
import { PRIVATE_TABLES, TABLE_WORDS } from '../../src/backend/modules/people/everything-labels';
import { scanTables, UNSCANNED_TABLES } from '../../src/backend/modules/people/scan';
import type { PersonTraces } from '../../src/core/people/everything';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS', password: 'essai-chiffrement', rememberOnStation: true });
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;
const flat = (r: PersonTraces) => r.groups.flatMap((g) => g.entries);
const FILE_PASSWORD = ['mot', 'de', 'passe', 'essai', 'fdp08'].join('-');

function file(name: string, content: string): string {
  const d = join(env.workspacesDir, 'sources');
  mkdirSync(d, { recursive: true });
  const p = join(d, name);
  writeFileSync(p, content);
  return p;
}

async function setup() {
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const p = await app.call('projects.create', { name: 'Rénovation', methodKey: 'exemple.simple_pilotage' });
  const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Préparer le dossier', fields: { responsable: 'Hélène Marchand' } });
  const people = (await app.call('people.list')).people;
  const id = people.find((x) => x.name === 'Hélène Marchand')!.id;
  return { p, a, id };
}

describe('FDP-08 : tout ce qui concerne une personne', () => {
  it('trouve les champs, commentaires, cases, réunions, pièces, lignes de sa fiche et le Journal, sans rien modifier', async () => {
    const { p, a, id } = await setup();
    await app.call('people.merge', { keep: 'Hélène Marchand', absorb: 'H. Marchand', confirmed: true });
    await app.call('comment.add', { itemId: a.id, text: 'Vu avec helene marchand ce matin.' });
    await app.call('comment.add', { itemId: a.id, text: 'Rien à voir : Marchandise livrée.' });
    await app.call('checklist.add', { itemId: a.id, text: 'Appeler MARCHAND Hélène' });
    await app.call('cardfile.add', { itemId: a.id, sourcePath: file('note.txt', 'Avis de Hélène Marchand sur le chantier') });
    const m = (await app.call('meetings.schedule', { projectId: p.id, title: 'Comité', date: '2026-10-01' })).meeting;
    await app.call('meetings.addAgendaPoint', { meetingId: m.id, title: 'Point de H. Marchand' });
    await app.call('timesheets.setFor', { projectId: p.id, personId: id, entries: [{ itemId: a.id, day: '2026-11-16', quantity: 2 }] });
    // Une pièce qui la cite dans son texte seul est trouvée dès la première recherche de la session (son nom ne la cite pas).

    const rows = () => scanTables(db()).map((t) => [t.name, db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t.name}"`)!.n]);
    const before = rows();
    const r = await app.call('people.everything', { id });
    expect(rows()).toEqual(before);

    expect(r.names).toEqual(['Hélène Marchand', 'H. Marchand']);
    const found = flat(r);
    const has = (label: string, text: RegExp) => expect(found.some((t) => t.label === label && text.test(t.text)), `${label} ${text}`).toBe(true);
    const field = found.find((t) => t.label === 'Élément' && t.itemId === a.id)!;
    expect(field).toMatchObject({ field: 'Responsable', text: 'Hélène Marchand', projectName: 'Rénovation', title: 'Préparer le dossier' });
    has('Commentaire', /helene marchand/);
    has('Case d’une liste', /MARCHAND Hélène/);
    has('Point de l’ordre du jour', /H\. Marchand/);
    has('Temps passé', /Jour : 16\/11\/2026 · Quantité : 2/);
    has('Fiche', /Hélène Marchand/);
    expect(found.some((t) => t.label.startsWith('Pièce jointe'))).toBe(true);
    expect(r.missing).toEqual([]);
    expect(r.groups.some((g) => g.key === 'journal')).toBe(true);
    expect(found.some((t) => /Marchandise/.test(t.text))).toBe(false);
    expect(r.total).toBe(r.groups.reduce((n, g) => n + g.total, 0));
  });

  it('une note privée se montre à l’écran et reste hors de l’export ; l’export chiffré se relit ; le Journal ne dit pas le nom', async () => {
    const { p, id } = await setup();
    const m = (await app.call('meetings.schedule', { projectId: p.id, title: 'Comité', date: '2026-10-01' })).meeting;
    db().run('INSERT INTO meeting_private_notes (meeting_id, agenda_id, text, updated_at) VALUES (?, ?, ?, ?)', m.id, '', 'Hélène Marchand hésite encore', '2026-10-01T08:00:00.000Z');
    const shown = await app.call('people.everything', { id });
    expect(shown.privateCount).toBe(1);
    expect(flat(shown).filter((t) => t.privateToStation).map((t) => t.text)).toEqual([expect.stringContaining('hésite encore')]);

    const out = join(env.workspacesDir, 'acces.posexport');
    await expect(app.call('people.exportEverything', { id, destination: out, password: 'court' })).rejects.toThrow();
    const w = await app.call('people.exportEverything', { id, destination: out, password: FILE_PASSWORD });
    expect(w).toMatchObject({ path: out, total: shown.total - 1, privateCount: 1, replaced: false });
    expect(readFileSync(out).includes('Marchand')).toBe(false);
    await expect(app.call('people.exportEverything', { id, destination: out, password: FILE_PASSWORD })).rejects.toMatchObject({ code: 'CONFLICT' });

    const page = join(env.workspacesDir, 'acces.html');
    await expect(app.call('people.openEverything', { path: out, password: `${FILE_PASSWORD}x`, destination: page })).rejects.toThrow(/Mot de passe incorrect/);
    await app.call('people.openEverything', { path: out, password: FILE_PASSWORD, destination: page });
    const html = readFileSync(page, 'utf8');
    expect(html).toContain('Hélène Marchand');
    expect(html).toContain('À relire par une personne');
    expect(html).not.toContain('hésite encore');
    expect(html).toContain('1 passage trouvé dans des notes privées');

    const e = db().get<{ data: string }>("SELECT data FROM events WHERE action = 'people.everything_exported'")!;
    expect(e.data).not.toMatch(/Marchand/);
  });

  it('une pièce qui ne peut pas être lue est dite, à l’écran et dans l’export', async () => {
    const { a, id } = await setup();
    await app.call('cardfile.add', { itemId: a.id, sourcePath: file('courrier.txt', 'Avis de Hélène Marchand') });
    const rel = db().get<{ p: string }>('SELECT relative_path AS p FROM card_files')!.p;
    writeFileSync(join(app.requireSession().info.directory, ...rel.split('/')), 'autre contenu');
    const r = await app.call('people.everything', { id });
    expect(r.missing).toEqual([expect.stringMatching(/^1 pièce jointe n’a pas pu être lue .*courrier\.txt\.$/)]);
  });

  it('le motif d’un gel, propre au poste, reste hors de l’export ; les deux listes de tables du poste sont d’accord', async () => {
    const { p, id } = await setup();
    await app.call('projects.close', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, kind: 'approved', comment: 'Fini' });
    await app.call('retention.hold', { projectId: p.id, reason: 'Contentieux avec Hélène Marchand' });
    const shown = flat(await app.call('people.everything', { id })).filter((t) => t.text.includes('Contentieux'));
    expect(shown).toHaveLength(2);
    expect(shown.every((t) => t.privateToStation)).toBe(true);
    expect([...STATION_ONLY_TABLES].filter((t) => !PRIVATE_TABLES.has(t) && !UNSCANNED_TABLES.has(t))).toEqual([]);
  });

  it('un autre export chiffré n’est pas ouvert comme une demande d’accès ; une personne inconnue est refusée', async () => {
    const data = join(env.workspacesDir, 'donnees.posexport');
    await app.call('backup.exportData', { destination: data, password: FILE_PASSWORD });
    await expect(app.call('people.openEverything', { path: data, password: FILE_PASSWORD, destination: join(env.workspacesDir, 'x.html') })).rejects.toThrow(/n’a pas été écrit par/);
    await expect(app.call('people.everything', { id: 'absente' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('chaque table de l’espace est classée, ou connue comme réglage', () => {
    // Une table nouvelle se classe dans `everything-labels.ts` (elle est lue de toute façon) ; un réglage s'ajoute ici.
    const settings =
<<<<<<< HEAD
      /^(automation_|board_|flow_due$|extension|links$|label_assignments$|provider_|portfolio_(criteria|scores|request_scores)$|recording_(audio_purges|retention_runs|settings)$|rule_|retention_|myday_(plan|timer)$|timesheets_(remaining|review_settings)$|trash_|ui_team_templates$|workcal_team|(document|template)_origin_marks$|document_template_links$|meeting_(minutes_choice|session_mark_refusals|spoken_marks)$|migration_resolutions$|ref_counters$|team_(scopes|writer|seens|ops|heads|purged|book|sent|looked|links|files_(sent|known|doubted)|review_(kept|read|redone)|notices_seen)$)/;
=======
      /^(automation_|board_|flow_due$|extension|links$|label_assignments$|provider_|portfolio_(criteria|scores|request_scores)$|recording_(audio_purges|retention_runs|settings)$|rule_|retention_|myday_(plan|timer)$|timesheets_(remaining|review_settings)$|trash_|ui_team_templates$|workcal_team|(document|template)_origin_marks$|document_template_links$|meeting_(minutes_choice|session_mark_refusals|spoken_marks)$|migration_resolutions$|ref_counters$|team_(scopes|writer|seens|ops|heads|purged|book|sent|looked|links|kept|given|files_(sent|known|doubted)|review_(kept|read|redone))$)/;
>>>>>>> origin/claude/project-thread-fqx0me
    const others = scanTables(db()).filter((t) => t.name !== 'events' && t.text.length > 0 && TABLE_WORDS[t.name] === undefined && !settings.test(t.name));
    expect(others.map((t) => t.name)).toEqual([]);
  });
});
