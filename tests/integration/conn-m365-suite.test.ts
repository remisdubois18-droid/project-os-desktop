/**
 * D-358 (US-039, constat INT-01 de l'audit du 2026-12-11) — Microsoft 365, suite, par l'API réelle du backend contre le
 * faux fournisseur d'identité et le faux serveur Graph locaux (aucun compte réel ; jamais « vérifié » sans compte réel).
 *
 * Vérifie : navigateur ouvert par l'application (processus principal) sans copier d'adresse, refus dit sinon ; usages
 * « documents » et « Planner » et leurs permissions au plus juste ; réunion Teams et son lien gardé dans la trace ;
 * bibliothèques OneDrive et SharePoint, dossiers paginés ; dépôt d'un document du projet (aperçu exact, accord à usage
 * unique, jamais de remplacement, historique sans contenu) ; reprise d'un fichier hors de l'espace par une adresse
 * pré-autorisée **sans jeton** ; tâches Planner proposées comme actions, terminées écartées, reprise tout ou rien,
 * jamais en double.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { setOAuthBrowser } from '../../src/backend/modules/connectors/oauth-browser';
import type { M365Account } from '../../src/core/contracts/api/connectors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

let sim: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let wsDir: string;
/** Adresses remises au faux processus principal par `shell.openExternal`, et sa réponse. */
let opened: string[];
let openAnswer: boolean;

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

beforeEach(async () => {
  sim.reset();
  opened = [];
  openAnswer = true;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  // Processus principal simulé : la confirmation « Ouvrir <hôte> ? » répond `openAnswer`.
  app.registerHandlers(
    {
      'shell.openExternal': (p: unknown) => {
        opened.push((p as { url: string }).url);
        return Promise.resolve({ opened: openAnswer });
      },
    },
    { override: true },
  );
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  setOAuthBrowser(null);
  for (const a of await app.call('connectors.m365Accounts').catch(() => [] as M365Account[])) if (a.state === 'pending') await app.call('connectors.m365Disconnect', { id: a.id }).catch(() => undefined);
  env.cleanup();
});

type Uses = { invitation: boolean; mail: boolean; files?: boolean; planner?: boolean };
const create = (uses: Uses = { invitation: true, mail: false, files: true, planner: true }) =>
  app.call('connectors.m365Create', { label: 'Compte de Camille', clientId: sim.clientId, tenant: sim.tenant, uses, authority: sim.authority, graph: sim.graph });

async function waitFor(id: string, done: (a: M365Account) => boolean): Promise<M365Account> {
  for (let i = 0; i < 200; i++) {
    const a = (await app.call('connectors.m365Accounts')).find((x) => x.id === id)!;
    if (done(a)) return a;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}

async function connected(uses?: Uses): Promise<M365Account> {
  const a = await create(uses);
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
  return waitFor(a.id, (x) => x.state !== 'pending');
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

function expectNoTokenIn(...texts: string[]): void {
  expect(sim.issued.length).toBeGreaterThan(0);
  const haystacks = [...texts, ...filesUnder(env.root).map((f) => readFileSync(f).toString('latin1'))];
  for (const token of sim.issued) for (const h of haystacks) expect(h.includes(token)).toBe(false);
}

const graphCalls = (method: string, path: string) => sim.graphLog.filter((l) => l.method === method && l.path.startsWith(path));

/** Document du projet avec une version (fichier importé). */
async function projectDocument(name: string, content: string) {
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  const sourcePath = join(dir, name);
  writeFileSync(sourcePath, content);
  return app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath, title: 'Note de cadrage' });
}

function libraries() {
  sim.drives.push({ id: 'onedrive-camille', name: 'OneDrive', items: [{ id: 'dossier-a', name: 'Projets', parent: null, folder: true }, { id: 'f-1', name: 'notes.txt', parent: null, folder: false, content: Buffer.from('notes perso') }] });
  sim.sites.push({ id: 'site-dsi', displayName: 'DSI Exemple' }, { id: 'site-rh', displayName: 'Ressources humaines' });
  sim.drives.push({
    id: 'bib-dsi',
    name: 'Documents partagés',
    siteId: 'site-dsi',
    items: [
      { id: 'dossier-projets', name: 'Projets', parent: null, folder: true },
      { id: 'dossier-intranet', name: 'Intranet', parent: 'dossier-projets', folder: true },
      { id: 'cr-1', name: 'Compte rendu.docx', parent: 'dossier-intranet', folder: false, content: Buffer.from('contenu du compte rendu') },
      { id: 'b-2', name: 'b.txt', parent: 'dossier-intranet', folder: false, content: Buffer.from('b') },
      { id: 'a-3', name: 'Archives', parent: 'dossier-intranet', folder: true },
    ],
  });
}

