/**
 * Source REST « Azure DevOps Server » (fiche CONN-S3c-2, UC-39) dans l'application réelle, contre le serveur simulé local
 * (`rest-profiles/azure-devops-server.ts`, écrit d'après les clients publics de Microsoft lus le 2026-10-26), avec le
 * **catalogue et le descripteur fournis par la version** (rien n'est injecté) : création, test de connexion (un seul `GET`),
 * analyse sur plusieurs pages (flux de rapport, jeton de reprise lu dans le corps), application confirmée, relance sans
 * doublon, lecture seule, PAT en Basic (identifiant sans effet), projet dans le chemin, version d'API réglable, PAT absent
 * de toute sortie, refus 401 / 403 / 400 rendus clairement. Preuve : « testé sur serveur simulé », jamais « vérifié ».
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { AZURE_DEVOPS_SERVER_DESCRIPTOR } from '../../src/core/connectors/descriptors/azure-devops-server';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { AZURE_PAT, AZURE_PROJECT, azureWorkItems, startSimulatedAzureDevOps, type SimulatedAzureDevOps } from '../helpers/simulated/rest-profiles/azure-devops-server';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let azure: SimulatedAzureDevOps;
beforeAll(async () => {
  azure = await startSimulatedAzureDevOps();
});
afterAll(() => azure.close());
beforeEach(() => azure.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
/** Noms rendus par le serveur simulé : lus, jamais codés par le descripteur. */
const STATES = { state: { Nouveau: 'a_faire', Terminé: 'terminee' } };
const SOURCE = { descriptor: 'azure-devops-server-work-items', version: 1, params: { project: AZURE_PROJECT } };
const BASIC = (pat: string, user = 'moi') => Buffer.from(`${user}:${pat}`, 'utf8').toString('base64');

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Éléments Azure DevOps', typeKey: 'action', kind: 'rest', url: azure.url, auth: 'basic', username: 'moi', allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(secret: string | null = AZURE_PAT, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
/** Tout ce que l'analyse rend comme refus : exception ou `problems`. */
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const leaks = (out: string) => [AZURE_PAT, BASIC(AZURE_PAT), 'mauvais-pat-FAUX-123', BASIC('mauvais-pat-FAUX-123')].filter((s) => out.includes(s));
const query = (path: string, key: string) => new URL(path, 'http://x').searchParams.get(key);

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par une entrée « testé sur serveur simulé » (jamais « vérifié »)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(AZURE_DEVOPS_SERVER_DESCRIPTOR)))).toEqual(AZURE_DEVOPS_SERVER_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('azure-devops-server-work-items');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'azure-devops-server-work-items')!;
    expect(entry).toMatchObject({ id: 'azure-devops-server', status: 'simulated', descriptor: { id: 'azure-devops-server-work-items', version: 1 } });
    expect(connectorActivatable('azure-devops-server')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['azure-devops-server-work-items', 'azure-devops-server', true]);
  });

  it('Basic ; flux de rapport en GET, dernières révisions seulement ; projet en paramètre du chemin ; jeton de reprise dans le corps ; aucun nom d’état codé', () => {
    const d = AZURE_DEVOPS_SERVER_DESCRIPTOR;
    expect(d).toMatchObject({ auth: ['basic'], pagination: { kind: 'body-cursor', cursorPointer: '/continuationToken' }, resource: { path: '{project}/_apis/wit/reporting/workitemrevisions' } });
    expect(d.resource.params.map((p) => p.key)).toEqual(['project']);
    expect(d.resource.query).toMatchObject({ includeLatestOnly: 'true', 'api-version': '7.0' });
    expect(d.tokenHeader).toBeUndefined();
    expect(d.headers).toBeUndefined();
    const text = JSON.stringify(d);
    for (const name of ['New', 'Active', 'Resolved', 'Closed', 'Done', 'To Do', 'Doing', 'Nouveau', 'Terminé']) expect(text, name).not.toContain(`"${name}"`);
    expect(text).not.toMatch(/pat=|token=/i);
  });
});

