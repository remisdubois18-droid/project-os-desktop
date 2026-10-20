# Mesure (copie jetable, tables réparées)

Réparation : Mesure faite uniquement sur une copie jetable : worktree détaché de HEAD e6403753 dans /dev/shm/rep-tables/wt, node_modules relié par lien symbolique à /home/user/project-os-desktop/node_modules. Le worktree a été retiré à la fin (git worktree remove --force). L'arbre réel n'a pas bougé : branche claude/cool-curie-c6snmd, HEAD e6403753, git status vide, aucun commit, aucun push.

Réparation minimale de docs/chantiers/controle/REGISTRE_RESPONSABILITES.md (diff 38 lignes, 3 insertions et 3 suppressions ; `git apply --check` passe sur HEAD) :
(1) Table « Chevauchements connus » : suppression de deux lignes vides, et non d'une seule. La première est en l. 725 de HEAD, entre CH-59 et CH-68. La seconde est en l. 741 de HEAD, entre CH-65 et CH-66 ; la note « Limite » du registre ne la mentionne pas. Si l'on ne supprimait que la première, CH-66 à CH-102 resteraient hors du contrôle, car parseMarkdownTables ouvre une nouvelle table et parseRegistry ne prend que la première table qui a les bonnes colonnes.
(2) Table des responsabilités : la rangée `ERGO.echelles-seuils` (l. 310) est coupée après sa dernière barre (« | — | »). Le texte qui suivait est déplacé tel quel, après une ligne vide, sous la table (avant la note « Limite » de la l. 322) : « Rangée `ERGO.echelles-seuils` (texte sorti de la rangée, inchangé) : livré 2026-10-10 par CH-66 (`63ee636a`, fusion `ebb47453`) — documentaire prête, reprise par UI-05 (aide contextuelle) prévue au lot UI tranche C ».
Aucune note « Limite » ne coupait de table : celle de la l. 712 est au-dessus de la table des connus, celle de la l. 322 sous la table des responsabilités. Elles n'ont pas été déplacées et leur texte n'a pas été mis à jour.

Vérification par parseRegistry (script /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/reparation-tables/compter.mjs, qui importe overlaps-lib.mjs) :
- Avant : 34 chantiers ; 213 responsabilités (dernière UC30.conservation-audit, l. 309) ; 6 entrées connues (CH-56 à CH-59) ; errors [].
- Après : 34 chantiers ; 224 responsabilités (dernière UC42.depot-bilan-finitions, l. 320, soit les 11 rangées manquantes) ; 90 entrées connues, de CH-56 à CH-102 (l. 810), égal au nombre de lignes « | CH-n | » du fichier ; aucun identifiant en double ; errors [].
- 84 entrées étaient ignorées (et non ~80).

Mesure par table (lints séparés) :
- Responsabilités seule : 0 nouveau, 4 connus (CH-56 ×2, CH-58 ×2), 133 à examiner, 7 informations. Cela confirme le chiffre écrit dans la note « Limite » de la l. 322.
- Connus seule : 20 nouveaux, 3 connus (CH-60 ×2, CH-24), 71 à examiner, 64 informations.

Fichiers produits :
- Sortie complète du lint réparé : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/reparation-tables/lint-repare.txt
- Diff de réparation : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/reparation-tables/reparation.patch
- Autres pièces dans le même dossier : lint-avant.txt, lint-seul-resp.txt, lint-seul-connus.txt, sections.py (comparaison des sections).

