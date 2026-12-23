# Contrats communs — référence pour le travail parallèle

Version des contrats : **1** (2026-09-26). Responsable unique de tous les contrats partagés : **la session de
coordination**. Un chantier ne modifie jamais un contrat partagé : il écrit une *demande de modification* dans sa
fiche (`docs/chantiers/<X>.md`, section « Demandes au coordinateur ») et contourne provisoirement dans son module.

## 1. Inventaire des contrats

| Contrat | Fichier(s) | Contenu | Responsable |
|---|---|---|---|
| Modèle de méthode | `src/core/contracts/method.ts` | Format `project-os/method` v1 : champs, types d'objets, traits, rôles, workflows, conditions, vues, phases, blocs `modules` | Coordination |
| Entités d'exécution | `src/core/contracts/entities.ts` | Espace, méthode stockée, projet, objet, provenance, lien, proposition, événement, notification | Coordination |
| Erreurs | `src/core/contracts/errors.ts` | Codes stables, `PosError`, `Issue` | Coordination |
| API du noyau | `src/core/contracts/api/core.ts` | `app.*`, `profile.*`, `workspace.*`, `methods.*`, `projects.*`, `items.*`, `links.*`, `proposals.*`, `history.*` | Coordination |
| API du shell desktop | `src/core/contracts/api/shell.ts` | Dialogues natifs, ouverture de fichiers de l'espace | Coordination |
| API de module | `src/core/contracts/api/<module>.ts` | Méthodes `<module>.*` | **Le chantier du module** |
| Pont interface | `src/core/contracts/bridge.ts` | `window.projectOs` : `invoke`, `on`, événements | Coordination |
| Format d'espace | `src/backend/workspace/layout.ts` | Dossier, manifeste v1, base, `files/`, verrou ; magasin réservé `files/.contents` (`CONTENTS_DIR`, C5, §9) | Coordination |
| Capture, fichiers par empreinte, contenu partagé | `src/core/contracts/capture.ts`, `src/backend/modules/types.ts` (`ReplicationDeclaration`, `ModuleContext.files`) | Opération = appel de premier niveau ; règles de capture ; `FileRef` ; états du contenu partagé ; déclarations `stationEventKinds`, `sharedContent`, `managedFiles` (§9) | Coordination |
| Module backend | `src/backend/modules/types.ts` | `BackendModule` : `id`, `migrations`, `createHandlers`, `onSessionOpen`, `beforeMigrate` (synchrone ou asynchrone, EC-25), `guardApi` (contrôle d'accès de tout appel d'API, appels imbriqués compris, 2026-09-28) | Coordination |
| Coffre des secrets du poste | `src/backend/app/secrets.ts`, `ModuleContext.secrets` | `SecretStore` ; chaque module reçoit dans **son** contexte une vue limitée à ses clés `<module>/…` (`ctx.secrets`) ; le coffre complet n'est conservé ni exposé par l'application ; jamais en clair, jamais dans un espace | Coordination |
| Précisions des capacités | `src/core/access/**` | Libellé, nature, portée des méthodes d'API ; catalogue déduit de `API_PARAM_SCHEMAS` ; règle par défaut (RC-03) | **Chantier K** (seul) |
| Module d'interface | `src/renderer/features/types.ts` | `FeatureModule` : sections d'espace, onglets de projet, `ProjectContext` | Coordination |
| Méthodes fournies | `src/core/methods/builtin/*.ts` | `builtin.simple`, `builtin.blank` | Coordination |

## 2. Modèle de données

Voir `ARCHITECTURE.md` §3. Règles à respecter par tous les modules :

1. **Un objet métier = un `Item`** (identifiant UUID v7, référence lisible). Une réunion, une décision, un risque sont
   des objets de types configurés. Un module peut stocker des *compléments* (ordre du jour, notes, pièces jointes)
   dans ses propres tables, rattachés à l'identifiant de l'objet, mais ne crée pas d'entité concurrente.
2. **Aucune écriture hors transaction ni sans événement** : utiliser `session.tx(() => { …; session.record({...}) })`.
3. **Aucun libellé métier dans le code** : s'appuyer sur les traits, rôles et catégories d'état ; lire les libellés
   dans la définition de méthode.
