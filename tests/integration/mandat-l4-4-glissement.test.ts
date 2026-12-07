/**
 * Mandat D-288, tranche l4-4 (situation 10 ; S10-b en partie, S10-a) contre le vrai serveur — simuler un glissement entre projets, en lecture seule.
 *
 * Le vrai code de l'écran (`slip-load.ts` : lectures de l'écran `screenSlipReads`, droits lus sans trace par `callIfAllowed`, jours lus comme le
 * Gantt par `loadTeamCalendar` et `loadDueDays`) est branché sur l'application par un pont d'essai (`window.projectOs`), comme
 * `changements-report-planning.test.ts`. Jour du serveur fixé au mercredi 9 décembre 2026 (horloge simulée, `Date` seulement).
 *
 * Situation 10 (données fictives) : « Réseau » tire la « Fibre » (14 au 18 décembre, Marc, 5 j) ; à « École Ferry », les « Baies » (21 au 23, Claire,
 * 3 j), la « Recette des baies » (24, Claire, 1 j), la réunion « Point d'étape » (jalon, 28) et un « Relevé des locaux » terminé ; à « École
 * Jaurès », le « Câblage » (11 au 15 janvier 2027, Claire), avec de la marge. La Fibre glisse de 3 jours de travail.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { SlipResult } from '../../src/core/portfolio/dependency-slip';
import { SLIP_UNREAD } from '../../src/core/portfolio/dependency-slip';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { load: '../../src/renderer/features/portfolio/slip-load', client: '../../src/renderer/api/client' };
type Reads = Record<'project' | 'items' | 'links' | 'team' | 'people' | 'workload', (...a: never[]) => Promise<unknown>>;
type Outcome = { kind: 'failed' } | { kind: 'ok'; result: SlipResult; load: { resource: string; text: string }[] | null; projectsRead: number };
let screenSlipReads: (today: string) => Reads;
let loadDependencySlip: (reads: Reads, a: { projectId: string; itemId: string; workdays: number }) => Promise<Outcome>;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  ({ screenSlipReads, loadDependencySlip } = (await import(RUNTIME.load)) as never);
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as never);
});

const T0 = new Date(2026, 11, 9, 10, 0, 0);
const TODAY = '2026-12-09';
let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  current = null;
  env?.cleanup();
  env = undefined;
  vi.useRealTimers();
});

const db = (a: BackendApp) => a.requireSession().db;
const events = (a: BackendApp) => db(a).get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
const denials = (a: BackendApp) => db(a).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
/** Empreinte des données des projets : éléments (valeurs, révisions), liens, capacités. */
const fingerprint = (a: BackendApp) =>
  JSON.stringify([
    db(a).all('SELECT id, fields, state, rev, updated_at, deleted_at FROM items ORDER BY id'),
    db(a).all('SELECT id, from_id, to_id, kind FROM links ORDER BY id'),
    db(a).all('SELECT * FROM portfolio_capacities ORDER BY resource'),
  ]);

async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  current = a;
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const create = (name: string) => a.call('projects.create', { name, methodKey: method.key, fields: {} });
  const reseau = await create('Réseau');
  const ferry = await create('École Ferry');
  const jaures = await create('École Jaurès');
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const fibre = await action(reseau.id, 'Fibre', { responsable: 'Marc', charge: 5, debut: '2026-12-14', echeance: '2026-12-18' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 3, debut: '2026-12-21', echeance: '2026-12-23' });
  const recette = await action(ferry.id, 'Recette des baies', { responsable: 'Claire', charge: 1, debut: '2026-12-24', echeance: '2026-12-24' });
  const point = await a.call('items.create', { projectId: ferry.id, typeKey: 'reunion', title: 'Point d’étape', fields: { date_reunion: '2026-12-28' } });
  const releve0 = await action(ferry.id, 'Relevé des locaux', { debut: '2026-12-16', echeance: '2026-12-16' });
  const releve = await a.call('items.transition', { id: releve0.id, rev: releve0.rev, to: 'terminee' });
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 3, debut: '2027-01-11', echeance: '2027-01-15' });
  const dep = (projectId: string, fromId: string, toId: string) => a.call('links.create', { projectId, fromId, toId, kind: 'depends_on' });
  await dep(ferry.id, baies.id, fibre.id);
  await dep(ferry.id, recette.id, baies.id);
  await dep(ferry.id, point.id, recette.id);
  await dep(ferry.id, releve.id, fibre.id);
  await dep(jaures.id, cablage.id, fibre.id);
  return { a, reseau, ferry, jaures, fibre, baies, recette, point, releve, cablage };
}
type Seed = Awaited<ReturnType<typeof seeded>>;

