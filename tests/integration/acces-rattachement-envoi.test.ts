/**
 * Tranche `uc08-E2-b` (UC-08 M3, UC-40 ; R-21 ; D9 des assistants ; fiche `uc08-visibilite` §3, E2-b, et §1.9) — poste
 * détenteur, mode équipe. Après E2 seule, `providers.run` direct avec une réunion source que le compte ne peut pas citer
 * **envoyait** le texte au fournisseur, puis chaque proposition était refusée par la règle 3. Après E2-b, la règle 3
 * (`ProposalService.assertCitableSource`) est décidée dans `run()`, **avant `prepare`** et avant tout envoi : refus
 * `FORBIDDEN`, un seul message pour une source inconnue, d'un autre projet ou non accessible, aucune requête.
 *
 * Seule exception : l'envoi imbriqué de l'extraction des actions d'une transcription (méthode de premier niveau
 * `recordings.extractActions`, appel imbriqué), reconnue par le dispatcher et jamais par un paramètre du client
 * (relecture m8 : `recordingGuard.defer` posé par un appel direct ne l'ouvre pas).
 *
 * Classement : « rouge » (échoue à la tête `4239f2f9`, E2 seule), « garde » (verte avant et après, échoue sous une
 * modification fautive). Le fournisseur simulé compte les requêtes de l'assistant (`/chat/completions`).
 * Comptes : Direct (lecture du projet, « Envoyer une demande à un assistant », propositions en écriture, aucun droit
 * `meetings`), Rédac (Direct plus le type « reunion » en écriture : propose depuis Copil), Obs (préréglage
 * Observateur), Ext2 (extracteur sans droit `meetings` : enregistrements en écriture, assistant, propositions).
 */
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { findPreset } from '../../src/core/access/presets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

let env: TestEnv;
afterEach(() => env?.cleanup());
let server: SimulatedAssistantServer;
const REPLY = JSON.stringify({ actions: [{ title: 'Action de l’assistant', assignee: null, due: null, excerpt: null }] });
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: 'cle-factice', reply: () => REPLY, transcript: 'Compte rendu du copil. Une action à mener.' });
});
afterAll(async () => {
  await server.close();
});

/** Requêtes reçues par l'assistant simulé (hors test de connexion et transcription). */
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions')).length;

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const type = (typeKey: string) => ({ kind: 'type', typeKey }) as const;
const project = (projectId: string) => ({ kind: 'project', projectId }) as const;
const group = (g: string, nature: 'read' | 'write'): AccessPermission['grant'] => ({ kind: 'group', group: g, nature });
const RUN: AccessPermission['grant'] = { kind: 'capability', method: 'providers.run' };

const SOURCE_REFUSED = 'La source indiquée n’existe pas ou ce compte ne peut pas y rattacher une proposition.';
const REFUSAL = { code: 'FORBIDDEN', message: SOURCE_REFUSED, details: { reason: 'proposal_source' } };

async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

/**
 * Projet Alpha (réunion Copil « Copil secret »), projet Beta (action « Action de Beta ») ; connexion d'assistant simulée
 * activée par l'administratrice Camille ; comptes de l'en-tête.
 */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const copil = (await app.call('meetings.schedule', { projectId: alpha, title: 'Copil secret', date: '2026-10-10' })).meeting;
  const horsProjet = await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Action de Beta' });
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
  let c = await app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: 'cle-factice' });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.enable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, consent: true });
  const accounts: Record<string, { id: string; name: string }> = {};
  const add = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: camille.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    accounts[name] = acc;
  };
  const direct: AccessPermission[] = [
    { grant: READ, scope: project(alpha) },
    { grant: RUN, scope: project(alpha) },
    { grant: group('proposals', 'write'), scope: project(alpha) },
  ];
  await add('Direct', direct);
  await add('Rédac', [...direct, { grant: WRITE, scope: type('reunion') }]);
  // Q-AP-8 : le préréglage Observateur n'a plus l'aperçu de l'assistant ; ces gardes l'exigent, il est donc ajouté explicitement.
  await add('Obs', [...findPreset('observateur')!.permissions, { grant: { kind: 'capability', method: 'providers.preview' }, scope: WS }]);
  await add('Ext2', [...direct, { grant: group('recordings', 'write'), scope: project(alpha) }]);
  const as = async (name: string) => {
    await app.call('access.selectAccount', { accountId: name === 'Camille' ? camille.id : accounts[name]!.id });
  };
  const input = { configId: c.id, projectId: alpha, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Compte rendu : une action.' };
  const runs = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_runs')!.n;
  return { app, alpha, beta, copil, horsProjet, camille, accounts, as, input, configId: c.id, runs };
}
type World = Awaited<ReturnType<typeof world>>;