describe('Connexion : navigateur ouvert par l’application', () => {
  it('l’adresse d’autorisation est remise au processus principal ; trois gestes, aucune adresse à copier', async () => {
    const a = await create();
    const pending = await app.call('connectors.m365Connect', { id: a.id });
    expect(pending.pending!.opened).toBe(true);
    expect(opened).toEqual([pending.pending!.authorizationUrl]);
    expect(pending.pending!.authorizationUrl.startsWith(`${sim.authority}/${sim.tenant}/oauth2/v2.0/authorize?`)).toBe(true);
    expect((await sim.approve(opened[0]!)).status).toBe(200);
    expect((await waitFor(a.id, (x) => x.state !== 'pending')).state).toBe('connected');
  });

  it('« Ne pas ouvrir » ou processus principal absent : l’adresse reste montrée, à ouvrir ou à copier', async () => {
    openAnswer = false;
    const a = await create();
    const pending = await app.call('connectors.m365Connect', { id: a.id });
    expect(pending.pending!.opened).toBe(false);
    expect(opened).toHaveLength(1);
    app.registerHandlers({ 'shell.openExternal': () => Promise.reject(new Error('hors application de bureau')) }, { override: true });
    const again = await app.call('connectors.m365Connect', { id: a.id });
    expect(again.pending!.opened).toBe(false);
    expect(again.pending!.authorizationUrl).not.toBe(pending.pending!.authorizationUrl);
  });

  it('un hôte autre que celui du point de connexion n’est jamais remis au navigateur', async () => {
    const { openAuthorization } = await import('../../src/backend/modules/connectors/oauth-browser');
    const seen: string[] = [];
    const browser = { open: (u: string) => Promise.resolve(void seen.push(u)) };
    expect(await openAuthorization('https://login.microsoftonline.com.attaquant.test/x', ['login.microsoftonline.com'], browser)).toBe(false);
    expect(await openAuthorization('https://login.microsoftonline.com/x', ['login.microsoftonline.com'], { open: () => Promise.resolve(false) })).toBe(false);
    expect(await openAuthorization('https://login.microsoftonline.com/x', ['login.microsoftonline.com'], browser)).toBe(true);
    expect(seen).toEqual(['https://login.microsoftonline.com/x']);
  });
});

