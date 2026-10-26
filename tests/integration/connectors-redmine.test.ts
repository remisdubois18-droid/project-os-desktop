/**
 * Source REST « Redmine » (fiche CONN-S2b, UC-39) dans l'application réelle, contre le serveur Redmine simulé local
 * (`rest-profiles/redmine.ts`), avec le **catalogue et le descripteur fournis par la version** (rien n'est injecté) :
 * R-1 (création, test de connexion, analyse, application confirmée, relance sans doublon, pagination sur 2 pages, lecture
 * seule, clé dans `X-Redmine-API-Key` et jamais dans `Authorization`), clé absente ou refusée, API REST non activée,
 * aucun nom de statut codé en dur, garde « compte partiel » (CONN-S2a) sur ce descripteur.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { REDMINE_DESCRIPTOR } from '../../src/core/connectors/descriptors/redmine';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { REDMINE_API_KEY, REDMINE_DONE, redmineIssues, startSimulatedRedmine, type SimulatedRedmine } from '../helpers/simulated/rest-profiles/redmine';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let redmine: SimulatedRedmine;
beforeAll(async () => {
  redmine = await startSimulatedRedmine();
});
afterAll(() => redmine.close());
beforeEach(() => redmine.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
/** Noms rendus par l'instance simulée : lus, jamais codés par le descripteur. */
const STATES = { state: { 'À instruire': 'a_faire', 'Clôturée': 'terminee' } };
const SOURCE = { descriptor: 'redmine-issues', version: 1, params: {} };

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Demandes Redmine', typeKey: 'action', kind: 'rest', url: redmine.url, auth: 'bearer', allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(secret: string | null = REDMINE_API_KEY): Promise<string> {
  const c = await g.app.call('connectors.create', request());
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
/** Tout ce que l'analyse rend comme refus : exception ou `problems`. */
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par une entrée « testé sur serveur simulé » (jamais « vérifié »)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(REDMINE_DESCRIPTOR)))).toEqual(REDMINE_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('redmine-issues');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'redmine-issues')!;
    expect(entry).toMatchObject({ id: 'redmine', status: 'simulated', descriptor: { id: 'redmine-issues', version: 1 } });
    expect(connectorActivatable('redmine')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('testé sur serveur simulé');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['redmine-issues', 'redmine', true]);
  });

  it('jeton dans l’en-tête X-Redmine-API-Key ; lecture seule ; pagination par décalage ; aucun nom de statut codé en dur', () => {
    expect(REDMINE_DESCRIPTOR).toMatchObject({ auth: ['bearer'], tokenHeader: 'X-Redmine-API-Key', pagination: { kind: 'offset-total', totalPointer: '/total_count' }, resource: { path: 'issues.json' } });
    expect(REDMINE_DESCRIPTOR.headers).toBeUndefined();
    const text = JSON.stringify(REDMINE_DESCRIPTOR);
    for (const name of ['Nouveau', 'En cours', 'Résolu', 'Commentaires', 'Fermé', 'Rejeté', 'Bas', 'Normal', 'Haut', 'Urgent', 'Immédiat']) expect(text, name).not.toContain(`"${name}"`);
    expect(text).not.toMatch(/\?key=|apikey=/i);
    expect(REDMINE_DESCRIPTOR.baseUrl.hint).toContain('par exemple https://redmine.mon-organisation.fr');
    expect(REDMINE_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Titre', 'Statut', 'Priorité', 'Auteur', 'Responsable', 'Projet', 'Début', 'Échéance', 'Avancement (%)', 'Mis à jour']);
  });
});

