/**
 * D-379 (audit du 16/12/2026, DATA-N07, chantier C4) — effacement définitif d'un projet supprimé, sur l'API réelle.
 *
 * Critères d'acceptation : après l'effacement, plus aucune ligne ni aucun texte du projet dans aucune table (balayage complet de
 * toutes les colonnes), plus aucun fichier, recherche vide, code réutilisable, Journal sans trou (lignes gardées, contenu
 * remplacé par un jeton), protections d'ajout seul rétablies, autre projet intact ; un échec au milieu : tout ou rien. La
 * corbeille d'un projet supprimé se vide.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let dir: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS', password: 'essai-chiffrement', rememberOnStation: true });
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;

/** Cellules texte de toutes les tables qui contiennent l'un des motifs (l'identifiant d'entité d'un événement effacé reste). */
function residue(patterns: readonly string[]): string[] {
  const out: string[] = [];
  const tables = db().all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  for (const t of tables) {
    const cols = db().all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t.name).map((c) => c.name);
    for (const c of cols) {
      if (t.name === 'events' && (c === 'entity_id' || c === 'project_id')) continue;
      for (const p of patterns) {
        const n = db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t.name}" WHERE instr(CAST("${c}" AS TEXT), ?) > 0`, p)!.n;
        if (n > 0) out.push(`${t.name}.${c} (${p}) ×${n}`);
      }
    }
  }
  return out;
}

function file(name: string, content: string): string {
  const d = join(env.workspacesDir, 'sources');
  mkdirSync(d, { recursive: true });
  const p = join(d, name);
  writeFileSync(p, content);
  return p;
}

/** Projet riche : éléments, commentaires, cases, étiquettes, liens (dont un vers un autre projet), pièces, temps, réunion, document. */
async function richProject() {
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const keep = await app.call('projects.create', { name: 'Projet gardé', methodKey: 'builtin.simple' });
  const kept = await app.call('items.create', { projectId: keep.id, typeKey: 'action', title: 'Action gardée' });
  const p = await app.call('projects.create', { name: 'Projet Zorglub', code: 'ZRG', methodKey: 'exemple.simple_pilotage' });
  const A = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action Zorglub', fields: { responsable: 'Personne Témoin' } });
  const B = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Voisine Zorglub' });
  const [premier] = (await app.call('comment.add', { itemId: A.id, text: 'Commentaire Zorglub' })).comments;
  await app.call('comment.settle', { id: premier!.id, settled: true });
  await app.call('checklist.add', { itemId: A.id, text: 'Case Zorglub' });
  const labels = await app.call('label.create', { projectId: p.id, name: 'Étiquette Zorglub', color: 'bleu' });
  await app.call('label.attach', { itemId: A.id, labelId: labels.labels[0]!.id });
  await app.call('links.create', { projectId: p.id, fromId: B.id, toId: A.id, kind: 'depends_on' });
  await app.call('cardfile.add', { itemId: A.id, sourcePath: file('piece-zorglub.txt', 'Contenu Zorglub unique 1') });
  const person = (await app.call('people.add', { name: 'Personne Témoin' })).people[0]!.id;
  await app.call('timesheets.setFor', { projectId: p.id, personId: person, entries: [{ itemId: A.id, day: '2026-11-16', quantity: 2 }] });
  await app.call('resources.assign', { projectId: p.id, itemId: A.id, parts: [{ personId: person, percent: 40 }] });
  await app.call('baselines.capture', { projectId: p.id, label: 'Référence Zorglub' });
  const meeting = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion Zorglub', date: '2026-10-01' })).meeting;
  await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Point Zorglub' });
  await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: file('annexe-zorglub.txt', 'Contenu Zorglub unique 2') });
  const report = await app.call('report.create', { projectId: p.id, reportDate: '2026-12-01', weather: 'watch', weatherNote: 'Météo Zorglub' });
  // Portefeuille (tables de l'espace) : demande devenue le projet, classement, notes, arbitrage qui cite les deux projets.
  const crit = await app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 2, direction: 'higher_better', position: 0 });
  const prog = await app.call('portfolio.saveProgram', { name: 'Programme témoin' });
  await app.call('portfolio.classifyProject', { projectId: p.id, programId: prog.id, direction: 'Direction témoin' });
  await app.call('portfolio.setScore', { projectId: p.id, criterionId: crit.id, score: 5 });
  await app.call('portfolio.setScore', { projectId: keep.id, criterionId: crit.id, score: 2 });
  const d = await app.call('portfolio.createRequest', { title: 'Demande témoin' });
  const q = await app.call('portfolio.setRequestScore', { id: d.id, criterionId: crit.id, score: 4 });
  const ok = await app.call('portfolio.decideRequest', { id: d.id, rev: q.rev, outcome: 'accepted', note: 'Accord.' });
  await app.call('portfolio.convertRequest', { id: d.id, rev: ok.rev, projectId: p.id });
  await app.call('portfolio.recordArbitration', {
    title: 'Comité témoin', decidedOn: '2026-12-14', decision: 'Arbitrage rendu.',
    projects: [{ projectId: p.id, note: 'Note Zorglub' }, { projectId: keep.id, note: 'Gardé' }],
  });
  // Import d'un tableau : le fichier source est conservé sous files/imports/<lot>/.
  const csv = file('import-zorglub.csv', 'Titre\nImportée Zorglub\n');
  const pv = await app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action' });
  const settings = { mapping: pv.columns.map((c) => (c.header === 'Titre' ? 'title' : '')) };
  const pv2 = await app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action', settings });
  await app.call('imports.execute', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action', settings, fingerprint: pv2.fingerprint });
  // Un élément déjà en corbeille dans le projet.
  const T = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Corbeille Zorglub' });
  await app.call('items.delete', { id: T.id, rev: (await app.call('items.get', { id: T.id })).rev });
  return { keep, kept, p, A, B, meeting, report };
}

