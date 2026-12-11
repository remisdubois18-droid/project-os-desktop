/**
 * Fiche (commit séparé, relance 1 de la coordination) : `connectors.list` avec `followingItemId` rend la source active qui
 * suit un élément retrouvé par son titre, avec son numéro dans l'outil ; la fiche (`ItemEditor.tsx`) en tire « suivi
 * aujourd'hui par … , numéro … ». Même décor que `mandat-x-c-titre.test.ts`.
 *
 * Mandat D-288, tranche x-c-titre (CH-393 ; décision du propriétaire D-310 Q9) — application réelle, base temporaire,
 * deux sources entrantes simulées (Redmine puis OpenProject, serveurs locaux ; aucun outil réel).
 *
 * Outil connecté remplacé : le premier échange de la nouvelle connexion retrouve par leur titre les éléments déjà repris
 * (ni doublon ni perte) ; un titre ambigu n'est rapproché de rien et le plan le dit sur la ligne ; le lien posé garde le
 * numéro du nouvel outil (un lot renommé ensuite est retrouvé par ce numéro) ; ce que le nouvel outil crée dit son nom ;
 * une analyse sans « Appliquer » ne garde rien ; après le premier échange, plus aucun rapprochement par titre.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ConnectorAnalysis } from '../../src/core/contracts/api/connectors';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import { OPENPROJECT_API_KEY, OPENPROJECT_USER, OP_DONE, OP_OPEN, openProjectWorkPackages, startSimulatedOpenProject, type SimulatedOpenProject } from '../helpers/simulated/rest-profiles/openproject';
import { REDMINE_API_KEY, REDMINE_OPEN, redmineIssues, startSimulatedRedmine, type SimulatedRedmine } from '../helpers/simulated/rest-profiles/redmine';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let redmine: SimulatedRedmine;
let op: SimulatedOpenProject;
beforeAll(async () => {
  redmine = await startSimulatedRedmine();
  op = await startSimulatedOpenProject();
});
afterAll(async () => {
  await redmine.close();
  await op.close();
});
beforeEach(() => {
  redmine.reset();
  op.reset();
});

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];

async function redmineSource(): Promise<string> {
  const c = await g.app.call('connectors.create', sourceCreateRequest({
    projectId: g.projectId, label: 'Demandes Redmine', typeKey: 'action', kind: 'rest', url: redmine.url, auth: 'bearer', allowInsecure: true,
    source: { descriptor: 'redmine-issues', version: 1, params: {} }, fields: FIELDS, valueMappings: { state: { 'À instruire': 'a_faire', 'Clôturée': 'terminee' } },
  }));
  await g.app.call('connectors.setSecret', { id: c.id, secret: REDMINE_API_KEY });
  return c.id;
}

async function openProjectSource(): Promise<string> {
  const c = await g.app.call('connectors.create', sourceCreateRequest({
    projectId: g.projectId, label: 'Lots OpenProject', typeKey: 'action', kind: 'rest', url: op.url, auth: 'basic', username: OPENPROJECT_USER, allowInsecure: true,
    source: { descriptor: 'openproject-work-packages', version: 1, params: {} }, fields: FIELDS, valueMappings: { state: { 'À instruire': 'a_faire', 'Clôturé': 'terminee' } },
  }));
  await g.app.call('connectors.setSecret', { id: c.id, secret: OPENPROJECT_API_KEY });
  return c.id;
}

const analyse = (id: string, choices?: { rows?: Record<string, 'create' | 'skip' | 'keep'> }) => g.app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
async function apply(id: string, choices?: { rows?: Record<string, 'create' | 'skip' | 'keep'> }): Promise<ConnectorAnalysis> {
  const a = await analyse(id, choices);
  expect(a.problems).toEqual([]);
  const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true, ...(choices ? { choices } : {}) });
  expect(done.outcome).toBe('applied');
  return a;
}
const actions = async () => (await g.app.call('items.list', { projectId: g.projectId, typeKeys: ['action'] })).filter((i) => !i.deletedAt);
const issue = (id: number, subject: string) => ({ ...redmineIssues(1, id)[0]!, subject });
const pkg = (id: number, subject: string, status = OP_OPEN) => ({ ...openProjectWorkPackages(1, id, status)[0]!, subject });

/** Redmine a repris quatre demandes, dont deux du même titre ; puis l'organisation passe à OpenProject. */
async function redmineThenReplaced(): Promise<void> {
  redmine.issues.push(issue(41, 'Commander les badges'), issue(42, 'Réserver le monte-charge'), issue(43, 'Réunion de suivi'), issue(44, 'Réunion de suivi'));
  const r = await redmineSource();
  await apply(r);
  const rc = await g.app.call('connectors.get', { id: r });
  await g.app.call('connectors.archive', { id: r, rev: rc.rev, reason: 'Passage à OpenProject' });
}

describe('x-c-titre — fiche : outil qui suit l’élément aujourd’hui', () => {
  it('élément retrouvé : suivi par OpenProject, numéro 1001 ; élément non relié : rien ; ancienne connexion retirée : jamais citée', async () => {
    await redmineThenReplaced();
    op.workPackages.push(pkg(1001, 'Commander les badges'));
    const o = await openProjectSource();
    await apply(o);
    const list = await actions();
    const badges = list.find((i) => i.title === 'Commander les badges')!;
    const following = await g.app.call('connectors.list', { projectId: g.projectId, followingItemId: badges.id });
    expect(following.map((c) => [c.id, c.following])).toEqual([[o, { tool: 'OpenProject : lots de travaux', key: '1001' }]]);
    expect(await g.app.call('connectors.list', { projectId: g.projectId, followingItemId: list.find((i) => i.title === 'Réunion de suivi')!.id })).toEqual([]);
    // Sans le filtre, rien ne change : aucune connexion ne porte `following`.
    expect((await g.app.call('connectors.list', { projectId: g.projectId })).every((c) => c.following === undefined)).toBe(true);
  }, 60_000);
});