4. **Valeurs de champs** validées par `applyFieldPatch` / `initialFieldValues` (`src/core/domain/fields.ts`).
5. **Propositions** : tout ce qui vient d'une réunion, d'un import ou d'une IA et doit devenir officiel passe par
   `proposals.create` puis une acceptation humaine explicite (`proposals.accept`). **Import confirmé** (réponse
   H-5 du 2026-09-27, hypothèse réversible) : la confirmation explicite de l'aperçu d'import vaut acceptation
   humaine, à quatre conditions :
   1. l'état visé est montré ligne par ligne ;
   2. une ligne qui arrive dans un état terminé d'un type de trait `decision` est signalée « décision importée comme
      prise » et demande une confirmation distincte ;
   3. la provenance (`import`), le fichier, la ligne et l'auteur de la confirmation sont enregistrés ;
   4. aucune condition de transition n'est contournée.

   **Synchronisation confirmée d'un connecteur** (revue du lancement de J, 2026-09-27, hypothèse réversible) : la
   confirmation explicite de l'application d'une synchronisation (UC-39) vaut acceptation humaine, aux mêmes quatre
   conditions : changements et états visés montrés ligne par ligne, conflits tranchés un à un ; décision arrivant
   dans un état terminé signalée et confirmée à part ; provenance `connector` (connexion, synchronisation, source
   lisible) et auteur de la confirmation enregistrés ; aucune condition de transition contournée.

   **Application par politique** (RC-01, RC-04 du 2026-09-28) : pour un connecteur, un import planifié, une
   extension ou un automatisme **non IA**, une politique explicite (de la connexion, de l'extension), accordée par une
   permission (R-21), peut autoriser l'application **sans confirmation de chaque synchronisation**, aux conditions
   suivantes :
   1. exécution par les services du noyau, avec les mêmes contrôles qu'une saisie ; aucune condition de transition
      contournée ;
   2. provenance (connexion ou extension, source lisible) et compte qui a configuré la politique enregistrés ; trace
      dans l'historique ;
   3. réversible quand c'est possible ;
   4. **confirmation des opérations sensibles**, désignées par la politique ; à défaut de choix, **au minimum** :
      suppression ou archivage d'un objet, écrasement d'une valeur modifiée des deux côtés, décision arrivant dans un
      état terminé ; **plus** celles que fixe la conception du domaine (`conception/FOURNISSEURS.md` §3.1 : premier
      envoi hors du poste, élargissement du périmètre ; `conception/EXTENSIONS_CODE.md` §3.1 : action en masse,
      première écriture hors du périmètre) — valeurs prudentes par défaut, réversibles.

   Sans politique, la confirmation ligne par ligne ci-dessus s'applique. Les **sorties d'IA** passent toujours par
   `proposals.create` et une acceptation humaine (D-08). Qui peut confirmer un import ou une synchronisation, ou
   configurer une politique, relève des droits (R-03, R-21).
6. **Liens** : genres du noyau `relates`, `depends_on`, `produced_by`, `decided_in` ; genres propres à un module
   préfixés (`meetings.agenda_item`).

## 3. Persistance locale

- Migrations : `src/backend/modules/<module>/migrations.ts`, identifiants `<module>.NNNN_nom`, **jamais modifiées
  après fusion** ; tables préfixées par le module (`meeting_…`, `backup_…`).
- Fichiers gérés : sous `files/<module>/…` dans le dossier de l'espace, métadonnées en base.
- Interdits : écrire hors du dossier de l'espace (sauf export explicite choisi par l'utilisateur), modifier
  `events`, modifier une version de méthode publiée, contourner le verrou. Exception consignée (revue du moment C de I,
  C-I-11) : des fichiers de travail peuvent être écrits dans le dossier temporaire du système pendant une opération
  (sauvegarde, inspection et installation d'une extension) et sont supprimés à sa fin, y compris en cas d'échec.
  Connecteurs par fichiers (UC-39) : le fichier d'échange d'une connexion est choisi par l'utilisateur hors de l'espace
  et réécrit à chaque synchronisation confirmée ; l'écriture passe par un fichier temporaire placé à côté
  (`.project-os-tmp`), puis un renommage, la version précédente étant copiée dans l'espace (revue du moment C de J).
- Sauvegarde automatique avant migration : via le crochet `beforeMigrate` (module `backup`), asynchrone depuis l'écart
  EC-25 : progression annoncée à l'ouverture (`workspace.opening`), annulable jusqu'au début des migrations.
- Durcissement NTFS sous Windows (CH-102, SEC-D-5) : dossier de l'espace, réglages du poste et dossiers de point
  limités par ACL au compte courant et à SYSTEM (`icacls` : héritage retiré, deux attributions héritables,
  propagation à la descendance) ; marqueur `.project-os-acl` à la racine d'un dossier durci — propre au poste,
  lié au chemin et au compte, jamais exporté ; résultat tracé au journal (`security.acl.*`) ; hors NTFS, repli
  documenté (`git show 36ebb85d1:docs/securite/SEC102_ACL_NTFS.md`).

## 4. Configuration des méthodes

- Format `project-os/method` v1 (`method.ts`) ; validation structurelle (zod) + cohérence croisée
  (`validateMethodDefinition`).
- Cycle : brouillon (`methods.createDraft`, `updateDraft`) → publication immuable (`methods.publish`) →
  import sans remplacement silencieux (`methods.importDefinition`).
- Configuration propre à un module : bloc `modules.<id>` de la définition, validé par le module ; en son absence, le
  module applique un comportement par défaut documenté.
- Toute modification d'une méthode fournie incrémente sa version (les versions déjà installées restent intactes).

## 5. Interfaces entre modules

### Backend

```ts
// src/backend/modules/<module>/index.ts
export const monModule: BackendModule = {
  id: 'monmodule',
  migrations: [/* monmodule.0001_… */],
  createHandlers: (ctx) => ({ 'monmodule.faire': (p) => ctx.requireSession()… }),
};
```

Un module peut utiliser : les services du noyau (`session.items`, `session.projects`, `session.links`,
`session.proposals`, `session.history`, `session.methods`), `session.db` pour **ses propres tables**, `ctx.app`
(espaces, profil). Il ne peut pas importer un autre module.

### Interface

```ts
// src/renderer/features/<module>/index.tsx
export const monFeature: FeatureModule = {
  id: 'monmodule',
  sections: [{ key: 'monmodule', label: '…', order: 20, render: () => <MaPage /> }],
  projectTabs: [{ key: 'monmodule', label: '…', order: 10, isAvailable: (ctx) => …, render: (ctx) => <MonOnglet ctx={ctx} /> }],
};
```

Un module d'interface appelle l'API par `call('<méthode>', params)` (`src/renderer/api/client.ts`), charge ses données
avec `useQuery` (rechargement automatique après écriture), réutilise `components/` et, en lecture seule,
`features/projects` (ex. `StateBadge`, `ItemEditor` via `ctx.openItem`). Styles : fichier CSS du module, classes
préfixées par l'identifiant du module, règles dans `@layer ecrans { … }`, valeurs par les jetons de `jetons.css` ; ne pas
modifier `styles.css`. Règles complètes : `docs/ergonomie/CHARTE.md`.

## 6. Critères de qualité (définition de « terminé » technique)

Un chantier ne demande l'intégration que si **tout** est vrai :

1. `npm run verify` passe (types, frontières, tests unitaires/intégration, e2e Electron).
2. Chaque UC revendiqué a **au moins un parcours e2e** dans l'application assemblée et des tests d'intégration des
   règles (cas nominal + erreurs principales + persistance après réouverture quand c'est pertinent).
3. Erreurs : codes du contrat, message compréhensible en français, aucun échec silencieux, aucune écriture partielle.
4. Accessibilité : champs étiquetés, navigation clavier, focus géré dans les dialogues, information jamais portée par
   la seule couleur.
5. Interface en français ; libellés neutres quand ils dépendent d'un type configuré (pas de « Nouvelle risque »).
6. Aucune dépendance nouvelle sans revue de licence consignée (licence permissive pour ce qui est distribué) ;
   `npm run licenses` passe.
7. Aucun appel réseau dans un parcours essentiel ; aucune fonction essentielle dépendante d'une IA.
8. Fiche de chantier à jour : UC couverts, fichiers, commandes exécutées et résultats, limites, questions ouvertes.

Statuts de suivi (`DELIVERY_PLAN.md`) : `non commencé`, `en conception`, `en développement`, `intégré`, `vérifié`,
`bloqué`. **Intégré** = fusionné dans la branche de coordination et tests verts sur l'assemblage ; **vérifié** = en plus,
parcours e2e de l'UC passé sur l'application assemblée (et, pour UC-01, sur Windows).

## 7. Processus de modification d'un contrat

1. Le chantier décrit le besoin dans sa fiche (contexte, proposition, compatibilité).
2. La coordination tranche, modifie le contrat sur la branche de coordination, incrémente le journal ci-dessous.
3. Les chantiers fusionnent la branche de coordination dans leur branche.
Changement additif = même version de contrat ; changement incompatible = nouvelle version + migration.

## 8. Journal des contrats

Le journal est rangé par mois dans `docs/contrats/` (D-381) : [2026-09](contrats/journal-2026-09.md), [2026-10](contrats/journal-2026-10.md), [2026-11](contrats/journal-2026-11.md), [2026-12](contrats/journal-2026-12.md). Tout changement de contrat ajoute sa ligne au fichier du mois en cours.

Décision de coordination sur la demande A-3 : la lecture **en lecture seule** des tables du noyau par le module
`backup` (journal, export, résumé de sauvegarde) est tolérée. Toute évolution du schéma du noyau doit donc vérifier
`tests/integration/audit.test.ts` et `backup.test.ts`. Si le couplage devient gênant, les filtres du journal seront
déplacés dans un contrat `history.*` enrichi.
À l'intention du chantier B : l'éditeur du Studio devra, à terme, permettre de saisir formules, contrôles et
transitions dérogeables ; en attendant, il doit **conserver** ces propriétés quand il réécrit une définition.

## 9. Partage des transcriptions et fichiers par empreinte (lot K-14 et C5, 2026-10-02) ; réplication partielle (R-48, §9.7)

Lot de contrat unique écrit par la coordination (suites de la revue `git show 36ebb85d1:docs/chantiers/controle/revues/2026-10-02-revue-ADR-K8-r4.md`,
qui font foi ; `git show 36ebb85d1:docs/chantiers/controle/analyse-2026-09-30-decoupage-C4-C7.md` §3.3), corrigé après sa vérification
ciblée indépendante du 2026-10-02 (« prêt sous réserves », constats K14L-1 à K14L-17 ; choix de la coordination). Choix techniques
réversibles (R-42) ; les points métier ont été tranchés par le propriétaire (R-46, A à F, réponse « a » du 2026-10-02 :
les choix prudents du relecteur deviennent des règles, `coordination/reponses/REP-20261002-1250-R-46.md`). **Aucun code de partage** dans ce lot : contrats, constantes, squelette d'API, source
d'un rejeu et tests de contrat seulement (`git show 4a6a86eb0^:tests/unit/contrat-k14.test.ts` (retiré), `git show 4a6a86eb0^:tests/unit/contrat-k14-rejeu.test.ts` (retiré),
`tests/unit/contrat-c5.test.ts`).

### 9.1 Règles communes

1. **Aucun texte dans les paramètres d'une opération** : ni texte issu de l'enregistrement (transcription, citation),
   ni titre de réunion. Les opérations `recordingShares.*` ne portent que des métadonnées (identifiants, dates, auteur,
   empreinte, taille, règle de conservation ; seul texte libre admis : la justification de cette règle, saisie pour
   R-31, bornée à 2 000 caractères, dite « visible de toute l'équipe » à la saisie). **Aucun titre ni aucune date de
   réunion** dans les paramètres captés, dans les lignes répliquées (K14-12, décision R-46 D : « titre et date » réservés
   aux lecteurs du projet ; date ajoutée le 2026-10-02, MC31-M-1), **ni dans `events.data` écrit
   par un gestionnaire capté** (identifiants seulement, K14L-5). La date de l'enregistrement, proche de celle de la
   réunion pour une capture du micro, suit la même règle : le contrôle des portées « à venir » et « anciens » repose sur
   une indication calculée à l'origine (choix réversible de la coordination, R-42 ; M la définit avant que
   `recordings.0006` soit figée ; si un contrôle exige la date elle-même, M le dit avec sa raison et la coordination
   tranche). La portée invoquée (`coveringScope`) n'est vérifiable qu'à l'origine, seule à connaître la date de
   l'enregistrement : un auteur qui modifie son poste peut partager un enregistrement ancien sous une autorisation « à
   venir » (risque écrit et accepté par la coordination : il détient déjà le texte, MC32-M-1) ; pour un poste honnête
   mais en retard, `publish` porte la référence de l'autorisation en vigueur à l'origine, et le gestionnaire refuse au
   point un partage fait sous une autorisation retirée ou remplacée (choix réversible, R-42). La demande d'accord
   (`requestGrant`) porte l'identifiant de la réunion (`meetingId`, identifiant seul) pour que le responsable sache de
   quelle réunion il s'agit s'il lit le projet (MC32-M-2) ; comme la portée, le lien entre l'enregistrement et cette
   réunion n'est vérifiable qu'à l'origine (`recordings` est propre au poste) : au rejeu, le gestionnaire vérifie
   seulement dans `items` (répliquée) que `meetingId` désigne une réunion du projet donné (MC33-M-5). **Échéance de
   conservation d'un partage** (`retention.dueAt`, choix réversible de la coordination, R-42, MC33-M-1) : elle court
   **depuis le partage** (heure de création du partage, déjà répliquée), jamais depuis la création de l'enregistrement
   ou de la transcription, pour que `dueAt − durationDays` ne redonne pas la date de l'enregistrement ; la purge de
   l'origine (retrait par la file à l'échéance de l'original) reste le chemin normal ; une copie dont l'origine a
   disparu vit au plus l'écart entre la création de l'original et son partage au-delà de l'échéance de l'original
   (limite écrite) ; test du gestionnaire : `dueAt − durationDays` égale l'heure du partage, avec une marge de **10 minutes avant et 5 minutes après** pour l'écart d'horloge entre l'origine et le point (MC34-M-6, choix réversible : une marge d'une heure laissait passer une échéance comptée depuis un enregistrement partagé dans l'heure). Sont vérifiables **à l'origine seulement** (liste complète, MC34-M-12) : la portée invoquée, le lien enregistrement-réunion, l'appartenance de l'enregistrement au projet donné, l'auteur de l'enregistrement, l'accord d'enregistrement en vigueur, l'empreinte et la taille du contenu. **Aucune contrainte
   `CHECK` à liste de valeurs** dans une table répliquée (sorte, portée, état d'un partage ou d'une demande ; MC31-M-7,
   MC32-M-4, MC33-M-3) : la valeur est validée par le contrat à l'entrée du gestionnaire et au rejeu ; un état nouveau
   n'exige pas de reconstruire une table répliquée. **Limite générale** (MC32-M-7), **levée par R-48** (option (b), réécrite par K au lot L0, C-4 ; la règle R-46 D est
   inchangée, seul le moyen change, MA48-12) : jusqu'aux lots L1 et L2 de la mission 4 de K, l'objet réunion (titre,
   date) est un objet du noyau (`items`), copié comme tout objet de projet sur tous les postes de l'équipe et masqué à
   l'écran aux comptes qui ne lisent pas le projet ; **à partir de L1 et L2**, un poste ne reçoit que les projets que le
   compte qui le synchronise lit (portée « projet » des tables, §9.7), et une réunion n'est copiée que chez ses lecteurs
   et, en copie de lecture, chez ses invités (R-48 ; R-46 D étendue aux invités) : titre et date ne quittent plus le
   cercle des lecteurs et des invités. Les **identifiants** (MC34-M-1 : UUID v7, qui portent leur heure de création)
   suivent la même portée : les lignes du partage sont de portée projet, remises aux seuls lecteurs ; **la mesure des
   identifiants opaques devient sans objet pour le partage** (C-4). Restent visibles de toute l'équipe, résidu accepté
   par le propriétaire (Q-6, Q-15) : les identifiants de projet cités par les attributions et permissions, et les noms
   de projet cités dans les textes des événements de rôle. Le titre et la date voyagent dans le contenu, une enveloppe stricte
   (`RecordingShareEnvelope` : format, version, sorte, titre, date, texte), servie aux seuls lecteurs, écrite par
   `encodeRecordingShareEnvelope` (non-conformité : `VALIDATION` avec le champ en cause, K14L-11) et lue par
   `decodeRecordingShareEnvelope` (taille bornée, UTF-8 strict, objet strict). Le texte reçu est montré en texte seul,
   jamais interprété. Garde-fous (tests) : par nom (aucun paramètre capté nommé comme un titre ou un texte) et **par
   type** (toute chaîne captée est un identifiant de 64 caractères au plus, une date, une heure, une empreinte, une
   énumération, ou `retention.justification`) ; aucune colonne de `sharesTable` qui corresponde à
   `/title|text|excerpt|transcript|summary/`.
