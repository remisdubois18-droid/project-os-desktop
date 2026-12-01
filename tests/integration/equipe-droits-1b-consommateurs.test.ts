/**
 * EQUIPE-DROITS, étape 1b (LST ; UC-08, UC-36 ; fiche UC08 § 3.5 ; décision 2 de la coordination, D-274 : jamais un total partiel
 * présenté comme complet) — `baselines.list` et les consommateurs imbriqués d'`items.list` :
 * - `baselines.list` : `changeId: null` quand le compte ne lit pas la demande de changement à l'origine de la référence ;
 * - rapport d'avancement (`reports/service.ts`, `readableItems`) : la portée du lecteur n'est « tout le projet » que s'il lit
 *   chaque élément vivant ; sinon les types des éléments qu'il lit ;
 * - tableau de bord exporté (BAO-16) : constat — aucun élément non lu dans le fichier ; ses nombres sont ceux des éléments lus.
 * Wil : « Lister les objets » sur tout l'espace, « Lire un objet » sur les seules actions.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Item, Project } from '../../src/core/contracts/entities';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let printer: FakePrinter;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;
const TODAY = '2031-02-01';
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const READ: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const readsType = (typeKey: string): AccessPermission => ({ grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'type', typeKey } });
/** Wil : liste tout, ne lit que les actions. */
const WIL: AccessPermission[] = [group('projects'), group('milestones'), cap('items.list'), readsType('action'), cap('documents.exportDashboard')];

/**
 * « Travaux » (méthode à étapes) : deux actions (une en retard), une décision attendue (DEC-SECRETE), une demande de changement
 * approuvée (CHG-SECRET) ; deux références : l'initiale, puis celle prise depuis la demande de changement.
 */
async function world() {
  env = testEnv();
  printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.phases' });
  const late = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Terrasser', fields: { echeance: '2031-01-10' } });
  const next = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Couler la dalle', fields: { echeance: '2031-03-01' } });
  const dec = await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'DEC-SECRETE', fields: { date_decision: '2031-02-15' } });
  const initial = await app.call('baselines.capture', { projectId: project.id, label: 'Référence initiale' });
  let change = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'CHG-SECRET', fields: { justification: 'Sol instable', impact_delai: 3 } });
  change = await app.call('items.transition', { id: change.id, rev: change.rev, to: 'en_instruction' });
  change = await app.call('items.transition', { id: change.id, rev: change.rev, to: 'approuvee', comment: 'Accordé en comité' });
  const second = await app.call('baselines.capture', { projectId: project.id, label: 'Après le changement', changeId: change.id });
  const individual = { baselines: await app.call('baselines.list', { projectId: project.id }), items: await app.call('items.list', { projectId: project.id }) };
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  return { app, project, late, next, dec, change, initial, second, individual, owner, member, as };
}

/** Décisions d'éléments prises pour un filtrage (boîte blanche, comme `equipe-droits-1b-listes`). */
function decisions(app: BackendApp) {
  const svc = accessService(app.requireSession()) as unknown as { itemReader: (...a: unknown[]) => unknown };
  const readers = vi.spyOn(svc, 'itemReader');
  return { count: () => readers.mock.calls.length };
}

/** `readableItems` du service des rapports de la session (boîte blanche : la portée rendue au lecteur). */
function readableItems(app: BackendApp, project: Project): Promise<{ items: Item[]; scope: string[] | null }> {
  const svc = app.requireSession().service('reports', () => {
    throw new Error('service des rapports non créé : faire un appel `report.*` avant');
  }) as unknown as { readableItems: (p: Project) => Promise<{ items: Item[]; scope: string[] | null }> };
  return svc.readableItems(project);
}

