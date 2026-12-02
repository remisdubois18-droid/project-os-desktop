/**
 * Étude S0-D6 (chantier EQUIPE-DROITS, D-276 ; UC-08, UC-42), point 2 : mesures d'appui des conséquences pour S3a et S3b.
 * Mesures seulement (aucun code produit changé) ; chaque attente passe et décrit l'état réel à la tête `01916cfb4`.
 * Montage : `equipe-droits-s0d6-monde.ts` (table témoin répliquée de portée espace, migration `s0d6.0002_reglage`).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ID_EXEMPLE, ID_SYSTEME, ligne, MIGRATION_2, monde, REGLAGE_EXEMPLE, REGLAGE_SYSTEME, TABLE, type Monde } from './equipe-droits-s0d6-monde';

let m: Monde | null = null;
afterEach(async () => {
  await m?.fermer();
  m = null;
});

describe('S0-D6, conséquences : quand le point est à jour, et qui peut s’inscrire', () => {
  it('témoin : point à jour et poste à jour, le réglage d’une ligne tenue par le point est gardé au réalignement', async () => {
    // Profil créé par l'administrateur **après** la mise à jour du point : le point tient la ligne et sa colonne.
    m = await monde({
      origine: 'a-jour',
      point: 'a-jour',
      avantArchive: (a) => a.requireSession().db.run(`INSERT INTO ${TABLE} (id, name, permissions, reglage) VALUES ('profil-admin', 'Profil tenu par le point', '[]', '{"profil":"modification"}')`),
    });
    const { b } = await m.joindre('B', 'a-jour', await m.jeton(m.noor.id));
    const tenu = { id: 'profil-admin', name: 'Profil tenu par le point', permissions: '[]', reglage: '{"profil":"modification"}' };
    expect(ligne(b, 'profil-admin')).toEqual(tenu);
    await m.a.call('access.unassign', { id: m.assignBeta.id });
    expect(await m.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    // État voulu : la copie servie porte la colonne, aucune migration n'est à rejouer, les lignes reviennent telles quelles.
    expect(ligne(b, 'profil-admin')).toEqual(tenu);
    expect(ligne(b, ID_SYSTEME)).toMatchObject({ permissions: '[]', reglage: REGLAGE_SYSTEME });
    expect(ligne(b, ID_EXEMPLE)).toMatchObject({ permissions: '[]', reglage: REGLAGE_EXEMPLE });
  }, 120_000);

  it('poste d’origine d’avant, point à jour : l’inscription du poste d’origine est refusée (les tables répliquées diffèrent)', async () => {
    // Le point, à jour, a passé sa migration sur l'archive du poste d'origine : la ligne d'identifiant fixe y est changée
    // sans écriture. La concordance de l'inscription (`sync/service.ts` l. 2008 et l. 2052-2070) compare les tables
    // répliquées : elle refuse. État réel ; conséquence directe d'une migration qui écrit dans une table répliquée.
    const err = await monde({ origine: 'avant', point: 'a-jour' }).then(
      async (x) => {
        await x.fermer();
        return null;
      },
      (e) => e as { code?: string; message?: string; details?: { differingTables?: string[] } },
    );
    expect(err).toMatchObject({ code: 'VALIDATION', details: { differingTables: [TABLE] } });
    expect(err!.message).toContain('inscription refusée');
  }, 120_000);

  it('poste d’origine à jour, point d’avant : le point ne démarre pas sur l’archive (« version plus récente »)', async () => {
    const err = await monde({ origine: 'a-jour', point: 'avant' }).then(
      async (x) => {
        await x.fermer();
        return null;
      },
      (e) => e as { code?: string; details?: { unknownMigrations?: string[] } },
    );
    // Refus voulu : un point d'avant ne charge jamais un état plus récent que lui.
    expect(err).toMatchObject({ code: 'WORKSPACE_TOO_NEW', details: { unknownMigrations: [MIGRATION_2] } });
  }, 120_000);
});
