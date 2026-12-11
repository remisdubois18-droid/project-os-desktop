/**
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

describe('x-c-titre — outil connecté remplacé (Redmine puis OpenProject)', () => {
  it('premier échange : rapprochés par le titre, titre ambigu montré, ni doublon ni perte ; provenance du nouvel outil pour ce qu’il crée', async () => {
    await redmineThenReplaced();
    const before = await actions();
    expect(before).toHaveLength(4);
    expect(before.every((i) => i.origin.kind === 'connector' && i.origin.tool === 'Redmine : demandes')).toBe(true);
    op.workPackages.push(pkg(1001, 'Commander les badges', OP_DONE), pkg(1002, 'réserver le Monte-charge'), pkg(1003, 'Réunion de suivi'), pkg(1004, 'Prévenir l’accueil'));
    const o = await openProjectSource();

    const a = await analyse(o);
    expect(a.problems).toEqual([]);
    expect(a.first).toBe(true);
    const row = (title: string) => a.rows.find((r) => r.title.toLowerCase() === title.toLowerCase())!;
    const badges = before.find((i) => i.title === 'Commander les badges')!;
    const monte = before.find((i) => i.title === 'Réserver le monte-charge')!;
    expect(row('Commander les badges')).toMatchObject({ kind: 'matched', itemId: badges.id, status: 'update', decision: 'link', allowed: ['link', 'create'] });
    expect(row('Commander les badges').warnings[0]).toMatch(new RegExp(`^Première synchronisation : ligne rapprochée de ${badges.ref} \\(« Commander les badges ».*\\) par son titre\\.$`));
    // Casse et accents ignorés, comme l'import : le titre de l'outil devient celui de l'élément (la source est maître).
    expect(row('Réserver le monte-charge')).toMatchObject({ kind: 'matched', itemId: monte.id, status: 'update' });
    // Titre ambigu : deux éléments le portent ; aucun rapprochement, la ligne le dit et est ignorée par défaut (créée sur choix).
    const reunions = before.filter((i) => i.title === 'Réunion de suivi').map((i) => i.ref);
    const amb = row('Réunion de suivi');
    expect(amb).toMatchObject({ kind: 'new_in_file', itemId: null, status: 'skip', decision: 'skip', allowed: ['create', 'skip'] });
    expect(amb.warnings.join(' ')).toContain(`2 objets repris d’un outil portent déjà ce titre (${reunions.join(', ')}) : aucun rapprochement proposé.`);
    expect(row('Prévenir l’accueil')).toMatchObject({ kind: 'new_in_file', status: 'create' });
    expect(row('Prévenir l’accueil').warnings.join(' ')).not.toContain('rapproch');

    // Une analyse sans « Appliquer » ne garde rien : rien n'est écrit, la suivante propose la même chose.
    expect(await actions()).toEqual(before);
    expect((await analyse(o)).rows.map((r) => [r.kind, r.itemId])).toEqual(a.rows.map((r) => [r.kind, r.itemId]));

    // Claire applique le plan proposé : la ligne ambiguë reste ignorée (les réunions existent déjà).
    await apply(o);
    const after = await actions();
    expect(after).toHaveLength(5);
    expect(after.find((i) => i.id === badges.id)).toMatchObject({ title: 'Commander les badges', state: 'terminee' });
    expect(after.find((i) => i.id === monte.id)!.title).toBe('réserver le Monte-charge');
    // Provenance : ce que le nouvel outil crée dit son nom ; un élément rapproché garde sa reprise d'origine.
    expect(after.find((i) => i.title === 'Prévenir l’accueil')!.origin).toMatchObject({ kind: 'connector', connectionId: o, tool: 'OpenProject : lots de travaux' });
    expect(after.find((i) => i.id === badges.id)!.origin).toMatchObject({ kind: 'connector', tool: 'Redmine : demandes' });
  }, 60_000);

  it('numéro retenu : après le premier rapprochement, un lot renommé est retrouvé par son numéro OpenProject, sans doublon', async () => {
    await redmineThenReplaced();
    op.workPackages.push(pkg(1001, 'Commander les badges'), pkg(1002, 'Réserver le monte-charge'));
    const o = await openProjectSource();
    await apply(o);
    const badges = (await actions()).find((i) => i.title === 'Commander les badges')!;
    op.workPackages[0]!.subject = 'Commander les badges d’accès';
    op.workPackages[0]!.status = { ...OP_DONE };
    const a = await analyse(o);
    expect(a.first).toBe(false);
    const r = a.rows.find((x) => x.itemId === badges.id)!;
    expect(r).toMatchObject({ kind: 'linked', status: 'update' });
    await apply(o);
    const list = await actions();
    expect(list).toHaveLength(4);
    expect(list.find((i) => i.id === badges.id)).toMatchObject({ title: 'Commander les badges d’accès', state: 'terminee' });
    // Rejeu : rien à faire, aucun doublon.
    expect((await analyse(o)).nothingToDo).toBe(true);
  }, 60_000);

  it('deux enregistrements de la source portent le titre d’un seul élément : aucun des deux n’est rapproché', async () => {
    await redmineThenReplaced();
    const badges = (await actions()).find((i) => i.title === 'Commander les badges')!;
    op.workPackages.push(pkg(1001, 'Commander les badges'), pkg(1002, 'Commander les badges'));
    const a = await analyse(await openProjectSource());
    const rows = a.rows.filter((r) => r.title === 'Commander les badges' && r.kind === 'new_in_file');
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.status).toBe('skip');
      expect(r.warnings.join(' ')).toContain(`2 enregistrements de la source portent le titre de ${badges.ref} : aucun rapprochement proposé.`);
    }
    expect(a.rows.some((r) => r.itemId === badges.id && r.kind === 'matched')).toBe(false);
  }, 60_000);

  it('après le premier échange, comme avant la tranche : un enregistrement nouveau est une création ordinaire, sans rapprochement ni avertissement de titre', async () => {
    await redmineThenReplaced();
    op.workPackages.push(pkg(1001, 'Commander les badges'));
    const o = await openProjectSource();
    await apply(o);
    op.workPackages.push(pkg(1002, 'Réserver le monte-charge'), pkg(1003, 'Réunion de suivi'));
    const a = await analyse(o);
    for (const title of ['Réserver le monte-charge', 'Réunion de suivi']) {
      const r = a.rows.find((x) => x.title === title)!;
      expect(r).toMatchObject({ kind: 'new_in_file', itemId: null, status: 'create', allowed: ['create', 'skip'] });
      expect(r.warnings.join(' ')).not.toMatch(/titre/);
    }
  }, 60_000);

  it('élément relié à cette connexion dont l’enregistrement disparaît puis revient sous un nouveau numéro : jamais repris par titre (signalé disparu, nouveau créé)', async () => {
    await redmineThenReplaced();
    op.workPackages.push(pkg(1001, 'Commander les badges'));
    const o = await openProjectSource();
    await apply(o);
    const badges = (await actions()).find((i) => i.title === 'Commander les badges')!;
    op.workPackages.length = 0;
    op.workPackages.push(pkg(1005, 'Commander les badges'));
    const a = await analyse(o);
    expect(a.rows.find((r) => r.itemId === badges.id)).toMatchObject({ kind: 'missing_in_file', status: 'signal' });
    expect(a.rows.find((r) => r.kind === 'new_in_file')).toMatchObject({ title: 'Commander les badges', status: 'create', itemId: null });
    expect(a.rows.some((r) => r.kind === 'matched')).toBe(false);
  }, 60_000);

  it('rapprochement refusé ligne par ligne : « Créer l’objet dans Project OS » crée l’enregistrement à part, l’élément repris reste tel quel', async () => {
    await redmineThenReplaced();
    const before = await actions();
    const badges = before.find((i) => i.title === 'Commander les badges')!;
    op.workPackages.push(pkg(1001, 'Commander les badges', OP_DONE), pkg(1002, 'Réserver le monte-charge'));
    const o = await openProjectSource();
    const a = await analyse(o);
    const row = a.rows.find((r) => r.itemId === badges.id)!;
    expect(row).toMatchObject({ kind: 'matched', decision: 'link', allowed: ['link', 'create'] });
    expect(row.id).toMatch(/^line:/);
    const refused = await analyse(o, { rows: { [row.id]: 'create' } });
    const fresh = refused.rows.find((r) => r.id === row.id)!;
    expect(fresh).toMatchObject({ kind: 'new_in_file', itemId: null, status: 'create', decision: 'create', allowed: ['link', 'create', 'skip'] });
    expect(fresh.warnings[0]).toBe(`Créée à part par votre choix : non rapprochée de ${badges.ref} (« Commander les badges »), qui porte le même titre.`);
    // Revenir sur le choix : « Relier » rétablit le rapprochement.
    expect((await analyse(o, { rows: { [row.id]: 'link' } } as never)).rows.find((r) => r.id === row.id)).toMatchObject({ kind: 'matched', itemId: badges.id });
    await apply(o, { rows: { [row.id]: 'create' } });
    const after = await actions();
    expect(after).toHaveLength(5);
    expect(after.find((i) => i.id === badges.id)).toMatchObject({ state: badges.state, rev: badges.rev });
    expect(after.filter((i) => i.title === 'Commander les badges')).toHaveLength(2);
    // L'élément créé à part est suivi par OpenProject ; l'autre lot (rapproché) aussi ; rejeu sans doublon.
    expect((await analyse(o)).nothingToDo).toBe(true);
  }, 60_000);

  it('un élément supprimé n’est jamais rapproché par son titre', async () => {
    await redmineThenReplaced();
    const badges = (await actions()).find((i) => i.title === 'Commander les badges')!;
    await g.app.call('items.delete', { id: badges.id, rev: badges.rev });
    op.workPackages.push(pkg(1001, 'Commander les badges'));
    const a = await analyse(await openProjectSource());
    expect(a.rows.find((r) => r.title === 'Commander les badges')).toMatchObject({ kind: 'new_in_file', itemId: null });
  }, 60_000);
});

describe('x-c-titre — limites du rapprochement', () => {
  it('un élément saisi dans Project OS (jamais repris d’un outil) n’est pas rapproché par son titre', async () => {
    await redmineThenReplaced();
    const manual = await g.app.call('items.create', { projectId: g.projectId, typeKey: 'action', title: 'Prévenir l’accueil' });
    op.workPackages.push(pkg(1004, 'Prévenir l’accueil'));
    const a = await analyse(await openProjectSource());
    expect(a.rows.find((r) => r.title === 'Prévenir l’accueil')).toMatchObject({ kind: 'new_in_file', itemId: null, status: 'create' });
    expect(a.rows.some((r) => r.itemId === manual.id)).toBe(false);
  }, 60_000);

  it('ancienne connexion encore active (sources en parallèle) : l’élément qu’elle suit n’est pas rapproché, création proposée ; une fois retirée, il l’est', async () => {
    redmine.issues.push(issue(41, 'Commander les badges'));
    const r = await redmineSource();
    await apply(r);
    const badges = (await actions())[0]!;
    op.workPackages.push(pkg(1001, 'Commander les badges'));
    const o = await openProjectSource();
    const a = await analyse(o);
    const row = a.rows.find((x) => x.title === 'Commander les badges')!;
    expect(row).toMatchObject({ kind: 'new_in_file', itemId: null, status: 'create' });
    expect(row.warnings.join(' ')).toContain(`${badges.ref} porte déjà ce titre et reste suivi par la connexion « Demandes Redmine » : aucun rapprochement proposé.`);
    await g.app.call('connectors.archive', { id: r, rev: (await g.app.call('connectors.get', { id: r })).rev, reason: 'Passage à OpenProject' });
    expect((await analyse(o)).rows.find((x) => x.title === 'Commander les badges')).toMatchObject({ kind: 'matched', itemId: badges.id });
  }, 60_000);

  it('ancienne connexion encore active : le contrôle vaut aussi pour un titre ambigu et pour un titre en double (création proposée, jamais ignorée)', async () => {
    redmine.issues.push(issue(41, 'Commander les badges'), issue(43, 'Réunion de suivi'), issue(44, 'Réunion de suivi'));
    await apply(await redmineSource());
    const list = await actions();
    const reunions = list.filter((i) => i.title === 'Réunion de suivi').map((i) => i.ref).join(', ');
    const badges = list.find((i) => i.title === 'Commander les badges')!;
    op.workPackages.push(pkg(1001, 'Réunion de suivi'), pkg(1002, 'Commander les badges'), pkg(1003, 'Commander les badges'));
    const a = await analyse(await openProjectSource());
    const amb = a.rows.find((r) => r.title === 'Réunion de suivi')!;
    expect(amb).toMatchObject({ kind: 'new_in_file', status: 'create' });
    expect(amb.warnings.join(' ')).toContain(`${reunions} portent déjà ce titre et restent suivis par la connexion « Demandes Redmine » : aucun rapprochement proposé.`);
    const doubles = a.rows.filter((r) => r.title === 'Commander les badges');
    expect(doubles).toHaveLength(2);
    for (const r of doubles) {
      expect(r).toMatchObject({ kind: 'new_in_file', status: 'create' });
      expect(r.warnings.join(' ')).toContain(`${badges.ref} porte déjà ce titre et reste suivi par la connexion « Demandes Redmine » : aucun rapprochement proposé.`);
    }
  }, 60_000);
});
