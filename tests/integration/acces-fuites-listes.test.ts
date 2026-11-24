/**
 * Chantier `fuites-historique-listes` (sécurité ; UC-08, UC-36, UC-17, UC-18, UC-19, UC-20, UC-21, UC-22, UC-29) — vues des
 * modules. Une lecture accordée sur le projet par le groupe d'un module (risques, phases et jalons, références, budget et
 * charge, réunions, propositions) ou sur l'espace (portefeuille) ne désigne plus un objet que le compte ne lit pas :
 * **même décision que `items.get`**, permission dérivée « invité » comprise (sondes P7, P8, P9 de la fiche
 * `assistants-projet-admin` ; balayage du chantier).
 *
 * Seules les désignations d'objets (ligne, entrée, contribution, identifiant de case, alerte d'une ligne, anomalie
 * d'une ligne) sont retirées ; la charge (projet et partagée) est recalculée sur les seuls objets lus (troisième tour,
 * `acces-fuites-charge-colonnes.test.ts`). Les agrégats du module (totaux, comptes ; « n sur m conformes » : limite levée par SM-08) restent ceux du projet
 * entier : c'est une **limite écrite** (en attente de D9), relevée à part dans « Limites écrites » en fin de fichier
 * comme un constat — pas une exigence : une décision D9 qui les réduit doit faire changer ces essais-là, et eux seuls.
 *
 * Non-régression : mode individuel, administrateur et lecteur de tout l'espace reçoivent exactement la même réponse
 * (`toEqual`), et un compte qui lit chaque objet cité aussi.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ClosureOverview, PhaseOverview } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });

/** Compte créé par l'administrateur, avec un rôle à ces permissions sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

/** Méthode simple avec les risques et le budget recommandés (configurations d'exemple, appliquées explicitement). */
async function moduleMethod(app: BackendApp): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.modules', name: 'Méthode de test des modules' });
  const def: MethodDefinition = withRecommendedFinance(withRecommendedRisks(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

/** Réponses d'un appel pour le compte choisi, relevées pour comparer (mode individuel, administrateur, lecteur). */
type Calls = Record<string, () => Promise<unknown>>;
// BAO-8 étape 3 (D-268, demande BAO-8-D9, accordée par la coordination) : le coût des ressources au budget dépend du droit
// des taux. Sans `resources.setRate`, il vaut « non montré (droit) », sans aucun montant : le lecteur reçoit moins, jamais
// plus. Les autres parties des réponses restent comparées entières au mode individuel.
function withoutResourcesCost(a: Record<string, unknown>): Record<string, unknown> {
  const copy = structuredClone(a) as { budget?: { outlook?: { resources?: unknown } } } & Record<string, unknown>;
  if (copy.budget?.outlook) delete copy.budget.outlook.resources;
  return copy;
}

function expectResourcesCostHidden(a: Record<string, unknown>): void {
  const resources = (a.budget as { outlook: { resources: unknown } }).outlook.resources;
  expect(resources).toMatchObject({ status: 'hidden', unit: null, total: null, remaining: null, complete: null, valuedActual: { value: null } });
}

async function answers(calls: Calls): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [k, call] of Object.entries(calls)) out[k] = await call();
  return out;
}

/* ------------------------------------------------------------------ Registre des risques (P7) */

