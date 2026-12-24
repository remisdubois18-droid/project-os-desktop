/** D-532 : un programme modifié reprend l'identifiant d'une autre ligne, puis l'efface pour de bon. Seule sa propre ligne part. */
import { afterEach, expect, it } from 'vitest';
import type { TeamCell, TeamRow } from '../../src/core/contracts/team';
import { equipe, fabriquer, partout } from '../helpers/equipe-droits';
import { creer, echanger, effacer, fermerPostes, modifier, supprimer, type Poste } from '../helpers/postes';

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
  console.log(a.s.db.all("SELECT state, reason FROM team_ops WHERE scope <> 'team'"));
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