describe('R-1 : source Redmine, de bout en bout', () => {
  it('création, test de connexion, analyse sur 2 pages, application confirmée, relance sans doublon, GET seulement', async () => {
    redmine.issues.push(...redmineIssues(120), ...redmineIssues(1, 121, REDMINE_DONE));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'redmine-issues', version: 1 }, pages: 2, records: 121, quotaRemaining: null });
    expect(a.first).toBe(true);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(121);
    expect(list.find((i) => i.title === 'Demande 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Demande 121')!.state).toBe('terminee');
    // Relance : rien à faire, aucun doublon.
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(121);
    // Journal du serveur : GET de /issues.json seulement, clé dans l'en-tête nommé, jamais dans `Authorization` ni dans l'adresse.
    expect(new Set(redmine.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(redmine.log.every((l) => l.path.startsWith('/issues.json?'))).toBe(true);
    expect(redmine.log.every((l) => l.headers['x-redmine-api-key'] === REDMINE_API_KEY && l.headers.authorization === undefined)).toBe(true);
    expect(redmine.log.some((l) => /key=/i.test(l.path) && l.path.includes(REDMINE_API_KEY))).toBe(false);
    const offsets = redmine.log.map((l) => new URL(l.path, 'http://x').searchParams.get('offset'));
    expect(offsets).toContain('100');
  }, 60_000);

  it('une demande assignée à personne se lit sans erreur (colonne « Responsable » vide)', async () => {
    redmine.issues.push(...redmineIssues(3));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
  });
});

describe('clé absente, refusée, API non activée : message clair, rien n’est créé', () => {
  it('clé absente du coffre', async () => {
    redmine.issues.push(...redmineIssues(2));
    const id = await createSource(null);
    const out = await refusal(id);
    expect(out).toContain('Aucun jeton enregistré dans le coffre du poste pour cette connexion.');
    expect(redmine.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('clé refusée par Redmine (401)', async () => {
    redmine.issues.push(...redmineIssues(2));
    const id = await createSource('mauvaise-cle-FAUSSE-123');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    expect(out).not.toContain('mauvaise-cle-FAUSSE-123');
    expect(await items()).toHaveLength(0);
  });

  it('API REST non activée par l’administrateur (403) : test de connexion en échec, message lisible', async () => {
    redmine.restApiEnabled = false;
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok).toBe(false);
    expect(JSON.stringify(t)).toContain('accès refusé par l’outil (403). Vérifiez le jeton');
    expect(JSON.stringify(t)).not.toContain(REDMINE_API_KEY);
  });
});

describe('garde « compte partiel » (CONN-S2a) sur ce descripteur', () => {
  const WS = { kind: 'workspace' } as const;
  const cap = (method: string, rule?: AccessPermission['rule']): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS, ...(rule ? { rule } : {}) });

  it('un compte qui ne voit pas tous les objets ne crée rien ; un compte complet crée', async () => {
    redmine.issues.push(...redmineIssues(1));
    const id = await createSource();
    const first = await analyse(id);
    await g.app.call('connectors.apply', { id, fingerprint: first.fingerprint, confirmDecisionsTaken: true });
    await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Cachée' });
    const owner = (await g.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const coline = await g.app.call('access.createAccount', { name: 'Coline' });
    const partial = await g.app.call('access.createRole', {
      name: 'Partiel',
      permissions: [{ grant: { kind: 'group', group: 'connectors' }, scope: WS }, cap('items.get', { op: 'eq', field: 'title', value: 'Demande 1' }), cap('items.list'), cap('items.create'), cap('items.update'), cap('items.transition')],
    });
    await g.app.call('access.assign', { accountId: coline.id, roleId: partial.id, scope: WS });
    redmine.issues.push(...redmineIssues(1, 2));
    await g.app.call('access.selectAccount', { accountId: coline.id });
    const a = await analyse(id);
    const created = a.rows.find((r) => r.title === 'Demande 2')!;
    expect(created.status).toBe('error');
    expect(created.errors.join(' ')).toContain('ne voit pas tous les objets');
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    await g.app.call('access.selectAccount', { accountId: owner.id });
    expect((await items()).map((i) => i.title).sort()).toEqual(['Cachée', 'Demande 1']);
    // Propriétaire (voit tout) : la création est permise.
    const b = await analyse(id);
    expect(b.rows.find((r) => r.title === 'Demande 2')).toMatchObject({ status: 'create' });
  }, 60_000);
});
