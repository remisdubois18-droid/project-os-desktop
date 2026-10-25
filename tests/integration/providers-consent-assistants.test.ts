/**
 * Accord par assistant et par genre de données, côté serveur (UC-41 ; décision D6 = A du propriétaire ; fiche
 * `assistants-projet-admin`, §2.4 et section T3 ; REV-IA-5 d pour le prix). Vérifie :
 * - `providers.enable` écrit `assistants` et `kinds` pour une connexion d'assistant (sans liste : « Réunion — actions »
 *   et ses trois genres), refuse une liste vide, un assistant inconnu, et `assistants` pour une connexion de
 *   transcription, dont l'accord reste celui d'avant T3 ;
 * - `providers.preview` (`checkPreviewConsent`, `consentGaps`) et `providers.run` (`checkConsent`) avant toute lecture
 *   du coffre et tout réseau, dans l'ordre : projet modifiable, puis accord, puis clé ;
 * - la relecture de l'accord après la réponse (accord retiré pendant l'envoi → trace seule) ;
 * - l'aperçu puis l'envoi d'une extraction avec un accord texte seul (compte de portée entière, mode équipe) ;
 * - le prix : `costs` égale `costNote` quand il est saisi, la mention fixe sinon ; aucun nombre calculé.
 * Serveur simulé local seulement (aucun réseau extérieur, aucun identifiant réel).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { COSTS_UNKNOWN } from '../../src/backend/modules/providers/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { CONSENT_NOT_COVERED, PROVIDER_CATALOG } from '../../src/core/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-T3-QXZW-7781-cle-factice';
const REPLY = JSON.stringify({ actions: [{ title: 'Action de l’assistant', assignee: null, due: null, excerpt: null }] });
/** Libellés des accords anciens (table figée de `consent.ts`). */
const OLD_TEXT_LABEL = 'le texte du compte rendu que vous saisissez ou collez';
const FIXED_LABEL = 'des consignes fixes (ci-dessous), sans aucune autre donnée du projet';
const CONSENT_LOST = /accord sur les données envoyées a été retiré ou ne couvre plus cette demande pendant l’envoi/;

/** Coffre d'essai qui compte ses lectures de clés du module `providers`. */
class CountingSecretStore extends MemorySecretStore {
  reads = 0;
  override get(key: string): string | null {
    if (key.startsWith('providers/')) this.reads++;
    return super.get(key);
  }
}

let server: SimulatedAssistantServer;
/** Rappel exécuté à la réception d'une requête d'assistant (avant la réponse) ; remis à zéro après chaque essai. */
let onChat: (() => void) | null = null;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({
    key: KEY,
    transcript: 'Compte rendu du copil. Une action à mener.',
    reply: () => {
      onChat?.();
      return REPLY;
    },
  });
});
afterAll(async () => {
  await server.close();
});
let env: TestEnv;
afterEach(() => {
  onChat = null;
  env?.cleanup();
});

const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions')).length;

async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: string; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: string; details?: unknown };
    return { code: x.code, message: x.message ?? '', details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

interface Solo {
  app: BackendApp;
  vault: CountingSecretStore;
  projectId: string;
  wsDir: string;
  /** Connexion d'assistant testée, clé au coffre, non activée. */
  ready(): Promise<{ id: string; rev: number }>;
  input(configId: string, text?: string): { configId: string; projectId: string; assistant: 'meeting-actions'; targetTypeKey: string; text: string };
  runs(): number;
  setConsent(configId: string, consent: unknown): void;
}

/** Espace individuel, projet « Refonte », coffre compteur. */
async function solo(): Promise<Solo> {
  env = testEnv();
  const vault = new CountingSecretStore();
  const app = env.makeApp({ secrets: vault });
  const wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
  return {
    app,
    vault,
    projectId,
    wsDir,
    async ready() {
      let c = await app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai, model: 'modele-simule-a' });
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
      return app.call('providers.get', { id: c.id });
    },
    input: (configId, text = 'Compte rendu : une action.') => ({ configId, projectId, assistant: 'meeting-actions', targetTypeKey: 'action', text }),
    runs: () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_runs')!.n,
    setConsent: (configId, consent) => app.requireSession().db.run('UPDATE provider_configs SET consent = ? WHERE id = ?', consent === null ? null : JSON.stringify(consent), configId),
  };
}

