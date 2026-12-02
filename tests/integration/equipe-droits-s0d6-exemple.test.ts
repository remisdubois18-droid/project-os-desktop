/**
 * Étude S0-D6 (chantier EQUIPE-DROITS, D-276 ; UC-08, UC-42), point 3 : un exemple de profil livré, supprimé ailleurs,
 * revient-il sur un poste (ou un point) mis à jour après coup ? Mesures seulement (aucun code produit changé) ; chaque
 * attente passe et décrit l'état réel à la tête `01916cfb4`. **Aucun de ces états n'est voulu** : ils disent ce que ferait
 * une création des exemples par `INSERT OR IGNORE` dans une migration, comme `access.0003` le fait pour les rôles système
 * (`src/backend/modules/access/migrations.ts` l. 98).
 *
 * Montage : `equipe-droits-s0d6-monde.ts`. `exemple-temoin` est la ligne d'identifiant fixe créée par `s0d6.0002_reglage`.
 * Limite : le témoin n'a pas de méthode d'API. La suppression « faite ailleurs et répliquée » est posée directement dans la
 * base (du poste ou du point) ; ce que fait une vraie `access.deleteRole` est lu dans le code (journal de S0-D6, point 3).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { aLaMigration2, ID_EXEMPLE, ligne, monde, REGLAGE_EXEMPLE, TABLE, type Monde } from './equipe-droits-s0d6-monde';

let m: Monde | null = null;
afterEach(async () => {
  await m?.fermer();
  m = null;
});

const EXEMPLE = { id: ID_EXEMPLE, name: 'Exemple témoin', permissions: '[]', reglage: REGLAGE_EXEMPLE };

describe('S0-D6, point 3 : exemple livré par une migration, supprimé ailleurs', () => {
  it('poste d’avant mis à jour après coup : sa migration recrée l’exemple que le point n’a plus', async () => {
    m = await monde({ origine: 'avant', point: 'avant' });
    const { b: o, dir } = await m.joindre('O', 'avant', await m.jeton(m.noor.id));
    await m.redemarrerLePoint('a-jour');
    expect(ligne(m.point(), ID_EXEMPLE)).toEqual(EXEMPLE);
    // L'exemple est supprimé dans l'équipe (posé ici dans la base du point : stand-in d'une `access.deleteRole` acceptée).
    m.point().requireSession().db.run(`DELETE FROM ${TABLE} WHERE id = ?`, ID_EXEMPLE);
    // Le poste d'avant synchronise : il n'a jamais eu la ligne, rien ne lui dit qu'elle a été supprimée.
    expect(await o.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(ligne(o, ID_EXEMPLE)).toBeUndefined();
    // Mise à jour du poste : son espace est rouvert par le logiciel à jour, la migration passe.
    await o.call('workspace.close');
    const o2 = await m.rouvrir('O-a-jour', 'a-jour', dir);
    expect(aLaMigration2(o2)).toBe(true);
    // L'exemple **revient** sur ce poste, alors que le point ne l'a plus.
    expect(ligne(o2, ID_EXEMPLE)).toEqual(EXEMPLE);
    expect(ligne(m.point(), ID_EXEMPLE)).toBeUndefined();
  }, 120_000);

  it('point d’avant mis à jour après coup : sa migration recrée l’exemple supprimé sur un poste à jour', async () => {
    m = await monde({ origine: 'avant', point: 'avant' });
    const { b } = await m.joindre('B', 'a-jour', await m.jeton(m.noor.id));
    expect(ligne(b, ID_EXEMPLE)).toEqual(EXEMPLE);
    // Supprimé sur le poste à jour pendant que le point est d'avant (le point n'a pas la ligne : il ne peut rien retenir).
    b.requireSession().db.run(`DELETE FROM ${TABLE} WHERE id = ?`, ID_EXEMPLE);
    await m.redemarrerLePoint('a-jour');
    // Le point, mis à jour, crée l'exemple : il le servira à toute jonction et à tout réalignement.
    expect(ligne(m.point(), ID_EXEMPLE)).toEqual(EXEMPLE);
    expect(ligne(b, ID_EXEMPLE)).toBeUndefined();
    await m.a.call('access.unassign', { id: m.assignBeta.id });
    expect(await m.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    // Au réalignement suivant, l'exemple supprimé revient sur le poste qui l'avait supprimé.
    expect(ligne(b, ID_EXEMPLE)).toEqual(EXEMPLE);
  }, 120_000);
});
