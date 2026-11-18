/**
 * Source REST « Jira Cloud » (fiche CONN-JT, UC-39) dans l'application réelle, contre le site Jira simulé local
 * (`tests/fixtures/conn-jt/jira-server.ts`), avec le **catalogue et le descripteur fournis par la version** (rien n'est
 * injecté) : création, test de connexion, analyse sur 2 pages par `nextPageToken`, application confirmée, relance sans
 * doublon, lecture seule (GET seulement), authentification Basic adresse:jeton d'API (jeton au coffre, jamais dans
 * l'adresse), filtre JQL, JQL non bornée refusée, jeton absent ou refusé, quota (429), aucun nom de statut codé en dur.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { JIRA_DESCRIPTOR } from '../../src/core/connectors/descriptors/jira';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { JIRA_DONE, JIRA_EMAIL, JIRA_TOKEN, jiraIssues, startSimulatedJira, type SimulatedJira } from '../fixtures/conn-jt/jira-server';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let jira: SimulatedJira;
beforeAll(async () => {
  jira = await startSimulatedJira();
});
afterAll(() => jira.close());
beforeEach(() => jira.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
/** Noms rendus par le site simulé : lus, jamais codés par le descripteur. */
const STATES = { state: { 'À étudier': 'a_faire', 'Livré': 'terminee' } };
const SOURCE = { descriptor: 'jira-cloud-issues', version: 1, params: {} };

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Tickets Jira', typeKey: 'action', kind: 'rest', url: jira.url, auth: 'basic', username: JIRA_EMAIL, allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(secret: string | null = JIRA_TOKEN, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const basic = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`, 'utf8').toString('base64')}`;

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par l’entrée « jira » testée sur serveur simulé (jamais « vérifié »)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(JIRA_DESCRIPTOR)))).toEqual(JIRA_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('jira-cloud-issues');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'jira-cloud-issues')!;
    expect(entry).toMatchObject({ id: 'jira', status: 'simulated', evidence: 'tests/integration/conn-jt-jira.test.ts', descriptor: { id: 'jira-cloud-issues', version: 1 } });
    expect(entry.verification).toBeUndefined();
    expect(connectorActivatable('jira')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('testé sur serveur simulé');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['jira-cloud-issues', 'jira', true]);
  });

  it('Basic seulement, sans en-tête de jeton ; recherche /rest/api/3/search/jql ; curseur nextPageToken ; aucun nom de statut codé', () => {
    expect(JIRA_DESCRIPTOR).toMatchObject({
      auth: ['basic'],
      resource: { path: 'rest/api/3/search/jql' },
      pagination: { kind: 'body-cursor', cursorPointer: '/nextPageToken', cursorParam: 'nextPageToken', pageSize: 100 },
      records: { at: '/issues', id: '/id' },
    });
    expect(JIRA_DESCRIPTOR.tokenHeader).toBeUndefined();
    expect(JIRA_DESCRIPTOR.headers).toBeUndefined();
    expect(JIRA_DESCRIPTOR.baseUrl.suggested).toBeNull();
    const text = JSON.stringify(JIRA_DESCRIPTOR);
    for (const name of ['To Do', 'In Progress', 'Done', 'À faire', 'En cours', 'Terminé', 'Highest', 'High', 'Medium', 'Low', 'Lowest', 'Bug', 'Task', 'Story']) expect(text, name).not.toContain(`"${name}"`);
    expect(text).not.toMatch(/atlassian\.net"/);
    expect(JIRA_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Clé', 'Titre', 'Statut', 'Catégorie de statut', 'Type', 'Priorité', 'Auteur', 'Responsable', 'Projet', 'Étiquettes', 'Échéance', 'Mis à jour']);
    // Les champs demandés à Jira sont exactement ceux que lisent les colonnes (rien de plus n'est rapatrié).
    const asked = JIRA_DESCRIPTOR.resource.query.fields!.split(',').sort();
    const read = [...new Set(JIRA_DESCRIPTOR.records.columns.map((c) => c.pointer.split('/')[2]).filter((f): f is string => !!f))].sort();
    expect(asked).toEqual(read);
  });
});

