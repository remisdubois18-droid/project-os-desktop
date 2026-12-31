/**
 * Migrations livrées figées. Une migration incluse dans une version diffusée n'est jamais modifiée (règle de
 * `src/backend/db/migrations.ts`) : un espace qui l'a déjà appliquée ne la rejouerait pas, et le schéma divergerait
 * sans erreur. Ce test rejoue chaque migration sur une base factice, enregistre le SQL exécuté et compare son empreinte
 * à la valeur figée lors de la diffusion. Pour changer un schéma : ajouter une nouvelle migration. À chaque nouvelle
 * diffusion : ajouter ici les migrations qu'elle contient. Règle 11 des chantiers : une migration est figée dès son
 * intégration, avant même d'être diffusée (liste `INTEGRATED`).
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Db } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { encodeStartRank } from '../../src/backend/modules/core/migrations';
import { allJsonGuards } from '../../src/backend/workspace/json-guards';
import { chainHash, extendEventChain, payloadHash } from '../../src/backend/workspace/event-chain';
import { markProjectsKeyDue } from '../../src/backend/workspace/project-keys';
import { frozenDefaultListId } from '../../src/backend/modules/checklists/migrations';
import { cutStartName, planStartColumns, startColumnId, startViewsOf } from '../../src/backend/modules/boards/migrations';

/** SQL exécuté par une migration (texte seul, espaces normalisés ; les paramètres ne comptent pas). */
function recordedSql(up: (db: Db) => void): string {
  const statements: string[] = [];
  const db = {
    exec: (sql: string) => void statements.push(sql),
    run: (sql: string) => {
      statements.push(sql);
      return { changes: 0, lastInsertRowid: 0 };
    },
    get: () => undefined,
    all: () => [],
    transaction: <T>(fn: () => T): T => fn(),
    inTransaction: true,
    path: ':memory:',
    close: () => undefined,
  } as unknown as Db;
  up(db);
  return statements.map((s) => s.replace(/\s+/g, ' ').trim()).join('\n');
}

/**
 * Variante qui compte aussi les lectures (`get`, `all`) : une migration de données qui ne fait que lire puis écrire
 * ligne à ligne (par exemple une copie filtrée) a sinon une empreinte vide sur la base factice (MC32-M-3). Les tables
 * interrogées dans `sqlite_master` y sont dites présentes, les autres lectures ne rendent rien.
 */
function recordedSqlWithReads(up: (db: Db) => void): string {
  const statements: string[] = [];
  const db = {
    exec: (sql: string) => void statements.push(sql),
    run: (sql: string) => {
      statements.push(sql);
      return { changes: 0, lastInsertRowid: 0 };
    },
    get: (sql: string) => {
      statements.push(sql);
      return /sqlite_master/.test(sql) ? { present: 1 } : undefined;
    },
    all: (sql: string) => {
      statements.push(sql);
      return [];
    },
    transaction: <T>(fn: () => T): T => fn(),
    inTransaction: true,
    path: ':memory:',
    close: () => undefined,
  } as unknown as Db;
  up(db);
  return statements.map((s) => s.replace(/\s+/g, ' ').trim()).join('\n');
}

export function migrationReadFingerprints(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const mod of BACKEND_MODULES) {
    for (const m of mod.migrations ?? []) out[m.id] = createHash('sha256').update(recordedSqlWithReads(m.up)).digest('hex');
  }
  return out;
}

/**
 * Empreinte du texte de la fonction `up` (espaces normalisés), pour les migrations de données : sur la base factice,
 * une boucle sur des lignes lues ne s'exécute pas, et ni ses lectures ni ses écritures ne sont comptées (MC33-M-7).
 * Le texte est celui que rend l'outil de test après transformation du TypeScript : une montée de version de cet outil
 * peut changer l'empreinte sans changement de la migration ; on le vérifie alors à la main avant de mettre à jour.
 */
export function migrationSourceFingerprints(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const mod of BACKEND_MODULES) {
    for (const m of mod.migrations ?? []) {
      out[m.id] = createHash('sha256').update(m.up.toString().replace(/\s+/g, ' ').trim()).digest('hex');
    }
  }
  return out;
}

export function migrationFingerprints(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const mod of BACKEND_MODULES) {
    for (const m of mod.migrations ?? []) out[m.id] = createHash('sha256').update(recordedSql(m.up)).digest('hex');
  }
  return out;
}

/** Migrations diffusées dans l'installateur 0.3.0 (commit ce677f3, 2026-09-27) : empreinte du SQL exécuté. */
const FROZEN: Record<string, string> = {
  'core.0001_init': 'd6698ca2a59a50541e70aa4ce6d86fa5f112dbc096304f42ab9070d560bd54a9',
  'core.0002_project_migrations': '30290c41e4cfdbb86e55c57e06c3c0b8218b384a2a1e65e1f6c69feef9588a68',
  'core.0003_phases': '56ca5697509ddc0e1611930ed6b0e9ac5423125c28138bb19c475df593d44760',
  'core.0004_baselines': 'c67b149a744953fb389a3bba14e99398a2450b391aa7cd408adf46b53f93d4a9',
  'core.0005_method_deprecation': 'fd98791c9e86a5d9f2430413d9db8dae80ac66dbc6295c6738a681fe1a4e01fc',
  'core.0006_phase_planning': 'bfbd3a2b33ac36c5b88c14b1bdcc635664a438565cc9e7a6b0087ebdaefa9c62',
  'meetings.0001_init': '2d802e8fa3be9a6e398f82574bdd8bddf4fd21564e06471907ed1473fff7cbdf',
  'documents.0001_init': 'a24004e2cbb79d53bbd0fd1c3ee52f822f0a4c5683107eaf658ae286b8839cd2',
  'documents.0002_bibliotheque': '49fd2347880ccf0ede364798487711126a5458c365ea69544a7822e55aea15ae',
  'finance.0001_capacities': '2b10df317a82d2bce4f7c14393034b9bf77c715706476453f558a728ed71f5e8',
  'portfolio.0001_capacities': '05bb02372e675a4ab328f802a83adf6f7a2cd4c1accabdfbc86901da3396431e',
};

/**
 * Migrations diffusées dans l'installateur 0.4.0 (2026-09-27 ; commit de construction : `docs/VERIFICATION_WINDOWS.md`),
 * figées dès leur intégration (revue C-I-17).
 */
const RELEASED_0_4_0: Record<string, string> = {
  'documents.0003_portee': 'd1f10b4cf272d0685fe71503582e7e6969ccbbab1779dd7eb027ba9fbe0f29e8',
  'imports.0001_batches': '1b1465d645eafb609ce379abff952612c01161ed5f141b1604f29ebb4aa919dc',
  'extensions.0001_registry': 'e4e2ddf3716ff9e092e66ff0a4ec1c64d8abda19a1bdd22a8b41b73d351557d2',
  'finance.0002_capacity_unit': 'fce26f2291746d6669208cc2f80d6d7023b8938e139efd98d0efe4c2911c6a97',
  'connectors.0001_init': '0230039fe2217e64fc513b131f29f43c92f7d9017aa3101b06f7007daa8a4f35',
};

