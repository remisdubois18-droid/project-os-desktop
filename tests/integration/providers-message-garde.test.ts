/**
 * Chantier `fuites-message-fournisseur` : sonde P10 de la fiche `assistants-projet-admin` rejouée par l'API réelle,
 * contre un serveur local qui répond en erreur **en recopiant le texte reçu** (aucun identifiant réel, aucun réseau
 * extérieur). Rien du texte envoyé ni du message du serveur n'est gardé par le chemin d'erreur : trace d'envoi
 * (`provider_runs`), test de connexion (`provider_tests`), historique (`history.list`), journal de synchronisation
 * (`sync.journal`, point configuré pour que le journal soit réellement écrit), ni aucune autre table de l'espace. Le
 * compte qui a fait l'envoi reçoit le message du fournisseur sur le moment, dans la réponse de l'appel (épuré des
 * secrets) ; les erreurs de clé, de quota et de modèle restent compréhensibles dans ce qui est gardé. Mode équipe et mode
 * individuel ; transcription comprise ; échec d'écriture des propositions (simulé). Relecture du tour 1 : avertissements
 * des branches d'erreur de la création des propositions (refus, valeurs non reprises) gardés sans titre ni valeur, et
 * texte rendu à l'appelant épuré d'une clé recopiée par le serveur (envoi et transcription).
 *
 * Seule exception du balayage des tables : la colonne `sync_ops.params` (paramètres de l'appel du compte auteur, donc le
 * texte qu'il a saisi), écrite pour **tout** appel `providers.run` — succès compris — quand un point est configuré, et
 * jamais rendue par `sync.journal`. Ce n'est pas le chemin d'erreur : point ouvert du chantier (module `sync`).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ProposalService } from '../../src/backend/modules/core/proposals';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-GARDE-QXZW-0010';
/** Texte saisi de la sonde P10 et fragments qui ne doivent jamais être gardés. */
const SENT = 'Comité : le budget révisé de 12 345 euros est confidentiel.';
/** Repère propre au serveur (sans allure de clé : `scrubSecrets` masque les mots de 20 signes et plus). */
const MARK = 'repère du serveur P10';
const FRAGMENTS = ['12 345', 'confidentiel', 'budget révisé', 'Invalid request near', MARK];

type Reply = { status: number; body: unknown };
/** Réponse du serveur local par route ; `null` : réponse nominale. */
interface Behaviour {
  models: (() => Reply) | null;
  test: ((sent: string) => Reply) | null;
  /** `auth` : en-tête d'autorisation reçu (la clé), pour un serveur qui la recopie. */
  chat: (sent: string, n: number, auth: string) => Reply;
  audio: (sentHead: string, auth: string) => Reply;
}

const ok = (content: string): Reply => ({ status: 200, body: { model: 'modele-a', choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } } });
const echo400 = (sent: string): Reply => ({ status: 400, body: { error: { message: `Invalid request near: ${sent} [${MARK}]`, type: 'invalid_request_error' } } });
const NOMINAL: Behaviour = { models: null, test: null, chat: (sent) => echo400(sent), audio: (head) => echo400(head) };

let behaviour: Behaviour = { ...NOMINAL };
let chats = 0;
let server: Server;
let base = '';

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

