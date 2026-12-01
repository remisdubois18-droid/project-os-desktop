/**
 * RES-PERS2 (UC-18, UC-16) contre le vrai serveur — suites de RES-PERS d'après les réponses du propriétaire du 2026-11-18 (D-255) :
 *   1. la liste est tenue aussi par les responsables de projet (droits, en équipe), retirer une personne compris (réponse du propriétaire du
 *      2026-11-18, D-256 : « Oui, eux aussi ») ;
 *   2. « ce sont deux personnes différentes » s'enregistre, tait la proposition et les signalements, se lève ; jamais une fusion ;
 *   3. un compte qui ne lit qu'une partie d'un projet voit la charge regroupée par personne, comme un lecteur complet ;
 *   4. l'export anonymisé ne laisse aucun nom d'un refus en clair ; la table est propre au poste.
 * Dates écrites en dur (semaine du lundi 5 octobre 2026) ; attendus écrits, jamais recalculés par la fonction essayée.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildRules } from '../../src/core/access/catalog';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import { PEOPLE_DISTINCT_MAX } from '../../src/core/people';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { RECOVERY_FIELDS } from '../../src/backend/modules/sync/recovery-fields';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
type Distinct = { names: [string, string]; decidedAt: string; decidedBy: string };
type State = { people: { id: string; name: string; accountId: string | null; aliases: { name: string }[] }[]; distinct?: Distinct[] };
/** Appel d'une méthode que le contrat ne déclare pas encore au premier passage (essais rouges d'abord). */
const callAny = (a: BackendApp, method: string, params?: unknown) => (a.call as unknown as (m: string, p?: unknown) => Promise<State>)(method, params);
const mark = (a: BackendApp, x: string, y: string) => callAny(a, 'people.markDistinct', { names: [x, y] });
const unmark = (a: BackendApp, x: string, y: string) => callAny(a, 'people.unmarkDistinct', { names: [x, y] });
const pairs = (s: State) => (s.distinct ?? []).map((d) => d.names);

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: METHOD.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  return { a, alpha, beta, action };
}
async function team() {
  const w = await world();
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  /** Compte nouveau, avec un rôle (copié d'un préréglage, ou fait main) attribué sur une portée ; rend la main au compte créé. */
  const member = async (name: string, role: { fromPreset: string } | { permissions: AccessPermission[] } | null, scope: Scope = WS) => {
    await w.a.call('access.selectAccount', { accountId: admin.id });
    const acc = await w.a.call('access.createAccount', { name });
    if (role) {
      const r = await w.a.call('access.createRole', { name: `Rôle de ${name}`, ...role });
      await w.a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    }
    await w.a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { ...w, admin, member };
}
const table = (a: BackendApp, name: string) => a.requireSession().db.all<Record<string, unknown>>(`SELECT * FROM ${name}`);
const count = (a: BackendApp, name: string) => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${name}`)!.n;

/* ============================================================================================ 1. Droits */
const WRITES = ['people.add', 'people.rename', 'people.setAccount', 'people.remove', 'people.merge', 'people.unmerge', 'people.markDistinct', 'people.unmarkDistinct'];

describe('RES-PERS2 — droits : la liste est tenue aussi par les responsables de projet', () => {
  it('catalogue : les huit écritures, retirer compris, sont des écritures ordinaires de l’espace, accordées sur une portée quelconque ; plus aucune n’est d’administration ; aucune n’est « toujours permise » ni « tout compte »', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    // Toutes les méthodes du module, lues au catalogue (pas seulement la liste écrite ici) : huit écritures et une lecture.
    const all = [...rules.keys()].filter((m) => m.startsWith('people.')).sort();
    expect(all).toEqual([...WRITES, 'people.list'].sort());
    expect(all.filter((m) => rules.get(m)!.nature === 'admin')).toEqual([]);
    expect(all.filter((m) => rules.get(m)!.nature === 'write').sort()).toEqual([...WRITES].sort());
    for (const m of WRITES) {
      expect(rules.get(m), m).toMatchObject({ nature: 'write', group: 'access', anyScope: true, target: { kind: 'workspace' } });
      expect(rules.get(m)!.always, m).toBeUndefined();
      expect(rules.get(m)!.anyAccount, m).toBeUndefined();
    }
    expect(rules.get('people.list')).toMatchObject({ nature: 'read', group: 'access', anyScope: true });
  });

  it('le préréglage « Responsable de projet » n’est pas modifié : toutes les écritures, sans l’administration', () => {
    const preset = ACCESS_PRESETS.find((p) => p.key === 'responsable-projet')!;
    expect(preset.permissions.filter((p) => p.grant.kind === 'nature').map((p) => (p.grant as { nature: string }).nature).sort()).toEqual(['read', 'write']);
    expect(JSON.stringify(preset.permissions)).not.toContain('admin');
  });

  it('un Responsable de projet attribué sur UN projet inscrit, renomme, lie et délie, fusionne (confirmé), défait, refuse, lève un refus et retire une personne', async () => {
    const { a, alpha, admin, member } = await team();
    const zoe = await member('Zoé Chef', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: alpha.id });
    const added = await a.call('people.add', { name: 'Ana Prestataire' });
    const ana = added.people.find((p) => p.name === 'Ana Prestataire')!;
    expect((await a.call('people.rename', { id: ana.id, name: 'Ana Presta' })).people.map((p) => p.name)).toEqual(['Ana Presta']);
    // Lier à un compte du même nom, puis délier.
    const z = (await a.call('people.add', { name: 'Zoé Chef' })).people.find((p) => p.name === 'Zoé Chef')!;
    expect(z.accountId).toBe(zoe.id);
    expect((await a.call('people.setAccount', { id: z.id, accountId: null })).people.find((p) => p.id === z.id)!.accountId).toBeNull();
    // EQUIPE-DROITS 5a (D-274, réponse 10) : Zoé ne se relie pas elle-même ; l'Administrateur le fait, puis rend la main à Zoé.
    await expect(a.call('people.setAccount', { id: z.id, accountId: zoe.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await a.call('access.selectAccount', { accountId: admin.id });
    expect((await a.call('people.setAccount', { id: z.id, accountId: zoe.id })).people.find((p) => p.id === z.id)!.accountId).toBe(zoe.id);
    await a.call('access.selectAccount', { accountId: zoe.id });
    // Fusion : jamais sans confirmation, même avec le droit.
    await expect(a.call('people.merge', { keep: 'Ana Presta', absorb: 'A. Presta' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(count(a, 'people_aliases')).toBe(0);
    const merged = await a.call('people.merge', { keep: 'Ana Presta', absorb: 'A. Presta', confirmed: true });
    expect(merged.people.find((p) => p.id === ana.id)!.aliases).toEqual([{ name: 'A. Presta', confirmedAt: expect.any(String), confirmedBy: 'Zoé Chef' }]);
    expect((await a.call('people.unmerge', { id: ana.id, alias: 'A. Presta' })).people.find((p) => p.id === ana.id)!.aliases).toEqual([]);
    // Refus mémorisé et levée du refus.
    expect(pairs(await mark(a, 'Ana Presta', 'A. Presta'))).toEqual([['A. Presta', 'Ana Presta']]);
    expect(pairs(await unmark(a, 'Ana Presta', 'A. Presta'))).toEqual([]);
    // Retirer une personne (D-256 : « Oui, eux aussi ») : le Responsable d'un seul projet retire, ses autres écritures comprises.
    await a.call('people.merge', { keep: 'Ana Presta', absorb: 'A. Presta', confirmed: true });
    expect({ people: count(a, 'people'), aliases: count(a, 'people_aliases') }).toEqual({ people: 2, aliases: 1 });
    expect((await a.call('people.remove', { id: ana.id })).people.map((p) => p.name)).toEqual(['Zoé Chef']);
    expect({ people: count(a, 'people'), aliases: count(a, 'people_aliases') }).toEqual({ people: 1, aliases: 0 });
    // L'Administrateur garde tout.
    await a.call('access.selectAccount', { accountId: admin.id });
    expect((await a.call('people.remove', { id: z.id })).people).toEqual([]);
  }, 60_000);

  it('Contributeur, Valideur, Observateur (sur l’espace), lecteur d’un projet et compte sans attribution : aucune écriture, rien d’écrit', async () => {
    const { a, alpha, admin, member } = await team();
    const seed = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const jean = seed.people[0]!;
    await mark(a, 'Paul Roux', 'P. Roux');
    const before = { people: table(a, 'people'), aliases: table(a, 'people_aliases'), distinct: table(a, 'people_distinct') };
    const cases: [string, { fromPreset: string } | { permissions: AccessPermission[] } | null, Scope][] = [
      ['Carl Contributeur', { fromPreset: 'contributeur' }, WS],
      ['Val Valideur', { fromPreset: 'valideur' }, WS],
      ['Otto Observateur', { fromPreset: 'observateur' }, WS],
      ['Léo Lecteur', { permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } }] }, { kind: 'project', projectId: alpha.id }],
      ['Sam Sans-Rôle', null, WS],
    ];
    expect(ACCESS_PRESETS.map((p) => p.key)).toEqual(expect.arrayContaining(['contributeur', 'valideur', 'observateur']));
    for (const [name, role, scope] of cases) {
      await member(name, role, scope);
      const refused: [string, unknown][] = [
        ['people.add', { name: 'Autre Personne' }],
        ['people.rename', { id: jean.id, name: 'Jean M.' }],
        ['people.setAccount', { id: jean.id, accountId: null }],
        ['people.merge', { keep: 'Jean Martin', absorb: 'Martin Jean', confirmed: true }],
        ['people.unmerge', { id: jean.id, alias: 'J. Martin' }],
        ['people.markDistinct', { names: ['Jean Martin', 'Jacques Martin'] }],
        ['people.unmarkDistinct', { names: ['Paul Roux', 'P. Roux'] }],
        ['people.remove', { id: jean.id }],
      ];
      for (const [method, params] of refused) await expect(callAny(a, method, params), `${name} : ${method}`).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await a.call('access.selectAccount', { accountId: admin.id });
    expect({ people: table(a, 'people'), aliases: table(a, 'people_aliases'), distinct: table(a, 'people_distinct') }).toEqual(before);
  }, 120_000);

  it('une écriture accordée seulement sous condition (règle) ne tient pas la liste ; un rôle fait main « toutes les écritures » sur un projet la tient', async () => {
    const { a, alpha, member } = await team();
    const seeded = (await a.call('people.add', { name: 'Ana Prestataire' })).people[0]!;
    await member('Rita Règle', {
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: WS },
        { grant: { kind: 'nature', nature: 'write' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
      ],
    });
    await expect(a.call('people.add', { name: 'Autre Personne' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(mark(a, 'Jean Martin', 'J. Martin')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Retirer refusé sous règle, comme les autres écritures : la personne inscrite par l'Administrateur reste.
    await expect(a.call('people.remove', { id: seeded.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(count(a, 'people')).toBe(1);
    await member('Max Main', { permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'project', projectId: alpha.id } }] });
    expect((await a.call('people.add', { name: 'Autre Personne' })).people.map((p) => p.name)).toEqual(['Ana Prestataire', 'Autre Personne']);
    expect((await a.call('people.remove', { id: seeded.id })).people.map((p) => p.name)).toEqual(['Autre Personne']);
  }, 60_000);

  /* Relance 1 — rôles faits main : ce que le guide dit (qui d'autre tient la liste), prouvé rôle par rôle. */
  const READ_WS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };

  it('rôle fait main « Comptes et droits en écriture » (groupe `access`), sur un seul projet : il tient la liste, retirer compris', async () => {
    const { a, alpha, member } = await team();
    await member('Gus Groupe', { permissions: [READ_WS, { grant: { kind: 'group', group: 'access', nature: 'write' }, scope: { kind: 'project', projectId: alpha.id } }] });
    const ana = (await a.call('people.add', { name: 'Ana Prestataire' })).people[0]!;
    expect(pairs(await mark(a, 'Ana Prestataire', 'A. Prestataire'))).toEqual([['A. Prestataire', 'Ana Prestataire']]);
    expect((await a.call('people.remove', { id: ana.id })).people).toEqual([]);
    // Ce groupe en écriture ne donne pas l'administration des comptes.
    await expect(a.call('access.createAccount', { name: 'Intrus' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('rôle fait main « capacité nommée seule » : la capacité nommée est accordée, pas les autres écritures de la liste', async () => {
    const { a, alpha, admin, member } = await team();
    const ana = (await a.call('people.add', { name: 'Ana Prestataire' })).people[0]!;
    await member('Nina Nommée', { permissions: [READ_WS, { grant: { kind: 'capability', method: 'people.remove' }, scope: { kind: 'project', projectId: alpha.id } }] });
    for (const [method, params] of [
      ['people.add', { name: 'Autre Personne' }],
      ['people.rename', { id: ana.id, name: 'Ana P.' }],
      ['people.merge', { keep: 'Ana Prestataire', absorb: 'A. Prestataire', confirmed: true }],
      ['people.markDistinct', { names: ['Ana Prestataire', 'A. Prestataire'] }],
    ] as [string, unknown][]) await expect(callAny(a, method, params), method).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await a.call('people.remove', { id: ana.id })).people).toEqual([]);
    // Et l'inverse : « inscrire » nommée seule n'accorde pas « retirer ».
    await a.call('access.selectAccount', { accountId: admin.id });
    const paul = (await a.call('people.add', { name: 'Paul Roux' })).people[0]!;
    await member('Inès Inscrit', { permissions: [READ_WS, { grant: { kind: 'capability', method: 'people.add' }, scope: WS }] });
    expect((await a.call('people.add', { name: 'Autre Personne' })).people.map((p) => p.name)).toEqual(['Autre Personne', 'Paul Roux']);
    await expect(a.call('people.remove', { id: paul.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('rôle fait main « toutes les écritures » limité à UN objet, ou à UN type d’élément : il tient la liste de tout l’espace, retirer compris (dit au guide)', async () => {
    const { a, alpha, admin, action, member } = await team();
    const item = await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    const ana = (await a.call('people.add', { name: 'Ana Prestataire' })).people[0]!;
    await member('Odile Objet', { permissions: [READ_WS, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId: item.id } }] });
    expect((await a.call('people.add', { name: 'Autre Personne' })).people.map((p) => p.name)).toEqual(['Ana Prestataire', 'Autre Personne']);
    expect((await a.call('people.remove', { id: ana.id })).people.map((p) => p.name)).toEqual(['Autre Personne']);
    await a.call('access.selectAccount', { accountId: admin.id });
    const paul = (await a.call('people.add', { name: 'Paul Roux' })).people.find((p) => p.name === 'Paul Roux')!;
    await member('Théo Type', { permissions: [READ_WS, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } }] });
    expect((await a.call('people.remove', { id: paul.id })).people.map((p) => p.name)).toEqual(['Autre Personne']);
  }, 60_000);
});

/* ============================================================================================ 2. Refus mémorisé */
describe('RES-PERS2 — refus mémorisé : « ce sont deux personnes différentes »', () => {
  it('départ : aucun refus ; refuser enregistre la paire (ordre des propositions), qui et quand ; rien au Journal, aucune personne, aucun alias : un refus n’est jamais une fusion', async () => {
    const { a } = await world();
    expect(await a.call('people.list')).toEqual({ people: [], distinct: [], accountLinks: [] });
    const events = count(a, 'events');
    const state = await mark(a, ' Jean Martin ', 'J. Martin');
    expect(state).toEqual({ people: [], distinct: [{ names: ['J. Martin', 'Jean Martin'], decidedAt: expect.any(String), decidedBy: 'Testeur' }], accountLinks: [] });
    expect(table(a, 'people_distinct')).toEqual([{ name_a: 'J. Martin', name_b: 'Jean Martin', decided_at: state.distinct![0]!.decidedAt, decided_by: 'Testeur' }]);
    expect({ events: count(a, 'events'), people: count(a, 'people'), aliases: count(a, 'people_aliases') }).toEqual({ events, people: 0, aliases: 0 });
    // Redit, dans l'autre sens : rien de nouveau, la date d'origine est gardée.
    expect(await mark(a, 'J. Martin', 'Jean Martin')).toEqual(state);
    expect(count(a, 'people_distinct')).toBe(1);
  });

  it('refus à la frontière et par les règles : paramètres hors contrat, même écriture, écritures non voisines, écritures déjà fusionnées ; rien d’écrit', async () => {
    const { a } = await world();
    for (const bad of [{}, { names: ['Jean Martin'] }, { names: ['Jean Martin', 'J. Martin', 'Jacques Martin'] }, { names: ['Jean Martin', ''] }, { names: ['Jean Martin', 'J. Martin'], confirmed: true }]) {
      await expect(callAny(a, 'people.markDistinct', bad), JSON.stringify(bad)).rejects.toMatchObject({ code: 'VALIDATION' });
      await expect(callAny(a, 'people.unmarkDistinct', bad), JSON.stringify(bad)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(mark(a, 'Jean Martin', 'Jean Martin')).rejects.toMatchObject({ code: 'VALIDATION', message: '« Jean Martin » : c’est la même écriture, il n’y a rien à distinguer.' });
    await expect(mark(a, 'Jean Martin', 'Paul Roux')).rejects.toMatchObject({ code: 'VALIDATION' });
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    await expect(mark(a, 'Jean Martin', 'J. Martin')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« J. Martin » est déjà une autre écriture de « Jean Martin » : pour les distinguer, défaites d’abord cette fusion dans la liste des personnes.',
    });
    expect(count(a, 'people_distinct')).toBe(0);
    await expect(unmark(a, 'Jean Martin', 'Jacques Martin')).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Aucun refus n’est enregistré pour « Jacques Martin » et « Jean Martin ».' });
  });

  it('charge partagée : le signalement « écritures voisines » de la paire refusée se tait, les deux ressources restent distinctes ; lever le refus le rend', async () => {
    const { a, alpha, beta, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(beta.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    const view = async () => {
      const w = await a.call('portfolio.workload', { period: 'week' });
      return { resources: w.groups[0]!.resources.map((r) => [r.resource, r.total]), variants: w.nameWarnings.filter((n) => n.kind === 'variants').map((n) => n.names) };
    };
    const TWO = [['J. Martin', 4], ['Jean Martin', 3]];
    expect(await view()).toEqual({ resources: TWO, variants: [['J. Martin', 'Jean Martin']] });
    await mark(a, 'Jean Martin', 'J. Martin');
    expect(await view()).toEqual({ resources: TWO, variants: [] });
    // La charge du projet, elle, ne change pas (aucun regroupement).
    expect((await a.call('finance.workload', { projectId: beta.id })).resources.map((r) => [r.resource, r.total])).toEqual([['J. Martin', 4]]);
    await unmark(a, 'J. Martin', 'Jean Martin');
    expect(await view()).toEqual({ resources: TWO, variants: [['J. Martin', 'Jean Martin']] });
  });

  it('un refus n’empêche pas une fusion volontaire faite plus tard, confirmée ; le refus n’est pas effacé par la fusion, et se lève encore', async () => {
    const { a, alpha, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(alpha.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    await mark(a, 'Jean Martin', 'J. Martin');
    // Toujours pas sans confirmation.
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await a.call('finance.workload', { projectId: alpha.id })).resources.map((r) => [r.resource, r.total])).toEqual([['J. Martin', 4], ['Jean Martin', 3]]);
    const merged = (await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true })) as State;
    expect(merged.people.map((p) => [p.name, p.aliases.map((x) => x.name)])).toEqual([['Jean Martin', ['J. Martin']]]);
    expect(pairs(merged)).toEqual([['J. Martin', 'Jean Martin']]);
    expect((await a.call('finance.workload', { projectId: alpha.id })).resources.map((r) => [r.resource, r.total])).toEqual([['Jean Martin', 7]]);
    expect(pairs(await unmark(a, 'Jean Martin', 'J. Martin'))).toEqual([]);
    // Lever un refus n'est pas non plus une fusion, ni ne défait celle qui existe.
    expect(count(a, 'people_aliases')).toBe(1);
  });

  it('borne : le refus de trop est refusé à `PEOPLE_DISTINCT_MAX` lignes, accepté une ligne avant ; une redite reste sans effet à la borne', async () => {
    const { a } = await world();
    expect(PEOPLE_DISTINCT_MAX).toBe(2000);
    const db = a.requireSession().db;
    // Lignes posées directement (2 000 appels seraient lents) : paires quelconques, la borne compte les lignes.
    const fill = (from: number, to: number) => {
      for (let i = from; i < to; i += 1) db.run('INSERT INTO people_distinct (name_a, name_b, decided_at, decided_by) VALUES (?, ?, ?, ?)', `Nom ${i}`, `Nom ${i} bis`, '2026-10-05T08:00:00.000Z', 'Testeur');
    };
    fill(0, PEOPLE_DISTINCT_MAX - 1);
    // Une ligne avant la borne : accepté.
    expect((await mark(a, 'Jean Martin', 'J. Martin')).distinct).toHaveLength(PEOPLE_DISTINCT_MAX);
    // À la borne : refusé, rien d'écrit ; la redite d'un refus déjà enregistré reste sans effet (pas une erreur).
    await expect(mark(a, 'Paul Roux', 'P. Roux')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'La liste garde 2000 refus au plus : levez-en un (« Proposer à nouveau ») avant d’en enregistrer un autre.',
    });
    expect(count(a, 'people_distinct')).toBe(PEOPLE_DISTINCT_MAX);
    expect((await mark(a, 'J. Martin', 'Jean Martin')).distinct).toHaveLength(PEOPLE_DISTINCT_MAX);
    // Lever un refus rend la place.
    await unmark(a, 'Jean Martin', 'J. Martin');
    expect(pairs(await mark(a, 'Paul Roux', 'P. Roux'))).toContainEqual(['P. Roux', 'Paul Roux']);
    expect(count(a, 'people_distinct')).toBe(PEOPLE_DISTINCT_MAX);
  }, 120_000);

  it('ordre des paires : une ligne enregistrée dans l’autre ordre (autre règle de tri) est reconnue — redite sans doublon inversé, proposition tue, levée sans NOT_FOUND', async () => {
    const { a, alpha, beta, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(beta.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    // Ligne écrite à l'envers de l'ordre d'aujourd'hui (« J. Martin » avant « Jean Martin »), comme l'aurait fait un autre tri.
    a.requireSession().db.run('INSERT INTO people_distinct (name_a, name_b, decided_at, decided_by) VALUES (?, ?, ?, ?)', 'Jean Martin', 'J. Martin', '2026-10-05T08:00:00.000Z', 'Ancien');
    const stored = [{ name_a: 'Jean Martin', name_b: 'J. Martin', decided_at: '2026-10-05T08:00:00.000Z', decided_by: 'Ancien' }];
    // La proposition reste tue.
    expect((await a.call('portfolio.workload', { period: 'week' })).nameWarnings.filter((n) => n.kind === 'variants')).toEqual([]);
    // Redite, dans les deux sens : aucune ligne nouvelle, date et auteur d'origine gardés.
    expect(pairs(await mark(a, 'J. Martin', 'Jean Martin'))).toEqual([['Jean Martin', 'J. Martin']]);
    expect(pairs(await mark(a, 'Jean Martin', 'J. Martin'))).toEqual([['Jean Martin', 'J. Martin']]);
    expect(table(a, 'people_distinct')).toEqual(stored);
    // Levée, dans le sens d'aujourd'hui : la ligne inversée est retirée, pas de NOT_FOUND.
    expect(pairs(await unmark(a, 'J. Martin', 'Jean Martin'))).toEqual([]);
    expect(count(a, 'people_distinct')).toBe(0);
    await expect(unmark(a, 'J. Martin', 'Jean Martin')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Et dans l'autre sens de l'appel.
    a.requireSession().db.run('INSERT INTO people_distinct (name_a, name_b, decided_at, decided_by) VALUES (?, ?, ?, ?)', 'Jean Martin', 'J. Martin', '2026-10-05T08:00:00.000Z', 'Ancien');
    expect(pairs(await unmark(a, 'Jean Martin', 'J. Martin'))).toEqual([]);
  });

  it('retirer ou renommer une personne ne touche pas les refus (ils valent pour deux noms écrits ainsi)', async () => {
    const { a } = await world();
    const jean = (await a.call('people.add', { name: 'Jean Martin' })).people[0]!;
    await mark(a, 'Jean Martin', 'J. Martin');
    expect(pairs((await a.call('people.rename', { id: jean.id, name: 'Jean-Luc Martin' })) as State)).toEqual([['J. Martin', 'Jean Martin']]);
    expect(pairs((await a.call('people.remove', { id: jean.id })) as State)).toEqual([['J. Martin', 'Jean Martin']]);
  });
});

/* ============================================================================================ 3. Lecture partielle */
describe('RES-PERS2 — lecture partielle : la charge est regroupée par personne, comme pour un lecteur complet', () => {
  /**
   * Alpha : « Jean Martin » 3 j et « J. Martin » 4 j (lues), « Paul Roux » 2 j (cachée). Beta : « J. Martin » 2 j (lue). Capacité de
   * « Jean Martin » : 5 j par semaine (projet et portefeuille). Le lecteur partiel lit trois actions sur quatre.
   */
  async function partial() {
    const t = await team();
    const { a, alpha, beta, action, admin } = t;
    const s1 = await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    const s2 = await action(alpha.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    const hidden = await action(alpha.id, 'Secret', { responsable: 'Paul Roux', charge: 2, echeance: '2026-10-06' });
    const s3 = await action(beta.id, 'Recette', { responsable: 'J. Martin', charge: 2, echeance: '2026-10-06' });
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: 5 });
    await a.call('portfolio.setCapacity', { resource: 'Jean Martin', unit: 'j', period: 'week', capacity: 5 });
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
    const reader = await t.member('Basile Partiel', { permissions: [group('projects'), group('finance'), group('portfolio'), object(s1.id), object(s2.id), object(s3.id)] });
    await expect(a.call('items.get', { id: hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const views = async () => ({ finance: await a.call('finance.workload', { projectId: alpha.id }), shared: await a.call('portfolio.workload', { period: 'week' }) });
    const as = async (accountId: string) => {
      await a.call('access.selectAccount', { accountId });
      return views();
    };
    return { ...t, hidden, reader, as, admin };
  }
  const financeRows = (w: { resources: { resource: string | null; total: number; capacity: number | null; overloadedPeriods: number }[] }) => w.resources.map((r) => [r.resource, r.total, r.capacity, r.overloadedPeriods]);
  const sharedRows = (w: { groups: { resources: { resource: string | null; total: number; capacity: number | null; overloadedPeriods: number }[] }[] }) =>
    w.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total, r.capacity, r.overloadedPeriods]));

  it('sans liste des personnes : résultat inchangé (deux ressources, rien de la ressource cachée)', async () => {
    const s = await partial();
    const seen = await s.as(s.reader.id);
    expect(financeRows(seen.finance)).toEqual([['J. Martin', 4, null, 0], ['Jean Martin', 3, 5, 0]]);
    expect(sharedRows(seen.shared)).toEqual([['J. Martin', 6, null, 0], ['Jean Martin', 3, 5, 0]]);
    expect(JSON.stringify(seen)).not.toContain('Paul Roux');
  }, 60_000);

  it('« J. Martin » fusionnée avec « Jean Martin » : une seule ligne « Jean Martin » (projet et charge partagée), surcharge comprise, sans la ressource cachée', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const s = await partial();
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    await s.a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const full = await s.as(s.admin.id);
    expect(financeRows(full.finance)).toEqual([['Jean Martin', 7, 5, 1], ['Paul Roux', 2, null, 0]]);
    const seen = await s.as(s.reader.id);
    expect(financeRows(seen.finance)).toEqual([['Jean Martin', 7, 5, 1]]);
    expect(sharedRows(seen.shared)).toEqual([['Jean Martin', 9, 5, 1]]);
    expect(seen.finance.alerts.map((x) => x.resource)).toEqual(['Jean Martin']);
    expect(seen.shared.alerts.map((x) => x.resource)).toEqual(['Jean Martin']);
    expect(seen.shared.groups[0]!.resources[0]!.byProject.map((p) => [p.projectName, p.total])).toEqual([['Alpha', 7], ['Beta', 2]]);
    expect(JSON.stringify(seen)).not.toContain('Paul Roux');
    expect(seen.finance.explanations).toContain('Liste des personnes : « J. Martin » est comptée avec « Jean Martin » (fusion confirmée dans la liste des personnes ; les éléments gardent le nom saisi).');
    // Même réponse qu'un lecteur complet sur les mêmes éléments : l'Administrateur, une fois l'élément caché supprimé.
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    await s.a.call('items.delete', { id: s.hidden.id, rev: s.hidden.rev });
    expect(seen).toEqual(await s.as(s.admin.id));
  }, 60_000);

  it('capacité saisie sous l’autre écriture seulement : mêmes lignes et même capacité qu’un lecteur complet ; LIMITE écrite — la phrase « saisie sous son autre écriture » manque au recalcul', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const s = await partial();
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    // La capacité du projet n'existe plus que sous « J. Martin » (celle de « Jean Martin » est effacée), puis les deux écritures sont fusionnées.
    await s.a.call('finance.setCapacity', { projectId: s.alpha.id, resource: 'Jean Martin', capacity: null });
    await s.a.call('finance.setCapacity', { projectId: s.alpha.id, resource: 'J. Martin', capacity: 6 });
    await s.a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const NOTE = 'Liste des personnes : la capacité appliquée à « Jean Martin » est celle saisie sous son autre écriture « J. Martin ».';
    const full = await s.as(s.admin.id);
    expect(financeRows(full.finance)).toEqual([['Jean Martin', 7, 6, 1], ['Paul Roux', 2, null, 0]]);
    expect(full.finance.explanations.join(' ')).toContain(NOTE);
    const seen = await s.as(s.reader.id);
    expect(financeRows(seen.finance)).toEqual([['Jean Martin', 7, 6, 1]]);
    // Limite connue (fiche, point C) : le recalcul relit la capacité dans la réponse déjà regroupée, sous le nom de la personne ; il ne sait plus
    // sous quelle écriture elle est saisie. Si cette phrase apparaît ici un jour, la limite est levée : retirer cette ligne et celle du guide.
    expect(seen.finance.explanations.join(' ')).not.toContain(NOTE);
  }, 60_000);

  it('charge partagée d’un lecteur partiel : le signalement d’une paire refusée se tait aussi', async () => {
    const s = await partial();
    const variants = (w: { nameWarnings: { kind: string; names: string[] }[] }) => w.nameWarnings.filter((n) => n.kind === 'variants').map((n) => n.names);
    expect(variants((await s.as(s.reader.id)).shared)).toEqual([['J. Martin', 'Jean Martin']]);
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    await mark(s.a, 'Jean Martin', 'J. Martin');
    expect(variants((await s.as(s.reader.id)).shared)).toEqual([]);
  }, 60_000);
});

/* ============================================================================================ 4. Données personnelles */
describe('RES-PERS2 — données personnelles : export anonymisé, propre au poste', () => {
  it('aucun nom d’un refus en clair avec `privacy.anonymizeOthers` : ni les deux écritures, ni qui a décidé ; l’espace n’est pas modifié', async () => {
    const { a } = await world();
    await mark(a, 'Ana Prestataire', 'A. Prestataire');
    await mark(a, 'Bruno Lopez', 'bruno lopez');
    // Un refus décidé par une autre personne que celle qui exporte (écrit directement : un seul profil dans cet espace d'essai).
    a.requireSession().db.run("UPDATE people_distinct SET decided_by = 'Zoé Tiers' WHERE name_a = 'A. Prestataire'");
    const dest = join(env!.root, 'export.json');
    const res = await a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = readFileSync(dest, 'utf8');
    for (const clear of ['Ana Prestataire', 'A. Prestataire', 'Prestataire', 'Bruno Lopez', 'bruno lopez', 'Lopez', 'lopez', 'Zoé Tiers']) expect(raw, clear).not.toContain(clear);
    const tables = JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[];
    const distinct = tables.find((t) => t.name === 'people_distinct');
    // La table est dans l'export, pseudonymisée : quatre noms, quatre pseudonymes différents (jamais deux personnes confondues).
    expect(distinct?.rows).toHaveLength(2);
    const names = distinct!.rows.flatMap((r) => [r.name_a, r.name_b]) as string[];
    for (const n of names) expect(n).toMatch(/^Personne \d+$/);
    expect(new Set(names).size).toBe(4);
    expect(distinct!.rows.map((r) => r.decided_by).sort()).toEqual(['Testeur', expect.stringMatching(/^Personne \d+$/)].sort());
    expect(pairs(await a.call('people.list'))).toEqual([['A. Prestataire', 'Ana Prestataire'], ['bruno lopez', 'Bruno Lopez']]);
  }, 60_000);

  it('variante de casse du nom d’un compte dans un refus (« sophie roy » et le compte « Sophie Roy ») : aucune des deux en clair dans l’export d’un autre compte, deux pseudonymes', async () => {
    const { a, admin, member } = await team();
    await member('Sophie Roy', null);
    await a.call('access.selectAccount', { accountId: admin.id });
    expect(pairs(await mark(a, 'Sophie Roy', 'sophie roy'))).toEqual([['sophie roy', 'Sophie Roy']]);
    const dest = join(env!.root, 'export-casse.json');
    const res = await a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = readFileSync(dest, 'utf8');
    for (const clear of ['sophie roy', 'Sophie Roy']) expect(raw, clear).not.toContain(clear);
    const row = (JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[]).find((t) => t.name === 'people_distinct')!.rows[0]!;
    expect(row.name_a).toMatch(/^Personne \d+$/);
    expect(row.name_b).toMatch(/^Personne \d+$/);
    // Deux personnes dites différentes ne reçoivent pas le même pseudonyme ; qui a décidé (le compte qui exporte) reste lisible.
    expect(row.name_a).not.toBe(row.name_b);
    expect(row.decided_by).toBe('Marc Petit');
  }, 60_000);

  it('le module déclare ses trois tables propres au poste et aucune méthode captée ; les deux méthodes nouvelles sont à l’inventaire des écritures du poste', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const m = BACKEND_MODULES.find((x) => x.id === 'people')!;
    expect(m.replication).toEqual({ stationTables: ['people', 'people_aliases', 'people_distinct', 'people_account_links'], uncapturedMethods: ['people.*'] });
    expect(m.tableScopes).toBeUndefined();
    expect(m.migrations!.map((x) => x.id)).toEqual(['people.0001_init', 'people.0002_distinct', 'people.0003_account_links']);
    const fields = RECOVERY_FIELDS as Record<string, unknown>;
    expect(fields['people.markDistinct']).toEqual(fields['people.unmarkDistinct']);
    expect(JSON.stringify(fields['people.markDistinct'])).toContain('people_distinct');
  });
});
