/**
 * Précisions d'accès des méthodes d'enregistrement de M (LIV-20260928-1355-K ; reprise de l'essai E25 de la revue
 * M2R2-M) en mode équipe : un compte qui lit et écrit sur le projet extrait les actions d'une transcription ; un compte
 * qui écrit sans lire est refusé sans qu'aucune demande parte vers l'assistant. Relance 3 (M2R2-K-1, M2R2-K-3) :
 * transcription en mode équipe (lecture seule, écriture seule : rien n'est envoyé) ; permission limitée à la réunion
 * (objet) ou au type « réunion » : ses enregistrements et transcriptions sont couverts (crochet du module d'abord).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PosError } from '../../src/core/contracts/errors';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-SIMULEE-QXZW-0025';
let server: SimulatedAssistantServer;
let env: TestEnv;
let root: string;
let app: BackendApp;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());
afterEach(() => env.cleanup());

const WS = { kind: 'workspace' } as const;

async function setup() {
  env = testEnv();
  root = env.root;
  app = env.makeApp({ settingsDir: join(root, 'settings'), defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'Équipe' });
  const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  const otherMeetingId = (await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-10-02' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  const audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  const provider = async (providerId: string) => {
    let c = await app.call('providers.create', { providerId, baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    await app.call('providers.test', { id: c.id });
    c = await app.call('providers.get', { id: c.id });
    return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  };
  await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const engine = await provider('transcription-external');
  const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
  const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: pv.fingerprint, consent: true });
  const assistant = await provider('openai');

  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const role = async (name: string, permissions: AccessPermission[], accountName: string) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name: accountName });
    const r = await app.call('access.createRole', { name, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope: { kind: 'project', projectId } });
    return acc;
  };
  return { projectId, meetingId, otherMeetingId, rec, engine, t, assistant, role };
}

const failure = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: PosError) => e,
  );
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
const chats = () => server.requests.filter((x) => x.path.endsWith('/chat/completions')).length;
const audios = () => server.requests.filter((x) => x.path.endsWith('/audio/transcriptions')).length;

it('mode équipe : lecture et écriture sur le projet → extraction ; écriture sans lecture → refus, rien n’est envoyé', async () => {
  const { t, assistant, role } = await setup();
  const lou = await role('Lecture et écriture', [READS, WRITES], 'Lou');
  const max = await role('Écriture seule', [WRITES], 'Max');
  const input = { transcriptId: t.id, configId: assistant.id, targetTypeKey: 'action' };

  // Lou : préparation et extraction permises (cibles résolues à la portée du projet) ; en mode équipe (EC-54), les
  // propositions sont présentées en brouillons à publier (`drafted`), pas créées par cet appel.
  await app.call('access.selectAccount', { accountId: lou.id });
  const ex = await app.call('recordings.previewExtraction', input);
  const before = chats();
  const done = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
  expect(done.run.outcome).toBe('drafted');
  expect(chats()).toBeGreaterThan(before);

  // Max : aucune lecture ; la préparation est refusée, l'extraction aussi (ou échoue), et rien n'est envoyé.
  await app.call('access.selectAccount', { accountId: max.id });
  await expect(app.call('recordings.previewExtraction', input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  const beforeMax = chats();
  const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint, confirmRepeat: true } as never).then(
    (x) => ({ ok: true, outcome: (x as { run: { outcome: string } }).run.outcome }),
    (e: { code?: string }) => ({ ok: false, code: e.code }),
  );
  console.info('[access] extraction par Max (écriture sans lecture) :', JSON.stringify(r));
  if (r.ok) expect((r as { outcome: string }).outcome).toBe('failed');
  expect(chats()).toBe(beforeMax);
});

it('transcription en mode équipe (M2R2-K-1) : lecture et écriture → envoi ; lecture seule, écriture seule → rien n’est envoyé', async () => {
  const { rec, engine, role } = await setup();
  const lou = await role('Lecture et écriture', [READS, WRITES], 'Lou');
  const rem = await role('Lecture seule', [READS], 'Rémi');
  const max = await role('Écriture seule', [WRITES], 'Max');
  const send = { recordingId: rec.id, configId: engine.id };

  await app.call('access.selectAccount', { accountId: lou.id });
  const pv = await app.call('recordings.previewSend', send);
  let a0 = audios();
  await app.call('recordings.transcribe', { ...send, fingerprint: pv.fingerprint, consent: true });
  expect(audios() - a0).toBe(1);

  // Rémi prépare (lecture) mais ne transcrit pas : refus à l'appel, aucun audio envoyé.
  await app.call('access.selectAccount', { accountId: rem.id });
  expect(await failure(app.call('recordings.previewSend', send))).toBeNull();
  a0 = audios();
  expect((await failure(app.call('recordings.transcribe', { ...send, fingerprint: pv.fingerprint, consent: true })))?.code).toBe('FORBIDDEN');
  expect(audios() - a0).toBe(0);

  // Max : préparation refusée ; la transcription n'aboutit pas ; aucun audio envoyé.
  await app.call('access.selectAccount', { accountId: max.id });
  expect((await failure(app.call('recordings.previewSend', send)))?.code).toBe('FORBIDDEN');
  a0 = audios();
  expect(await failure(app.call('recordings.transcribe', { ...send, fingerprint: pv.fingerprint, consent: true }))).not.toBeNull();
  expect(audios() - a0).toBe(0);
});

it('M2R2-K-3, M2R3-K-1 : permission limitée à la réunion (objet) ou au type « réunion » → ses enregistrements et transcriptions, pas l’extraction ; une autre réunion → refus', async () => {
  const { meetingId, otherMeetingId, rec, engine, t, assistant } = await setup();
  const extraction = { transcriptId: t.id, configId: assistant.id, targetTypeKey: 'action' };
  const fingerprint = (await app.call('recordings.previewExtraction', extraction)).assistant.fingerprint;
  const meetingType = (await app.call('items.get', { id: meetingId })).typeKey;
  const owner = (await app.call('access.accounts')).find((x) => x.name !== 'Obé')!;
  const scoped = async (name: string, scope: AccessPermission['scope']) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const r = await app.call('access.createRole', {
      name: `Rôle ${name}`,
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope },
        { grant: { kind: 'nature', nature: 'write' }, scope },
      ],
    });
    await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
    return acc;
  };
  const obe = await scoped('Obé', { kind: 'object', objectId: meetingId });
  const tya = await scoped('Tya', { kind: 'type', typeKey: meetingType });
  const autre = await scoped('Aut', { kind: 'object', objectId: otherMeetingId });
  const calls = (): [string, () => Promise<unknown>][] => [
    ['recordings.meeting', () => app.call('recordings.meeting', { meetingId })],
    ['recordings.list', () => app.call('recordings.list', { meetingId })],
    ['recordings.previewSend', () => app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id })],
    ['recordings.transcript', () => app.call('recordings.transcript', { id: t.id })],
    ['recordings.sendAllowed', () => app.call('recordings.sendAllowed', { transcriptId: t.id, consentId: rec.id })],
  ];
  for (const acc of [obe, tya]) {
    await app.call('access.selectAccount', { accountId: acc.id });
    for (const [label, fn] of calls()) {
      // Permis par le contrôle d'accès (une validation du module, paramètre manquant par exemple, reste possible).
      const e = await failure(fn());
      expect(e?.code, `${acc.name} ${label}`).not.toBe('FORBIDDEN');
    }
  }
  await app.call('access.selectAccount', { accountId: autre.id });
  for (const [label, fn] of calls()) expect((await failure(fn()))?.code, `Aut ${label}`).toBe('FORBIDDEN');

  // Décision M2R3-K-1 : préparer ou envoyer à un assistant reste une permission du projet (l'extraction crée des
  // propositions dans le projet) ; un compte limité à la réunion ne prépare ni n'extrait, rien n'est envoyé.
  for (const acc of [obe, tya]) {
    await app.call('access.selectAccount', { accountId: acc.id });
    const c0 = chats();
    const prep = await failure(app.call('recordings.previewExtraction', extraction));
    expect(prep?.code, `${acc.name} previewExtraction`).toBe('FORBIDDEN');
    expect(prep!.message).toContain('« Préparer une demande à un assistant »'); // 3b-D1 (D-274, intégration)
    const run = await app.call('recordings.extractActions', { ...extraction, fingerprint, confirmRepeat: true }).then(
      (x) => ({ ok: true, outcome: x.run.outcome }),
      (e: PosError) => ({ ok: false, code: e.code, message: e.message }),
    );
    expect(run, `${acc.name} extractActions`).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(chats() - c0).toBe(0);
  }
});

it('M2R3-K-2 (X6) : enregistrement rattaché en base à un autre projet que sa réunion → cible prudente, refus sauf sur tout l’espace', async () => {
  const { projectId, meetingId, rec, engine } = await setup();
  const beta = (await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' })).id;
  const owner = (await app.call('access.accounts'))[0]!;
  const make = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string }) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const r = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    return acc;
  };
  const onMeeting: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: meetingId } }];
  const obe = await make('Obé', onMeeting, WS);
  const lou = await make('Lou', [READS, WRITES], { kind: 'project', projectId });
  const bea = await make('Béa', [READS, WRITES], { kind: 'project', projectId: beta });
  const tous = await make('Tous', [READS], WS);
  // Incohérence simulée : aucune méthode ne la produit (importAudio copie le projet de la réunion).
  app.currentSession!.db.run('UPDATE recordings SET project_id = ? WHERE id = ?', beta, rec.id);
  const codes: Record<string, string> = {};
  for (const acc of [obe, lou, bea, tous]) {
    await app.call('access.selectAccount', { accountId: acc.id });
    const e = await failure(app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id }));
    codes[acc.name] = e?.code ?? 'OK';
    // COORD-FUITES-D268, fuite 4 : le motif « données incohérentes » (M2R4-K-4) disait que l'élément existe ; le refus d'une
    // lecture sur une cible non lue de façon prouvée rend désormais le texte neutre, le même que pour un identifiant inexistant.
    if (e) {
      expect(e.message).toBe(`Opération refusée : « Préparer l’envoi d’un enregistrement » — élément introuvable, ou que le compte « ${acc.name} » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.`);
      // La cible n'est pas identifiée (la suite du message décrit les propres permissions du compte).
      expect(e.message.split(' — ')[0]).not.toContain(meetingId);
    }
  }
  expect(codes).toEqual({ Obé: 'FORBIDDEN', Lou: 'FORBIDDEN', Béa: 'FORBIDDEN', Tous: 'OK' });
});