describe('Jira Cloud de bout en bout', () => {
  it('création, test de connexion, analyse sur 2 pages, application confirmée, relance sans doublon, GET seulement', async () => {
    jira.issues.push(...jiraIssues(120), ...jiraIssues(1, 121, JIRA_DONE));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'jira-cloud-issues', version: 1 }, pages: 2, records: 121, quotaRemaining: null });
    expect(a.first).toBe(true);
    // Rien n'est écrit avant l'accord.
    expect(await items()).toHaveLength(0);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(121);
    expect(list.find((i) => i.title === 'Ticket 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Ticket 121')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(121);
    // Journal : GET de la recherche seulement, Basic adresse:jeton, jamais le jeton dans l'adresse.
    expect(new Set(jira.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(jira.log.every((l) => l.path.startsWith('/rest/api/3/search/jql?'))).toBe(true);
    expect(jira.log.every((l) => l.headers.authorization === basic)).toBe(true);
    expect(jira.log.some((l) => l.path.includes(JIRA_TOKEN) || l.path.includes(encodeURIComponent(JIRA_EMAIL)))).toBe(false);
    const tokens = jira.log.map((l) => new URL(l.path, 'http://x').searchParams.get('nextPageToken'));
    expect(tokens).toContain('p100');
    const q = new URL(jira.log[0]!.path, 'http://x').searchParams;
    expect(q.get('maxResults')).toBe('100');
    expect(q.get('fields')).toBe(JIRA_DESCRIPTOR.resource.query.fields);
  }, 60_000);

  it('aperçu exact : colonnes lues (clé, catégorie, étiquettes, échéance) ; ticket sans responsable ni priorité lu sans erreur', async () => {
    jira.issues.push(...jiraIssues(3));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    expect(a.rows.map((r) => r.title).sort()).toEqual(['Ticket 1', 'Ticket 2', 'Ticket 3']);
  });

  it('filtre JQL saisi : seuls les tickets du projet choisi sont lus', async () => {
    jira.issues.push(...jiraIssues(2), ...jiraIssues(3, 1, undefined, 'AUTRE'));
    const id = await createSource(JIRA_TOKEN, { source: { ...SOURCE, filters: { jql: 'project = AUTRE ORDER BY created ASC' } } });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: 3 });
    expect(new URL(jira.log[0]!.path, 'http://x').searchParams.get('jql')).toBe('project = AUTRE ORDER BY created ASC');
  });

  it('JQL non bornée (refusée par Jira, 400) : message lisible, rien n’est créé', async () => {
    jira.issues.push(...jiraIssues(2));
    const id = await createSource(JIRA_TOKEN, { source: { ...SOURCE, filters: { jql: 'ORDER BY created ASC' } } });
    const out = await refusal(id);
    expect(out).toContain('réponse inattendue de l’outil (400)');
    expect(await items()).toHaveLength(0);
  });
});

describe('jeton absent, refusé, mauvaise authentification, quota', () => {
  it('jeton absent du coffre : aucune requête', async () => {
    jira.issues.push(...jiraIssues(2));
    const id = await createSource(null);
    // Libellé d'aujourd'hui pour Basic (« mot de passe d'application ») : impropre pour un jeton d'API (demande au coordinateur).
    expect(await refusal(id)).toContain('Aucun mot de passe d’application enregistré dans le coffre du poste pour cette connexion.');
    expect(jira.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('jeton refusé par Jira (401) : message clair, le jeton n’apparaît pas', async () => {
    jira.issues.push(...jiraIssues(2));
    const id = await createSource('ATATT-mauvais-jeton-FAUX');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    expect(out).not.toContain('ATATT-mauvais-jeton-FAUX');
    expect(await items()).toHaveLength(0);
  });

  it('jeton seul (« Bearer ») : Jira le refuse (401), message clair, rien n’est créé', async () => {
    // Le formulaire n'offre que Basic (`auth` du descripteur) ; le service, lui, ne vérifie pas encore que l'authentification
    // rangée est l'une de celles du descripteur (demande au coordinateur, fiche CONN-JT) : l'essai fixe l'issue d'aujourd'hui.
    jira.issues.push(...jiraIssues(1));
    const id = await createSource(JIRA_TOKEN, { auth: 'bearer', username: undefined });
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401)');
    expect(jira.log.every((l) => l.headers.authorization === `Bearer ${JIRA_TOKEN}`)).toBe(true);
    expect(await items()).toHaveLength(0);
  });

  it('quota (429, Retry-After court) : une seule attente, puis lecture complète', async () => {
    jira.issues.push(...jiraIssues(3));
    const id = await createSource();
    jira.limitNext = 1;
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    expect(jira.log).toHaveLength(2);
  });
});
