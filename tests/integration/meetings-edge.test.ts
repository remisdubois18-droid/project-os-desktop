/**
 * Module Réunions — parcours difficiles via l'API réelle : réunion tenue ou annulée, correction d'un
 * compte rendu publié, échec de copie d'une pièce jointe, réouverture au milieu d'un brouillon,
 * propositions proches ou contradictoires, provenance d'une action validée, exemples de types.
 */
import { existsSync, mkdirSync, readdirSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MAX_ATTACHMENT_BYTES } from '../../src/backend/modules/meetings/service-support';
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
const reopen = async () => {
  app.dispose();
  app = env.makeApp();
  await app.call('workspace.open', { directory: wsDir });
};
const meetingEvents = async (meetingId: string) => (await app.call('history.list', { entityId: meetingId })).filter((e) => e.entityKind === 'meeting');

describe('réunion déjà tenue', () => {
  it('ordre du jour figé ; notes, propositions et compte rendu restent possibles ; rien n’est accepté sans validation', async () => {
    const m = await schedule();
    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Budget' });
    await app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' });
    await expect(app.call('meetings.removeAgendaPoint', { id: p.id })).rejects.toMatchObject({ code: 'IMMUTABLE', message: 'La réunion est tenue : l’ordre du jour ne peut plus être modifié.' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Notes rédigées après la séance', uncertain: true });
    const prop = await app.call('meetings.createProposal', { meetingId: m.meeting.id, agendaId: p.id, targetTypeKey: 'action', title: 'Suivre le budget' });
    await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const v1 = await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    expect(v1.version).toBe(1);
    // La génération et la publication du compte rendu n'acceptent aucune proposition.
    expect((await app.call('proposals.list', { projectId, sourceId: m.meeting.id })).map((x) => x.status)).toEqual(['pending']);
    expect(await app.call('items.list', { projectId, typeKeys: ['action'] })).toHaveLength(0);
    expect(v1.sections.find((s) => s.key === 'en_attente')!.body).toContain('Suivre le budget');
    await app.call('meetings.acceptProposal', { id: prop.proposal.id });
    expect(await app.call('items.list', { projectId, typeKeys: ['action'] })).toHaveLength(1);
  });
});

describe('réunion annulée', () => {
  it('contenu en lecture seule, propositions en attente toujours arbitrables, versions publiées conservées, reprise possible', async () => {
    const m = await schedule();
    const pa = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Préparer la salle' });
    const pd = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'decision', title: 'Reporter la séance' });
    await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    const cancelled = await app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'annulee' });

    for (const attempt of [
      app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Alex' }),
      app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'X' }),
      app.call('meetings.generateMinutes', { meetingId: m.meeting.id }),
      app.call('meetings.publishMinutes', { meetingId: m.meeting.id, reason: 'x' }),
      app.call('meetings.setMeetingType', { meetingId: m.meeting.id, meetingType: 'generique' }),
    ]) {
      await expect(attempt).rejects.toMatchObject({ code: 'IMMUTABLE', message: 'Cette réunion est annulée : son contenu n’est plus modifiable.' });
    }
    const src = join(env.root, 'pj.txt');
    writeFileSync(src, 'x');
    await expect(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: src })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(existsSync(join(wsDir, 'files', 'meetings', m.meeting.id))).toBe(false);

    const detail = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(detail.editable).toEqual({ agenda: false, content: false });
    expect(detail.minutesVersions).toHaveLength(1);

    // Les propositions déjà faites restent soumises à décision humaine.
    const { item } = await app.call('meetings.acceptProposal', { id: pa.proposal.id });
    expect(item.origin).toMatchObject({ kind: 'proposal', sourceId: m.meeting.id });
    await app.call('meetings.rejectProposal', { id: pd.proposal.id, reason: 'Réunion annulée' });

    // Reprise : un changement de statut rend la réunion à nouveau modifiable.
    await app.call('items.transition', { id: m.meeting.id, rev: cancelled.rev, to: 'planifiee' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Alex' });
  });

  it('un projet clôturé refuse aussi l’examen des propositions (noyau)', async () => {
    const m = await schedule();
    const p = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'X' });
    app.currentSession!.db.run(`UPDATE projects SET status = 'closed' WHERE id = ?`, projectId);
    await expect(app.call('meetings.acceptProposal', { id: p.proposal.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('meetings.rejectProposal', { id: p.proposal.id, reason: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.call('proposals.list', { projectId }))[0]!.status).toBe('pending');
  });
});