const simulate = async (s: Seed, reads: Reads = screenSlipReads(TODAY), workdays = 3) => loadDependencySlip(reads, { projectId: s.reseau.id, itemId: s.fibre.id, workdays });
const okOf = (o: Outcome) => {
  if (o.kind !== 'ok' || o.result.status !== 'ok') throw new Error(`simulation attendue : ${JSON.stringify(o)}`);
  return { ...o, result: o.result };
};
const moves = (r: Extract<SlipResult, { status: 'ok' }>, name: string) => r.projects.find((p) => p.projectName === name)?.moves.map((m) => [m.title, m.role, m.days, m.after.start, m.after.end]) ?? [];

describe('mandat-l4-4 — glissement simulé sur le serveur, en lecture seule', () => {
  it('situation 10 : avals de Ferry repoussés, jalon, Relevé terminé gardé, Jaurès non déplacé ; sources ; charge portée ; aucune écriture, aucun événement', async () => {
    const s = await seeded();
    const print = fingerprint(s.a);
    const before = events(s.a);
    const o = okOf(await simulate(s));
    const r = o.result;
    expect(o.projectsRead).toBe(3);
    expect(moves(r, 'Réseau')).toEqual([['Fibre', 'start', 3, '2026-12-17', '2026-12-23']]);
    expect(moves(r, 'École Ferry')).toEqual([
      ['Baies', 'follower', 3, '2026-12-24', '2026-12-29'],
      ['Recette des baies', 'follower', 3, '2026-12-30', '2026-12-30'],
      ['Point d’étape', 'milestone', 2, '2026-12-30', '2026-12-30'],
    ]);
    const ferry = r.projects.find((p) => p.projectName === 'École Ferry')!;
    expect(ferry.kept.map((k) => [k.title, k.text])).toEqual([['Relevé des locaux', 'terminé : non déplacé (ses dates réelles comptent), à vérifier']]);
    expect(ferry.endText).toBe('fin du projet : 28/12/2026 → 30/12/2026');
    expect(r.projects.map((p) => p.projectName)).toEqual(['Réseau', 'École Ferry']);
    // Compte qui lit tout (« workcal.people ») : aucune mention de repli sur les jours de l'équipe.
    expect(r.start.mention).toBeNull();
    expect(r.notes.filter((n) => n.includes('non lus'))).toEqual([]);
    expect(r.links.find((l) => l.succ?.title === 'Câblage')).toMatchObject({ outcome: 'margin', crossProject: true });
    // S10-a : la source de chaque lien (projet qui le tient, date, auteur, type).
    expect(r.links.find((l) => l.succ?.title === 'Baies')!.source).toMatch(/^lien posé dans le projet École Ferry le \d\d\/\d\d\/\d{4}( par .+)? \(fin → début, 0 j\)$/);
    // Charge portée aujourd'hui par les éléments déplacés (charge partagée, sans scénario).
    expect(o.load!.map((c) => c.text)).toEqual(['Claire : 4 j portés par les éléments déplacés', 'Marc : 5 j portés par les éléments déplacés']);
    // Rien n'est écrit : éléments, liens, capacités identiques, aucun événement au Journal.
    expect(fingerprint(s.a)).toBe(print);
    expect(events(s.a)).toBe(before);
    expect((await s.a.call('items.get', { id: s.baies.id })).fields).toMatchObject({ debut: '2026-12-21', echeance: '2026-12-23' });
  }, 60_000);

  it('jours propres d’une personne, lus par le vrai `loadDueDays` : Claire travaille du lundi au mercredi, les Baies repartent le lundi 28/12 ; aucune mention de repli', async () => {
    const s = await seeded();
    const monToWed = { weeks: [[1, 2, 3].map((day) => ({ day, part: 'day' as const }))], anchor: null };
    await s.a.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [{ from: '2026-01-05', rhythm: monToWed }], off: [], worked: [] });
    const print = fingerprint(s.a);
    const before = events(s.a);
    const r = okOf(await simulate(s)).result;
    // La Fibre (Marc, jours de l'équipe) finit le mercredi 23/12 ; jeudi 24 : Claire ne travaille pas ; vendredi 25 : férié.
    expect(moves(r, 'Réseau')).toEqual([['Fibre', 'start', 3, '2026-12-17', '2026-12-23']]);
    const baies = r.projects.find((p) => p.projectName === 'École Ferry')!.moves.find((m) => m.title === 'Baies')!;
    expect([baies.after.start, baies.after.end]).toEqual(['2026-12-28', '2026-12-30']);
    expect(baies.mention).toBeNull();
    expect(r.start.mention).toBeNull();
    expect(r.notes.filter((n) => n.includes('non lus'))).toEqual([]);
    expect(fingerprint(s.a)).toBe(print);
    expect(events(s.a)).toBe(before);
  }, 60_000);

  it('panne : aval supprimé entre-temps (dit « supprimé », la chaîne s’arrête) ; projet lié en échec (compté, jamais nommé) ; projet de départ en échec', async () => {
    const s = await seeded();
    const rev = (await s.a.call('items.get', { id: s.baies.id })).rev;
    await s.a.call('items.delete', { id: s.baies.id, rev });
    const print = fingerprint(s.a);
    const r = okOf(await simulate(s)).result;
    const ferry = r.projects.find((p) => p.projectName === 'École Ferry')!;
    expect(ferry.kept.find((k) => k.title === 'Baies')!.text).toBe('supprimé : le lien vise un élément qui n’existe plus, à vérifier');
    expect(ferry.moves).toEqual([]);
    // Lecture de « École Jaurès » en échec : comptée, jamais nommée.
    const reads = screenSlipReads(TODAY);
    const failing = { ...reads, items: async (id: string) => (id === s.jaures.id ? Promise.reject(new Error('disque illisible')) : reads.items(id as never)) } as Reads;
    const f = okOf(await simulate(s, failing)).result;
    expect(f.notes).toContain('Un projet lié n’a pas pu être lu : ses éléments ne sont pas simulés, à vérifier.');
    expect(JSON.stringify(f)).not.toContain('Jaurès');
    expect(JSON.stringify(f)).not.toContain('Câblage');
    expect(f.links.find((l) => l.succ === null)).toMatchObject({ outcome: 'unread', text: SLIP_UNREAD });
    // Projet de départ en échec : rien n'est simulé.
    const broken = { ...reads, project: async () => Promise.reject(new Error('base verrouillée')) } as Reads;
    expect(await simulate(s, broken)).toEqual({ kind: 'failed' });
    expect(fingerprint(s.a)).toBe(print);
  }, 60_000);
});