function send(res: ServerResponse, r: Reply): void {
  res.writeHead(r.status, { 'content-type': 'application/json' });
  res.end(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
}

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const raw = await readBody(req);
    const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    if (req.method === 'GET' && path.endsWith('/models')) return send(res, behaviour.models ? behaviour.models() : { status: 200, body: { data: [{ id: 'modele-a', object: 'model' }] } });
    if (req.method === 'POST' && path.endsWith('/audio/transcriptions')) {
      // Début du fichier audio reçu (après l'en-tête de la partie « file »), recopié comme un serveur bavard.
      const text = raw.toString('latin1');
      const at = text.indexOf('RIFF');
      return send(res, behaviour.audio(at >= 0 ? text.slice(at, at + 16) : '', String(req.headers.authorization ?? '')));
    }
    if (req.method === 'POST' && path.endsWith('/chat/completions')) {
      const j = JSON.parse(raw.toString('utf8')) as { messages: { role: string; content: string }[] };
      const user = j.messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
      if (user.startsWith('Test de connexion')) return send(res, behaviour.test ? behaviour.test(user) : ok('OK'));
      chats++;
      return send(res, behaviour.chat(user, chats, String(req.headers.authorization ?? '')));
    }
    return send(res, { status: 404, body: { error: { message: 'Route inconnue.' } } });
  });
  server.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/openai/v1`;
});
afterAll(
  () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
);

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  behaviour = { ...NOMINAL };
  chats = 0;
  env = testEnv();
  app = new BackendApp({
    settingsDir: join(env.root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    secrets: new MemorySecretStore(),
    // Hors objet : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
    codeRequirement: 'off',
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  app.dispose();
  env.cleanup();
});

async function connection(providerId = 'openai') {
  let c = await app.call('providers.create', { providerId, baseUrl: base, model: 'modele-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

async function runMeeting(configId: string, text = SENT) {
  const input = { configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text };
  const preview = await app.call('providers.preview', input);
  return app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
}

/** Fragments retrouvés dans une valeur rendue par l'API. */
const leaks = (value: unknown): string[] => {
  const text = JSON.stringify(value);
  return FRAGMENTS.filter((f) => text.includes(f));
};

/**
 * Fragments retrouvés dans une table quelconque de l'espace (toutes les tables, toutes les lignes, toutes les colonnes),
 * sauf `sync_ops.params` : paramètres de l'appel gardés pour tout appel par le journal du poste (voir l'en-tête).
 */
function leaksInWorkspace(fragments: readonly string[] = FRAGMENTS): string[] {
  const db = app.requireSession().db;
  const out: string[] = [];
  for (const { name } of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
    for (const row of db.all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`)) {
      for (const [column, value] of Object.entries(row)) {
        if (name === 'sync_ops' && column === 'params') continue;
        const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
        for (const f of fragments) if (text.includes(f)) out.push(`${name}.${column} : ${f}`);
      }
    }
  }
  return [...new Set(out)];
}