describe('correction d’un compte rendu publié', () => {
  it('la version publiée reste identique ; la correction crée une version motivée et tracée', async () => {
    const m = await schedule();
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const v1 = await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    const corrected = await app.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Erratum : budget validé à 12 k€.' }] });
    await expect(app.call('meetings.publishMinutes', { meetingId: m.meeting.id, reason: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const v2 = await app.call('meetings.publishMinutes', { meetingId: m.meeting.id, reason: 'Erratum sur le budget' });
    expect(v2).toMatchObject({ version: 2, reason: 'Erratum sur le budget' });
    expect(v2.sections.find((s) => s.key === 'faits')!.body).toBe('Erratum : budget validé à 12 k€.');
    const versions = (await app.call('meetings.get', { meetingId: m.meeting.id })).minutesVersions;
    expect(versions[0]).toEqual(v1);
    expect(versions[0]!.checksum).not.toBe(versions[1]!.checksum);
    expect(corrected.rev).toBe(draft.rev + 1);
    const summaries = (await meetingEvents(m.meeting.id)).map((e) => (e.data as { summary: string }).summary);
    expect(summaries).toContain('Compte rendu publié (version 2) — Erratum sur le budget');
    expect(summaries).toContain('Compte rendu publié (version 1)');
  });
});

describe('pièce jointe dont la copie échoue', () => {
  it('rien n’est enregistré ni laissé sur le disque, message explicite', async () => {
    const m = await schedule();
    const src = join(env.root, 'support.txt');
    writeFileSync(src, 'Support');
    // Le dossier de destination est occupé par un fichier : la copie ne peut pas aboutir.
    mkdirSync(join(wsDir, 'files', 'meetings'), { recursive: true });
    writeFileSync(join(wsDir, 'files', 'meetings', m.meeting.id), 'obstacle');
    await expect(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: src })).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'La copie du fichier dans l’Espace de travail a échoué (le dossier des pièces jointes est occupé par un fichier) ; rien n’a été joint à la réunion.',
    });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).attachments).toEqual([]);
    expect(readdirSync(join(wsDir, 'files', 'meetings'))).toEqual([m.meeting.id]);
    expect((await meetingEvents(m.meeting.id)).map((e) => e.action)).not.toContain('meetings.attachment_added');
  });

  it('refuse un fichier trop volumineux sans rien copier', async () => {
    const m = await schedule();
    const big = join(env.root, 'gros.bin');
    writeFileSync(big, '');
    truncateSync(big, MAX_ATTACHMENT_BYTES + 1);
    await expect(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: big })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le fichier dépasse la taille maximale de 100 Mo.' });
    expect(existsSync(join(wsDir, 'files', 'meetings', m.meeting.id))).toBe(false);
  });
});

describe('fermeture et réouverture au milieu d’un brouillon', () => {
  it('le brouillon corrigé et non publié est conservé, avec sa révision', async () => {
    const m = await schedule();
    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Budget' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Première note' });
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const edited = await app.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Texte corrigé à la main' }] });

    await reopen();
    const after = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(after.minutesDraft).toEqual(edited);
    expect(after.minutesVersions).toEqual([]);
    // Une révision antérieure à la réouverture reste refusée : pas d'écrasement silencieux.
    await expect(app.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Ancien' }] })).rejects.toMatchObject({ code: 'CONFLICT' });
    const v1 = await app.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    expect(v1.sections.find((s) => s.key === 'faits')!.body).toBe('Texte corrigé à la main');
  });
});

