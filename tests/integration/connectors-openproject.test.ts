/**
 * Source REST « OpenProject » (fiche CONN-S3b, UC-39) dans l'application réelle, contre le serveur OpenProject simulé local
 * (`rest-profiles/openproject.ts`), avec le **catalogue et le descripteur fournis par la version** (rien n'est injecté) :
 * création, test de connexion (un seul `GET`), analyse sur plusieurs pages (le décalage d'OpenProject est un numéro de
 * page : la page suivante est lue dans `_links.nextByOffset`), application confirmée, relance sans doublon, lecture seule,
 * clé d'API en Basic avec l'identifiant `apikey`, jeton absent de toute sortie, refus 401 / 403, aucun nom de statut codé.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { OPENPROJECT_DESCRIPTOR } from '../../src/core/connectors/descriptors/openproject';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { OPENPROJECT_API_KEY, OPENPROJECT_USER, OP_DONE, openProjectWorkPackages, startSimulatedOpenProject, type SimulatedOpenProject } from '../helpers/simulated/rest-profiles/openproject';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let op: SimulatedOpenProject;
beforeAll(async () => {
  op = await startSimulatedOpenProject();
});
afterAll(() => op.close());
beforeEach(() => op.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
/** Noms rendus par l'instance simulée : lus, jamais codés par le descripteur. */
const STATES = { state: { 'À instruire': 'a_faire', 'Clôturé': 'terminee' } };
const SOURCE = { descriptor: 'openproject-work-packages', version: 1, params: {} };
const BASIC = (key: string) => Buffer.from(`${OPENPROJECT_USER}:${key}`, 'utf8').toString('base64');

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Lots OpenProject', typeKey: 'action', kind: 'rest', url: op.url, auth: 'basic', username: OPENPROJECT_USER, allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(secret: string | null = OPENPROJECT_API_KEY, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
/** Tout ce que l'analyse rend comme refus : exception ou `problems`. */
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const leaks = (out: string) => [OPENPROJECT_API_KEY, BASIC(OPENPROJECT_API_KEY), 'mauvaise-cle-FAUSSE-123', BASIC('mauvaise-cle-FAUSSE-123')].filter((s) => out.includes(s));

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par une entrée « testé sur serveur simulé » (jamais « vérifié »)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(OPENPROJECT_DESCRIPTOR)))).toEqual(OPENPROJECT_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('openproject-work-packages');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'openproject-work-packages')!;
    expect(entry).toMatchObject({ id: 'openproject', status: 'simulated', descriptor: { id: 'openproject-work-packages', version: 1 } });
    expect(connectorActivatable('openproject')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['openproject-work-packages', 'openproject', true]);
  });

  it('Basic avec l’identifiant « apikey » ; lecture seule ; page suivante lue dans _links.nextByOffset ; aucun nom de statut codé', () => {
    expect(OPENPROJECT_DESCRIPTOR).toMatchObject({ auth: ['basic'], pagination: { kind: 'odata-next-link', nextLinkPointer: '/_links/nextByOffset/href' }, resource: { path: 'api/v3/work_packages' } });
    expect(OPENPROJECT_DESCRIPTOR.tokenHeader).toBeUndefined();
    expect(OPENPROJECT_DESCRIPTOR.headers).toBeUndefined();
    expect(OPENPROJECT_DESCRIPTOR.tokenHint).toContain('apikey');
    const text = JSON.stringify(OPENPROJECT_DESCRIPTOR.records) + JSON.stringify(OPENPROJECT_DESCRIPTOR.resource.filters);
    for (const name of ['Nouveau', 'En cours', 'Terminé', 'Fermé', 'Rejeté', 'Basse', 'Normale', 'Haute', 'Urgente', 'Tâche', 'Jalon']) expect(text, name).not.toContain(`"${name}"`);
    expect(OPENPROJECT_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Titre', 'Statut', 'Type', 'Priorité', 'Auteur', 'Responsable', 'Projet', 'Début', 'Échéance', 'Avancement (%)', 'Mis à jour']);
  });
});

