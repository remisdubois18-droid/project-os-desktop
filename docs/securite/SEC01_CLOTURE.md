# SEC-01 — Rapport de clôture « Sécurité des données et cybersécurité »

Branche : `devin/preparation-locale`. Date de clôture du lot : 2026-11-10.
Critère de sortie du lot : **aucune vulnérabilité critique ou élevée connue restée ouverte dans le périmètre
audité, corrections vérifiées, revues requises réalisées** — voir §5 pour le verdict honnête.

## 1. Périmètre et modèle de menaces

Périmètre audité : processus principal et IPC (`src/main`, `src/preload`), autorisation backend et comptes,
coffre de secrets et jetons, SQLite / sauvegardes / restauration, documents et imports-exports, réseau et
point de synchronisation, extensions et connecteurs IA, dépendances et packaging Windows.
Modèle de menaces : `docs/securite/SEC01_MODELE_MENACES.md` (références épinglées : **OWASP ASVS 5.0.0**,
checklist de sécurité Electron officielle — 20 points, cheat sheets OWASP autorisation et fichiers entrants).
Distinction maintenue dans tout le lot : protection contre un **accès non autorisé** ≠ protection contre un
**système d'exploitation déjà compromis** (celle-ci documentée, jamais revendiquée).

## 2. Méthode

1. Audit par 8 lecteurs indépendants (SEC-A … SEC-H) — rapports dans `docs/securite/`.
2. Consolidation dédupliquée : `docs/securite/REGISTRE_CONSTATS.md` (ex. SEC-A-1 ≈ SEC-H-2, SEC-A-3 ≈ SEC-B-14,
   SEC-A-5 ≈ SEC-E-1).
3. Tickets attribués par propriétaire de zone (procédure de contrôle des chevauchements appliquée ;
   chaque chantier sur branche/worktree isolé) : CH-78 … CH-87.
4. Chaque correction : test qui échoue avant, passe après ; revue indépendante au moment C ; fusion non
   automatique ; vérification sur le produit assemblé.

## 3. Corrections livrées et intégrées

| Chantier | Zone | Preuve principale | Fusion |
|---|---|---|---|
| CH-78 | main/IPC : origines exactes (plus de préfixe `file://`), garde-fous fenêtre principale, DevTools hors prod | tests IPC/hôtes | `f1608de5` |
| CH-79 | aiguillages `PROJECT_OS_*` ignorés en empaqueté ; env worker en liste blanche, `execArgv:[]`, pas de repli `cwd()` | tests env/processus | `a2732692` |
| CH-80 | SQL dynamique cité (`quoteIdent`+`IDENT`), schéma d'archive vérifié au texte, borne 256 Gio, confinement fichiers, transactions en savepoints, erreurs internes génériques, journal sync par compte, attribution compte de service | 5 nouveaux fichiers d'intégration hostiles | `98bfbede` → `8e4d8322` |
| CH-81 | budgets XML/XLSX (parties compagnons), bornes contrats | tests formats | `a9124977` |
| CH-82 | point sync : 500 sur jeton corrompu, plafonds de nœuds, snapshot en flux borné, modes 0700/0600 | tests point | `f5e58862` |
| CH-83 | bornes secrets/jetons dans les contrats ; jeton « une fois » oublié au délai borné (minuteur partagé) | tests secrets | `4ff8aae0` + `3f9fda0c` |
| CH-84 | Electron **44.7.0** ; garde `extraResources` dans `check-package.mjs` | paquet réel refusé puis accepté | `7a3e8c34`/`e05d093e` |
| CH-85 | **POSENC v1** : `.posbackup` et exports JSON/CSV chiffrés obligatoires (scrypt + AES-256-GCM par blocs, en-tête bornée, lecture positionnelle) ; instantanés internes en `.zip` ; `.posbackup` hérités en clair toujours restaurables | 25 cas `backup-posenc` + intégrations migrées | `50c0ba23`/`9ce869e1` → `ede72fba` |
| CH-86 | `data.apply` + `network.hosts` : combinaison refusée à l'inspection/installation, grant rejeté, courtier relu à chaque décision → `confirmation_required` ; acceptation humaine tracée (`proposals.accept`) | e2e réalignées 5/5 | `81fa33e4` → `dbeaf5b7` |
| CH-87 | coffre applicatif **POSVAULT** (mot de passe, tout poste) ; coffre déclaré/incorporé ; acceptation de risque explicite **tracée dans `events`** + réglages, révocable ; repli en clair des sauvegardes auto subordonné à l'acceptation | `vault.spec.ts` e2e via `PROJECT_OS_NO_KEYRING` | `9316bb07`/`6073ab7f` → `9cf7c8ff` |