describe('sonde P10 rejouée : un serveur recopie le texte envoyé dans son message d’erreur', () => {
  it('mode équipe : un autre compte sans droit « finance » ne lit rien du texte envoyé (traces, historique, journal)', async () => {
    const c = await connection();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Point configuré (jamais joint) : le journal de synchronisation du poste est réellement écrit (« non inscrit »).
    await app.call('sync.configure', { url: 'http://127.0.0.1:9', profile: 'poste' });
    const WS = { kind: 'workspace' } as const;
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
    const basile = await app.call('access.createAccount', { name: 'Basile' });
    const role = await app.call('access.createRole', { name: 'Lecteur des traces', permissions: ['projects.list', 'projects.get', 'providers.runs', 'history.list'].map(cap) });
    await app.call('access.assign', { accountId: basile.id, roleId: role.id, scope: WS });

    // Le propriétaire lance « Réunion — actions » : échec ; il reçoit le message du fournisseur sur le moment.
    const r = await runMeeting(c.id);
    expect(r.run).toMatchObject({ outcome: 'failed', errorKind: 'bad_request', proposalIds: [] });
    expect(r.run.error).toContain('12 345 euros est confidentiel');
    expect(r.run.error).toMatch(/Requête refusée par le fournisseur \(400\)/);
    expect(r.run.error).not.toContain(KEY);

    // Basile (sans « finance ») lit les traces et l'historique, comme dans la sonde P10 : rien du texte envoyé.
    await app.call('access.selectAccount', { accountId: basile.id });
    await expect(app.call('finance.budget', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const runs = await app.call('providers.runs', {});
    expect(runs.map((x) => x.id)).toContain(r.run.id);
    expect(leaks(runs)).toEqual([]);
    const history = [...(await app.call('history.list', { projectId, limit: 200 })), ...(await app.call('history.list', { limit: 1000 }))];
    expect(leaks(history)).toEqual([]);
    const failed = history.find((e) => e.entityKind === 'provider_run' && e.entityId === r.run.id)!;
    expect(failed.data).toMatchObject({ summary: expect.stringMatching(/échec, aucune proposition créée — Requête refusée par le fournisseur \(400\)/) });
    expect(leaks(await app.call('sync.journal', {}))).toEqual([]);

    // Ce qui est gardé : statut, nature de l'erreur, message fixe ; rien du texte du serveur.
    await app.call('access.selectAccount', { accountId: owner.id });
    const kept = (await app.call('providers.runs', { projectId }))[0]!;
    expect(kept).toMatchObject({ id: r.run.id, outcome: 'failed', errorKind: 'bad_request' });
    expect(kept.error).toMatch(/Requête refusée par le fournisseur \(400\)\. Message du fournisseur non conservé/);
    expect(leaks(kept)).toEqual([]);
    // Journal du poste réellement écrit pour cet envoi (ligne du propriétaire), sans rien du texte envoyé.
    const journal = await app.call('sync.journal', {});
    expect(journal.entries.map((e) => e.method)).toContain('providers.run');
    expect(leaks(journal)).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
  });

  it('mode individuel : rien gardé non plus ; l’appelant reçoit le message sur le moment', async () => {
    const c = await connection();
    const r = await runMeeting(c.id);
    expect(r.run.outcome).toBe('failed');
    expect(r.run.error).toContain(`Invalid request near: Compte rendu :\n\n${SENT} [${MARK}]`);
    expect(leaks(await app.call('providers.runs', {}))).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaks(await app.call('sync.journal'))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
    // Persistance : la trace relue après réouverture garde le message fixe.
    const dir = join(env.workspacesDir, 'ws');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    const again = await app.call('providers.runs', {});
    expect(again[0]!.error).toMatch(/Requête refusée par le fournisseur \(400\)/);
    expect(leaks(again)).toEqual([]);
  });

  it('panne après une partie déjà reçue (texte en plusieurs parties) : la note des parties est gardée, pas le message', async () => {
    const c = await connection();
    behaviour.chat = (sent, n) => (n === 1 ? ok(JSON.stringify({ actions: [{ title: 'Envoyer le compte rendu', assignee: null, due: null, excerpt: null }] })) : echo400(sent.slice(-80)));
    const long = `${'Point d’avancement sans enjeu. '.repeat(800)}${SENT}`;
    const r = await runMeeting(c.id, long);
    expect(r.run.outcome).toBe('failed');
    expect(r.run.error).toContain('12 345 euros est confidentiel');
    expect(r.run.error).toMatch(/1 partie\(s\) sur 2 déjà reçue\(s\) avant la panne/);
    const kept = (await app.call('providers.runs', {}))[0]!;
    expect(kept.error).toMatch(/Requête refusée par le fournisseur \(400\).*1 partie\(s\) sur 2 déjà reçue\(s\) avant la panne : non conservée\(s\)/);
    expect(leaks(kept)).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
  });

  it('échec d’écriture des propositions (simulé) : le détail, qui cite la réponse tirée du texte envoyé, n’est pas gardé', async () => {
    const c = await connection();
    // L'assistant répond (200) avec une action dont le titre reprend le texte envoyé.
    behaviour.chat = () => ok(JSON.stringify({ actions: [{ title: 'Valider le budget révisé de 12 345 euros', assignee: null, due: null, excerpt: null }] }));
    // Panne d'écriture simulée (aucun moyen sûr de la provoquer par l'API) : son message cite le titre reçu.
    const spy = vi.spyOn(ProposalService.prototype, 'create').mockImplementation((params) => {
      throw new PosError('CONFLICT', `Proposition « ${'payload' in params ? (params.payload.title ?? '') : ''} » non enregistrée (panne simulée).`);
    });
    try {
      const r = await runMeeting(c.id);
      expect(r.run).toMatchObject({ outcome: 'failed', errorKind: 'invalid_response', proposalIds: [] });
      // Sur le moment, l'appelant voit le détail.
      expect(r.run.error).toContain('Valider le budget révisé de 12 345 euros');
      expect(r.proposals).toEqual([]);
    } finally {
      spy.mockRestore();
    }
    const kept = (await app.call('providers.runs', {}))[0]!;
    expect(kept.error).toBe('Les propositions n’ont pas pu être enregistrées (CONFLICT) : détail montré à l’envoi seulement, non conservé. Aucune proposition créée.');
    expect(leaks(kept)).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
    expect(await app.call('proposals.list', { projectId })).toEqual([]);
  });
});

describe('test de connexion : le message du serveur n’est pas gardé', () => {
  it('liste des modèles et requête de test refusées en recopiant la requête : étapes et erreur gardées sans texte du serveur', async () => {
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    behaviour.models = () => ({ status: 400, body: { error: { message: `Listing refused for ${MARK}` } } });
    behaviour.test = (sent) => echo400(sent);
    const t = await app.call('providers.test', { id: c.id });
    expect(t).toMatchObject({ ok: false, errorKind: 'bad_request' });
    // Sur le moment, l'auteur du test voit le message du serveur (épuré des secrets).
    expect(JSON.stringify(t)).toContain(MARK);
    expect(JSON.stringify(t)).not.toContain(KEY);
    const stored = (await app.call('providers.get', { id: c.id })).lastTest!;
    expect(stored.id).toBe(t.id);
    expect(stored.error).toMatch(/Requête refusée par le fournisseur \(400\)\. Message du fournisseur non conservé/);
    expect(stored.steps.map((s) => [s.label, s.ok])).toEqual(t.steps.map((s) => [s.label, s.ok]));
    expect(stored.steps.find((s) => s.label === 'Liste des modèles')!.detail).toMatch(/Requête refusée par le fournisseur \(400\).*Saisissez le modèle explicitement/);
    expect(leaks(stored)).toEqual([]);
    expect(leaks(await app.call('providers.list', {}))).toEqual([]);
    expect(leaks(await app.call('history.list', { entityId: c.id }))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
  });
});

describe('erreurs de clé, de quota et de modèle : compréhensibles dans ce qui est gardé', () => {
  it('clé refusée (test), quota épuisé et modèle introuvable (envoi)', async () => {
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    behaviour.models = () => ({ status: 401, body: { error: { message: `Incorrect API key provided: sk-cle****0010. ${MARK}`, type: 'invalid_request_error', code: 'invalid_api_key' } } });
    const bad = await app.call('providers.test', { id: c.id });
    expect(bad).toMatchObject({ ok: false, errorKind: 'auth' });
    const badKept = (await app.call('providers.get', { id: c.id })).lastTest!;
    expect(badKept.error).toMatch(/Accès refusé par le fournisseur \(401\) : vérifiez la clé enregistrée\. Motif indiqué par le fournisseur : clé refusée\./);
    expect(leaks(badKept)).toEqual([]);

    behaviour.models = null;
    c = await connection();
    behaviour.chat = (sent) => ({ status: 429, body: { error: { message: `You exceeded your current quota. ${sent} ${MARK}`, type: 'insufficient_quota', code: 'insufficient_quota' } } });
    const quota = await runMeeting(c.id);
    expect(quota.run).toMatchObject({ outcome: 'failed', errorKind: 'rate_limit' });
    behaviour.chat = (sent) => ({ status: 404, body: { error: { message: `The model modele-a does not exist (${sent}) ${MARK}`, type: 'invalid_request_error', code: 'model_not_found' } } });
    const model = await runMeeting(c.id);
    expect(model.run).toMatchObject({ outcome: 'failed', errorKind: 'not_found' });
    const runs = await app.call('providers.runs', {});
    expect(runs.find((x) => x.id === quota.run.id)!.error).toMatch(/Limite d’utilisation atteinte \(429\).*Motif indiqué par le fournisseur : quota ou crédit épuisé\./);
    expect(runs.find((x) => x.id === model.run.id)!.error).toMatch(/introuvable \(404\) : vérifiez l’adresse et le modèle\. Motif indiqué par le fournisseur : modèle introuvable\./);
    expect(leaks(runs)).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
  });
});

/** Transcription d'un audio importé par un moteur externe (serveur local) ; erreur levée par `recordings.transcribe`. */
async function failingTranscription(): Promise<{ code: string; message: string; details?: { kind?: string; providerMessage?: string } }> {
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-10-01' })).meeting.id;
  await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction de projet', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  mkdirSync(join(env.root, 'sources'));
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const engine = await connection('transcription-external');
  const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
  return (await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true }).catch((e: unknown) => e)) as {
    code: string;
    message: string;
    details?: { kind?: string; providerMessage?: string };
  };
}

describe('transcription : le message du moteur n’est gardé ni par les traces ni par l’historique', () => {
  it('moteur qui recopie le début de l’audio reçu : refus lisible, rien gardé ; message rendu à l’appelant à part', async () => {
    behaviour.audio = (head) => echo400(head);
    const err = await failingTranscription();
    expect(err).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Requête refusée par le fournisseur \(400\)\. Message du fournisseur non conservé/) });
    expect(err.message).not.toContain(MARK);
    expect(err.message).not.toContain('WAVEfmt');
    // Sur le moment seulement : message du moteur dans le détail de l'erreur, épuré des secrets.
    expect(err.details).toMatchObject({ kind: 'bad_request', providerMessage: expect.stringContaining(MARK) });
    expect(err.details!.providerMessage).not.toContain(KEY);
    const failed = (await app.call('history.list', { projectId, limit: 50 })).find((e) => e.entityKind === 'recording_transcript' && e.action === 'failed')!;
    expect(failed.data).toMatchObject({ summary: expect.stringMatching(/échouée, rien n’a été enregistré : Requête refusée par le fournisseur \(400\)/) });
    const history = JSON.stringify(await app.call('history.list', { limit: 1000 }));
    expect(history).not.toContain(MARK);
    expect(history).not.toContain('WAVEfmt');
    expect(leaksInWorkspace()).toEqual([]);
  });
});

