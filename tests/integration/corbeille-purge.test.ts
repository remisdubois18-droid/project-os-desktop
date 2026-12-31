/**
 * Corbeille commune et suppression définitive (audit du 2026-12-11, DATA-03, DATA-05, US-015, US-016 ; D-326), sur l'API réelle :
 * points d'avancement et sondages passent par la corbeille et se restaurent avec leur contenu ; une suppression définitive efface
 * l'objet et tout ce qui lui appartient, dans la base (balayage de toutes les colonnes de toutes les tables), dans le journal (jeton,
 * suite gardée) et sur le disque.
 */
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { reportsMigrations } from '../../src/backend/modules/reports/migrations';
import { fromTemplate } from '../../src/core/surveys';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const Q = { ...fromTemplate('satisfaction'), title: 'Satisfaction Zorglub' };

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let dir: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet test', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;

/** Toutes les cellules texte de toutes les tables qui contiennent l'un des motifs (hors `trash_purges`). */
function residue(patterns: readonly string[]): string[] {
  const out: string[] = [];
  const tables = db().all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  for (const t of tables) {
    const cols = db().all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t.name).map((c) => c.name);
    for (const c of cols) {
      // L'identifiant d'entité d'un événement effacé reste (jeton aléatoire sans lien, suite du journal gardée) : seul son contenu part.
      if (t.name === 'events' && c === 'entity_id') continue;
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

describe('points d’avancement et sondages passent par la corbeille (DATA-03)', () => {
  it('un point supprimé est dans la corbeille, restauré avec son contenu, puis effacé définitivement', async () => {
    const r = await app.call('report.create', { projectId, reportDate: '2026-12-01', weather: 'watch', weatherNote: 'Note du comité Zorglub' });
    await app.call('report.remove', { id: r.id });
    expect((await app.call('report.list', { projectId })).map((x) => x.id)).not.toContain(r.id);
    const trash = await app.call('trash.list', { projectId });
    expect(trash).toEqual([expect.objectContaining({ kind: 'report', id: r.id, typeLabel: 'Point d’avancement', deletedBy: 'Testeur' })]);

    await app.call('trash.restore', { kind: 'report', id: r.id });
    const back = await app.call('report.get', { id: r.id });
    expect(back).toMatchObject({ id: r.id, weather: 'watch', weatherNote: 'Note du comité Zorglub' });
    expect(await app.call('trash.list', { projectId })).toEqual([]);

    await app.call('report.remove', { id: r.id });
    const res = await app.call('trash.purge', { projectId, targets: [{ kind: 'report', id: r.id }] });
    expect(res.purged).toEqual([{ kind: 'report', count: 1 }]);
    expect(residue([r.id, 'Zorglub'])).toEqual([]);
  });

  it('un sondage retiré garde ses réponses en corbeille, revient avec elles, puis est effacé définitivement', async () => {
    const s = await app.call('survey.create', { projectId, mode: 'named', questionnaire: Q });
    const opened = await app.call('survey.open', { id: s.id, rev: s.rev });
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Bérénice Zorglub', answers: { note: 4, duree: true, commentaire: 'Très bien' } });
    const cur = await app.call('survey.get', { id: s.id });
    await app.call('survey.remove', { id: s.id, rev: cur.rev });
    expect((await app.call('survey.list', { projectId })).map((x) => x.id)).not.toContain(s.id);
    expect((await app.call('trash.list', { projectId })).map((e) => [e.kind, e.title])).toEqual([['survey', 'Satisfaction Zorglub']]);

    await app.call('trash.restore', { kind: 'survey', id: s.id });
    expect((await app.call('survey.responses', { surveyId: s.id })).map((x) => x.respondentName)).toEqual(['Bérénice Zorglub']);
    expect(opened.state).toBe('open');

    const again = await app.call('survey.get', { id: s.id });
    await app.call('survey.remove', { id: s.id, rev: again.rev });
    await app.call('trash.empty', { projectId });
    expect(residue([s.id, 'Zorglub'])).toEqual([]);
  });
});

describe('suppression définitive (DATA-05)', () => {
  it('refuse un objet qui n’est pas dans la corbeille, sans rien effacer', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Vivant' });
    await expect(app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.id }] })).rejects.toThrow(/déjà dans la corbeille/);
    expect((await app.call('items.get', { id: a.id })).title).toBe('Vivant');
  });

  it('efface un élément et tout ce qui lui appartient : base, journal (jeton, suite gardée), fichiers', async () => {
    const simpleId = projectId;
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    projectId = (await app.call('projects.create', { name: 'Pilotage', methodKey: 'exemple.simple_pilotage' })).id;
    const A = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action Zorglub', fields: { responsable: 'Personne Témoin' } });
    const B = await app.call('items.create', { projectId, typeKey: 'action', title: 'Voisine' });
    const [premier] = (await app.call('comment.add', { itemId: A.id, text: 'Commentaire Zorglub' })).comments;
    await app.call('comment.add', { itemId: A.id, text: 'Réponse Zorglub', replyTo: premier!.id });
    await app.call('comment.settle', { id: premier!.id, settled: true });
    await app.call('checklist.add', { itemId: A.id, text: 'Case Zorglub' });
    const labels = await app.call('label.create', { projectId, name: 'Étiquette', color: 'bleu' });
    await app.call('label.attach', { itemId: A.id, labelId: labels.labels[0]!.id });
    await app.call('links.create', { projectId, fromId: B.id, toId: A.id, kind: 'depends_on' });
    await app.call('cardfile.add', { itemId: A.id, sourcePath: file('piece-zorglub.txt', 'Contenu Zorglub unique 1') });
    const zorglub = (await app.call('people.add', { name: 'Personne Témoin' })).people[0]!.id;
    await app.call('timesheets.setFor', { projectId, personId: zorglub, entries: [{ itemId: A.id, day: '2026-11-16', quantity: 2 }] });
    await app.call('resources.assign', { projectId, itemId: A.id, parts: [{ personId: zorglub, percent: 40 }] });
    await app.call('baselines.capture', { projectId, label: 'Référence' });
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Réunion Zorglub', date: '2026-10-01' })).meeting;
    // Un participant est une fiche de la liste des personnes (D-319), commune à l'espace : elle reste ; seule sa présence à la réunion part.
    await app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Participant Témoin', role: 'Invité' });
    await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Point Zorglub' });
    await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: file('annexe-zorglub.txt', 'Contenu Zorglub unique 2') });
    await app.call('recordings.setNotice', { notice: { purpose: 'CR', controller: 'Direction', recipients: 'Membres', contact: 'p@x.invalid', other: '' } });
    await app.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: file('Zorglub.wav', 'RIFF....WAVEfmt ' + 'x'.repeat(4096)) });
    const doc = (await app.call('documents.importFile', { projectId: simpleId, typeKey: 'document', sourcePath: file('note-zorglub.txt', 'Contenu Zorglub unique 3'), title: 'Note Zorglub' })).item;

    const events = () => db().all<{ seq: number }>('SELECT seq FROM events ORDER BY seq').map((e) => e.seq);
    for (const id of [A.id, meeting.id, doc.id]) {
      const it = await app.call('items.get', { id });
      await app.call('items.delete', { id, rev: it.rev });
    }
    const seqBefore = events();
    const filesBefore = db()
      .all<{ p: string }>('SELECT relative_path AS p FROM card_files UNION ALL SELECT relative_path FROM meeting_attachments UNION ALL SELECT relative_path FROM document_versions UNION ALL SELECT file_path FROM recordings')
      .map((r) => r.p);
    expect(filesBefore).toHaveLength(4);
    const shas = db().all<{ s: string }>('SELECT sha256 AS s FROM card_files UNION ALL SELECT sha256 FROM meeting_attachments UNION ALL SELECT sha256 FROM document_versions').map((r) => r.s);
    const store = join(dir, 'files', '.contents');

    // Avant : l'élément et la réunion sont cités par de nombreuses tables (sans quoi l'essai ne prouverait rien).
    const tablesBefore = new Set(residue([A.id, meeting.id, doc.id, 'Zorglub']).map((r) => r.split('.')[0]));
    for (const t of ['items', 'events', 'card_comments', 'card_comment_threads', 'checklist_items', 'label_assignments', 'card_files', 'links', 'timesheets_entries', 'resources_assignments', 'project_baselines', 'meeting_details', 'meeting_participants', 'meeting_agenda', 'meeting_attachments', 'recordings', 'recording_consents', 'document_details', 'document_versions']) {
      expect(tablesBefore, t).toContain(t);
    }

    const found = async () => (await app.call('search.run', { query: 'Zorglub', includeTrash: true })).total;
    expect(await found()).toBeGreaterThan(0);
    const res = await app.call('trash.empty', { projectId });
    expect(res.purged).toEqual([{ kind: 'item', count: 2 }]);
    const resDoc = await app.call('trash.empty', { projectId: simpleId });
    expect(resDoc.purged).toEqual([{ kind: 'item', count: 1 }]);
    expect(resDoc.filesLeft).toEqual([]);
    expect(res.filesLeft).toEqual([]);
    expect(res.events).toBeGreaterThan(5);
    // La recherche plein texte ne retrouve plus rien, corbeille comprise.
    expect(await found()).toBe(0);
    expect(residue([A.id, meeting.id, doc.id, rec.id, 'Zorglub', ...shas])).toEqual([]);
    for (const sha of shas) expect(existsSync(join(store, sha)), sha).toBe(false);
    for (const p of filesBefore) expect(existsSync(join(dir, ...p.split('/')))).toBe(false);

    // Journal : aucune ligne perdue, un événement de plus (la suppression définitive), les lignes effacées gardent leur place.
    const after = events();
    expect(after.slice(0, seqBefore.length)).toEqual(seqBefore);
    expect(after.length).toBeGreaterThan(seqBefore.length);
    const erased = db().all<{ data: string; changes: string }>("SELECT data, changes FROM events WHERE data LIKE '{\"purged\":%'");
    expect(erased.length).toBe(res.events + resDoc.events);
    expect(erased.every((e) => e.changes === '[]' && [res.purgeId, resDoc.purgeId].includes(JSON.parse(e.data).purged))).toBe(true);
    // Protections d'ajout seul rétablies.
    expect(() => db().run('DELETE FROM events WHERE seq = ?', after[0])).toThrow(/IMMUTABLE/);
    expect(() => db().run("UPDATE events SET data = '{}' WHERE seq = ?", after[0])).toThrow(/IMMUTABLE/);
    // La voisine reste, sans le lien.
    expect((await app.call('items.get', { id: B.id })).title).toBe('Voisine');
    expect(await app.call('links.list', { projectId, itemId: B.id, includeIncoming: true })).toEqual([]);
    // Historique : la suppression définitive se lit sur le projet.
    const hist = await app.call('history.list', { entityId: projectId });
    expect(hist.some((h) => h.action === 'purged')).toBe(true);
  });

  it('efface aussi la prochaine action et la prochaine réunion gardées par un point d’avancement', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Dossier Zorglub', fields: { echeance: day(3) } });
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Entretien Zorglub', date: day(2) })).meeting;
    const point = await app.call('report.create', { projectId, reportDate: day(0), weather: 'good', weatherNote: '' });
    const frozen = () => JSON.parse(db().get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', point.id)!.snapshot).frozen;
    expect(frozen()).toMatchObject({ nextAction: { id: action.id }, nextMeeting: { id: meeting.id } });

    for (const id of [action.id, meeting.id]) await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
    await app.call('trash.empty', { projectId });
    expect(frozen()).toMatchObject({ nextAction: null, nextMeeting: null });
    expect(residue([action.id, meeting.id, 'Zorglub'])).toEqual([]);
    expect((await app.call('report.get', { id: point.id })).id).toBe(point.id);
  });

  it('un point gardé par une version d’avant perd à l’ouverture le titre d’un élément déjà effacé, et lui seul', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const gone = await app.call('items.create', { projectId, typeKey: 'action', title: 'Dossier Zorglub', fields: { echeance: day(3) } });
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Comité vivant', date: day(2) })).meeting;
    const point = await app.call('report.create', { projectId, reportDate: day(0), weather: 'good', weatherNote: '' });
    const kept = db().get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', point.id)!.snapshot;
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    await app.call('trash.empty', { projectId });
    // Cliché tel que l'ancienne suppression définitive le laissait : listes nettoyées, prochaine action encore là.
    const before = JSON.parse(kept);
    db().run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify({ ...before, items: before.items.filter((i: { id: string }) => i.id !== gone.id) }), point.id);
    const migration = reportsMigrations.find((m) => m.id === 'reports.0005_purged_next')!;
    migration.up(db());
    const { frozen } = JSON.parse(db().get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', point.id)!.snapshot);
    expect(frozen.nextAction).toBeNull();
    expect(frozen.nextMeeting).toMatchObject({ id: meeting.id, title: 'Comité vivant' });
    expect(residue(['Zorglub'])).toEqual([]);
  });

  it('efface un élément né d’une proposition de réunion ; la réunion vivante perd seulement cette liaison', async () => {
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Réunion vivante', date: '2026-10-01' })).meeting;
    const p1 = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action issue Zorglub' });
    const p2 = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Autre proposition' });
    const { item } = await app.call('meetings.acceptProposal', { id: p1.proposal.id });
    await app.call('items.delete', { id: item.id, rev: (await app.call('items.get', { id: item.id })).rev });
    const res = await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: item.id }] });
    expect(res.purged).toEqual([{ kind: 'item', count: 1 }]);
    expect(residue([item.id, 'Action issue Zorglub'])).toEqual([]);
    // La réunion et son autre proposition restent.
    const left = db().all<{ proposal_id: string }>('SELECT proposal_id FROM meeting_proposals WHERE meeting_id = ?', meeting.id).map((r) => r.proposal_id);
    expect(left).toEqual([p2.proposal.id]);
    expect((await app.call('items.get', { id: meeting.id })).title).toBe('Réunion vivante');
  });

  it('n’efface jamais un fichier hors du dossier de l’objet effacé ni à travers un lien', async () => {
    const A = await app.call('items.create', { projectId, typeKey: 'action', title: 'À effacer' });
    const B = await app.call('items.create', { projectId, typeKey: 'action', title: 'Vivante' });
    await app.call('cardfile.add', { itemId: B.id, sourcePath: file('vivante.txt', 'Contenu vivant') });
    const liveRel = db().get<{ p: string }>('SELECT relative_path AS p FROM card_files WHERE item_id = ?', B.id)!.p;
    // Ligne empoisonnée : la pièce de A désigne le fichier de B, puis la base de l'espace.
    await app.call('cardfile.add', { itemId: A.id, sourcePath: file('a.txt', 'Contenu A') });
    db().run('UPDATE card_files SET relative_path = ? WHERE item_id = ?', liveRel, A.id);
    // Dossier de A remplacé par un lien vers un dossier extérieur.
    const outside = join(env.workspacesDir, 'dehors');
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, 'garde.txt'), 'à garder');
    const C = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lien' });
    await app.call('cardfile.add', { itemId: C.id, sourcePath: file('c.txt', 'Contenu C') });
    const cRel = db().get<{ p: string }>('SELECT relative_path AS p FROM card_files WHERE item_id = ?', C.id)!.p;
    const cDir = join(dir, 'files', 'cards', C.id);
    const { rmSync } = await import('node:fs');
    rmSync(cDir, { recursive: true, force: true });
    symlinkSync(outside, cDir, 'junction');
    db().run('UPDATE card_files SET relative_path = ? WHERE item_id = ?', `files/cards/${C.id}/garde.txt`, C.id);
    expect(cRel).toContain(C.id);
    for (const id of [A.id, C.id]) await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: A.id }, { kind: 'item', id: C.id }] });
    expect(readFileSync(join(dir, ...liveRel.split('/')), 'utf8')).toBe('Contenu vivant');
    expect(readFileSync(join(outside, 'garde.txt'), 'utf8')).toBe('à garder');
    expect((await app.call('items.get', { id: B.id })).title).toBe('Vivante');
  });

  it('refuse une suppression définitive pendant un lot ouvert, sans rien effacer', async () => {
    const A = await app.call('items.create', { projectId, typeKey: 'action', title: 'En corbeille' });
    await app.call('items.delete', { id: A.id, rev: (await app.call('items.get', { id: A.id })).rev });
    const lot = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    const r = await app.invoke('trash.purge', { projectId, targets: [{ kind: 'item', id: A.id }] }, { batch: lot.data.id });
    expect(r).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    await app.invoke('batch.abort', { id: lot.data.id }, { batch: lot.data.id });
    expect(db().get('SELECT 1 AS x FROM items WHERE id = ?', A.id)).toBeTruthy();
  });
});