describe('D-379 : effacer définitivement un projet supprimé', () => {
  it('efface tout le projet : base, fichiers, recherche, code libéré, Journal sans trou, protections rétablies', async () => {
    const { keep, kept, p, A, B, meeting, report } = await richProject();
    const ids = [p.id, A.id, B.id, meeting.id, report.id];
    const files = db().all<{ p: string }>('SELECT relative_path AS p FROM card_files UNION ALL SELECT relative_path FROM meeting_attachments').map((r) => r.p);
    expect(files).toHaveLength(2);
    // Fichier importé : gardé chiffré, sous son empreinte (D-500).
    const imported = fichierGarde(app.requireSession(), db().get<{ h: string }>('SELECT file_sha256 AS h FROM import_batches')!.h);
    expect(existsSync(imported)).toBe(true);
    for (const f of files) expect(existsSync(join(dir, ...f.split('/'))), f).toBe(true);
    // Avant : le projet est cité par de nombreuses tables (sinon l'essai ne prouve rien).
    const before = new Set(residue([...ids, 'Zorglub']).map((r) => r.split('.')[0]));
    for (const t of ['projects', 'items', 'card_comments', 'card_comment_threads', 'checklist_items', 'labels', 'card_files', 'links', 'timesheets_entries', 'project_baselines', 'meeting_details', 'meeting_attachments', 'progress_reports']) {
      expect(before, t).toContain(t);
    }
    const seqBefore = db().all<{ seq: number }>('SELECT seq FROM events ORDER BY seq').map((e) => e.seq);
    const found = async () => (await app.call('search.run', { query: 'Zorglub', includeTrash: true })).total;
    expect(await found()).toBeGreaterThan(0);

    // Refus : projet non supprimé, puis nom mal tapé.
    await expect(app.call('trash.purgeProject', { projectId: p.id, confirmName: 'Projet Zorglub' })).rejects.toThrow(/Seul un projet supprimé/);
    const cur = await app.call('projects.get', { id: p.id });
    await app.call('projects.delete', { id: p.id, rev: cur.project.rev });
    await expect(app.call('trash.purgeProject', { projectId: p.id, confirmName: 'Projet Zorglu' })).rejects.toThrow(/Le nom saisi/);
    expect(db().get('SELECT 1 AS x FROM projects WHERE id = ?', p.id)).toBeTruthy();

    const res = await app.call('trash.purgeProject', { projectId: p.id, confirmName: ' Projet Zorglub ' });
    expect(res.items).toBe(5);
    expect(res.rows).toBeGreaterThan(10);
    expect(res.filesLeft).toEqual([]);
    expect(res.events).toBeGreaterThan(10);

    // Base : aucun texte ni aucun identifiant du projet, nulle part.
    expect(residue([...ids, 'Zorglub', 'ZRG'])).toEqual([]);
    // Fichiers : partis, dossiers des objets compris.
    expect(existsSync(imported)).toBe(false);
    for (const f of files) expect(existsSync(join(dir, ...f.split('/'))), f).toBe(false);
    expect(existsSync(join(dir, 'files', 'cards', A.id))).toBe(false);
    expect(existsSync(join(dir, 'files', 'meetings', meeting.id))).toBe(false);
    // Recherche vide, corbeille comprise.
    expect(await found()).toBe(0);
    // Code libre.
    expect((await app.call('projects.create', { name: 'Nouveau', code: 'ZRG', methodKey: 'builtin.simple' })).code).toBe('ZRG');
    // Journal : aucune ligne perdue ; une trace de l'espace, sans nom.
    const after = db().all<{ seq: number }>('SELECT seq FROM events ORDER BY seq').map((e) => e.seq);
    expect(after.slice(0, seqBefore.length)).toEqual(seqBefore);
    const trace = db().get<{ project_id: string | null; data: string }>("SELECT project_id, data FROM events WHERE action = 'project_purged'")!;
    expect(trace.project_id).toBeNull();
    expect(JSON.parse(trace.data)).toMatchObject({ purgeId: res.purgeId, items: 5, summary: expect.stringContaining('effacé définitivement') });
    // Protections d'ajout seul rétablies.
    expect(() => db().run('DELETE FROM events WHERE seq = ?', after[0])).toThrow(/IMMUTABLE/);
    // L'autre projet est intact.
    expect((await app.call('items.get', { id: kept.id })).title).toBe('Action gardée');
    expect((await app.call('projects.get', { id: keep.id })).project.name).toBe('Projet gardé');
    expect(db().all('PRAGMA foreign_key_check')).toEqual([]);
    // Portefeuille : la demande revient à « acceptée », l'arbitrage garde l'autre projet.
    expect((await app.call('portfolio.requests')).requests.map((r) => [r.title, r.status])).toEqual([['Demande témoin', 'accepted']]);
    const [arb] = await app.call('portfolio.arbitrations', {});
    expect(arb!.projects.map((x) => x.name)).toEqual(['Projet gardé']);
    expect(arb!.inputs.priorities.map((x) => x.name)).toEqual(['Projet gardé']);
  });

  it('refuse un projet supprimé clôturé, sans rien effacer', async () => {
    const p = await app.call('projects.create', { name: 'Clos', methodKey: 'builtin.simple' });
    db().run("UPDATE projects SET status = 'closed' WHERE id = ?", p.id);
    const cur = await app.call('projects.get', { id: p.id });
    await app.call('projects.delete', { id: p.id, rev: cur.project.rev });
    await expect(app.call('trash.purgeProject', { projectId: p.id, confirmName: 'Clos' })).rejects.toThrow(/clôturé ou archivé/);
    expect(db().get('SELECT 1 AS x FROM projects WHERE id = ?', p.id)).toBeTruthy();
  });

  it('tout ou rien : un échec au milieu laisse le projet entier et les protections en place', async () => {
    const { p, A } = await richProject();
    const cur = await app.call('projects.get', { id: p.id });
    await app.call('projects.delete', { id: p.id, rev: cur.project.rev });
    const counts = () => db().get<{ n: number }>('SELECT (SELECT COUNT(*) FROM items) + (SELECT COUNT(*) FROM card_comments) + (SELECT COUNT(*) FROM events) AS n')!.n;
    const n0 = counts();
    // Panne simulée : un déclencheur refuse l'effacement des commentaires (après celui d'autres tables).
    db().exec("CREATE TRIGGER essai_panne BEFORE DELETE ON card_comments BEGIN SELECT RAISE(ABORT, 'panne simulée'); END;");
    await expect(app.call('trash.purgeProject', { projectId: p.id, confirmName: 'Projet Zorglub' })).rejects.toBeTruthy();
    db().exec('DROP TRIGGER essai_panne');
    expect(counts()).toBe(n0);
    expect((await app.call('items.get', { id: A.id })).title).toBe('Action Zorglub');
    expect(existsSync(join(dir, 'files', 'cards', A.id))).toBe(true);
    expect(() => db().run('DELETE FROM events WHERE seq = 1')).toThrow(/IMMUTABLE/);
  });

  it('la corbeille d’un projet supprimé se vide', async () => {
    const p = await app.call('projects.create', { name: 'Avec corbeille', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Jetée' });
    await app.call('items.delete', { id: a.id, rev: (await app.call('items.get', { id: a.id })).rev });
    const cur = await app.call('projects.get', { id: p.id });
    await app.call('projects.delete', { id: p.id, rev: cur.project.rev });
    const res = await app.call('trash.empty', { projectId: p.id });
    expect(res.purged).toEqual([{ kind: 'item', count: 1 }]);
  });
});