async function runOnce(w: Solo, configId: string, text?: string) {
  const input = w.input(configId, text);
  const { fingerprint } = await w.app.call('providers.preview', input);
  return w.app.call('providers.run', { ...input, fingerprint });
}

describe('providers.enable reçoit assistants (D6, T3)', () => {
  it('sans liste : « Réunion — actions » et ses trois genres ; libellés d’avant gardés ; envoi parti', async () => {
    const w = await solo();
    const c = await w.ready();
    const on = await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    expect(on.consent).toMatchObject({ assistants: ['meeting-actions'], kinds: ['meeting.text', 'meeting.transcription', 'instructions.fixed'] });
    expect(on.consent!.dataSent).toEqual([
      'le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez',
      FIXED_LABEL,
      'un court message fixe lors du test de connexion',
    ]);
    const before = chats();
    const r = await runOnce(w, c.id);
    expect(chats()).toBe(before + 1);
    expect(r.run.outcome).toBe('proposed');
  });

  it('assistants: [project] → providers.preview et providers.run refusés avant le coffre et le réseau ; aucune trace', async () => {
    const w = await solo();
    const c = await w.ready();
    const on = await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
    expect(on.consent).toMatchObject({ assistants: ['project'], kinds: ['instructions.fixed', 'project.summary', 'project.items'] });
    w.vault.reads = 0;
    const before = chats();
    const pv = await failure(w.app.call('providers.preview', w.input(c.id)));
    expect(pv).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED) });
    expect(pv.message).toMatch(/n’est pas nommé/);
    const run = await failure(w.app.call('providers.run', { ...w.input(c.id), fingerprint: 'empreinte-quelconque' }));
    expect(run).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED) });
    expect({ reads: w.vault.reads, chats: chats(), runs: w.runs() }).toEqual({ reads: 0, chats: before, runs: 0 });
  });

  it('plusieurs assistants : genres réunis dans l’ordre de DATA_KINDS, doublons retirés', async () => {
    const w = await solo();
    const c = await w.ready();
    const on = await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['administration', 'meeting-actions', 'administration'] });
    expect(on.consent).toMatchObject({ assistants: ['administration', 'meeting-actions'], kinds: ['meeting.text', 'meeting.transcription', 'instructions.fixed', 'methods.published'] });
    expect((await runOnce(w, c.id)).run.outcome).toBe('proposed');
  });

  it('liste vide, assistant inconnu : VALIDATION, connexion toujours désactivée, aucun accord écrit', async () => {
    const w = await solo();
    const c = await w.ready();
    expect(await failure(w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: [] }))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/au moins un assistant/) });
    expect(await failure(w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project', 'inconnu'] }))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Assistant inconnu de cette version : inconnu/) });
    expect(await w.app.call('providers.get', { id: c.id })).toMatchObject({ enabled: false, consent: null });
  });

  it('libellé retouché sans changement de clé : accord valable (seules les clés sont relues)', async () => {
    const w = await solo();
    const c = await w.ready();
    await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    w.setConsent(c.id, { by: 'Testeur', at: '2026-10-24T00:00:00Z', destination: 'ce poste', dataSent: ['libellé retouché du texte', 'libellé retouché des consignes'], assistants: ['meeting-actions'], kinds: ['meeting.text', 'instructions.fixed'] });
    expect((await runOnce(w, c.id)).run.outcome).toBe('proposed');
  });

  it('accord retiré pendant l’envoi (connexion intacte) : trace d’échec seule, aucune proposition', async () => {
    const w = await solo();
    const c = await w.ready();
    await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const input = w.input(c.id);
    const { fingerprint } = await w.app.call('providers.preview', input);
    onChat = () => w.setConsent(c.id, { by: 'Autre', at: '2026-10-24T00:00:00Z', destination: 'ce poste', dataSent: [], assistants: ['project'], kinds: ['instructions.fixed', 'project.summary', 'project.items'] });
    const before = chats();
    const r = await w.app.call('providers.run', { ...input, fingerprint });
    expect(chats()).toBe(before + 1);
    expect(r.run).toMatchObject({ outcome: 'failed', proposalIds: [] });
    expect(r.run.error).toMatch(CONSENT_LOST);
    expect(r.proposals).toEqual([]);
    expect(await w.app.call('proposals.list', { projectId: w.projectId })).toEqual([]);
    expect(w.runs()).toBe(1);
  });

  it('accord réduit au texte pendant l’envoi d’une transcription : même trace seule (source relue)', async () => {
    const w = await solo();
    const c = await w.ready();
    await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const input = w.input(c.id);
    const { fingerprint } = await w.app.call('providers.preview', input);
    // Sans `recordingGuard` la source est le texte : un accord réduit à la transcription ne la couvre plus.
    onChat = () => w.setConsent(c.id, { by: 'Autre', at: '2026-10-24T00:00:00Z', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions'], kinds: ['instructions.fixed', 'meeting.transcription'] });
    const r = await w.app.call('providers.run', { ...input, fingerprint });
    expect(r.run.outcome).toBe('failed');
    expect(r.run.error).toMatch(CONSENT_LOST);
  });

  it('changement d’adresse → accord retiré, connexion désactivée ; persistance de l’accord après réouverture', async () => {
    const w = await solo();
    const c = await w.ready();
    const on = await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
    await w.app.call('workspace.close');
    await w.app.call('workspace.open', { directory: w.wsDir });
    const back = await w.app.call('providers.get', { id: c.id });
    expect(back.consent).toEqual(on.consent);
    expect(await failure(w.app.call('providers.preview', w.input(c.id)))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED) });
    const moved = await w.app.call('providers.update', { id: c.id, rev: back.rev, baseUrl: server.base.openai.replace('127.0.0.1', 'localhost') });
    expect(moved).toMatchObject({ enabled: false, consent: null });
  });
});