/** Migrations intégrées à l'assemblage depuis 0.4.0, pas encore diffusées : figées dès l'intégration (règle 11). */
const INTEGRATED: Record<string, string> = {
  // Moment C du chantier M (2026-09-28 ; demande M-3).
  'providers.0001_init': '56ea9dc245109f69c37be6351d16544343dcf242bc1cb95366c9c4a32f54c29a',
  'connectors.0002_transport_politique': 'e9cd78fd8af1d89918e9d108dc223acf0d08ff22f3b064cef533a45a5dc40498',
  // Moment C du chantier N (2026-09-28 ; relances 1 à 4, migration inchangée depuis la relance 1).
  'extensions.0002_code': '878118cc62c4f7db7271e8106a5f0c6e9a13cfc533cc90a0ebea37dc04bb88ca',
  // Moment C de la mission 2 du chantier N (2026-09-28 ; demande N-5 (3), commentaire SQL laissé tel quel).
  'extensions.0003_x3': '8244d8e2386cbdb0279df6ca80066840906e38bc81d54fae8de963f012be853a',
  // Moment C de la mission 2 du chantier M (2026-09-28 ; demande M-5).
  'recordings.0001_init': '8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5',
  // Moment C de la mission 2 du chantier G (2026-09-29 ; packs d'éléments, EC-39).
  'packs.0001_versions': '7e4d58fa58ecf4d521d7455c9bb62d7b1d0d25280f68c62877efbd4002f88661',
  // Pré-câblage P3-6 de la coordination (2026-09-29 ; propositions de modification et de transition, puis revue).
  'core.0007_proposal_kinds': 'ed0e5029d44cbe368e27ae96dd9fa84884cc76981bf72a98d08cc107ca24d051',
  'core.0008_proposal_decision': '0abedf8c2a105e7c184667f05dbe37d28b83fd2e16922e5b2de8f581b903f27e',
  // Moment C de la mission 3 du chantier M (2026-09-29 ; capture du micro, point 1).
  'recordings.0002_captures': 'fe276caecc5cd2a3978f16ab11e82dc3dd6cca4f134d5f7ac76822c57176a5d4',
  // Moment C de la mission 3 du chantier N (2026-09-29 ; exécutions planifiées et panneaux, après la relance 1).
  'extensions.0004_schedule': '872c489474142bd0bb930aa9e865f4956a20a5b14c8649ea7382e55231ae501d',
  // Moment C de la vague 7 (2026-09-30) : accords propres au poste (N, EC-46) ; provenance d'un pack (G).
  'extensions.0005_station_grants': 'a061e9db259a3e4e8a988df8586a474ba235db6fd5d40df008cee89d0793bd29',
  'packs.0002_source': '365fb130f2e51bc4cdd723bfdb2e523578562188f48f49d1e2b114cb3d0c455e',
  // Moment C du 2026-09-30 soir (K, M, O, R)
  'connectors.0003_messagerie': '9864f7af6fe33b56c92c10ee7698a6616acd6c2ef51ca86c7187b1f9fd8fe929',
  'core.0009_project_roles': 'dadba74cf10472c99c772ef5033c1e5d16a71f14bfd2226e50a9e2d3d0334706',
  // Moment C du 2026-09-30 soir (N) : planifications propres au poste.
  'extensions.0006_station_data': 'e27f4181a056d6cc45bd0410bd501800a46dd5efb341c83191ac5967ce4a70b7',
  // Moment C MC30 (2026-10-02, M : K-14 étape 0) ; ajoutées au moment C MC31 (MC31-M-5).
  'recordings.0003_author_account': '44b3d7d5b8ed5e0d218e72a8d16fed29d96bccf3433872a6eb87e402bcaf872b',
  'recordings.0004_excerpts': '3a6698bf500863ca5509dce0cd30b48ccc2642045ecb03124c7831e1fcf61a2e',
  // Moment C MC31 (2026-10-02, K) : compte emprunté lu au journal de réception (EC-56, EC56-1) ; relevé des numéros retirés (K14L-2).
  // Moment C MC34 (2026-10-02, M : lot K-14) : citations anciennes copiées (empreinte d'écriture vide sur la base factice :
  // protégée par ses empreintes de lecture et de texte ci-dessous) ; tables du partage des transcriptions.
  'recordings.0005_old_excerpts': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  'recordings.0006_shares': 'b021fecc68f11c51e19a7bf4497dcd01e1371ba32c6439c0d0d3f8b74c65e5b6',
  // Moment C MC35 (2026-10-02, K) : empreinte épinglée du certificat du point, gardée avec son adresse (O-3).
  // Moment C MC38 (2026-10-03, K) : contenus partagés côté poste (dépôts, premières attentes des copies, derniers essais de la file).
  // Moment C MC73 (2026-10-05, U, lot U3) : préférences d'interface par compte, modèles d'équipe, fait du module et
  // préférences gardées sur le poste ; aucune lecture de table (empreinte « lectures » identique). Limites écrites au gel :
  // `ui_meta` propre au poste (MC72-U-2) ; une colonne de compte refusée par K se corrigerait par `ui.0002`, jamais ici.
  'ui.0001_preferences': '3c852880c04e4d0329a7145f46ca3648822d263e6e5669023234f20b2032f899',
  // Moment C MC88 (2026-10-06, N) : exécutions et journal des appels propres au poste (R-48) ; déclencheurs « aucune
  // suppression » retirés pour le retrait générique (`extension_calls_no_update` gardé ; réserve MC88-N-1).
  'extensions.0007_station_runs': 'f37623fde8caa5318da158fdc9729de339387b25d3cc5785bc6fb46ddd218da5',
  // Moment C MC90 (2026-10-07, M) : `connector_syncs_no_delete` retiré pour le retrait générique des tables propres
  // au poste (MC88-M-1, reprise locale).
  'connectors.0004_station_syncs': '3701d4e48fa3abd370ac91d71b89c136d9822ced35f489a8f88e7f7fcff67582',
  // Moment C MC91 (2026-10-07, N puis M) : déclencheurs « aucune suppression » rétablis après le retrait générique
  // robuste de K-L1a ; `CREATE TRIGGER IF NOT EXISTS`, aucune lecture préalable (empreinte « lectures » identique).
  'extensions.0008_station_no_delete': 'fa84d6a0f4c25b807ca311fa90e1288b770bd77cac327284b2a6e3dd48b7aa6c',
  'connectors.0005_syncs_no_delete': '3ed40b30a7feec2d8457d5f4c6d1a6419ef42c7586db8eafc7335f6425fece28',
  // Moment C local (2026-10-07, K, bloc L1 « état initial réduit ») : contexte `scope` et projet par plage dans le
  // relevé des lignes retirées ; INSERT SELECT dans le même `exec` (empreinte « lectures » identique).
  // Moment C local (2026-10-08, K, suite L1 « tirage filtré par compte ») : mémoire des portées d'objets du journal
  // du point, propre au point (table station) ; CREATE TABLE simple, aucune lecture préalable.
  // Moment B local (2026-10-08, O, lot L6-c) : sauvegarde planifiée du point ; ALTER TABLE additifs, aucune lecture.
  // Moment C local (2026-10-08, coordination, sous-lot L5-1, gel L5-0 REP-20261008-1715 §D1) : extrémités de
  // remplacement des liens — reconstruction de `links` (`to_id` sans clé étrangère) et table `link_ends` posée et
  // retirée avec son lien ; INSERT SELECT dans le même `exec`, aucune lecture préalable (empreinte « lectures » identique).
  'core.0010_link_ends': 'c9c954433a411d69e23ef3a86c00e76ad247c22eb745273893d2efe6b2ab9d71',
  // Moment C local (2026-10-08, K, lot L4.1 « réunions invitées ») : `account_id` NULL sur meeting_participants,
  // sans REFERENCES vers access_accounts ; ALTER + CREATE INDEX, aucune lecture (empreinte « lectures » identique).
  'meetings.0002_participant_account': 'c2d309786a65cff392ca9a9b117bb8f99756c2cdab8b1d62564e4ade34ea7feb',
  // Moment C local (2026-10-09, K, lot L4.7 « pièces jointes par empreinte ») : `project_id` sur
  // `meeting_attachments` (clé (empreinte, projet) du contenu, remplie depuis meeting_details/items), index sha256
  // ; ALTER + UPDATE + CREATE INDEX dans le même `exec`, aucune lecture préalable (empreinte « lectures » identique).
  'meetings.0003_attachment_project': '3843ae1955d1d61ec4b4e0feffa6f5f56b798d324d3b0bae7d8d27989dd41cb2',
  // Moment C local (2026-10-10, coordination, chantier partage CH-P3, commit `5a288f35`) : réglage responsable de
  // conservation automatique des partages — `recording_share_auto_retention`, table répliquée ; CREATE TABLE simple,
  // aucune lecture (empreinte « lectures » identique).
  'recordings.0007_share_auto_retention': 'ab75220eae9ba5e24cf2db0fcdee8763c15c37bf20467b7099b5c74802b2d773',
  // Moment C local (2026-10-10, coordination, chantier partage CH-P1, EC-54) : brouillons d'extraction propres au
  // poste — `recording_extractions` gagne `state` et `drafts` ; deux ALTER TABLE additifs, aucune lecture.
  'recordings.0008_extraction_drafts': '0c06cd43eee0b1216a83c8485cda94652ba9b538f88db01ab4dda47ef79f12f0',
  // Moment C local (2026-10-10, coordination, chantier partage CH-P1, EC-54) : issue `drafted` des envois
  // d'assistant — `provider_runs` (propre au poste) reconstruite sans perte ; INSERT SELECT dans le même `exec`,
  // aucune lecture préalable (empreinte « lectures » identique).
  'providers.0002_run_drafted': 'd01c633bc1d893931a2be13563ced384831681ddfe11748de56512132f8a140e',
  // Tranche CF0 (fiche `connecteurs-familles` §2.19, M, entrée de l'intégrateur) : barrière de version des familles de
  // connecteurs — CREATE INDEX IF NOT EXISTS seul, aucune lecture (empreinte « lectures » identique).
  'connectors.0006_barriere_familles': 'ce15218b599830aac3d4c9a0a284ae32a8f3505e6f95dacc0c868898303c02c4',
  // CONN-M365 (2026-11-18, D-253 ; passage borné du moment A) : comptes Microsoft 365 du poste (sans jeton) et trace de leurs
  // envois — CREATE TABLE, index et déclencheurs d'immuabilité seuls, aucune lecture (empreinte « lectures » identique).
  'connectors.0007_microsoft_365': 'c5e29f67680fb61a00c307d224c0be2f82bffec6e2ab84d73a92986890f86f2c',
  // CONN-M365, relance 1 (2026-11-18) : identifiants de l'événement Outlook créé par une invitation, dans la trace de l'envoi —
  // deux ALTER TABLE ADD COLUMN seuls, aucune lecture (empreinte « lectures » identique).
  'connectors.0008_m365_evenement_cree': '7de9d8c20a3680448c0905adeea04d3170eebb96f8d8dad07aa4941503bb666e',
  // CONN-M365-2 (2026-11-18, D-256 ; passage borné) : nom, taille et empreinte de la pièce jointe à un courriel, dans la trace de
  // l'envoi — trois ALTER TABLE ADD COLUMN seuls, aucune lecture (empreinte « lectures » identique).
  'connectors.0009_m365_piece_jointe': '4125f0bb1d15f4762aeb3382f5cc93db239c9fcd2b400b315c4b184d6efb28eb',
  // CF-COURRIEL-SUITES (2026-12-04, D-280 ; passage CH-304) : nom, taille et empreinte de la pièce jointe à un message de la
  // messagerie du projet, dans la trace de l'envoi — trois ALTER TABLE ADD COLUMN seuls, aucune lecture (empreinte « lectures » identique).
  'connectors.0010_mail_piece_jointe': '09b71a5bfddb63c297794449db990b03b259a7167747de2c578afde108441b89',
  // Mandat D-288, vague 10 (CH-383, envois) : colonne `meeting_id` et index sur `connector_mail_sends` (ajout seul, DDL seul).
  'connectors.0011_mail_envoi_reunion': '7008cdee79372464d800ff730044f43b559237a0db38c2e3fc1d737a61ddc50c',
  // Tranche T0 (fiche `assistants-projet-admin` v8, COORD) : traces des demandes aux assistants — `provider_runs` (propre
  // au poste) reconstruite, colonnes copiées par leur nom ; INSERT SELECT dans le même `exec`, aucune lecture préalable
  // (empreinte « lectures » identique).
  'providers.0003_runs_scope': '9f01fbc99b1e9765b2d59ce305bd6a082c8675a131e1c7cb00eb679ff46619f1',
  // Tranche T6 (fiche `assistants-projet-admin` v14.2, AP) : `provider_answers`, table propre au poste, sans clé étrangère
  // ni colonne `project_id` (R-REC) ; CREATE TABLE et CREATE INDEX seuls, aucune lecture (empreinte « lectures » identique).
  'providers.0004_answers': 'c36111f206a6b330ef289f8f359896a51773185000644477b3abb1eb3d3536ff',
  // AP-T15 (2026-11-18, D-253) : réglage des données envoyées à l'IA et accords par classe, propres au poste.
  'providers.0005_data_settings': '69b0167db69b151f4886b1bce6ef4be65ec8360c979dd74a7c26c7f2c562cbf3',
  // RES-PERS (2026-11-18, D-253) : liste des personnes de l'espace et écritures reconnues, propres au poste.
  'people.0001_init': '6a4f3e785b87f5bdafbfc060e5c8d5e2fc7293cc5f3dba93c4e65e12a34da5b3',
  // IA-ANON (2026-11-18, D-256) : marques « rempli par l'assistant », propres au poste (demande D1 de la fiche).
  'providers.0006_fills': '423c69d67f71a52309cc52e740bd5cf499a506ae596d93ddde3caa04579a107d',
  // IA-ANON relance 1 (2026-11-19, D-256) : trace des demandes de formule, sans contenu, propre au poste (demande D10).
  'providers.0007_formula_runs': 'b47c0bd1b61c4e518db496888404dc43431672f5c70cd485d58553156927008d',
  // AP-FIN-B2 (2026-12-05, D-282) : classes parties nommées dans la trace d'un envoi réussi de l'assistant Projet, une colonne ajoutée (`ALTER TABLE`, DDL seul).
  'providers.0008_runs_classes': '2621253dc36dfdb764d96325525daafe7e0f84ea1eb32d470f82d37a47985e31',
  // US-043 (2026-12-15, D-346) : vérifications complètes d'une connexion d'assistant, table propre au poste en ajout seul (DDL seul).
  'providers.0009_verifications': '78215247d1a24da8601674ef678a52967007cf2fb0f76e43e141d15f64c6c9a6',
  // RES-PERS2 (2026-11-18, D-256) : refus de fusion mémorisés (« deux personnes différentes »), propres au poste (demande 1).
  'people.0002_distinct': 'e1bdc132aca83083603ec4fe4a921d3d4547230833d9a188c00b0dfd05cd91c2',
  'people.0003_account_links': 'f960e37255a70024c64ec6683a5a36eae32c71134741a33bfa781f2dd475376f', // EQUIPE-DROITS 5 (2026-12-01, D-274) : historique du lien personne-compte, propre au poste.
  // BAO-5 (2026-11-19, D-259) : taux des personnes et affectations des éléments à plusieurs personnes, propres au poste.
  'resources.0001_init': 'fe47c645d95a938851373907b5df37c6dfc73e7d1b627644ec2bc36990b7c595',
  // BAO-21 (2026-11-19, D-259) : marque « vu » de « Pour vous », propre au poste et au compte (ajout seul).
  'activity.0001_seen': 'a612d58b4c867ac60f56df24d745dce427a5268b930cbeac33a92b7a582c4974',
  // BAO-21 étape 3 (2026-11-27, D-274) : circuit de visa d'un document, tables répliquées de portée projet (ajout seul).
  'docreviews.0001_init': '8acd0e06bb42cfb7df232440f525378625a3963c287eda1564a87498236e36a6',
  'docreviews.0002_visa_releve': 'c368b24450e36d8a9af040b23ddf916bffd565f134752c4815289d4d6efafcbf',
  // D-610 (2026-12-24) : relecteurs l'un après l'autre, une colonne ajoutée.
  'docreviews.0003_un_par_un': '55938f5f1a653e6a613ae68da6591e3c9c1fedc8e3d40ed8c77fa179fa5d38d5',
  // Moment C de la coordination (2026-10-25) : migrations intégrées non encore figées (règle 11), relevées par SD (demande 23).
  'recordings.0009_audio_purge': 'd187898b75bc29d7c6a12844dc4c33d13004a5bbb709227c6ee157d8dc50ca84',
  // Moment C de la coordination (2026-10-25, 05:34Z) : stu-T4 (migration réservée par REP-20261025-POINT-0158 §3).
  'core.0011_method_derivation': '32ad2226eabffbe4ba252b3a6b380d4c6767d1ca52242b85548659713b34f526',
  // D1A (2026-10-28) : colonne `items.rank` (ordre manuel des cartes), règle 11.
  'core.0012_item_rank': '9ee25303b365136556b6ed72fcb7ad552277af290674987ddc60d673241820fd',
  // A5 (2026-10-29) : colonne `projects.deleted_at` (projet supprimé), une instruction, aucune lecture ; figée dès l'intégration (règle 11).
  'core.0013_project_trash': '1c7a42d6b4fcfae69e2ff0e4295e09c3adbc53a23210a54b17904f33910187b1',
  // SM-11 (2026-11-08) : table des brouillons archivés, quatre colonnes facultatives, déclencheur d'immuabilité complet ; DDL seul, aucune lecture ; à sens unique (D-139) ; figée dès l'intégration (règle 11).
  'core.0014_method_draft_archive': '084c7f8b672789d73107e61aebcf24c59d2080b993a2d9ac815eb274cd8df04e',
  // SM-14 (2026-11-10) : colonne facultative `milestone_decisions.point_key` (identifiant du point d'étape décidé), une instruction, aucune lecture ; figée dès l'intégration (règle 11).
  'core.0015_decision_point_key': '0b9385d503edbae3eb11d5f42f0372e063a086d932537152733d2d6c796bd7f4',
  // SM-17 (2026-11-10) : colonne facultative `items.method_element` (identifiant du document attendu que porte l'élément), une instruction, aucune lecture ; figée dès l'intégration (règle 11).
  'core.0016_item_method_element': '809ca7e8626372f29d3d5bd9b5dabdd4e44cce73605a68e20e68ee5973355b2f',
  // SM-26 (2026-11-11) : table `migration_resolutions` (décisions sur les éléments restés derrière un projet au changement de version), en ajout seul, DDL seul, aucune lecture ; figée dès l'intégration (règle 11).
  'core.0017_migration_resolutions': 'c5d625b960c4e7b30fc6ff3e58d0cd39687dea1128546e83bbbe594baf53f3bf',
  // GANTT-LIENS (2026-11-19, D-258) : type de lien et décalage en jours, deux colonnes facultatives de `links` (DDL seul, aucune lecture).
  'core.0018_link_timing': 'a2ca88221bfe584e65ed50ac8596fa31d4965ee82dda876b5816edaa8750eedf',
  // BAO-2 (2026-11-19, D-259 ; demande 5) : élément parent `items.parent_id` et son index (DDL seul, aucune lecture).
  'core.0019_item_parent': 'e1725e4c86eaa0118605cea4e9951ffad3454745fa50b5c758c1592e6b535f1e',
  // COM-1a (2026-10-25) : table des communications d'un projet, DDL seul (`project_id` nullable) ; figée dès l'intégration (règle 11).
  'communications.0001_init': '96384e19d8a889c4e832b129a0e8af9b01ee8de3e36f0d171bee172f0c3dfee2',
  // D-624 (2026-12-26) : modèles de messages communs à tous les projets, table neuve (DDL seul).
  'communications.0002_message_templates': '425b17fe8171b9c73a838e986b0ad565773ca9a901de56ad345f2e51f1fea9d8',
  // D-660 (2026-12-27) : modèle de message proposé à l'équipe, une colonne de plus.
  'communications.0003_message_template_team': 'd209863b3cc17b9a2cea22794c3755a34636ce8edd267862924f43a849ac0adb',
  // P4a (2026-10-25) : correspondances d'import enregistrées par nom de colonne (table `import_mappings`, additive).
  'imports.0002_saved_mappings': '203bb1ecbc152eb99111b47852d383de255cf8fc8bc83ad739e58a712f232fab',
  // Mandat D-288, vague 11 (CH-388, x-c-connecteurs) : numéro de la ligne retenu (deux colonnes de `import_rows`, ajout seul).
  'imports.0003_numero_de_la_ligne': 'bb858f682b263115cc1a09b227f2bfefa0eb21ff922fbe430ba833015d7a4b2b',
  // D-424 (2026-12-17, DATA-N08) : bilan des liens d'un lot d'import, une colonne facultative de `import_batches` (DDL seul, aucune lecture).
  'imports.0004_liens': '6c8b217acc060155e297c1ab0ae740ea19c6488df656de0ed254d2aa826463dd',
  // P3b (2026-10-25) : table répliquée `checklist_items` (liste à cocher libre d'une action), règle 11.
  'checklists.0001_init': 'cb28144e53c15b2a25615ee5edbf68171cbadca875ecf5e349f16697a6da281c',
  // DOC-1a (2026-10-27) : projet des versions de document (fichiers gérés) rempli sous déclencheur levé puis recréé, et base de
  // la copie de travail (table propre au poste) ; figée dès l'intégration (règle 11).
  'documents.0004_replication': '97e1b9cc834f4980c6f628e625e528abcee174d1a66332be841a88d61aaa9912',
  // SM-19 (2026-11-11) : lien d'un modèle à un document attendu, table neuve (DDL seul) ; figée dès l'intégration (règle 11).
  'documents.0005_modele_document_attendu': '15136ba37b400c1d9559c6265765cc759ca622af8223c38af48edbaed9eb5cb8',
  // D-377 (2026-12-17) : marque « venu d'Internet » d'un document, table propre au poste créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'documents.0006_marque_origine': 'bbb9128364a9eaef072221c1ed5063c50b48b7ed089640ad288b02d149fafd5c',
  // ATQ-02 (2026-12-21, audit du 21/12) : marque « venu d'Internet » d'une version de modèle, table propre au poste créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'documents.0007_marque_origine_modeles': '8d782fc233aa79f40db3070799ecb35013be91b305a5816617b40f7318a05291',
  // D1B (2026-10-28) : colonnes du tableau Kanban, trois tables répliquées créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'boards.0001_init': 'f8bf266efb3e1547915a76fc7cde192083ec0c4e3392919164acc2ff54c977b3',
  // D2a (2026-10-28) : étiquettes d'un projet, deux tables répliquées créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'labels.0001_init': 'f69fa13377260281e6fff9534613b52df219b6e6d56a09f80cc3bd8b08840800',
  // D2a (2026-10-28) : limite de cartes d'une colonne du tableau Kanban, une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'boards.0002_board_limits': '66550a7f61de3eac868e9d2af92bf2f7dbd0920c5571d7afaa5234220ec443ab',
  // D3 (2026-10-29) : case « Terminé » d'une carte du tableau Kanban, une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'boards.0003_board_done': '50b1a3e9b297e8e603f34900afa43b7061883bd6770a26ed45416f039608baf6',
  // K-LIBRE (2026-10-29) : colonnes de départ des tableaux à étapes (lignes insérées ; le DDL est vide, les lectures et le texte sont figés plus bas) ; figée dès l'intégration (règle 11).
  'boards.0004_free_columns': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  // T4a (2026-10-30) : cartes archivées du tableau Kanban, une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'boards.0005_archived_cards': 'fe9f2134491d753b3612712f4024b3c91e32327ec388720249536c86c952c7c4',
  'boards.0006_archived_columns': '4c233192af7c9a35eb0d2f633e968848ddd0d9e5410ea7a99754d6cf0f91f212',
  'boards.0007_intake_column': 'c5ee0f99b78e71e4c343d91157e152f46881ed7fcb5567acefd7552ba048f494',
  // T5b (2026-11-02) : modèles de carte du projet, trois tables répliquées créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'boards.0008_card_templates': '095f96e469f6487d5a8472ae185dcd8363c6595eccbcfe24ba44baa07110c2d5',
  // l3-6 (2026-12-08, MANDAT-AUTONOMIE, D-293 Q28) : choix « le statut suit la colonne » par projet, une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'boards.0009_status_choice': 'efa59f021fe2a780e2b13f943110f3264c5f68d4a30bf37c25a1b495e83e0aec',
  // D-551, D-552 : présentation du tableau, couvertures et affichages gardés.
  'boards.0010_look': '86eeb01ad1040cf6b54c6ab0aadd525573f512d49e138b094e2bd34c8e5514a4',
  // D-606 : tableaux ajoutés à un projet, une table créée vide.
  'boards.0011_extra_boards': 'd608671d1dadb3af0cdfe7cb8834f344f727ab766986f736c0a09d37b6fc202e',
  // D2B (2026-10-28) : commentaires libres d'une carte, une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'comments.0001_init': 'f16d89328a5aeed1862ac8b4ee3d2b5d10423b7de014da6e27a3deb87bd49af0',
  // D-726 (2026-12-27) : endroit commenté d'un PDF ou d'une image, quatre colonnes facultatives (DDL seul, aucune lecture).
  'comments.0002_place': '2030a1fbac5ad74db8baebdf7b4ddd788e1dcc4d90b5b8988f7245f5e89303bb',
  // D-1390 (2026-12-30) : réponse à un commentaire, une colonne facultative ; fil réglé et commentaires connus à ce moment, une table créée vide (DDL seul, aucune lecture).
  'comments.0003_fils': '6871ecc7e4d289476278ad12960583c255f3ee241a5ef576756fef7cd1261681',
  // D2B (2026-10-28) : pièces jointes d'une carte, une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'cardfiles.0001_init': 'd07725fbbedc2a1982f95ad9435a1bd2f836a74e54a04dbb263c86df6595e3ad',
  // T11a (2026-11-02) : boutons du Kanban, interrupteur de pause, exécutions ; trois tables répliquées créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'automations.0001_buttons': 'c23bcc1b60b0c2981202dad9523cd24129fc431f28be41b0a3fd78cec211f279',
  // T11b (2026-11-03) : échéance qui se répète, séries et occurrences rangées ; deux tables répliquées créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'automations.0002_due_repeats': '8301594d3e6ffcd55efd77dfde253ed5bdc1f3dcad99259f347306f97a777efa',
  // T11c (2026-11-03) : cartes qui se répètent à l'ouverture du tableau ; une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'automations.0003_card_repeats': 'd957d93174492edee2ca9445fdf3c63fd9b8f3b38ac002c3208d6ca8f3ea3dfd',
  // CAL-l (2026-11-09) : barrière de version des répétitions « jours de travail » ; un index, sans table ni colonne ; figée dès l'intégration (règle 11).
  'automations.0004_barriere_jours_travail': '3e16748554962b17117013dd681e7a7b3d098b8c1fd9b9610bdb3998131b91d7',
  // D-564 (2026-12-24) : barrière de version des cadences « chaque année », « jours choisis », « 2e mardi du mois » ; un index, sans table ni colonne.
  'automations.0005_cadences_fines': '58cd9be86482c3d7d5c0cbbb23fe0acc4d8e2069c4b50ebb3b457d5417c7d204',
  // T12a (2026-11-03) : règles automatiques du Kanban et leurs exécutions ; deux tables répliquées créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'rules.0001_init': '002f3de1fd31d4fc1264cdab1d441f7ab995c627dfeaa121ed7c9b335c5b745a',
  // T12b (2026-11-03) : plafond d'actions de règles par heure et par projet, réglable ; une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'rules.0002_cap': '3bb291b2ce6a71f8cbd185cd2ce78dc8bd4c4caa7be4675ac910bb7f442cda3d',
  // T12c (2026-11-03) : marques des règles d'échéance (une fois par carte et par échéance) ; une table répliquée créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'rules.0003_due_markers': '6f79cb0ec680e83b9aae319b41fa1a4bbc9c42d6651fc9c0eca6d6ac5eabbb0a',
  // CAL-b (2026-11-04) : jours de travail (équipe et personnes), quatre tables répliquées de portée espace créées vides (DDL seul) ; figée dès l'intégration (règle 11).
  'workcal.0001_init': '714037cdbecf3187af922f3e44527972c87d86fff6660656acfd8163635c4c35',
  // CAL-c (2026-11-04) : jours des personnes rattachés à un compte ou à un nom, rythmes datés ; une colonne ajoutée, un index refait et une table créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'workcal.0002_person_accounts_rhythms': 'f2223d28ff084d6564786952ff9d02cd2db58e97b79c4218dd89f110c029b3a2',
  // CAL-k (2026-11-08) : rythmes datés de l'équipe, une table répliquée de portée espace créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'workcal.0003_team_rhythms': '43ed739668b34905be5dd1147f8dc573b3e265cf3c33a09e97c29fc6303d22d2',
  // CAL-i (2026-11-08) : copie des jours de travail portée par un prêt, une table de portée projet créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'workcal.0004_project_copies': 'ae4f10bdc597f32ec12b92a08b66ea3c2098405bffb76664ea5f19d86e227c11',
  // F3 (2026-10-30) : relais d'un projet, une table propre au poste créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'projectfile.0001_project_relays': 'f4a485fa19cdeb4d3ccd4de6fe533afcfd68e150824cfca687817998e886ea8d',
  // F1B (2026-11-01) : personnes reconnues par ce poste, une table propre au poste créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'projectfile.0002_project_signers': '779c4b185c6fcd15696bef2dd1d975bc7daab5f04b2b30f6cc5a467412e4d781',
  // T7a (2026-11-02) : plusieurs listes par carte (table répliquée `checklist_lists`, colonne `list_id`) ; figée dès l'intégration (règle 11).
  'checklists.0002_lists': '09d8185f33ffdabc939d2d92ce13601852e7bad77c401a31c5df12c58d4dd420',
  // T7b (2026-11-02) : responsable, échéance et carte créée d'une case (quatre colonnes additives, vides) ; figée dès l'intégration (règle 11).
  'checklists.0003_case_details': 'e342aefc9d4df0c4a44e20699e8a787a3a81af4e7c802437563aebbafe6a0ecc',
  // T9b (2026-11-03) : modèles de tableau du poste et du compte, une table propre au poste créée vide (DDL seul) ; figée dès l'intégration (règle 11).
  'boardmodels.0001_board_models': 'fdf3b38c2851957ca5ec95b3c3b93648b65ec825e0b6eff6802841b920280046',
  // CORR-MIGRATIONS-FIGEES (2026-11-04) : migrations intégrées mais absentes de toute liste (relevé Phase 0 du Studio) ; DDL seul, figées telles quelles (règle 11).
  'meetings.0004_minutes_source_fingerprint': '033e7c85973bf40157358fd33ba1f68da770b794ea7d2e7928840de3a161a1ee',
  'meetings.0005_minutes_choice': '3347f727724589e18f8c503cbd22899923493b918738b1e6ff9c7c95885584c7',
  'recordings.0010_transcript_correction': 'd5edfcbe8c67fe6a1f0097484ceec0b5acf8b5b2865b62d82f835fe68684f47b',
  // Mandat D-288, vague 6 (CH-345, CH-346) : attentes recalées par la coordination à l'intégration.
  'recordings.0011_sources': '98a861a5f7cf87df7622e94b981756b3761328b220f71578da70c678f96c3e52',
  'meetings.0006_minutes_generated_base': 'a6009b40da06c923299972116ff7fab562b8372bfb0c85867e862deb9e38379f',
  'meetings.0007_session_log': '7e0c6abcb82299aaeec7696e552a72fe6982d8f63a71b3d58f1a1030390114d6',
  'meetings.0008_access_private_notes': '47d31d16b1b5ec79c12db8983f98d635ff3a018389fff3ff7f59c4773b57f869',
  'meetings.0009_minutes_speakers': '727e98533afa604c9b9301143bc7bd72d9035c6b73e768dcfb850089e855b4d5',
  // Mandat D-288, vague 11 (CH-385, heures) : heures de début, de fin et fuseau (ajout seul, colonnes avec CHECK).
  'meetings.0010_hours': '4dbca06c583e4fd8352d28c188e179b0d131f2cc6edbec2fce23db100eee0428',
  'meetings.0011_participant_email_day_items': 'ed7bcfcfc0435d30418b9b882a55a5384b638c594140925a7706307ada9b70d0',
  'meetings.0012_unsaved_copies': '258ef35822658df9580c2eff024f706f5b3d18f95834d86b7d339910d2195f1a',
  // FDP-04 (audit du 21/12/2026) : saisies mises à l'abri avant le verrouillage de l'espace, table propre au poste.
  'ui.0002_unsaved_copies': '78306fa81eb300ffe6d5d4ec79cab00906a6c6d227159cde9b41fc80efd68eb7',
  // V-08 (vérification de l'audit du 21/12/2026) : personne et poste d'une saisie mise à l'abri (ajout seul).
  'ui.0003_unsaved_author': '8f4fd8cc50e898a1511afd09e5f9ee096f70769011dd817943d0fdda2111a7f4',
  // V-13 (même vérification) : fiche où la saisie était en cours (ajout seul).
  'ui.0004_unsaved_about': '9eaa877fc5643d50ce00eb1b105fe704586df377384657d68b0a1601418efe73',
  // RCD-11 (même audit) : trois tables du mode équipe et la colonne de compte des personnes, que plus rien ne lisait.
  'ui.0005_drop_team_tables': 'a2eb5890fdc1e45334dca0ad0ef206ff0bf57604dfb0e4ee2628c489757270bf',
  // Relecture d'ensemble de la version 2 : brouillon d'un document ou d'une méthode gardé pendant l'écriture, table propre au poste.
  'ui.0006_drafts': '6ab3f0c08d9ee555b582c522bcdf3f326b0417e399febde41d4af24cdc2d34fa',
  // D-1400 : saisie gardée pendant l'écriture, pour un arrêt brutal (une colonne ajoutée, table propre au poste).
  'ui.0007_running_copies': 'fd754c6e0b65a71d892ade07774298de227805ce36614839ae8595740bfbf46e',
  'people.0006_drop_account': '3e82d6c6fd186e0552fd2ee55c6b70f60f4b327e51232b446491af73df413a7e',
  // Mandat D-288, vague 9 (CH-370, rd-4g) : colonne `partial_until_ms` (ajout seul), recalée par la coordination à l'intégration.
  'recordings.0012_partial': 'd8251dea73394acba4c64580c4890c19c7c57ce6076b2e0ed599cfd9d51eccab',
  // BAO-4 (2026-11-19, D-259) : temps passés et reste à faire réestimé, deux tables propres au poste créées vides (DDL seul).
  'timesheets.0001_init': '57c697184280efa789ae84716fc3ccb03352ba71e345a3e0a96003b72da92fe9',
  // BAO-4 (relance D-264, R-b, 2026-11-20) : note facultative d'un temps, une colonne ajoutée (`ALTER TABLE`, DDL seul).
  'timesheets.0002_note': '13770bd0285e5bd2a4d1707ee1bec975dbc41666d90e496ab74b077422ec2778',
  // BAO-4 (relance D-264, R-c, 2026-11-20) : réglage de la validation des temps et visas, deux tables créées vides et deux déclencheurs (DDL seul).
  'timesheets.0003_visas': '32d62a652ff03b0a5295565a04e756ff1eab338ed19af59b6f1ccb3ecc421d2c',
  'myday.0001_init': '9f7472fbbcb26c451f19e60d47c56393b6665f525d833205269902b6d6fdae86',
  // BAO-4 (relance 9, C1, 2026-11-22) : compte de l'auteur d'un visa ou d'un refus, une colonne ajoutée (`ALTER TABLE`, DDL seul).
  'timesheets.0004_visa_author': '310964e71fa75bcc7190f21021aa2a0035457c2e9e252d5d5ba43940e6799d21',
  // BAO-17 (2026-11-19, D-259) : critères de priorité de l'espace et notes par projet (DDL seul, aucune lecture).
  'portfolio.0002_priorites': '8b72c6415dd0a545ba83dacbd776660e658db7d02f83f513b606b03115ef9910',
  // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes, programmes et classement des projets, arbitrages enregistrés.
  'portfolio.0003_demandes_programmes_arbitrages': '17c2eda8746de5b01f4cd1bc5412978e4beb9e30fcc0231ddadd60efc9b12f47',
  // BAO-27 (2026-11-19, D-259) : demandes d'absence, table propre au poste (DDL seul, aucune lecture).
  'workcal.0005_leave_requests': 'bd6f4e94e77f6a954393c6742bb6a429d2f582e14419ce84d163661d261934fd',
  // SONDAGES (2026-11-19, D-258) : sondages, réponses et décomptes, quatre tables créées vides (DDL seul, aucune lecture).
  'surveys.0001_init': 'eef21cac13f95e93d8b9fdb94e00a3d60c8755e6cc9bda70d7fb5a01d2d12e05',
  'surveys.0002_meeting': '110b059148a9155ba45e19101da9a5dc3a181a50627941a36b3d4c4d05b749b6',
  // BAO-7 (2026-11-19, D-259) : rapports d'avancement (`progress_reports`), table créée vide (DDL seul, aucune lecture).
  'reports.0001_init': 'de6c3acaea8fc81a26afb5c7a9cd155fbe698e0e877f1d2eb4b4da333831e603',
  'reports.0002_point_annex': 'fdab07ce9977696368890e102bb98ca2820556c2653d34a61af6cb86c3b30123',
  // MANDAT-AUTONOMIE, tranche b3-editeur (D-288) : choix du diaporama d'un point (colonne `deck`), DDL seul.
  'reports.0003_deck_choices': '67d55f288b9effe4b09666a631d87ab400fa9610091844e83a03c2e5a46a33b0',
  // Audit du 2026-12-11, DATA-03 et DATA-05 (D-326) : corbeille commune. Points et sondages en corbeille (deux colonnes chacun),
  // trace minimale des suppressions définitives (`trash_purges`, table créée vide). DDL seul, aucune lecture.
  'reports.0004_trash': '504835cad49747ffe0b292d7e4b724639a8ad5f9941e8e4e09c92f7f757d8525',
  'surveys.0003_trash': '19bda38db25d3d76710235b7b9026110e400001347a0811c30f5cce579d13755',
  'trash.0001_purges': '2ffe63fa34c48729bf62ac9e04747a254e7a48b19f722d33c193abff555b60c2',
  // D-333 (2026-12-14) : avancement réel des éléments, trois colonnes facultatives de `items` (DDL seul, aucune lecture).
  'core.0020_item_actuals': 'cf113ea19f98fb6d5ca9ba24bebc7ccf6708670a392a7350bdaca264469bad0b',
  // DATA-N11 (2026-12-17, lot E de l'audit du 16/12) : index `links_project` des liens d'un projet (DDL seul, aucune lecture).
  'core.0021_links_project': '31efd1ee79ff4f9d08dfdf5f0c92f1dc51cc37f34742ad27428fcab6813a2a87',
  'core.0022_event_chain': '6aa8575212f9845514f585a5c739f22641ddfea71119f2b2fc91e506a7bb6d04',
  // BAO-22 (2026-11-19, D-259 ; demande D2) : analyses (`analyses`), table créée vide (DDL seul, aucune lecture).
  'analyses.0001_init': '159c10bad46cf893952d92302c83342f870b02e965113efd71a0f487566dce50',
  // BAO-9 (2026-11-20, relance D-264/D-265, R-2) : phrase d'envoi du compte rendu (`mailsend_phrases`), table créée vide (DDL seul, aucune lecture).
  'mailsend.0001_init': 'c5df79d43d8c017a4f48d47f1b3c9d797d6840c36f9bcf8753845d45699cbc85',
  // Audit du 2026-12-11 (D-313) : V1 individuelle, tables du partage des transcriptions retirées (`DROP TABLE IF EXISTS`, DDL seul, aucune lecture).
  'recordings.0013_drop_shares': 'b17799935d944952811d0daa7acaf461bde87618faf2daca0f34b364f6fc05e2',
  // Nettoyage du mode équipe (D-313) : table des demandes d'absence entre comptes retirée (`DROP TABLE IF EXISTS`, DDL seul).
  'workcal.0006_drop_leave_requests': '393549a09bf022e216e6ab1b78b840eb7a5e0039b48b2de7a13921c6aa0eec3f',
  // Nettoyage du mode équipe (D-313) : lien personne-compte effacé et son historique retiré (DDL et mise à jour, aucune lecture).
  'people.0004_drop_account_links': 'a6277a094d308526cc9c1b7d788f05069f74dd5db44592a0c5b4517b8a32d64b',
  // Fiches de personnes uniques (D-319) : la fiche « moi » de ce poste (colonne et index unique partiel, aucune lecture).
  'people.0005_me': 'b4da8010d0b5fb5cc3b3dddfa0bf9d9e59a592328f6d65a60f3f2241c5add4c5',
  // Capacité unique sur la fiche de la personne (D-328) : nouvelle table, anciennes tables de capacité retirées (aucune lecture, rien de repris).
  'resources.0002_capacities': '7b9a56f6fe150839501d7545f07236b309434c74c581627c923b19392d3bd61e',
  'finance.0003_drop_capacities': '349edbf21203e628fc3aabe5d291f8e3808805b329007fac449f798b4c39b736',
  'portfolio.0004_drop_capacities': '6b7f1e785d58e1dbaade26b934ee0ceba99b1c94b0d333a6b24093429796a8c1',
  // D-575 : demandes chiffrées et suivies (branche `version-2`).
  'portfolio.0005_demandes_chiffrees': '7659bc23aeda39547ddd7d408df9c53344908e23bd94e97e2ec3fd9ab7b291d1',
  'portfolio.0006_choix_budget': 'b03227ecb927d952c73bf8d6628f092e881273588f56dcbb0b5f50689c0e0ad3',
  'portfolio.0007_rapports': 'e344b3f6f2e54295bad370f5474fee08a7153d7e4fd47c330175e5989f7e9c35',
  'portfolio.0008_programmes_objectifs': '6356cedc474a3aff39dd38ede4c1a3f4f8ed4f6235391fd5f2b77ba412da5a17',
  // Portefeuille partagé entre administrateurs (D-543) : quatre tables refaites sans clé étrangère vers `projects`.
  'portfolio.0009_projets_absents': 'f691ce3108d32da22ba3950321aab6fa251196b2e336e141610122668df60707',
  // Objectif qui suit ses projets, gains, périodes sans mise en production (D-1060 à D-1063) : trois colonnes avec leur départ, tables créées vides.
  'portfolio.0010_gains_periodes': '74cee80a0080f76244dc3f8068b50723c8da87af104be6c94a22c34a3ad10f1b',
  // Objectifs et périodes partagés entre administrateurs (D-1170) : deux tables refaites sans clé étrangère vers `projects`.
  'portfolio.0011_objectifs_partages': '9cef3e202d89c189bd24aefdf08e917822b760fcf08cdb6653328aabeec1a207',
  // Audit du 2026-12-11, INT-04 (US-021, D-353) : nature d'un envoi par la messagerie du projet (`kind`, valeur par défaut 'mail'), DDL seul.
  'connectors.0012_mail_invitation': '5fa22f1b4d1cfe9c175496f513dd463cafca7003502d56285e3b5c7a6737d432',
  // D-358 (US-039) : lien de la réunion Teams gardé dans la trace d'une invitation Microsoft 365.
  'connectors.0013_m365_teams': '993d4ff45c91ac798824a7e193f8ecabed190155e2b3ffcb89c0b745f27fde0a',
  // D-460 (suite de D-428) : colonnes du compte de l'auteur, écrites sans jamais être lues, retirées (`DROP COLUMN`, DDL seul, aucune lecture).
  'timesheets.0005_drop_visa_author_account': 'd3869c10e0e76a4c707e46bb9e0ee388d7f304b34b3e13c93e438c592aa42a15',
  'recordings.0014_drop_author_account': '901d0de719c36d0f63a6001e3ca47017d9e43be56541e803b0426c4a6d3c0cbd',
  'providers.0010_drop_author_account': '217481c69eaf892df8e47a44efe22a36c267835da50b3a513ab52ef896ae3845',
  // D-460, choix du propriétaire (18/12/2026) : réponses gardées de l'ancien mode équipe effacées, colonne du compte retirée.
  'providers.0011_drop_answer_account': '1cdcfe0aa88e37dc0806b4f052da8ffac51adf3dbcfeeb3f365486ca01bff6ce',
  // FDP-09 (D-469) : durées de conservation des projets clos (règle, annonces, gels, comptes rendus) et fichiers d'un effacement interrompu ;
  // tables créées vides, propres au poste, aucune lecture.
  'trash.0002_pending_files': 'ade028a1bfade5b74a2fdf08987e0e49910031a00d902d01ad111c8405309c35',
  'retention.0001_rule': 'f33270e2c60a43cac5525c90b73e319aea161276b11a83166edbdbe54bd20be0',
  // D-485 : dossier propre à un projet, propre au poste ; table créée vide, aucune lecture.
  'projectfolder.0001_folders': '0f3f86a24ab2c18aee39c1abca3acdc02106b9bb73b9df225f30535cdf7f6e34',
  // D-485 : fichiers suivis, déplacements, retraits et trace d'une sauvegarde ; tables créées vides, aucune lecture.
  'projectfolder.0002_files': 'f11f5e52b7be4cc510752ebe6f9782a3bfabf86b80d91fa4072eb5369d44c9d8',
  'projectfolder.0003_minutes': '9aa18eb2317aedfee56542f173783d3a8dd9cff68c3225c290c1ddfd8be1e2fd',
  'projectfolder.0004_together': 'af2bee49b354546a50054237dbe69002a328e4bd78e8f0732ea8d220929fe078',
  // D-658 : dessins des schémas écrits dans le dossier du projet, propres au poste ; table créée vide, aucune lecture.
  'projectfolder.0005_drawings': 'c9fe07c952e3cf2a2a0ada49b64a7a314cb42df6c7ab8a5afc0585e1421927d5',
  // D-485 : clé du dossier de chaque projet et empreintes de signature de l'espace ; tables créées vides, aucune lecture.
  'projectcopy.0001_keys': '14ee963e0c91e51524009a971ffc0d51b03f0dedbb5703ea3c583dac73021d05',
  // D-485 : copies posées dans les dossiers de projet et état du dernier passage ; tables créées vides, aucune lecture.
  'projectcopy.0002_copies': '00fe965c6f92e33734de4ca723afa996ac1e3ce8952313f21e197902ab5f3172',
  // D-500 (chantier `magasin-chiffre`) : table des contenus et sa clé, puis les déclencheurs des pièces jointes qui la tiennent.
  'core.0023_stored_contents': 'b3679478007da1e215d28736835caec973a789ac6dad37f286d8eeecc1570568',
  'cardfiles.0002_contents': '064e7a1ed8fde2535b90ec86f59b3ab7df3be5babfaf1753f1e83ce13f0189de',
  'meetings.0013_contents': 'efb50cdb15f95e3179fd043ff419628d7f563ee5fb3555b8d4637d92649abc80',
  // D-565 et D-566 : plan des points de l'ordre du jour et séries ; colonnes facultatives ajoutées, aucune lecture.
  'meetings.0014_agenda_plan': '3387c345396e4d1310d9e09b535aa37786f18f93afcdc54a2a2838b5840f4eb0',
  // D-1072 : texte de la page à lire avant la réunion.
  'meetings.0015_briefing': 'ee5f7b487e7adf39847fe9fe045f768ad145412b1c9b4dfeea993283e1976c48',
  // D-1409 : enregistrements réunis dans un compte rendu.
  'meetings.0016_joined_recordings': 'f934fdcabb5cf6a6e053f11a11f5f27b659f9bd610f801b695df09e1ac5f1082',
  // D-500 : déclencheurs des versions, des modèles et des fichiers d'origine des documents.
  'documents.0008_contents': '42546dd7a64336c0c7f32cf8568d59d298eba44d6b99222c7423d13fedcbbd3f',
  // D-591 : dossiers de documents et place de chaque document, tables neuves.
  'documents.0009_dossiers': '92294d7dc85f03429bc3d354ce69802bc2fb753307482dd9bc300282cb5296d1',
  'documents.0010_depart': 'c39af49317ad60064b9f8b579fdda13ed35c586e8b0abfb9661007bbab069366',
  'documents.0011_ouvertures': 'c780cd2deb3f9c5f97e57e429b9383bebfa23949e27ac5439788619e6f3220a5',
  'documents.0012_ouvertures_reconnues': '21c72cab5daa7f04cb6468728ed096e789bcafeadc51307589596f723b1c87c6',
  // D-687 (2026-12-27) : modèles de schémas communs à tous les projets, table neuve (DDL seul).
  'documents.0013_modeles_de_schemas': '9f889654b8d6763c70dbb00a2356841606ffd7bcf5fb796ee9447ec004db1e99',
  // D-690 (2026-12-27) : charte de l'espace, table neuve (DDL seul).
  'documents.0014_charte': '625e6029d5c90ece07f8d9fa16378d6d60927489144946af35288d5e895f1d90',
  'documents.0015_pages_communes': 'c6fce2bd3341ca8443e1a2cfc540f1da085e561a0b5d10389a5af0ca994d4b8d',
  // D-1084 (2026-12-29) : texte reconnu sur les scans, table neuve propre au poste (DDL seul).
  'search.0001_texte_des_scans': '94ecdc6917f6dbf1f160ead2d2cef7347ec1c19a2abf96b9ad8afccb26ba65f6',
  // D-695 (2026-12-27) : modèles de projet, table neuve (DDL seul).
  'projecttemplates.0001_modeles_de_projet': 'bfae98eb0f4a2b9dfedf76249ab63629c3bd7d2bfbc4e1c72c19f2b575f2d515',
  // D-714 (2026-12-27) : modèles de page, de rapport, de sondage et de tâche, table neuve (DDL seul).
  'worktemplates.0001_autres_modeles': '0b72d23215169cb2164597c8e0bb71ac5cad85c32aefe46c7e8f36482ccc75b0',
  // D-1345 (2026-12-30) : une sorte de plus, table refaite ligne à ligne, déclencheurs des autres modules remis.
  'worktemplates.0002_abaques': '282a37a59dd96dabb887cf82b5c64a7ce9feb0126784b894177f88decb74138d',
  // D-738 (2026-12-27) : versions précédentes des modèles, table neuve et ses quatre déclencheurs.
  'bookings.0001_materiel_et_salles': '4ea3fc6413833da9865dd83fae4995036bc195c826146d40921e201f6a9f63d8',
  // D-820 (2026-12-29) : lien entre les réservations faites en une fois, une colonne et son index (DDL seul).
  'bookings.0002_reservations_qui_se_repetent': '6605ce210c42ef54f207319be12fac9574bca38cbe914da8e45dece90f0e2f0c',
  'bookings.0003_auteur_stable': 'f1275615c2370a2f3f501ed560f55638319c4f652fbe54e20ca22a9cb53d741b',
  'bookings.0004_avis_annulation': 'a972275826df69a19968866dd326e6b9f9c146be3af5239a8dd3bf2aeb5727b7',
  'templates.0001_versions': 'bd784b8ed86b856a8fbe894966d503baf97af2082de0d2fe8bab34324c96cb9f',
  // D-786 (2026-12-28) : annuaire des fournisseurs, table neuve (DDL seul).
  'suppliers.0001_annuaire': 'ce28e051488d4602b79f9e9ce31b24c578584af57e68e4edeb2b5417f4fdb2a9',
  // D-500, demande 2 : index de la table des contenus par usage et propriétaire.
  'core.0024_stored_contents_owner': 'ff52a11786d86a86f86cd814f34e4758c1730eae5820cdc11e8a3be19a5332e6',
  // D-555 : contrainte de date et date limite des éléments ; colonnes nulles, aucune ligne réécrite.
  'core.0025_item_scheduling': '0edd7efd189a305a466ce9fb6e65a5a003299f337ed617c7769744ab6200ec36',
  // D-665 : deux index de lecture ; aucune ligne réécrite.
  'core.0026_read_indexes': 'f57dd7e7f08d0b059f8b09bebcf2176e98e4140a245cc67dcb7a508046d204fb',
  // D-945 : ordre des lignes du planning ; colonne facultative, aucune ligne réécrite.
  'core.0027_item_plan_rank': 'fd3535de171051c2b285a42aae6b27cf5dc4009b19972235c328db5315259bb7',
  // D-1368 : demi-journées d'une tâche ; deux colonnes facultatives, aucune ligne réécrite.
  'core.0028_item_halves': 'd6cc674d12c850b268081da22f83cf4ed577459d7c44a0af94e273981e84ce27',
  // D-1555 : interruptions d'une tâche ; une colonne facultative, aucune ligne réécrite.
  'core.0029_item_pauses': 'ac2926e6ba2138e734f84bca25763ac0fa734529f1b30a0b256ded609b8edeac',
  // D-1367 : jours de travail propres à un projet ; table neuve, créée vide.
  'workcal.0007_project_days': 'dc89c98b354449863cff98c749d895431ee36576277c768c29a7c4772f9988aa',
  // D-1050 : études du planning ; table neuve.
  'whatif.0001_etudes': '7a9f10e15938b931ad978a0774690e58f776c8ccd6e570cba97fb84a05639d38',
  // D-485 : suite d'un projet gardée à part à sa reprise ; tables et colonne créées vides, aucune lecture.
  'projectcopy.0003_take_over': 'c17143492d6ed14e263c5fc6934c7baa4fbb1cf145282de18f58a1a0b67dc715',
  // D-500 : déclencheurs des fichiers d'une suite mise de côté, qui citent encore leur contenu.
  'projectcopy.0004_aside_contents': '36d3560ece7fa9d408b95d00e525a0d4d58661dd217b2120239aefcc6ab546cc',
  // D-506 : colonnes du renouvellement de la clé des projets ; lit les dossiers laissés par une sauvegarde avant de poser la marque.
  'projectcopy.0005_renewal': 'cf7cbb244b2c8d22a225cfa5a8bce82ef82c7f79eec3eb911534138e48679c68',
  // D-500, magasin-chiffre, troisième demande : anciennes versions des documents déposées dans le dossier.
  'projectcopy.0006_versions': '8570cd3cd9bd8a4c05d9f6461cbc99768bb90169a24fc8f19efef9c1f9bb0f39',
  // D-619 : structure de la base qui a fait chaque copie ; colonne nulle, aucune lecture.
  'projectcopy.0007_structure': '533cce1428352e0f68698d1abb05e6c22aa3656386d3f366de0fa4270aaec5f6',
  // D-500, magasin-chiffre, quatrième demande : son des réunions et fichiers importés dans le magasin.
  'recordings.0015_contents': '096906a78dc52caefbc92b6fbfb4495da7034b7c9079ef4906cbfb3c38707cd7',
  'imports.0005_contents': 'a0c176868c9b091d4b22c21ab079737aa817383a7afe4d71b4a8bac628d8063c',
  // Chantier `accord-envoi` : empreinte du contenu d'un envoi, sans l'heure de son aperçu ; colonnes ajoutées, aucune lecture.
  'connectors.0014_envoi_contenu': '31d99935bc0458ac6df3fc5aedf4c95ed0a3c58ea3c5121127429ed6a3ecde47',
  'connectors.0015_agenda_deux_sens': '87f333c1f0c3bf23f55830ebc37c87b8287c29274a7200878082505da6b08569',
  // D-587 : comptes Google et dossiers Nextcloud ou WebDAV de ce poste.
  'connectors.0016_google': 'e4a4b6d4c80af03c1179a2de3fda7524dbc6a41c5811ecda1b6550a77e1e86f9',
  // D-588 : canaux de discussion et trace de leurs envois ; tables neuves, aucune lecture.
  'connectors.0017_canaux': '842196335328e5d90bc527b5779209d92af10ea224552c9b45812074a2f91c12',
  // D-588 : compte de messagerie par compte, événement d'une invitation, pièces reçues ; ajout seul, aucune lecture.
  'connectors.0018_messagerie_comptes': '502028971f0ac7df156569f9ac770614b8421f177506e3b888cf09bc4af8954e',
  // D-589 : réglages et trace du renvoi vers un outil ; tables créées vides, aucune lecture.
  'connectors.0019_renvoi_outils': '5cd257fcb6667dcb9338f85ff2b6eaa6c02b27b5bd4478b271f38e6bdb4d76ad',
  // Clés du coffre à retirer après un effacement : table créée vide, aucune lecture.
  'connectors.0020_secrets_a_oublier': '98c65c67f95cf98efb880b1c2279997381a8d0650d02db9b31df399d87bd72d7',
  // D-1020 : état et surveillance des connexions ; table créée vide, aucune lecture.
  'connectors.0021_sante_connexions': 'd1bcd0f8242e9fc2baec27fc290f03a19fb27dac03b066425d461e7db1c1ba2d',
  // D-1350, D-1351 : avis automatiques et outil « webhook » ; tables des canaux reconstruites à l'identique, deux tables créées vides.
  'connectors.0022_avis_automatiques': 'f7eba61ea4fbcdafabd798064f484006221241ade11b326c19c58e8dfd94d172',
  // Équipe : registre des changements échangés (D-532).
  'team.0201_changes': 'c02d69bd52cf31c7a0bba0ed77fd9d199105c4a6f18cf45f1380478f473bd30e',
  // Automatismes d'un projet (D-603) : trois tables nouvelles, aucune lecture.
  'flows.0001_init': '1a54969d1abf043f46aa50e03220314407f782001969709ab2be21c56294c4c4',
  // Formulaires à remplir sans Project OS (D-702) : deux tables nouvelles, aucune lecture.
  'forms.0001_init': 'f2bab5edf3152cd327ceb16fcc0680cdfe34b64eea94b8f3369c28638ff92290',
  // Projet partagé : l'ordinateur chargé des échéances ; colonne vide, aucune lecture.
  'flows.0002_device': '07942f033da00849c34d9208c2c3c488c32680fdb9aade470dc493d9332337b7',
  // Automatismes à heure fixe (D-705) : table nouvelle, aucune lecture.
  'flows.0003_times': '009d8230280e825c611fae05740a38a678062167040e44121ec70294460642fa',
  // Déroulés heure par heure (D-789) : deux tables nouvelles, aucune lecture.
  'runsheets.0001_init': '37181be717c62e495250e245da4d92633a24e124564d8dd072becbf166d18cab',
  // Rappels posés par la personne (D-602) : table nouvelle, aucune lecture.
  'reminders.0001_personal': '19f7a500c488d2eb28787cfae6a72314b502ce5811baf8374c741104c2c8f001',
  'team.0202_exchange': 'e1677e6976fc594315f592ccfc9d87a2724bd65a43c52fcc17f454a9af819e14',
  'team.0203_waiting': '1c97a233af2fa7931b4ad93c0ee6ee4307de32e8c6ddf30ac13d19606526e48b',
  // Équipe : enveloppes gardées pour les redonner (D-533) : table nouvelle, aucune lecture.
  'team.0204_kept': '6e7fc7b73f0557b4fbb4b3f4df79d151505aeb5915c1a577b0c5512cbfb6808c',
  'team.0206_purged_rows': 'd30eaf44a92199e010d404d655b109e18e01ade43de919e61a6867a7fd3e4676',
  // Équipe : deux index pour qu'un échange ne relise plus tout l'historique (D-532).
  'team.0205_pace': 'fe54032c9ea122231c7eb215cfc98adb1d0c413a8528e634d55d4d4127d50e86',
  // D-619 : ce que l’entrée dans l’équipe a remplacé ici ; colonne nulle.
  'team.0207_arrival': '1413c0dfe69bb6263ab9c7be9d68f08446a0381961e4f665e0abd97fdd72be6f',
  // Équipe : membres, actes et invitations de ce poste (D-533).
  'team.0300_members': '687fbad749cef10d03b76029b8a6bedc25af925dd9f1881f90a46a60c94ce492',
  // Équipe : ce qui était tenu d'un ordinateur en apprenant son retrait (D-533) ; colonne vide, aucune lecture.
  'team.0301_held': '3fb7e1184c1c488ec635619255e0112bfa5fbb1351a3d6b2ff8de03d5ca7e91c',
  'team.0801_files': '88edce9c24c777da22e805bf983cf608dd3a4310bd43f2f0a7906af7a210f06b',
  // D-539 : fiche fusionnée, dernier nom suivi, personnes citées dans un projet partagé, empreinte d'un visa ; ajouts vides, aucune lecture.
  'people.0007_team': 'e85dcc32224885ca715cd9be146c364c6f100c041920e3411e69d78d4abcc8c3',
  // Fiche fusionnée avec laquelle une autre écriture est arrivée : colonne vide ajoutée, aucune lecture.
  'people.0008_came_with': 'dd7e1c582f53910a1cb0cb7c3c4f6e130887325be4759e38220ae1888cece355',
  // D-728, D-729 : profils à pourvoir et compétences.
  'people.0009_profiles': 'e7ae330614eb2b6436e096f179050a9b78190695f3c0bdfa700470921ef74e05',
  'timesheets.0006_visa_covered': '83f974ebc2b43d66be84d547207dae30d84132102cf5fed0c20119c8d4ebd664',
  // Équipe : avis à lire et déjà lus de « À vérifier » (D-537).
  'team.0701_review': 'e79620d03981ba67dcd3609efe7ae642a87349793b5287bbcbee187a3f3dda4d',
  // Équipe : contenus fermés des feuilles de secours, et retour d'un ordinateur avec la sienne (D-547) ; table et colonne vides, aucune lecture.
  'team.0310_rescue': '25254da15de133d586b8f729cf8e1364067d8da5cd4d8d0ccf428ff58463d273',
  // Équipe : ce que la personne de ce poste a déjà vu des avis (D-618).
  'team.1001_notices': 'ee1ecb49a0d55bd5b915e4cbc992f02f462982884205496dfd2ff4591f91f9f3',
  // D-544 : taux d'un projet partagé, notes et taux fermés ; tables neuves. Les notes d'un projet déjà partagé y sont inscrites, à fermer.
  'resources.0003_project_rates': 'ce9c6e098bb24e89d79123cd46922ba1e587615a9a55cf6bbcc8b25c99b66082',
  'team.0901_sealed': '39c1a7e8781834661f2fc44567557b8586f6754be333edeb8b0368d180803c85',
  // D-719 : ce qui était demandé à l'IA, sur la trace des envois ; colonne remplie par sa valeur de départ, aucune lecture.
  'providers.0013_trace_des_propositions': 'ba0f71957e8362ab0406c8247d33ee7e92eff548338dabedc7fa0048b7addf25',
  // D-740 à D-743 : lecture par une application, sur la branche version-2.
  'providers.0014_lecture_par_une_application': 'eef2b81ea01dbb51077d64b5afed7855a376b6bd966ea3f35624a34a7ab4279c',
  // D-1105 et D-1107 : tâche personnelle qui se répète, fiches suivies ; propre au poste.
  'myday.0002_repeat_follow': '642f7037e5e5383aadeab781513032b46932deb321ac595658b88662412ff45e',
  // D-1391 : heure choisie d'une ligne du plan du jour ; colonne vide au départ, propre au poste, aucune lecture.
  'myday.0003_start_time': '7f48c576144934ef3a93ddde9a529d5b9e56bdba60d3855a06e672c4299c904d',
  // D-1335 : changements datés d'un taux ; colonne remplie par sa valeur de départ, propre au poste, aucune lecture.
  'resources.0004_dated_rates': '0daf6cdaf4fcef3474a39b00b581ebe2e0bc3b248cbf5eb9ebf80e9f5ab47a11',
  // D-1031 : pièces jointes retirées, gardées dans la corbeille ; propre au poste.
  'trash.0003_files': '40f41731b1853529e3e6bd4d462ac5645a8aa82646a9fbb3af5ec9735bc146ea',
  // D-1010 à D-1012 : ce que l'IA peut recevoir d'un projet ; table neuve, aucune lecture.
  'providers.0015_regles_ia_du_projet': 'f54aaf23b77ba066d00678e120b866b778b0810a027fab1d9446d89862f7ccc0',
  'providers.0016_propositions_d_une_application': '5d95243c77a63e120df5df59ceb31eebe7e0eaa308e1809f68295e83d8a2c481',
  // D-1246 : son supprimé à la main.
  'recordings.0016_removed_by_hand': '5f3f29d9755de13193225549e706ae8897b1e154f726caf1040e71ae64adb09c',
};