/** Transcription d'un enregistrement de Copil (moteur simulé), faite par l'administratrice ; accord en vigueur. */
async function transcriptOfCopil(w: World): Promise<{ transcriptId: string; consentId: string; text: string }> {
  await w.as('Camille');
  let e = await w.app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  e = await w.app.call('providers.setKey', { id: e.id, key: 'cle-factice' });
  await w.app.call('providers.test', { id: e.id });
  e = await w.app.call('providers.enable', { id: e.id, rev: (await w.app.call('providers.get', { id: e.id })).rev, consent: true });
  await w.app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await w.app.call('recordings.recordConsent', { meetingId: w.copil.id, decision: 'granted', participantsInformed: true });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const audio = join(env.root, 'sources', 'copil.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 1)]));
  const rec = await w.app.call('recordings.importAudio', { meetingId: w.copil.id, sourcePath: audio });
  const pv = await w.app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
  const t = await w.app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true });
  const consent = w.app.requireSession().db.get<{ id: string }>(
    "SELECT id FROM recording_consents WHERE meeting_id = ? AND decision = 'granted' ORDER BY rowid DESC LIMIT 1",
    w.copil.id,
  )!;
  const text = (await w.app.call('recordings.transcript', { id: t.id })).text;
  return { transcriptId: t.id, consentId: consent.id, text };
}

