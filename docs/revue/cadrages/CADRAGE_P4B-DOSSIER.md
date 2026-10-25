# Cadrage P4B-DOSSIER — Documents dans un dossier partagé de l'entreprise (réglage par poste)

- **Nature** : cadrage en lecture seule (aucun code, aucun test lancé). Base lue : `claude/cad-p4b-dossier` (= assemblage `claude/scr-integration` + commits d'orchestration).
- **Repères** : **[D]** décision du propriétaire · **[V]** vérifié par lecture du code (fichier:ligne) · **[H]** hypothèse · **[P]** proposition · **[O]** point ouvert.
- Les estimations de lignes et d'heures sont des **[H]**, non mesurées.

## 1. Décisions du propriétaire citées

- **RC-7 [D]** : « Dans ma vision il faut qu'avec mon compte j'accède a mes projets depuis n'importe quel pc et cela vaut pour tous les utilsiateurs ».
- **RC-18 [D]** : « Dossier partagé de l'entreprise (Recommandé) » (autres options refusées : ProjectOS synchronise lui-même les fichiers ; les documents restent sur le PC).
- **RC-18, lecture [C] de la coordination** (pas une décision mot pour mot) : réglage par poste « Dossier des documents », contrôle au lancement, limites écrites (pas de coédition ; dossier sauvegardé par l'entreprise).
- **RC-1 [D]** : « j'ai vu trop grand pour mon budget » → tranche étroite, aucune synchronisation de fichiers construite.

## 2. Existe déjà

| Fonction | Preuve [V] |
|---|---|
| Les lignes des documents (détails, versions, modèles) ont une portée et suivent le compte | `src/backend/modules/documents/index.ts:222-228` (`tableScopes`) |
| Les fichiers de documents sont rangés par chemin **relatif** `files/documents/…` dans l'espace local | `service.ts:1745` (copie de travail), `:1767` (versions), `:857` (versions de modèles), `:992`, `:1913` |
| **Un seul point de résolution** chemin relatif → chemin absolu dans le module Documents : `abs()` | `service.ts:628-630` (`join(this.s.info.directory, …)`), utilisé aux l. 665, 748, 858, 944, 1272, 1341, 1627, 1946, 2021, 2032, 2089, 2209, 2346 |
| Le module sait déjà qu'un fichier peut être absent ou illisible (états `absent`, `unreadable`) et qu'un lecteur réseau est lent | `service.ts:252-271`, `:620-623` (limite écrite : chaque décision relit tout le fichier à distance) |
| Données propres au poste : tables jamais envoyées par la synchronisation (`stationTables`), exemples `recordings`, `connectors`, `providers`, `access_station_settings` | `src/backend/modules/types.ts:283-300` ; `access/index.ts:96`, `recordings/index.ts:105` |
| Réglages du poste hors espace (profil, récents) | `src/backend/app/settings.ts:11-16` (schéma `version: 1`, écriture privée durable) |
| Règle R-41 : un **export** n'est jamais écrit dans le dossier de l'espace ; remplacement confirmé ; écriture atomique | `src/backend/util/export-target.ts:1-18`, `prepareExportTarget` l. 51 ; contrôle de chemin réel `src/backend/util/paths.ts` (`TECH.chemin-dans-dossier`, registre l. 257) |
| Écriture atomique et copie atomique réutilisables | `src/backend/util/files.ts` (`writeFileAtomic`, `copyFileAtomic`, `TEMP_SUFFIX`) |
| Sauvegarde : parcourt `files/` (hors `files/backup/auto`) et refuse liens et fichiers spéciaux | `src/backend/modules/backup/archive.ts:203-225`, `src/core/backup/format.ts:130` |
| Les pièces jointes de réunion **ne passent pas** par ce chemin : `FilesPort` (`stage`/`materialize`), `managedFiles` synchronisé par empreinte (C5) | `meetings/service.ts:923,940,1023` ; `meetings/index.ts:97` ; `types.ts:604-640` |
| Le module Documents n'utilise **pas** `FilesPort` ni `managedFiles` | `documents/index.ts` (aucune déclaration `managedFiles`) ; recherche `files\.(stage\|materialize)` : seulement meetings et sync |

## 3. Manque

Commandes de recherche : `git grep -n -i "documentsRoot\|filesRoot\|documents_folder\|document_station\|dossier partagé\|racine des documents\|sharedFolder" $(git for-each-ref --format='%(refname)' refs/remotes/origin) -- src tests` (153 références `origin/*` présentes localement, pas 127) et `git grep "Dossier des documents"` sur les mêmes références. Résultat : aucune fonction de ce type ; seules occurrences, sans rapport (`filesRoot` local de `recordings/shares.ts:1054`, `sync/reduced.ts:265`, titre de boîte de dialogue d'`DocumentsImport.tsx:418`).

1. **Réglage « Dossier des documents »** par poste : absent partout. [V]
2. **Résolution** : `abs()` (`service.ts:628`) ne connaît que le dossier de l'espace. [V]
3. **Contrôle au lancement** (joignable, inscriptible) et message : absent. [V]
4. **Copie des documents déjà existants** vers le nouveau dossier : absente. [V]
5. **Confinement des ouvertures** : `shell.openPath` n'accepte que les chemins sous le dossier de l'espace (`src/main/shell-handlers.ts:101-108`) ; `shell.showItemInFolder` de même (`:66-71`). Un document rangé hors de l'espace serait refusé (« Seuls les fichiers de l'espace… »). [V]
6. **Contrôle d'accès par chemin** : `relativeFile = relativeWithin(info.directory, path)` (`access/service.ts:461`) rend `null` hors espace ; la règle `path` renvoie alors la cible « espace » ou prudente (`src/core/access/targets.ts:195-200`), et les fichiers sources hors espace sont **laissés passer** (`access/service.ts:824`, « Un fichier hors de l'espace reste permis »). Un chemin du dossier partagé ne serait donc plus rattaché à son document/projet : **à traiter explicitement**, sinon la lecture projet par projet (RC-16) cesse de couvrir ces ouvertures. [V pour le code, H pour l'ampleur du correctif]
7. **Sauvegarde et restauration** : la sauvegarde ne prend que `files/` de l'espace. Documents déplacés → absents de l'archive, **sans message** aujourd'hui ; restauration → lignes sans fichier (état `absent`). [V]
8. **Écran** de réglage et message : absents.

## 4. Branches non intégrées pertinentes

Méthode : `git log claude/scr-integration..<branche> -- src/backend/content-store src/backend/workspace/layout.ts` sur chaque `origin/*` hors `devin/` et `reprise/`.

| Branche | Apport | Commits | Pertinence |
|---|---|---|---|
| `claude/chantier-k-collaboration` (et ~20 branches de la même famille) | Durcissement du magasin `content-store/store.ts` (marche d'ascendance `util/ancestry.ts`, MC66-K-1, MC67-K-1/K-2, +171/−45 lignes) ; `MC67` **non** intégré (`git merge-base --is-ancestor 08eba24f claude/scr-integration` : non) | 17 commits touchant `content-store` hors assemblage | **Faible** : cette mission ne touche pas `content-store` (le module Documents n'utilise pas `FilesPort`). Risque de conflit seulement si la mission élargit aux pièces jointes (décision D1). |
| `claude/chantier-sd-documents` | Documents en équipe (sd-FUITE-PC) : +372/−22 lignes dans `documents/service.ts`, `index.ts`, `migrations.ts` ; en **PAUSE, non livré** (`36705141`, `cb6a028d`) ; ses lignes utilisent `this.abs(...)` (ex. diff l. 493) | 6 commits en avance | **Moyenne** : même fichier `service.ts` ; mis de côté par RC-3 (« on stop pour le moment »). Si SD reprend un jour, son `abs()` suivra automatiquement la nouvelle résolution ; pas de conflit de logique, conflit textuel possible sur `abs()`. |
| `devin/k-*`, `reprise/*` | Aucune base commune avec l'assemblage (`git merge-base` vide pour `devin/k-v2`) ; anciennes lignes | — | Aucune. |

## 5. Mission proposée (texte pour la session neuve, ≤ 1500 caractères)

> **Mission P4B-DOSSIER (UC-23/25/27, RC-18)** — Réglage par poste « Dossier des documents », documents seuls (`files/documents/**`, modèles inclus ; réunions, imports, enregistrements inchangés). 1) Table propre au poste (`stationTables`) du module Documents + `documents.getFolder/setFolder/checkFolder` (additif) ; dossier choisi par `shell.chooseDirectory`, refusé dans le dossier de l'espace. 2) `abs()` de `documents/service.ts` : `files/documents/…` se résout sous le dossier réglé, sinon comportement actuel. 3) Contrôle à l'ouverture et avant écriture : joignable et inscriptible (fichier témoin, délai maximal), message français, écriture refusée plutôt que repliée en local. 4) Copie vérifiée (empreinte) des documents existants, jamais d'écrasement ; conflits listés. 5) Étendre `shell.openPath`, `showItemInFolder` et `relativeFile` au dossier réglé : la cible d'accès reste le projet du document. 6) Message de sauvegarde (D2). 7) Guide 08 : limites. **Preuve** : test d'intégration (génération, version, relecture ; dossier injoignable → refus sans écriture locale ; second poste), test d'accès (lecteur d'un autre projet refusé), e2e `documents.spec.ts`, `tsc`, lint. Pas de suite complète.

(1206 caractères, comptés.)

## 6. Fichiers à attribuer et fichiers partagés à risque

**À attribuer à la session (nouvelle ligne de registre à inscrire, ex. `UC25.dossier-partage`)** :
- `src/backend/modules/documents/folder.ts` (nouveau : réglage, contrôle, copie), `src/backend/modules/documents/migrations.ts` (ajout de table), `src/core/contracts/api/documents.ts` (méthodes additives), `src/renderer/features/documents/FolderSettings.tsx` (nouveau) ; tests `tests/integration/documents-dossier-partage.test.ts` (nouveau), cas dans `tests/integration/documents-access.test.ts` ; `docs/guide/08-documents-modeles.md`.

**Partagés à risque (modifications minimes, ciblées)** :

| Fichier | Responsable au registre | État |
|---|---|---|
| `src/backend/modules/documents/service.ts` (seul `abs()` l. 628 et le garde d'écriture) | FORMATS (`UC25.generation`, `UC27.versions-recherche`) | intégré/vérifié ; branche `codex/corrections-formats` close [H : à confirmer] ; SD (`chantier-sd-documents`) a des modifications non intégrées dans ce fichier (pause) |
| `src/backend/modules/documents/index.ts` (`replication.stationTables`) | FORMATS | idem |
| `src/main/shell-handlers.ts` (`openPath`, `showItemInFolder`) | R (`UC25.remplacer-export`, ligne `chooseSaveTarget`) | intégré, chantier R terminé ; la fonction d'ouverture n'a pas de ligne propre : à inscrire |
| `src/backend/modules/access/service.ts:461` (`relativeFile`), `src/core/access/targets.ts` | PIL (`UC20.voir-tout-pilotage`) / K-accès ; `TECH.chemin-dans-dossier` = COORD | intégré ; PIL/SEC endormis (ne pas réveiller) → la coordination autorise l'ajout |
| `src/backend/modules/backup/archive.ts` / `index.ts` (message seulement) | SAV (`UC03.sauvegarde`) | intégré ; SAV endormi ; SAV-6 `UC02.dossier-synchronise` (`synced-folder.ts`, prévu) est une **autre** fonction (signaler un espace placé dans OneDrive), pas un doublon |
| `src/backend/content-store/**` | K (`UC42.fichiers-c5`, en développement) | **ne pas toucher** |

Procédure CTRL-5 : moment A requis avant lancement (contrôle automatique + revue indépendante), puis moment C avant intégration.

## 7. Décisions requises

| # | Question | Recommandation | Bloquant |
|---|---|---|---|
| **D1** | Étendue : documents seuls, ou aussi pièces jointes de réunion (`files/meetings`), sources d'import (`files/imports`), enregistrements ? | **Documents seuls** (= le texte de RC-18 « documents générés »). Les pièces jointes ont déjà leur propre voie par empreinte (C5) et `materialize` interdit d'écrire hors `files/` (`content-store/store.ts`, en-tête) : l'étendre toucherait le code de K. | **Oui** (périmètre de la mission) |
| **D2** | Sauvegarde de l'espace : exclure les documents (l'entreprise sauvegarde le dossier) avec message, ou les inclure en les lisant dans le dossier partagé ? | **Exclure avec message explicite** à la sauvegarde et à la restauration ; cohérent avec « le dossier partagé doit être sauvegardé par l'entreprise » et évite de modifier `archive.ts`. Limite écrite : une restauration seule ne rend pas les documents. | Non (défaut recommandé si pas de réponse) |
| **D3** | Réglage par espace ou par poste tous espaces confondus ? | **Par espace et par poste** (table propre au poste de l'espace) : deux espaces peuvent avoir deux dossiers. | Non |
| **D4** | Un poste sans réglage alors que d'autres en ont un : simple avertissement, ou drapeau d'espace posé par l'administrateur ? | **Avertissement seulement** si l'espace contient des documents dont le fichier manque localement ; pas de drapeau synchronisé (RC-18 dit « par poste »). | Non |
| **D5** | Droits sur les fichiers du dossier : ProjectOS fait respecter Lecture/Modification (RC-16) à l'ouverture, mais n'empêche pas l'Explorateur de lire le dossier. Limite à écrire telle quelle ? | **Oui, limite écrite** : les droits du dossier partagé sont ceux du système de fichiers de l'entreprise ; chemin `files/documents/<document>/` sans nom de projet, donc pas de droits système par projet. | Non |

`peut_demarrer_sans_decision` : **non** — D1 doit être confirmée (périmètre). Les autres ont une valeur par défaut recommandée.

## 8. Dépendances, estimation, risques

- **Dépendances (à intégrer avant)** : aucune obligatoire. `P8-SAUVEGARDE` (message de sauvegarde, D2) peut venir avant ou après ; si les deux touchent `backup/index.ts`, un seul responsable à la fois. Ne dépend pas de P1-PARTAGE (droits) mais doit passer son test d'accès avec le modèle Lecture/Modification de RC-16.
- **Estimation [H]** : 500 à 800 lignes de code et de tests, 4 à 7 h d'agent ; coût du plan : 3 à 6 % du quota (`PLAN_V1_RECADREE`, point 4b). Plus de 40 % du temps ira au confinement (point 5 du « Manque ») et aux tests d'accès.
- **Risques** :
  1. **Accès par chemin** hors espace (Manque 6) : trou possible dans le contrôle des droits si `relativeFile` n'est pas étendu. Fort.
  2. **Dossier réseau lent ou déconnecté** : Node peut bloquer sur un partage coupé ; il faut un délai maximal pour le contrôle (non prouvé sous Windows). Moyen.
  3. **Lecture intégrale à chaque décision** (`service.ts:620-623`) : lent sur réseau, déjà écrit comme limite. Faible à moyen.
  4. **Essai sur deux vrais PC** jamais fait (`VERIFICATION_DEUX_PC.md`) : la mission ne le remplace pas ; seul un essai d'intégration à deux « postes » sur un même dossier local est exigé. Les résultats sous Windows (UNC `\\serveur\partage`, casse, longueur de chemin) restent **non vérifiés**.
  5. **Conflit de texte** avec `chantier-sd-documents` si SD reprend (pause).
  6. Verrou d'écriture et coédition : non traités (limite écrite, RC-18).

## 9. Auto-critique (réfutation du cadrage et corrections apportées)

1. *Fidélité aux RC.* RC-18 dit « Dossier partagé de l'entreprise » et refuse la synchronisation par ProjectOS : le cadrage ne construit aucune réplication. Le réglage « par poste » et le « contrôle au lancement » viennent de la **lecture [C]** de la coordination, pas du mot du propriétaire ; je les ai marqués ainsi. Le mot « Recommandé » dans la citation fait partie de l'intitulé de l'option, pas d'une réserve.
2. *Le « manque » est-il vraiment absent ?* Recherche refaite sur les 153 références `origin/*` (et non 127 : le brief commun était inexact). Aucune branche non intégrée ne contient de réglage de dossier de documents. Seul recoupement : `UC02.dossier-synchronise` (SAV-6, prévu) concerne le dossier **de l'espace** dans OneDrive, fonction différente.
3. *Premier jet corrigé : la résolution des chemins.* Mon premier jet ne changeait que `abs()`. En relisant `shell-handlers.ts` et `access/service.ts:461`, j'ai constaté que **l'ouverture du fichier et le contrôle d'accès par chemin** supposent « sous le dossier de l'espace » : ajoutés à la mission (point 5) et aux risques (n° 1).
4. *Premier jet corrigé : la sauvegarde.* Je supposais « la sauvegarde ne change pas » ; en réalité les documents disparaîtraient de l'archive **sans message** : ajouté (D2, point 6).
5. *« Documents seuls » est-il cohérent ?* Oui pour `files/documents/**`. Mais les temporaires d'import `.import-…` (`service.ts:2021,2032`) et les versions de modèles (`:857`) sont sous `files/documents` : ils suivent par `abs()` ; vérifié. Les sources d'import des lots (`files/imports`) restent locales : à écrire dans les limites.
6. *Fichiers complets ?* Non vérifié en exécutant : l'autre emploi de `info.directory` dans Documents est `service.ts:1316` (contrôle d'export R-41, à garder tel quel) ; je n'ai pas relu les 80 usages de `info.directory` hors Documents. Les modules `sync/*` (`reduced.ts`, `realign.ts`, `station.ts`) purgent `files/documents` **dans l'espace** : sans effet sur un dossier extérieur, mais non confirmé par un essai [H].
7. *Hypothèse non vérifiée* : la table propre au poste est le bon support (au lieu de `AppSettingsStore`). Raison : `settings.ts` n'a pas de lien avec l'espace ouvert et `backend-app.ts` est d'un autre responsable. À confirmer par la session (un essai de `sync.join` suffit).
8. *Ce que je n'ai pas fait* : aucun test exécuté, aucun code lancé (lecture seule). Aucun résultat ci-dessus n'est donc une preuve d'exécution ; ce sont des constats de lecture.