describe('Usages et permissions', () => {
  it('documents et Planner : permissions déléguées au plus juste ; sans l’usage, refus net avant tout réseau', async () => {
    const all = await create();
    expect(all.uses).toEqual({ invitation: true, mail: false, files: true, planner: true, agenda: false });
    expect(all.scopes).toEqual(['offline_access', 'User.Read', 'Calendars.ReadWrite', 'Files.ReadWrite.All', 'Sites.Read.All', 'Tasks.Read']);
    const a = await connected({ invitation: false, mail: false });
    expect(a.scopes).toEqual(['offline_access', 'User.Read', 'Calendars.Read']);
    const before = sim.graphLog.length;
    await expect(app.call('connectors.m365Places', { id: a.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/pas été connecté pour les documents/) });
    await expect(app.call('connectors.m365Plans', { id: a.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/pas été connecté pour Planner/) });
    expect(sim.graphLog.length).toBe(before);
    // Sans connexion : refus net, rien ne part.
    const b = await create();
    await expect(app.call('connectors.m365Folder', { id: b.id, driveId: 'onedrive-camille' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.graphLog.length).toBe(before);
  });
});

describe('Réunion Teams', () => {
  const invite = (id: string, teams: boolean) => ({ id, projectId, subject: 'Comité intranet', body: 'Ordre du jour', start: '2026-12-20T10:00', end: '2026-12-20T11:00', timeZone: 'Europe/Paris', attendees: ['alex@exemple.test'], ...(teams ? { teams: true } : {}) });

  it('l’invitation demande une réunion Teams ; le lien rendu par Microsoft est gardé dans la trace', async () => {
    const a = await connected();
    const preview = await app.call('connectors.m365InvitePreview', invite(a.id, true));
    expect(preview.teams).toBe(true);
    expect(JSON.parse(preview.request)).toMatchObject({ isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' });
    const trace = await app.call('connectors.m365InviteSend', { ...invite(a.id, true), fingerprint: preview.fingerprint, consent: true });
    expect(trace).toMatchObject({ outcome: 'sent', joinUrl: 'https://teams.exemple.test/l/meetup-join/reunion-1' });
    expect((await app.call('connectors.m365Sends', { projectId }))[0]!.joinUrl).toBe('https://teams.exemple.test/l/meetup-join/reunion-1');
    const history = await app.call('history.list', { projectId });
    expect(JSON.stringify(history)).toContain('réunion Teams créée');
    // Sans Teams : aucune réunion en ligne demandée, aucun lien.
    const plain = await app.call('connectors.m365InvitePreview', { ...invite(a.id, false), subject: 'Comité 2' });
    expect(JSON.parse(plain.request).isOnlineMeeting).toBeUndefined();
    expect(plain.teams).toBe(false);
  });

  it('Microsoft ne rend pas de lien : l’invitation reste envoyée, sans lien inventé, et l’historique le dit', async () => {
    const a = await connected();
    sim.options.omitJoinUrl = true;
    const preview = await app.call('connectors.m365InvitePreview', invite(a.id, true));
    const trace = await app.call('connectors.m365InviteSend', { ...invite(a.id, true), fingerprint: preview.fingerprint, consent: true });
    expect(trace).toMatchObject({ outcome: 'sent', joinUrl: null });
    expect(JSON.stringify(await app.call('history.list', { projectId }))).toContain('Microsoft n’a pas rendu de lien');
  });
});

describe('OneDrive et SharePoint', () => {
  it('bibliothèques : OneDrive, puis celles des sites trouvés par leur nom ; dossiers d’abord, pagination suivie', async () => {
    libraries();
    const a = await connected();
    const own = await app.call('connectors.m365Places', { id: a.id });
    expect(own.places).toEqual([{ driveId: 'onedrive-camille', label: 'OneDrive', kind: 'onedrive', webUrl: 'https://exemple-my.sharepoint.test/onedrive-camille' }]);
    const found = await app.call('connectors.m365Places', { id: a.id, siteSearch: 'dsi' });
    expect(found.places.map((p) => [p.label, p.kind])).toEqual([
      ['OneDrive', 'onedrive'],
      ['DSI Exemple — Documents partagés', 'sharepoint'],
    ]);
    expect((await app.call('connectors.m365Places', { id: a.id, siteSearch: 'inconnu' })).problems).toEqual([expect.stringMatching(/Aucun site SharePoint trouvé/)]);
    sim.options.pageSize = 2;
    const root = await app.call('connectors.m365Folder', { id: a.id, driveId: 'bib-dsi' });
    expect(root).toMatchObject({ folderId: 'racine-bib-dsi', name: null, parentId: null });
    const inner = await app.call('connectors.m365Folder', { id: a.id, driveId: 'bib-dsi', folderId: 'dossier-intranet' });
    expect(inner.entries.map((e) => [e.name, e.folder])).toEqual([
      ['Archives', true],
      ['b.txt', false],
      ['Compte rendu.docx', false],
    ]);
    expect(inner).toMatchObject({ name: 'Intranet', parentId: 'dossier-projets' });
    expect(graphCalls('GET', '/v1.0/drives/bib-dsi/items/dossier-intranet/children').length).toBe(2);
    // Un fichier n'est pas un dossier.
    await expect(app.call('connectors.m365Folder', { id: a.id, driveId: 'bib-dsi', folderId: 'cr-1' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expectNoTokenIn(JSON.stringify(found), JSON.stringify(inner));
  });

  it('dépôt : aperçu exact, accord à usage unique, fichier identique, historique sans contenu ni adresse', async () => {
    libraries();
    const a = await connected();
    const doc = await projectDocument('cadrage.txt', 'Contenu de la note de cadrage');
    const input = { id: a.id, projectId, documentId: doc.item.id, driveId: 'bib-dsi', folderId: 'dossier-intranet' };
    const preview = await app.call('connectors.m365DepositPreview', input);
    expect(preview).toMatchObject({ folderName: 'Intranet', fileName: 'Note de cadrage.txt', version: 1, latestVersion: 1, size: 29, nameTaken: false });
    expect(graphCalls('PUT', '/v1.0/drives').length).toBe(0);
    await expect(app.call('connectors.m365DepositSend', { ...input, fingerprint: 'autre', consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(graphCalls('PUT', '/v1.0/drives').length).toBe(0);
    const done = await app.call('connectors.m365DepositSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    expect(done).toMatchObject({ fileName: 'Note de cadrage.txt', size: 29, sha256: preview.sha256, traced: true });
    expect(done.webUrl).toMatch(/^https:\/\/exemple\.sharepoint\.test\//);
    const put = graphCalls('PUT', '/v1.0/drives/bib-dsi/items/dossier-intranet:/Note%20de%20cadrage.txt:/content');
    expect(put).toHaveLength(1);
    expect(put[0]!.path).toContain('@microsoft.graph.conflictBehavior=fail');
    expect(sim.drives.find((d) => d.id === 'bib-dsi')!.items.find((i) => i.name === 'Note de cadrage.txt')!.content!.toString()).toBe('Contenu de la note de cadrage');
    // Un accord ne sert qu'une fois.
    await expect(app.call('connectors.m365DepositSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(graphCalls('PUT', '/v1.0/drives').length).toBe(1);
    const history = JSON.stringify(await app.call('history.list', { projectId }));
    expect(history).toContain('Document « Note de cadrage.txt » (version 1, 29 octets) déposé dans le dossier « Intranet »');
    expect(history).not.toContain('Contenu de la note de cadrage');
    expect(history).not.toContain('sharepoint.test');
    expectNoTokenIn(JSON.stringify(done), history);
  });

  it('un fichier du même nom n’est jamais remplacé : dit dès l’aperçu, refusé sans envoi ; Microsoft refuse aussi', async () => {
    libraries();
    const a = await connected();
    const doc = await projectDocument('b.txt', 'nouveau b');
    const input = { id: a.id, projectId, documentId: doc.item.id, driveId: 'bib-dsi', folderId: 'dossier-intranet', remoteName: 'b.txt' };
    const preview = await app.call('connectors.m365DepositPreview', input);
    expect(preview.nameTaken).toBe(true);
    await expect(app.call('connectors.m365DepositSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/jamais remplacé/) });
    expect(graphCalls('PUT', '/v1.0/drives').length).toBe(0);
    // Le fichier apparaît entre l'aperçu et l'envoi : le contrôle refait à l'envoi le voit, rien n'est envoyé.
    const fresh = await app.call('connectors.m365DepositPreview', { ...input, remoteName: 'c.txt' });
    sim.drives.find((d) => d.id === 'bib-dsi')!.items.push({ id: 'c-9', name: 'c.txt', parent: 'dossier-intranet', folder: false, content: Buffer.from('ancien c') });
    await expect(app.call('connectors.m365DepositSend', { ...input, remoteName: 'c.txt', fingerprint: fresh.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/jamais remplacé/) });
    expect(graphCalls('PUT', '/v1.0/drives').length).toBe(0);
    // Il apparaît entre ce contrôle et l'envoi : Microsoft refuse (409, `conflictBehavior=fail`) ; refus dit, rien de remplacé.
    const d = await app.call('connectors.m365DepositPreview', { ...input, remoteName: 'd.txt' });
    sim.options.graphRespond.push(
      { status: 200, body: JSON.stringify({ id: 'dossier-intranet', name: 'Intranet', folder: { childCount: 4 }, parentReference: { id: 'dossier-projets' } }) },
      { status: 404, body: JSON.stringify({ error: { code: 'itemNotFound', message: 'introuvable' } }) },
      { status: 409, body: JSON.stringify({ error: { code: 'nameAlreadyExists', message: 'Un élément de ce nom existe déjà.' } }) },
    );
    await expect(app.call('connectors.m365DepositSend', { ...input, remoteName: 'd.txt', fingerprint: d.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/n’a pas été remplacé/) });
    expect(sim.drives.find((x) => x.id === 'bib-dsi')!.items.find((i) => i.id === 'c-9')!.content!.toString()).toBe('ancien c');
    // Identifiant qui remonterait l'adresse : refusé avant tout réseau.
    await expect(app.call('connectors.m365DepositPreview', { ...input, folderId: '..' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Nom refusé par SharePoint : dit avant tout réseau.
    await expect(app.call('connectors.m365DepositPreview', { ...input, remoteName: 'a:b?.txt' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('reprise d’un fichier : hors de l’espace, sans jeton vers l’adresse de téléchargement, sans remplacement non demandé', async () => {
    libraries();
    const a = await connected();
    const out = join(env.root, 'repris');
    mkdirSync(out, { recursive: true });
    const target = join(out, 'compte-rendu.docx');
    await expect(app.call('connectors.m365Fetch', { id: a.id, driveId: 'bib-dsi', itemId: 'cr-1', targetPath: join(wsDir, 'x.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
    const got = await app.call('connectors.m365Fetch', { id: a.id, driveId: 'bib-dsi', itemId: 'cr-1', targetPath: target });
    expect(got).toMatchObject({ fileName: 'Compte rendu.docx', size: 23, replaced: false });
    expect(readFileSync(target, 'utf8')).toBe('contenu du compte rendu');
    expect(sim.downloads).toHaveLength(1);
    expect(sim.downloads[0]!.authorization).toBeUndefined();
    await expect(app.call('connectors.m365Fetch', { id: a.id, driveId: 'bib-dsi', itemId: 'cr-1', targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('connectors.m365Fetch', { id: a.id, driveId: 'bib-dsi', itemId: 'cr-1', targetPath: target, overwrite: true })).replaced).toBe(true);
    // Adresse de téléchargement non chiffrée hors du poste : refusée, rien n'est lu ni écrit.
    sim.options.downloadUrl = 'http://fichiers.exemple.test/x';
    await expect(app.call('connectors.m365Fetch', { id: a.id, driveId: 'bib-dsi', itemId: 'cr-1', targetPath: join(out, 'autre.docx') })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(join(out, 'autre.docx'))).toBe(false);
    // Un dossier n'est pas un fichier.
    sim.options.downloadUrl = null;
    await expect(app.call('connectors.m365Fetch', { id: a.id, driveId: 'bib-dsi', itemId: 'dossier-projets', targetPath: join(out, 'dossier') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expectNoTokenIn(JSON.stringify(got));
  });
});

describe('Planner', () => {
  function plan() {
    sim.plans.push({ id: 'plan-intranet', title: 'Refonte intranet' }, { id: 'plan-autre', title: 'Autre plan' });
    sim.buckets.push({ id: 'b-1', planId: 'plan-intranet', name: 'Conception' });
    sim.tasks.push(
      { id: 't-1', planId: 'plan-intranet', title: 'Maquettes', bucketId: 'b-1', percentComplete: 50, dueDateTime: '2026-12-22T12:00:00Z', startDateTime: '2026-12-15T12:00:00Z' },
      { id: 't-2', planId: 'plan-intranet', title: 'Recette', percentComplete: 0 },
      { id: 't-3', planId: 'plan-intranet', title: 'Cadrage', percentComplete: 100 },
      { id: 't-4', planId: 'plan-autre', title: 'Hors plan' },
    );
  }

  it('plans de la personne ; tâches proposées comme actions, terminées écartées ; reprise tout ou rien, jamais en double', async () => {
    plan();
    const a = await connected();
    expect(await app.call('connectors.m365Plans', { id: a.id })).toEqual([
      { id: 'plan-autre', title: 'Autre plan' },
      { id: 'plan-intranet', title: 'Refonte intranet' },
    ]);
    const input = { id: a.id, projectId, planId: 'plan-intranet' };
    const preview = await app.call('connectors.m365PlannerPreview', input);
    expect(preview).toMatchObject({ planTitle: 'Refonte intranet', typeKey: 'action', doneWithheld: 1 });
    expect(preview.tasks.map((t) => [t.title, t.bucket, t.due, t.progress, t.already])).toEqual([
      ['Maquettes', 'Conception', '2026-12-22', 'en cours', null],
      ['Recette', null, null, 'non commencée', null],
    ]);
    const before = (await app.call('items.list', { projectId })).length;
    // Rien n'entre sans l'accord ; une tâche hors de l'aperçu est refusée, rien n'est ajouté.
    await expect(app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-1', 't-4'], fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.list', { projectId })).length).toBe(before);
    const done = await app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-1'], fingerprint: preview.fingerprint, consent: true });
    expect(done.created).toHaveLength(1);
    const item = await app.call('items.get', { id: done.created[0]!.itemId });
    expect(item).toMatchObject({ title: 'Maquettes', typeKey: 'action', origin: { kind: 'import', externalKey: 't-1', externalSource: 'microsoft-planner', tool: 'Microsoft Planner' } });
    expect(item.fields.echeance).toBe('2026-12-22');
    expect(String(item.fields.description)).toContain('compartiment « Conception »');
    // Revue : la tâche reprise est dite, jamais reproposée ; la reprendre encore est refusé.
    const again = await app.call('connectors.m365PlannerPreview', input);
    expect(again.tasks.find((t) => t.taskId === 't-1')!.already).toMatchObject({ ref: item.ref, inTrash: false });
    await expect(app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-1'], fingerprint: again.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    // À la corbeille : toujours pas reproposée.
    await app.call('items.delete', { id: item.id, rev: item.rev });
    expect((await app.call('connectors.m365PlannerPreview', input)).tasks.find((t) => t.taskId === 't-1')!.already).toMatchObject({ inTrash: true });
    // Le plan change dans Planner après l'aperçu : l'accord ne vaut plus.
    const before2 = await app.call('connectors.m365PlannerPreview', input);
    sim.tasks.find((t) => t.id === 't-2')!.title = 'Recette utilisateurs';
    await expect(app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-2'], fingerprint: before2.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Tâches terminées sur demande.
    expect((await app.call('connectors.m365PlannerPreview', { ...input, includeDone: true })).tasks.map((t) => t.title)).toContain('Cadrage');
    expectNoTokenIn(JSON.stringify(again));
  });

  it('tableau libre : la carte reprise garde l’échéance de la tâche', async () => {
    plan();
    const a = await connected();
    const board = (await app.call('projects.create', { name: 'Idées', methodKey: 'builtin.board' })).id;
    const input = { id: a.id, projectId: board, planId: 'plan-intranet' };
    const preview = await app.call('connectors.m365PlannerPreview', input);
    expect(preview.filled).toContain('Échéance');
    const done = await app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-1'], fingerprint: preview.fingerprint, consent: true });
    expect((await app.call('items.get', { id: done.created[0]!.itemId })).fields).toMatchObject({ echeance: '2026-12-22', debut: '2026-12-15' });
  });

  it('deux reprises lancées ensemble : chaque tâche n’entre qu’une fois, et la reprise refusée n’ajoute rien (tout ou rien)', async () => {
    plan();
    const a = await connected();
    const input = { id: a.id, projectId, planId: 'plan-intranet' };
    const preview = await app.call('connectors.m365PlannerPreview', input);
    const before = (await app.call('items.list', { projectId })).length;
    const outcomes = await Promise.allSettled([
      app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-1', 't-2'], fingerprint: preview.fingerprint, consent: true }),
      app.call('connectors.m365PlannerImport', { ...input, taskIds: ['t-2'], fingerprint: preview.fingerprint, consent: true }),
    ]);
    const ok = outcomes.flatMap((o) => (o.status === 'fulfilled' ? [o.value] : []));
    const refused = outcomes.flatMap((o) => (o.status === 'rejected' ? [o.reason as unknown] : []));
    expect(ok).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ code: 'CONFLICT' });
    const items = await app.call('items.list', { projectId });
    expect(items.length - before).toBe(ok[0]!.created.length);
    expect(items.filter((i) => i.title === 'Recette')).toHaveLength(1);
  });

  it('type qui n’est pas une action : refus avant toute lecture', async () => {
    plan();
    const a = await connected();
    const before = sim.graphLog.length;
    await expect(app.call('connectors.m365PlannerPreview', { id: a.id, projectId, planId: 'plan-intranet', typeKey: 'document' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.graphLog.length).toBe(before);
  });
});
