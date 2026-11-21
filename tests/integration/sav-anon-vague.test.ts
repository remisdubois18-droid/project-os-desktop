/**
 * Chantier SAV-ANON-COURRIELS, intégration D-260 — demandes des chantiers des vagues D-258 et D-259 versées à l'export
 * (`backup/export.ts`) et à l'export anonymisé (`backup/anonymize.ts`), prouvées sur le **fichier entier**, par l'API réelle :
 * - SONDAGES D1, D2, D11 : bulletins d'un sondage anonyme encore ouvert dans aucun export (la sauvegarde complète les garde) ;
 *   nom d'un répondant d'un sondage nominatif remplacé, lié au compte du répondant ;
 * - BAO-5 D1 : aucun montant de taux, aucune empreinte de nom ; la personne d'un taux ou d'une affectation ne se relie qu'à
 *   un pseudonyme ;
 * - BAO-4 D1 : lignes de temps des autres personnes gardées, sous le pseudonyme de la personne ;
 * - BAO-4 D12, BAO-5 D8 : paramètres des opérations du journal local du poste (`sync_ops`) restées sur ce poste ;
 * - BAO-7 D2, BAO-21 D1 : note de météo d'un rapport, « @Nom » d'un commentaire (texte libre : noms connus remplacés).
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { WITHHELD_SYNC_STATES } from '../../src/backend/modules/backup/anonymize';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import { fromTemplate } from '../../src/core/surveys';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { PSEUDONYM } from './sav-anon-commun';

const MON = '2026-11-16';
const REPERE = 'REPERE-BULLETIN-5c1e77a0';
const RATE = 457.25;
const QUESTIONNAIRE = fromTemplate('satisfaction');
const BALLOT_TABLES = ['survey_ballot_answers', 'survey_ballot_counts'];

interface Dump {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}
interface Doc {
  anonymized?: boolean;
  tables: Dump[];
  events: { entityKind: string; entityId: string; action: string; actorName: string | null; data: Record<string, unknown> | null }[];
}
interface Read {
  raw: string;
  doc: Doc;
  table(name: string): Dump;
}

function exporterOf(env: TestEnv, app: BackendApp) {
  let n = 0;
  return async (anonymize: boolean): Promise<Read> => {
    const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}-${(n += 1)}.json`);
    await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
    const raw = readFileSync(dest, 'utf8');
    const doc = JSON.parse(raw) as Doc;
    return {
      raw,
      doc,
      table: (name) => {
        const t = doc.tables.find((x) => x.name === name);
        if (!t) throw new Error(`table absente de l’export : ${name}`);
        return t;
      },
    };
  };
}

const present = (text: string, values: readonly string[]): string[] => values.filter((v) => text.includes(v));

describe('espace d’équipe (un poste) : sondages, ressources, temps passés, rapport, commentaire', () => {
  let env: TestEnv;
  let a: BackendApp;
  let clear: Read;
  let anon: Read;
  const ids: Record<'marc' | 'paul' | 'claire', string> = { marc: '', paul: '', claire: '' };
  const person: Record<string, string> = {};
  let alpha = '';
  let nameKeys: string[] = [];

  beforeAll(async () => {
    env = testEnv();
    a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire Vasseur', charge: 10 } });
    ids.marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!.id;
    const account = async (name: string, preset: string) => {
      const acc = await a.call('access.createAccount', { name });
      const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...ACCESS_PRESETS.find((p) => p.key === preset)!.permissions] });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      return acc.id;
    };
    ids.paul = await account('Paul Garnier', 'responsable-projet');
    ids.claire = await account('Claire Vasseur', 'contributeur');
    let people = (await a.call('people.list')).people;
    for (const name of ['Marc', 'Paul Garnier', 'Claire Vasseur', 'Hugo Lambert', 'Marie Durand']) people = (await a.call('people.add', { name })).people;
    for (const p of people) person[p.name] = p.id;
    const as = (accountId: string) => a.call('access.selectAccount', { accountId });

    // BAO-5 : un taux et une affectation, saisis par l'administrateur.
    await a.call('resources.setRate', { personId: person['Marie Durand']!, amount: RATE, currency: '€', unit: 'j' });
    await a.call('resources.assign', { projectId: alpha, itemId: a1.id, parts: [{ personId: person['Marie Durand']!, percent: 60 }, { personId: person['Hugo Lambert']!, percent: 40 }] });
    nameKeys = a.requireSession().db.all<{ name_key: string }>('SELECT name_key FROM resources_known_people').map((r) => r.name_key);

    // BAO-4 : Paul saisit ses temps et ceux de Hugo (personne sans compte) ; Claire saisit les siens.
    await as(ids.paul);
    await a.call('timesheets.set', { projectId: alpha, entries: [{ itemId: a1.id, day: MON, quantity: 3 }] });
    await a.call('timesheets.setFor', { projectId: alpha, personId: person['Hugo Lambert']!, entries: [{ itemId: a1.id, day: MON, quantity: 2 }] });
    await a.call('timesheets.setRemaining', { projectId: alpha, itemId: a1.id, remaining: 3 });
    await as(ids.claire);
    await a.call('timesheets.set', { projectId: alpha, entries: [{ itemId: a1.id, day: MON, quantity: 1 }] });
    // BAO-21 : « @Nom » dans un commentaire — une personne connue de l'espace, une personne inconnue de l'espace.
    await a.call('comment.add', { itemId: a1.id, text: '@Hugo Lambert peux-tu relire ? Copie à @Octave Inconnu.' });

    // SONDAGES : un sondage nominatif (deux réponses) et un sondage anonyme encore ouvert (cinq bulletins).
    await as(ids.marc);
    const named = await a.call('survey.create', { projectId: alpha, mode: 'named', questionnaire: QUESTIONNAIRE });
    const namedOpen = await a.call('survey.open', { id: named.id, rev: named.rev, station: named.station });
    await a.call('survey.answer', { surveyId: namedOpen.id, respondentName: 'Ana Petitjean', answers: { note: 4, duree: true, commentaire: 'Bien menée' } });
    await a.call('survey.answer', { surveyId: namedOpen.id, respondentName: 'Claire V.', respondentAccountId: ids.claire, answers: { note: 5, duree: true } });
    // Réponse saisie par l'exportateur pour une autre personne, sous son propre compte : le nom saisi ne doit pas rester.
    await a.call('survey.answer', { surveyId: namedOpen.id, respondentName: 'Bruno Tessier', respondentAccountId: ids.marc, answers: { note: 2, duree: false } });
    const anonymous = await a.call('survey.create', { projectId: alpha, mode: 'anonymous', questionnaire: QUESTIONNAIRE });
    const anonymousOpen = await a.call('survey.open', { id: anonymous.id, rev: anonymous.rev, station: anonymous.station });
    for (let i = 0; i < 5; i++) await a.call('survey.castBallot', { id: anonymousOpen.id, answers: { note: 4, duree: true, commentaire: i === 2 ? REPERE : `Avis ${i}` } });

    // BAO-7 : un point d'avancement dont la note de météo cite une personne.
    await a.call('report.create', { projectId: alpha, reportDate: MON, weather: 'watch', weatherNote: 'Retard signalé par Hugo Lambert.' });

    const exported = exporterOf(env, a);
    clear = await exported(false);
    anon = await exported(true);
  }, 240_000);
  afterAll(() => env?.cleanup());

  it('témoin : l’export complet porte les noms, le montant du taux et l’empreinte des noms', () => {
    expect(clear.doc.anonymized).toBeUndefined();
    expect(anon.doc.anonymized).toBe(true);
    expect(present(clear.raw, ['Paul Garnier', 'Claire Vasseur', 'Hugo Lambert', 'Marie Durand', 'Ana Petitjean', 'Claire V.', 'Bruno Tessier', String(RATE), ids.paul, ids.claire])).toHaveLength(10);
    expect(nameKeys.length).toBeGreaterThan(0);
    expect(present(clear.raw, nameKeys)).toEqual(nameKeys);
  });

  it('SONDAGES D2 — bulletins d’un sondage anonyme encore ouvert : dans aucun export, complet ou anonymisé ; la base du poste les garde', () => {
    // Témoin : les bulletins existent, et le repère n'est écrit que dans leur table.
    const db = a.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_ballot_answers')!.n).toBeGreaterThanOrEqual(5);
    expect(db.get<{ count: number }>('SELECT count FROM survey_ballot_counts')!.count).toBe(5);
    expect(db.all<{ value: string }>('SELECT value FROM survey_ballot_answers').some((r) => r.value.includes(REPERE))).toBe(true);
    for (const [name, read] of [['complet', clear], ['anonymisé', anon]] as const) {
      expect(read.doc.tables.map((t) => t.name).filter((t) => BALLOT_TABLES.includes(t)), name).toEqual([]);
      expect(present(read.raw, [...BALLOT_TABLES, REPERE, 'Avis 0', 'Avis 4']), name).toEqual([]);
      // Le sondage lui-même reste dans l'export (définition, état ouvert), sans résultat.
      expect(read.table('survey_defs').rows.filter((r) => r.mode === 'anonymous').map((r) => [r.state, r.results]), name).toEqual([['open', null]]);
    }
  });

  it('réponse du propriétaire (D-260, « Garder et prévenir ») : la sauvegarde complète, restaurée, rend les bulletins du sondage ouvert', async () => {
    const ballots = (x: BackendApp) => x.requireSession().db.all<{ survey_id: string; question: string; value: string }>('SELECT survey_id, question, value FROM survey_ballot_answers ORDER BY id');
    const before = ballots(a);
    const archive = join(env.root, 'sauvegarde.posbackup');
    await a.call('backup.create', { destination: archive, password: 'mot-de-passe-d-essai-vague' });
    const copy = join(env.root, 'restaure');
    await a.call('backup.restore', { path: archive, directory: copy, password: 'mot-de-passe-d-essai-vague' });
    const b = env.makeApp({ settingsDir: join(env.root, 'reglages-restaure') });
    try {
      await b.call('workspace.open', { directory: copy });
      expect(ballots(b)).toEqual(before);
      expect(b.requireSession().db.get<{ count: number }>('SELECT count FROM survey_ballot_counts')!.count).toBe(5);
    } finally {
      b.dispose();
    }
  }, 120_000);

  it('SONDAGES D1 — sondage nominatif : le nom du répondant est remplacé ; lié à son compte, sauf si ce compte est celui de l’exportateur', () => {
    const rows = anon.table('survey_responses').rows;
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.respondent_name).toMatch(PSEUDONYM);
    expect(present(anon.raw, ['Ana Petitjean', 'Petitjean', 'Claire V.', 'Bruno Tessier', 'Tessier'])).toEqual([]);
    const claire = rows.find((r) => r.respondent_account_id !== null && r.respondent_account_id !== ids.marc)!;
    // Même pseudonyme pour le compte de Claire, son nom de compte et le nom saisi dans le sondage.
    expect(claire.respondent_account_id).toBe(claire.respondent_name);
    expect(anon.table('access_accounts').rows.map((r) => r.name)).toContain(claire.respondent_name);
    // L'exportateur garde son identifiant et son nom ; le nom saisi sous son compte pour une autre personne a un pseudonyme à lui.
    const own = rows.find((r) => r.respondent_account_id === ids.marc)!;
    expect(own.respondent_name).toMatch(PSEUDONYM);
    expect(new Set(rows.map((r) => r.respondent_name)).size).toBe(3);
    // Les réponses restent (texte libre).
    expect(anon.raw).toContain('Bien menée');
  });

  it('BAO-5 D1 — aucun montant de taux, aucune empreinte de nom ; la personne ne se relie qu’à un pseudonyme', () => {
    expect(present(anon.raw, [String(RATE), '457,25', ...nameKeys])).toEqual([]);
    const rates = anon.table('resources_rates').rows;
    expect(rates).toEqual([expect.objectContaining({ person_id: person['Marie Durand'], amount: null, currency: '€', unit: 'j', updated_by: 'Marc' })]);
    const known = anon.table('resources_known_people').rows;
    expect(known.length).toBe(nameKeys.length);
    for (const k of known) expect(k.name_key).toBeNull();
    // Chaque `person_id` (taux, affectations, personnes connues) désigne une ligne de la liste des personnes au nom remplacé.
    const people = new Map(anon.table('people').rows.map((r) => [r.id, r.name]));
    const referenced = [...rates, ...known, ...anon.table('resources_assignments').rows].map((r) => r.person_id);
    expect(referenced.length).toBeGreaterThanOrEqual(4);
    for (const id of referenced) expect(people.get(id), String(id)).toMatch(PSEUDONYM);
    expect(anon.table('resources_assignments').rows.map((r) => r.percent).sort()).toEqual([40, 60]);
    // Événements du module : le nom de la personne (`person`, résumé, parts) est remplacé.
    const events = anon.doc.events.filter((e) => e.entityKind === 'resource_rate' || e.entityKind === 'resource_assignment');
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(present(JSON.stringify(events), ['Marie', 'Durand', 'Hugo', 'Lambert'])).toEqual([]);
    expect(events.find((e) => e.entityKind === 'resource_rate')!.data).toMatchObject({ person: expect.stringMatching(PSEUDONYM), summary: expect.stringMatching(/^Taux de Personne \d+ saisi$/) });
  });

  it('BAO-4 D1 — lignes de temps des autres personnes : gardées, sous le pseudonyme de la personne ; rien ne relie au vrai nom', () => {
    const entries = anon.table('timesheets_entries').rows;
    expect(entries.map((r) => r.quantity).sort()).toEqual([1, 2, 3]);
    expect(anon.table('timesheets_remaining').rows).toEqual([expect.objectContaining({ remaining: 3 })]);
    // Aucun nom, aucun identifiant de compte d'origine, dans le fichier entier (Marc, l'exportateur, garde les siens ; « Durand »
    // seul n'est pas cherché : une méthode fournie cite « Fournitures Durand » en exemple).
    expect(present(anon.raw, ['Paul', 'Garnier', 'Claire', 'Vasseur', 'Hugo', 'Lambert', 'Marie Durand', ids.paul, ids.claire])).toEqual([]);
    expect(anon.raw).toContain(ids.marc);
    // La personne d'une ligne de temps est une ligne de la liste des personnes : son nom est un pseudonyme, son compte aussi.
    const people = new Map(anon.table('people').rows.map((r) => [r.id, r]));
    const names = entries.map((r) => people.get(r.person_id)?.name);
    for (const n of names) expect(n).toMatch(PSEUDONYM);
    expect(new Set(names).size).toBe(3);
    for (const p of people.values()) if (p.account_id !== null && p.account_id !== ids.marc) expect(p.account_id).toMatch(PSEUDONYM);
    // Paul : même pseudonyme pour la personne de sa ligne de temps, son compte et « qui a saisi ».
    const paul = entries.find((r) => r.quantity === 3)!;
    expect(people.get(paul.person_id)!.name).toBe(paul.updated_by);
    expect(people.get(paul.person_id)!.account_id).toBe(paul.updated_by);
    // Événements : `entityId` « projet:personne » ne porte que l'identifiant de la liste (jamais un compte ni un nom), et le résumé un pseudonyme.
    const events = anon.doc.events.filter((e) => e.entityKind === 'timesheet');
    expect(events.length).toBeGreaterThanOrEqual(3);
    for (const e of events) {
      const [projectId, personId, ...rest] = e.entityId.split(':');
      expect(rest).toEqual([]);
      expect(projectId).toBe(alpha);
      expect(people.get(personId)?.name, e.entityId).toMatch(PSEUDONYM);
    }
    expect(events.map((e) => String(e.data?.summary)).some((x) => /^Temps passés de Personne \d+ saisis$/.test(x))).toBe(true);
  });

  it('BAO-7 D2 et BAO-21 D1 — textes libres : un nom connu de l’espace est remplacé (note de météo, « @Nom ») ; un nom inconnu reste (limite)', () => {
    expect(anon.table('progress_reports').rows.map((r) => r.weather_note)).toEqual([expect.stringMatching(/^Retard signalé par Personne \d+\.$/)]);
    const comments = anon.table('card_comments').rows.map((r) => String(r.text));
    expect(comments).toEqual([expect.stringMatching(/^@Personne \d+ peux-tu relire \? Copie à @Octave Inconnu\.$/)]);
  });
});

describe('poste relié à un point : journal local des opérations (`sync_ops`)', () => {
  const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
  let env: TestEnv;
  let a: BackendApp;
  let close: () => Promise<void>;
  let clear: Read;
  let anon: Read;
  let marie = '';

  beforeAll(async () => {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    a = app('A');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir);
    const server: Server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    close = async () => {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server.close(() => r()));
      authority.close();
    };
    await a.call('sync.configure', { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');

    // Écritures après l'inscription : une opération envoyée au point (projet et élément), et des opérations propres au poste.
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    const people = (await a.call('people.add', { name: 'Marie Durand' })).people;
    marie = people.find((x) => x.name === 'Marie Durand')!.id;
    await a.call('people.add', { name: 'Camille' });
    await a.call('people.add', { name: 'Gaspard Retiré' });
    await a.call('resources.setRate', { personId: marie, amount: RATE, currency: '€', unit: 'j' });
    await a.call('timesheets.setFor', { projectId: alpha, personId: marie, entries: [{ itemId: a1.id, day: MON, quantity: 6.75 }] });
    // Personne retirée de la liste : son nom n'est plus relevé nulle part, sauf dans les paramètres de l'opération locale.
    await a.call('people.remove', { id: (await a.call('people.list')).people.find((x) => x.name === 'Gaspard Retiré')!.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });

    const exported = exporterOf(env, a);
    clear = await exported(false);
    anon = await exported(true);
  }, 240_000);
  afterAll(async () => {
    await close?.();
    env?.cleanup();
  });

  it('constat : le journal local garde les paramètres des méthodes propres au poste, et l’export complet les contient', () => {
    const local = a.requireSession().db.all<{ method: string; params: string | null; state: string }>("SELECT method, params, state FROM sync_ops WHERE method IN ('resources.setRate', 'timesheets.setFor', 'people.add')");
    expect(local.map((r) => r.state)).toEqual(local.map(() => 'local'));
    expect(local.find((r) => r.method === 'resources.setRate')!.params).toContain(String(RATE));
    // BAO-4 R-b2 (D-264, accordé par la coordination, D-266) : `timesheets.setFor` ne garde plus ses paramètres (note facultative propre au poste).
    expect(local.find((r) => r.method === 'timesheets.setFor')!.params).toBeNull();
    const ops = clear.table('sync_ops').rows;
    expect(JSON.stringify(ops.filter((r) => r.method === 'resources.setRate'))).toContain(String(RATE));
    expect(JSON.stringify(ops.filter((r) => r.method === 'timesheets.setFor'))).not.toContain('6.75');
    expect(JSON.stringify(ops)).toContain('Gaspard Retiré');
  });

  it('export anonymisé : les paramètres d’une opération restée sur ce poste sont retirés ; une opération reçue par le point garde les siens', () => {
    const ops = anon.table('sync_ops').rows;
    expect(ops.length).toBe(clear.table('sync_ops').rows.length);
    const kept = ops.filter((r) => !WITHHELD_SYNC_STATES.has(String(r.state)));
    const withheld = ops.filter((r) => WITHHELD_SYNC_STATES.has(String(r.state)));
    expect(withheld.map((r) => r.method)).toEqual(expect.arrayContaining(['resources.setRate', 'timesheets.setFor', 'people.add', 'people.remove']));
    for (const r of withheld) expect(r.params, String(r.method)).toBeNull();
    expect(kept.map((r) => r.method)).toEqual(expect.arrayContaining(['projects.create', 'items.create']));
    for (const r of kept) expect(typeof r.params, String(r.method)).toBe('string');
    // Ni le montant du taux, ni la quantité d'un jour, ni le nom de la personne retirée (le montant et les noms : fichier entier).
    expect(present(JSON.stringify(ops), [String(RATE), '6.75', 'Gaspard', 'Retiré', 'Marie', 'Durand'])).toEqual([]);
    expect(present(anon.raw, [String(RATE), 'Gaspard', 'Retiré', 'Marie Durand'])).toEqual([]);
    // La méthode, l'état et la date de l'opération restent.
    expect(withheld.find((r) => r.method === 'resources.setRate')).toMatchObject({ state: 'local', reason: 'declared' });
  });
});