/**
 * Empreintes « lectures comprises » (MC32-M-3, 2026-10-02) des migrations de données intégrées : complètent la liste
 * `INTEGRATED`, dont l'empreinte ne voit pas une migration qui lit avant d'écrire.
 */
const INTEGRATED_READS: Record<string, string> = {
  // Diffusée dans 0.4.0 (lit les capacités avant de les compléter).
  'finance.0002_capacity_unit': '28589a184e1612fc19e5919d4c72fb0b88e4fd0edff87a1af199000321095d4d',
  // Moment C MC30 (lit les comptes et les auteurs avant de remplir le compte auteur).
  'recordings.0003_author_account': 'e581a67cf4af3f2e84302efd7691349b86ebb369f93283661e675ffd6cc28a38',
  // Moment C MC34 (lit les extractions d'une transcription non vidée avant de copier leurs citations).
  'recordings.0005_old_excerpts': '96e7fc9686bdd046a288cf524efb28a73d466a3b1c8897319ec0a017ca8c193b',
  'recordings.0006_shares': 'b021fecc68f11c51e19a7bf4497dcd01e1371ba32c6439c0d0d3f8b74c65e5b6',
  // Moment C de la coordination (2026-10-25) : migrations intégrées non encore figées (règle 11), relevées par SD (demande 23).
  // D1A (2026-10-28) : lit les éléments (projet, séquence, type, identifiant) avant d'écrire leur rang.
  'core.0012_item_rank': 'ae3a8207ef893d8de7e374b6dd417f027b774d05a8e2c7b7e0878fd1189fbfa5',
  // K-LIBRE (2026-10-29) : lit les projets avant d'écrire les colonnes de départ.
  'boards.0004_free_columns': 'da02a827b54261a23502a2b52f28d45ff2ac6aae23fda4cfd5f4ce06e3c5f818',
  // T7a (2026-11-02) : lit les cases avant d'écrire les listes (une par carte, lignes déterministes).
  'checklists.0002_lists': '2e4b26fd0f4df462e0c3cbdf5ffe1631ee6a84da766ce6fd633f0ab0b893dc9d',
  // D-506 : colonnes du renouvellement de la clé des projets ; lit les dossiers laissés par une sauvegarde avant de poser la marque.
  'projectcopy.0005_renewal': 'b0314abbe0bc991ca2eab2cd4d15ddcc4a8aab32c0ae1ace1d0aa9b8ecb3f971',
  // Points déjà gardés : lit les clichés, les éléments et le Journal avant de retirer une prochaine action ou réunion effacée.
  'reports.0005_purged_next': '3b96b0b05081fba7477acd81141075951f6ef7c20e947ab7ab834807c19d89b9',
  // Accord de la classe « Montants » à redonner : lit les accords de chaque connexion avant de les réécrire.
  'providers.0012_accord_montants_precise': '7518df83863fd84eb2446d160d775b7d200f6d93560b18c2b62895fe56cdd6cf',
};

