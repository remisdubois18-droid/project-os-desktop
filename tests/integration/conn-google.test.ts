/**
 * D-587 — Google Agenda et Drive par l'API réelle du backend, contre un faux Google local (aucun compte réel : ces essais
 * prouvent le circuit du produit, pas le service de Google).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { googleAgendaPort } from '../../src/backend/modules/connectors/google/agenda-port';
import { AgendaConflictError, AgendaExistsError, AgendaUnknownOutcomeError, type AgendaDraft, type AgendaPort } from '../../src/core/connectors/agenda/port';
import { GOOGLE_SCOPES, type GoogleUses } from '../../src/core/connectors/google/config';
import type { GoogleAccount } from '../../src/core/contracts/api/connectors-google';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedGoogle, type SimulatedGoogle } from '../helpers/simulated/google-server';

let sim: SimulatedGoogle;
let env: TestEnv;
let app: BackendApp;
let secrets: MemorySecretStore;
let projectId: string;
let clockAt: string | undefined;

beforeAll(async () => {
  sim = await startSimulatedGoogle();
  process.env.POS_GOOGLE_AUTH_BASE = sim.url;
  process.env.POS_GOOGLE_API_BASE = sim.url;
});
afterAll(async () => {
  delete process.env.POS_GOOGLE_AUTH_BASE;
  delete process.env.POS_GOOGLE_API_BASE;
  await sim.close();
});
beforeEach(async () => {
  sim.reset();
  clockAt = undefined;
  secrets = new MemorySecretStore();
  env = testEnv();
  app = env.makeApp({ secrets, clock: () => new Date(clockAt ?? Date.now()) });
  app.registerHandlers({ 'shell.openExternal': () => Promise.resolve({ opened: true }) }, { override: true });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  for (const a of await app.call('connectors.googleAccounts').catch(() => [] as GoogleAccount[])) if (a.state === 'pending') await app.call('connectors.googleDisconnect', { id: a.id }).catch(() => undefined);
  env.cleanup();
});

const ALL: GoogleUses = { agenda: 'write', drive: 'all' };
const create = (uses: GoogleUses = ALL, clientSecret: string | undefined = sim.clientSecret) => app.call('connectors.googleCreate', { label: 'Compte de Camille', clientId: sim.clientId, uses, ...(clientSecret ? { clientSecret } : {}) });
const account = async (id: string) => (await app.call('connectors.googleAccounts')).find((a) => a.id === id)!;

async function settle(id: string, deny = false): Promise<GoogleAccount> {
  const pending = await app.call('connectors.googleConnect', { id });
  await sim.approve(pending.pending!.authorizationUrl, deny);
  for (let i = 0; i < 300; i++) {
    const a = await account(id);
    if (a.state !== 'pending') return a;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}
const connected = async (uses?: GoogleUses) => settle((await create(uses)).id);

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
/** Ni jeton, ni code secret hors du coffre. */
function expectNoSecretIn(...values: unknown[]): void {
  expect(sim.issued.length).toBeGreaterThan(0);
  const texts = [...values.map((v) => JSON.stringify(v) ?? ''), ...filesUnder(env.root).map((f) => readFileSync(f).toString('latin1'))];
  for (const s of [...sim.issued, sim.clientSecret]) for (const t of texts) expect(t.includes(s)).toBe(false);
}
const journal = () => app.requireSession().db.all('SELECT * FROM events');

async function projectDocument(content = 'Note de cadrage du projet'): Promise<string> {
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'cadrage.txt'), content);
  return (await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'cadrage.txt'), title: 'Note de cadrage' })).item.id;
}

