# SAV-FINALISATION — Sauvegarde : toujours chiffrée, dossier synchronisé signalé, confirmation avant de baisser N

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes du chantier
  SAV (sauvegarde programmée et export, 2026-10-23), d'après son bilan de reprise `docs/chantiers/bilans-2026-12-05/SAV.md` (lecture
  seule) ; passage CH-313. SAV est clos à cette inscription : ses restes passent ici. *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- **Lancées maintenant, en parallèle** (fichiers disjoints) : **C0, contrat** (niveau 1, Opus 5.5, effort moyen ; une seule
  personne modifie le contrat ; passe avant T-B, T-C et T-D) et **T-A, SAV-1b-1** (aide d'essai et adaptation des essais, niveau 2,
  Sonnet 5.5, effort moyen). Branches `claude/sav-fin-c0` et `claude/sav-fin-ta`, parties de `claude/orch-sauvegarde`. **UC** : UC-02,
  UC-03. Passage **CH-313**. *(Orchestrateur, moment A, D-282.)*
- **Ensuite** (consignes ci-dessous) : **T-B, SAV-6b** et **T-C, SAV-5b** *après l'intégration de C0* (en parallèle l'une de
  l'autre) ; **T-D, SAV-1b-2** *après l'intégration de T-A, de T-B et de C0* (même `backup/index.ts`, règle O-20). **T-F, clôture** :
  coordination, à la fin. **Pas de T-E** (voir Q1).
- **Au début et à la fin** de chaque tranche : `node scripts/controle/check-overlaps.mjs --statique --chantier SAV-FINALISATION`.

## Décisions de la coordination (D-267, au plus prudent, réversibles)

- **Q1 (SAV-7, sauvegarde « à la fermeture »)** : (a) **non** : une échéance manquée est déjà rattrapée 2 minutes après l'ouverture
  suivante (`src/backend/modules/backup/schedule.ts` l. ~711 et ~1209-1213) et le rappel s'affiche après 7 jours ; pas de tranche T-E ;
  à dire au propriétaire.
