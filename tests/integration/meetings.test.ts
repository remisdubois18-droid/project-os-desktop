/**
 * Module Réunions via l'API réelle (SQLite temporaire) : préparation, tenue, propositions,
 * compte rendu, publication immuable, acceptation/rejet, persistance après réouverture.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const schedule = (title = 'Copil', date = '2026-10-10') => app.call('meetings.schedule', { projectId, title, date });

describe('planification et préparation (UC-29)', () => {
  it('planifie une réunion : un objet réunion unique, type par défaut, visible dans la liste', async () => {
    const m = await schedule();
    expect(m.meeting.ref).toBe('R-1');
    expect(m.meeting.fields.date_reunion).toBe('2026-10-10');
    expect(m.meetingType.key).toBe('generique');
    expect(m.editable).toEqual({ agenda: true, content: true });
    const items = await app.call('items.list', { projectId, typeKeys: ['reunion'] });
    expect(items.map((i) => i.id)).toEqual([m.meeting.id]);
    const list = await app.call('meetings.list', { projectId });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ date: '2026-10-10', category: 'todo', agendaCount: 0, pendingProposals: 0, minutesVersion: null });
    const hist = await app.call('history.list', { entityId: m.meeting.id });
    expect(hist.map((h) => h.action)).toEqual(['meetings.scheduled', 'created']);
  });

  it('refuse une réunion sans date (champ obligatoire de la méthode) sans rien écrire', async () => {
    await expect(app.call('meetings.schedule', { projectId, title: 'Sans date' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.schedule', { projectId, title: 'X', date: '2026-10-10', meetingType: 'inconnu' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.schedule', { projectId, title: 'X', date: '2026-10-10', typeKey: 'action' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toHaveLength(0);
  });

  it('propose un dossier issu des données réelles ; ordre du jour ordonné, lié aux objets, modifiable jusqu’à la tenue', async () => {
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-05' } });
    const d1 = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir l’hébergement' });
    const m = await schedule();
    const prep = await app.call('meetings.preparation', { meetingId: m.meeting.id });
    const overdue = prep.sections.find((s) => s.key === 'overdue')!;
    expect(overdue.entries).toMatchObject([{ itemId: a1.id, ref: 'A-1', inAgenda: false }]);
    expect(prep.sections.find((s) => s.key === 'decisions_pending')!.entries.map((e) => e.ref)).toEqual(['D-1']);

    const p1 = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: a1.id });
    expect(p1.title).toBe('A-1 — Recenser les besoins');
    const p2 = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Questions diverses' });
    const p3 = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: d1.id, title: 'Hébergement' });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: a1.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: m.meeting.id })).rejects.toMatchObject({ code: 'VALIDATION' });

    const moved = await app.call('meetings.moveAgendaPoint', { id: p3.id, direction: 'up' });
    expect(moved.map((p) => p.title)).toEqual(['A-1 — Recenser les besoins', 'Hébergement', 'Questions diverses']);
    const links = await app.call('links.list', { projectId, itemId: m.meeting.id, kind: 'meetings.agenda_item' });
    expect(links.map((l) => l.toId).sort()).toEqual([a1.id, d1.id].sort());
    const prep2 = await app.call('meetings.preparation', { meetingId: m.meeting.id });
    expect(prep2.sections.find((s) => s.key === 'overdue')!.entries[0]!.inAgenda).toBe(true);

    await app.call('meetings.removeAgendaPoint', { id: p3.id });
    expect(await app.call('links.list', { projectId, itemId: m.meeting.id, kind: 'meetings.agenda_item' })).toHaveLength(1);

    // Tenue : l'ordre du jour est figé, les notes restent modifiables.
    await app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' });
    const held = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(held.editable).toEqual({ agenda: false, content: true });
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Tardif' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(app.call('meetings.moveAgendaPoint', { id: p2.id, direction: 'up' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(app.call('meetings.updateAgendaPoint', { id: p2.id, title: 'Renommé' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    const noted = await app.call('meetings.updateAgendaPoint', { id: p2.id, notes: 'Rien à signaler.' });
    expect(noted.notes).toBe('Rien à signaler.');
  });

  it('gère une réunion créée hors du module (sans compléments) et refuse un objet qui n’est pas une réunion', async () => {
    const r = await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Créée depuis la liste', fields: { date_reunion: '2026-10-01' } });
    const d = await app.call('meetings.get', { meetingId: r.id });
    expect(d.meetingType.key).toBe('generique');
    expect(d.agenda).toEqual([]);
    await app.call('meetings.updateNotes', { meetingId: r.id, generalNotes: 'Notes' });
    expect((await app.call('meetings.get', { meetingId: r.id })).generalNotes).toBe('Notes');
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action' });
    await expect(app.call('meetings.get', { meetingId: a.id })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Cet élément n’est pas une réunion.' });
    await expect(app.call('meetings.get', { meetingId: 'inexistant' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('tenue de réunion (UC-30, sans audio)', () => {
  it('participants avec présence, notes, point incertain', async () => {
    const m = await schedule();
    const alex = await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Alex', attendance: 'present' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Dominique', role: 'DSI' });
    await expect(app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'alex' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const dom = (await app.call('meetings.get', { meetingId: m.meeting.id })).participants[1]!;
    expect(dom).toMatchObject({ name: 'Dominique', role: 'DSI', attendance: 'unknown' });
    await app.call('meetings.updateParticipant', { id: dom.id, attendance: 'excused' });
    await app.call('meetings.removeParticipant', { id: alex.id });
    await expect(app.call('meetings.updateParticipant', { id: dom.id, attendance: 'peut-être' as never })).rejects.toMatchObject({ code: 'VALIDATION' });

    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Planning' });
    const u = await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Livraison en mars ?', uncertain: true });
    expect(u).toMatchObject({ notes: 'Livraison en mars ?', uncertain: true });
    await app.call('meetings.updateNotes', { meetingId: m.meeting.id, generalNotes: 'Séance courte.' });
    const d = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(d.participants.map((x) => [x.name, x.attendance])).toEqual([['Dominique', 'excused']]);
    expect(d.generalNotes).toBe('Séance courte.');
  });

  it('copie les pièces jointes dans l’espace, avec empreinte, et les retire', async () => {
    const m = await schedule();
    const src = join(env.root, 'support.txt');
    writeFileSync(src, 'Support de séance');
    const att = await app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: src });
    expect(att.fileName).toBe('support.txt');
    expect(att.relativePath).toBe(`files/meetings/${m.meeting.id}/${att.id}-support.txt`);
    expect(att.absolutePath.startsWith(wsDir)).toBe(true);
    expect(readFileSync(att.absolutePath, 'utf8')).toBe('Support de séance');
    expect(att.sha256).toHaveLength(64);
    expect(att.size).toBe(Buffer.byteLength('Support de séance'));
    await expect(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: join(env.root, 'absent.txt') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: env.root })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('meetings.removeAttachment', { id: att.id });
    expect(existsSync(att.absolutePath)).toBe(false);
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).attachments).toEqual([]);
  });

  it('réunion annulée : contenu figé', async () => {
    const m = await schedule();
    await app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'annulee' });
    await expect(app.call('meetings.updateNotes', { meetingId: m.meeting.id, generalNotes: 'x' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'X' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).editable).toEqual({ agenda: false, content: false });
  });
});

describe('propositions, examen, intégration (UC-33, UC-34, UC-35)', () => {
  it('rien n’entre au registre avant validation ; acceptation modifiée, rejet motivé, provenance et liens', async () => {
    const m = await schedule();
    const point = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Recensement' });
    const pa = await app.call('meetings.createProposal', {
      meetingId: m.meeting.id,
      agendaId: point.id,
      targetTypeKey: 'action',
      title: 'Recenser les besoins',
      fields: { responsable: 'Alex', echeance: '2026-11-15' },
      excerpt: 'Alex recense les besoins pour mi-novembre.',
    });
    expect(pa.proposal).toMatchObject({ status: 'pending', sourceKind: 'meeting', sourceId: m.meeting.id, sourceExcerpt: 'Alex recense les besoins pour mi-novembre.' });
    expect(pa.agendaId).toBe(point.id);
    const pd = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'decision', title: 'Héberger en interne' });
    await expect(app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'reunion', title: 'Autre réunion' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'X', fields: { echeance: 'demain' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId, typeKeys: ['action', 'decision'] })).toHaveLength(0);
    expect((await app.call('meetings.list', { projectId }))[0]!.pendingProposals).toBe(2);

    // Rejet : motif obligatoire.
    await expect(app.call('meetings.rejectProposal', { id: pd.proposal.id, reason: '   ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const rejected = await app.call('meetings.rejectProposal', { id: pd.proposal.id, reason: 'Non arbitré en séance' });
    expect(rejected).toMatchObject({ status: 'rejected', decisionNote: 'Non arbitré en séance', decidedBy: 'Testeur' });

    // Acceptation avec modification de l'échéance.
    const { item } = await app.call('meetings.acceptProposal', { id: pa.proposal.id, overrides: { fields: { echeance: '2026-11-30' } } });
    expect(item.ref).toBe('A-1');
    expect(item.fields).toMatchObject({ responsable: 'Alex', echeance: '2026-11-30' });
    expect(item.origin).toMatchObject({ kind: 'proposal', sourceKind: 'meeting', sourceId: m.meeting.id, validatedBy: 'Testeur', modified: true });
    await expect(app.call('meetings.acceptProposal', { id: pa.proposal.id })).rejects.toMatchObject({ code: 'CONFLICT' });

    const detail = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(detail.produced.map((i) => i.ref)).toEqual(['A-1']);
    expect(detail.proposals.find((p) => p.proposal.id === pa.proposal.id)!.resultItem?.ref).toBe('A-1');

    // Même référence dans les listes du projet ; suggérée pour la réunion suivante.
    const r2 = await schedule('Copil 2', '2026-11-10');
    const prep = await app.call('meetings.preparation', { meetingId: r2.meeting.id });
    expect(prep.previousMeeting?.ref).toBe('R-1');
    expect(prep.sections.find((s) => s.key === 'previous_outputs')!.entries.map((e) => e.ref)).toEqual(['A-1']);
    expect(prep.sections.find((s) => s.key === 'open_actions')!.entries.map((e) => e.ref)).toEqual(['A-1']);
  });

  it('une décision acceptée est liée à la réunion (decided_in) ; alertes de doublon et de contradiction non bloquantes', async () => {
    const m = await schedule();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins des services' });
    const taken = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir l’hébergement', fields: { decideur: 'DGS', date_decision: '2026-09-01' } });
    await app.call('items.transition', { id: taken.id, rev: taken.rev, to: 'prise' });

    const check = await app.call('meetings.checkProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Recenser les besoins' });
    expect(check.map((a) => [a.kind, a.targetRef])).toEqual([['duplicate_item', 'A-1']]);

    const dup = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Recenser les besoins' });
    expect(dup.alerts.map((a) => a.kind)).toEqual(['duplicate_item']);
    const contra = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'decision', title: 'Choisir un autre hébergement' });
    expect(contra.alerts.map((a) => [a.kind, a.targetRef])).toEqual([['already_decided', 'D-1']]);
    const twin = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'decision', title: 'Choisir un autre hébergement' });
    expect(twin.alerts.map((a) => a.kind)).toEqual(['already_decided', 'duplicate_proposal']);

    // L'alerte n'empêche pas l'acceptation : l'humain arbitre.
    const { item } = await app.call('meetings.acceptProposal', { id: contra.proposal.id, note: 'Remplace D-1' });
    const decidedIn = await app.call('links.list', { projectId, itemId: item.id, kind: 'decided_in' });
    expect(decidedIn.map((l) => [l.fromId, l.toId])).toEqual([[item.id, m.meeting.id]]);
    const produced = await app.call('links.list', { projectId, itemId: item.id, kind: 'produced_by' });
    expect(produced).toHaveLength(1);
  });

  it('refuse d’examiner par le module une proposition qui ne vient pas d’une réunion', async () => {
    const p = await app.call('proposals.create', { projectId, sourceKind: 'import', targetTypeKey: 'action', payload: { title: 'Importée' } });
    await expect(app.call('meetings.acceptProposal', { id: p.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.rejectProposal', { id: p.id, reason: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('compte rendu (UC-32)', () => {
  it('brouillon par sections, correction, publication figée, nouvelle version motivée', async () => {
    const m = await schedule();
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Alex', attendance: 'present' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Budget' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Budget tenu.' });
    const prop = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Suivre le budget' });

    await expect(app.call('meetings.publishMinutes', { meetingId: m.meeting.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(draft.sections.map((s) => s.title)).toEqual(['Participants', 'Faits et échanges', 'Décisions et actions validées', 'Propositions en attente', 'Points incertains']);
    expect(draft.sections.find((s) => s.key === 'en_attente')!.body).toContain('Suivre le budget');

    const edited = await app.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: '1. Budget\n   Budget tenu, marge de 5 %.' }] });
    expect(edited.rev).toBe(draft.rev + 1);
    // L4.6 : une écriture à révision dépassée fusionne contre le texte mémorisé de la base — ici sans
    // modification, le résultat est le brouillon courant (rien d'écrasé, réponse idempotente).
    const noop = await app.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [] });
    expect(noop.rev).toBe(edited.rev);
    await expect(app.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: edited.rev, sections: [{ key: 'inconnue', body: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION' });

    const v1 = await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    expect(v1).toMatchObject({ version: 1, reason: null, publishedBy: 'Testeur' });
    expect(v1.sections.find((s) => s.key === 'faits')!.body).toContain('marge de 5 %');
    await expect(app.call('meetings.publishMinutes', { meetingId: m.meeting.id, reason: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });

    // La version publiée est figée par la base.
    const db = app.currentSession!.db;
    expect(() => db.run('UPDATE meeting_minutes SET sections = ? WHERE id = ?', '[]', v1.id)).toThrow(/IMMUTABLE/);
    expect(() => db.run('DELETE FROM meeting_minutes WHERE id = ?', v1.id)).toThrow(/IMMUTABLE/);

    // Correction : régénération après acceptation, nouvelle version motivée.
    await app.call('meetings.acceptProposal', { id: prop.proposal.id });
    const regenerated = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(regenerated.sections.find((s) => s.key === 'valide')!.body).toContain('A-1 [Action] Suivre le budget');
    expect(regenerated.sections.find((s) => s.key === 'en_attente')!.body).toBe('Aucun élément.');
    await expect(app.call('meetings.publishMinutes', { meetingId: m.meeting.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    const v2 = await app.call('meetings.publishMinutes', { meetingId: m.meeting.id, reason: 'Ajout de l’action validée' });
    expect(v2).toMatchObject({ version: 2, reason: 'Ajout de l’action validée' });
    const detail = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(detail.minutesVersions.map((v) => v.version)).toEqual([1, 2]);
    expect(detail.minutesVersions[0]!.sections.find((s) => s.key === 'faits')!.body).toContain('marge de 5 %');
    expect((await app.call('meetings.list', { projectId }))[0]!.minutesVersion).toBe(2);
  });

  it('types de réunion configurables par la méthode (bloc modules.meetings)', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, key: 'user.test_reunions', name: 'Test réunions' });
    const block = {
      meetingTypes: [
        { key: 'copil', label: 'Comité de pilotage', sections: [{ key: 'releve', kind: 'validated', title: 'Relevé de décisions' }, { key: 'incertain', kind: 'uncertain', title: 'À confirmer' }], agenda: ['Météo du projet', 'Arbitrages'] },
        { key: 'point', label: 'Point d’équipe', sections: [{ key: 'notes', kind: 'facts', title: 'Notes' }] },
      ],
    };
    expect((await app.call('meetings.validateConfig', { block })).issues).toEqual([]);
    expect((await app.call('meetings.validateConfig', { block: { meetingTypes: [] } })).issues).not.toEqual([]);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, modules: { meetings: block } } });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const pid = (await app.call('projects.create', { name: 'Configuré', methodKey: draft.key })).id;
    const config = await app.call('meetings.config', { projectId: pid });
    expect(config.source).toBe('method');
    expect(config.config.meetingTypes.map((t) => t.key)).toEqual(['copil', 'point']);

    const copil = await app.call('meetings.schedule', { projectId: pid, title: 'Copil', date: '2026-10-10' });
    expect(copil.meetingType.key).toBe('copil');
    expect(copil.agenda.map((p) => p.title)).toEqual(['Météo du projet', 'Arbitrages']);
    const gen = await app.call('meetings.generateMinutes', { meetingId: copil.meeting.id });
    expect(gen.sections.map((s) => s.title)).toEqual(['Relevé de décisions', 'À confirmer']);

    const point = await app.call('meetings.schedule', { projectId: pid, title: 'Point', date: '2026-10-11', meetingType: 'point' });
    expect(point.agenda).toEqual([]);
    const changed = await app.call('meetings.setMeetingType', { meetingId: point.meeting.id, meetingType: 'copil' });
    expect(changed.meetingType.label).toBe('Comité de pilotage');
    await expect(app.call('meetings.setMeetingType', { meetingId: point.meeting.id, meetingType: 'x' })).rejects.toMatchObject({ code: 'VALIDATION' });

    // Le projet de la méthode fournie garde la configuration par défaut.
    expect((await app.call('meetings.config', { projectId })).source).toBe('default');
  });
});

describe('persistance', () => {
  it('tout est conservé après fermeture et réouverture de l’espace', async () => {
    const m = await schedule();
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Alex', attendance: 'present' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Budget' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Note', uncertain: true });
    const src = join(env.root, 'pj.txt');
    writeFileSync(src, 'PJ');
    await app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: src });
    const prop = await app.call('meetings.createProposal', { meetingId: m.meeting.id, agendaId: p.id, targetTypeKey: 'action', title: 'Faire', excerpt: 'Note' });
    await app.call('meetings.acceptProposal', { id: prop.proposal.id });
    await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    const before = await app.call('meetings.get', { meetingId: m.meeting.id });

    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    const after = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(after).toEqual(before);
    expect(after.attachments).toHaveLength(1);
    expect(readFileSync(after.attachments[0]!.absolutePath, 'utf8')).toBe('PJ');
    expect(after.produced.map((i) => i.ref)).toEqual(['A-1']);
  });
});
