/**
 * BAO-4 relance 1 (UC-18) — temps passés sur deux postes : « rien n'est capté ni rejoué ». Une saisie faite sur le poste A n'est jamais
 * mise en attente d'envoi (sa ligne de `sync_ops` reste « locale, déclarée non captée »), n'arrive ni au point ni sur le poste B, et ses
 * lignes du Journal restent sur A. La ligne locale de `sync_ops` existe, **sans les paramètres de l'appel** depuis R-b2 (D-264 :
 * ni note, ni jour, ni quantité ; demande D12 de la fiche). La note (R-b) reste sur A : elle n'arrive ni au point ni sur B.
 * Témoin dans le même essai : un élément créé sur A au même moment arrive bien sur B (la copie fonctionne, l'absence n'est pas due à
 * un montage muet). Montage commun `doc-versions-montage.ts` (importé en lecture) : point réel en boucle locale, postes simulés.
 * Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { testEnv } from '../helpers/backend';
import { app, banc, BOOT, nettoyer, rows, settle } from './doc-versions-montage';

afterEach(nettoyer);

const MON = '2026-11-16';
const TUE = '2026-11-17';

/** Même séquence que `montage()` du montage commun, avec la méthode d'exemple qui configure la charge. */
async function montageTemps() {
  banc.env = testEnv();
  banc.contexts.clear();
  const env = banc.env;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  banc.authority = new PointAuthority(p, pointDir);
  banc.server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: banc.authority });
  await new Promise<void>((r) => banc.server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(banc.server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tok = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tok.token });
  await a.call('sync.register');
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tok.token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, p, projectId };
}

const count = (x: Parameters<typeof rows>[0], table: string) => rows<{ n: number }>(x, `SELECT COUNT(*) AS n FROM ${table}`)[0]!.n;