/**
 * Empreintes du texte de `up` (MC33-M-7, 2026-10-02) des migrations de données intégrées : complètent `INTEGRATED` et
 * `INTEGRATED_READS`, qui ne voient pas le corps d'une boucle sur des lignes lues (la base factice n'en rend aucune).
 */
const INTEGRATED_SOURCES: Record<string, string> = {
  'finance.0002_capacity_unit': 'd67f93a62a679bb1551c808d26dfdbc2e7b8ab2a76164d246419c7fd568881ad',
  'recordings.0003_author_account': 'fc596ebf4655dd611801f7bf1f8a6dbbe140f51c1e55187128efd7bb39c8b3b6',
  'recordings.0005_old_excerpts': '5001f06c8e264554edec6737ecbc10134243f03a90eaaadb8b6340b84b670abc',
  'recordings.0006_shares': '9278e73d051ccefa55178ed67eb6ee2f9e48cc942f88149868d15901a2c8e15b',
  'recordings.0011_sources': '9f5e94d544a4ca481b512d2c195dbba5b100242bac9420e73c02da41fdd96db3',
  // Moment C MC73 : la valeur du fait (`installed_at`, heure du poste) est un paramètre, invisible dans l'empreinte du SQL.
  'ui.0001_preferences': '9e9ec9087fe437b70fa3cbbac536f55c2aa07b33b6155b7126609cc784b31893',
  // Revue du 2026-10-14 zone 2 m6 : logique conditionnelle en JS (lecture de schéma, reconstruction gardée).
  // Moment C de la coordination (2026-10-25) : migrations intégrées non encore figées (règle 11), relevées par SD (demande 23).
  'recordings.0009_audio_purge': 'f527a1ea706de888924156b732a600878b0906bacf95c0d1d759b9df3a3ff028',
  // Moment C de la coordination (2026-10-25, 05:34Z) : stu-T4 (migration réservée par REP-20261025-POINT-0158 §3).
  'core.0011_method_derivation': '5be94e134224380d02037179c6ee693f4b74750576d8639ea38e69ca36cbdf58',
  // P4a (2026-10-25) : table des correspondances d'import enregistrées.
  'imports.0002_saved_mappings': '3983d68d4d2f69379dc97da8bc6f9993b1c7e18165671a6361aff3c81f529ec4',
  'imports.0003_numero_de_la_ligne': 'f9efafe947b59eba1080bbeb8aed9aa16aad522477e26397c384466758554273',
  // D1A (2026-10-28) : remplissage du rang, boucle sur les lignes lues.
  'core.0012_item_rank': 'f18a19e5c19f01e0bd9a4465aaef4a111bb13c2c16c3942fbaaf60e9c49f6691',
  // K-LIBRE (2026-10-29) : boucles sur les projets, les vues, les cartes et les limites lus.
  'boards.0004_free_columns': 'f3e8bf52a090e427f41ed987c059d39cf99c0035cf09aa566faa469687d242e0',
  // T7a (2026-11-02) : boucle sur les cartes lues, une liste déterministe par carte.
  'checklists.0002_lists': '90e0d9cf748f3cbbf335f15fef718679bf1330c28ab6581c612ff07e2b96f621',
  // D-506 : colonnes du renouvellement de la clé des projets ; lit les dossiers laissés par une sauvegarde avant de poser la marque.
  'projectcopy.0005_renewal': '4a88b4952abafa5062420b8daa8594e5d05f571b3da21214b044ed093a20a1f9',
  // Points déjà gardés : boucle sur les clichés lus.
  'reports.0005_purged_next': '9e6c680e81fb78be5ced423ca15c563cccc5a1d3eac9397fc93c0cb472298680',
  // Accord de la classe « Montants » à redonner : boucle sur les accords lus.
  'providers.0012_accord_montants_precise': '94e76036f23e81bae3a3fcf27932ea8ba740aac63d43184619e3ac1c9c62b568',
};

