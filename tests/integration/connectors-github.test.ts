/**
 * Source REST « GitHub : tickets d'un dépôt » (CF-FINALISATION T3, UC-39, cible D-39) dans l'application réelle, contre le
 * serveur GitHub simulé local (`rest-profiles/github.ts`), à la racine (github.com) et sous `/api/v3` (GitHub Enterprise
 * Server), avec le **catalogue et le descripteur fournis par la version** (rien n'est injecté). Aucun appel à github.com.
 *
 * Défauts nommés (essais écrits rouges d'abord) :
 * - **D1 demandes de fusion non écartées** : GitHub rend les demandes de fusion dans la liste des tickets (clé `pull_request`) ;
 * - **D2 deuxième page ignorée** sous la forme `…/repositories/<id>/issues?page=2` (en-tête `Link`, chemin différent) ;
 * - **D3 jeton envoyé hors de l'origine ou suivi en redirection** (adresse suivante sur une autre origine ; 301 d'un dépôt renommé) ;
 * - **D4 chemin d'API d'Enterprise faux** (`/api/v3` codé, oublié ou doublé).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { GITHUB_DESCRIPTOR } from '../../src/core/connectors/descriptors/github';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { GITHUB_OWNER, GITHUB_REPO, GITHUB_REPO_ID, GITHUB_TOKEN, githubIssues, startSimulatedGithub, type SimulatedGithub } from '../helpers/simulated/rest-profiles/github';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let dotcom: SimulatedGithub;
let enterprise: SimulatedGithub;
/** Un autre serveur (autre origine) : il ne doit jamais rien recevoir. */
let other: SimulatedGithub;
beforeAll(async () => {
  [dotcom, enterprise, other] = await Promise.all([startSimulatedGithub(), startSimulatedGithub({ enterprise: true }), startSimulatedGithub()]);
});
afterAll(() => Promise.all([dotcom.close(), enterprise.close(), other.close()]));
beforeEach(() => {
  dotcom.reset();
  enterprise.reset();
  other.reset();
});

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
const STATES = { state: { open: 'a_faire', closed: 'terminee' } };
const SOURCE = { descriptor: 'github-repo-issues', version: 1, params: { owner: GITHUB_OWNER, repo: GITHUB_REPO } };

const request = (url: string, over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Tickets GitHub', typeKey: 'action', kind: 'rest', url, auth: 'bearer', allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(url: string, secret: string | null = GITHUB_TOKEN, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(url, over));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const pathOf = (p: string) => new URL(p, 'http://x').pathname;
const query = (p: string, k: string) => new URL(p, 'http://x').searchParams.get(k);

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par l’entrée « github » « testé sur serveur simulé » (jamais « vérifié ») ; l’entrée combinée reste « conçu »', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(GITHUB_DESCRIPTOR)))).toEqual(GITHUB_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('github-repo-issues');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'github-repo-issues')!;
    expect(entry).toMatchObject({ id: 'github', status: 'simulated', transport: 'network', evidence: 'tests/integration/connectors-github.test.ts', descriptor: { id: 'github-repo-issues', version: 1 } });
    expect(connectorActivatable('github')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['github-repo-issues', 'github', true]);
    // C2 : l'entrée combinée garde son identifiant et son état.
    expect(CONNECTOR_CATALOG.find((e) => e.id === 'github-gitlab')).toMatchObject({ status: 'designed' });
    expect(connectorActivatable('github-gitlab')).toBe(false);
  });

  it('lecture seule, jeton Bearer dans Authorization, pagination Link, demandes de fusion écartées, chemin relatif sans /api/v3 codé', () => {
    expect(GITHUB_DESCRIPTOR).toMatchObject({
      auth: ['bearer'],
      pagination: { kind: 'link-header', pageSize: 100 },
      resource: { path: 'repos/{owner}/{repo}/issues', query: { per_page: '100', state: 'all', sort: 'created', direction: 'asc' } },
      records: { at: '', id: '/number', skipIf: ['/pull_request'] },
    });
    expect(GITHUB_DESCRIPTOR.tokenHeader).toBeUndefined();
    expect(GITHUB_DESCRIPTOR.baseUrl.suggested).toBe('https://api.github.com');
    expect(GITHUB_DESCRIPTOR.resource.path).not.toMatch(/api\/v3|github\.com|^\//);
    expect(GITHUB_DESCRIPTOR.baseUrl.hint).toContain('/api/v3');
    expect(GITHUB_DESCRIPTOR.resource.filters?.map((f) => f.key)).toEqual(['state']);
    expect(GITHUB_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Titre', 'Statut', 'Auteur', 'Responsable', 'Étiquettes', 'Jalon', 'Mis à jour', 'Fermé le', 'Adresse']);
  });
});

