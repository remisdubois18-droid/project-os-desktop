/**
 * Étude S0-D6 (chantier EQUIPE-DROITS, D-276 ; UC-08, UC-42) : un poste **à jour** réaligné sur un point **plus ancien** —
 * que deviennent les colonnes nouvelles d'un rôle ? Mesures seulement : aucun code produit n'est changé, chaque attente
 * **passe** et décrit l'état réel à la tête `01916cfb4` ; le commentaire de chaque mesure dit si l'état est voulu.
 *
 * Montage : `equipe-droits-s0d6-monde.ts`. La table témoin `s0d6_roles` imite `access_roles` (répliquée, portée espace).
 * « Logiciel d'avant » : sans la migration `s0d6.0002_reglage` ; « à jour » : avec. Cette migration ajoute `reglage`
 * (pour `profile`), remplit la ligne d'identifiant fixe `systeme-temoin` en vidant ses `permissions`, et crée la ligne
 * d'identifiant fixe `exemple-temoin`.
 *
 * Ce que le témoin ne dit pas (limite) : il n'a pas de méthode d'API ; les lignes « créées sur le poste à jour » sont
 * écrites directement dans la base, comme le ferait une écriture locale **que le point d'avant a refusée** (mesure (iii)).
 * Les deux logiciels ne diffèrent que par cette migration : aucun autre écart de code entre versions n'est monté.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import {
  aLaMigration2,
  ecriture,
  ecritureFaconnee,
  etat,
  ID_EXEMPLE,
  ID_SYSTEME,
  ligne,
  lignes,
  MIGRATION_2,
  modulesDe,
  monde,
  PERMISSIONS_SYSTEME_AVANT,
  REGLAGE_EXEMPLE,
  REGLAGE_SYSTEME,
  TABLE,
  type Monde,
} from './equipe-droits-s0d6-monde';

let m: Monde | null = null;
afterEach(async () => {
  await m?.fermer();
  m = null;
});

const LARGE = '["lire","ecrire","supprimer"]';
const AVANT_ETROIT = { id: 'avant-etroit', name: 'Rôle d’avant étroit', permissions: '["lire"]' };
const AVANT_LARGE = { id: 'avant-large', name: 'Rôle d’avant large', permissions: LARGE };
const SYSTEME_AVANT = { id: ID_SYSTEME, name: 'Système témoin', permissions: PERMISSIONS_SYSTEME_AVANT };
const SYSTEME_A_JOUR = { id: ID_SYSTEME, name: 'Système témoin', permissions: '[]', reglage: REGLAGE_SYSTEME };
const EXEMPLE = { id: ID_EXEMPLE, name: 'Exemple témoin', permissions: '[]', reglage: REGLAGE_EXEMPLE };

describe('S0-D6 : poste à jour, point d’avant (table répliquée de portée espace, colonne ajoutée par une migration)', () => {
  it('(iv) jonction d’un poste neuf à jour sur un point d’avant : copie servie sans la colonne, puis migration à l’ouverture', async () => {
    m = await monde({ origine: 'avant', point: 'avant' });
    // Le point d'avant : pas de colonne `reglage`, la ligne d'identifiant fixe porte ses permissions d'avant, pas d'exemple.
    expect(aLaMigration2(m.point())).toBe(false);
    expect(lignes(m.point())).toEqual([AVANT_ETROIT, AVANT_LARGE, SYSTEME_AVANT]);

    const { b } = await m.joindre('B', 'a-jour', await m.jeton(m.noor.id));

    // Jonction **acceptée** : rien, ni au point ni sur le poste, ne refuse un poste plus récent que le point. État réel,
    // non voulu par une décision (aucun plancher de version n'existe : conception § 7.3).
    expect(aLaMigration2(b)).toBe(true);
    // La migration du poste est passée sur les lignes servies par le point : colonne créée ; ligne d'identifiant fixe
    // remplie et ses permissions vidées ; ligne d'identifiant fixe nouvelle créée ; lignes d'avant intactes, `reglage` NULL.
    expect(lignes(b)).toEqual([{ ...AVANT_ETROIT, reglage: null }, { ...AVANT_LARGE, reglage: null }, EXEMPLE, SYSTEME_A_JOUR]);
    // Conséquence : le poste diffère du point sur la table répliquée **sans aucune écriture au journal** (une migration
    // n'est pas une écriture répliquée). Le point garde les permissions d'avant : c'est lui qui décide d'un envoi.
    expect(differingTables(replicatedFingerprints(b.requireSession().db, modulesDe('a-jour')), replicatedFingerprints(m.point().requireSession().db, modulesDe('avant')))).toEqual([TABLE]);
    expect(b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops`)!.n).toBe(0);
    expect(lignes(m.point())).toEqual([AVANT_ETROIT, AVANT_LARGE, SYSTEME_AVANT]);
  }, 120_000);

  it('(ii) réalignement réel d’un poste à jour sur un point d’avant : la migration est rejouée sur la copie servie', async () => {
    m = await monde({ origine: 'avant', point: 'avant' });
    const { b } = await m.joindre('B', 'a-jour', await m.jeton(m.noor.id));
    const db = () => b.requireSession().db;
    // Écritures locales du poste à jour que le point d'avant ne tient pas (il les a refusées, mesure (iii)) :
    // un profil créé par l'administrateur ; un rôle d'avant **large** converti en profil **plus étroit** ; un exemple supprimé.
    db().run(`INSERT INTO ${TABLE} (id, name, permissions, reglage) VALUES ('profil-admin', 'Profil créé sur le poste à jour', '[]', '{"profil":"modification"}')`);
    db().run(`UPDATE ${TABLE} SET reglage = '{"profil":"lecture"}', permissions = '[]' WHERE id = 'avant-large'`);
    db().run(`DELETE FROM ${TABLE} WHERE id = ?`, ID_EXEMPLE);
    const avant = lignes(b);
    expect(avant).toEqual([
      { ...AVANT_ETROIT, reglage: null },
      { id: 'avant-large', name: 'Rôle d’avant large', permissions: '[]', reglage: '{"profil":"lecture"}' },
      { id: 'profil-admin', name: 'Profil créé sur le poste à jour', permissions: '[]', reglage: '{"profil":"modification"}' },
      SYSTEME_A_JOUR,
    ]);

    // Retrait d'un accès au point (comme l'essai d'origine) : le poste tire, puis se réaligne.
    await m.a.call('access.unassign', { id: m.assignBeta.id });
    expect(await m.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res.ok).toBe(true);
    expect(res.realigned).toBe(true);
    expect(res.message).toContain('réalignement effectué');
    // Le bilan montré à la personne ne dit **rien** des lignes répliquées remplacées (état réel ; à dire par S3b si un
    // profil local peut être perdu ainsi).
    expect(res.message).not.toMatch(/profil|rôle|reglage/i);
    expect(etat(b, 'needs_realign')).toBeNull();
    expect(db().all<{ name: string }>('SELECT name FROM projects').map((r) => r.name)).toEqual(['Alpha']);

    // La copie servie n'avait pas la colonne : elle est recréée par `alignPreparedSchema` (`realign.ts` l. 804-818), qui
    // rejoue la migration du poste **sur les lignes du point**. La colonne n'est donc pas « perdue » : elle est recalculée.
    expect(aLaMigration2(b)).toBe(true);
    // 1. Ligne d'identifiant fixe (rôle système) : `reglage` rempli de nouveau, permissions vidées de nouveau. Inchangée
    //    avant/après sur le poste — parce que la migration la remplit elle-même. État voulu pour S3a (proposition (e)).
    expect(ligne(b, ID_SYSTEME)).toEqual(SYSTEME_A_JOUR);
    // 2. Ligne créée sur le poste à jour, `reglage` rempli (profil créé par l'administrateur) : **la ligne n'existe plus**.
    //    Les lignes d'une table répliquée viennent de la copie servie, jamais de l'ancienne copie du poste.
    expect(ligne(b, 'profil-admin')).toBeUndefined();
    // 3. Ligne d'avant, jamais touchée : présente, permissions inchangées, `reglage` NULL (rôle d'avant).
    expect(ligne(b, 'avant-etroit')).toEqual({ ...AVANT_ETROIT, reglage: null });
    // 4. Ligne d'avant convertie sur le poste en réglage plus étroit : elle **revient avec ses permissions d'avant, plus
    //    larges** que ce que le poste montrait, et `reglage` NULL. C'est l'état du point (qui n'a jamais changé), pas un
    //    droit nouveau ; mais l'écran du poste passe de « profil Lecture » à « rôle d'avant large » sans rien dire.
    expect(ligne(b, 'avant-large')).toEqual({ ...AVANT_LARGE, reglage: null });
    // 5. Ligne d'identifiant fixe créée par la migration et **supprimée** sur le poste : recréée par le rejeu
    //    (`INSERT OR IGNORE`). Bon pour un rôle système nouveau (« Suppression ») ; mauvais pour un exemple supprimé.
    expect(ligne(b, ID_EXEMPLE)).toEqual(EXEMPLE);

    // Le point n'a pas bougé : il décide toujours avec les permissions d'avant.
    expect(lignes(m.point())).toEqual([AVANT_ETROIT, AVANT_LARGE, SYSTEME_AVANT]);
  }, 120_000);

  it('(iii) le point refuse une écriture qui porte un champ qu’il ne connaît pas ; le poste la garde « refusée »', async () => {
    m = await monde({ origine: 'avant', point: 'avant' });
    // Poste à jour de l'administratrice (ses écritures atteignent le contrôle des paramètres, pas un refus de droit).
    const { b: c } = await m.joindre('C', 'a-jour', await m.jeton(m.camille.id));
    await c.call('access.selectAccount', { accountId: m.camille.id });
    const node = (await c.call('sync.node')).node!;
    const qui = { accountId: m.camille.id, accountName: 'Camille', node };
    const idProfil = newId();
    // (a) `access.createRole` avec `profile` : à cette tête le contrat connaît le champ (`api/access.ts` l. 747) et le
    //     gestionnaire le refuse `UNSUPPORTED` (`access/index.ts` l. 85-87). C'est le point d'**aujourd'hui**.
    const opProfil = ecritureFaconnee(c, { ...qui, method: 'access.createRole', params: { name: 'Profil S0D6', profile: { format: 'project-os/access-profile', version: 1, cells: { taches: 'edit' } } }, createdIds: [idProfil] });
    // (b) Clé inconnue du contrat : modèle d'un point **d'avant S1**, dont le schéma strict (`z.strictObject`,
    //     `api/access.ts` l. 740-741) ne connaît pas `profile`. Refus `VALIDATION` au contrôle des paramètres
    //     (`src/backend/api/dispatcher.ts` l. 287-296) : la clé n'est ni retirée ni ignorée, rien n'est écrit.
    const opInconnu = ecritureFaconnee(c, { ...qui, method: 'access.createRole', params: { name: 'Champ inconnu', champInconnuDuPoint: 'x' }, createdIds: [newId()] });
    // (c) Attribution du profil que le point n'a pas : refusée parce qu'elle dépend de la création refusée.
    const opAttrib = ecritureFaconnee(c, { ...qui, method: 'access.assign', params: { accountId: m.lou.id, roleId: idProfil, scope: { kind: 'project', projectId: m.alpha } }, createdIds: [newId()] });

    const res = (await c.call('sync.syncNow')) as { ok: boolean; message: string; sent: number; refused: number };
    // Le poste n'est pas arrêté : la synchronisation aboutit et dit trois refus.
    expect(res).toMatchObject({ ok: true, sent: 0, refused: 3 });
    expect(res.message).toContain('3 refusées par le point');
    // Le poste garde chaque écriture au journal, « refusée », avec le motif du point (`sync/service.ts` l. 2959).
    expect(ecriture(c, opProfil)).toEqual({ state: 'refused', reason: null, error: JSON.stringify({ code: 'UNSUPPORTED', message: 'Les profils de droits ne sont pas encore disponibles dans cette version.' }) });
    expect(ecriture(c, opInconnu)).toEqual({ state: 'refused', reason: null, error: JSON.stringify({ code: 'VALIDATION', message: 'Paramètres invalides.' }) });
    expect(ecriture(c, opAttrib)).toEqual({
      state: 'refused',
      reason: null,
      error: JSON.stringify({ code: 'NOT_FOUND', message: 'Refusée : l’opération « access.createRole » de ce poste dont elle dépend a été refusée au point (Les profils de droits ne sont pas encore disponibles dans cette version.).' }),
    });
    // Au point : aucun rôle, aucune attribution orpheline ; les trois refus sont au journal du point.
    const pdb = m.point().requireSession().db;
    expect(pdb.all(`SELECT id FROM access_roles WHERE name IN ('Profil S0D6', 'Champ inconnu')`)).toEqual([]);
    expect(pdb.all(`SELECT id FROM access_assignments WHERE role_id = ?`, idProfil)).toEqual([]);
    expect(pdb.all<{ status: string; code: string }>(`SELECT status, code FROM sync_authority_log WHERE id IN (?, ?, ?) ORDER BY rowid`, opProfil, opInconnu, opAttrib)).toEqual([
      { status: 'refused', code: 'UNSUPPORTED' },
      { status: 'refused', code: 'VALIDATION' },
      { status: 'refused', code: 'NOT_FOUND' },
    ]);
  }, 120_000);
});

describe('S0-D6 (v) : cas inverse, le point a la migration, le poste non', () => {
  it('jonction d’un poste d’avant sur un point à jour : refusée, « version plus récente »', async () => {
    m = await monde({ origine: 'a-jour', point: 'a-jour' });
    const err = await m.joindre('Ancien', 'avant', await m.jeton(m.noor.id)).then(
      () => null,
      (e) => e as { code?: string; message?: string; details?: unknown },
    );
    // Refus voulu. Il vient de la restauration de la copie servie (`src/backend/modules/backup/archive.ts` l. 791-797, `migrationCompatibility`),
    // avant toute ouverture ; `src/backend/db/migrations.ts` l. 42 est le même refus, à l'ouverture d'un espace.
    expect(err).toMatchObject({
      code: 'WORKSPACE_TOO_NEW',
      message: 'Cette sauvegarde provient d’une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer.',
      details: { unknownMigrations: [MIGRATION_2] },
    });
  }, 120_000);

  it('point mis à jour après la jonction d’un poste d’avant : le tirage continue, le réalignement est refusé, la copie d’avant est gardée', async () => {
    m = await monde({ origine: 'avant', point: 'avant' });
    const { b: o } = await m.joindre('O', 'avant', await m.jeton(m.noor.id));
    await m.redemarrerLePoint('a-jour');
    // Le point à jour : sa propre migration a rempli la ligne d'identifiant fixe, sans écriture distribuée aux postes.
    expect(lignes(m.point())).toEqual([{ ...AVANT_ETROIT, reglage: null }, { ...AVANT_LARGE, reglage: null }, EXEMPLE, SYSTEME_A_JOUR]);
    // Le poste d'avant synchronise encore (rien ne le refuse) et garde ses lignes d'avant : il décide **localement** avec
    // les permissions d'avant, plus larges ; le point, à jour, décide avec le réglage (conception § 2.5, limite écrite).
    expect(await o.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(lignes(o)).toEqual([AVANT_ETROIT, AVANT_LARGE, SYSTEME_AVANT]);

    await m.a.call('access.unassign', { id: m.assignBeta.id });
    expect(await m.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await o.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; needsRealign?: boolean; message: string };
    // Refus voulu (jamais une copie plus récente ouverte par un logiciel d'avant) ; la personne lit le motif.
    expect(res).toMatchObject({ ok: true, realigned: false, needsRealign: true });
    expect(res.message).toContain('réalignement refusé : Cette sauvegarde provient d’une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer. L’espace précédent a été rouvert.');
    expect(etat(o, 'needs_realign')).toBe('1');
    expect(aLaMigration2(o)).toBe(false);
    expect(lignes(o)).toEqual([AVANT_ETROIT, AVANT_LARGE, SYSTEME_AVANT]);
    // État réel, hors de cette étude (zone SD) : la copie d'avant, gardée, tient encore les lignes du projet retiré
    // tant que le poste n'est pas mis à jour (le retrait d'accès, lui, a été tiré et appliqué).
    expect(o.requireSession().db.all<{ name: string }>('SELECT name FROM projects ORDER BY name').map((r) => r.name)).toEqual(['Alpha', 'Beta']);
  }, 120_000);
});
