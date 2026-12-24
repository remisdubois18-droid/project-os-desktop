/** D-532 : un programme modifié reprend l'identifiant d'une autre ligne, puis l'efface pour de bon. Seule sa propre ligne part. */
import { afterEach, expect, it } from 'vitest';
import type { TeamCell, TeamRow } from '../../src/core/contracts/team';
import { teamScopeKey } from '../../src/core/contracts/team';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { Purged } from '../../src/backend/modules/team/changes/purged';
import { equipe, fabriquer, partout } from '../helpers/equipe-droits';
import { creer, echanger, effacer, fermerPostes, modifier, partage, supprimer, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const QUAND = '2027-01-10T08:00:00.000Z';
type Valeurs = Record<string, string | number | null>;
const ligneDe = (p: Poste, table: string, id: string, v: Valeurs): TeamRow => {
  const t = p.changes.catalog.byName.get(table)!;
  return { table, key: [id], kind: 'insert', cells: t.columns.map((column): TeamCell => ({ column, value: column === 'id' ? id : (v[column] ?? null) })) };
};
const effacement = (table: string, id: string): TeamRow => ({ table, key: [id], kind: 'purge', cells: [] });
const histoire = (p: Poste, id: string): string => JSON.stringify(p.s.db.all('SELECT action, changes, data FROM events WHERE entity_id = ? ORDER BY id', id));
const etats = (p: Poste, de: Poste): string[] => p.s.db.all<{ state: string }>("SELECT state FROM team_ops WHERE scope <> 'team' AND device_id = ? ORDER BY seq", de.deviceId).map((r) => r.state);

it('un lien au même identifiant qu’une fiche, effacé, laisse l’histoire de la fiche', async () => {
  const { a, b, c, liste, projet, fiche } = await equipe({ taches: 'edit' });
  const sienne = await creer(b, projet, 'Créée par Bao');
  echanger(liste);
  await modifier(a, sienne.id, { title: 'Complétée par Ana' });
  echanger(liste);
  const avant = histoire(a, sienne.id);
  expect(avant).toContain('Complétée par Ana');
  const lien = ligneDe(b, 'links', sienne.id, { from_id: sienne.id, to_id: fiche, kind: 'relates_to', created_at: QUAND, created_by: 'Bao', project_id: projet });
  const lots = [await fabriquer(b, fiche, [lien]), await fabriquer(b, fiche, [effacement('links', sienne.id)])];
  for (const p of [a, c]) p.recevoir(lots);
  expect(etats(a, b).slice(-2)).toEqual(['accepted', 'accepted']);
  for (const p of [a, c]) expect(histoire(p, sienne.id)).toBe(avant);
}, 90_000);

it('une fiche au même identifiant que le projet n’entre pas, et l’effacer laisse le projet', async () => {
  const { a, b, c, projet, fiche } = await equipe(partout('delete'));
  const avant = histoire(a, projet);
  const modele = a.s.db.get<Valeurs>('SELECT * FROM items WHERE id = ?', fiche)!;
  const fausse = ligneDe(b, 'items', projet, { ...modele, ref: 'A-99', title: 'Fausse', deleted_at: QUAND, deleted_by: 'Bao' });
  const lots = [await fabriquer(b, fiche, [fausse]), await fabriquer(b, fiche, [effacement('items', projet)])];
  for (const p of [a, c]) p.recevoir(lots);
  // Bao n'a pas fait cet identifiant : ses deux lots sont refusés.
  expect(etats(a, b)).toEqual(['refused', 'refused']);
  for (const p of [a, c]) {
    expect(p.s.db.get('SELECT id FROM projects WHERE id = ?', projet)).toEqual({ id: projet });
    expect(p.s.db.get('SELECT id FROM items WHERE id = ?', fiche)).toEqual({ id: fiche });
    expect(histoire(p, projet)).toBe(avant);
  }
}, 90_000);

it('témoin : une vraie fiche effacée perd son histoire partout', async () => {
  const { a, b, c, liste, projet, fiche } = await equipe(partout('delete'));
  await modifier(b, fiche, { title: 'Titre-Effacé' });
  echanger(liste);
  await supprimer(b, fiche);
  await effacer(b, projet, fiche);
  echanger(liste);
  for (const p of [a, b, c]) expect(histoire(p, fiche)).not.toContain('Titre-Effacé');
}, 90_000);

it('oublier la création qui gardait un identifiant relit ce qui le cite', async () => {
  const { postes, scope, projet, fiche } = await partage('Ana', 'Bao', 'Cleo');
  const [a, b, c] = postes as [Poste, Poste, Poste];
  const cle = teamScopeKey(scope);
  const x = await creer(b, projet, 'Fiche de Bao');
  const [creation] = b.envoyer();
  for (const p of [a, c]) p.recevoir([creation!]);
  await modifier(a, x.id, { title: 'Reprise par Ana' });
  const lien = ligneDe(c, 'links', x.id, { from_id: fiche, to_id: x.id, kind: 'relates_to', created_at: QUAND, created_by: 'Cleo', project_id: projet });
  a.recevoir([await fabriquer(c, fiche, [lien]), await fabriquer(c, fiche, [effacement('links', x.id)])]);
  expect(histoire(a, x.id)).toContain('Reprise par Ana');
  a.changes.forgetAfter(cle, b.deviceId, creation!.header.seq - 1);
  expect(histoire(a, x.id)).not.toContain('Reprise par Ana');
}, 90_000);

it('ranger laisse une fiche vivante dont un lien effacé portait l’identifiant', async () => {
  const { a, b, c, liste, scope, projet, fiche } = await equipe({ taches: 'edit' });
  const cle = teamScopeKey(scope);
  const sienne = await creer(b, projet, 'Créée par Bao');
  echanger(liste);
  const lien = ligneDe(b, 'links', sienne.id, { from_id: sienne.id, to_id: fiche, kind: 'relates_to', created_at: QUAND, created_by: 'Bao', project_id: projet });
  const lots = [await fabriquer(b, fiche, [lien]), await fabriquer(b, fiche, [effacement('links', sienne.id)])];
  for (const p of [a, c]) p.recevoir(lots);
  const others = [b, c].map((p) => {
    const recu = p.changes.received();
    return { deviceId: p.deviceId, received: recu[cle]!, made: recu[cle]![p.deviceId] ?? 0, teamMade: recu.team![p.deviceId] ?? 0 };
  });
  expect(a.changes.tidy(cle, { deposited: 1e6, others })).toBe(true);
  expect(JSON.stringify(a.s.db.all("SELECT cells FROM team_rows WHERE tbl = 'items' AND key = ?", JSON.stringify([sienne.id])))).toContain('Créée par Bao');
}, 90_000);

it('des milliers d’effacements ne ralentissent pas la réception', () => {
  const db = new SqliteDb(':memory:');
  db.exec(`CREATE TABLE team_ops (scope TEXT, device_id TEXT, seq INTEGER, state TEXT, PRIMARY KEY (scope, device_id, seq));
    CREATE TABLE team_rows (scope TEXT, device_id TEXT, seq INTEGER, n INTEGER, tbl TEXT, key TEXT, kind TEXT, cells TEXT, PRIMARY KEY (scope, device_id, seq, n));
    CREATE INDEX team_rows_key ON team_rows (tbl, key, scope);
    CREATE TABLE team_purged (tbl TEXT, id TEXT, scope TEXT, device_id TEXT, seq INTEGER, purge_id TEXT, stamp TEXT, target INTEGER, tidied INTEGER DEFAULT 0, PRIMARY KEY (tbl, id, scope, device_id, seq));`);
  const n = 10_000;
  db.exec(`WITH RECURSIVE i (x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM i WHERE x < ${n}) INSERT INTO team_ops SELECT 's', 'd', x, 'accepted' FROM i;
    INSERT INTO team_rows SELECT 's', 'd', seq, 0, 'items', json_array('f' || seq), 'insert', '[]' FROM team_ops;
    INSERT INTO team_purged SELECT 'links', 'f' || seq, 's', 'd', seq, 'p', printf('%09d', seq), 0, 0 FROM team_ops WHERE seq <= ${n / 2};
    INSERT INTO team_purged SELECT 'items', 'f' || seq, 's', 'd', seq, 'p', printf('%09d', seq), 1, 0 FROM team_ops WHERE seq > ${n / 2};`);
  const debut = performance.now();
  const lus = new Purged(db, 's');
  expect(performance.now() - debut).toBeLessThan(2_000);
  expect(lus.named.size).toBe(n / 2);
  db.close();
});
