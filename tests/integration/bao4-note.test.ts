/**
 * BAO-4 relance D-264, étape R-b (UC-18) — note facultative d'un temps (D-264 question 5 : « Note facultative » ; D-265 question 16 :
 * « La personne et le responsable (Recommandé) »).
 * - Règles de saisie (m10) : absente = inchangée, `null` = retirée, rognée, vide = aucune ; une note sans temps est refusée avec une phrase ;
 *   retirer le temps retire la note ; contrôle `CHECK` de la migration ;
 * - lecteurs : la personne et qui tient `timesheets.setFor` ; ni une Contributrice qui lit le projet, ni une Observatrice, ni le tableau ;
 * - Journal : « une ligne par saisie », sans jour, sans quantité **et sans note** ; aucune lecture de l'écran n'inscrit un refus ;
 * - export anonymisé : la note est retirée (`null`), même si elle cite un nom inconnu de l'espace (R-b1) ;
 * - fusion de deux personnes : notes du même jour jointes par « ; ».
 * Dates écrites en dur (semaine du lundi 16 novembre 2026) : aucune règle ne dépend du jour courant ici.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { NOTE_NEEDS_TIME, TIMESHEETS_PEOPLE_SERVICE, type TimesheetsPeoplePort } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WS = { kind: 'workspace' } as const;

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: { path: string }[] };
  }
  throw new Error('Un refus était attendu.');
};

async function solo() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
  await a.call('people.add', { name: 'Claire' });
  const people = (await a.call('people.add', { name: 'Paul' })).people;
  const claire = people.find((p) => p.name === 'Claire')!.id;
  const paul = people.find((p) => p.name === 'Paul')!.id;
  const setFor = (personId: string, entries: { itemId: string; day: string; quantity: number | null; note?: string | null }[]) => a.call('timesheets.setFor', { projectId: alpha, personId, entries });
  const cells = async (personId: string) => (await a.call('timesheets.week', { projectId: alpha, weekOf: MON, personId })).rows.flatMap((r) => r.cells);
  const notes = () => a.requireSession().db.all<{ person_id: string; day: string; note: string | null }>('SELECT person_id, day, note FROM timesheets_entries ORDER BY person_id, day');
  return { a, alpha, item, claire, paul, setFor, cells, notes };
}

describe('R-b : règles de saisie de la note (m10)', () => {
  it('posée avec le temps, rendue dans la grille ; absente = inchangée ; texte rogné ; `null` = retirée ; une note seule change la case', async () => {
    const w = await solo();
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 2, note: '  Recette du lot 2  ' }])).toEqual({ written: 1, removed: 0 });
    expect(await w.cells(w.claire)).toEqual([{ day: MON, quantity: 2, note: 'Recette du lot 2' }]);
    // Quantité corrigée sans `note` : la note reste.
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 3 }])).toEqual({ written: 1, removed: 0 });
    expect(await w.cells(w.claire)).toEqual([{ day: MON, quantity: 3, note: 'Recette du lot 2' }]);
    // Note seule changée (quantité identique) : la case est réécrite.
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 3, note: 'Recette du lot 3' }])).toEqual({ written: 1, removed: 0 });
    // Même note : rien n'est écrit.
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 3, note: 'Recette du lot 3' }])).toEqual({ written: 0, removed: 0 });
    // Note d'espaces : aucune note.
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 3, note: '   ' }])).toEqual({ written: 1, removed: 0 });
    expect(await w.cells(w.claire)).toEqual([{ day: MON, quantity: 3 }]);
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 3, note: 'Remise' }]);
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 3, note: null }])).toEqual({ written: 1, removed: 0 });
    expect(w.notes()).toEqual([{ person_id: w.claire, day: MON, note: null }]);
  });

  it('une note sans temps (quantité nulle ou vide) est refusée avec une phrase, rien n’est écrit ; retirer le temps retire la note', async () => {
    const w = await solo();
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 2, note: 'Préparé' }]);
    for (const quantity of [0, null]) {
      const e = await refused(w.setFor(w.claire, [{ itemId: w.item.id, day: TUE, quantity: 1 }, { itemId: w.item.id, day: MON, quantity, note: 'Encore là' }]));
      expect(e).toMatchObject({ code: 'VALIDATION', message: NOTE_NEEDS_TIME });
      expect(e.details).toEqual([{ path: 'entries.1.note', message: expect.any(String) }]);
    }
    expect(w.notes()).toEqual([{ person_id: w.claire, day: MON, note: 'Préparé' }]);
    // Note vide (ou nulle) avec une quantité nulle : simple retrait.
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 0, note: '  ' }])).toEqual({ written: 0, removed: 1 });
    expect(w.notes()).toEqual([]);
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 2, note: 'Préparé' }]);
    expect(await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: null }])).toEqual({ written: 0, removed: 1 });
    // Le temps saisi de nouveau ne retrouve pas l'ancienne note.
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 1 }]);
    expect(w.notes()).toEqual([{ person_id: w.claire, day: MON, note: null }]);
  });

  it('migration `timesheets.0002_note` : contrôle `CHECK` — une chaîne vide ou de 501 caractères écrite directement est refusée par la base', async () => {
    const w = await solo();
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 2 }]);
    const db = w.a.requireSession().db;
    expect(() => db.run("UPDATE timesheets_entries SET note = ''")).toThrow(/CHECK/);
    expect(() => db.run('UPDATE timesheets_entries SET note = ?', 'a'.repeat(501))).toThrow(/CHECK/);
    db.run('UPDATE timesheets_entries SET note = ?', 'a'.repeat(500));
    expect(w.notes()[0]!.note).toHaveLength(500);
  });

  it('Journal : une ligne par saisie, sans note ; le tableau ne porte aucune note', async () => {
    const w = await solo();
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 2, note: 'Note Zéphyrin' }]);
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 2, note: 'Note Zéphyrin bis' }]);
    const history = await w.a.call('history.list', { projectId: w.alpha });
    expect(history.filter((e) => e.action === 'timesheets.entries_set')).toHaveLength(2);
    expect(JSON.stringify(history)).not.toContain('Zéphyrin');
    const raw = w.a.requireSession().db.all<{ data: string | null; changes: string }>("SELECT data, changes FROM events WHERE entity_kind = 'timesheet'");
    expect(JSON.stringify(raw)).not.toContain('Zéphyrin');
    expect(JSON.stringify(await w.a.call('timesheets.summary', { projectId: w.alpha }))).not.toContain('Zéphyrin');
  });

  it('fusion de deux personnes : notes du même jour jointes par « ; », un temps déplacé garde sa note, tronquée à 500', async () => {
    const w = await solo();
    await w.setFor(w.claire, [{ itemId: w.item.id, day: MON, quantity: 1, note: 'a' }, { itemId: w.item.id, day: TUE, quantity: 1, note: 'x'.repeat(400) }]);
    await w.setFor(w.paul, [{ itemId: w.item.id, day: MON, quantity: 2, note: 'b' }, { itemId: w.item.id, day: TUE, quantity: 1, note: 'y'.repeat(400) }]);
    const second = await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Recette', fields: { charge: 2 } });
    await w.setFor(w.claire, [{ itemId: second.id, day: MON, quantity: 1, note: 'déplacée' }]);
    const s = w.a.requireSession();
    const port = s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => {
      throw new Error('Port absent.');
    });
    s.tx(() => port.personMerged(w.claire, w.paul));
    const rows = s.db.all<{ item_id: string; day: string; quantity: number; note: string | null }>('SELECT item_id, day, quantity, note FROM timesheets_entries WHERE person_id = ? ORDER BY item_id, day', w.paul);
    const onItem = rows.filter((r) => r.item_id === w.item.id);
    // Notes jointes dans l'ordre « personne gardée ; personne absorbée ».
    expect(onItem.map((r) => [r.day, r.quantity, r.note?.length])).toEqual([[MON, 3, 5], [TUE, 2, 500]]);
    expect(onItem[0]!.note).toBe('b ; a');
    expect(onItem[1]!.note!.startsWith(`${'y'.repeat(400)} ; x`)).toBe(true);
    expect(rows.find((r) => r.item_id === second.id)).toMatchObject({ quantity: 1, note: 'déplacée' });
  });
});

/** Espace d'équipe : Marc (Administrateur), Paul (Responsable de projet), Claire et Nina (Contributrices), Olga (Observatrice). */
async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const preset = (key: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const account = async (name: string, permissions: readonly AccessPermission[]) => {
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc.id;
  };
  const ids = { marc: admin.id, paul: await account('Paul', preset('responsable-projet')), claire: await account('Claire', preset('contributeur')), nina: await account('Nina', preset('contributeur')), olga: await account('Olga', preset('observateur')) };
  let people = (await a.call('people.list')).people;
  for (const name of ['Marc', 'Paul', 'Claire', 'Nina', 'Olga', 'Hugo']) people = (await a.call('people.add', { name })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const denials = () => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)!.n;
  return { a, alpha, item, ids, person, as, denials };
}

