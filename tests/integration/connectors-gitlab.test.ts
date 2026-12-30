/**
 * Source REST « GitLab auto-hébergé » (fiche CONN-S3a, UC-39) dans l'application réelle, contre le serveur GitLab simulé local
 * (`rest-profiles/gitlab.ts`), avec le **catalogue et le descripteur fournis par la version** (rien n'est injecté) :
 * création, jeton au coffre, test de connexion (un seul GET), analyse sur 2 pages, application confirmée, relance sans doublon,
 * jeton dans `PRIVATE-TOKEN` seulement et absent de toute sortie, 401 / 403 lisibles, GET seulement, `iid` comme identifiant.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { GITLAB_DESCRIPTOR } from '../../src/core/connectors/descriptors/gitlab';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { GITLAB_PROJECT_ID, GITLAB_PROJECT_PATH, GITLAB_TOKEN, gitlabIssues, startSimulatedGitlab, type SimulatedGitlab } from '../helpers/simulated/rest-profiles/gitlab';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let gitlab: SimulatedGitlab;
beforeAll(async () => {
  gitlab = await startSimulatedGitlab();
});
afterAll(() => gitlab.close());
beforeEach(() => gitlab.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
const STATES = { state: { opened: 'a_faire', closed: 'terminee' } };
const SOURCE = { descriptor: 'gitlab-project-issues', version: 1, params: { project: GITLAB_PROJECT_PATH } };

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Tickets GitLab', typeKey: 'action', kind: 'rest', url: gitlab.url, auth: 'bearer', allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(secret: string | null = GITLAB_TOKEN, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par une entrée « testé sur serveur simulé » (jamais « vérifié »)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(GITLAB_DESCRIPTOR)))).toEqual(GITLAB_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('gitlab-project-issues');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'gitlab-project-issues')!;
    expect(entry).toMatchObject({ id: 'gitlab', status: 'simulated', descriptor: { id: 'gitlab-project-issues', version: 1 } });
    expect(connectorActivatable('gitlab')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['gitlab-project-issues', 'gitlab', true]);
  });

  it('jeton dans PRIVATE-TOKEN ; lecture seule ; pagination par X-Next-Page ; adresse saisie par le client ; aucun nom d’état codé', () => {
    expect(GITLAB_DESCRIPTOR).toMatchObject({ auth: ['bearer'], tokenHeader: 'PRIVATE-TOKEN', pagination: { kind: 'next-page-header', pageSize: 100 }, resource: { path: 'api/v4/projects/{project}/issues' }, records: { at: '', id: '/iid' } });
    expect(GITLAB_DESCRIPTOR.baseUrl.suggested).toBeNull();
    expect(GITLAB_DESCRIPTOR.headers).toBeUndefined();
    const text = JSON.stringify({ ...GITLAB_DESCRIPTOR, docsUrl: '' });
    expect(text).not.toMatch(/gitlab\.com|private_token=/i);
    expect(GITLAB_DESCRIPTOR.resource.filters?.map((f) => f.key)).toEqual(['state']);
    expect(GITLAB_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Titre', 'Statut', 'Auteur', 'Responsable', 'Étiquettes', 'Jalon', 'Début', 'Échéance', 'Mis à jour']);
  });
});

describe('source GitLab, de bout en bout', () => {
  it('création, test de connexion (un seul GET), analyse sur 2 pages, application confirmée, relance sans doublon, GET seulement', async () => {
    gitlab.issues.push(...gitlabIssues(120), ...gitlabIssues(1, 121, 'closed'));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    expect(gitlab.log).toHaveLength(1);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'gitlab-project-issues', version: 1 }, pages: 2, records: 121, quotaRemaining: null });
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(121);
    expect(list.find((i) => i.title === 'Ticket 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Ticket 121')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(121);
    // Journal du serveur : GET seulement, chemin du projet encodé, jeton dans l'en-tête nommé seulement.
    expect(new Set(gitlab.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(gitlab.log.every((l) => l.path.startsWith('/api/v4/projects/groupe%2Fprojet/issues?'))).toBe(true);
    expect(gitlab.log.every((l) => l.headers['private-token'] === GITLAB_TOKEN && l.headers.authorization === undefined)).toBe(true);
    expect(gitlab.log.some((l) => l.path.includes(GITLAB_TOKEN) || /private_token/i.test(l.path))).toBe(false);
    expect(gitlab.log.map((l) => new URL(l.path, 'http://x').searchParams.get('page'))).toContain('2');
    expect(gitlab.log.every((l) => new URL(l.path, 'http://x').searchParams.get('per_page') === '100')).toBe(true);
  }, 60_000);

  it('le projet peut être désigné par son numéro ; un ticket sans responsable se lit sans erreur', async () => {
    gitlab.issues.push(...gitlabIssues(3));
    const id = await createSource(GITLAB_TOKEN, { source: { ...SOURCE, params: { project: String(GITLAB_PROJECT_ID) } } });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    expect(gitlab.log[0]!.path).toContain(`/api/v4/projects/${GITLAB_PROJECT_ID}/issues`);
  });

  it('le filtre d’état (closed) est transmis tel que saisi', async () => {
    gitlab.issues.push(...gitlabIssues(2), ...gitlabIssues(1, 3, 'closed'));
    const id = await createSource(GITLAB_TOKEN, { source: { ...SOURCE, filters: { state: 'closed' } } });
    const a = await analyse(id);
    expect(a.rows).toHaveLength(1);
    expect(gitlab.log[0]!.path).toContain('state=closed');
  });
});

describe('jeton absent, refusé, accès interdit : message clair, jeton jamais montré', () => {
  it('jeton absent du coffre', async () => {
    gitlab.issues.push(...gitlabIssues(2));
    const id = await createSource(null);
    expect(await refusal(id)).toContain('Aucun jeton enregistré dans le coffre du poste pour cette connexion.');
    expect(gitlab.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('jeton refusé par GitLab (401)', async () => {
    gitlab.issues.push(...gitlabIssues(2));
    const id = await createSource('glpat-FAUX-jeton-123');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    expect(out).not.toContain('glpat-FAUX-jeton-123');
    expect(await items()).toHaveLength(0);
  });

  it('accès au projet interdit (403) : test de connexion en échec, jeton absent de la sortie', async () => {
    gitlab.forbidden = true;
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok).toBe(false);
    expect(JSON.stringify(t)).toContain('accès refusé par l’outil (403). Vérifiez les droits de ce compte dans l’outil');
    expect(JSON.stringify(t)).not.toContain(GITLAB_TOKEN);
  });

  it('le jeton n’apparaît ni dans la connexion lue, ni dans l’analyse, ni dans le journal de synchronisation', async () => {
    gitlab.issues.push(...gitlabIssues(2));
    const id = await createSource();
    const a = await analyse(id);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const all = JSON.stringify([await g.app.call('connectors.get', { id }), a, await g.app.call('connectors.syncs', { connectionId: id })]);
    expect(all).not.toContain(GITLAB_TOKEN);
  });
});