describe('BAO-4 : temps passés, deux postes', () => {
  it('une saisie sur A reste locale (jamais en attente d’envoi dans `sync_ops`) et n’arrive ni au point ni sur B ; un élément créé en même temps y arrive', async () => {
    const { a, b, p, projectId } = await montageTemps();
    // Après l'activation de l'équipe : un élément (copié) et une personne de la liste (propre au poste), sur A.
    const item = await a.call('items.create', { projectId, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    const camille = (await a.call('people.add', { name: 'Camille' })).people.find((x) => x.name === 'Camille')!.id;
    const hugo = (await a.call('people.add', { name: 'Hugo' })).people.find((x) => x.name === 'Hugo')!.id;
    await settle(a, b);
    expect(rows<{ title: string }>(b, 'SELECT title FROM items WHERE id = ?', item.id)).toEqual([{ title: 'Migration' }]);

    // Les quatre écritures du module, sur A.
    expect(await a.call('timesheets.set', { projectId, entries: [{ itemId: item.id, day: MON, quantity: 3, note: 'Note Zéphyrin' }], expectedPersonId: camille })).toEqual({ written: 1, removed: 0 });
    expect(await a.call('timesheets.setFor', { projectId, personId: hugo, entries: [{ itemId: item.id, day: TUE, quantity: 1.5 }] })).toEqual({ written: 1, removed: 0 });
    await a.call('timesheets.setRemaining', { projectId, itemId: item.id, remaining: 8 });
    await a.call('people.remove', { id: hugo });
    await a.call('timesheets.erasePerson', { projectId, personId: hugo });
    // Témoin : une écriture ordinaire faite au même moment.
    const witness = await a.call('items.create', { projectId, typeKey: 'action', title: 'Témoin de copie', fields: { charge: 1 } });

    // Rien n'est capté pour l'envoi. Le journal de synchronisation du poste A garde une ligne par appel, classée « locale, déclarée
    // non captée » (`local`, `declared`), sans horodatage d'envoi : jamais « en attente », jamais « appliquée ». Le témoin, lui, attend
    // son envoi. (Constat de la relance 1, demande D12 ; depuis R-b2, cette ligne locale ne garde plus les paramètres de l'appel.)
    const ops = () => rows<{ method: string; state: string; reason: string | null; hlc: string | null; point_seq: number | null }>(a, "SELECT method, state, reason, hlc, point_seq FROM sync_ops WHERE method LIKE 'timesheets.%' ORDER BY local_seq");
    const local = ['timesheets.set', 'timesheets.setFor', 'timesheets.setRemaining', 'timesheets.erasePerson'].map((method) => ({ method, state: 'local', reason: 'declared', hlc: null, point_seq: null }));
    expect(ops()).toEqual(local);
    expect(rows<{ state: string }>(a, "SELECT state FROM sync_ops WHERE method = 'items.create' ORDER BY local_seq DESC LIMIT 1")).toEqual([{ state: 'pending' }]);
    // R-b2 (D-264) : la ligne locale ne garde plus les paramètres d'une méthode `timesheets.*` déclarée non captée — ni la note, ni le jour,
    // ni la quantité (constat B1 de la relecture, demande D12) ; le témoin garde les siens.
    expect(rows<{ params: string | null }>(a, "SELECT params FROM sync_ops WHERE method LIKE 'timesheets.%'").map((r) => r.params)).toEqual([null, null, null, null]);
    expect(JSON.stringify(rows(a, 'SELECT * FROM sync_ops'))).not.toContain('Zéphyrin');
    expect(JSON.stringify(rows(a, 'SELECT * FROM sync_ops'))).not.toContain(MON);
    expect(rows<{ params: string | null }>(a, "SELECT params FROM sync_ops WHERE method = 'items.create' ORDER BY local_seq DESC LIMIT 1")[0]!.params).toContain('Témoin de copie');

    await settle(a, b);
    // Rien n'est rejoué : le témoin est sur B et au point, les temps n'y sont pas.
    for (const x of [b, p]) {
      expect(rows<{ title: string }>(x, 'SELECT title FROM items WHERE id = ?', witness.id)).toEqual([{ title: 'Témoin de copie' }]);
      expect(count(x, 'timesheets_entries')).toBe(0);
      expect(JSON.stringify(rows(x, 'SELECT * FROM sync_ops'))).not.toContain('Zéphyrin');
      expect(count(x, 'timesheets_remaining')).toBe(0);
      expect(rows(x, "SELECT seq FROM events WHERE entity_kind IN ('timesheet', 'timesheet_remaining')")).toEqual([]);
      expect(rows(x, "SELECT method FROM sync_ops WHERE method LIKE 'timesheets.%'")).toEqual([]);
    }
    // A garde ses temps, sa réestimation et ses lignes du Journal.
    expect(rows(a, 'SELECT person_id, day, quantity, note FROM timesheets_entries')).toEqual([{ person_id: camille, day: MON, quantity: 3, note: 'Note Zéphyrin' }]);
    expect(rows(a, 'SELECT remaining FROM timesheets_remaining')).toEqual([{ remaining: 8 }]);
    expect(rows<{ action: string }>(a, "SELECT action FROM events WHERE entity_kind IN ('timesheet', 'timesheet_remaining') ORDER BY seq").map((e) => e.action)).toEqual([
      'timesheets.entries_set',
      'timesheets.entries_set',
      'timesheets.remaining_set',
      'timesheets.person_erased',
    ]);
    // Le tableau lu sur B : l'élément copié, aucun réalisé.
    const onB = await b.call('timesheets.summary', { projectId });
    expect(onB.rows.find((r) => r.itemId === item.id)).toMatchObject({ planned: 10, actual: 0, remainingSource: 'computed' });
    expect(onB.totals).toMatchObject({ actual: 0 });
    // Après les échanges : les lignes de A sont restées locales, le témoin est appliqué.
    expect(ops()).toEqual(local);
    expect(rows<{ state: string }>(a, "SELECT state FROM sync_ops WHERE method = 'items.create' ORDER BY local_seq DESC LIMIT 1")).toEqual([{ state: 'applied' }]);
  }, 180_000);

  it('R-c : réglage, visa et refus (avec son motif) restent sur A — rien au point ni sur B ; aucune ligne locale de `sync_ops` ne garde un paramètre', async () => {
    const { a, b, p, projectId } = await montageTemps();
    const item = await a.call('items.create', { projectId, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    const hugo = (await a.call('people.add', { name: 'Hugo' })).people.find((x) => x.name === 'Hugo')!.id;
    // Dates calculées à partir du jour : deux semaines finies (il y a 14 et 28 jours).
    const today = toIsoDate(new Date());
    const [d1, d2] = [addDays(today, -14), addDays(today, -28)];
    await a.call('timesheets.setFor', { projectId, personId: hugo, entries: [{ itemId: item.id, day: d1, quantity: 1 }, { itemId: item.id, day: d2, quantity: 2 }] });
    await a.call('timesheets.setReviewSettings', { projectId, mode: 'visa', period: 'week' });
    const s1 = await a.call('timesheets.reviewSettings', { projectId });
    const week = (d: string) => s1.periods!.find((r) => r.personId === hugo && r.start <= d && d <= r.end)!;
    await a.call('timesheets.approve', { projectId, personId: hugo, start: week(d1).start, end: week(d1).end });
    await a.call('timesheets.refuse', { projectId, personId: hugo, start: week(d2).start, end: week(d2).end, reason: 'Motif Zéphyrin' });
    await a.call('timesheets.unapprove', { projectId, personId: hugo, start: week(d1).start, end: week(d1).end });
    await a.call('timesheets.approve', { projectId, personId: hugo, start: week(d1).start, end: week(d1).end });
    await settle(a, b);
    for (const x of [b, p]) {
      expect(count(x, 'timesheets_review_settings')).toBe(0);
      expect(count(x, 'timesheets_visas')).toBe(0);
      expect(rows(x, "SELECT method FROM sync_ops WHERE method LIKE 'timesheets.%'")).toEqual([]);
      expect(JSON.stringify(rows(x, 'SELECT * FROM sync_ops'))).not.toContain('Zéphyrin');
    }
    expect(count(a, 'timesheets_visas')).toBe(2);
    expect(rows(a, 'SELECT mode, period FROM timesheets_review_settings')).toEqual([{ mode: 'visa', period: 'week' }]);
    const ops = rows<{ method: string; state: string; params: string | null }>(a, "SELECT method, state, params FROM sync_ops WHERE method LIKE 'timesheets.%' ORDER BY local_seq");
    expect(ops.map((o) => o.method)).toEqual(['timesheets.setFor', 'timesheets.setReviewSettings', 'timesheets.approve', 'timesheets.refuse', 'timesheets.unapprove', 'timesheets.approve']);
    for (const o of ops) expect(o, o.method).toMatchObject({ state: 'local', params: null });
    expect(JSON.stringify(rows(a, 'SELECT * FROM sync_ops'))).not.toContain('Zéphyrin');
    // B lit le réglage de son poste : « Pas de validation ».
    expect(await b.call('timesheets.reviewSettings', { projectId })).toMatchObject({ mode: 'none' });
  }, 180_000);
  it('D4 (D-274) : une fusion faite sur A déplace les temps de A seulement — rien au point ni sur B (liste et temps de B inchangés) ; la ligne locale `people.merge` ne garde ni jour, ni quantité, ni note, ni élément', async () => {
    const { a, b, p, projectId } = await montageTemps();
    const item = await a.call('items.create', { projectId, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    await settle(a, b);
    const person = async (x: typeof a, name: string) => (await x.call('people.add', { name })).people.find((q) => q.name === name)!.id;
    const [claire, hugo] = [await person(a, 'Claire'), await person(a, 'Hugo')];
    await a.call('timesheets.setFor', { projectId, personId: claire, entries: [{ itemId: item.id, day: MON, quantity: 3.25, note: 'Note Zéphyrin' }] });
    // B a sa propre liste et ses propres temps (propres au poste).
    const bruno = await person(b, 'Bruno');
    await b.call('timesheets.setFor', { projectId, personId: bruno, entries: [{ itemId: item.id, day: TUE, quantity: 1 }] });
    const onB = () => ({ people: rows(b, 'SELECT id, name FROM people ORDER BY name'), aliases: rows(b, 'SELECT * FROM people_aliases'), entries: rows(b, 'SELECT person_id, day, quantity FROM timesheets_entries') });
    const before = onB();

    await a.call('people.merge', { keep: 'Hugo', absorb: 'Claire', confirmed: true });
    expect(rows(a, 'SELECT person_id, day, quantity, note FROM timesheets_entries')).toEqual([{ person_id: hugo, day: MON, quantity: 3.25, note: 'Note Zéphyrin' }]);
    // La ligne locale de la fusion : ses deux noms (constat D12, inchangé), rien des temps.
    const merges = rows<{ state: string; reason: string | null; params: string | null }>(a, "SELECT state, reason, params FROM sync_ops WHERE method = 'people.merge'");
    expect(merges.map((m) => [m.state, m.reason])).toEqual([['local', 'declared']]);
    expect(JSON.parse(merges[0]!.params!)).toEqual({ keep: 'Hugo', absorb: 'Claire', confirmed: true });
    for (const secret of [MON, '3.25', 'Zéphyrin', item.id]) expect(merges[0]!.params, secret).not.toContain(secret);

    await settle(a, b);
    expect(onB()).toEqual(before);
    expect(before.entries).toEqual([{ person_id: bruno, day: TUE, quantity: 1 }]);
    expect(count(p, 'timesheets_entries')).toBe(0);
    expect(count(p, 'people')).toBe(0);
    expect(count(p, 'people_aliases')).toBe(0);
    for (const x of [b, p]) expect(rows(x, "SELECT method FROM sync_ops WHERE method LIKE 'people.%' AND method <> 'people.add'")).toEqual([]);
    expect(rows(p, "SELECT method FROM sync_ops WHERE method LIKE 'people.%'")).toEqual([]);
  }, 180_000);
});
