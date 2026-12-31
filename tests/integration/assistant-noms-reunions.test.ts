/**
 * Participants et intervenants des réunions : l'application connaît leurs noms, elle les remplace comme les autres avant un envoi
 * en ligne, dans chaque assistant. Nom entier seulement : un participant peut être une équipe, dont les mots sont courants.
 * Demandes réelles contre une IA simulée, vue comme en ligne.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { messageOf, startIaStation, type IaStation } from '../helpers/ia-en-ligne';

const GUEST = 'Marc Lefebvre';
const SPEAKER = 'Odile Vasseur';
const TEAM = 'Équipe technique';
const TEXT = `${GUEST} envoie le devis. ${SPEAKER} relance le prestataire avec Équipe technique.`;

let ia: IaStation;
let app: BackendApp;
let projectId: string;
let meetingId: string;

beforeAll(async () => {
  ia = await startIaStation();
});
afterAll(() => ia.stop());
beforeEach(async () => {
  app = await ia.open();
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-20' })).meeting.id;
  for (const name of [GUEST, TEAM]) await app.call('meetings.addParticipant', { meetingId, name });
  await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget', presenter: SPEAKER });
});
afterEach(() => ia.close());

const masked = (text: string) => {
  for (const name of [GUEST, SPEAKER, TEAM]) expect(text, name).not.toContain(name);
};
const connect = (assistants: string[]) => ia.connect({ online: true, assistants });

/** Transcription d'une réunion par un moteur de ce poste : la voix ne sort pas dans cet essai. */
async function transcribed(id: string, transcript: string) {
  ia.server.set({ transcript });
  mkdirSync(join(ia.env.root, 'sources'), { recursive: true });
  const audio = join(ia.env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await app.call('recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId: id, decision: 'granted', participantsInformed: true });
  const recording = await app.call('recordings.importAudio', { meetingId: id, sourcePath: audio });
  let engine = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: ia.server.base.openai, model: 'modele-simule-a' });
  engine = await app.call('providers.setKey', { id: engine.id, key: ia.key });
  expect((await app.call('providers.test', { id: engine.id })).ok).toBe(true);
  engine = await app.call('providers.get', { id: engine.id });
  await app.call('providers.enable', { id: engine.id, rev: engine.rev, consent: true });
  const send = { recordingId: recording.id, configId: engine.id, language: 'fr' };
  const preview = await app.call('recordings.previewSend', send);
  await app.call('recordings.transcribe', { ...send, fingerprint: preview.fingerprint, consent: true });
}