Lint avant : `npm run -s lint:overlaps` sur la copie avant réparation donne le code 0 et le verdict « aucun chevauchement trouvé ».
- Bloquants nouveaux : 0.
- Bloquants déjà connus : 0.
- À examiner : 131 (ATTRIBUTION_DOUBLE, FICHIER_HORS_ATTRIBUTION, FICHIER_ATTRIBUE_AILLEURS, UC_HORS_FICHE, FICHIER_PARTAGE, UC_PARTAGE).
- Informations : 7 (CH-104 ×6, plus l'attribution conditionnelle K/AP sur sync/**).
- Notes : CF, SD, UC08 et SEC n'ont pas de section « Fichiers attribués ».

Lint après réparation : `npm run -s lint:overlaps` sur la copie réparée (deux tables) donne le code 1 et le verdict « chevauchement à résoudre ».

Bloquants nouveaux : 20, tous REGISTRE_ETAT.

Bloquants déjà connus : 7, tous des régressions d'entrées « résolu » : CH-60 ×2, CH-56 ×2, CH-58 ×2, CH-24 ×1.

À examiner : 131 → 73 (−58).
- 55 constats passent en « Informations », absorbés par des entrées « accepté » désormais lues :
  - CH-48 (U) : écrans repris par la coordination ;
  - CH-40 et CH-44 (R) ;
  - CH-49 (K, `src/backend/modules/types.ts`) ;
  - CH-51 (K/N, `extensions/network.ts`) ;
  - CH-08 (`src/core/finance/workload.ts`) ;
  - CH-33 (WorkloadTab, WorkloadPanel, JournalPage).
- 3 constats passent en bloquants connus :
  - les deux constats TECH.capture-operations sur `src/backend/modules/imports/**` (ODB et DATA) → CH-60 ;
  - FICHIER_PARTAGE `ImportWizard.tsx` → CH-24.
- 2 constats nouveaux arrivent, venus des rangées de responsabilités réintégrées :
  - [FICHIER_ATTRIBUE_AILLEURS] « Responsabilité UC42.signal-realignement (ligne 316) : responsabilité de la coordination sur `service.ts`, fichier attribué à AP. » La cellule « Fichiers » de cette rangée cite des noms nus `authority.ts` et `service.ts`, que le contrôle lit comme des chemins à la racine. Hypothèse : rapprochement artificiel avec un `service.ts` nu de la fiche AP.
  - [FICHIER_ATTRIBUE_AILLEURS] « Responsabilité TECH.one-confinement (ligne 317) : responsabilité de la coordination sur `src/backend/modules/documents/one.ts`, fichier attribué à FORMATS. » La fiche CORR-FORMATS attribue `src/backend/modules/documents/**`.
- Les 73 restants sont inchangés par rapport à l'état d'avant : ATTRIBUTION_DOUBLE K/AP, Q/AP, R/ODB, R/DATA, IDENTITE/AP ; FICHIER_HORS_ATTRIBUTION FORMATS et U ; UC_HORS_FICHE AP ; UC_PARTAGE.

Informations : 7 → 64 (+57) :
- les 55 constats venus de « À examiner » (+2 par rapport au compte réel ci-dessous) ;
- répartition des nouvelles étiquettes : CH-48, CH-40, CH-44, CH-49, CH-51 ×1, CH-08 ×1, CH-33 ×3 ;
- les 7 informations d'avant (CH-104, K/AP sync) restent.

Aucun constat CONNU_NON_RESOLU : aucune entrée n'est à l'état « à résoudre » ni « corrigé sur branche ».

Sortie complète : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/reparation-tables/lint-repare.txt (198 lignes).

## Bloquants révélés (27)

- **CH-68 (l. 726 de HEAD)** [bloquant nouveau — état hors vocabulaire (cellule État « livré `5d7c79de` (fusionné sur preparation-locale) »)] REGISTRE_ETAT — chemins : 10 chemins de l'entrée (lot UI tranche A, `src/renderer/components/FieldInput.tsx`, `src/renderer/components/ui.tsx`…) — chantiers : U (agent coordination)
  Chevauchement connu CH-68 : état « livre 5d7c79de (fusionne sur preparation-locale) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-70 (l. 727 de HEAD)** [bloquant nouveau — état hors vocabulaire] REGISTRE_ETAT — chemins : 8 chemins de l'entrée (lot UI tranche B.1) — chantiers : U (agent coordination)
  Chevauchement connu CH-70 : état « livre 26ca2989 (fusionne) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-71 (l. 728 de HEAD)** [bloquant nouveau — état hors vocabulaire] REGISTRE_ETAT — chemins : 3 chemins de l'entrée (lot UI tranche B.2) — chantiers : U (agent coordination)
  Chevauchement connu CH-71 : état « livre db357198 (fusionne) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-72 (l. 729 de HEAD)** [bloquant nouveau — état hors vocabulaire] REGISTRE_ETAT — chemins : 3 chemins de l'entrée — chantiers : U (agent coordination)
  Chevauchement connu CH-72 : état « livre 3a714f5a » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-73 (l. 730 de HEAD)** [bloquant nouveau — état hors vocabulaire] REGISTRE_ETAT — chemins : 4 chemins de l'entrée — chantiers : U (agent coordination)
  Chevauchement connu CH-73 : état « livre 98194846 » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-74 (l. 731 de HEAD)** [bloquant nouveau — état hors vocabulaire] REGISTRE_ETAT — chemins : 2 chemins de l'entrée — chantiers : U (agent coordination)
  Chevauchement connu CH-74 : état « livre deb3e9dd » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-75 (l. 732 de HEAD)** [bloquant nouveau — état hors vocabulaire] REGISTRE_ETAT — chemins : 2 chemins de l'entrée — chantiers : U (agent coordination)
  Chevauchement connu CH-75 : état « livre dfe173c8 » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-76 (l. 798 de HEAD)** [bloquant nouveau — rangée à 5 cellules au lieu de 6 (colonne « Chemins ou fonctions » absente) : Responsables lus comme chemins, État comme responsables, Zone comme état] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : U (agent coordination) — lu par le contrôle comme responsable « livré `39ade659` »
  Chevauchement connu CH-76 : état « zone : docs/guide/, docs/ergonomie/, docs/coordination/recette/ (nouveau), tests/e2e/ux-mon-travail-liste.spec.ts (nouveau), src/renderer/shell/menumodelchoice.* ; captures docs/guide/images/ ; aucune validation humaine simulee, aucun test retire, recette humaine preparee non executee » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-77 (l. 799 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : U/COORD (agent coordination) — lu comme responsable « actif »
  Chevauchement connu CH-77 : état « zone audit : docs/securite/ (nouveau), docs/coordination/ ; aucune modification de code en phase audit ; corrections = chantiers fils par proprietaire apres tri des constats ; jamais de secret reel reproduit ; donnees fictives ; aucune conformite owasp/electron globale revendiquee » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-78 (l. 800 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (`f1608de5`, consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-78 : état « zone : src/main/, tests associes (nouveaux tests/e2e/securite-*, tests/unit/* du code extrait) ; aucun backend, aucun renderer, aucun contrat » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-79 (l. 801 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-79 : état « zone : src/backend/modules/providers/localengine.ts, src/backend/point-admin/process.ts (fichier du chantier o clos — adaptation coordination), src/backend/modules/documents/converter.ts, src/backend/workspace/manager.ts, src/backend/app/settings.ts, src/backend/app/, tests unitaires associes ; ne pas toucher src/main/ » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-80 (l. 802 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (`98bfbede`, clos `22134678`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-80 : état « zone : src/backend/db/, src/backend/modules/sync/ (hors sync-server), src/backend/modules/backup/, src/backend/util/files.ts, src/backend/util/paths.ts, src/backend/api/dispatcher.ts, src/backend/workspace/session.ts, src/backend/workspace/call-context.ts, src/backend/modules/recordings/shares.ts, tests associes ; ne pas toucher sync-server/ (ch-82), src/main/ (ch-78), src/core/ (ch-81) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-81 (l. 803 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-81 : état « zone : src/core/imports/xlsx.ts, src/core/backup/format.ts, src/core/contracts/api/, tests tests/unit/ associes ; ne pas toucher src/backend/, src/main/ » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-82 (l. 804 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (`f5e58862`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-82 : état « zone : src/backend/sync-server/, tests/integration/sync-sec-*.test.ts (nouveaux), tests/integration/sync-*.test.ts (editions ciblees) ; ne pas toucher src/backend/modules/, src/main/ » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-83 (l. 805 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (`4ff8aae0`, consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-83 : état « zone : src/core/contracts/api/providers.ts, src/core/contracts/api/connectors.ts, src/renderer/features/hosting/hostingpage.tsx, tests associes ; chevauchement attendu : contracts/api/ partage avec ch-81 — fichiers disjoints exiges » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-84 (l. 806 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : COORD (agent) — lu comme responsable « intégré (`8ea58c2d`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-84 : état « zone : scripts/check-package.mjs, scripts/dist-win.mjs, package.json, package-lock.json, docs/dependencies.md ; pas de npm ci dans le worktree sans node_modules copie » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-85 (l. 807 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : lu comme responsable « intégré (`ede72fba`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-85 : état « zone : src/core/backup/, src/backend/modules/backup/ (apres integration ch-80 — meme zone), src/renderer/features//export*, docs/ ; attend ch-80 (meme zone modules/backup) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-86 (l. 808 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente)] REGISTRE_ETAT — chemins : aucun chemin lu (0) — chantiers : N (agent) — lu comme responsable « intégré (`1ee53e0c`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-86 : état « zone : src/backend/modules/extensions/, src/core/extensions/, tests/security/extensions/, tests/integration/extensions-*.test.ts, renderer panneau avertissement si besoin (src/renderer/features/extensions/) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-87 (l. 809 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente) ; « sec-vault » de la cellule Responsables lu comme identifiant de fonction] REGISTRE_ETAT — chemins : aucun chemin lu (0), 1 identifiant de fonction parasite — chantiers : COORD (agent SEC-VAULT, worktree `sec-vault`) — lu comme responsable « intégré (`9316bb07`, consigné `b538bc53`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-87 : état « zone : src/backend/app/vault.ts (nouveau), src/backend/app/secrets.ts, src/backend/app/backend-app.ts, src/backend/modules/types.ts, src/backend/workspace/manager.ts, src/backend/modules/backup/index.ts, src/backend/modules/backup/crypto.ts (genre vault), src/core/contracts/api/vault.ts, src/core/contracts/api/index.ts, src/core/contracts/capture.ts, src/core/access/catalog.ts, src/core/journal/action-labels.ts, src/main/main.ts, src/renderer/features/vault/, src/renderer/api/client.ts, src/renderer/app.tsx, src/renderer/features/registry.ts, src/renderer/features/providers/providerdialog.tsx, docs/formats/posvault.md, docs/formats/posenc.md, docs/securite/sec-c_secrets.md, tests associes » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-102 (l. 810 de HEAD)** [bloquant nouveau — rangée à 5 cellules (colonne Chemins absente) ; branche `devin/sec-acl` de la cellule Responsables lue comme chemin] REGISTRE_ETAT — chemins : 1 chemin parasite, 1 identifiant de fonction parasite — chantiers : agent SEC-ACL (worktree `sec-acl`, branche `devin/sec-acl`) — lu comme responsable « intégré (`e2ac2e16`, suites `985bb5d3`) — statut corrigé le 2026-10-19 (moment A) »
  Chevauchement connu CH-102 : état « zone : src/backend/util/acl.ts (nouveau), src/backend/workspace/manager.ts, src/backend/workspace/fs-failure.ts, src/backend/workspace/layout.ts, src/main/main.ts, src/backend/modules/hosting/service.ts, src/backend/point-admin/archive.ts, src/core/journal/action-labels.ts, docs/securite/sec102_acl_ntfs.md, docs/contracts.md, tests associes ; chevauchement attendu : manager.ts/main.ts/action-labels.ts partages avec ch-87 (clos), hosting/service.ts/point-admin zone o (clos) ; ne pas toucher sync/service.ts, vault.ts, crypto.ts (interdits explicites) » hors vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
- **CH-60 (l. 735 de HEAD, « résolu ») × rangée TECH.capture-operations (l. 257)** [bloquant déjà connu — régression d'une entrée « résolu ». Avant réparation, ce constat était « à examiner ». Hypothèse : rapprochement de chemins seulement. CH-60 cite `src/backend/modules/imports/service.ts`, qui recouvre `imports/**`, et COORD est un responsable commun ; l'objet de CH-60 (bornes de lecture de tableaux, EC-58) est différent] FICHIER_ATTRIBUE_AILLEURS — chemins : `src/backend/modules/imports/**` — chantiers : COORD, ODB
  [FICHIER_ATTRIBUE_AILLEURS · CH-60] Régression de CH-60 (marqué résolu) : Responsabilité TECH.capture-operations (ligne 257) : responsabilité de la coordination sur `src/backend/modules/imports/**`, fichier attribué à ODB.
- **CH-60 (l. 735 de HEAD, « résolu ») × rangée TECH.capture-operations (l. 257)** [bloquant déjà connu — régression d'une entrée « résolu ». Avant réparation, ce constat était « à examiner ». Même rapprochement que la ligne précédente] FICHIER_ATTRIBUE_AILLEURS — chemins : `src/backend/modules/imports/**` — chantiers : COORD, DATA
  [FICHIER_ATTRIBUE_AILLEURS · CH-60] Régression de CH-60 (marqué résolu) : Responsabilité TECH.capture-operations (ligne 257) : responsabilité de la coordination sur `src/backend/modules/imports/**`, fichier attribué à DATA.
- **CH-56 (l. 719 de HEAD, « résolu ») × rangée UC42.copies-accuse (l. 313)** [bloquant déjà connu — régression d'une entrée « résolu ». Le constat était absent avant réparation, car la rangée n'était pas lue. Déjà cité par la note « Limite » de la l. 322] FICHIER_ATTRIBUE_AILLEURS — chemins : `src/core/sync/protocol.ts` — chantiers : COORD, K
  [FICHIER_ATTRIBUE_AILLEURS · CH-56] Régression de CH-56 (marqué résolu) : Responsabilité UC42.copies-accuse (ligne 313) : responsabilité de la coordination sur `src/core/sync/protocol.ts`, fichier attribué à K.
- **CH-56 (l. 719 de HEAD, « résolu ») × rangée UC42.signal-realignement (l. 316)** [bloquant déjà connu — régression d'une entrée « résolu ». Le constat était absent avant réparation. Déjà cité par la note « Limite » de la l. 322] FICHIER_ATTRIBUE_AILLEURS — chemins : `src/core/sync/protocol.ts` — chantiers : COORD, K
  [FICHIER_ATTRIBUE_AILLEURS · CH-56] Régression de CH-56 (marqué résolu) : Responsabilité UC42.signal-realignement (ligne 316) : responsabilité de la coordination sur `src/core/sync/protocol.ts`, fichier attribué à K.
- **CH-58 (l. 723 de HEAD, « résolu ») × rangée TECH.paquet-fusibles (l. 318)** [bloquant déjà connu — régression d'une entrée « résolu ». Le constat était absent avant réparation. Déjà cité par la note « Limite » de la l. 322] FICHIER_ATTRIBUE_AILLEURS — chemins : `electron-builder.yml` — chantiers : COORD, ODB-PACK
  [FICHIER_ATTRIBUE_AILLEURS · CH-58] Régression de CH-58 (marqué résolu) : Responsabilité TECH.paquet-fusibles (ligne 318) : responsabilité de la coordination sur `electron-builder.yml`, fichier attribué à ODB-PACK.
- **CH-58 (l. 723 de HEAD, « résolu ») × rangée TECH.paquet-fusibles (l. 318)** [bloquant déjà connu — régression d'une entrée « résolu ». Le constat était absent avant réparation. Déjà cité par la note « Limite » de la l. 322] FICHIER_ATTRIBUE_AILLEURS — chemins : `scripts/check-package.mjs` — chantiers : COORD, ODB-PACK
  [FICHIER_ATTRIBUE_AILLEURS · CH-58] Régression de CH-58 (marqué résolu) : Responsabilité TECH.paquet-fusibles (ligne 318) : responsabilité de la coordination sur `scripts/check-package.mjs`, fichier attribué à ODB-PACK.
- **CH-24 (l. 777 de HEAD, « résolu ») × rangées UC06.access-tables / UC06.assistant** [bloquant déjà connu — régression d'une entrée « résolu ». Avant réparation, ce constat était « à examiner ». Hypothèse : rapprochement par chemin et par responsable commun H ; l'objet de CH-24 (aide `latestPublished` COORD/H) est différent du partage DATA/H] FICHIER_PARTAGE — chemins : `src/renderer/features/imports/ImportWizard.tsx` — chantiers : DATA, H
  [FICHIER_PARTAGE · CH-24] Régression de CH-24 (marqué résolu) : `src/renderer/features/imports/ImportWizard.tsx` est cité par UC06.access-tables (DATA), UC06.assistant (H).

Autres changements : Les constats sont classés par nature.

Résultats vérifiés :
- La réparation demande de supprimer deux lignes vides (après CH-59 et après CH-65), et non une seule.
- Les 20 bloquants REGISTRE_ETAT ont deux origines de forme :
  - CH-68 à CH-75 (7 entrées) : la cellule État contient « livré `…` », un mot hors du vocabulaire (à résoudre, corrigé sur branche, accepté, résolu).
  - CH-76 à CH-87 et CH-102 (13 entrées) : les rangées n'ont que 5 cellules, la colonne « Chemins ou fonctions » manque. Le contrôle lit donc Responsables comme chemins, État comme responsables et Zone comme état. Ces entrées ne couvrent aucun constat ; CH-87 et CH-102 portent même un chemin ou une fonction parasite.
- Les 4 régressions annoncées par la note « Limite » de la l. 322 (CH-56 ×2, CH-58 ×2) sont confirmées. La réparation de la table des connus en ajoute 3 : CH-60 ×2 et CH-24.
- 2 nouveaux « à examiner » proviennent des rangées réintégrées : UC42.signal-realignement (`service.ts` nu, attribué à AP) et TECH.one-confinement (`src/backend/modules/documents/one.ts`, attribué à FORMATS).

Hypothèses à faire confirmer par la revue :
- Les régressions CH-60 et CH-24 viennent d'un rapprochement artificiel. knownCovers retient la première entrée dont un chemin recouvre ceux du constat et qui partage un responsable ; l'ordre des entrées compte, et l'objet de ces deux entrées ne correspond pas au constat.
- Le constat UC42.signal-realignement viendrait des noms nus `authority.ts` et `service.ts` dans sa cellule Fichiers.

Observation sans décision : la rangée `ERGO.echelles-seuils` est à l'état « prévu », alors que le texte sorti de la rangée dit « livré 2026-10-10 par CH-66 ». C'est au responsable de trancher ; rien n'a été modifié.

Points ouverts, à trancher par la coordination ou le propriétaire, sans aucune décision prise ici :
- choisir l'état du vocabulaire pour CH-68 à CH-75 ;
- ajouter la colonne « Chemins ou fonctions » aux rangées CH-76 à CH-102 ;
- traiter les 7 régressions : correction, entrée « accepté » dédiée placée avant, ou correction du rapprochement ;
- mettre à jour les deux notes « Limite », dont celle de la l. 712 qui ne mentionne qu'une seule ligne vide.

Aucune modification de l'arbre réel : pas de commit, pas de push, pas de changement de branche.

# Analyses terminées avant la pause (2 lots sur 5)

## CH-70 (l. 727 de HEAD) — REGISTRE_ETAT, état « livré `26ca2989` (fusionné) » hors vocabulaire — derive-du-texte
Résultat vérifié : l'état décrit une livraison réelle, intégrée, avec un mot hors du vocabulaire des chevauchements connus. Le registre lui-même a déjà tranché, car les tranches du lot UI de la même session sont passées à « résolu » une fois livrées et fusionnées (CH-69 : « livré `c5105d24`, fusionné `17d7ff73` », l. 733 ; même forme pour CH-66).

Preuves :
- `26ca2989` (2026-10-11, « CH-70 tranche B.1 ») est un ancêtre de HEAD `e6403753` (`git merge-base --is-ancestor`).
- Fusion `f1e913d9` (« Fusion CH-70 : Lot UI tranche B.1 »), puis consignation `426d48d4` (« CH-70 integre »), dont l'entrée de `docs/coordination/SUIVI_LOCAL.md` dit : assemblage 192/192 unit-web, tsc web 0.
- `origin/devin/ui-tranche-b1` est à `26ca2989`, sans commit hors de HEAD (`git rev-list --count HEAD..` = 0) ; même chose pour `origin/claude/chantier-u-ergonomie` et les autres branches `devin/ui-*` et `devin/u-*`.
- Aucune branche distante ni locale non intégrée ne touche les chemins de CH-70. `origin/claude/recette-windows` n'a aucune base commune avec HEAD (rapports seulement). Les branches locales `mc-essai-88/90`, d'avant le 2026-10-11, ne touchent que d'anciens essais `ux-*`.
- Essais rejoués ce jour sur `e6403753` : `ux-six-familles`, `ux-premier-projet`, `ux-repere-session`. Ils sont dans le lot de 16 fichiers d'essai que j'ai lancés : 108 essais verts, arbre propre avant et après.

Personne d'autre n'a de travail en cours sur ces fichiers : U est suspendu comme toutes les sessions depuis la reprise du 2026-10-14 (l. 335-337).

Mesure sur copie jetable (réparation + corrections proposées : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/analyse-ch70-85-56/propose-final.md`, diff `…/analyse-ch70-85-56/proposition.patch`) :
- le bloquant disparaît, sans aucun autre changement ;
- résultat identique en mode `--statique` et en mode git `--base claude/cool-curie-c6snmd`.

Limite : la cellule « U (agent coordination) » n'est pas lue comme l'identifiant U par `splitOwners`. Cette entrée « résolu » ne pourra donc jamais signaler de régression. C'est le cas de toutes les rangées « X (agent …) » ; les normaliser est une décision à part.

**Correction proposée** : Rangée CH-70 (l. 727 de HEAD), deux cellules seulement.

(1) Cellule « État », remplacer :
« livré `26ca2989` (fusionné) »
par :
« résolu »

(2) Cellule « Décision ou action », ajouter après « branche `devin/ui-tranche-b1` » (avant la barre finale) :
« ; livré `26ca2989`, fusionné `f1e913d9`, consigné `426d48d4` ; 2026-10-20 (réparation de la table) : état « livré `26ca2989` (fusionné) », hors vocabulaire, remplacé par « résolu » — `26ca2989` et `f1e913d9` ancêtres de `claude/cool-curie-c6snmd`, `origin/devin/ui-tranche-b1` sans commit non intégré, essais `ux-six-familles`, `ux-premier-projet`, `ux-repere-session` (unit-web) verts sur `e6403753` »

Références vérifiables :
- `git merge-base --is-ancestor 26ca2989 HEAD` et `git merge-base --is-ancestor f1e913d9 HEAD` ;
- `git show 426d48d4 -- docs/coordination/SUIVI_LOCAL.md` ;
- précédent CH-69 (l. 733).

**À trancher par** : Aucune décision du propriétaire ni d'une session : il s'agit de corriger l'état d'une tranche déjà fusionnée, ce que la coordination fait seule (précédent CH-69). La vérification complète (« verify complet à relancer sur l'assemblage final », `SUIVI_LOCAL` de `2a53c4eb`) reste un point ouvert du lot UI ; elle n'appartient pas à cette entrée.

## CH-75 (l. 732 de HEAD) — REGISTRE_ETAT, état « livré `dfe173c8` » hors vocabulaire — derive-du-texte
Résultat vérifié : même cas que CH-70. La livraison est réelle et intégrée, mais l'état est écrit hors vocabulaire.

Preuves :
- `dfe173c8` (2026-10-11, « CH-75 UI-14 ») est un ancêtre de HEAD.
- Fusion `8e304d37` (« Fusion CH-75 : UI-14 portefeuille priorites »), puis consignation `2a53c4eb` (« Tranches B.3+C integrees : CH-72/73/74/75 fusionnes et consignes »). Son entrée de `SUIVI_LOCAL.md` dit : assemblage 231/231 unit-web, tsc 0, essais e2e rejoués verts.
- `origin/devin/ui-tranche-c3` est à `dfe173c8`, sans commit hors de HEAD.
- Aucune branche non intégrée ne touche `src/renderer/features/portfolio/**` :
  - `origin/claude/recette-windows` n'a aucune base commune avec HEAD ;
  - les commits non intégrés de SEC (`a5771400`, vus par l'API GitHub car non récupérés localement) touchent `src/backend/modules/portfolio/**`, pas l'écran.
- Essai `ux-portefeuille-priorites` rejoué vert ce jour sur `e6403753` (dans le lot de 108 essais verts).

Mesure sur copie jetable : le bloquant disparaît sans autre effet, en mode statique comme en mode git.

Même limite que CH-70 : « U (agent coordination) » n'est pas lu comme U, donc aucune régression ne pourra être signalée sur cette entrée.

**Correction proposée** : Rangée CH-75 (l. 732 de HEAD).

(1) Cellule « État », remplacer :
« livré `dfe173c8` »
par :
« résolu »

(2) Cellule « Décision ou action », ajouter après « branche `devin/ui-tranche-c3` » :
« ; livré `dfe173c8`, fusionné `8e304d37`, consigné `2a53c4eb` ; 2026-10-20 (réparation de la table) : état « livré `dfe173c8` », hors vocabulaire, remplacé par « résolu » — `dfe173c8` et `8e304d37` ancêtres de `claude/cool-curie-c6snmd`, `origin/devin/ui-tranche-c3` sans commit non intégré, essai `ux-portefeuille-priorites` (unit-web) vert sur `e6403753` »

Références vérifiables :
- `git merge-base --is-ancestor dfe173c8 HEAD` ;
- `git show 2a53c4eb -- docs/coordination/SUIVI_LOCAL.md` ;
- précédent CH-69.

**À trancher par** : Aucune décision : correction d'état par la coordination.

## CH-80 (l. 802 de HEAD) — REGISTRE_ETAT, rangée à 5 cellules (colonne « Chemins ou fonctions » absente) — derive-du-texte
Résultat vérifié : c'est un défaut de forme, pas un chevauchement.

Diagnostic de la rangée :
- Il lui manque la colonne « Chemins ou fonctions » : 7 champs au découpage sur `|`, contre 8 pour une rangée complète.
- L'analyseur lit donc les cellules décalées : « R (agent) » comme chemins (0 chemin), l'état réel comme responsables, et le texte « Zone : … » comme état.
- Le résumé calculé du constat indique « chantiers : COORD (agent) », mais la l. 802 porte « R (agent) ».

État réel :
- La coordination a déjà inscrit « intégré (`98bfbede`, clos `22134678`) » au moment A du 2026-10-19 (`583f3d9c`).
- Vérifié : `98bfbede` et `22134678` sont des ancêtres de HEAD ; `origin/devin/sec-db` est à `22134678`, sans commit hors de HEAD.
- Suites de la coordination dans la zone, `e352dffa` et `4e428615`, ancêtres de HEAD, déjà inscrites à la reprise du 2026-10-14 (l. 345).
- Essais de `98bfbede` rejoués verts sur `e6403753` : `sec-b17-journal-compte`, `sec-d10-transactions`, `sec-d2-objets-schema`, `sec-e4-copie-partage`, `backup-taille-max`, `dispatcher-erreurs`, `files-ancetres`, `sqlite-savepoints`, `sync-identifiants-sql`.

Pas de vrai chevauchement :
- L'acteur (agent R, SEC-DB) n'a plus de travail.
- Le seul travail non intégré dans la zone est celui de SD sur `src/backend/modules/sync/service.ts` (`56ceda6c`, vu par l'API). Il est inscrit à part (`UC42.depot-bilan-finitions`, SD) et SD construit le module sync d'après la fiche K du 2026-10-20 (l. 242).

Forme retenue :
- La rangée est remise à six colonnes avec les chemins de sa propre zone, sans aucune invention.
- L'état passe à « résolu » : attribution claire, et les fichiers gardent leurs responsables.

Mesure : le bloquant disparaît. Les chemins ajoutés n'absorbent aucun constat, car « R (agent) » ne se rapproche d'aucun responsable.

**Correction proposée** : Remplacer toute la rangée CH-80 (l. 802 de HEAD) par :

| CH-80 | SEC-D : restauration hostile (identifiants SQL cités, objets de schéma en liste blanche, borne absolue décompression), confinement liens sous `files/`, SAVEPOINT tx imbriquées, fsync `shares.ts`, filtre `details` INTERNAL, journal sync par compte (B-17), attribution écritures de service (B-18) | `src/backend/db/**`, `src/backend/modules/sync/**`, `src/backend/modules/backup/**`, `src/backend/util/files.ts`, `src/backend/util/paths.ts`, `src/backend/api/dispatcher.ts`, `src/backend/workspace/session.ts`, `src/backend/workspace/call-context.ts`, `src/backend/modules/recordings/shares.ts`, tests associés | R (agent) | résolu | Zone : `src/backend/db/**`, `src/backend/modules/sync/**` (hors `sync-server`), `src/backend/modules/backup/**`, `src/backend/util/files.ts`, `src/backend/util/paths.ts`, `src/backend/api/dispatcher.ts`, `src/backend/workspace/session.ts`, `src/backend/workspace/call-context.ts`, `src/backend/modules/recordings/shares.ts`, tests associés ; NE PAS toucher `sync-server/**` (CH-82), `src/main/**` (CH-78), `src/core/**` (CH-81) ; intégré (`98bfbede`, clos `22134678`) — statut corrigé le 2026-10-19 (moment A) ; 2026-10-20 (réparation de la table) : rangée remise à six colonnes (chemins de la zone, inchangés), état « résolu » — `98bfbede` et `22134678` ancêtres de `claude/cool-curie-c6snmd`, `origin/devin/sec-db` sans commit non intégré ; suites de la coordination dans cette zone inscrites à la reprise du 2026-10-14 (`e352dffa`, `4e428615`) ; les fichiers gardent leurs responsables |

Références : `git show 583f3d9c` (statuts du 2026-10-19), `git merge-base --is-ancestor 98bfbede HEAD`, registre l. 345.

Les exclusions (`sync-server`) restent dans la « Décision » pour qu'aucun jeton parasite n'entre dans la colonne des chemins.

**À trancher par** : Aucune décision du propriétaire.

Limite à noter pour la coordination : si les cellules « R (agent) » sont un jour ramenées à « R », cette entrée « résolu » couvrira tout constat de R dans la zone et le changera en régression ; il faudra alors la revoir.

Les autres rangées à 5 cellules (CH-76 à CH-79, CH-81 à CH-87, CH-102) ont le même défaut ; elles sont hors de cette analyse.

## CH-85 (l. 807 de HEAD) — REGISTRE_ETAT, rangée à 5 cellules (colonne « Chemins ou fonctions » absente) — derive-du-texte
Résultat vérifié : même défaut de forme que CH-80. Il manque la colonne des chemins, et le texte « Zone : … » est lu comme état.

État réel :
- La coordination l'a inscrit le 2026-10-19 (`583f3d9c`) : « intégré (`ede72fba`) ».
- Vérifié : `ede72fba` (« Merge devin/sec-enc : CH-85 chiffrement obligatoire POSENC ») et le commit de travail `50c0ba23` sont des ancêtres de HEAD ; `origin/devin/sec-enc` est à `9ce869e1`, sans commit hors de HEAD.
- L'attente « ATTEND CH-80 » est levée : `98bfbede` a été intégré avant (19:04 contre 22:27 le 2026-10-11).
- Essai `backup-posenc` rejoué vert sur `e6403753`.

Pas de vrai chevauchement :
- Aucune branche non intégrée ne touche `src/core/backup/**` ni `src/backend/modules/backup/**`.
- `origin/claude/recette-windows` n'a aucune base commune avec HEAD ; les branches `codex/corrections-*` n'existent ni en local ni sur `origin`.

Mesure : le bloquant disparaît, sans autre effet.

Limite : `docs/` devient `docs/**`, ce qui est très large pour une entrée « résolu ». C'est sans effet aujourd'hui, car « L (agent) » ne se rapproche d'aucun responsable. Si la cellule était ramenée à « L », il faudrait restreindre aux documents réellement touchés par `50c0ba23` : `docs/formats/POSENC.md`, `docs/guide/02-espace-sauvegarde.md`, `docs/guide/14-historique.md`, `docs/securite/REGISTRE_CONSTATS.md`, `docs/securite/SEC-E_DOCUMENTS_IMPORTS.md`.

**Correction proposée** : Remplacer toute la rangée CH-85 (l. 807 de HEAD) par :

| CH-85 | SEC-D-4/E-6 (décision propriétaire) : chiffrement des sauvegardes/exports par mot de passe — format de conteneur versionné, dérivation scrypt+AES-256-GCM (crypto standard Node, pas d'invention), procédure de restauration vérifiée + doc « non chiffré, à protéger » par défaut, UI d'export avec avertissement « fichier sensible » (réponse C-1/C-2/C-4) | `src/core/backup/**`, `src/backend/modules/backup/**`, `src/renderer/features/**/Export*`, `docs/` | L (agent) | résolu | Zone : `src/core/backup/**`, `src/backend/modules/backup/**` (après intégration CH-80 — même zone), `src/renderer/features/**/Export*`, `docs/` ; ATTEND CH-80 (même zone modules/backup) ; intégré (`ede72fba`) — statut corrigé le 2026-10-19 (moment A) ; 2026-10-20 (réparation de la table) : rangée remise à six colonnes (chemins de la zone, inchangés), état « résolu » — fusion `ede72fba` (commit `50c0ba23`) ancêtre de `claude/cool-curie-c6snmd`, `origin/devin/sec-enc` sans commit non intégré ; attente de CH-80 levée (`98bfbede` intégré avant) |

Références : `git show 583f3d9c`, `git merge-base --is-ancestor ede72fba HEAD`, `git rev-list --count HEAD..origin/devin/sec-enc` (= 0).

**À trancher par** : Aucune décision. La décision du propriétaire sur le chiffrement (SEC-D-4/E-6) est déjà inscrite et réalisée.

## CH-56 (l. 719 de HEAD, « résolu ») × rangée UC42.copies-accuse (l. 313) — FICHIER_ATTRIBUE_AILLEURS sur `src/core/sync/protocol.ts`, régression apparente — derive-du-texte
Résultat vérifié : ce n'est pas une régression de CH-56. Le constat lui est rattaché par le seul ordre de la table.

Mécanisme : `applyKnown` prend la première entrée qui couvre un constat (`known.find`). CH-56 est la première rangée de la table, et sa colonne des chemins cite `src/core/sync/protocol.ts` avec les responsables K et COORD. Elle absorbe donc ce constat, alors que son objet est sans rapport : pagination de `remoteHistory` et quota de `files/.copies`, livrés `b025e4a5` le 2026-10-10.

La fonction en cause :
- `UC42.copies-accuse` est l'une des « quatre lignes COORD ajoutées ce jour », des fonctions nouvelles inscrites le 2026-10-14 par `43895f2a` (`git blame` l. 312-315).
- C'est la reprise décidée par le propriétaire (l. 335-339) : « seule la coordination fait évoluer le code », les chantiers ouverts sont suspendus, les fichiers gardent leur responsable.
- Elle a été livrée `a9598639` et `96a83dfd`, tous deux ancêtres de HEAD ; le dernier commit sur `protocol.ts` date du 2026-10-15 (coordination).
- Le fichier reste à K : fiche K, puce « Mission 2 (UC-42) » `src/core/sync/**`. La fiche `connecteurs-familles` (l. 2027) écrit : « K (COORD pendant la reprise) ».

Pas de vrai chevauchement :
- Aucune branche de K n'a de commit hors de HEAD : `origin/claude/chantier-k-collaboration`, toutes les `origin/devin/k-*`, `origin/devin/chantier-k-collaboration-local-afef7f9ea98c`.
- Les commits non intégrés de SD (`56ceda6c`) et de SEC (`a5771400`), vus par l'API, ne touchent pas `protocol.ts`. AP et CF sont à `e6403753`.
- Les tranches qui toucheront `protocol.ts` sont futures et non lancées : `sd-T0r`, `sd-T3`, `sd-T4` (fiche `sync-documents` l. 2476 et 2492) et `cf-CF8`.
- Aucune décision ne manque.

Sans CH-56, ce constat serait un simple « à examiner », comme `UC21.export-graphe`. La correction consiste donc à le rattacher à une entrée « accepté » propre, placée avant CH-56. CH-56 n'est pas modifiée. `CH-106` est libre : `git grep` de CH-106 à CH-109 sur HEAD et sur toutes les références `origin/*` ne trouve rien ; la numérotation monte jusqu'à CH-105.

Précision du rattachement (mesuré) :
- La rangée cite la fonction et le code, sans chemin, et limite « Responsables » à K.
- Avec « K, COORD » et la fonction `UC42.signal-realignement` en plus, l'entrée absorberait aussi le constat distinct « UC42.signal-realignement … sur `service.ts`, fichier attribué à AP ». COORD figure en effet dans tous ces constats. Ce serait un masquage, donc interdit.
- Avec « K » seul, ce constat reste « à examiner ».

Mesure sur copie jetable (`propose-final.md`, `proposition.patch`), en mode statique et en mode git `--base claude/cool-curie-c6snmd` : seul le bloquant « Régression de CH-56 … UC42.copies-accuse » disparaît ; il devient « Information · CH-106 ». Le constat jumeau `UC42.signal-realignement` (l. 316) reste une régression de CH-56.

**Correction proposée** : Insérer comme première rangée de la table « Chevauchements connus », juste après la ligne `|---|---|---|---|---|---|` (l. 718 de HEAD) et donc avant CH-56 :

| CH-106 | Fonction nouvelle de la coordination dont l'interface est dans un fichier de K : `UC42.copies-accuse` (capacité `SYNC_CAP_COPIES_ACK`, en-tête `x-pos-copies-ack`, `src/core/sync/protocol.ts`), inscrite le 2026-10-14 pendant la reprise par la coordination seule — constat `FICHIER_ATTRIBUE_AILLEURS` rattaché à CH-56 par le seul ordre de la table (CH-56 : pagination de `remoteHistory`, quota de `files/.copies`, sans rapport) | `UC42.copies-accuse`, `FICHIER_ATTRIBUE_AILLEURS` | K | accepté | Dette consignée, choix de la coordination du 2026-10-20 (réparation de la table) : fonction nouvelle de la coordination (section « Reprise du 2026-10-14 — coordination seule », `43895f2a`), livrée `a9598639`, `96a83dfd` ; `src/core/sync/protocol.ts` reste attribué à K (fiche K, mission 2), sans seconde attribution. Vérifié le 2026-10-20 : aucune branche de K n'a de commit hors de `claude/cool-curie-c6snmd` ; les commits non intégrés de SD (`56ceda6c`) et de SEC (`a5771400`) ne touchent pas ce fichier. Entrée placée avant CH-56, qui reste « résolu ». Fonction et code cités, aucun chemin ; colonne « Responsables » limitée à K (la coordination, responsable de la fonction, figure dans tous ces constats) : une autre fonction sur `protocol.ts`, ou un fichier d'un autre chantier cité par cette ligne, reste un constat. À revoir à la relance de K et au moment A de `sd-T0r`, `sd-T3`, `sd-T4` ou `cf-CF8` (tranches qui touchent `protocol.ts` selon leurs fiches) |

Ne pas modifier CH-56.

Si la coordination traite dans la même entrée le constat jumeau de `UC42.signal-realignement` (l. 316, même fichier, même code, adaptation « `src/core/sync/protocol.ts` (K : 9A) » déjà notée l. 821-824) :
- ajouter `UC42.signal-realignement` dans la colonne « Chemins ou fonctions » ;
- garder « K » seul dans « Responsables » (mesuré : avec « K, COORD », le constat AP sur `service.ts` serait masqué) ;
- adapter l'Objet.

Penser aussi à mettre à jour la note « Limite » des l. 322-327, qui cite cette régression.

**À trancher par** : Aucune décision du propriétaire n'est requise : la reprise par la coordination seule (2026-10-14) en est la base, et « accepté » est un choix réversible de la coordination (précédents CH-104, CH-105).

Point ouvert : si plusieurs analyses de la même réparation proposent une nouvelle entrée, la coordination attribue les numéros dans l'ordre (CH-106, puis CH-107…).

Entrée à revoir :
- à la relance de K ;
- au moment A de `sd-T0r`, `sd-T3`, `sd-T4` ou `cf-CF8`, qui toucheront `protocol.ts`.

Limite de la vérification : les têtes distantes SD et SEC, non récupérées localement, ont été examinées par l'API GitHub (comparaison avec `e6403753`). Le contrôle en mode git n'a vu que les références locales.

## CH-68 (l. 726 de HEAD ; l. 727 après le correctif reparation.patch) — état hors vocabulaire — derive-du-texte
Ce qui est vérifié (git, lecture seule) :
- La cellule État vaut « livré `5d7c79de` (fusionné sur preparation-locale) ». C'est la forme libre des agents du lot UI, pas le vocabulaire du registre.
- `5d7c79de` est la tête de `origin/devin/ui-tranche-a`. `git rev-list --count HEAD..origin/devin/ui-tranche-a` = 0.
- Il est fusionné par `4597e156` (parents `d1d901ad` `5d7c79de`), ancêtre de `e6403753`.
- La livraison est consignée dans `docs/coordination/SUIVI_LOCAL.md` l. 150 (assemblage 162/162 unit-web, tsc 0) et dans `docs/coordination/FILE_ATTENTE.md` l. 40 ([x]).
- Aucune branche `origin/*` ni locale ne porte de commit non intégré sur les chemins de l'entrée. `origin/claude/recette-windows` ne contient que des rapports. Les branches des sessions actives U, CF, SD, UC08 et AP sont à 0 commit non intégré (notes du contrôle en mode complet).
- Précédent dans le registre : CH-69 (l. 733), même lot UI et même responsable, est déjà « résolu » avec « livré …, fusionné … » dans sa colonne Décision.

Pourquoi le changement est sans effet de bord :
- La cellule Responsables « U (agent coordination) » n'est pas ramenée à « U » par `splitOwners`/`ownerId` (vérifié avec node). `knownCovers` exige un responsable commun : l'entrée ne couvre donc aucun constat.
- Passer à « résolu » ne masque rien et ne crée aucune régression. Mesure sur une copie jetable (HEAD + reparation.patch + correction) : seule la ligne REGISTRE_ETAT de CH-68 disparaît, en mode statique comme en mode complet `--base claude/cool-curie-c6snmd`.

Remarque (sans correction proposée) : la colonne Chemins cite `src/renderer/components/FormSections.tsx`, qui n'a existé sur aucune branche (`git log --all` vide). Le fichier réel est `src/renderer/features/projects/FormSections.tsx`, et `5d7c79de` ne le modifie pas. Laissé tel quel : l'entrée ne couvre aucun constat.

**Correction proposée** : Dans docs/chantiers/controle/REGISTRE_RESPONSABILITES.md, rangée CH-68, deux remplacements (chaque ancien texte n'apparaît qu'une fois) :

(1) ANCIEN :
| U (agent coordination) | livré `5d7c79de` (fusionné sur preparation-locale) |
NOUVEAU :
| U (agent coordination) | résolu |

(2) ANCIEN :
; branche `devin/ui-tranche-a` |
NOUVEAU :
; branche `devin/ui-tranche-a` ; état mis au vocabulaire le 2026-10-20 (réparation des tables du registre ; ancien état « livré `5d7c79de` (fusionné sur preparation-locale) ») : `5d7c79de`, tête de `origin/devin/ui-tranche-a` (aucun commit non intégré), fusionné par `4597e156`, ancêtre de `e6403753` ; consigné dans `docs/coordination/SUIVI_LOCAL.md` (section « CH-68 ») |

Mesure : script /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/analyse-ch68-ch60/appliquer.mjs ; diff complet /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/analyse-ch68-ch60/corrections-proposees.diff.

**À trancher par** : Aucune. Correction de texte de la coordination, sans décision métier.

## CH-74 (l. 731 de HEAD ; l. 732 après le correctif reparation.patch) — état hors vocabulaire — derive-du-texte
Ce qui est vérifié :
- La cellule État vaut « livré `deb3e9dd` », hors vocabulaire.
- `deb3e9dd` est la tête de `origin/devin/ui-tranche-c2` (0 commit non intégré).
- Il est fusionné par `7d9d49e0` (parents `a9763b17` `deb3e9dd`), ancêtre de `e6403753`.
- La livraison est consignée dans `docs/coordination/SUIVI_LOCAL.md` l. 182 à 190 (section « Tranches B.3 + C » ; assemblage 231/231 unit-web, tsc 0, e2e meetings 3/3 et invité 4/4) et dans `docs/coordination/FILE_ATTENTE.md` l. 45 (« `deb3e9dd` intégré »).
- Aucune branche ne porte de commit non intégré sur `src/renderer/features/meetings/**`. `origin/claude/recette-windows` ne contient que des rapports. Les sessions actives sont à 0 commit non intégré.
- La zone de UC08 (l. 89) cite `src/backend/modules/meetings/**` (le module serveur), pas les écrans.
- Même précédent que CH-68 : CH-69 « résolu » (l. 733).

Effet de bord : aucun. Le responsable « U (agent coordination) » n'est reconnu comme aucun chantier, donc l'entrée ne couvre aucun constat. La simulation, statique et en mode complet, ne retire que la ligne REGISTRE_ETAT de CH-74.

**Correction proposée** : Rangée CH-74, deux remplacements (chaque ancien texte n'apparaît qu'une fois) :

(1) ANCIEN :
| U (agent coordination) | livré `deb3e9dd` |
NOUVEAU :
| U (agent coordination) | résolu |

(2) ANCIEN :
; branche `devin/ui-tranche-c2` |
NOUVEAU :
; branche `devin/ui-tranche-c2` ; état mis au vocabulaire le 2026-10-20 (réparation des tables du registre ; ancien état « livré `deb3e9dd` ») : `deb3e9dd`, tête de `origin/devin/ui-tranche-c2` (aucun commit non intégré), fusionné par `7d9d49e0`, ancêtre de `e6403753` ; consigné dans `docs/coordination/SUIVI_LOCAL.md` (section « Tranches B.3 + C ») |

**À trancher par** : Aucune.

## CH-79 (l. 801 de HEAD, inchangée après reparation.patch) — rangée à 5 cellules (colonne Chemins absente) — derive-du-texte
Écart avec l'énoncé de la tâche : à la l. 801 de HEAD, la cellule Responsables vaut « R (agent) », pas « COORD (agent) ». « COORD (agent) » est le responsable de CH-78, CH-83 et CH-84.

Lecture de l'analyseur : la rangée n'a que 5 cellules (Id | Objet | « R (agent) » | « intégré (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) » | « Zone : … »). Il lit donc « R (agent) » comme Chemins, l'ancien état comme Responsables, et le texte « Zone : … » comme État. Défaut de forme d'origine : la colonne n'a jamais été remplie.

Intégration vérifiée :
- Le travail est `a2732692`, tête de `origin/devin/sec-procs` (0 commit non intégré).
- Il est fusionné par `5c8f1133` (parents `a17bf96a` `a2732692`), ancêtre de `e6403753`.
- La consignation est `f77c9ecb` (`docs/coordination/SUIVI_LOCAL.md` l. 651 : « CH-79 `devin/sec-procs` `a2732692` → fusion `5c8f1133` »).
- `git diff --stat 5c8f1133^1...5c8f1133^2` liste 8 fichiers : `src/backend/app/packaged.ts`, `src/backend/app/settings.ts`, `src/backend/modules/documents/converter.ts`, `src/backend/modules/providers/localEngine.ts`, `src/backend/point-admin/process.ts`, `src/backend/workspace/manager.ts`, `tests/integration/workspace-droits.test.ts`, `tests/unit/packaged-env.test.ts`.
- Aucune branche ne porte de commit non intégré sur ces chemins.

Ce que la correction ne règle pas : plusieurs de ces fichiers sont attribués ailleurs aujourd'hui (`localEngine.ts` à M en conditionnel par CH-104 ; `manager.ts` à DATA par `TECH.integrite-audit`, et cité par CH-87 et CH-102). Ce sont des constats distincts, qui restent visibles : le responsable « R (agent) » n'est pas ramené à « R » par `ownerId`, donc l'entrée ne couvre aucun constat.

Mesure : avec la colonne rétablie et l'état « résolu », seule la ligne REGISTRE_ETAT de CH-79 disparaît (statique et mode complet). J'ai aussi essayé la variante « chemins = zone déclarée » (`src/backend/app/**`…) : résultat identique.

**Correction proposée** : Rangée CH-79, deux remplacements (chaque ancien texte n'apparaît qu'une fois) :

(1) ANCIEN :
fsync manifeste | R (agent) | intégré (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) | Zone :
NOUVEAU :
fsync manifeste | `src/backend/app/packaged.ts`, `src/backend/app/settings.ts`, `src/backend/modules/documents/converter.ts`, `src/backend/modules/providers/localEngine.ts`, `src/backend/point-admin/process.ts`, `src/backend/workspace/manager.ts`, `tests/integration/workspace-droits.test.ts`, `tests/unit/packaged-env.test.ts` | R (agent) | résolu | Zone :

(2) ANCIEN (fin de rangée) :
NE PAS toucher `src/main/**` |
NOUVEAU :
NE PAS toucher `src/main/**` ; colonne « Chemins ou fonctions » rétablie (la rangée n'avait que cinq cellules) et état mis au vocabulaire le 2026-10-20 (réparation des tables du registre ; ancien état « intégré (consigné `f77c9ecb`) — statut corrigé le 2026-10-19 (moment A) ») : chemins = fichiers de `a2732692`, tête de `origin/devin/sec-procs` (aucun commit non intégré), fusionné par `5c8f1133`, ancêtre de `e6403753` |

Je ne normalise pas la cellule Responsables : « R (agent) » → « R » ferait couvrir par CH-79 (« résolu ») des constats de R sur `manager.ts` et `localEngine.ts`. Il faudrait un contrôle à part.

**À trancher par** : Aucune.

## CH-84 (l. 806 de HEAD, inchangée après reparation.patch) — rangée à 5 cellules (colonne Chemins absente) — derive-du-texte
Même défaut de forme que CH-79 : Id | Objet | « COORD (agent) » | « intégré (`8ea58c2d`) — statut corrigé le 2026-10-19 (moment A) » | « Zone : … ». L'analyseur lit le texte « Zone : … » comme État.

Intégration vérifiée :
- Le travail est `7a3e8c34` et `e05d093e`, ce dernier tête de `origin/devin/sec-pipeline` (0 commit non intégré).
- Ils sont fusionnés par `42852bb6` (parents `5c2841bc` `e05d093e`), ancêtre de `e6403753`.
- La consignation est `8ea58c2d` (`docs/coordination/SUIVI_LOCAL.md` l. 658 et suivantes).
- `git diff --stat 42852bb6^1...42852bb6^2` liste 6 fichiers : `docs/DEPENDENCIES.md`, `package-lock.json`, `package.json`, `scripts/check-package.d.mts`, `scripts/check-package.mjs`, `tests/unit/check-package-extra-resources.test.ts`. `scripts/dist-win.mjs`, cité dans la zone, n'a pas été modifié.

Travail non intégré à proximité :
- Seul `origin/reprise/2026-10-14-installateur-audio` (`01816427`) touche `scripts/dist-win.mjs`.
- Ce candidat a été repris à la main dans `2c1716a4` (« portage à la main de la PR #14 ») ; voir le registre l. 370-371 (`port-pr14-distwin`). Ce n'est pas l'objet de CH-84.

Attribution actuelle de `scripts/check-package.mjs` : `TECH.paquet-fusibles` (COORD, l. 318) et la fiche ODB-PACK se recoupent. C'est le constat traité sous CH-58, distinct de celui-ci. Il n'est pas absorbé par CH-84, car « COORD (agent) » n'est pas ramené à COORD : il reste visible.

Mesure : seule la ligne REGISTRE_ETAT de CH-84 disparaît (statique et mode complet).

Limite consignée (SUIVI_LOCAL, CH-84) : la garde a été vérifiée sur des arborescences factices. Je la reporte dans le motif.

**Correction proposée** : Rangée CH-84, deux remplacements (chaque ancien texte n'apparaît qu'une fois) :

(1) ANCIEN :
resynchronisation lockfile | COORD (agent) | intégré (`8ea58c2d`) — statut corrigé le 2026-10-19 (moment A) | Zone :
NOUVEAU :
resynchronisation lockfile | `scripts/check-package.mjs`, `scripts/check-package.d.mts`, `tests/unit/check-package-extra-resources.test.ts`, `package.json`, `package-lock.json`, `docs/DEPENDENCIES.md` | COORD (agent) | résolu | Zone :

(2) ANCIEN (fin de rangée) :
pas de `npm ci` dans le worktree sans node_modules copié |
NOUVEAU :
pas de `npm ci` dans le worktree sans node_modules copié ; colonne « Chemins ou fonctions » rétablie (la rangée n'avait que cinq cellules) et état mis au vocabulaire le 2026-10-20 (réparation des tables du registre ; ancien état « intégré (`8ea58c2d`) — statut corrigé le 2026-10-19 (moment A) ») : chemins = fichiers de `7a3e8c34` et `e05d093e` (`origin/devin/sec-pipeline`, aucun commit non intégré), fusionnés par `42852bb6`, ancêtre de `e6403753` ; `scripts/dist-win.mjs` de la zone n'a pas été modifié par CH-84 ; limite consignée dans `docs/coordination/SUIVI_LOCAL.md` (CH-84) : garde vérifiée sur arborescences factices, à exercer sur le `win-unpacked` réel d'un `dist:win` |

**À trancher par** : Aucune pour le registre. Il reste un essai à faire : exercer la garde extraResources sur un vrai `win-unpacked`.

## CH-60 (l. 735 de HEAD, « résolu ») × TECH.capture-operations (l. 257) — deux régressions FICHIER_ATTRIBUE_AILLEURS sur `src/backend/modules/imports/**` (COORD/ODB et COORD/DATA) — derive-du-texte
Cause du rattachement (code lu) :
- `knownCovers` rattache un constat à la première entrée qui a un responsable commun avec lui (ici COORD) et dont un chemin chevauche ceux du constat (`globsOverlap`).
- CH-60 cite `src/backend/modules/imports/service.ts`, qui chevauche `imports/**`. Le rapprochement se fait donc par les seuls chemins.
- L'objet de CH-60 (bornes EC-58, livré `f8af5208`, fusion `40acf1bb`, tous deux ancêtres de HEAD) est sans rapport avec ce constat.

Origine du constat (vérifiée) :
- La ligne COORD `TECH.capture-operations` cite encore « `src/backend/modules/imports/**` (adaptation de l'import) ».
- Cette adaptation date du pré-câblage du 2026-09-29 : `5ca4ee35` et `f9121cbd`, qui ne modifient que `imports/service.ts`.
- Depuis le 2026-10-12, ces fichiers sont attribués ailleurs :
  - à DATA : `{access,service,index}.ts` (ligne `UC06.access-tables` l. 104 « ancien service import transféré de FORMATS », introduite par `a0489c4f` ; fiche `docs/chantiers/CORR-DATA.md` l. 26-28, créée par `53dcffab`) ;
  - à ODB : `odb.ts` (fiche `docs/chantiers/CORR-ODB.md` l. 11, créée par `551a3604` ; ligne `UC06.odb-tables` l. 103).
- Tout est intégré dans `88be8801`, ancêtre de HEAD.
- Le texte de COORD n'a pas suivi : c'est une ligne de fonction restée sur un ancien périmètre, alors que l'attribution est déjà réglée ailleurs.

Pourquoi ce n'est pas un vrai chevauchement :
- Aucun travail en cours ou non intégré sur `src/backend/modules/imports/**`. Les seules branches qui y touchent sont des essais locaux du 2026-10-01 (`coord-csvtail`, `coord-k17`, `mc17-essai`, `mc22-essai`), dont le contenu (`4964b6e`, `2d53da6d`) est déjà dans HEAD.
- Les sessions Codex DATA et ODB sont arrêtées par le propriétaire depuis le 2026-10-14 (registre l. 333-339 ; `docs/STATUS.md` l. 5).
- Avant la réparation, ce constat sortait « à examiner » (lint-avant l. 82-83).

Correction proposée et sa mesure :
- Retirer la citation de chemin de la ligne COORD, sans toucher CH-60, ce qui supprime la cause.
- Je n'emploie pas d'entrée « accepté » : elle ferait passer en information un partage qui n'a pas lieu d'être. Il n'y a donc pas besoin d'identifiant ; pour mémoire, CH-106 et au-delà sont libres sur toutes les branches (`git grep` vide).
- Mesure sur HEAD non réparé : 131 → 129 constats « à examiner », code 0 inchangé, rien d'autre ne bouge.
- Mesure sur la copie réparée : bloquants connus 7 → 5. Avec les quatre autres corrections de ce lot : bloquants nouveaux 20 → 16, rien d'ajouté, en statique comme en mode complet `--base claude/cool-curie-c6snmd`.
- Le texte de remplacement ne met aucun chemin entre accents graves, car l'analyseur relirait `imports/` comme attribution.

Limites :
- Les branches `codex/corrections-access` et `codex/corrections-odb-linux` sont absentes du dépôt (« Vérifications non exécutées »). Je ne peux donc pas prouver l'absence de travail non poussé hors du dépôt.
- `UC06.lots-provenance` (H, clos, l. 117) cite aussi `imports/service.ts` : même type de dérive, hors de cette tâche, et toujours visible.

Observation annexe : sans `--base`, le mode complet part de `devin/preparation-locale` `6d2fb07` (ligne COORD de la table des chantiers, l. 78) et donne 7 804 bloquants. Avec `--base claude/cool-curie-c6snmd`, on retrouve les 20 bloquants de l'analyse.

**Correction proposée** : Correction de la ligne TECH.capture-operations (l. 257), pas de CH-60 ; un seul remplacement (l'ancien texte n'apparaît qu'une fois) :

ANCIEN :
, `src/backend/modules/imports/**` (adaptation de l'import) |
NOUVEAU :
 ; adaptation de l'import faite au pré-câblage du 2026-09-29 (`5ca4ee35`, `f9121cbd`, service de l'import seulement) ; fichiers du module `imports` attribués depuis le 2026-10-12 à `UC06.access-tables` (DATA, fiche CORR-DATA) et à `UC06.odb-tables` (ODB, fiche CORR-ODB), intégrés `88be8801` — citation du dossier retirée le 2026-10-20 (réparation des tables du registre : elle faisait de CH-60 une régression par simple voisinage de chemins) |

Cette correction s'applique avec ou sans reparation.patch.

Sorties du contrôle :
- /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/analyse-ch68-ch60/lint-head-capture.txt (HEAD + correction)
- /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/analyse-ch68-ch60/lint-tout.txt (réparation + les cinq corrections)
- /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/analyse-ch68-ch60/lint-git2-tout.txt (mode complet)

**À trancher par** : Aucune pour la correction. Si DATA ou ODB est relancé, toute adaptation de `imports/**` pour la capture passe par une demande de la coordination au moment A ou B, puisque ces fichiers sont les leurs par fiche.