describe('E2-b : appel direct à l’assistant avec une source non citable, refusé avant l’envoi', () => {
  it('rouge : Direct, source Copil — FORBIDDEN avant l’envoi, aucune requête, aucune trace, aucune proposition (une requête après E2 seule)', async () => {
    const w = await world();
    await w.as('Direct');
    const withSource = { ...w.input, sourceItemId: w.copil.id };
    // L'aperçu garde les réponses de `prepare` (limite écrite) : il ne dit rien du droit sur la réunion.
    const { fingerprint } = await w.app.call('providers.preview', withSource);
    const before = { chats: chats(), runs: w.runs() };
    expect(await failure(w.app.call('providers.run', { ...withSource, fingerprint }))).toEqual(REFUSAL);
    expect({ chats: chats(), runs: w.runs() }).toEqual(before);
    await w.as('Camille');
    expect(await w.app.call('proposals.list', { projectId: w.alpha })).toEqual([]);
  }, 60_000);

  it('rouge : Direct, source inconnue et source d’un autre projet — même code, même message, mêmes détails, aucune requête (NOT_FOUND et VALIDATION à la tête)', async () => {
    const w = await world();
    await w.as('Direct');
    const before = { chats: chats(), runs: w.runs() };
    const unknown = await failure(w.app.call('providers.run', { ...w.input, sourceItemId: newId(), fingerprint: 'empreinte-quelconque' }));
    const elsewhere = await failure(w.app.call('providers.run', { ...w.input, sourceItemId: w.horsProjet.id, fingerprint: 'empreinte-quelconque' }));
    expect(unknown).toEqual(REFUSAL);
    expect(elsewhere).toEqual(REFUSAL);
    expect(JSON.stringify([unknown, elsewhere])).not.toContain('Beta');
    expect({ chats: chats(), runs: w.runs() }).toEqual(before);
  }, 60_000);

  it('rouge (relecture m8) : Ext2 envoie lui-même `providers.run` avec `recordingGuard.defer` et la source Copil — refusé avant l’envoi, aucun brouillon', async () => {
    const w = await world();
    const { transcriptId, consentId, text } = await transcriptOfCopil(w);
    await w.as('Ext2');
    const direct = { ...w.input, text, sourceItemId: w.copil.id };
    const { fingerprint } = await w.app.call('providers.preview', direct);
    const before = { chats: chats(), runs: w.runs() };
    const refused = await failure(w.app.call('providers.run', { ...direct, fingerprint, recordingGuard: { transcriptId, consentId, defer: true } }));
    expect(refused).toEqual(REFUSAL);
    expect({ chats: chats(), runs: w.runs() }).toEqual(before);
    expect(w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_excerpts')!.n).toBe(0);
  }, 60_000);

  it('rouge (relecture, S4) : providers.run imbriqué sous une autre méthode de premier niveau (gestionnaire remplacé) avec Copil — FORBIDDEN, aucune requête', async () => {
    const w = await world();
    await w.as('Direct');
    const withSource = { ...w.input, sourceItemId: w.copil.id };
    const { fingerprint } = await w.app.call('providers.preview', withSource);
    // Seule la méthode de premier niveau `recordings.extractActions` ouvre l'exception, pas la seule imbrication.
    w.app.registerHandlers({ 'providers.runs': async () => w.app.call('providers.run', { ...withSource, fingerprint }) } as never, { override: true });
    const before = { chats: chats(), runs: w.runs() };
    const r = await w.app.invoke('providers.runs', { projectId: w.alpha });
    expect(r).toMatchObject({ ok: false, error: REFUSAL });
    expect({ chats: chats(), runs: w.runs() }).toEqual(before);
  }, 60_000);

  it('garde : Direct sans source — une requête, proposition créée', async () => {
    const w = await world();
    await w.as('Direct');
    const before = chats();
    const plain = await w.app.call('providers.run', { ...w.input, fingerprint: (await w.app.call('providers.preview', w.input)).fingerprint });
    expect(chats()).toBe(before + 1);
    expect(plain.run.outcome).toBe('proposed');
    expect(plain.proposals.map((p) => [p.payload.title, p.sourceId, p.createdBy])).toEqual([['Action de l’assistant', null, 'Direct']]);
  }, 60_000);

  it('garde : Rédac (écrit le type réunion), source Copil — une requête, proposition rattachée, l’action acceptée est produite par Copil', async () => {
    const w = await world();
    await w.as('Rédac');
    const withSource = { ...w.input, sourceItemId: w.copil.id };
    const before = chats();
    const ran = await w.app.call('providers.run', { ...withSource, fingerprint: (await w.app.call('providers.preview', withSource)).fingerprint });
    expect(chats()).toBe(before + 1);
    expect(ran.proposals.map((p) => [p.payload.title, p.sourceId, p.createdBy])).toEqual([['Action de l’assistant', w.copil.id, 'Rédac']]);
    await w.as('Camille');
    const { item } = await w.app.call('proposals.accept', { id: ran.proposals[0]!.id });
    expect((await w.app.call('meetings.get', { meetingId: w.copil.id })).produced.map((x) => x.id)).toContain(item.id);
  }, 60_000);

  it('garde : Obs (Observateur), providers.preview avec Copil sur la connexion réelle — aperçu rendu ; connexion inconnue — NOT_FOUND (même décision qu’avant)', async () => {
    const w = await world();
    await w.as('Obs');
    const before = chats();
    const preview = await w.app.call('providers.preview', { ...w.input, sourceItemId: w.copil.id });
    expect(preview.fingerprint).toMatch(/.+/);
    const unknown = await failure(w.app.call('providers.preview', { ...w.input, configId: newId(), sourceItemId: w.copil.id }));
    expect(unknown.code).toBe('NOT_FOUND');
    expect(chats()).toBe(before);
  }, 60_000);

  it('garde : extraction en équipe (envoi imbriqué, différé) par Ext2 sans droit `meetings` — une requête, brouillons créés', async () => {
    const w = await world();
    const { transcriptId } = await transcriptOfCopil(w);
    await w.as('Ext2');
    const input = { transcriptId, configId: w.configId, targetTypeKey: 'action' };
    const pv = await w.app.call('recordings.previewExtraction', input);
    const before = chats();
    const r = await w.app.call('recordings.extractActions', { ...input, fingerprint: pv.assistant.fingerprint });
    expect(chats()).toBe(before + 1);
    expect(r.run.outcome).toBe('drafted');
    expect(r.drafts.map((d) => d.title)).toEqual(['Action de l’assistant']);
    expect(r.proposals).toEqual([]);
  }, 60_000);
});