describe('étape 1b : baselines.list ne nomme la demande de changement d’origine qu’au compte qui la lit', () => {
  it('Wil (ne lit que les actions) : `changeId` nul, nombre des éléments lus, le reste de la référence inchangé ; le rapport qui lit les références garde `baselineId`', async () => {
    const w = await world();
    const created = await w.app.call('report.create', { projectId: w.project.id, reportDate: TODAY, weather: 'good', weatherNote: '' });
    expect(created.baselineId).toBe(w.second.id);
    await w.member('Wil', WIL);
    await expect(w.app.call('items.get', { id: w.change.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const list = await w.app.call('baselines.list', { projectId: w.project.id });
    // Relance 1 de 1b, décision (h) : le nombre est celui des éléments lus du cliché (ses deux actions), plus celui du cliché entier (4 et 3).
    expect(list).toEqual(w.individual.baselines.map((b) => ({ ...b, changeId: null, itemCount: 2 })));
    expect(w.individual.baselines.map((b) => b.itemCount)).toEqual([4, 3]);
    expect(w.individual.baselines.map((b) => b.changeId)).toEqual([w.change.id, null]);
    expect(JSON.stringify(list)).not.toContain(w.change.id);
    // Le rapport lit la dernière référence par `baselines.list` : son identifiant reste rendu, jamais celui de la demande.
    const latest = (await w.app.call('report.latest', { projectId: w.project.id }))!;
    const got = await w.app.call('report.get', { id: created.id });
    expect(got.baselineId).toBe(w.second.id);
    expect(JSON.stringify([latest, got])).not.toMatch(new RegExp(`${w.change.id}|CHG-SECRET|DEC-SECRETE`));
  });

  it('compte qui lit les demandes de changement : `changeId` rendu ; lecteur de tout le projet et de tout l’espace : liste du poste seul, sans décision', async () => {
    const w = await world();
    await w.member('Cha', [group('projects'), group('milestones'), readsType('changement')]);
    // Relance 1 de 1b, décision (h) : Cha ne lit que la demande de changement — 1 élément lu du second cliché, aucun du premier.
    expect(await w.app.call('baselines.list', { projectId: w.project.id })).toEqual(w.individual.baselines.map((b) => ({ ...b, itemCount: b.changeId ? 1 : 0 })));
    await w.member('Léa', [READ], { kind: 'project', projectId: w.project.id });
    const counter = decisions(w.app);
    expect(await w.app.call('baselines.list', { projectId: w.project.id })).toEqual(w.individual.baselines);
    await w.member('Observateur', [READ]);
    expect(await w.app.call('baselines.list', { projectId: w.project.id })).toEqual(w.individual.baselines);
    expect(counter.count()).toBe(0);
  });
});

describe('étape 1b, décision 2 : jamais un total partiel présenté comme complet', () => {
  it('rapport d’avancement : la portée du lecteur est « tout le projet » seulement s’il lit chaque élément ; Wil : ses types lus', async () => {
    const w = await world();
    await w.app.call('report.create', { projectId: w.project.id, reportDate: '2031-01-15', weather: 'good', weatherNote: '' });
    await w.app.call('report.create', { projectId: w.project.id, reportDate: TODAY, weather: 'good', weatherNote: '' });
    // Témoin, administrateur : tout le projet.
    expect((await readableItems(w.app, w.project)).scope).toBeNull();
    expect((await w.app.call('report.latest', { projectId: w.project.id }))!.context.sinceEmpty).toBe('Aucun changement depuis le point du 15/01/2031.');

    const wil = await w.member('Wil', WIL);
    const read = await readableItems(w.app, w.project);
    expect(read.items.map((i) => i.title).sort()).toEqual(['Couler la dalle', 'Terrasser']);
    expect(read.scope).toEqual(['action']);

    // Liv liste tout mais ne lit aucun élément : rien de comparable, donc aucune phrase « Aucun changement » dite pour le projet.
    await w.member('Liv', [group('projects'), cap('items.list')]);
    expect(await readableItems(w.app, w.project)).toEqual({ items: [], scope: [] });
    const latest = (await w.app.call('report.latest', { projectId: w.project.id }))!;
    expect([latest.context.since, latest.context.sinceEmpty]).toEqual([null, '']);

    // Yan lit chaque élément vivant par ses types (sans lecture sans condition du projet) : tout le projet.
    await w.member('Yan', [group('projects'), cap('items.list'), ...[...new Set(w.individual.items.map((i) => i.typeKey))].map(readsType)]);
    expect((await readableItems(w.app, w.project)).scope).toBeNull();
    await w.as(wil.id);
    expect((await readableItems(w.app, w.project)).scope).toEqual(['action']);
  });

  it('tableau de bord exporté (BAO-16), constat : Wil n’y trouve aucun élément non lu ; ses nombres sont ceux des éléments qu’il lit', async () => {
    const w = await world();
    const detail = await w.app.call('projects.get', { id: w.project.id });
    const whole = computeCockpit(detail.method.definition, w.individual.items, TODAY);
    expect(whole.pendingDecisions.map((d) => d.title)).toEqual(['DEC-SECRETE']);
    await w.member('Wil', WIL);
    const r = await w.app.call('documents.exportDashboard', { projectId: w.project.id, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, 'tdb.pdf') });
    expect(r.format).toBe('pdf');
    const html = printer.calls[printer.calls.length - 1]!.html;
    expect(html).not.toMatch(/DEC-SECRETE|CHG-SECRET/);
    const read = computeCockpit(detail.method.definition, w.individual.items.filter((i) => i.typeKey === 'action'), TODAY);
    expect(html).toContain(`En retard (${read.overdue.length})`);
    expect(html).toContain('Terrasser');
    // Constat écrit au journal de la fiche (demande à la coordination) : le nombre est celui des éléments lus, sans mention.
    expect(html).toContain('Décisions attendues (0)');
  });
});