describe('participants et intervenants : remplacés avant un envoi en ligne', () => {
  it('« Projet » et « Tous les projets »', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: `Appeler ${GUEST}`, fields: {} });
    const id = await connect(['project', 'portfolio']);
    const one: AskInput = { configId: id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action'] }, question: `Que dire à ${SPEAKER} et à ${TEAM} ?` };
    const project = messageOf((await app.call('providers.askPreview', one)).request.body);
    masked(project);
    expect(project).toContain('Appeler Personne 1');
    expect(project).toContain('Question : Que dire à Personne 2 et à Personne 3 ?');
    const all = messageOf((await app.call('providers.askPreview', { configId: id, assistant: 'portfolio', task: 'portfolio.question', question: `Où en est ${GUEST} ?` })).request.body);
    masked(all);
    expect(all).toContain('Appeler Personne 1');
  });

  it('« Tous les projets » : un échange précédent garde ses étiquettes quand son projet est clos, archivé ou supprimé', async () => {
    await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const id = await connect(['portfolio']);
    const ask = async () => {
      const history = [{ question: `Que fait ${GUEST} ?`, answer: `${SPEAKER} relance [T-1].`, sources: [{ ref: 'T-1', label: `A-1 Appeler ${GUEST}` }] }];
      return messageOf((await app.call('providers.askPreview', { configId: id, assistant: 'portfolio', task: 'portfolio.question', question: 'Et ensuite ?', history })).request.body);
    };
    masked(await ask());
    const rev = async () => (await app.call('projects.get', { id: projectId })).project.rev;
    for (const end of ['close', 'archive'] as const) {
      if (end === 'close') await app.call('projects.close', { id: projectId, rev: await rev(), kind: 'approved', comment: 'Fin de l’essai' });
      else await app.call('projects.archive', { id: projectId, rev: await rev() });
      const text = await ask();
      masked(text);
      expect(text).toContain('relance');
    }
    await app.call('projects.delete', { id: projectId, rev: await rev() });
    masked(await ask());
  });

  it('un invité (D-1112) est masqué même en un seul mot, ou quand son nom ressemble à celui d’une organisation', async () => {
    const def = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition;
    await app.call('methods.importDefinition', { definition: def });
    const pid = (await app.call('projects.create', { name: 'Portes ouvertes', methodKey: def.key })).id;
    for (const nom of ['zébulon', 'Marie Ville']) await app.call('items.create', { projectId: pid, typeKey: 'invite', title: 'Invitation', fields: { nom } });
    await app.call('items.create', { projectId: pid, typeKey: 'action', title: 'Placer zébulon et Marie Ville', fields: {} });
    const ask: AskInput = { configId: await connect(['project']), assistant: 'project', task: 'project.question', projectId: pid, perimeter: { typeKeys: ['action', 'invite'] }, question: 'Où placer zébulon ?' };
    const text = messageOf((await app.call('providers.askPreview', ask)).request.body);
    expect(text).toMatch(/Placer Personne \d et Personne \d/);
    for (const nom of ['zébulon', 'Marie Ville']) expect(text).not.toContain(nom);
  });

  it('« Remplir un champ »', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer', fields: { description: `Vu avec ${GUEST}` } });
    const id = await connect(['project']);
    const text = messageOf((await app.call('assistantFill.preview', { configId: id, itemId: item.id, fieldKey: 'description', instruction: `Ajouter ${SPEAKER}` })).request.body);
    masked(text);
    expect(text).toContain('Vu avec Personne 1');
  });

  it('« Réunion — actions » : le nom revient en clair dans la proposition', async () => {
    ia.server.set({ reply: () => JSON.stringify({ actions: [{ title: 'Relancer Personne 2', assignee: 'Personne 1', due: null, excerpt: null }] }) });
    const id = await connect(['meeting-actions']);
    const input = { configId: id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: TEXT, sourceItemId: meetingId };
    const preview = await app.call('providers.preview', input);
    masked(messageOf(preview.request.body));
    expect(messageOf(preview.request.body)).toContain('Personne 1 envoie le devis. Personne 2 relance le prestataire avec Personne 3.');
    const run = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(run.proposals[0]!.payload.title).toBe(`Relancer ${SPEAKER}`);
  });

  it('« Réunion — résumé »', async () => {
    const id = await connect(['meeting-summary']);
    await transcribed(meetingId, TEXT);
    const preview = await app.call('providers.askPreview', { configId: id, assistant: 'meeting-summary', task: 'meeting.summary', projectId, meetingId });
    const text = messageOf(preview.request.body);
    masked(text);
    expect(text).toContain('Personne 1 envoie le devis.');
  });
});

describe('nom entier seulement', () => {
  it('les mots d’un participant restent quand ils sont écrits seuls', async () => {
    const id = await connect(['project']);
    const preview = await app.call('providers.askPreview', { configId: id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action'] }, question: 'L’étude technique de l’équipe est-elle prête ?' });
    expect(messageOf(preview.request.body)).toContain('Question : L’étude technique de l’équipe est-elle prête ?');
    // L'aperçu dit que ces noms sont reconnus, et comment.
    expect(preview.notices.join(' ')).toContain('participants et les intervenants des réunions');
  });

  it('participant déjà connu comme personne : une seule étiquette, aussi pour son nom seul dans la question (D-1487)', async () => {
    await app.call('people.add', { name: GUEST });
    const id = await connect(['project']);
    const text = messageOf((await app.call('providers.askPreview', { configId: id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action'] }, question: `${GUEST} ou LEFEBVRE Marc : que fait Lefebvre ?` })).request.body);
    expect(text).toContain('Question : Personne 1 ou Personne 1 : que fait Personne 1 ?');
  });
});