describe('risks.register : seuls les risques lisibles (P7)', () => {
  it('lecteur des risques sans le type « risque » : ni ligne, ni case, ni anomalie d’un risque illisible ; agrégats gardés', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    const secret = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque confidentiel Z', fields: { probabilite: 'probable', impact: 'fort' } });
    const visible = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque lisible', fields: { probabilite: 'rare' } });
    const calls: Calls = { register: () => app.call('risks.register', { projectId: p.id, scope: 'all' }) };
    const individual = await answers(calls);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await answers(calls)).toEqual(individual);
    // Basile : projets et risques sur l'espace, objets du seul type « action », plus le risque lisible (objet).
    await member(app, owner.id, 'Basile', [group('projects'), group('risks'), readType('action'), readObject(visible.id)]);
    await expect(app.call('items.list', { projectId: p.id, typeKeys: ['risque'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('items.get', { id: secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const reg = await app.call('risks.register', { projectId: p.id, scope: 'all' });
    const full = individual.register as typeof reg;
    expect(leaks(reg, ['Risque confidentiel Z', secret.id, secret.ref])).toEqual([]);
    expect(reg.rows.map((r) => r.id)).toEqual([visible.id]);
    expect(reg.matrix!.cells.flatMap((c) => c.itemIds)).toEqual([]);
    expect(reg.matrix!.unratedIds).toEqual([visible.id]);
    // Configuration, échelles et légende (définitions de la méthode) : inchangées. Explications (comptes du projet
    // entier) : limite écrite, relevée dans « Limites écrites ».
    expect({ ...reg, rows: full.rows, matrix: full.matrix, explanations: full.explanations }).toEqual(full);
    // Lecteur de chaque risque (type « risque ») : réponse entière.
    await member(app, owner.id, 'Rui', [group('projects'), group('risks'), readType('risque')]);
    expect(await answers(calls)).toEqual(individual);
    await member(app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    expect(await answers(calls)).toEqual(individual);
  }, 60_000);
});

/* ------------------------------------------------------------------ Phases, jalons, clôture (P8) */

describe('phases et clôture : objets qui empêchent un prérequis, lisibles seulement (P8)', () => {
  it('lecteur des jalons sans le type « livrable » : ni le livrable, ni la décision illisibles dans failing ; décision de jalon comprise', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    const livrable = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Livrable secret L' });
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision secrète D' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lisible ouverte' });
    // Décision de jalon par dérogation : l'état des prérequis (avec le livrable) est gardé avec la décision.
    const rev = (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Dérogation de l’essai' });
    const secrets = ['Livrable secret L', 'Décision secrète D', livrable.id];
    const calls: Calls = { overview: () => app.call('phases.overview', { projectId: p.id }), closure: () => app.call('projects.closureOverview', { id: p.id }) };
    const individual = await answers(calls);
    expect(leaks(individual, secrets)).toEqual(secrets);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await answers(calls)).toEqual(individual);
    await member(app, owner.id, 'Dora', [group('projects'), group('milestones'), readType('action')]);
    await expect(app.call('items.list', { projectId: p.id, typeKeys: ['livrable'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await answers(calls);
    expect(leaks(seen, secrets)).toEqual([]);
    const overview = seen.overview as PhaseOverview;
    const closure = seen.closure as ClosureOverview;
    const fullOverview = individual.overview as typeof overview;
    const fullClosure = individual.closure as typeof closure;
    // Prérequis gardés (message, état) ; seuls les objets illisibles retirés. Textes chiffrés : limite levée par SM-08
    // (D-60 (14), ARB-I-17), recomptés sur les seuls éléments lus — voir `sm08-confidentialite.test.ts`.
    const shape = ({ failing: _f, detail: _d, ...c }: { failing: unknown; detail: string; message: string; ok: boolean }) => c;
    expect(overview.checks.map(shape)).toEqual(fullOverview.checks.map(shape));
    expect(overview.decisions[0]!.checks.map(shape)).toEqual(fullOverview.decisions[0]!.checks.map(shape));
    expect(closure.checks.map((c) => c.failing.map((f) => f.title))).toEqual(fullClosure.checks.map((c) => c.failing.filter((f) => f.title === 'Action lisible ouverte').map((f) => f.title)));
    expect(closure.checks.flatMap((c) => c.failing.map((f) => f.title))).toEqual(['Action lisible ouverte']);
    // Écriture qui rend la même vue (planification d'un jalon) : même réduction.
    await member(app, owner.id, 'Wes', [group('projects'), group('milestones', 'write'), group('milestones'), readType('action')]);
    const planned = await app.call('phases.plan', { projectId: p.id, phaseKey: 'realisation', plannedEnd: '2026-12-01' });
    expect(leaks(planned, secrets)).toEqual([]);
    await member(app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    const lou = await answers(calls);
    expect(lou.closure).toEqual(individual.closure);
    expect(JSON.stringify(lou.overview)).toContain('Livrable secret L');
  }, 60_000);
});

/* ------------------------------------------------------------------ Réunions (P9) */

describe('meetings.list : seules les réunions lisibles (P9)', () => {
  it('lecteur des réunions sans le type « réunion » : liste vide ; réunion lue par objet ou comme invité : listée', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const secret = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion secrète R', date: '2026-10-10' })).meeting;
    const lue = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion lue', date: '2026-10-11' })).meeting;
    const calls: Calls = { list: () => app.call('meetings.list', { projectId: p.id }) };
    const individual = await answers(calls);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await answers(calls)).toEqual(individual);
    await member(app, owner.id, 'Eve', [group('projects'), group('meetings'), readType('action')]);
    await expect(app.call('items.list', { projectId: p.id, typeKeys: ['reunion'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await app.call('meetings.list', { projectId: p.id })).toEqual([]);
    await member(app, owner.id, 'Eli', [group('projects'), group('meetings'), readObject(lue.id)]);
    const eli = await app.call('meetings.list', { projectId: p.id });
    expect(eli.map((m) => m.item.id)).toEqual([lue.id]);
    expect(eli).toEqual((individual.list as typeof eli).filter((m) => m.item.id === lue.id));
    // Invité de la réunion secrète (participant relié à son compte) : permission dérivée « invité », réunion listée.
    const gus = await member(app, owner.id, 'Gus', [group('projects'), group('meetings')]);
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('meetings.addParticipant', { meetingId: secret.id, accountId: gus.id });
    await app.call('access.selectAccount', { accountId: gus.id });
    expect((await app.call('meetings.list', { projectId: p.id })).map((m) => m.item.id)).toEqual([secret.id]);
    await member(app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    expect((await app.call('meetings.list', { projectId: p.id })).map((m) => m.item.id).sort()).toEqual([secret.id, lue.id].sort());
  }, 60_000);
});

/* ------------------------------------------------------------------ Balayage */

describe('balayage : propositions, références, budget, charge, portefeuille', () => {
  const SECRETS = ['SECRET-BUDGET', 'SECRET-CHARGE', 'SECRET-AJOUT', 'SECRET-PROPOSITION', 'SECRET-RETARD', 'SECRET-MODIF', 'SECRET-SANSDATE'];

  async function sweepSetup() {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    const decision = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision lisible' });
    await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne SECRET-BUDGET', fields: { montant_prevu: 100, montant_engage: 200 } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-CHARGE', fields: { responsable: 'Dan', charge: 3, debut: '2026-10-01', echeance: '2026-10-05' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-RETARD', fields: { echeance: '2026-09-01' } });
    // Second tour (mutations M11, M12 de la relecture) : un objet illisible modifié depuis la référence, et une charge
    // sans date d'un objet illisible ; un objet lisible modifié depuis la référence.
    const modif = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-MODIF' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-SANSDATE', fields: { responsable: 'Dan', charge: 2 } });
    const baseline = await app.call('baselines.capture', { projectId: p.id, label: 'Initiale' });
    await app.call('items.update', { id: modif.id, rev: modif.rev, title: 'Action SECRET-MODIF après' });
    await app.call('items.update', { id: decision.id, rev: decision.rev, title: 'Décision lisible modifiée' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-AJOUT' });
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision lisible ajoutée' });
    await app.call('proposals.create', { projectId: p.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Proposition SECRET-PROPOSITION' } });
    await app.call('proposals.create', { projectId: p.id, sourceKind: 'manual', targetTypeKey: 'decision', payload: { title: 'Proposition lisible' } });
    const calls: Calls = {
      proposals: () => app.call('proposals.list', { projectId: p.id }),
      compare: () => app.call('baselines.compare', { projectId: p.id, baselineId: baseline.id }),
      budget: () => app.call('finance.budget', { projectId: p.id }),
      workload: () => app.call('finance.workload', { projectId: p.id }),
      portfolio: () => app.call('portfolio.overview', { today: '2026-10-17' }),
      shared: () => app.call('portfolio.workload', { period: 'week' }),
    };
    const individual = await answers(calls);
    return { app, p, decision, calls, individual };
  }

  it('lecteur des modules sans les types concernés : aucune désignation d’un objet illisible ; ce qu’il lit reste', async () => {
    const s = await sweepSetup();
    expect(leaks(s.individual, SECRETS)).toEqual(SECRETS);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await answers(s.calls)).toEqual(s.individual);
    await member(s.app, owner.id, 'Basile', [...['projects', 'proposals', 'milestones', 'finance', 'portfolio'].map((g) => group(g)), readType('decision')]);
    const seen = await answers(s.calls);
    expect(leaks(seen, SECRETS)).toEqual([]);
    const proposals = seen.proposals as { payload: { title: string } }[];
    expect(proposals.map((x) => x.payload.title)).toEqual(['Proposition lisible']);
    const compare = seen.compare as { added: { title: string }[]; changed: { title: string }[] };
    expect(compare.added.map((x) => x.title)).toEqual(['Décision lisible ajoutée']);
    // Modifiés depuis la référence : l'objet illisible retiré, l'objet lisible gardé (sonde de départ : les deux y sont).
    expect((s.individual.compare as typeof compare).changed.map((x) => x.title).sort()).toEqual(['Action SECRET-MODIF après', 'Décision lisible modifiée']);
    expect(compare.changed.map((x) => x.title)).toEqual(['Décision lisible modifiée']);
    // Charge sans date : présente pour le lecteur de tout, retirée pour Basile (objet illisible).
    const fullWorkload = s.individual.workload as { unscheduled: { title?: string; itemId: string }[] };
    expect(leaks(fullWorkload.unscheduled, ['SECRET-SANSDATE'])).toEqual(['SECRET-SANSDATE']);
    expect((seen.workload as typeof fullWorkload).unscheduled).toEqual([]);
    const budget = seen.budget as { lines: unknown[]; totals: unknown; alerts: { itemId: string | null }[] };
    const fullBudget = s.individual.budget as typeof budget;
    expect(budget.lines).toEqual([]);
    // COORD-FUITES-D268, relance 2, D12 : budget recalculé sur les seules lignes lues (aucune ici) — ni alerte du projet entier, ni total.
    expect(fullBudget.alerts.filter((a) => a.itemId === null)).not.toEqual([]);
    expect(budget.alerts).toEqual([]);
    expect(budget.totals).toEqual({ planned: 0, committed: 0, actual: 0 });
    const portfolio = seen.portfolio as { rows: { projectId: string; overdue: { applicable: boolean; value?: unknown[] }; lastActivity: { summary: string } | null }[] };
    const row = portfolio.rows.find((r) => r.projectId === s.p.id)!;
    expect(row.overdue).toEqual({ applicable: true, value: [] });
    // COORD-FUITES-D268, relance 3 (B1), aligné à la relance 4 (D13, CH-202) : la dernière activité est le dernier événement que
    // l'historique garde à ce compte — ici la création de la décision qu'il lit (plus le texte neutre du dernier événement brut).
    expect(row.lastActivity?.summary).toBe('Création : D-2 « Décision lisible ajoutée »');
  }, 60_000);

  it('mode individuel, administrateur, lecteur de tout l’espace et lecteur de chaque objet : réponses inchangées', async () => {
    const s = await sweepSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await answers(s.calls)).toEqual(s.individual);
    await member(s.app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    const lou = await answers(s.calls);
    expect(withoutResourcesCost(lou)).toEqual(withoutResourcesCost(s.individual));
    expectResourcesCostHidden(lou);
    // Lecteur de chaque type d'objet (portées « type », jamais « tout le projet ») et de l'historique : même réponse.
    await member(s.app, owner.id, 'Tom', [
      ...['projects', 'proposals', 'milestones', 'finance', 'portfolio', 'history'].map((g) => group(g)),
      ...['action', 'decision', 'ligne_budgetaire', 'reunion', 'risque'].map(readType),
    ]);
    const tom = await answers(s.calls);
    expect(withoutResourcesCost(tom)).toEqual(withoutResourcesCost(s.individual));
    expectResourcesCostHidden(tom);
  }, 60_000);
});

/* ------------------------------------------------------------------ Limites écrites (constat, non exigence) */

/**
 * LIMITES ÉCRITES — en attente de D9 (règle des agrégats pour un lecteur partiel ; aucune règle inventée ici). Ces
 * essais **constatent** ce que le filtre laisse passer aujourd'hui ; ils ne disent pas que c'est le comportement
 * voulu. Une décision D9 qui réduit les agrégats doit les inverser (et ne doit rien changer aux essais ci-dessus).
 */
describe('limites écrites (constat en attente de D9, non une exigence)', () => {
  it('LIMITE : les explications du registre restent celles du projet entier ; les totaux du budget ne le sont plus (COORD-FUITES-D268, relance 2, D12)', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: await moduleMethod(app) });
    await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne cachée', fields: { montant_prevu: 100, montant_engage: 200 } });
    await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque caché', fields: { probabilite: 'probable', impact: 'fort' } });
    const fullBudget = await app.call('finance.budget', { projectId: p.id });
    const fullRegister = await app.call('risks.register', { projectId: p.id, scope: 'all' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Basile', [...['projects', 'finance', 'risks'].map((g) => group(g)), readType('decision')]);
    const budget = await app.call('finance.budget', { projectId: p.id });
    const register = await app.call('risks.register', { projectId: p.id, scope: 'all' });
    expect(budget.lines).toEqual([]);
    expect(register.rows).toEqual([]);
    // Budget : recalculé sur les seules lignes lues (D12) — plus rien de la ligne illisible. Registre, constat : les explications comptent le risque caché.
    expect(fullBudget.totals).toEqual({ planned: 100, committed: 200, actual: 0 });
    expect(budget.totals).toEqual({ planned: 0, committed: 0, actual: 0 });
    expect(register.explanations).toEqual(fullRegister.explanations);
  }, 60_000);
});