2. **Une seule règle d'identifiants** (K14-13) : les identifiants des lignes répliquées (partage, demande) sont créés
   par le gestionnaire (`session.newEntityId()`) et imposés au rejeu par `createdIds` ; ni `shareId` dans `publish`
   ni `grantId` dans `requestGrant` ; `publish` crée **une seule** ligne de `sharesTable`.
3. **Un seul magasin** (C5 et ADR-K8, K14-3) : au point, `managedFiles` et `sharedContent` passent par le même magasin
   et le même canal (`/v1/contents/<sha256>?projectId=`, clé (empreinte, projet)). Un couple n'est retiré du point que
   si **aucune** ligne `active` d'un `sharesTable` ni **aucune** ligne d'une table `managedFiles` ne le désigne (sans
   `projectColumn` : la référence vaut pour tout projet) ; le balayage du point ne vise que les contenus désignés par
   une déclaration ; `PRAGMA user_version` posé avant tout changement de schéma du magasin. Sur le poste, un fichier
   géré a son contenu dans `CONTENTS_DIR` ; un contenu partagé n'y est **jamais** rangé (`contentTable`, propre au
   poste, hors de l'état initial). `CONTENTS_DIR` part avec l'état initial (sous `files/`) : seuls des contenus désignés
   par `managedFiles` y sont rangés, et la préparation de l'état initial (K) retire de la copie tout contenu non désigné
   (K14L-13).