describe('source Azure DevOps Server, de bout en bout', () => {
  it('création, test de connexion (un seul GET), analyse sur plusieurs pages (200 + 31 + page vide : le jeton reste à la dernière page), application confirmée, relance sans doublon, GET seulement', async () => {
    azure.revisions.push(...azureWorkItems(230), ...azureWorkItems(1, 231, 'Terminé'));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    expect(azure.log).toHaveLength(1);
    azure.log.length = 0;
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'azure-devops-server-work-items', version: 1 }, pages: 3, records: 231, quotaRemaining: null });
    expect(a.first).toBe(true);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(231);
    expect(list.find((i) => i.title === 'Élément 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Élément 231')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(231);
    // Journal du serveur : GET du flux de rapport seulement, Basic avec le PAT, jamais le PAT dans l'adresse ; reprise par `continuationToken`.
    expect(new Set(azure.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(azure.log.every((l) => l.path.startsWith(`/collection-essai/${AZURE_PROJECT}/_apis/wit/reporting/workitemrevisions?`))).toBe(true);
    expect(azure.log.every((l) => l.headers.authorization === `Basic ${BASIC(AZURE_PAT)}`)).toBe(true);
    expect(azure.log.some((l) => l.path.includes(AZURE_PAT))).toBe(false);
    expect(azure.log.every((l) => query(l.path, 'includeLatestOnly') === 'true' && query(l.path, 'api-version') === '7.0' && query(l.path, '$maxPageSize') === '200')).toBe(true);
    expect(query(azure.log[0]!.path, 'continuationToken')).toBeNull();
    expect(query(azure.log[1]!.path, 'continuationToken')).toBe('200');
  }, 60_000);

  it.each([true, false])('jeton de reprise conservé à la dernière page : %s ; même résultat, la lecture s’arrête', async (stay) => {
    azure.revisions.push(...azureWorkItems(210));
    azure.tokenOnLastPage = stay;
    const a = await analyse(await createSource());
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: 210, pages: stay ? 3 : 2 });
    expect(azure.log).toHaveLength(stay ? 3 : 2);
  }, 60_000);

  it('plusieurs révisions d’un même élément : une seule ligne (dernières révisions seulement) ; seuls les champs demandés sont lus', async () => {
    azure.revisions.push(...azureWorkItems(3));
    azure.revisions.push({ ...azureWorkItems(1)[0]!, rev: 2, fields: { ...azureWorkItems(1)[0]!.fields, 'System.State': 'Terminé', 'System.Rev': 2 } });
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect((await items()).find((i) => i.title === 'Élément 1')!.state).toBe('terminee');
    expect(azure.log.every((l) => !query(l.path, 'fields')!.includes('System.Description'))).toBe(true);
  });

  it('un élément sans personne assignée se lit sans erreur (colonne « Responsable » vide)', async () => {
    azure.revisions.push(...azureWorkItems(3));
    const a = await analyse(await createSource());
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
  });

  it('projet à nom composé (espace) : encodé dans le chemin ; un autre projet de la collection n’est pas lu', async () => {
    azure.revisions.push(...azureWorkItems(2, 1, 'Nouveau', 'Projet Maison'), ...azureWorkItems(5, 10));
    const a = await analyse(await createSource(AZURE_PAT, { source: { ...SOURCE, params: { project: 'Projet Maison' } } }));
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: 2 });
    expect(azure.log[0]!.path).toContain('/collection-essai/Projet%20Maison/_apis/');
  });

  it('filtres facultatifs : version d’API et types d’éléments repris à chaque page', async () => {
    azure.supportedVersions = ['6.0'];
    azure.maxPageSize = 100;
    azure.revisions.push(...azureWorkItems(150));
    const refused = await refusal(await createSource());
    expect(refused).toContain('(400)');
    azure.log.length = 0;
    const id = await createSource(AZURE_PAT, { source: { ...SOURCE, filters: { 'api-version': '6.0', types: 'Bug' } } });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: 75 });
    expect(azure.log.every((l) => query(l.path, 'api-version') === '6.0' && query(l.path, 'types') === 'Bug')).toBe(true);
  }, 60_000);
});

describe('PAT absent, refusé, droit manquant : message clair, PAT absent de toute sortie, rien n’est créé', () => {
  it('PAT absent du coffre', async () => {
    azure.revisions.push(...azureWorkItems(2));
    const id = await createSource(null);
    const out = await refusal(id);
    expect(out).toContain('Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste pour cette connexion.');
    expect(azure.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('PAT refusé (401) : analyse et test de connexion', async () => {
    azure.revisions.push(...azureWorkItems(2));
    const id = await createSource('mauvais-pat-FAUX-123');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    const t = JSON.stringify(await g.app.call('connectors.testRemote', { id }));
    expect(t).toContain('accès refusé par l’outil (401)');
    expect(leaks(out + t)).toEqual([]);
    expect(await items()).toHaveLength(0);
  });

  it('l’identifiant saisi est sans effet pour le PAT ; un identifiant vide est refusé avant tout envoi', async () => {
    azure.revisions.push(...azureWorkItems(2));
    const ok = await analyse(await createSource(AZURE_PAT, { username: 'quelconque' }));
    expect(ok.problems).toEqual([]);
    expect(azure.log.every((l) => l.headers.authorization === `Basic ${BASIC(AZURE_PAT, 'quelconque')}`)).toBe(true);
    azure.log.length = 0;
    const refused = await g.app.call('connectors.create', request({ label: 'Sans identifiant', username: '' })).then(() => 'créé', (e: Error) => e.message);
    expect(refused).toContain('incomplète ou invalide');
    expect(azure.log).toHaveLength(0);
  });

  it('droit de lire le flux de rapport manquant (403) : test de connexion en échec, message lisible', async () => {
    azure.reportingAllowed = false;
    const id = await createSource();
    const t = JSON.stringify(await g.app.call('connectors.testRemote', { id }));
    expect(t).toContain('accès refusé par l’outil (403). Vérifiez les droits de ce compte dans l’outil');
    const out = await refusal(id);
    expect(out).toContain('(403)');
    expect(leaks(t + out)).toEqual([]);
    expect(await items()).toHaveLength(0);
  });

  it('PAT absent de toutes les sorties de la connexion (lecture, liste, analyse, synchronisations)', async () => {
    azure.revisions.push(...azureWorkItems(2));
    const id = await createSource();
    const a = await analyse(id);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const outs = [await g.app.call('connectors.get', { id }), await g.app.call('connectors.list', { projectId: g.projectId }), a, await g.app.call('connectors.syncs', { connectionId: id })];
    expect(leaks(JSON.stringify(outs))).toEqual([]);
    expect(new Set(azure.log.map((l) => l.method))).toEqual(new Set(['GET']));
  });
});