/**
 * Fonctions partagées qui portent le DDL réel d'une migration livrée (revue du 2026-10-14 zone 2 m6) : la migration
 * délègue tout ou partie de ses valeurs à ces fonctions. Modifier une de ces fonctions change la migration livrée : une
 * nouvelle migration est exigée.
 */
const INTEGRATED_HELPERS: Record<string, { fn: () => string; hash: string }> = {
  // D1A : l'encodeur de la clé de départ porte la valeur écrite par `core.0012_item_rank`.
  'core.0012_item_rank → encodeStartRank': { fn: () => encodeStartRank.toString(), hash: '8f36c1c8f34cf78e34a42a505eebc4f9bc8a2cb72ec2e19f708725796d39afd1' },
  // K-LIBRE : les quatre fonctions autonomes qui portent les valeurs écrites par `boards.0004_free_columns` (lecture de la méthode,
  // identifiant calculé, coupure du nom, colonnes de départ).
  'boards.0004_free_columns → startViewsOf': { fn: () => startViewsOf.toString(), hash: '0de4960f441427996d208dbc3999b8e11c036e032284e9eb128de2db7211aa0f' },
  'boards.0004_free_columns → startColumnId': { fn: () => startColumnId.toString(), hash: '7f15e405c27052f4d6c25068aa4c626dbc5becd7f837d1c0ec56583859dde6b4' },
  'boards.0004_free_columns → cutStartName': { fn: () => cutStartName.toString(), hash: '7a1b064a5ed6c75cba72df5a2f3ef939bd2fa8acda36e489f0fc4cbec5056483' },
  // T7a : la copie figée de la dérivation de l'identifiant de la liste par défaut, écrite par `checklists.0002_lists`.
  // Empreinte du texte transpilé : relevée de nouveau au passage à Vite 8.4.4 (2026-12-16, D-369), dont le transpileur écrit
  // `0x01000193` en décimal ; source inchangée (git log de checklists/migrations.ts) et valeur égale à celle du noyau (t7-migration).
  'checklists.0002_lists → frozenDefaultListId': { fn: () => frozenDefaultListId.toString(), hash: 'e12f261b916be5b210eb32b8e6bead7ae222315f796b11365a1c7180165bafdb' },
  'boards.0004_free_columns → planStartColumns': { fn: () => planStartColumns.toString(), hash: '30b08e7f6deb5c86a53bac39e4465eaac2cf8f48721ac8772e64e380f5a168bb' },
  // D-397 : texte des gardes JSON posées par `core.0022_event_chain` (comparé tel quel à l'ouverture) et calcul des maillons du
  // Journal (une autre formule romprait la chaîne de tout espace existant).
  'core.0022_event_chain → allJsonGuards': { fn: () => allJsonGuards().map((g) => g.sql).join(';\n'), hash: 'd4a560b84c5a61452a53d60a857d8d9fdf0b4882b1d7e37acb3ce69c4be3745b' },
  'core.0022_event_chain → chainHash': { fn: () => chainHash.toString(), hash: 'df4f7179c9942451710b9514c0d377e46fa6bd971c703dc373865322fdfe37c1' },
  'core.0022_event_chain → payloadHash': { fn: () => payloadHash.toString(), hash: '0e113bba736aff75c77538cb1a726fa9fd934fba425a47ea05f4d192b85dc662' },
  'core.0022_event_chain → extendEventChain': { fn: () => extendEventChain.toString(), hash: '05f81e1c849ab27133aa561a773289c4b1ebdc6d288b970a1ad01f7a2704f654' },
  'projectcopy.0005_renewal → markProjectsKeyDue': { fn: () => markProjectsKeyDue.toString(), hash: 'b4f5701ff6f74fbdbcc34e9e1c5011bc6b41fce9b415de59b76597a7d1c4a902' },
};