describe('R-b : qui lit la note (D-265, question 16)', () => {
  it('la personne et qui tient « Saisir les temps d’une autre personne » la lisent ; une Contributrice et une Observatrice, non — sans refus inscrit par l’écran', async () => {
    const w = await team();
    await w.as(w.ids.claire);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.item.id, day: MON, quantity: 2, note: 'Note de Claire Zéphyrin' }] });
    const own = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(own.rows[0]!.cells).toEqual([{ day: MON, quantity: 2, note: 'Note de Claire Zéphyrin' }]);
    for (const reader of [w.ids.paul, w.ids.marc]) {
      await w.as(reader);
      const seen = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: w.person('Claire') });
      expect(seen.rows[0]!.cells, reader).toEqual([{ day: MON, quantity: 2, note: 'Note de Claire Zéphyrin' }]);
    }
    // Lectures de l'écran par une autre Contributrice et une Observatrice : leur propre feuille et le tableau, sans la note, sans refus inscrit.
    for (const reader of [w.ids.nina, w.ids.olga]) {
      await w.as(reader);
      const before = w.denials();
      const mine = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
      const table = await w.a.call('timesheets.summary', { projectId: w.alpha });
      expect(table.rows[0]!.actual, reader).toBe(2);
      expect(JSON.stringify([mine, table]), reader).not.toContain('Zéphyrin');
      expect(w.denials(), reader).toBe(before);
      // La feuille de Claire leur est refusée, sans rien dire d'elle (droit décidé avant l'existence).
      expect(await refused(w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: w.person('Claire') })), reader).toMatchObject({ code: 'FORBIDDEN' });
    }
    // Le Responsable saisit pour Hugo (sans compte) une note ; Claire ne la lit pas.
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.item.id, day: TUE, quantity: 1, note: 'Note pour Hugo Zéphyrin' }] });
    await w.as(w.ids.claire);
    expect(JSON.stringify([await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON }), await w.a.call('timesheets.summary', { projectId: w.alpha })])).not.toContain('Hugo Zéphyrin');
    // Journal lu par l'Observatrice : aucune note.
    await w.as(w.ids.olga);
    expect(JSON.stringify(await w.a.call('history.list', { projectId: w.alpha }))).not.toContain('Zéphyrin');
  }, 120_000);

  it('export anonymisé (R-b1) : la note est retirée (`null`), même si elle cite un nom inconnu de l’espace ; l’export complet la garde', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.item.id, day: MON, quantity: 2, note: 'Vu avec Gaspard Inconnu et Claire' }] });
    await w.as(w.ids.marc);
    const read = async (anonymized: boolean) => {
      const dest = join(env!.root, `export-${anonymized}.json`);
      await w.a.call('backup.exportData', { destination: dest, plain: true, ...(anonymized ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      const doc = JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
      return { raw, rows: doc.tables.find((t) => t.name === 'timesheets_entries')!.rows };
    };
    const plain = await read(false);
    expect(plain.rows.map((r) => r.note)).toEqual(['Vu avec Gaspard Inconnu et Claire']);
    const anonymous = await read(true);
    expect(anonymous.rows).toEqual([expect.objectContaining({ person_id: w.person('Hugo'), quantity: 2, note: null })]);
    expect(anonymous.raw).not.toContain('Gaspard');
    expect(anonymous.raw).not.toContain('Inconnu');
  }, 120_000);
});