4. **Écrivains de `contentTable`** (K14-7) : lignes `published` écrites par M dans la transaction de `publish`
   (`account_id` = auteur, `state = 'held'`, `received_at` et `notice` à `NULL`, K14L-15), supprimées par M (arrêt,
   purge, conservation de l'origine), jamais modifiées par K (état du dépôt tenu par K hors de cette table) ; lignes
   `received` écrites, changées et supprimées par K seul ; chacun lit l'autre direction. **Partage devenu non actif par
   une opération reçue** (arrêt ou purge faits sur un autre poste, MC34-M-4, choix réversible de la coordination) : M
   retire la ligne `published` de l'origine hors rejeu (appel de premier niveau non capté, après la réception ou à
   l'ouverture de l'espace), jamais dans le rejeu ; K ne dépose que pour une ligne `published` dont le partage est
   `active` (un contenu arrêté ou purgé n'est jamais redéposé).
5. **File = appel de premier niveau** (K14-8, K14L-3, K14L-15) : M écrit la file (`outboxTable` : ajout dans la
   transaction de l'écriture locale, avec le **compte attendu** `account_id` = titulaire du jeton du poste à l'ajout,
   ou, s'il est inconnu (`tokenAccountId` `null` : nouveau jeton non encore confirmé, MC32-K-2, choix réversible de la
   coordination), le compte choisi ; une écriture locale, un retrait d'accord surtout, n'est **jamais refusée** faute de
   titulaire connu ; retrait de l'élément dans la transaction de l'appel qui l'exécute) ; K l'exécute : chaque élément
   est un appel de premier niveau par le dispatcher (schémas, contrôle d'accès, capture), hors de toute opération en
   cours, sous le compte attendu, qui doit être le compte choisi et le titulaire **confirmé** du jeton (sinon gardé et
   présenté ; titulaire inconnu : gardé jusqu'à la confirmation) ; méthode hors
   `outboxMethods`, refus ou erreur : gardé et présenté, jamais envoyé ni perdu ; **le dernier essai et le dernier
   refus sont tenus par K hors de la file**, dans ses propres tables. Moyen existant, vérifié par test : depuis un
   gestionnaire de `sync`, `session.outsideOperation(() => ctx.app.call(…))` ouvre une opération de premier niveau
   captée, distincte (un appel simplement imbriqué appartiendrait à l'opération du poste, non captée). Méthodes « file
   seulement » (`flagConsentWithdrawn`, `retire`) : à l'origine, le gestionnaire exige un élément qui correspond —
   même méthode, mêmes paramètres, **compte choisi = compte attendu** (`outboxCallMatches`, option (b) de K14L-3) —,
   sinon `FORBIDDEN`, cause `queue_only`. **Reste de risque écrit** : le même compte qui reproduit l'élément en appel
   direct l'exécute plus tôt (exécution anticipée, sans aucun droit nouveau : même méthode, mêmes paramètres, même
   contrôle d'accès) ; K ne propose jamais ces méthodes dans ses écrans. Le module n'écrit jamais une table répliquée
   hors d'un appel.
6. **Lecture de l'état** (K14-1, K14L-8) : le poste lit d'abord l'état de sa ligne répliquée, reçue avant tout `HEAD`
   du même cycle, et décide d'après elle ; le code du point ne fait que confirmer. Le point répond `410` d'après
   `sharesTable`, après la décision de lecture (non-lecteur : `404`), **seulement si aucune ligne `active` ne désigne
   le couple (empreinte, projet)** demandé (la route est adressée par empreinte, pas par partage) ; code d'après
   l'état : `stopped` et `consent_withdrawn` → `share_stopped`, `purged` et `retired` → `share_purged`. Un `404` ne
   retire une copie détenue que si la ligne est encore `active` et que le compte ne lit plus le projet d'après l'état
   d'accès répliqué du poste ; sinon : « contenu absent du point », copie gardée et signalée, et l'origine dépose de
   nouveau d'elle-même (§9.3, chemin (4)) ; un `404` sur une copie `pending` est un nouvel essai, sans annonce, puis
   annoncé après le délai fixé par K. Effets de chaque état : `SHARED_CONTENT_STATE_EFFECTS` (`active` : servi ;
   `stopped`, `consent_withdrawn` : retiré du point, copies gardées et signalées ; `purged`, `retired` : retiré, copies
   supprimées partout).
7. **Retrait d'accord** (K14-9, décision R-46 B) : `flagConsentWithdrawn` est rangé dans `methods.stop`
   (contenu retiré du point, copies signalées « accord retiré », suppression partout proposée à l'auteur).
8. **Historique propre au poste : dérogation en ajout seul** (ADK9-5 retenu) : `stationEventKinds` (genres
   `events.entity_kind`, jamais des actions) ; lignes retirées de la seule **copie** de l'état initial et de l'espace
   rejoint après `sync.join`, déclencheurs levés puis recréés dans la même transaction de cette copie ; l'historique
   reste en ajout seul partout ailleurs, celui du poste d'origine n'est jamais modifié ; nombre et plage des numéros
   retirés gardés sans contenu, lus par le contrôle d'intégrité (« lignes propres au poste d'origine retirées (R-35,
   Q3) » au lieu d'une lacune). **Un seul responsable, K** (K14L-2) : une table de K **reproduite** (déclarée dans
   `reproducedTables`, comme `events`), cumulative, ni répliquée (`workspace_meta` l'est : la concordance du poste
   d'origine différerait) ni propre au poste (`removeStationData` la viderait à chaque `sync.join`) ; lue par une
   fonction exportée par K, que `src/backend/modules/backup/audit.ts` (coordination) appelle (fait au moment C MC36 :
   plages bornées aux numéros attribués, regroupées, chaque groupe plafonné à ses numéros réellement absents ; champ
   `retiredStationEvents` d'`AuditIntegrity` ; exception de frontière nominative `audit.ts` → `sync/station.ts`, noms
   `retiredStationEventRanges` et `RetiredStationEventRange` seulement). Limite (MC36-C-3) : contrôle de cohérence, pas
   une preuve contre qui modifie le fichier de l'espace (lever les déclencheurs permet déjà de renuméroter). K traite ces genres comme
   des événements propres au poste partout où l'historique est comparé (K14L-16).
9. **Fichiers par empreinte** (C5) : une méthode qui porte un `FileRef` de premier niveau (`FILE_REF_PARAM` :
   `fileRef`, `fileRefs`, `…FileRef`, `…FileRefs`) reste capturable (ni chemin local ni octets ; vérifié sur le
   dispatcher réel) ; jamais de référence imbriquée ni sous un autre nom (garde-fou statique sur tous les contrats) ;
   tout contrat emploie `fileRefSchema`. Le nom affiché (`isSafeFileRefName`, K14L-6) est portable : ni `<>:"|?*`, ni
   séparateur, ni caractère de contrôle ou de sens d'écriture (U+202A à U+202E, U+2066 à U+2069, U+200E, U+200F,
   U+061C), ni point de code ignorable (Unicode `Default_Ignorable_Code_Point`, revue MC48-K-4, jointures U+200C et
   U+200D comprises, revue MC49-C-11), un sélecteur de variante (`Variation_Selector`) n'étant admis que seul et juste
   après un pictogramme, un idéogramme ou une lettre mongole (revue MC49-C-3), ni point ou espace final, ni nom réservé
   de Windows (`isPortableSegment`, `src/core/domain/archive-paths.ts`) ; `withoutInvisibleChars` (même fichier) est
   la seule source du nettoyage d'un nom affiché (revue MC49-C-2 ; employée par le magasin de K, `displayName`).
   **Règle figée avant le branchement** de `ModuleContext.files` (revues MC49-C-7 et MC50-CO-5) : ne plus la modifier,
   ni pour la resserrer ni pour l'élargir (jointures comprises), sans version du contrat ou tolérance au rejeu, sans quoi
   un poste refuserait au rejeu une opération admise par un poste d'une autre version ; les propriétés Unicode employées
   dépendent aussi de la version du moteur. Moitiés isolées de paires UTF-16 refusées, et jamais produites par
   `portableFileName`, qui ne coupe plus une paire (revue MC50-CO-1) ;
   il n'est **jamais** un segment de chemin (`FilesPort.materialize`). Parcours de dépôt (K14L-12) : deux appels de
   premier niveau (dépôt non capté, puis appel capturable qui porte la référence), ou appel capturable lancé par
   `session.outsideOperation(() => ctx.app.call(…))` ; jamais un simple appel imbriqué, qui serait non capté sans le
   dire. Proposition à trancher par la coordination : une méthode commune du poste (par exemple `workspace.stageFile
   { path } → FileRef`) pour que chaque module n'en invente pas une. `sync` garantit la présence du contenu au point
   avant d'y faire accepter l'opération et sur le poste avant le rejeu, sinon `retry`. `CONTENTS_DIR`
   (`files/.contents`) est réservé : jamais dans `stationFileDirs`, jamais désigné par `managedFiles` ni par
   `materialize` ; reconnu sans la casse et sous ses alias de Windows (point ou espace final, flux `:`), chemins
   normalisés (`.` et `..`) avant le test (`isReservedFilesEntry`, `isUnderContentsDir`, K14L-7) ; depuis la revue
   MC48-K-4, segments résolus par `resolvedFilesSegment` (forme NFKC : `ſ` vaut `s` ; points de code ignorables retirés ;
   casse repliée) et **tout nom court 8.3** de premier niveau (`CONTEN~1`, `RECORD~1` : `isShortNameAlias`) tenu pour
   réservé, faute de savoir quel nom long il désigne. Le magasin de K **refuse** de même tout premier segment dont le
   nom résolu est celui d'un dossier propre au poste (revue MC49-C-1, levée au moment C MC51). Le **retrait** des dossiers propres
   au poste d'une copie (`removeStationData`) compare au contraire étroitement (`normalize('NFC')`, casse repliée par
   les majuscules ; ni NFKC, ni retrait d'ignorables, de points ou d'espaces) : il ne retire jamais un dossier de
   l'utilisateur au nom seulement semblable (revue MC50-C-1, choix réversible de la coordination). Limite (revue
   MC51-C-2) : sous HFS+ (ancien système de macOS), qui ignore certains caractères invisibles, un dossier créé par
   l'utilisateur sous le nom d'un dossier propre au poste augmenté d'un tel caractère serait le même dossier et ne
   serait pas retiré ; APFS, NTFS et ext4 ne sont pas concernés.
   `resolvedFilesSegment` est idempotente (repli de casse `toLowerCase().toUpperCase().toLowerCase()`, NFKC après le
   retrait des ignorables et après le repli ; revues MC49-C-4 et C-8). Un module ne matérialise que sous ses propres
   dossiers de premier niveau de `files/`, de noms fixes (`documents`, `meetings`…), jamais sous un nom de premier
   niveau venu d'une saisie ou d'un autre poste (revue MC49-C-6 : la règle des noms courts 8.3 ferait échouer le rejeu).
10. **`ModuleContext.files` branché** (K-21, coordination) : `src/backend/app/backend-app.ts` remet à chaque module le
    même port délégué ; chaque appel agit sur le magasin de l'espace ouvert au moment de l'appel
    (`WorkspaceContentStore` de K, une instance par session rattachée, oubliée au détachement) ; `WORKSPACE_NOT_OPEN`
    sans espace ouvert, y compris dans `onSessionOpen`, appelé avant le rattachement : un module n'y appelle donc jamais
    `ctx.files` (l'erreur ferait échouer toute l'ouverture, revue MC50-BR-4). Les temporaires d'un arrêt brutal
    (`.pos-tmp-…`) sont retirés à chaque ouverture (`cleanTemporaries()`), jamais par le constructeur ; un magasin
    refusé (lien, fichier) n'empêche pas l'ouverture, et `stage`, `materialize`, `has` et `lend` le refusent
    (`VALIDATION`, revue MC50-BR-1) ; sous un dossier non sûr (inscriptible par tous sans bit collant, ou d'un autre
    compte que l'utilisateur et root, MC50-K-2), l'ouverture réussit, les temporaires restent et les écritures sont
    refusées (revue MC51-BR-3). Un appel en cours garde le magasin de son début, même si l'espace est fermé
    entre-temps (limite, revue MC50-BR-3). Le champ est obligatoire dans le type ; seul `backend-app.ts`
    construit le magasin, quelle que soit la couche (`scripts/check-boundaries.mjs`, revues MC48-K-13 et MC51-BR-2) ; une
    restauration de sauvegarde rend le magasin en 0o700 et ses contenus en 0o400, quel que soit l'umask (MC51-K-10), et `files/`
    en 0o755 quel que soit l'ordre des entrées de l'archive (MC52-CO-1). Vérifié par `tests/unit/contrat-c5.test.ts`
    (port unique, deux espaces, fermeture, temporaire retiré, magasin refusé sans échec de l'ouverture). Depuis D-500, les
    contenus sont chiffrés : `lend` prête une copie en clair le temps d'un geste, à la place de `pathOf` ; format et lecture
    par blocs dans `docs/formats/MAGASIN.md`.
11. **Accès** (K14-16) : sans précision de K, les 16 méthodes `recordingShares.*` relèvent de la règle par défaut
    (portée espace, écriture, permission explicite ; jamais par nature ni par un autre groupe ; vérifié). Sans
    gestionnaire, le dispatcher répondait `UNSUPPORTED` (« Opération inconnue ») avant tout contrôle, en mode individuel
    comme en équipe, sans rien écrire (vérifié) ; **depuis le moment C MC34** (gestionnaires de M intégrés, demande
    M-14) : en mode individuel, `publish` et `retire` sont refusés (`FORBIDDEN`, cause `individual_mode`) et `list` est
    vide, sans rien écrire (test « méthodes livrées » de `git show 4a6a86eb0^:tests/unit/contrat-k14.test.ts` (retiré)). Aucun module backend `recordingShares` n'est pré-câblé : les
    gestionnaires seront enregistrés par le module `recordings` (ADK9-3), qui reste capté pour `recordingShares.*`
    malgré son motif `recordings.*` (vérifié sur le dispatcher). **Balayage des droits de Q** (K14L-10,
    `git show df7aed8eb^:tests/qualite/droits-balayage.spec.ts` (retiré), hors `verify`) : Q range « non livrée » la liste fermée
    `RECORDING_SHARE_CAPTURED_METHODS` + `RECORDING_SHARE_READ_METHODS` (seules méthodes sans gestionnaire) tant qu'elles
    répondaient `UNSUPPORTED`. Depuis le moment C MC34, aucune ne répond plus « non livrée » (les 16 sont refusées pour
    un compte sans attribution) ; **Q a retiré l'exemption au moment C MC35** (`b112a60`, suite MC31-Q-1, MC35-Q-2) :
    toute méthode `UNSUPPORTED` fait de nouveau échouer le balayage.
12. **Échéance de `retire`** (K14-13, K14L-4) : contrôlée **à l'origine** (appel non rejoué, horloge du poste) et **au
    point** (horloge du point), toujours sur `session.clockNow()`, jamais sur `session.now()` (heure de l'opération
    pendant un rejeu) ; **jamais** au rejeu, sur un poste, d'une opération reçue du point (le point fait foi). Moyen,
    contrat de la coordination codé dans ce lot : `ReplayRequest.source?: 'point' | 'received'`, posé par K dans ses
    appels de rejeu (`'point'` dans `git show 4a6a86eb0^:src/backend/sync-server/authority.ts` (retiré), `'received'` dans
    `git show 4a6a86eb0^:src/backend/modules/sync/service.ts` (retiré), seuls emplacements admis par le test), validé (toute autre valeur :
    `VALIDATION`, rien n'est exécuté), exposé aux modules par `session.callInfo().replaySource` (`'point'`,
    `'received'`, ou `null` hors rejeu ou sans source dite : le module applique alors la règle du point). Jamais un
    droit : le contrôle d'accès ne dépend pas de la source. Vérifié : valeur exposée pendant le rejeu et ses appels
    imbriqués, `null` hors rejeu, valeur invalide refusée, aucune fuite vers un appel concurrent, suivant ou tardif.
13. **Citations anciennes** (K14-5 (3), K14L-1, choix de la coordination) : à l'**origine** (poste qui passe en
    équipe), **avant** l'archive de l'état initial et **après** leur copie par M dans `recording_excerpts`, la
    coordination remplace `proposals.source_excerpt` par `UNSHARED_RECORDING_MENTION` sur le poste d'origine lui-même
    (le remplacement n'a lieu que pour une proposition dont la citation est **déjà** présente dans `recording_excerpts` ;
    sinon la proposition est gardée telle quelle et signalée, jamais perdue ; K14V-1). Exception (MC31-M-2, choix
    réversible de la coordination) : une citation dont la transcription a déjà été vidée par la conservation (R-31,
    `deleted_at` posé) n'est **pas** copiée par M ; à l'origine, la coordination la remplace quand même par la mention,
    sans copie, puisque la conservation en a déjà décidé la suppression :
    origine et copie restent concordantes (retirer dans la seule copie ferait refuser l'inscription du poste d'origine,
    `proposals` étant répliquée). Responsable : coordination (ligne `UC42.citations-anciennes-equipe` du registre) ;
    non codé dans ce lot. Test attendu : passage en équipe avec une citation ancienne, inscription du poste d'origine
    réussie (concordance), recherche brute de la citation au point et dans l'archive (absente), citation présente dans
    `recording_excerpts` à l'origine **avant** le remplacement (vérifié par le test). La copie des citations anciennes
    dans `recording_excerpts` est faite par **M** (sa table ; migration qui suit `recordings.0004_excerpts`, §9.4 point 1).
    Espaces déjà passés en équipe : aucun espace réel (décision R-46 E) ; aucune correction pour d'anciens passages.

### 9.2 et suivantes

Déplacées dans `docs/contrats/` (D-381), sans changement de texte : [partie 1](contrats/partage-1.md), [partie 2](contrats/partage-2.md). Elles décrivent surtout le travail en équipe, retiré de la V1 (D-312, D-313).