- **SAV-1b** : lancée (O-6 acceptée, D-21 sans objet, D-19 réglée par une aide d'essai commune) ; l'ancien point D-20 (serveur
  commun installé ailleurs) en est détaché.
- **SAV-10** (archive d'état initial sans données du poste, serveur commun hébergé ailleurs) et l'ancien **D-20** → **SD**, en pause
  (ligne « prévu », responsable SD).
- **SAV-6b** se fait **sans `catalog.ts`** : en équipe, l'écran lit le droit avant d'appeler, sans aucun refus inscrit au Journal.
- **SAV-5b** : confirmation avant de baisser le nombre de sauvegardes gardées (R-14 : pas d'effacement sans choix explicite).

## Fichiers attribués

- **C0** : `src/core/contracts/api/backup.ts` (`backup.checkDirectory({ path, name? })` → `{ synced, alternative }` ; champ facultatif
  `trackedCount?` dans `ScheduleView`, l. ~263 ; commentaire de `backup.create`, l. ~42 : « sans mot de passe : appels internes
  seulement ») ; `docs/CONTRACTS.md` (journal § 8) ; nouveau `tests/unit/sav-fin-contrat.test.ts` ; ce journal.
- **T-A (SAV-1b-1)** : nouveau `tests/e2e/helpers/archive-initiale.ts` (sauvegarde chiffrée par le pont, puis `decryptPayload` de
  `src/backend/modules/backup/crypto.ts` l. ~719 vers un `.zip`) ; **passages annoncés (P-6), lignes de l'appel seulement** : e2e
  `tests/e2e/access-consequences-reach.spec.ts` (l. ~215), `connectors-equipe-bandeau.spec.ts` (l. ~87), `copie-partielle.spec.ts`
  (l. ~131), `d233-reception-signal.spec.ts` (l. ~78), `d2a-kanban-etiquettes-filtres.spec.ts` (l. ~1008),
  `documents-dossier-poste-neuf.spec.ts` (l. ~60), `fin-a-collaboration.spec.ts` (l. ~76), `team-setup.spec.ts` (l. ~247),
  `uc08-copie-regle.spec.ts` (l. ~100) ; qualité `tests/qualite/aides.ts` (l. ~324), `tests/qualite/coffre-restart.spec.ts` (l. ~33),
  `tests/qualite/equipe-deux-instances.spec.ts` (l. ~69), `tests/qualite/roles-projet-equipe.spec.ts` (l. ~60) ; ce journal.
- **T-B (SAV-6b, après C0)** : `src/backend/modules/backup/index.ts` (un gestionnaire nouveau, après `backup.listAutomatic`, loin du
  gestionnaire `backup.create` et des lignes `audit*`) ; nouveau `src/renderer/features/backup/SyncedFolderNotice.tsx` ;
  `src/renderer/features/backup/RestoreBackupDialog.tsx` ; `src/renderer/shell/Welcome.tsx` (passage, zone U) ;
  `src/backend/modules/backup/synced-folder.ts` (détection existante, si le gestionnaire doit l'étendre) ;
  `docs/guide/02-espace-sauvegarde.md` (le chapitre 1 est tenu par PIL-DOC : y renvoyer, ne pas l'écrire) ; nouveaux
  `tests/integration/sav-6b-dossier-synchronise.test.ts`, `tests/unit-web/sav-6b-avis-dossier.test.ts`,
  `tests/e2e/sav-6b-dossier-synchronise.spec.ts`.
- **T-C (SAV-5b, après C0)** : `src/backend/modules/backup/schedule.ts` (calcul de `trackedCount` dans la vue, sans nouvelle version
  du fichier de réglage) ; `src/renderer/features/backup/BackupPage.tsx` ; nouveaux `tests/integration/sav-5b-garder-n.test.ts`,
  `tests/unit-web/sav-5b-confirmation.test.ts`.
- **T-D (SAV-1b-2, après T-A, T-B et C0)** : `src/backend/modules/backup/index.ts` (gestionnaire `backup.create` seulement) ; nouveaux
  `tests/integration/sav-1b-toujours-chiffree.test.ts`, `tests/e2e/sav-1b-sauvegarde-chiffree.spec.ts` ; `tests/e2e/documents-dossier-poste-neuf.spec.ts` (une ligne
  d'appel de l'aide de T-A, passage P-6, moment C de T-B et T-C).
- **T-C r1 (après T-C, moment C de T-B et T-C)** : `src/backend/modules/backup/schedule.ts`, `src/renderer/features/backup/BackupPage.tsx`,
  essais `sav-5b-*` (existants ou nouveaux).

## Travail

### C0 (niveau 1)

Contrat ci-dessus ; essai **rouge d'abord** (`sav-fin-contrat`) : schéma accepté et refusé ; anciens appels inchangés. Vérifications :
`npm run typecheck`, `npm run lint:boundaries`, vitest (`sav-fin-contrat`, `backup*`). Aucune migration, aucun comportement changé.

### T-A (niveau 2)

1. Constat [vérifié par lecture] : un appel direct de `backup.create` sans mot de passe vers un `.zip` écrit une archive complète **en
   clair** (`backup/index.ts` l. ~328-371) ; T-D le refusera au premier niveau dans l'application de bureau ; ces 13 fichiers passent
   aujourd'hui par cet appel avec `desktop: true` et casseraient.
2. Aide commune `archive-initiale.ts` ; chaque fichier passe par elle (une ligne par appel). **Rouge d'abord** : injecter localement
   le refus de T-D dans une copie jetable (jamais commitée) : les 13 fichiers rougissent avant l'adaptation et restent verts après,
   avec le refus et sans lui. Les essais d'intégration et les e2e en processus (`testEnv`, `desktop: false`) ne sont pas touchés.
3. Vérifications : `npm run typecheck`, `node scripts/build.mjs`, les 9 e2e en **deux passes** par
   `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` (`team-setup.spec.ts` est connu instable : dire chaque rouge et
   son rejeu) ; les 4 parcours qualité là où un coffre existe (sinon le dire).

### T-B (niveau 1, après C0)

Essais rouges sur le code actuel : un dossier sous `~/Dropbox` d'un profil simulé (`HOME` du bac à sable e2e) donne l'avertissement et
le bouton « Utiliser <dossier du PC> », à l'accueil et à la restauration ; aucun avertissement hors d'un dossier synchronisé ; un
Observateur ne produit aucun refus au Journal. Mutations : avertissement retiré ; appel sans lecture préalable du droit.

### T-C (niveau 1, après C0)

Essais rouges d'abord : de « tout garder » à « garder 2 » avec 5 sauvegardes présentes, la confirmation annonce le nombre et
« Annuler » n'envoie aucun `scheduleSet` ; en montant N, pas de confirmation ; une sauvegarde effacée à la main n'est pas comptée ;
les sauvegardes gelées ne sont jamais annoncées comme effacées.

### T-D (niveau 3, Fable 5.2 : sécurité ; après T-A, T-B et C0)

Refus de l'archive en clair au premier niveau dans l'application de bureau (profondeur par `session.callInfo().depth`, bureau par
`ctx.app.opts`). Essais : `desktop: true`, appel direct sans mot de passe vers `x.zip` → `VALIDATION`, aucun fichier ni temporaire
écrit ; `hosting.createLocal` produit toujours son archive (appel imbriqué, `hosting/service.ts` l. ~400-421) ; `desktop: false` :
le clair reste permis (processus du serveur commun, `sync-server/authority.ts` l. ~564, 571) ; avec mot de passe : réussite ; e2e :
refus par le pont, en mots simples. Mutations : sans le contrôle de profondeur ; sans le contrôle `desktop`. Vérifications : passe
complète, plus les 13 essais de T-A.

**Jamais** (toutes tranches) : le registre, `.github/`, `src/core/access/**` (dont `catalog.ts`), `src/backend/modules/sync/**`,
`src/backend/sync-server/**`.

## Corrections de la relecture du moment A (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-282.)*

Relecture indépendante (niveau 1, Opus 5.5) : « prête avec corrections » ; T-A lançable ; C0 réduite.

- **1 (C0, bloquant levé)** : `backup.checkDirectory` ne peut pas entrer seule au contrat (la table des gestionnaires de
  `backup/index.ts` l. ~318 exige un gestionnaire pour chaque méthode ; `tests/unit/equipe-droits-g0-contrat.test.ts` l. ~164 et
  `tests/unit/equipe-droits-s2b-totaux.test.ts` l. ~24-41, ~57-58 figent le catalogue). **Choix de la coordination (option 1)** : C0
  garde seulement `trackedCount?` dans `ScheduleView` et le commentaire de `backup.create`. **La méthode `backup.checkDirectory`, son
  gestionnaire et sa ligne au catalogue passent à T-B** : ligne `always(…, POSTE)` comme `workspace.suggestDirectory` (elle lit seulement
  un chemin du poste, aucune donnée de l'espace ; l'écran n'a plus à lire le droit ; aucun refus au Journal) ; passages P-6 étroits à
  T-B sur `src/core/access/catalog.ts` (une ligne) et sur les deux essais figés (G0 : `always` 95 → 96 ; S2b : total 677,
  « toujours-permise » 96), annoncés à EQUIPE-DROITS (en pause ; précédents D-233 et `finance.earnedValue`). La décision « SAV-6b sans
  `catalog.ts` » et l'interdit « Jamais `src/core/access/**` » sont levés **pour cette seule ligne**.
- **2** : journal en sous-sections, une par tranche (« ### C0 », « ### T-A », puis les suivantes) ; chaque session écrit seulement sous
  la sienne.
- **3** : `docs/CONTRACTS.md` § 8 : la ligne de chaque contrat est écrite **par la coordination à l'intégration**, dans l'ordre
  d'intégration (comme AP-B2) ; C0 ne touche pas `docs/CONTRACTS.md`.
- **5** : `UC03.sauvegarde-programmee` (P8b, clos) passe à SAV-FINALISATION avant le moment A de T-C (fait au registre le 2026-12-05).
- **7** : `docs/exploitation/POINT_SYNCHRONISATION.md` : renvoi à l'avertissement depuis le tableau (`POS_SYNC_ARCHIVE`) et nom réel de
  l'archive (`.zip`) au § 2 (fait par la coordination le 2026-12-05).

## Journal

### C0

**Note de livraison C0 (2026-12-05)**, branche `claude/sav-fin-c0`, commit `57275a7` (contrat et essai) ; périmètre réduit par la
correction 1 du moment A (ni `backup.checkDirectory`, ni `docs/CONTRACTS.md`).

- **UC** : UC-03 (préparation de SAV-5b et SAV-1b) ; aucun comportement changé, aucune migration.
- **Fichiers modifiés** : `src/core/contracts/api/backup.ts` (champ facultatif `trackedCount?: number` de `ScheduleView`, après
  `listFullCount` ; deux lignes ajoutées au commentaire de `backup.create` : « sans mot de passe : appels internes seulement », et le
  refus d'un appel direct depuis l'écran dit « à venir (SAV-1b) », seul `*.posbackup` sans mot de passe étant refusé aujourd'hui) ;
  nouveau `tests/unit/sav-fin-contrat.test.ts` (6 essais) ; ce journal.
- **Rouge d'abord [vérifié]** : avant la modification du contrat, vitest 2 rouges sur 6 (champ absent, phrase absente) et
  `tsc -p tsconfig.node.json` 4 erreurs, toutes sur `trackedCount` ; après : 6/6 verts.
- **Vérifications exécutées [vérifié]** : `npm run typecheck` (sortie 0) ; `npm run lint:boundaries` (« conformes ») ; vitest un
  fichier à la fois : `sav-fin-contrat` 6/6 et les 23 fichiers `tests/{unit,unit-web,integration}/backup*` tous verts (424 essais).
- **Contrôle des chevauchements** (statique, début et fin) : « aucun chevauchement trouvé » ; signalés à la revue, sans lien avec C0 :
  `schedule-store.ts` hors attribution (ligne `UC03.sauvegarde-programmee`), `docs/CONTRACTS.md` attribué conditionnellement à
  plusieurs chantiers, `backup/index.ts` partagé (CH-111).
- **Hypothèses laissées à T-C** [H] : la définition écrite au commentaire (sauvegardes programmées présentes et suivies, gelées et
  effacées à la main non comptées ; absent = inconnu, à la différence de `frozenCount` où absent = zéro) suit la consigne de T-C ; T-C
  peut la préciser si le calcul l'exige (une seule personne modifie le contrat à la fois).
- **Limites** : aucun producteur ne remplit encore `trackedCount` (T-C) ; la ligne du § 8 de `docs/CONTRACTS.md` est à écrire par la
  coordination à l'intégration ; pas de passe complète ni d'e2e (hors consigne C0).

### T-A

**Annonces P-6 (T-A, 2026-12-05)** : passages de **la ligne d'appel seulement** (`backup.create` sans mot de passe → `archiveInitiale(page, archive)` + une ligne d'import), annoncés aux responsables des fichiers d'essais suivants (CH-313) : e2e `access-consequences-reach`, `connectors-equipe-bandeau`, `copie-partielle`, `d233-reception-signal`, `d2a-kanban-etiquettes-filtres`, `documents-dossier-poste-neuf`, `fin-a-collaboration`, `team-setup` (le bloc `page.evaluate` de 4 lignes est remplacé par l'appel), `uc08-copie-regle` ; qualité `aides.ts`, `coffre-restart`, `equipe-deux-instances`, `roles-projet-equipe`. Aucun fichier de `src/`, aucune autre ligne des essais touchée.

**Note de livraison T-A (SAV-1b-1)** — UC-02, UC-03.

- **Fichiers** : nouveau `tests/e2e/helpers/archive-initiale.ts` (sauvegarde chiffrée par le pont avec un mot de passe jetable, `decryptPayload` de `backup/crypto.ts` vers un `.zip`, fichier chiffré retiré) ; les 13 fichiers ci-dessus ; ce journal.
- **Rouge d'abord [vérifié]** : refus de T-D injecté localement dans `backup/index.ts` (copie de travail, **annulée par `git checkout`, jamais commitée** ; aucun fichier de `src/` dans le commit), construction, essais non adaptés : **9 e2e rouges sur 9** (`ROUGE-LOCAL`) ; qualité : **7 rouges** (3 fichiers + `aides.ts` par ceux qui l'utilisent).
- **Vert avec le refus [vérifié]** : 9 e2e, 2 passes, `23 passed` chacune ; qualité : 7 « skipped » (voir limites), l'aide a réussi avant le saut, aucun `ROUGE-LOCAL`.
- **Vert sans le refus [vérifié]** : `npm run typecheck` ; `node scripts/build.mjs` ; 9 e2e en 2 passes (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …`), `23 passed` chacune ; aucun rouge, `team-setup.spec.ts` compris (aucun rejeu nécessaire). Contrôle statique des chevauchements au début et à la fin : « aucun chevauchement trouvé ».
- **Limites** : (1) aucun trousseau (`gnome-keyring` absent) : les 4 parcours qualité s'arrêtent par `test.skip` au `sync.setToken`, après la création de l'archive ; la suite (inscription, deux postes) **n'a pas été exécutée ici** — à rejouer par `sh tests/qualite/avec-trousseau.sh` sur un poste équipé. (2) `decryptPayload` lit l'archive en mémoire : adapté aux petits espaces d'essai seulement. (3) Les essais d'intégration et les e2e en processus (`desktop: false`) ne sont pas touchés. (4) Rien n'est commité ni poussé de `src/` ; T-D reste à faire (refus réel).
- **Questions** : aucune.

- 2026-12-05 — **Moment C de C0 et T-A** : relecture indépendante (Opus 5.5) « conformes » toutes deux. C0 : seul le champ facultatif
  `trackedCount?` et le commentaire de `backup.create` ; rouge d'abord rejoué (2 rouges sur 6, puis 6 sur 6) ; 24 + 109 essais verts.
  T-A : aide sous `tests/` sans porte dans le produit (essai jetable : `.zip` déchiffré identique à l'archive en clair, restauration
  réussie) ; les 13 fichiers du bilan, une ligne d'appel chacun ; preuve rouge (refus injecté localement, 9 e2e et 7 parcours rouges)
  puis vert (deux passes, 23 réussis) ; rien d'injecté commité ; parcours qualité à rejouer sur un poste avec trousseau
  (`sh tests/qualite/avec-trousseau.sh`), limite écrite. Fusion octopus propre. Ligne de `docs/CONTRACTS.md` § 8 écrite par la
  coordination. Remarque pour T-D : `documents-dossier-poste-neuf` restaure encore un `.zip` en clair. Intégrées (`a9cf9921d`).
  T-B et T-C lancées. *(Orchestrateur, moment C, D-282.)*

### T-B

**Annonce P-6 (T-B, 2026-12-05)** : passages étroits de la correction 1 du moment A, annoncés à EQUIPE-DROITS (en pause) :
une ligne `'backup.checkDirectory': always('Signaler un dossier synchronisé', 'backup', POSTE)` dans `src/core/access/catalog.ts`
(après `backup.listAutomatic`) ; `tests/unit/equipe-droits-g0-contrat.test.ts` (`always` 95 → 96) ; `tests/unit/equipe-droits-s2b-totaux.test.ts`
(total 677, « toujours-permise » 96). Aucune autre ligne de ces fichiers.

**Note de livraison T-B (SAV-6b, 2026-12-05)**, branche `claude/sav-fin-tb`, commit `4cbda91` (code et essais) — UC-02, UC-03.

- **Fichiers** : `src/core/contracts/api/backup.ts` (méthode `backup.checkDirectory({ path, name? })` → `DirectoryCheck
  { synced, alternative }`, après `backup.listAutomatic`) ; `src/backend/modules/backup/index.ts` (gestionnaire après
  `backup.listAutomatic` et aide `checkDirectory`, loin de `backup.create` et des `audit*` ; réutilise `detectSyncedFolder` et
  `suggestLocalAlternative`, `synced-folder.ts` inchangé) ; `src/core/access/catalog.ts` (une ligne) ; nouveau
  `src/renderer/features/backup/SyncedFolderNotice.tsx` (avis et vérification retardée de 300 ms) ; `src/renderer/shell/Welcome.tsx`
  (passage zone U : avis sous « Dossier de l’espace ») ; `src/renderer/features/backup/RestoreBackupDialog.tsx` (avis sous
  « Dossier du nouvel espace ») ; `docs/guide/02-espace-sauvegarde.md` (§ « L’espace de travail » et renvoi depuis « Restaurer » ;
  chapitre 1 non touché) ; les deux essais figés ci-dessus ; nouveaux `tests/integration/sav-6b-dossier-synchronise.test.ts` (8),
  `tests/unit-web/sav-6b-avis-dossier.test.ts` (4), `tests/e2e/sav-6b-dossier-synchronise.spec.ts` (3) ; ce journal.
- **Rouge d'abord [vérifié]** : sur le code d'avant, intégration 8 rouges sur 8 (« Opération inconnue »), écran rouge (module absent),
  e2e 3 rouges sur 3 après `node scripts/build.mjs` (accueil : dossier par défaut sans avis réussi, puis avis introuvable sous
  `~/Dropbox` ; restauration : sauvegarde vérifiée, avis introuvable ; Observateur : opération inconnue).
- **Vert [vérifié]** : `npm run typecheck` (sortie 0) ; `npm run lint:boundaries` (« conformes ») ; `node scripts/build.mjs` (0) ;
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sav-6b-dossier-synchronise.spec.ts` : 3 passed ; vitest un fichier à
  la fois : `sav-6b-*`, G0 (15), S2b (3) verts ; série de 122 fichiers voisins (`backup*`, `equipe-droits*`, et tout essai citant
  `API_MODULE_PARAMS`, `backupParams`, `RestoreBackupDialog` ou `shell/Welcome`) : 116 fichiers d'essais verts (1418 essais),
  4 fichiers d'aides sans essai (`*-monde.ts`, `*-tirage.ts`), `ap-t15-relance1` rouge au premier passage puis **12/12 au rejeu
  seul** (un `git stash` de ma part, le temps de comparer `verifier-guide`, a retiré mes fichiers pendant ce passage), et **un rouge
  réel : `tests/unit/access.test.ts`** (voir points ouverts).
- **Mutations [vérifié]** : avis retiré (`SyncedFolderNotice` ne rend rien) → essai d'écran 2 rouges sur 4 ; ligne du catalogue
  retirée (la méthode suit la règle par défaut : administrateur seul) → intégration 2 rouges (catalogue, et refus inscrit au Journal
  pour l'Observateur). La mutation « appel sans lecture préalable du droit » de la consigne d'origine est sans objet depuis la
  correction 1 (méthode toujours permise, aucun droit à lire) : la mutation du catalogue la remplace.
- **Guide** : `node docs/guide/verifier-guide.mjs` sort 1 avec 4 erreurs, **identiques avant et après** la modification (référence
  `a7e7ec32` inconnue du clone superficiel ; liens de `04-projets-vues.md`) : aucune erreur ajoutée.
- **Contrôle des chevauchements** (statique, début et fin) : « aucun chevauchement trouvé » ; mêmes signalements qu'à C0, plus
  `UC02.dossier-synchronise` hors de la ligne UC de la fiche (à la coordination).
- **Choix de la session, à confirmer** : (1) le dossier proposé est `<profil>/Project OS/<nom>` (règle existante de
  `suggestLocalAlternative`), `<nom>` étant le dernier segment du dossier saisi (l'écran ne passe pas `name`) ; (2) un dossier
  synchronisé reste **permis** (avis seulement, création et restauration possibles, essayé en e2e) ; (3) l'avis se tait si la
  vérification échoue ; (4) texte de l'avis : risque de conflits ou d'espace abîmé, conseil de la sauvegarde chiffrée pour une copie
  hors du PC.
- **Points ouverts** : (a) **`tests/unit/access.test.ts` l. ~196** fige le plafond des méthodes toujours permises à 95
  (`toBeLessThanOrEqual(95)`) : troisième essai figé non nommé par la correction 1, hors des fichiers de T-B ; **non modifié** ; il
  faut un passage P-6 (plafond 96 et une ligne de motif « 95 + 1 = 96 (SAV-6b) : `backup.checkDirectory` … ») par la coordination
  ou son responsable avant l'intégration ; (b) ligne de `docs/CONTRACTS.md` § 8 pour `backup.checkDirectory` : à écrire par la
  coordination ; (c) `UC02.dossier-synchronise` peut passer à « intégré » après l'intégration (registre, coordination).
- **Limites** : vérifié sous Linux seulement, avec un dossier Dropbox simulé (`HOME` du bac à sable posé le temps du lancement dans
  l'essai e2e ; le produit lit seulement `os.homedir()`) ; Windows, OneDrive réel et « Documents » redirigé non essayés (recette
  Windows) ; services non reconnus inchangés (limites écrites de `synced-folder.ts`) ; pas de passe complète vitest ni des autres e2e.


### T-C

**Note de livraison T-C (SAV-5b, 2026-12-05)**, branche `claude/sav-fin-tc` — UC-03 (R-14 : rien n'est effacé sans choix explicite).

- **Fichiers modifiés** : `src/backend/modules/backup/schedule.ts` (nouvelle fonction à blanc `trackedPresentCount`, `trackedCount`
  ajouté à la vue quand un réglage existe ; **aucune nouvelle version du fichier de réglage**, le nombre n'y est jamais écrit) ;
  `src/renderer/features/backup/BackupPage.tsx` (décision `keepLowering`, fenêtre `KeepLoweringConfirm`, « Enregistrer la
  programmation » passe par elles ; un seul `backup.scheduleSet`, envoyé seulement sans baisse ou après l'accord) ; nouveaux
  `tests/integration/sav-5b-garder-n.test.ts` (6 essais), `tests/unit-web/sav-5b-confirmation.test.ts` (14 essais) ; ce journal.
- **Calcul** [vérifié] : `trackedCount` = sauvegardes de la suite cohérente (gelées exclues), au nom sûr, dans le dossier réel de la
  destination actuelle, présentes par leurs attributs (même taille, inscriptibles). L'écran annonce `max(0, trackedCount − (N − 1))`
  effacées (la sauvegarde suivante compte parmi les N) ; l'essai d'intégration montre que c'est **exactement** le nombre effacé au
  passage suivant (5 présentes, « garder 2 » : 4 annoncées, 4 effacées ; avec une effacée à la main : 3 et 3 ; avec une gelée : 3 et 3,
  la gelée reste).
- **Rouge d'abord [vérifié]** : sur le code d'avant, 6/6 (intégration) et 14/14 (écran) rouges ; après : 6/6 et 14/14 verts.
  Mutations (annulées) : gelées comptées → 1 rouge ; présence non vérifiée → 2 rouges ; confirmation aussi en montant N → 1 rouge.
- **Vérifications exécutées [vérifié]** : `npm run typecheck` (sortie 0) ; `npm run lint:boundaries` (« conformes ») ; vitest un
  fichier à la fois, tous verts : `sav-fin-contrat` 6, `backup-schedule-{echeances,rotation,run,sav4,store}` 25/76/20/16/16,
  `unit-web/backup-*` et `sav*` (dont `sav-5b-confirmation` 14), et les fichiers qui lisent `BackupPage` ou `scheduleGet`
  (`sav-anon-ecran-sauvegarde`, `equipe-droits-3a-sauvegardes`, `v2-4-ecran-sauvegarde-sans-format`, `m1-mots-ecrans`,
  `equipe-droits-g1a-sens-inchange`, `bao-16-nettoyage-d`, `w3-4-coffre-nom-de-la-rubrique`) ; `node scripts/build.mjs` ; e2e
  `sauvegarde-programmee.spec.ts` : 1 réussi. **Parcours jetable sur l'application assemblée** (fichier e2e temporaire, effacé, jamais
  commité) : 3 sauvegardes, « garder 2 » → fenêtre « 2 sauvegardes programmées seront effacées définitivement … des 3 présentes » ;
  « Annuler » → réglage inchangé (`keep` nul au fichier) ; accord → `keep` 2, aucun fichier effacé avant la réussite suivante ; monter à
  5 → aucune fenêtre.
- **Contrôle des chevauchements** (statique, début et fin) : « aucun chevauchement trouvé ».
- **Choix de la session, à confirmer** (au plus prudent, réversibles) : (1) nombre inconnu (vue sans `trackedCount`) : la
  confirmation est demandée quand même, sans nombre ; (2) baisse qui n'effacerait rien (assez peu de sauvegardes présentes) ou premier
  réglage : pas de confirmation ; (3) au-delà de 20 effacements, la fenêtre dit qu'ils se font sur plusieurs passages ; (4) une
  baisse faite en même temps qu'un changement de dossier est confirmée avec le nombre du dossier actuel (les sauvegardes de l'ancien
  dossier ne sont pas effacées tant que la destination n'y revient pas) ; (5) les sauvegardes mises en lecture seule ne sont pas
  comptées (la rotation ne les efface jamais).
- **Limites** : la fenêtre est éprouvée sans DOM (fonction pure, gestionnaires des boutons, lecture de la source) et par le parcours
  jetable ci-dessus, pas par un e2e commité (aucun e2e attribué à T-C) ; si la destination est retirée (clé débranchée), `trackedCount`
  vaut 0 et aucune confirmation n'est demandée alors que des sauvegardes de la clé pourraient être effacées quand elle revient : la
  fenêtre n'apparaît que sur ce qui est présent à la lecture ; non qualifié sous Windows (casse des noms, lecture seule).
- **Pour la coordination** : la ligne `UC03.sauvegarde-programmee` et la note du bilan (« SAV-5b fait ») sont à mettre à jour au
  registre à l'intégration (hors zone de T-C).

### Moment C de T-B et T-C, lancement de T-C r1 et T-D (coordination, 2026-12-05)

Relecture indépendante : **T-B et T-C conformes avec réserves**. Intégrées dans `claude/orch-sauvegarde` (`d0caacce1`, `1a5c09ebb`) ;
seul conflit : ce journal (deux sections gardées). Retouches de la coordination (CH-316) : plafond `always` de `tests/unit/access.test.ts`
à 96 ; attentes de S2b à 678 et « administration » 117 (la seconde vient de `connectors.rekeyLinks`, CF-FIN T1) ; essai « le dossier
proposé n'est pas créé » ajouté au premier cas de `sav-6b-dossier-synchronise` ; ligne de `docs/CONTRACTS.md` § 8. 58/58 sur les essais
touchés. `UC02.dossier-synchronise` intégrée.

**T-C r1** (niveau 1, Opus 5.5, effort moyen ; branche `claude/sav-fin-tc-r1`) — réserves de la relecture, **choix de la coordination
au plus prudent (D-267, réversibles)** : (1) le nombre annoncé est **exactement** celui que la rotation effacera (cas rare : liste
suivie incohérente, deux entrées au même sel, copie récente parmi les N gardées ; l'écran annonçait 2, la rotation en efface 3) : le
calcul à blanc suit la même règle que la rotation, essai rouge d'abord sur ce cas ; (2) **destination absente** (clé débranchée) :
le nombre est « inconnu » → `trackedCount` omis de la vue et **confirmation sans nombre** en baissant N (rien n'est jamais effacé sans
confirmation) ; essai rouge d'abord ; (3) l'essai « Annuler » vérifie le vrai gestionnaire (pas un `onCancel` simulé). Fichiers :
`src/backend/modules/backup/schedule.ts`, `src/renderer/features/backup/BackupPage.tsx`, essais `sav-5b-*`, ce journal sous
« ### T-C r1 ». Aucune nouvelle version du fichier de réglage ; aucun contrat changé (`trackedCount?` reste facultatif).

**T-D** (niveau 3 : sécurité ; Opus 5.5, effort élevé tant que Fable 5.2 manque ; branche `claude/sav-fin-td`) : section « T-D »
ci-dessus, plus la remarque de T-A : `tests/e2e/documents-dossier-poste-neuf.spec.ts` restaure encore un `.zip` en clair → une ligne
d'appel de l'aide de T-A (passage P-6 dit ici). Journal sous « ### T-D ». *(Orchestrateur, moment C et lancement, D-282.)*

### T-C r1

**Note de livraison T-C r1 (SAV-5b, réserves du moment C, 2026-12-05)**, branche `claude/sav-fin-tc-r1` — UC-03 (R-14 : rien n'est
effacé sans choix explicite).

- **Fichiers modifiés** : `src/backend/modules/backup/schedule.ts` (règles communes `locator` et `keptWindowStart` extraites de la
  rotation, utilisées par `prune` et par le calcul à blanc ; `trackedPresentCount` rejoue le passage suivant avec elles et rend
  `number | null` ; `trackedNote` omet `trackedCount` quand il vaut `null`) ; `src/renderer/features/backup/BackupPage.tsx` (seul
  changement : `ScheduleCard` exportée pour l'essai des vrais gestionnaires) ; `tests/integration/sav-5b-garder-n.test.ts`
  (+9 essais) ; `tests/unit-web/sav-5b-confirmation.test.ts` (intitulé de l'essai « Annuler » de la fenêtre précisé) ; nouveau
  `tests/unit-web/sav-5b-annuler-gestionnaire.test.ts` (4 essais) ; ce journal. **Aucune nouvelle version du fichier de réglage ;
  aucun contrat changé** (`trackedCount?` reste facultatif, « absent = inconnu »).
- **(1) Nombre exact [vérifié]** : le calcul à blanc ajoute une sauvegarde fictive datée `now` en dernier et applique
  `coherentStart`, `locator` et `keptWindowStart` (les fonctions mêmes de la rotation, pas une seconde implémentation) ; pour
  chaque N de 1 à 99 il compte les candidates effaçables (nom sûr, dossier réel de la destination, sel différent des gelées,
  `presentAt`). `trackedCount` n'est donné que si `max(0, T − (N − 1))` égale ce nombre **pour tout N** ; sinon il est omis.
  Cas relevé reproduit (4 sauvegardes, copie de la gelée b0 ajoutée en dernier) : **avant** « garder 2 » annonçait 2 pour 3
  effacées (rouge, de même pour N = 3 et 4) ; **après** aucun nombre faux : `trackedCount` absent, confirmation sans nombre. Copie
  placée en tête de la suite : `trackedCount` = 3, exact pour N = 1 à 4 (rotation réelle à chaque fois).
- **(2) Destination absente [vérifié]** : dossier retiré (clé débranchée), absent, lien ou non-dossier → `trackedCount` absent
  (avant : 0, rouge) ; il revient (3) avec la clé ; la lecture n'écrit rien. Côté écran, `keepLowering` demandait déjà la
  confirmation sans nombre quand le nombre est inconnu : éprouvé par la vraie carte (5 → 2, fenêtre `toDelete: null`).
- **(3) Vrai gestionnaire [vérifié]** : `ScheduleCard` est appelée comme une fonction (crochets `useState`/`useEffect` remplacés
  par un petit état rejoué, `useQuery`, `useToast` et le client simulés) ; l'essai remplit le formulaire par ses `onChange`, clique
  « Enregistrer la programmation » (vrai `save`), puis « Annuler » (vrai `onCancel` de la carte) : fenêtre fermée, aucun appel au
  noyau ; l'accord envoie un seul `backup.scheduleSet` ; monter N envoie sans fenêtre. Rouge d'abord (carte non exportée : 4/4).
- **Mutations (annulées)** : contrôle par N retiré (T rendu tel quel) → 3 rouges ; destination absente → 0 → 1 rouge ; « Annuler »
  de la carte qui envoie aussi → 2 rouges.
- **Vérifications exécutées [vérifié]** : contrôle des chevauchements statique au début et à la fin : « aucun chevauchement
  trouvé » ; `npm run typecheck` (sortie 0) ; `npm run lint:boundaries` (« conformes ») ; vitest un fichier à la fois, tous verts :
  `sav-5b-garder-n` 15, `sav-5b-confirmation` 14, `sav-5b-annuler-gestionnaire` 4, `backup-schedule-{echeances,rotation,run,sav4,store}`
  25/76/20/16/16, `sav-fin-contrat` 6, `bao-16-nettoyage-d` 32, `equipe-droits-g1a-sens-inchange` 1, `w3-4-coffre-nom-de-la-rubrique`
  3, `unit-web/backup-*` 2/2/5, `equipe-droits-3a-sauvegardes` 6, `m1-mots-ecrans` 78, `sav-6b-avis-dossier` 4,
  `sav-barre-tete-{detection,ecran}` 9/18, `sav4-annulation-refusee` 3, `sav4b-mention-programmee` 3,
  `v2-4-ecran-sauvegarde-sans-format` 1, `sav-anon-ecran-sauvegarde` 3 ; `node scripts/build.mjs` (terminé) ;
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sauvegarde-programmee.spec.ts` : 1 réussi.
- **Choix de la session, à confirmer** (au plus prudent, réversible) : quand aucun nombre unique ne suit la formule de l'écran
  pour tous les N (cas rare : copie d'une gelée parmi les récentes), le nombre est déclaré **inconnu** plutôt qu'annoncé pour un
  seul N ; annoncer le nombre exact dans ce cas demanderait que l'écran transmette N au noyau (ou un tableau par N), donc un
  changement de contrat, hors de cette tranche.
- **Limites** : le calcul à blanc lit la présence par attributs (`presentAt`), la rotation lit l'en-tête : un fichier étranger de
  même nom, même taille et inscriptible serait annoncé sans être effacé (le nombre peut dépasser, jamais être inférieur) ; le
  plafond de 20 par passage n'entre pas dans le nombre (total, la fenêtre le dit) ; une erreur de lecture au passage (clé
  défaillante) peut reporter un effacement annoncé ; vérifié sous Linux seulement (casse des noms, lecture seule Windows non
  qualifiées) ; essai de la carte sans DOM (crochets rejoués), pas d'e2e nouveau ; pas de passe complète vitest ni des autres e2e.
- **Pour la coordination** : la ligne `UC03.sauvegarde-programmee` du registre (« T-C r1 … lancée ») est à mettre à jour à
  l'intégration (hors zone).

### Moment C de T-C r1 (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**. Intégrée (`b72c5f250`). Retouche de la coordination (CH-320) : la sauvegarde
fictive du calcul à blanc est datée `now` + `FUTURE_SLACK_MS` ; sans cela, une sauvegarde datée jusqu'à 10 minutes dans le futur
(horloge reculée) faisait annoncer 0 alors que la rotation, après rattrapage de l'horloge, en efface : essai ajouté, rouge sans la
retouche (0 au lieu de 3), 110/110 avec. Choix gardé au plus prudent (D-267) : dans le cas rare d'une copie d'une sauvegarde gelée
parmi les récentes, le nombre est « inconnu » (confirmation sans nombre) plutôt qu'exact, sans changer le contrat. *(Orchestrateur, D-282.)*

### T-D

**Note de livraison T-D (SAV-1b-2)** — UC-03 (REV-DE-2 : une sauvegarde est toujours chiffrée) ; UC-02 indirectement (restauration d'un poste neuf rejouée).

- **Fichiers** : `src/backend/modules/backup/index.ts` (gestionnaire `backup.create` seulement : 6 lignes, avant toute écriture) ; nouveaux
  `tests/integration/sav-1b-toujours-chiffree.test.ts` (4 cas) et `tests/e2e/sav-1b-sauvegarde-chiffree.spec.ts` (1 parcours) ; ce journal.
  `tests/e2e/documents-dossier-poste-neuf.spec.ts` : **non modifié** (voir « Choix de la session »).
- **Règle livrée [vérifié]** : sans mot de passe, `backup.create` est refusé (`VALIDATION`, « Une sauvegarde est toujours chiffrée : choisissez
  un mot de passe… ») quand l'application est celle de bureau (`ctx.app.opts.desktop`) **et** que l'appel est de premier niveau
  (`session.callInfo().depth === 0` : l'écran, le pont ; aussi un appel hors de tout appel d'API, au plus prudent), quel que soit le nom
  du fichier. Le refus précède `refuseInsideWorkspace` et `createArchive` : ni archive ni dossier temporaire. Restent permis : l'appel
  imbriqué de `hosting.createLocal` (archive d'état initial `.zip`) et le processus du serveur commun (`desktop: false`). Aucun contrôle
  existant assoupli : la règle « `.posbackup` = chiffré » reste en vigueur partout (vérifiée en `desktop: false`).
- **Rouge d'abord [vérifié]** : sur le code d'avant, l'essai d'intégration « bureau, appel direct sans mot de passe vers x.zip » rouge (1 sur 4 ;
  les 3 autres, qui gardent contre les mutations, verts) ; l'e2e rouge (`refus.ok` vrai : archive écrite par le pont).
- **Mutations [vérifié]** (copie de travail, restaurée, jamais commitée) : sans le contrôle de profondeur → « `hosting.createLocal` produit
  toujours son archive » rouge ; sans le contrôle `desktop` → « `desktop: false` : le clair reste permis » rouge. Les deux mutants sont tués.
- **Commandes et résultats [vérifié]** : contrôle statique des chevauchements au début et à la fin : « aucun chevauchement trouvé » (0 bloquant) ;
  `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « conformes » ; vitest, **un fichier à la fois**, les 49 fichiers
  `backup*`, `sav-*`, `hosting*` de `tests/integration`, `tests/unit`, `tests/unit-web` : **49 verts, 653 essais réussis, 0 rouge** ;
  `node scripts/build.mjs` : réussi ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur le nouvel e2e, les 9 e2e adaptés par T-A
  (dont `documents-dossier-poste-neuf.spec.ts`) avec `--trace off` : **24 passed** en une passe, `team-setup.spec.ts` compris (aucun rejeu) ;
  parcours qualité `coffre-restart`, `equipe-deux-instances`, `roles-projet-equipe` par le même lanceur (`-c tests/qualite/playwright.config.ts`) :
  **7 skipped**, aucun rouge (aucun trousseau ici, comme chez T-A).
- **Choix de la session, à confirmer** : (1) `documents-dossier-poste-neuf.spec.ts` appelle déjà l'aide de T-A (l. 61, `archiveInitiale`,
  commit de T-A) et passe avec le refus : la ligne d'appel demandée existe ; le fichier n'est pas touché. Il restaure encore un `.zip` en
  clair produit par l'aide : c'est une archive ancienne que le produit sait toujours relire ; le faire passer par une `.posbackup`
  chiffrée demanderait le mot de passe au dialogue de restauration (plusieurs lignes, hors de la ligne d'appel attribuée) : à décider par
  la coordination. (2) Un appel sans aucun appel d'API en cours (profondeur lue 0) est refusé lui aussi dans le bureau : aucun appelant
  connu dans `src/` ; règle la plus prudente, réversible.
- **Limites** : (1) parcours qualité non exécutés au-delà du saut (pas de `gnome-keyring`) : à rejouer par `sh tests/qualite/avec-trousseau.sh`
  sur un poste équipé ; (2) non qualifié sous Windows ; (3) pas de passe complète `npm run verify` (la consigne demande les essais ciblés) ;
  (4) une extension ou un autre module qui appellerait `backup.create` en imbriqué sans mot de passe resterait permis : seul `hosting` le fait
  aujourd'hui (lecture de `src/`, destination fixe dans les réglages du poste).
- **Pour la coordination** : la ligne `UC03.sauvegarde-toujours-chiffree` peut passer à « intégré » après intégration, en citant `backup/index.ts`
  (bilan SAV, constat C-4) ; ligne de `docs/CONTRACTS.md` § 8 éventuelle à la coordination.
- **Questions** : aucune autre que le choix (1).

### Moment C de T-D (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**, aucune bloquante ; aucun contournement trouvé (profondeur d'appel, `ctx.app.opts`
en lecture seule, appelants imbriqués, mot de passe vide impossible, rien écrit avant le refus). Intégrée (`2b9149673`). Retouches de la
coordination (CH-322) : commentaire de `backup.create` (`backup.ts`) remis à la règle livrée ; ligne de `docs/CONTRACTS.md` § 8. La ligne
d'appel de `documents-dossier-poste-neuf.spec.ts` existait déjà (T-A). **Point ouvert, hors SAV** : `hosting.backupPoint` et la
sauvegarde automatique du point écrivent un ZIP en clair du dossier du point (espace d'équipe complet) ; l'archive
`etat-initial-<id>.zip` reste dans les réglages du poste : à décider avec SD (en pause). Restent : T-F (clôture). *(Orchestrateur, D-282.)*