/**
 * Relecture du tour 1 (constat majeur) : en mode équipe, les avertissements d'un envoi gardés dans la trace
 * (`provider_runs.warnings`, rendue par `providers.runs`) recopiaient, dans les branches d'erreur de la création des
 * propositions (refus pour le compte, valeurs non reprises), le titre et le détail tirés de la réponse de l'assistant,
 * donc du texte envoyé. La trace n'en garde plus qu'un avertissement neutre (rang de l'action, code de l'erreur) ; le
 * texte complet n'est rendu qu'à l'appelant, dans la réponse de l'appel.
 */
describe('création des propositions : refus et valeurs non reprises gardés sans titre ni valeur', () => {
  /** Compte qui lance l'assistant sans droit de proposer (Noé) et lecteur des traces sans droit « finance » (Basile). */
  async function teamAccounts() {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const WS = { kind: 'workspace' } as const;
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
    const make = async (name: string, permissions: AccessPermission[]) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const account = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: account.id, roleId: role.id, scope: WS });
      return account;
    };
    const noe = await make('Noé', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, cap('providers.run')]);
    const basile = await make('Basile', ['projects.list', 'projects.get', 'providers.runs', 'history.list'].map(cap));
    return { owner, noe, basile };
  }

  it('mode équipe : proposition refusée pour le compte qui lance ; l’autre compte ne lit ni titre ni valeur dans la trace', async () => {
    const c = await connection();
    const { owner, noe, basile } = await teamAccounts();
    // L'assistant répond (200) avec une action dont le titre reprend le texte envoyé ; citation exacte (aucun
    // avertissement de lecture de la réponse : seule la branche du refus est en jeu).
    behaviour.chat = () => ok(JSON.stringify({ actions: [{ title: 'Valider le budget révisé de 12 345 euros', assignee: null, due: null, excerpt: 'le budget révisé de 12 345 euros est confidentiel.' }] }));
    await app.call('access.selectAccount', { accountId: noe.id });
    const r = await runMeeting(c.id);
    expect(r.run).toMatchObject({ outcome: 'proposed', proposalIds: [] });
    expect(r.proposals).toEqual([]);
    // Sur le moment, Noé voit le titre et le motif du refus.
    expect(r.run.warnings.join(' ')).toMatch(/« Valider le budget révisé de 12 345 euros » : proposition refusée pour le compte « Noé » \(/);

    await app.call('access.selectAccount', { accountId: basile.id });
    await expect(app.call('finance.budget', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const runs = await app.call('providers.runs', {});
    const kept = runs.find((x) => x.id === r.run.id)!;
    expect(kept.warnings).toEqual([
      'Action 1 sur 1 retenue(s) de la réponse : proposition refusée pour le compte « Noé » (FORBIDDEN) ; titre et détail montrés à l’envoi seulement, non conservés.',
      'Aucune proposition n’a pu être créée pour ce compte (droits).',
    ]);
    expect(leaks(runs)).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaks(await app.call('history.list', { projectId, limit: 200 }))).toEqual([]);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(leaksInWorkspace()).toEqual([]);
    // Persistance : la trace relue après réouverture garde l'avertissement neutre.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await app.call('providers.runs', {})).find((x) => x.id === r.run.id)!.warnings).toEqual(kept.warnings);
  });

  it('valeurs non reprises (refus de validation simulé, qui cite la valeur reçue) : proposition créée sans valeurs, trace neutre', async () => {
    const c = await connection();
    behaviour.chat = () => ok(JSON.stringify({ actions: [{ title: 'Préparer le dossier', assignee: 'Alice, budget révisé de 12 345 euros', due: null, excerpt: 'Alice prépare le dossier.' }] }));
    // Refus de validation simulé (aucun moyen sûr de le provoquer avec la méthode intégrée) : son détail cite la valeur.
    const original = ProposalService.prototype.create;
    const spy = vi.spyOn(ProposalService.prototype, 'create').mockImplementation(function (this: ProposalService, params) {
      const fields: Record<string, unknown> = 'payload' in params ? (params.payload.fields ?? {}) : {};
      if (Object.keys(fields).length) {
        throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', [{ path: 'fields.responsable', message: `Responsable « ${String(fields.responsable)} » refusé (refus simulé).` }]);
      }
      return original.call(this, params);
    });
    let r: Awaited<ReturnType<typeof runMeeting>>;
    try {
      r = await runMeeting(c.id, `Alice prépare le dossier. ${SENT}`);
    } finally {
      spy.mockRestore();
    }
    expect(r.run.outcome).toBe('proposed');
    expect(r.proposals.map((x) => x.payload.title)).toEqual(['Préparer le dossier']);
    expect(r.proposals[0]!.payload.fields).not.toHaveProperty('responsable');
    // Sur le moment, l'appelant voit le titre et la valeur refusée.
    expect(r.run.warnings).toEqual(['« Préparer le dossier » : valeurs non reprises (Responsable « Alice, budget révisé de 12 345 euros » refusé (refus simulé).).']);
    const kept = (await app.call('providers.runs', {})).find((x) => x.id === r.run.id)!;
    expect(kept.warnings).toEqual(['Action 1 sur 1 retenue(s) de la réponse : valeurs non reprises (VALIDATION) ; titre et détail montrés à l’envoi seulement, non conservés.']);
    expect(leaks(kept)).toEqual([]);
    expect(leaks(await app.call('history.list', { limit: 1000 }))).toEqual([]);
    expect(leaksInWorkspace()).toEqual([]);
  });
});