describe('source GitHub (github.com), de bout en bout', () => {
  it('création, test (un seul GET), analyse sur 2 pages dont la seconde en …/repositories/<id>/issues (D2), demandes de fusion écartées (D1), application, relance sans doublon', async () => {
    // 120 tickets et 30 demandes de fusion mêlés : 150 enregistrements, deux pages de 100.
    dotcom.issues.push(...githubIssues(60), ...githubIssues(30, 61, { pr: true }), ...githubIssues(59, 91), ...githubIssues(1, 150, { state: 'closed' }));
    const id = await createSource(dotcom.apiUrl);
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    expect(dotcom.log).toHaveLength(1);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'github-repo-issues', version: 1 }, pages: 2, records: 120, quotaRemaining: 4990 });
    expect(a.rows.some((r) => JSON.stringify(r).includes('Demande de fusion'))).toBe(false);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(120);
    expect(list.some((i) => i.title.startsWith('Demande de fusion'))).toBe(false);
    expect(list.find((i) => i.title === 'Ticket 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Ticket 150')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(120);
    // Journal du serveur : GET seulement ; première page par le nom du dépôt, page 2 par l'adresse du `Link`.
    expect(new Set(dotcom.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(dotcom.log.some((l) => pathOf(l.path) === `/repositories/${GITHUB_REPO_ID}/issues` && query(l.path, 'page') === '2')).toBe(true);
    expect(dotcom.log.every((l) => [`/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues`, `/repositories/${GITHUB_REPO_ID}/issues`].includes(pathOf(l.path)))).toBe(true);
    expect(dotcom.log.every((l) => query(l.path, 'per_page') === '100' && query(l.path, 'state') === 'all')).toBe(true);
    // Jeton dans Authorization seulement, jamais dans l'adresse ; en-têtes GitHub posés.
    expect(dotcom.log.every((l) => l.headers.authorization === `Bearer ${GITHUB_TOKEN}` && !l.path.includes(GITHUB_TOKEN))).toBe(true);
    expect(dotcom.log.every((l) => l.headers.accept === 'application/vnd.github+json' && l.headers['x-github-api-version'] === '2022-11-28' && typeof l.headers['user-agent'] === 'string')).toBe(true);
    expect(other.log).toHaveLength(0);
  }, 60_000);

  it('D1 : une page faite seulement de demandes de fusion n’arrête pas la lecture ; la suivante est lue', async () => {
    dotcom.issues.push(...githubIssues(100, 1, { pr: true }), ...githubIssues(3, 101));
    const id = await createSource(dotcom.apiUrl);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ pages: 2, records: 3 });
    expect(a.rows).toHaveLength(3);
  });

  it('le filtre d’état (closed) est transmis tel que saisi ; un ticket sans responsable se lit sans erreur', async () => {
    dotcom.issues.push(...githubIssues(2), ...githubIssues(1, 3, { state: 'closed' }));
    const id = await createSource(dotcom.apiUrl, GITHUB_TOKEN, { source: { ...SOURCE, filters: { state: 'closed' } } });
    const a = await analyse(id);
    expect(a.rows).toHaveLength(1);
    expect(query(dotcom.log[0]!.path, 'state')).toBe('closed');
  });
});