describe('connexions de transcription : accord d’avant T3', () => {
  it('sans liste : accord identique (aucun assistant ni genre écrit) ; avec assistants : VALIDATION', async () => {
    const w = await solo();
    let e = await w.app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    e = await w.app.call('providers.setKey', { id: e.id, key: KEY });
    await w.app.call('providers.test', { id: e.id });
    e = await w.app.call('providers.get', { id: e.id });
    expect(await failure(w.app.call('providers.enable', { id: e.id, rev: e.rev, consent: true, assistants: ['meeting-actions'] }))).toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/transcription ne nomme aucun assistant/),
    });
    const on = await w.app.call('providers.enable', { id: e.id, rev: e.rev, consent: true });
    expect(Object.keys(on.consent!).sort()).toEqual(['at', 'by', 'dataSent', 'destination']);
    expect(on.consent!.dataSent).toEqual(['l’audio de l’enregistrement choisi, à chaque envoi et seulement après votre accord pour cet envoi', 'une demande de la liste des modèles lors du test de connexion (aucun audio)']);
  });
});

describe('ordre des contrôles (T3)', () => {
  it('projet clôturé et accord insuffisant → erreur d’assertWritable (aperçu et envoi)', async () => {
    const w = await solo();
    const c = await w.ready();
    await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
    const p = (await w.app.call('projects.get', { id: w.projectId })).project;
    const closed = await w.app.call('projects.close', { id: p.id, rev: p.rev, kind: 'approved', comment: 'Terminé (essai).' });
    expect(closed.status).toBe('closed');
    const writable = { code: 'FORBIDDEN', message: 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.' };
    expect(await failure(w.app.call('providers.preview', w.input(c.id)))).toMatchObject(writable);
    expect(await failure(w.app.call('providers.run', { ...w.input(c.id), fingerprint: 'x' }))).toMatchObject(writable);
  });

  it('accord insuffisant et clé absente → refus d’accord, coffre non lu (aperçu et envoi) ; accord suffisant et clé absente → refus de clé', async () => {
    const w = await solo();
    const c = await w.ready();
    await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    // Accord ancien sans consignes fixes : genre fixe manquant (aperçu comme envoi).
    w.setConsent(c.id, { by: 'Testeur', at: '2026-10-01T00:00:00Z', destination: 'ce poste', dataSent: [OLD_TEXT_LABEL] });
    w.app.requireSession().db.run('UPDATE provider_configs SET enabled = 1 WHERE id = ?', c.id);
    await w.app.call('providers.clearKey', { id: c.id });
    w.vault.reads = 0;
    const pv = await failure(w.app.call('providers.preview', w.input(c.id)));
    expect(pv).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED), details: { missing: ['instructions.fixed'] } });
    const run = await failure(w.app.call('providers.run', { ...w.input(c.id), fingerprint: 'x' }));
    expect(run).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED) });
    expect(w.vault.reads).toBe(0);
    // Témoin : accord suffisant, clé absente → le refus vient de la clé (coffre lu).
    w.setConsent(c.id, { by: 'Testeur', at: '2026-10-01T00:00:00Z', destination: 'ce poste', dataSent: [OLD_TEXT_LABEL, FIXED_LABEL] });
    expect(await failure(w.app.call('providers.preview', w.input(c.id)))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucune clé enregistrée/) });
    expect(w.vault.reads).toBeGreaterThan(0);
    expect(w.runs()).toBe(0);
  });
});