describe('source OpenProject, de bout en bout', () => {
  it('création, test de connexion (un GET), analyse sur 2 pages, application confirmée, relance sans doublon, GET seulement', async () => {
    op.workPackages.push(...openProjectWorkPackages(120), ...openProjectWorkPackages(1, 121, OP_DONE));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    expect(op.log).toHaveLength(1);
    op.log.length = 0;
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'openproject-work-packages', version: 1 }, pages: 2, records: 121, quotaRemaining: null });
    expect(a.first).toBe(true);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(121);
    expect(list.find((i) => i.title === 'Lot 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Lot 121')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(121);
    // Journal du serveur : GET seulement, Basic « apikey:clé », jamais la clé dans l'adresse ; `offset` est un numéro de page.
    expect(new Set(op.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(op.log.every((l) => l.path.startsWith('/api/v3/work_packages?'))).toBe(true);
    expect(op.log.every((l) => l.headers.authorization === `Basic ${BASIC(OPENPROJECT_API_KEY)}`)).toBe(true);
    expect(op.log.some((l) => l.path.includes(OPENPROJECT_API_KEY))).toBe(false);
    const offsets = op.log.map((l) => new URL(l.path, 'http://x').searchParams.get('offset'));
    expect(offsets.slice(0, 2)).toEqual([null, '2']);
    expect(offsets).not.toContain('100');
  }, 60_000);

  it('l’instance plafonne la taille de page (50) : 3 pages lues en suivant les liens du serveur, rien de perdu', async () => {
    op.maxPageSize = 50;
    op.workPackages.push(...openProjectWorkPackages(120));
    const a = await analyse(await createSource());
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ pages: 3, records: 120 });
  }, 60_000);

  it('statuts : la requête de départ lit tous les statuts ; un filtre « ouverts » est repris d’une page à l’autre', async () => {
    op.workPackages.push(...openProjectWorkPackages(30), ...openProjectWorkPackages(5, 31, OP_DONE));
    const all = await analyse(await createSource());
    expect(all.source).toMatchObject({ records: 35 });
    op.log.length = 0;
    op.maxPageSize = 10;
    const id = await createSource(OPENPROJECT_API_KEY, { source: { ...SOURCE, filters: { filters: '[{"status":{"operator":"o","values":[]}}]' } } });
    const open = await analyse(id);
    expect(open.problems).toEqual([]);
    expect(open.source).toMatchObject({ pages: 3, records: 30 });
    expect(op.log.every((l) => new URL(l.path, 'http://x').searchParams.get('filters') === '[{"status":{"operator":"o","values":[]}}]')).toBe(true);
  }, 60_000);

  it('un lot sans assigné se lit sans erreur (colonne « Responsable » vide)', async () => {
    op.workPackages.push(...openProjectWorkPackages(3));
    const a = await analyse(await createSource());
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
  });
});

describe('clé absente, refusée, droit manquant : message clair, jeton absent de toute sortie, rien n’est créé', () => {
  it('clé absente du coffre', async () => {
    op.workPackages.push(...openProjectWorkPackages(2));
    const id = await createSource(null);
    const out = await refusal(id);
    expect(out).toContain('Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste pour cette connexion.');
    expect(op.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('clé refusée (401) : analyse et test de connexion', async () => {
    op.workPackages.push(...openProjectWorkPackages(2));
    const id = await createSource('mauvaise-cle-FAUSSE-123');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    const t = JSON.stringify(await g.app.call('connectors.testRemote', { id }));
    expect(t).toContain('accès refusé par l’outil (401)');
    expect(leaks(out + t)).toEqual([]);
    expect(await items()).toHaveLength(0);
  });

  it('mauvais identifiant (autre que « apikey ») : 401 rendu clairement', async () => {
    const id = await createSource(OPENPROJECT_API_KEY, { username: 'moi' });
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401)');
    expect(leaks(out)).toEqual([]);
  });

  it('droit de voir les lots de travaux manquant (403) : test de connexion en échec, message lisible', async () => {
    op.forbidden = true;
    const id = await createSource();
    const t = JSON.stringify(await g.app.call('connectors.testRemote', { id }));
    expect(t).toContain('accès refusé par l’outil (403). Vérifiez les droits de ce compte dans l’outil');
    const out = await refusal(id);
    expect(out).toContain('(403)');
    expect(leaks(t + out)).toEqual([]);
  });

  it('jeton absent de toutes les sorties de la connexion (lecture, liste, analyse, synchronisations)', async () => {
    op.workPackages.push(...openProjectWorkPackages(2));
    const id = await createSource();
    const a = await analyse(id);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const outs = [await g.app.call('connectors.get', { id }), await g.app.call('connectors.list', { projectId: g.projectId }), a, await g.app.call('connectors.syncs', { connectionId: id })];
    expect(leaks(JSON.stringify(outs))).toEqual([]);
  });
});