describe('Compte Google', () => {
  it('se connecte avec PKCE et le code secret de l’organisation ; aucun secret hors du coffre', async () => {
    const a = await connected();
    expect(a).toMatchObject({ state: 'connected', username: sim.email, missing: [], hasClientSecret: true, lastError: null });
    const exchange = new URLSearchParams(sim.calls('POST', '/token')[0]!.body);
    expect(exchange.get('grant_type')).toBe('authorization_code');
    expect(exchange.get('client_secret')).toBe(sim.clientSecret);
    const test = await app.call('connectors.googleTest', { id: a.id });
    expect(test).toMatchObject({ ok: true, error: null });
    expect(test.steps.map((s) => s.label)).toEqual(['Connexion', 'Agenda', 'Drive']);
    expectNoSecretIn(a, test, journal());
  });

  it('ne demande que les portées des usages choisis', async () => {
    const a = await create({ agenda: 'read', drive: 'own' });
    const { pending } = await app.call('connectors.googleConnect', { id: a.id });
    const q = new URL(pending!.authorizationUrl).searchParams;
    expect(q.get('scope')!.split(' ')).toEqual(['openid', 'email', GOOGLE_SCOPES.calendarList, GOOGLE_SCOPES.eventsRead, GOOGLE_SCOPES.driveFile]);
    expect(q.get('redirect_uri')).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(pending!.authorizationUrl).not.toContain(sim.clientSecret);
  });

  it('refuse un identifiant qui n’est pas celui d’une application Google, et un compte sans usage', async () => {
    await expect(app.call('connectors.googleCreate', { label: 'x', clientId: 'autre', uses: ALL })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(create({ agenda: 'none', drive: 'none' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('connectors.googleAccounts')).toEqual([]);
  });

  it('refus sur la page de Google, puis code secret manquant : dit, et rien n’est gardé', async () => {
    const a = await create(ALL, '');
    expect((await settle(a.id, true)).lastError).toContain('access_denied');
    const again = await settle(a.id);
    expect(again).toMatchObject({ state: 'disconnected', hasClientSecret: false });
    expect(again.lastError).toContain('client_secret');
    expect((await app.call('connectors.googleSetSecret', { id: a.id, clientSecret: sim.clientSecret })).hasClientSecret).toBe(true);
    expect((await settle(a.id)).state).toBe('connected');
  });

  it('un usage décoché chez Google est dit, et refusé avant tout échange', async () => {
    sim.declined = [GOOGLE_SCOPES.drive];
    const a = await connected();
    expect(a.missing).toHaveLength(1);
    sim.log = [];
    await expect(app.call('connectors.storagePlaces', { kind: 'google', id: a.id })).rejects.toThrow(/pas accordé/);
    expect(sim.log).toEqual([]);
    await expect(app.call('connectors.googleCalendars', { id: a.id })).resolves.toEqual([]);
  });

  it('renouvelle un jeton refusé une seule fois, et garde le jeton de renouvellement', async () => {
    const a = await connected();
    sim.valid.clear();
    sim.log = [];
    // Deux lectures ensemble partagent le même renouvellement.
    await Promise.all([app.call('connectors.googleCalendars', { id: a.id }), app.call('connectors.googleCalendars', { id: a.id })]);
    expect(sim.calls('POST', '/token')).toHaveLength(1);
    expect(new URLSearchParams(sim.calls('POST', '/token')[0]!.body).has('scope')).toBe(false);
    sim.valid.clear();
    await app.call('connectors.googleCalendars', { id: a.id });
    expect(sim.calls('POST', '/token')).toHaveLength(2);
    expect((await account(a.id)).state).toBe('connected');
    expectNoSecretIn();
  });

  it('renouvelle avant l’échéance, sans attendre un refus', async () => {
    const a = await connected();
    clockAt = new Date(Date.now() + 59 * 60_000).toISOString();
    sim.log = [];
    await app.call('connectors.googleCalendars', { id: a.id });
    expect(sim.log.map((l) => l.path)).toEqual(['/token', '/calendar/v3/users/me/calendarList']);
  });

  it('accès retiré chez Google : reconnexion demandée, plus aucun jeton envoyé', async () => {
    const a = await connected();
    sim.valid.clear();
    sim.refreshFails = 'invalid_grant';
    await expect(app.call('connectors.googleCalendars', { id: a.id })).rejects.toThrow(/Reconnexion nécessaire/);
    expect((await account(a.id)).state).toBe('reconnect');
    sim.log = [];
    await expect(app.call('connectors.googleCalendars', { id: a.id })).rejects.toThrow(/Reconnexion nécessaire/);
    expect(sim.log).toEqual([]);
    sim.refreshFails = null;
    expect((await settle(a.id)).state).toBe('connected');
  });

  it('accès retiré chez Google : l’écran en est averti, sans ligne au Journal ; un renouvellement réussi ne dit rien', async () => {
    const a = await connected();
    const notices: ChangeNotice[] = [];
    // L'état des connexions a son propre avis (D-1020) : ici, ceux du compte.
    app.onChange((n) => notices.push(...n.filter((x) => x.entityKind !== 'connector_check')));
    sim.valid.clear();
    await app.call('connectors.googleCalendars', { id: a.id });
    expect(notices).toEqual([]);
    const before = journal();
    sim.valid.clear();
    sim.refreshFails = 'invalid_grant';
    await expect(app.call('connectors.googleCalendars', { id: a.id })).rejects.toThrow(/Reconnexion nécessaire/);
    expect(notices).toEqual([{ entityKind: 'google_account', entityId: a.id, projectId: null, action: 'updated' }]);
    expect(journal()).toEqual(before);
  });

  it('panne passagère du service de jetons : la connexion reste valable', async () => {
    const a = await connected();
    sim.valid.clear();
    sim.refreshFails = 'server_error';
    await expect(app.call('connectors.googleCalendars', { id: a.id })).rejects.toThrow(/Rien n’a été lu/);
    expect((await account(a.id)).state).toBe('connected');
    sim.refreshFails = null;
    await expect(app.call('connectors.googleCalendars', { id: a.id })).resolves.toEqual([]);
  });

  it('déconnexion : jetons effacés, accès annulé chez Google, ou dit s’il ne le confirme pas', async () => {
    const a = await connected();
    expect(secrets.keys('connectors/google-')).toHaveLength(2);
    const done = await app.call('connectors.googleDisconnect', { id: a.id });
    expect(done).toMatchObject({ state: 'disconnected', revoked: true });
    expect(sim.calls('POST', '/revoke')).toHaveLength(1);
    expect(secrets.keys('connectors/google-')).toHaveLength(1);
    await settle(a.id);
    sim.revokeFails = true;
    expect((await app.call('connectors.googleDisconnect', { id: a.id })).revoked).toBe(false);
    const { rev } = await account(a.id);
    await app.call('connectors.googleArchive', { id: a.id, rev });
    expect(secrets.keys('connectors/google-')).toEqual([]);
    expect(await app.call('connectors.googleAccounts')).toEqual([]);
  });
});

const CAL = 'camille.essai@exemple.org';
const event = (id: string, start: string, end: string, more: Record<string, unknown> = {}) => ({ id, iCalUID: `${id}@google.com`, etag: `"${id}-1"`, status: 'confirmed', summary: `Réunion ${id}`, start: { dateTime: start, timeZone: 'Europe/Paris' }, end: { dateTime: end, timeZone: 'Europe/Paris' }, ...more });
const DRAFT: AgendaDraft = { ownKey: 'objet-1@project-os', title: 'Comité', description: 'Ordre du jour', location: 'Salle A', start: { dateTime: '2026-12-10T14:00', timeZone: 'Europe/Paris' }, end: { dateTime: '2026-12-10T15:00', timeZone: 'Europe/Paris' } };

describe('Google Agenda : port', () => {
  let port: AgendaPort;
  let id: string;
  const open = async (uses: GoogleUses = ALL) => {
    sim.calendars = [
      { id: CAL, summary: 'Camille', accessRole: 'owner' },
      { id: 'equipe@exemple.org', summary: 'Équipe', accessRole: 'reader' },
    ];
    sim.events.set(CAL, []);
    id = (await connected(uses)).id;
    port = googleAgendaPort(app.requireSession(), secrets, id);
  };

  it('liste les agendas sur plusieurs pages, et dit lesquels se modifient', async () => {
    await open();
    sim.pageSize = 1;
    expect(await port.calendars()).toEqual([
      { id: CAL, label: 'Camille', writable: true },
      { id: 'equipe@exemple.org', label: 'Équipe', writable: false },
    ]);
  });

  it('lit toutes les pages, en jours civils ; une page en panne rend une erreur', async () => {
    await open();
    sim.pageSize = 2;
    sim.events.set(CAL, [
      event('veille', '2026-12-09T09:00:00+01:00', '2026-12-09T10:00:00+01:00'),
      event('minuit', '2026-12-10T00:15:00+01:00', '2026-12-10T01:00:00+01:00'),
      event('serie_1', '2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z', { recurringEventId: 'serie' }),
      event('prive', '2026-12-10T12:00:00+01:00', '2026-12-10T13:00:00+01:00', { visibility: 'private', location: 'Cabinet' }),
      { ...event('jour', '', ''), start: { date: '2026-12-10' }, end: { date: '2026-12-11' } },
      event('lendemain', '2026-12-11T00:00:00+01:00', '2026-12-11T01:00:00+01:00'),
    ]);
    const period = { calendarId: CAL, from: '2026-12-10', to: '2026-12-11' };
    const read = await port.list(period);
    expect(read.map((e) => e.id)).toEqual(['minuit', 'serie_1', 'prive', 'jour']);
    expect(read[1]).toMatchObject({ recurring: true, start: { dateTime: '2026-12-10T11:00', timeZone: 'Europe/Paris' } });
    expect(read[2]).toMatchObject({ private: true, title: '', location: '' });
    expect(read[3]).toMatchObject({ start: { date: '2026-12-10' }, end: { date: '2026-12-11' } });
    const first = sim.log.length;
    await port.list(period);
    const second = sim.log.slice(first).filter((l) => l.query.get('pageToken'));
    expect(second.length).toBeGreaterThan(0);
    // Troisième page en panne : jamais une liste plus courte.
    let seen = 0;
    const get = sim.events.get(CAL)!;
    sim.events.set(CAL, new Proxy(get, { get: (t, k, r) => { if (k === 'filter' && ++seen === 2) sim.events.delete(CAL); return Reflect.get(t, k, r) as unknown; } }));
    await expect(port.list(period)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('crée avec sa clé, retrouve, modifie sans perdre le reste, retire', async () => {
    await open();
    const made = await port.create({ calendarId: CAL, draft: DRAFT });
    expect(await port.get({ calendarId: CAL, id: made.id })).toMatchObject({ ...DRAFT, id: made.id, uid: made.uid, etag: made.etag, recurring: false, private: false });
    expect(sim.calls('POST', '/calendar')[0]!.query.get('sendUpdates')).toBe('none');
    // Invités et rappel ajoutés dans Google : rendus tels quels.
    Object.assign(sim.events.get(CAL)![0]!, { attendees: [{ email: 'invite@exemple.org' }], reminders: { useDefault: false } });
    const next = await port.update({ calendarId: CAL, id: made.id, etag: made.etag!, draft: { ...DRAFT, title: 'Comité reporté' } });
    expect(next.etag).not.toBe(made.etag);
    expect(sim.calls('PUT', '/calendar')[0]!.headers['if-match']).toBe(made.etag);
    expect(sim.events.get(CAL)![0]).toMatchObject({ summary: 'Comité reporté', attendees: [{ email: 'invite@exemple.org' }], reminders: { useDefault: false } });
    await port.remove({ calendarId: CAL, id: made.id, etag: next.etag! });
    expect(sim.calls('DELETE', '/calendar')[0]!.headers['if-match']).toBe(next.etag);
    expect(await port.get({ calendarId: CAL, id: made.id })).toBeNull();
    expect(await port.get({ calendarId: CAL, id: 'inconnu' })).toBeNull();
  });

  it('événement changé entre-temps : conflit, rien n’est écrasé', async () => {
    await open();
    const made = await port.create({ calendarId: CAL, draft: DRAFT });
    Object.assign(sim.events.get(CAL)![0]!, { summary: 'Changé par un autre', etag: '"autre"' });
    await expect(port.update({ calendarId: CAL, id: made.id, etag: made.etag!, draft: DRAFT })).rejects.toBeInstanceOf(AgendaConflictError);
    await expect(port.remove({ calendarId: CAL, id: made.id, etag: made.etag! })).rejects.toBeInstanceOf(AgendaConflictError);
    expect([...sim.calls('PUT', '/calendar'), ...sim.calls('DELETE', '/calendar')]).toEqual([]);
    // Changé entre la relecture et l'écriture : refusé par Google (412).
    sim.fail = { match: 'PUT', status: 412, reason: 'conditionNotMet' };
    await expect(port.update({ calendarId: CAL, id: made.id, etag: '"autre"', draft: DRAFT })).rejects.toBeInstanceOf(AgendaConflictError);
    expect(sim.events.get(CAL)![0]).toMatchObject({ summary: 'Changé par un autre' });
  });

  it('écriture coupée ou en erreur chez Google : issue inconnue, jamais renvoyée', async () => {
    await open();
    sim.fail = { match: 'POST /calendar', reset: true };
    await expect(port.create({ calendarId: CAL, draft: DRAFT })).rejects.toBeInstanceOf(AgendaUnknownOutcomeError);
    expect(sim.events.get(CAL)).toHaveLength(1);
    // Un second envoi reconnaît l'événement par sa clé, au lieu d'en écrire un autre.
    await expect(port.create({ calendarId: CAL, draft: DRAFT })).rejects.toBeInstanceOf(AgendaExistsError);
    expect(sim.events.get(CAL)).toHaveLength(1);
    sim.fail = { match: 'POST /calendar', status: 503 };
    await expect(port.create({ calendarId: CAL, draft: { ...DRAFT, ownKey: 'autre@project-os' } })).rejects.toBeInstanceOf(AgendaUnknownOutcomeError);
    expect(sim.calls('POST', '/calendar')).toHaveLength(2);
  });

  it('ne touche pas une série, et n’écrit pas avec un compte de lecture', async () => {
    await open();
    sim.events.set(CAL, [event('serie_1', '2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z', { recurringEventId: 'serie' })]);
    await expect(port.update({ calendarId: CAL, id: 'serie_1', etag: '"serie_1-1"', draft: DRAFT })).rejects.toThrow(/se répète/);
    await expect(port.remove({ calendarId: CAL, id: 'serie_1', etag: '"serie_1-1"' })).rejects.toThrow(/se répète/);
    await open({ agenda: 'read', drive: 'none' });
    expect((await port.calendars()).every((c) => !c.writable)).toBe(true);
    await expect(port.create({ calendarId: CAL, draft: DRAFT })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.calls('POST', '/calendar').concat(sim.calls('PUT', '/calendar'), sim.calls('DELETE', '/calendar'))).toEqual([]);
  });
});

describe('Google Agenda : relevé proposé à un projet', () => {
  it('écarte le privé, ne retient rien d’office, puis ajoute la réunion retenue', async () => {
    sim.events.set(CAL, [
      event('point', '2026-12-10T09:00:00+01:00', '2026-12-10T10:00:00+01:00'),
      event('medecin', '2026-12-10T11:00:00+01:00', '2026-12-10T12:00:00+01:00', { visibility: 'private' }),
    ]);
    const a = await connected({ agenda: 'read', drive: 'none' });
    const filePath = join(env.root, 'google.ics');
    const p = { id: a.id, calendarId: CAL, projectId, from: '2026-12-10', to: '2026-12-10', filePath };
    const r = await app.call('connectors.googleAgenda', p);
    expect(r).toMatchObject({ events: 1, withheld: 1, timeZone: 'Europe/Paris', created: true });
    expect(readFileSync(filePath, 'utf8')).not.toContain('medecin');
    expect(r.analysis.counts.toProject).toBe(0);
    const row = r.analysis.rows.find((x) => x.title === 'Réunion point')!;
    const choices = { rows: { ...r.choices.rows, [row.id]: 'create' as const } };
    const analysis = await app.call('connectors.analyse', { id: r.connectionId, choices });
    await app.call('connectors.apply', { id: r.connectionId, fingerprint: analysis.fingerprint, choices });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toContain('Réunion point');
    // Deuxième relevé au même endroit : la réunion est reconnue.
    const again = await app.call('connectors.googleAgenda', p);
    expect(again.created).toBe(false);
    expect(again.analysis.rows.map((x) => x.status)).toEqual(['unchanged']);
    // Un fichier qui n'est pas un relevé Google n'est jamais remplacé.
    writeFileSync(filePath, 'autre contenu');
    await expect(app.call('connectors.googleAgenda', p)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(filePath, 'utf8')).toBe('autre contenu');
  });
});

const FOLDER = 'application/vnd.google-apps.folder';
describe('Google Drive', () => {
  const tree = () => {
    sim.files.push(
      { id: 'dossier-projets', name: 'Projets', mimeType: FOLDER, parents: ['racine-1'] },
      { id: 'notes', name: 'notes.txt', mimeType: 'text/plain', parents: ['racine-1'], content: Buffer.from('notes') },
      { id: 'cr', name: 'Compte rendu', mimeType: 'application/vnd.google-apps.document', parents: ['dossier-projets'] },
      { id: 'form', name: 'Enquête', mimeType: 'application/vnd.google-apps.form', parents: ['dossier-projets'] },
      { id: 'partage-doc', name: 'Budget.xlsx', mimeType: 'application/octet-stream', parents: ['equipe-1'], driveId: 'equipe-1', content: Buffer.from('budget') },
    );
    sim.drives.push({ id: 'equipe-1', name: 'Équipe' });
  };
  const depositTo = async (id: string, placeId: string, folderId: string, documentId: string, remoteName?: string) => {
    const input = { kind: 'google' as const, id, placeId, folderId, projectId, documentId, ...(remoteName ? { remoteName } : {}) };
    return { input, preview: await app.call('connectors.storageDepositPreview', input) };
  };

  it('parcourt Mon Drive et les Drive partagés, sur plusieurs pages', async () => {
    tree();
    const { id } = await connected();
    const g = { kind: 'google' as const, id };
    const { places } = await app.call('connectors.storagePlaces', g);
    expect(places.map((p) => p.label)).toEqual(['Mon Drive', 'Drive partagé « Équipe »']);
    sim.pageSize = 1;
    const root = await app.call('connectors.storageBrowse', { ...g, placeId: places[0]!.id });
    expect(root).toMatchObject({ name: 'Mon Drive', parentId: null, depositable: true });
    expect(root.entries.map((e) => e.name)).toEqual(['Projets', 'notes.txt']);
    const sub = await app.call('connectors.storageBrowse', { ...g, placeId: places[0]!.id, folderId: 'dossier-projets' });
    expect(sub).toMatchObject({ name: 'Projets', parentId: root.folderId });
    expect(sub.entries.map((e) => [e.name, e.exports])).toEqual([['Compte rendu', ['docx', 'pdf']], ['Enquête', []]]);
    const shared = await app.call('connectors.storageBrowse', { ...g, placeId: 'equipe-1' });
    expect(shared).toMatchObject({ name: 'Équipe', parentId: null });
    expect(shared.entries.map((e) => e.name)).toEqual(['Budget.xlsx']);
    // Un élément d'un autre emplacement n'est pas ouvert par ce chemin.
    await expect(app.call('connectors.storageBrowse', { ...g, placeId: 'equipe-1', folderId: 'dossier-projets' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('dépose après aperçu et accord, une seule fois, et l’inscrit dans l’historique du projet', async () => {
    tree();
    const { id } = await connected();
    const documentId = await projectDocument();
    const { input, preview } = await depositTo(id, 'mon-drive', 'dossier-projets', documentId);
    expect(preview).toMatchObject({ fileName: 'Note de cadrage.txt', folderName: 'Projets', nameTaken: false, from: sim.email, version: 1 });
    expect(sim.calls('POST', '/upload')).toEqual([]);
    const send = { ...input, fingerprint: preview.fingerprint, consent: true as const };
    await expect(app.call('connectors.storageDepositSend', { ...send, fingerprint: 'autre' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const done = await app.call('connectors.storageDepositSend', send);
    expect(done).toMatchObject({ fileName: 'Note de cadrage.txt', traced: true, warning: null });
    const file = sim.files.find((f) => f.id === done.itemId)!;
    expect(file).toMatchObject({ name: 'Note de cadrage.txt', parents: ['dossier-projets'] });
    expect(file.content!.toString()).toBe('Note de cadrage du projet');
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.files.filter((f) => f.name === 'Note de cadrage.txt')).toHaveLength(1);
    const events = app.requireSession().db.all<{ project_id: string; data: string }>("SELECT project_id, data FROM events WHERE entity_kind = 'storage_file'");
    expect(events).toHaveLength(1);
    expect(events[0]!.project_id).toBe(projectId);
    expectNoSecretIn(done, preview, events);
  });

  it('nom déjà pris : dit à l’aperçu, refusé à l’envoi, aucun doublon', async () => {
    tree();
    const { id } = await connected();
    const documentId = await projectDocument();
    const { input, preview } = await depositTo(id, 'mon-drive', 'root', documentId, "l'essai.txt");
    sim.files.push({ id: 'pris', name: "l'essai.txt", mimeType: 'text/plain', parents: ['racine-1'], content: Buffer.from('à garder') });
    await expect(app.call('connectors.storageDepositSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toThrow(/existe déjà/);
    expect((await app.call('connectors.storageDepositPreview', input)).nameTaken).toBe(true);
    expect(sim.calls('POST', '/upload')).toEqual([]);
  });

  it('dépôt coupé : issue inconnue, accord consommé ; adresse d’envoi étrangère : rien ne part', async () => {
    const { id } = await connected();
    const documentId = await projectDocument();
    const { input, preview } = await depositTo(id, 'mon-drive', 'root', documentId);
    const send = { ...input, fingerprint: preview.fingerprint, consent: true as const };
    sim.uploadLocation = 'http://127.0.0.1:9/upload/drive/v3/files?upload_id=x';
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toThrow(/adresse refusée/);
    sim.uploadLocation = null;
    sim.fail = { match: 'PUT /upload', reset: true };
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toThrow(/a pu aboutir/);
    await expect(app.call('connectors.storageDepositSend', send)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.calls('PUT', '/upload')).toHaveLength(1);
  });

  it('usage « fichiers déposés seulement » : une liste, et rien d’autre du Drive', async () => {
    tree();
    const { id } = await connected({ agenda: 'none', drive: 'own' });
    const documentId = await projectDocument();
    const { places, problems } = await app.call('connectors.storagePlaces', { kind: 'google', id });
    expect(places).toHaveLength(1);
    expect(problems[0]).toContain('déposés par Project OS');
    const { input, preview } = await depositTo(id, places[0]!.id, 'root', documentId);
    expect(preview.folderName).toBe('Mon Drive');
    await app.call('connectors.storageDepositSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    const list = await app.call('connectors.storageBrowse', { kind: 'google', id, placeId: places[0]!.id });
    expect(list.entries.map((e) => e.name)).toEqual(['Note de cadrage.txt']);
    await expect(app.call('connectors.storageBrowse', { kind: 'google', id, placeId: 'mon-drive' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('reprend un fichier et un document Google dans le format choisi, hors de l’espace, sans remplacer', async () => {
    tree();
    const { id } = await connected();
    const at = { kind: 'google' as const, id, placeId: 'mon-drive' };
    const target = join(env.root, 'notes.txt');
    const got = await app.call('connectors.storageFetch', { ...at, itemId: 'notes', targetPath: target });
    expect(got).toMatchObject({ fileName: 'notes.txt', size: 5, replaced: false });
    expect(readFileSync(target, 'utf8')).toBe('notes');
    await expect(app.call('connectors.storageFetch', { ...at, itemId: 'notes', targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT' });
    const inside = join(env.workspacesDir, 'ws', 'notes.txt');
    await expect(app.call('connectors.storageFetch', { ...at, itemId: 'notes', targetPath: inside })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(inside)).toBe(false);
    const doc = join(env.root, 'cr.pdf');
    await expect(app.call('connectors.storageFetch', { ...at, itemId: 'cr', targetPath: doc })).rejects.toThrow(/Word ou PDF/);
    expect((await app.call('connectors.storageFetch', { ...at, itemId: 'cr', format: 'pdf', targetPath: doc })).fileName).toBe('Compte rendu.pdf');
    expect(readFileSync(doc, 'utf8')).toBe('export application/pdf de Compte rendu');
    await expect(app.call('connectors.storageFetch', { ...at, itemId: 'form', targetPath: join(env.root, 'f') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('agenda dans les deux sens avec un compte Google', () => {
  const TEAM = 'equipe@group.calendar.google.com';
  const settings = { include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90 };
  async function linked() {
    clockAt = '2026-11-02T08:00:00.000Z';
    sim.calendars = [{ id: TEAM, summary: 'Équipe', accessRole: 'owner' }];
    sim.events.set(TEAM, []);
    const a = await connected();
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Relire', fields: { echeance: '2026-11-12' } });
    const c = await app.call('connectors.agendaCreate', { projectId, provider: 'google', accountId: a.id, calendarId: TEAM, label: 'Agenda commun', ...settings });
    const send = await app.call('connectors.agendaAnalyse', { id: c.id });
    await app.call('connectors.agendaApply', { id: c.id, fingerprint: send.fingerprint, choices: {}, consent: true });
    return { a, c: (await app.call('connectors.agendaConnections'))[0]! };
  }

  it('agenda relié de nouveau, événement hors de la période : aucun second événement', async () => {
    const { a, c } = await linked();
    const [event] = sim.events.get(TEAM)!;
    Object.assign(event!, { start: { date: '2027-09-01' }, end: { date: '2027-09-02' }, etag: '"deplace"' });
    await app.call('connectors.agendaArchive', { id: c.id, rev: c.rev });
    const again = await app.call('connectors.agendaCreate', { projectId, provider: 'google', accountId: a.id, calendarId: TEAM, label: 'Agenda commun', ...settings });
    const send = await app.call('connectors.agendaAnalyse', { id: again.id });
    const run = await app.call('connectors.agendaApply', { id: again.id, fingerprint: send.fingerprint, choices: {}, consent: true });
    expect([run.lines[0]!.outcome, sim.events.get(TEAM)!.length]).toEqual(['changed', 1]);
    expect((await app.call('connectors.agendaAnalyse', { id: again.id })).rows).toMatchObject([{ kind: 'linked', changes: [{ direction: 'conflict', agenda: '01/09/2027' }] }]);
  });

  it('un événement sans date et un agenda illisible n’arrêtent pas les autres (D-1021) ; l’événement relié n’est pas dit supprimé', async () => {
    const { c } = await linked();
    sim.calendars.push({ summary: 'Sans identifiant', accessRole: 'owner' } as never);
    const [event] = sim.events.get(TEAM)!;
    sim.events.get(TEAM)!.push({ ...event!, id: 'autre', summary: 'Comité', start: { date: '2026-11-18' }, end: { date: '2026-11-19' }, extendedProperties: undefined } as never);
    Object.assign(event!, { start: {}, end: {}, etag: '"sans-date"' });
    const a = await app.call('connectors.agendaAnalyse', { id: c.id });
    expect(a.unread).toEqual([{ title: 'Relire', date: null, reason: 'Ses dates ne se lisent pas.' }]);
    expect(a.rows.map((r) => [r.kind, r.title])).toEqual([['new_in_agenda', 'Comité']]);
  });

  it('fin annoncée de la connexion : gardée au renouvellement, dite dans l’état des connexions (D-1020)', async () => {
    clockAt = '2026-11-02T08:00:00.000Z';
    sim.refreshExpiresIn = 7 * 86_400;
    const a = await connected();
    expect(a.endsAt).toBe('2026-11-09T08:00:00.000Z');
    sim.refreshExpiresIn = null;
    clockAt = '2026-11-07T08:00:00.000Z';
    await app.call('connectors.googleTest', { id: a.id });
    expect((await account(a.id)).endsAt).toBe('2026-11-09T08:00:00.000Z');
    expect((await app.call('connectors.health')).find((h) => h.id === a.id)).toMatchObject({ family: 'google', state: 'soon', todo: expect.stringContaining('Reconnectez le compte avant le') });
  });

  it('un compte dit ce qui se sert de lui : agendas, et ce que Google annulerait avec lui', async () => {
    const { a } = await linked();
    const agenda = { kind: 'agenda', label: 'Agenda commun', project: { name: 'Refonte intranet', trashed: false } };
    expect((await account(a.id)).usedBy).toEqual([agenda]);
    const other = await connected();
    // Google annule l'accès de toute l'application pour cette adresse : l'autre compte et la messagerie seraient coupés aussi.
    const server = { host: 'imap.gmail.com', port: 993, security: 'tls' as const, username: sim.email, mailbox: 'INBOX' };
    await app.call('connectors.mailCreate', { projectId, label: 'Boîte du projet', imap: server, login: { provider: 'google', clientId: sim.clientId } });
    await app.call('connectors.mailCreate', { projectId, label: 'Autre adresse', imap: { ...server, username: 'autre@exemple.org' }, login: { provider: 'google', clientId: sim.clientId } });
    const mail = { kind: 'mail', label: 'Boîte du projet', project: agenda.project };
    expect((await account(a.id)).usedBy).toEqual([agenda, mail, { kind: 'account', label: other.label, project: null }]);
    await app.call('connectors.googleDisconnect', { id: a.id });
    expect((await account(a.id)).usedBy).toEqual([agenda]);
    const { rev } = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.delete', { id: projectId, rev });
    expect((await account(a.id)).usedBy).toEqual([{ ...agenda, project: { name: 'Refonte intranet', trashed: true } }]);
  });

  it('autre compte qui voit le même agenda : liens gardés, et l’ancien compte se retire sans rien perdre', async () => {
    const { a, c } = await linked();
    const other = await connected();
    const next = await app.call('connectors.agendaUpdate', { id: c.id, rev: c.rev, label: c.label, ...settings, accountId: other.id });
    expect(next).toMatchObject({ accountId: other.id, account: { label: other.label, removed: false }, linked: 1, rev: c.rev + 1 });
    expect((await account(a.id)).usedBy.filter((u) => u.kind === 'agenda')).toEqual([]);
    expect(await app.call('connectors.agendaAnalyse', { id: c.id })).toMatchObject({ rows: [], unchanged: 1 });
    expect(sim.events.get(TEAM)).toHaveLength(1);
    expectNoSecretIn(next, journal());
  });

  it('autre compte qui ne voit pas cet agenda, retiré, ou déjà relié ici : refus clair, rien de changé', async () => {
    const { a, c } = await linked();
    const other = await connected();
    const change = (accountId: string) => app.call('connectors.agendaUpdate', { id: c.id, rev: c.rev, label: 'Autre nom', ...settings, accountId });
    const kept = { accountId: a.id, label: c.label, rev: c.rev, linked: 1 };
    sim.calendars = [{ id: 'autre@group.calendar.google.com', summary: 'Autre', accessRole: 'owner' }];
    await expect(change(other.id)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ne voit pas l’agenda « Équipe ».*Rien n’a été changé/) });
    sim.calendars = [{ id: TEAM, summary: 'Équipe', accessRole: 'owner' }];
    await app.call('connectors.agendaCreate', { projectId, provider: 'google', accountId: other.id, calendarId: TEAM, label: 'En double', ...settings });
    await expect(change(other.id)).rejects.toThrow(/déjà relié.*« En double »/);
    await app.call('connectors.googleArchive', { id: other.id, rev: (await account(other.id)).rev });
    await expect(change(other.id)).rejects.toThrow(/retiré/);
    expect((await app.call('connectors.agendaConnections')).find((x) => x.id === c.id)).toMatchObject(kept);
  });

  it('envoie une échéance dans Google, puis reprend dans le projet la date changée dans Google', async () => {
    clockAt = '2026-11-02T08:00:00.000Z';
    sim.calendars = [{ id: 'equipe@group.calendar.google.com', summary: 'Équipe', accessRole: 'owner' }];
    sim.events.set('equipe@group.calendar.google.com', []);
    const a = await connected();
    const calendars = await app.call('connectors.agendaCalendars', { provider: 'google', accountId: a.id });
    const calendarId = calendars[0]!.id;
    const x = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relire', fields: { echeance: '2026-11-12' } });
    const c = await app.call('connectors.agendaCreate', { projectId, provider: 'google', accountId: a.id, calendarId, label: 'Équipe', include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90 });
    const send = await app.call('connectors.agendaAnalyse', { id: c.id });
    expect((await app.call('connectors.agendaApply', { id: c.id, fingerprint: send.fingerprint, choices: {}, consent: true })).counts).toMatchObject({ done: 1, failed: 0 });
    const port = googleAgendaPort(app.requireSession(), secrets, a.id);
    const event = (await port.list({ calendarId, from: '2026-11-01', to: '2026-12-01' })).find((e) => e.title === 'Relire')!;
    const { title, description, location } = event;
    await port.update({ calendarId, id: event.id, etag: event.etag!, draft: { ownKey: event.ownKey!, title, description, location, start: { date: '2026-11-16' }, end: { date: '2026-11-17' } } });
    const back = await app.call('connectors.agendaAnalyse', { id: c.id });
    await app.call('connectors.agendaApply', { id: c.id, fingerprint: back.fingerprint, choices: {}, consent: true });
    expect((await app.call('items.get', { id: x.id })).fields.echeance).toBe('2026-11-16');
    expect(await app.call('connectors.agendaAnalyse', { id: c.id })).toMatchObject({ rows: [], unchanged: 1 });
  });
});