describe('prix (REV-IA-5 d) : aucun nombre calculé', () => {
  it('costs = costNote saisi, à l’identique quelle que soit la taille ; sinon la mention fixe, sans chiffre', async () => {
    const w = await solo();
    const c = await w.ready();
    await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const small = await w.app.call('providers.preview', w.input(c.id));
    const large = await w.app.call('providers.preview', w.input(c.id, `Compte rendu. ${'Une action à mener. '.repeat(3000)}`));
    expect(small.costs).toBe(COSTS_UNKNOWN);
    expect(large.costs).toBe(COSTS_UNKNOWN);
    expect(COSTS_UNKNOWN).toBe('inconnu (aucune information saisie ; consultez les conditions du fournisseur)');
    expect(small.costs).not.toMatch(/\d/);
    const now = await w.app.call('providers.get', { id: c.id });
    const note = 'Forfait interne : voir le contrat cadre';
    await w.app.call('providers.update', { id: c.id, rev: now.rev, options: { ...now.options, costNote: `  ${note}  ` } });
    const withNote = await w.app.call('providers.preview', w.input(c.id));
    const withNoteLarge = await w.app.call('providers.preview', w.input(c.id, `Compte rendu. ${'Une action à mener. '.repeat(3000)}`));
    expect(withNote.costs).toBe(note);
    expect(withNoteLarge.costs).toBe(note);
    expect(withNoteLarge.size).toBeGreaterThan(withNote.size);
  });
});

/* ------------------------------------------------------------------ Extraction (mode équipe) */

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const RUN: AccessPermission['grant'] = { kind: 'capability', method: 'providers.run' };
const project = (projectId: string) => ({ kind: 'project', projectId }) as const;
const group = (g: string, nature: 'read' | 'write'): AccessPermission['grant'] => ({ kind: 'group', group: g, nature });