describe('propositions proches ou contradictoires', () => {
  it('se signalent mutuellement, restent en attente, et l’arbitrage humain est tracé avec les alertes', async () => {
    const m = await schedule();
    const taken = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Héberger en interne', fields: { decideur: 'DGS', date_decision: '2026-09-01' } });
    await app.call('items.transition', { id: taken.id, rev: taken.rev, to: 'prise' });
    const a1 = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Rédiger le cahier des charges' });
    const a2 = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Rédiger un cahier des charges' });
    const d1 = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'decision', title: 'Héberger chez un prestataire, pas en interne' });
    expect(a1.alerts).toEqual([]);
    expect(a2.alerts.map((x) => [x.kind, x.targetId])).toEqual([['duplicate_proposal', a1.proposal.id]]);
    expect(d1.alerts.map((x) => [x.kind, x.targetRef])).toEqual([['already_decided', 'D-1']]);
    expect(d1.alerts[0]!.message.startsWith('Contradiction possible')).toBe(true);

    let detail = await app.call('meetings.get', { meetingId: m.meeting.id });
    const byId = (id: string) => detail.proposals.find((p) => p.proposal.id === id)!;
    expect(byId(a1.proposal.id).alerts.map((x) => x.targetId)).toEqual([a2.proposal.id]);
    expect(detail.proposals.every((p) => p.proposal.status === 'pending')).toBe(true);
    expect(await app.call('items.list', { projectId, typeKeys: ['action'] })).toHaveLength(0);

    const { item } = await app.call('meetings.acceptProposal', { id: a1.proposal.id, note: 'Doublon vérifié : on garde celle-ci' });
    detail = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(byId(a2.proposal.id).alerts.map((x) => [x.kind, x.targetRef])).toEqual([['duplicate_item', item.ref]]);
    await app.call('meetings.rejectProposal', { id: a2.proposal.id, reason: `Doublon de ${item.ref}` });

    const accepted = (await meetingEvents(m.meeting.id)).find((e) => e.action === 'meetings.proposal_accepted')!;
    expect(accepted.data).toMatchObject({ itemRef: item.ref, alertsAtDecision: [{ kind: 'duplicate_proposal', targetId: a2.proposal.id }] });
    expect((accepted.data as { summary: string }).summary).toContain('malgré 1 alerte à vérifier');
    const rejected = (await meetingEvents(m.meeting.id)).find((e) => e.action === 'meetings.proposal_rejected')!;
    expect((rejected.data as { summary: string }).summary).toBe(`Proposition rejetée : « Rédiger un cahier des charges » — motif : Doublon de ${item.ref}`);
  });
});

describe('provenance d’une action validée', () => {
  it('source, proposition, validateur, modification et liens conservés après réouverture', async () => {
    const m = await schedule();
    const point = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Recensement' });
    const prop = await app.call('meetings.createProposal', {
      meetingId: m.meeting.id,
      agendaId: point.id,
      targetTypeKey: 'action',
      title: 'Recenser les besoins',
      fields: { responsable: 'Alex', echeance: '2026-11-15' },
      excerpt: 'Alex recense les besoins.',
    });
    const { item } = await app.call('meetings.acceptProposal', { id: prop.proposal.id, overrides: { fields: { echeance: '2026-11-30' } } });
    await reopen();
    const again = await app.call('items.get', { id: item.id });
    expect(again.origin).toEqual({
      kind: 'proposal',
      proposalId: prop.proposal.id,
      sourceKind: 'meeting',
      sourceId: m.meeting.id,
      validatedBy: 'Testeur',
      validatedAt: expect.any(String),
      modified: true,
    });
    const p = (await app.call('proposals.list', { projectId })).find((x) => x.id === prop.proposal.id)!;
    expect(p).toMatchObject({ status: 'accepted', resultItemId: item.id, sourceExcerpt: 'Alex recense les besoins.', decidedBy: 'Testeur' });
    expect(p.payload.fields.echeance).toBe('2026-11-15');
    expect(again.fields.echeance).toBe('2026-11-30');
    const links = await app.call('links.list', { projectId, itemId: item.id, kind: 'produced_by' });
    expect(links.map((l) => l.toId)).toEqual([m.meeting.id]);
    const detail = await app.call('meetings.get', { meetingId: m.meeting.id });
    expect(detail.proposals[0]).toMatchObject({ agendaId: point.id, resultItem: { id: item.id } });
    const hist = await app.call('history.list', { entityId: item.id });
    expect(hist.at(-1)).toMatchObject({ action: 'created', actorName: 'Testeur', correlationId: prop.proposal.id });
  });
});

describe('exemples de types de réunion (pilotage, point d’équipe, atelier)', () => {
  it('fournis par l’API, valides, utilisables dans une méthode de l’utilisateur sans toucher la méthode fournie', async () => {
    const examples = await app.call('meetings.examples');
    expect(examples.meetingTypes.map((t) => t.label)).toEqual(['Réunion de pilotage', 'Point d’équipe', 'Atelier']);
    expect((await app.call('meetings.validateConfig', { block: examples })).issues).toEqual([]);
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: (await app.call('projects.get', { id: projectId })).project.methodVersion }, key: 'user.avec_exemples', name: 'Avec exemples' });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), meetings: examples } } });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const pid = (await app.call('projects.create', { name: 'Exemples', methodKey: draft.key })).id;
    for (const t of examples.meetingTypes) {
      const m = await app.call('meetings.schedule', { projectId: pid, title: t.label, date: '2026-10-10', meetingType: t.key });
      expect(m.agenda.map((p) => p.title)).toEqual(t.agenda);
      const minutes = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
      expect(minutes.sections.map((s) => s.title)).toEqual(t.sections.map((s) => s.title));
    }
    expect((await app.call('meetings.config', { projectId })).source).toBe('default');
  });
});
