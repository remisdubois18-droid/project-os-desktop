/**
 * RES-PERS2 (UC-18, UC-16) contre le vrai serveur — suites de RES-PERS d'après les réponses du propriétaire du 2026-11-18 (D-255) :
 *   2. « ce sont deux personnes différentes » s'enregistre, tait la proposition et les signalements, se lève ; jamais une fusion ;
 *   4. l'export anonymisé ne laisse aucun nom d'un refus en clair ; la table est propre au poste.
 * Dates écrites en dur (semaine du lundi 5 octobre 2026) ; attendus écrits, jamais recalculés par la fonction essayée.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PEOPLE_DISTINCT_MAX } from '../../src/core/people';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
type Distinct = { names: [string, string]; decidedAt: string; decidedBy: string };
type State = { people: { id: string; name: string; aliases: { name: string }[] }[]; distinct?: Distinct[] };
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
const table = (a: BackendApp, name: string) => a.requireSession().db.all<Record<string, unknown>>(`SELECT * FROM ${name}`);
const count = (a: BackendApp, name: string) => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${name}`)!.n;

/* ============================================================================================ 2. Refus mémorisé */
describe('RES-PERS2 — refus mémorisé : « ce sont deux personnes différentes »', () => {
  it('départ : aucun refus ; refuser enregistre la paire (ordre des propositions), qui et quand ; rien au Journal, aucune personne, aucun alias : un refus n’est jamais une fusion', async () => {
    const { a } = await world();
    expect(await a.call('people.list')).toEqual({ people: [], distinct: [] });
    const events = count(a, 'events');
    const state = await mark(a, ' Jean Martin ', 'J. Martin');
    expect(state).toEqual({ people: [], distinct: [{ names: ['J. Martin', 'Jean Martin'], decidedAt: expect.any(String), decidedBy: 'Testeur' }] });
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

  it('le module déclare ses tables propres au poste et aucune méthode captée', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const m = BACKEND_MODULES.find((x) => x.id === 'people')!;
    expect(m.replication).toEqual({ stationTables: ['people', 'people_aliases', 'people_cited', 'people_distinct', 'people_skills'] });
    expect(m.tableScopes).toBeUndefined();
    expect(m.migrations!.map((x) => x.id)).toEqual(['people.0001_init', 'people.0002_distinct', 'people.0003_account_links', 'people.0004_drop_account_links', 'people.0005_me', 'people.0006_drop_account', 'people.0007_team', 'people.0008_came_with', 'people.0009_profiles']);
  });
});