/** Espace d'équipe : administratrice Camille, compte Ext (projet entier : lecture, assistant, propositions, enregistrements). */
async function team() {
  env = testEnv();
  const app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const copil = (await app.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
  let c = await app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.enable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, consent: true });
  const ext = await app.call('access.createAccount', { name: 'Ext' });
  const role = await app.call('access.createRole', {
    name: 'Rôle d’Ext',
    permissions: [
      { grant: READ, scope: project(alpha) },
      { grant: RUN, scope: project(alpha) },
      { grant: group('proposals', 'write'), scope: project(alpha) },
      { grant: group('recordings', 'write'), scope: project(alpha) },
    ],
  });
  await app.call('access.assign', { accountId: ext.id, roleId: role.id, scope: WS });
  // Transcription de Copil (moteur simulé), par l'administratrice ; accord d'enregistrement en vigueur.
  let e = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  e = await app.call('providers.setKey', { id: e.id, key: KEY });
  await app.call('providers.test', { id: e.id });
  e = await app.call('providers.enable', { id: e.id, rev: (await app.call('providers.get', { id: e.id })).rev, consent: true });
  await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId: copil.id, decision: 'granted', participantsInformed: true });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const audio = join(env.root, 'sources', 'copil.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 1)]));
  const rec = await app.call('recordings.importAudio', { meetingId: copil.id, sourcePath: audio });
  const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
  const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true });
  const as = (who: 'Camille' | 'Ext') => app.call('access.selectAccount', { accountId: who === 'Camille' ? camille.id : ext.id });
  const runs = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_runs')!.n;
  const textOnly = () =>
    app.requireSession().db.run('UPDATE provider_configs SET consent = ? WHERE id = ?', JSON.stringify({ by: 'Camille', at: '2026-09-27T00:00:00Z', destination: 'ce poste', dataSent: [OLD_TEXT_LABEL, FIXED_LABEL] }), c.id);
  return { app, alpha, copil, configId: c.id, transcriptId: t.id, as, runs, textOnly };
}

describe('aperçu puis envoi d’une extraction avec un accord texte seul (compte de portée entière)', () => {
  it('previewExtraction admis (consentGaps = [meeting.transcription]) ; extractActions refusé avant réseau ; accord renouvelé → envoyée', async () => {
    const w = await team();
    w.textOnly();
    await w.as('Ext');
    const input = { transcriptId: w.transcriptId, configId: w.configId, targetTypeKey: 'action' };
    const pv = await w.app.call('recordings.previewExtraction', input);
    expect(pv.assistant.consentGaps).toEqual(['meeting.transcription']);
    const before = { chats: chats(), runs: w.runs() };
    const refused = await failure(w.app.call('recordings.extractActions', { ...input, fingerprint: pv.assistant.fingerprint }));
    // Aucun critère de compte ajouté : le seul refus est celui de l'accord (jamais FORBIDDEN pour ce compte).
    expect(refused).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED), details: { reason: 'consent', missing: ['meeting.transcription'] } });
    expect({ chats: chats(), runs: w.runs() }).toEqual(before);
    // Accord renouvelé par l'administratrice : il couvre la transcription.
    await w.as('Camille');
    let c = await w.app.call('providers.get', { id: w.configId });
    c = await w.app.call('providers.disable', { id: c.id, rev: c.rev });
    c = await w.app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    await w.as('Ext');
    const pv2 = await w.app.call('recordings.previewExtraction', input);
    expect(pv2.assistant.consentGaps).toEqual([]);
    const r = await w.app.call('recordings.extractActions', { ...input, fingerprint: pv2.assistant.fingerprint });
    expect(chats()).toBe(before.chats + 1);
    expect(r.run.outcome).toBe('drafted');
    expect(r.drafts.map((x) => x.title)).toEqual(['Action de l’assistant']);
  }, 60_000);

  it('même accord texte seul sur la voie du texte : aperçu admis (même consentGaps), envoi parti', async () => {
    const w = await team();
    w.textOnly();
    await w.as('Ext');
    const input = { configId: w.configId, projectId: w.alpha, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Compte rendu : une action.' };
    const pv = await w.app.call('providers.preview', input);
    expect(pv.consentGaps).toEqual(['meeting.transcription']);
    const before = chats();
    const r = await w.app.call('providers.run', { ...input, fingerprint: pv.fingerprint });
    expect(chats()).toBe(before + 1);
    expect(r.run.outcome).toBe('proposed');
    expect(r.proposals.map((p) => p.createdBy)).toEqual(['Ext']);
  }, 60_000);
});
