/**
 * COORD-FUITES-D268, fuite 1 (UC-08 ; D-267, réponse 3 : « Oui, ne rien révéler ») contre le vrai serveur : en équipe,
 * `projects.get` ne dit `moduleData[module] = true` que si le compte lit la liste de ce module. Un cas par module de la table
 * (documents, enregistrements, connexions, analyses, matrice RACI, assistants) ; `access` ne dit que le mode équipe ; aucun refus
 * n'est inscrit ; en mode individuel, rien ne change. Attendus écrits en dur.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-SIMULEE-D268-0001';
const WS = { kind: 'workspace' } as const;
/** Table de la fiche : module → méthode de lecture de sa liste. */
const READS = {
  documents: 'documents.list',
  recordings: 'recordings.list',
  connectors: 'connectors.list',
  analyses: 'analysis.list',
  stakeholders: 'links.list',
  providers: 'providers.runs',
} as const;
type ModuleId = keyof typeof READS;
const MODULES = Object.keys(READS) as ModuleId[];
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

let server: SimulatedAssistantServer;
let env: TestEnv;
let a: BackendApp;
let projectId: string;
let adminId: string;
let before: Record<string, boolean>;
const accounts = new Map<string, string>();

const denials = () => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const moduleData = async () => (await a.call('projects.get', { id: projectId })).moduleData;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
  env = testEnv();
  a = env.makeApp({ secrets: new MemorySecretStore() });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  mkdirSync(join(env.root, 'sources'));
  // Documents : une pièce importée.
  const note = join(env.root, 'sources', 'note.txt');
  writeFileSync(note, 'Note de cadrage');
  await a.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: note, title: 'Note' });
  // Enregistrements : un audio importé dans une réunion.
  const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  // Connexions : un tableur.
  const un = await a.call('items.create', { projectId, typeKey: 'action', title: 'Un' });
  const deux = await a.call('items.create', { projectId, typeKey: 'action', title: 'Deux' });
  const file = join(env.root, 'sources', 'suivi.csv');
  writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Un']], ';'));
  await a.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  // Analyses : une analyse SWOT.
  await a.call('analysis.create', { projectId, kind: 'swot', title: 'Forces et faiblesses', data: { strengths: ['Équipe stable'], weaknesses: [], opportunities: [], threats: [] } });
  // Matrice RACI : un lien du noyau.
  await a.call('links.create', { projectId, fromId: un.id, toId: deux.id, kind: 'stakeholders.raci_r' });
  // Assistants : une configuration d'assistant active.
  let c = await a.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await a.call('providers.setKey', { id: c.id, key: KEY });
  await a.call('providers.test', { id: c.id });
  c = await a.call('providers.get', { id: c.id });
  await a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });

  before = await moduleData();

  adminId = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!.id;
  const member = async (name: string, methods: string[]) => {
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: ['projects.get', ...methods].map(capability) });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
    accounts.set(name, acc.id);
  };
  for (const m of MODULES) await member(`Sans ${m}`, MODULES.filter((x) => x !== m).map((x) => READS[x]));
  await member('Lecteur de tout', MODULES.map((x) => READS[x]));
  await member('Fiche seule', []);
}, 120_000);

afterAll(() => {
  env?.cleanup();
  server?.close();
});

const as = (name: string) => a.call('access.selectAccount', { accountId: accounts.get(name)! });

describe('COORD-FUITES-D268, fuite 1 — `moduleData` d’un projet suit la lecture de la liste de chaque module', () => {
  it('mode individuel : chaque sonde dit ses données, `access` est faux (inchangé)', () => {
    expect(before).toEqual({ documents: true, recordings: true, connectors: true, analyses: true, stakeholders: true, providers: true, access: false });
  });

  it.each(MODULES)('en équipe, sans la lecture « %s » : ce module est faux, les cinq autres restent vrais, `access` vrai, aucun refus inscrit', async (m) => {
    await as(`Sans ${m}`);
    const n = denials();
    const expected = { documents: true, recordings: true, connectors: true, analyses: true, stakeholders: true, providers: true, access: true, [m]: false };
    expect(await moduleData()).toEqual(expected);
    expect(denials()).toBe(n);
  });

  it('en équipe, avec les six lectures : tout est vrai ; avec la fiche seule : tout est faux sauf `access` ; l’administrateur : tout est vrai ; aucun refus inscrit', async () => {
    const n = denials();
    await as('Lecteur de tout');
    expect(await moduleData()).toEqual({ documents: true, recordings: true, connectors: true, analyses: true, stakeholders: true, providers: true, access: true });
    await as('Fiche seule');
    expect(await moduleData()).toEqual({ documents: false, recordings: false, connectors: false, analyses: false, stakeholders: false, providers: false, access: true });
    await a.call('access.selectAccount', { accountId: adminId });
    expect(await moduleData()).toEqual({ documents: true, recordings: true, connectors: true, analyses: true, stakeholders: true, providers: true, access: true });
    expect(denials()).toBe(n);
  });
});