const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });

describe('mandat-l4-4 — accès limité (équipe simulée) : rien de ce que le compte ne lit n’est nommé, rien n’est écrit', () => {
  async function member(a: BackendApp, name: string, permissions: AccessPermission[]) {
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    resetExpectedAccount();
    return acc;
  }

  it('compte A sans « École Jaurès » : Ferry simulé, le lien vers Jaurès dit « non consultable ici, à vérifier » ; ni titre, ni date, ni nom de Jaurès ; aucun refus inscrit', async () => {
    const s = await seeded();
    await member(s.a, 'Alice Partielle', [group('portfolio'), group('finance'), readProject(s.reseau.id), readProject(s.ferry.id)]);
    const print = fingerprint(s.a);
    const before = denials(s.a);
    const o = okOf(await simulate(s));
    const r = o.result;
    expect(moves(r, 'École Ferry').map((m) => m[0])).toEqual(['Baies', 'Recette des baies', 'Point d’étape']);
    const unread = r.links.filter((l) => l.outcome === 'unread');
    expect(unread).toHaveLength(1);
    expect(unread[0]).toMatchObject({ succ: null, text: SLIP_UNREAD });
    const text = JSON.stringify(o);
    for (const hidden of ['Jaurès', 'Câblage', s.cablage.id, s.jaures.id, '2027-01-11', '15/01/2027']) expect(text, hidden).not.toContain(hidden);
    expect(fingerprint(s.a)).toBe(print);
    expect(denials(s.a)).toBe(before);
  }, 60_000);

  it('compte B qui ne lit que les « Baies » de Ferry : Baies repoussées ; Recette, Point d’étape, Relevé et Câblage jamais nommés ; jours de l’équipe avec la mention (pas de « workcal.people »)', async () => {
    const s = await seeded();
    const ferry = { kind: 'project' as const, projectId: s.ferry.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: ferry });
    await member(s.a, 'Basile Partiel', [group('projects'), group('portfolio'), group('finance'), readProject(s.reseau.id), cap('items.list'), cap('links.list'), object(s.baies.id)]);
    const print = fingerprint(s.a);
    const before = denials(s.a);
    const o = okOf(await simulate(s));
    const r = o.result;
    expect(moves(r, 'École Ferry')).toEqual([['Baies', 'follower', 3, '2026-12-24', '2026-12-29']]);
    // Fin de Ferry : sur ses seuls éléments lus (les Baies).
    expect(r.projects.find((p) => p.projectName === 'École Ferry')!.endText).toBe('fin du projet : 23/12/2026 → 29/12/2026');
    const text = JSON.stringify(o);
    for (const hidden of ['Recette', 'Point d’étape', 'Relevé', 'Câblage', 'Jaurès', s.recette.id, s.point.id, s.releve.id, s.cablage.id, '2026-12-28', '2026-12-16', '2027-01-11']) expect(text, hidden).not.toContain(hidden);
    expect(r.links.filter((l) => l.outcome === 'unread').map((l) => [l.pred.title, l.succ, l.text])).toEqual([
      ['Fibre', null, SLIP_UNREAD],
      ['Fibre', null, SLIP_UNREAD],
    ]);
    // Sans « workcal.people » : jours de l'équipe, avec la mention de la ligne (comme le Gantt).
    expect(r.start.mention).toBe('lundi à vendredi hors fériés, jours de départ : jours de Marc non lus');
    expect(r.notes).toContain('lundi à vendredi hors fériés, jours de départ : jours de Claire non lus');
    // Charge portée : seulement ce que le compte lit (les Baies, 3 j de Claire, et la Fibre).
    expect(o.load!.map((c) => c.text)).toEqual(['Claire : 3 j portés par les éléments déplacés', 'Marc : 5 j portés par les éléments déplacés']);
    expect(fingerprint(s.a)).toBe(print);
    expect(denials(s.a)).toBe(before);
  }, 60_000);

  it('compte qui ne lit les éléments de Ferry que « selon l’élément » : la liste n’est pas demandée (aucun refus inscrit), rien de Ferry n’est nommé', async () => {
    const s = await seeded();
    await member(s.a, 'Bérénice Partielle', [group('projects'), group('portfolio'), group('finance'), readProject(s.reseau.id), object(s.baies.id)]);
    const before = denials(s.a);
    const r = okOf(await simulate(s)).result;
    expect(r.projects.map((p) => p.projectName)).toEqual(['Réseau']);
    expect(r.links.every((l) => l.outcome === 'unread' && l.succ === null)).toBe(true);
    for (const hidden of ['Baies', 'Recette', 'Relevé', 'Câblage']) expect(JSON.stringify(r), hidden).not.toContain(hidden);
    expect(denials(s.a)).toBe(before);
  }, 60_000);
});
