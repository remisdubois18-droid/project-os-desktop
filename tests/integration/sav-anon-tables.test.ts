/**
 * Chantier SAV-ANON-COURRIELS, R7 — un cas par table **déjà couverte** par l'export anonymisé, qui prouve qu'elle le
 * reste : `people`, `people_aliases`, `people_distinct`, `provider_data_settings`, `provider_data_consents`,
 * `provider_fills`, `provider_formula_runs`. Données saisies par l'API réelle (assistant : serveur simulé local) par le
 * profil du poste, qui fait aussi l'export (espace individuel, D-313) : les personnes citées sont remplacées, le nom et
 * l'identifiant de l'exportateur restent. Un seul espace pour le fichier.
 * (Les cinq tables des comptes, des connexions et des envois ont leur cas dans `sav-anon-courriels.test.ts`.)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { PERSON, PSEUDONYM, assistantServerOptions, expectAbsent, openSpace, seedAssistant, seedPeople, type Exported, type Space } from './sav-anon-commun';

let server: SimulatedAssistantServer;
let sp: Space;
let clear: Exported;
let anon: Exported;
/** Nom rangé pour l'auteur des saisies : le profil du poste, qui exporte. */
let author: string;
let NAMES: string[];

beforeAll(async () => {
  server = await startSimulatedAssistantServer(assistantServerOptions);
  sp = await openSpace({
    before: async (app, projectId) => {
      await seedPeople(app);
      await seedAssistant(app, server, projectId);
    },
  });
  clear = await sp.exported(false);
  anon = await sp.exported(true);
  author = String(anon.table('provider_fills').rows[0]!.by_name);
  NAMES = [PERSON, 'Ana Prestataire', 'A. Prestataire', 'Jean Martin', 'J. Martin'];
}, 120_000);
afterAll(async () => {
  sp.env.cleanup();
  await server.close();
});

const text = (name: string) => JSON.stringify(anon.table(name));

describe('tables déjà couvertes : elles le restent (R7)', () => {
  it('l’auteur des saisies est l’exportateur : son nom et son identifiant restent ; les personnes citées disparaissent', () => {
    expect(author).toBe(sp.creator.name);
    expect(clear.raw).toContain(sp.creator.id);
    expect(anon.raw).toContain(sp.creator.id);
    expectAbsent(anon.raw, NAMES);
    expect(anon.doc.anonymized).toBe(true);
  });

  it('people : nom de la personne remplacé', () => {
    expect(clear.table('people').rows.map((r) => r.name).sort()).toEqual(['Ana Prestataire', PERSON]);
    const rows = anon.table('people').rows;
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.name).toMatch(PSEUDONYM);
    expect(new Set(rows.map((r) => r.name)).size).toBe(2);
    expectAbsent(text('people'), NAMES);
  });

  it('people_aliases : autre écriture et auteur de la fusion remplacés ; l’écriture garde son propre pseudonyme', () => {
    expect(clear.table('people_aliases').rows[0]).toMatchObject({ alias: 'A. Prestataire', confirmed_by: sp.creator.name });
    const row = anon.table('people_aliases').rows[0]!;
    expect(row.alias).toMatch(PSEUDONYM);
    expect(row.confirmed_by).toBe(author);
    expect(anon.table('people').rows.map((r) => r.name)).not.toContain(row.alias);
    expectAbsent(text('people_aliases'), NAMES);
  });

  it('people_distinct : les deux noms du refus et qui a décidé remplacés ; deux pseudonymes différents', () => {
    expect(clear.table('people_distinct').rows[0]).toMatchObject({ name_a: 'J. Martin', name_b: 'Jean Martin', decided_by: sp.creator.name });
    const row = anon.table('people_distinct').rows[0]!;
    expect(row.name_a).toMatch(PSEUDONYM);
    expect(row.name_b).toMatch(PSEUDONYM);
    expect(row.name_a).not.toBe(row.name_b);
    expect(row.decided_by).toBe(author);
    expectAbsent(text('people_distinct'), NAMES);
  });

  it('provider_data_settings : auteur du réglage (l’exportateur) et son compte gardés', () => {
    const before = clear.table('provider_data_settings').rows[0]!;
    expect(before).toMatchObject({ set_by: sp.creator.name });
    const row = anon.table('provider_data_settings').rows[0]!;
    expect(row).toMatchObject({ set_by: author, set_by_account_id: before.set_by_account_id });
    expect(JSON.parse(String(row.classes))).toEqual(JSON.parse(String(clear.table('provider_data_settings').rows[0]!.classes)));
  });

  it('provider_data_consents : auteur de l’accord (l’exportateur) et son compte gardés', () => {
    const before = clear.table('provider_data_consents').rows[0]!;
    expect(before).toMatchObject({ by_name: sp.creator.name });
    const row = anon.table('provider_data_consents').rows[0]!;
    expect(row).toMatchObject({ by_name: author, account_id: before.account_id });
    expect(row.destination).toBe(clear.table('provider_data_consents').rows[0]!.destination);
  });

  it('provider_fills : auteur du remplissage (l’exportateur) et son compte gardés ; aucune valeur de champ n’y est rangée', () => {
    expect(clear.table('provider_fills').rows[0]).toMatchObject({ by_name: sp.creator.name, account_id: sp.creator.id, outcome: 'filled' });
    const row = anon.table('provider_fills').rows[0]!;
    expect(row).toMatchObject({ by_name: author, account_id: sp.creator.id, outcome: 'filled', field_label: clear.table('provider_fills').rows[0]!.field_label });
    expectAbsent(text('provider_fills'), [...NAMES, 'Relancer le prestataire et confirmer']);
  });

  it('provider_formula_runs : auteur de la demande (l’exportateur) et son compte gardés', () => {
    expect(clear.table('provider_formula_runs').rows[0]).toMatchObject({ by_name: sp.creator.name, account_id: sp.creator.id, outcome: 'proposed' });
    const row = anon.table('provider_formula_runs').rows[0]!;
    expect(row).toMatchObject({ by_name: author, account_id: sp.creator.id, outcome: 'proposed' });
    expectAbsent(text('provider_formula_runs'), NAMES);
  });
});