describe('D4 : GitHub Enterprise Server, API sous /api/v3', () => {
  it('adresse de base « …/api/v3 » : 2 pages lues, chaque requête sous /api/v3 et une seule fois (ni oublié ni doublé)', async () => {
    enterprise.issues.push(...githubIssues(130));
    const id = await createSource(enterprise.apiUrl);
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ pages: 2, records: 130 });
    expect(enterprise.log.every((l) => l.path.startsWith('/api/v3/') && !l.path.includes('/api/v3/api/v3'))).toBe(true);
    expect(enterprise.log.some((l) => pathOf(l.path) === `/api/v3/repositories/${GITHUB_REPO_ID}/issues` && query(l.path, 'page') === '2')).toBe(true);
    expect(enterprise.log.some((l) => pathOf(l.path) === `/api/v3/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues`)).toBe(true);
  });

  it('adresse de base sans /api/v3 : refus lisible (404, vérifiez l’adresse de base), rien d’écrit', async () => {
    enterprise.issues.push(...githubIssues(2));
    const id = await createSource(enterprise.url);
    const out = await refusal(id);
    expect(out).toContain('ressource introuvable (404). Vérifiez l’adresse de base');
    expect(enterprise.log.map((l) => pathOf(l.path))).toEqual([`/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues`]);
    expect(await items()).toHaveLength(0);
  });
});

describe('D3 : le jeton ne quitte jamais l’origine configurée', () => {
  it('adresse suivante (Link) sur une autre origine : refusée avant l’envoi, rien n’est conclu, l’autre serveur ne reçoit rien', async () => {
    dotcom.issues.push(...githubIssues(150));
    dotcom.nextOrigin = other.url;
    const id = await createSource(dotcom.apiUrl);
    const out = await refusal(id);
    expect(out).toContain('adresse refusée');
    expect(out).toContain('le secret non plus');
    expect(out).not.toContain(GITHUB_TOKEN);
    expect(other.log).toHaveLength(0);
    expect(dotcom.log).toHaveLength(1);
    expect(await items()).toHaveLength(0);
  });

  it('dépôt renommé (301 vers une autre adresse) : redirection jamais suivie, refus lisible, l’autre serveur ne reçoit rien', async () => {
    dotcom.issues.push(...githubIssues(2));
    dotcom.redirectTo = `${other.url}/repos/${GITHUB_OWNER}/nouveau-nom/issues`;
    other.issues.push(...githubIssues(2));
    const id = await createSource(dotcom.apiUrl);
    const out = await refusal(id);
    expect(out).toContain('redirection (301), jamais suivie automatiquement');
    expect(out).not.toContain(GITHUB_TOKEN);
    expect(other.log).toHaveLength(0);
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok).toBe(false);
    expect(other.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });
});

describe('jeton absent ou refusé, dépôt inconnu : message clair, jeton jamais montré', () => {
  it('jeton absent du coffre : aucune requête', async () => {
    dotcom.issues.push(...githubIssues(2));
    const id = await createSource(dotcom.apiUrl, null);
    expect(await refusal(id)).toContain('Aucun jeton enregistré dans le coffre du poste pour cette connexion.');
    expect(dotcom.log).toHaveLength(0);
  });

  it('jeton refusé par GitHub (401)', async () => {
    dotcom.issues.push(...githubIssues(2));
    const id = await createSource(dotcom.apiUrl, 'ghp_FAUXjeton123');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    expect(out).not.toContain('ghp_FAUXjeton123');
    expect(await items()).toHaveLength(0);
  });

  it('dépôt inconnu (404) ; le jeton n’apparaît ni dans la connexion lue, ni dans l’analyse, ni dans le journal de synchronisation', async () => {
    const unknown = await createSource(dotcom.apiUrl, GITHUB_TOKEN, { source: { ...SOURCE, params: { owner: GITHUB_OWNER, repo: 'inconnu' } } });
    expect(await refusal(unknown)).toContain('ressource introuvable (404)');
    dotcom.issues.push(...githubIssues(2));
    const id = await createSource(dotcom.apiUrl);
    const a = await analyse(id);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const all = JSON.stringify([await g.app.call('connectors.get', { id }), a, await g.app.call('connectors.syncs', { connectionId: id })]);
    expect(all).not.toContain(GITHUB_TOKEN);
  });

  it('propriétaire ou dépôt hors de la forme GitHub (« .. », barre oblique) : connexion refusée avant tout envoi', async () => {
    for (const params of [{ owner: '..', repo: GITHUB_REPO }, { owner: GITHUB_OWNER, repo: 'a/b' }]) {
      const out = await g.app.call('connectors.create', request(dotcom.apiUrl, { source: { ...SOURCE, params } })).then(() => 'créée', (e: Error) => e.message);
      expect(out, JSON.stringify(params)).not.toBe('créée');
    }
    expect(dotcom.log).toHaveLength(0);
  });
});