/**
 * Relecture du tour 1 (constat mineur) : le texte rendu à l'appelant est le seul endroit où le message du serveur
 * apparaît ; il doit être épuré des secrets. Serveur qui recopie la clé reçue, entière (en-tête) et tronquée.
 */
describe('message rendu à l’appelant : épuré de la clé recopiée par le serveur', () => {
  const TRUNC = `${KEY.slice(0, 6)}****${KEY.slice(-4)}`;
  const KEY_PIECES = [KEY, TRUNC, 'factice-GARDE', 'GARDE-QXZW', 'QXZW-0010'];
  const echoKey = (sent: string, auth: string): Reply => ({ status: 400, body: { error: { message: `Invalid request near: ${sent} — header ${auth} — key ${TRUNC} [${MARK}]`, type: 'invalid_request_error' } } });
  const pieces = (text: string) => KEY_PIECES.filter((k) => text.includes(k));

  it('envoi : `run.error` rendu porte le message du serveur sans la clé ; rien gardé', async () => {
    const c = await connection();
    let echoed = '';
    behaviour.chat = (sent, _n, auth) => {
      echoed = auth;
      return echoKey(sent, auth);
    };
    const r = await runMeeting(c.id);
    // Le serveur a bien reçu (et recopié) la clé entière.
    expect(echoed).toBe(`Bearer ${KEY}`);
    expect(r.run.outcome).toBe('failed');
    expect(r.run.error).toContain(MARK);
    expect(r.run.error).toContain('••••');
    expect(pieces(r.run.error!)).toEqual([]);
    const runs = await app.call('providers.runs', {});
    expect(pieces(JSON.stringify(runs))).toEqual([]);
    expect(leaks(runs)).toEqual([]);
    expect(pieces(JSON.stringify(await app.call('history.list', { limit: 1000 })))).toEqual([]);
    expect(leaksInWorkspace([...FRAGMENTS, ...KEY_PIECES])).toEqual([]);
  });

  it('transcription : `details.providerMessage` rendu porte le message du moteur sans la clé ; rien gardé', async () => {
    let echoed = '';
    behaviour.audio = (head, auth) => {
      echoed = auth;
      return echoKey(head, auth);
    };
    const err = await failingTranscription();
    expect(echoed).toBe(`Bearer ${KEY}`);
    expect(err.code).toBe('CONFLICT');
    expect(err.details!.providerMessage).toContain(MARK);
    expect(err.details!.providerMessage).toContain('••••');
    expect(pieces(err.details!.providerMessage!)).toEqual([]);
    expect(pieces(err.message)).toEqual([]);
    expect(err.message).not.toContain(MARK);
    expect(pieces(JSON.stringify(await app.call('history.list', { limit: 1000 })))).toEqual([]);
    expect(leaksInWorkspace([...FRAGMENTS, ...KEY_PIECES])).toEqual([]);
  });
});