describe('migrations livrées figées', () => {
  const current = migrationFingerprints();
  it('l’empreinte du SQL est stable', () => {
    expect(migrationFingerprints()).toEqual(current);
  });
  it.each(Object.entries({ ...FROZEN, ...RELEASED_0_4_0, ...INTEGRATED }))('%s n’est ni modifiée ni retirée', (id, hash) => {
    expect(current[id], `Migration livrée retirée ou renommée : ${id}. Une migration diffusée reste dans le catalogue.`).toBeDefined();
    expect(current[id], `Migration livrée modifiée : ${id}. Ajoutez une nouvelle migration au lieu de modifier celle-ci.`).toBe(hash);
  });
  it('toute migration de tous les modules figure dans une des listes figées (complétude)', () => {
    const listed = new Set([
      ...Object.keys(FROZEN),
      ...Object.keys(RELEASED_0_4_0),
      ...Object.keys(INTEGRATED),
      ...Object.keys(INTEGRATED_READS),
      ...Object.keys(INTEGRATED_SOURCES),
    ]);
    const missing = Object.keys(current).filter((id) => !listed.has(id));
    expect(
      missing,
      `Migrations absentes de toute liste figée : ${missing.join(', ')}. Ajoutez-les à INTEGRATED avec leur empreinte (règle 11) ; jamais en modifiant la migration.`,
    ).toEqual([]);
  });
  it.skipIf(!process.env.MIGRATIONS_FINGERPRINTS_OUT)('écrit les empreintes actuelles (préparation d’une diffusion)', () => {
    writeFileSync(process.env.MIGRATIONS_FINGERPRINTS_OUT!, JSON.stringify(current, null, 2));
    writeFileSync(`${process.env.MIGRATIONS_FINGERPRINTS_OUT!}.lectures.json`, JSON.stringify(migrationReadFingerprints(), null, 2));
    writeFileSync(`${process.env.MIGRATIONS_FINGERPRINTS_OUT!}.sources.json`, JSON.stringify(migrationSourceFingerprints(), null, 2));
  });
  const currentReads = migrationReadFingerprints();
  it.each(Object.entries(INTEGRATED_READS))('%s n’est ni modifiée ni retirée (lectures comprises)', (id, hash) => {
    expect(currentReads[id], `Migration intégrée retirée ou renommée : ${id}.`).toBeDefined();
    expect(currentReads[id], `Migration intégrée modifiée (lectures comprises) : ${id}. Ajoutez une nouvelle migration.`).toBe(hash);
  });
  const currentSources = migrationSourceFingerprints();
  it.each(Object.entries(INTEGRATED_SOURCES))('%s n’est ni modifiée ni retirée (texte de la migration)', (id, hash) => {
    expect(currentSources[id], `Migration intégrée retirée ou renommée : ${id}.`).toBeDefined();
    expect(currentSources[id], `Migration intégrée modifiée (texte, commentaires compris) : ${id}. Ajoutez une nouvelle migration.`).toBe(hash);
  });
  it.each(Object.entries(INTEGRATED_HELPERS))('%s n’est pas modifiée (DDL réel de la migration livrée)', (id, { fn, hash }) => {
    const actual = createHash('sha256').update(fn().replace(/\s+/g, ' ').trim()).digest('hex');
    expect(actual, `Fonction portant le DDL d'une migration livrée modifiée : ${id}. Ajoutez une nouvelle migration.`).toBe(hash);
  });
});