Correctifs annexes révélés par l'intégration : `quoteIdent` consolidé dans `db/sqlite.ts` (conflit
`authority.ts` CH-80×CH-82) ; ordre des hooks `PromoteWizard` (crash React #310, introduit par `3f9fda0c`,
corrigé `ef245a6b`) ; filtre `!dl/**` dans `electron-builder.yml` (cache de téléchargement des modèles
embarqué dans le paquet — **la garde `check-package` l'a refusé**, preuve d'efficacité).

## 4. Rapport de vérification

Environnement : Windows, Node 24.21.0, npm 11.19.0, Electron 44.7.0 ; PATH enrichi `D:\Git\usr\bin`
(openssl, unzip), `ELECTRON_RUN_AS_NODE` retiré. Logs : `.git/devin-local/verify-post-ch85.log`,
`dist-win-sec01*.log`.

| Étape | Résultat (produit assemblé post-CH-85) | Post-CH-87 |
|---|---|---|
| `npm run typecheck` | 0 erreur | 0 erreur |
| `lint:boundaries` / `lint:overlaps` | conformes | conformes |
| `vitest run` complet | **3 495 réussis / 0 échec / 73 ignorés** (363 fichiers ; sauts plateforme POSIX/Linux) | 3 531 réussis / 0 échec / 73 ignorés (sur la branche ; l'arbre fusionné est identique — fusion en avance directe) + rejeu ciblé 66/66 sur l'arbre assemblé |
| `build` + e2e Playwright/Electron | **124/124 + 1 ignoré** (après correction des 2 régressions : hooks `PromoteWizard`, toast persistant `studio`) | 125/125 + 1 ignoré sur la branche (dont `vault.spec.ts`) |
| `npm run dist:win` | installateur `Project-OS-Setup-0.8.0.exe` **309,4 Mio** ; `check-package` : racine asar conforme (608 empreintes de tests comparées), aucun fichier d'essai, engine sous la borne 1 Gio | identique (code applicatif CH-87 hors chaîne de packaging) |

## 5. Verdict sur le critère de sortie

- **Critiques/élevées ouvertes : 0.** Les trois constats élevés (SEC-A-1 aiguillage `PROJECT_OS_DEV_URL`,
  SEC-A-2 variables d'aiguillage de code + env worker, SEC-A-3 confiance par préfixe) sont corrigés,
  intégrés et vérifiés dans le code assemblé.
- Corrections vérifiées : oui — tests ciblés par chantier, suite complète sur chaque branche, puis suite
  complète et e2e sur l'assemblage (chiffres §4). Chaque fusion a eu sa revue (moment C) et son contrôle de
  chevauchement.
- **Nuance exigée par la règle du lot** : « corrigé dans une branche » et « intégré » sont prouvés ;
  « vérifié dans l'application **distribuée** » vaut pour l'inspection statique du paquet (check-package) —
  pas pour une installation exécutée sur poste cible (non exécutée).

## 6. Risques résiduels, non vérifiés, actions restantes

Marqués « non vérifié » avec raison — une dérogation ne transforme pas une vulnérabilité en problème corrigé.

- **Vérifié dans l'application distribuée** (CH-88, post-clôture initiale) : suite e2e complète exécutée
  contre `win-unpacked/Project OS.exe` — **121 réussis / 0 échec / 5 ignorés conditionnels** (raisons
  documentées par spec) ; les **8 aiguillages de développement inertes en empaqueté** (preuve par lancement
  hostile de chacun) ; POSENC de bout en bout sur l'exécutable ; installation NSIS silencieuse et
  désinstallation propres vérifiées. Reste : pas exécuté sur un poste *cible distinct* (même machine,
  profil isolé) ; paquet pré-CH-87 (POSVAULT absent du lot testé — le code est fusionné depuis).
- **Non vérifié — autre poste cible** : l'audit du paquet a eu lieu sur la machine de développement avec
  profil utilisateur isolé ; une installation sur une machine distincte n'a pas été exécutée.
- **Non vérifié — signature de distribution** : `signAndEditExecutable:false` ; la politique de signature
  (certificat propriétaire) est une décision ouverte (SEC-H-1/H-10 → `docs/OPEN_QUESTIONS.md`). Le paquet est
  non signé par construction actée, pas par oubli.
- **Non vérifié — autres OS** : Linux/macOS non exercés (plateforme cible Windows ; les 73+1 sauts de tests
  sont des sauts plateforme assumés).
- **Décisions encore ouvertes (ni corrigées ni masquées)** : SEC-B-15 authentification locale des comptes
  (analyse `SEC92_B15_ANALYSE.md` — recommandation : code local opt-in par compte adossé à POSVAULT) ;
  SEC-B-16 expiration des jetons (analyse `SEC92_B16_ANALYSE.md` — recommandation : `expiresAt` additif +
  rotation, sous-décision jeton par nœud) ; chiffrement au repos des données métier (décision ouverte —
  points ouverts de `SEC-D_SQLITE_SAUVEGARDES.md`) ; SEC-H-1/H-10 canal de diffusion signée ;
  SEC-H-12 comportement NSIS (réinstallation silencieuse) ;
  SEC-G-2 (extensions inertes hors Linux — fail-closed **vérifié** CH-91 à tous les points d'entrée).
- **Audits complémentaires exécutés (post-clôture initiale)** : CH-89 suite `tests/qualite/` — 41 essais,
  40 réussis, 1 sauté environnement, **0 défaut produit** ; CH-90 revue cryptographique POSENC/POSVAULT —
  conforme sur 7 points, 3 corrections réelles, 107 essais de fuzz ; CH-91 — les 8 limites documentées
  vérifiées **vraies** dans le code, delta `npm audit` nul ; CH-102 — SEC-D-5 **implémenté** (ACL NTFS
  « compte courant + SYSTEM » sur espaces, réglages du poste et dossiers de point, rattrapage à
  l'ouverture, repli non-NTFS documenté — `docs/securite/SEC102_ACL_NTFS.md`) ; CH-95 — temporisation
  anti-force-brute du coffre ; CH-100 — exports JSON/CSV en flux borné ; CH-101 — migration guidée
  `secrets.json` → `.posvault`.
- **Limites assumées et documentées** : ~~`sync_received` sans `account_id` (comptes homonymes)~~ — levée
  par CH-99 (`sync.0015_received_account`, `account_id` porté à l'écriture et au filtre ; résidu documenté :
  les seules lignes écrites avant la colonne et non remplies gardent le repli par nom) ; marche
  d'ascendance POSIX éteinte sous Windows ; ~~exports JSON/CSV matérialisés en mémoire~~ — levée par
  CH-100 (flux borné via `PosencSink`, pic heap vivant +18,7 Mio pour 33,5 Mio exportés) ; `.posbackup`
  hérité en clair accepté (compatibilité) ; `secrets.json` (trousseau OS) non migré automatiquement vers
  un coffre applicatif — migration **guidée et consentie** livrée par CH-101 (`vault.migrateSecrets`).
- **Recette humaine hors SEC-01 inchangée** : R-34, W2, EC-41/42, test d'intuitivité, EC-18.

## 7. Procédure courte — vulnérabilité future

1. **Constater** : écrire une ligne dans `docs/securite/REGISTRE_CONSTATS.md` (gravité, type
   démontré/soupçon/défense, emplacement, reproduction avec données fictives — jamais de secret réel).
2. **Attribuer** : une ligne `- [ ]` dans `FILE_ATTENTE.md` avec le responsable de zone (registre des
   responsabilités) ; jamais deux responsables sur le même fichier.
3. **Corriger** sur branche isolée : test qui échoue avant, passe après ; message d'erreur générique à la
   frontière ; protections effectives même si l'interface est contournée.
4. **Revoir et intégrer** : moment C (revue + contrôle de chevauchement), fusion non automatique, verify sur
   l'assemblage.
5. **Consigner** : statut dans le registre (`corrigé`/`intégré`/`vérifié-distribué`/`non vérifié` + raison),
   entrée `SUIVI_LOCAL.md`. Si la correction est impossible : laisser la vulnérabilité ouverte et documentée —
   ne jamais la requalifier en « corrigé ».
