# Consigne de chantier — Essais et fabrication

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `essais-fabrication` · vague 1
- Branche : `claude/audit2112-essais-fabrication`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Intégrité de ce qui est livré (installateur, contrôles qui bloquent) : une erreur passe inaperçue jusqu'au poste.
- But : Que ce qui est remis soit reproductible et prouvé, et que les contrôles qui bloquent essaient vraiment ce qui est livré.

## Ordre de travail

1) EFC-05 (Electron, geste rapide). 2) EFC-02 (parcours instables) et EFC-04. 3) EFC-01 (reproductibilité). 4) Les mineurs. 5) Propositions EFC-01, EFC-02, EFC-03.

## Fichiers

Attribués à ce chantier :

- .github/workflows/ (sauf les réglages du dépôt)
- scripts/build.mjs, scripts/build-stamp.mjs, scripts/ci/, scripts/distributed-versions.mjs, scripts/version-remise.mjs
- tests/e2e/ (parcours instables, attentes), tests/fixtures/espace-reference/, tests/fixtures/espaces-livres/, tests/integration/sm21-mise-a-jour.test.ts, tests/unit/check-package-extra-resources.test.ts
- docs/exploitation/RECETTE_WINDOWS_11*, SECURITY.md
- package.json et package-lock.json : seulement la version d'Electron (EFC-05) ; scripts/prepare-sources-tierces.mjs, resources/LOGICIELS-LIBRES.txt (en phase avec Electron)

Partagés avec un autre chantier (zone limitée) :

- docs/STATUS.md : seulement ce qu'exige EFC-14.
- tests/e2e/ : les autres chantiers y ajoutent leurs parcours ; ne réécris pas un parcours d'un autre chantier sans le dire.

À ne pas modifier (autre chantier) :

- scripts/licences-lib.mjs et la liste des composants livrés (chantier Composants tiers, plus tard)
- src/ (sauf nécessité d'un essai, à signaler)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### EFC-01 — L'installateur remis est construit sur un poste personnel, sans preuve d'origine, et sa construction n'est pas reproductible

- Gravité : Majeure · effort estimé : L · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : FAB-08, FAB-10 (prolongés)
- Consigne : Faire : reproductibilité (date du commit dans build-stamp.mjs, noms de morceaux stables, essai de trois constructions identiques). Fabriquer l'installateur remis dans GitHub Actions et publier une attestation change le processus de remise du propriétaire : prépare le flux (désactivé ou manuel) et une proposition, sans remplacer `npm run dist:win`.
- Constat : L'installateur remis est construit par « npm run dist:win » sur le poste du propriétaire, hors de l'intégration continue. Aucune attestation de fabrication n'est produite. Trois constructions successives du même commit donnent trois ensembles de fichiers différents.
- Preuve relevée : Essai dans une copie du commit e1751fd (dossier EFC/repro) : node scripts/build.mjs lancé 3 fois. Résultat : 186, puis 212, puis 186 fichiers dans dist/ (hors .map), avec des noms de morceaux différents à chaque fois (327 lignes d'écart entre la 1re et la 3e construction) et 8 puis 34 feuilles de style. Le fichier dist/main/main.js ne diffère que par la date : scripts/build-stamp.mjs:20 (builtAt: now()). Aucune étape attest ou provenance dans .github/workflows. recette-windows.yml:739 précise que dist:win est la remise, jouée hors CI. Le README demande de lancer dist:win sur un poste.
- Correction proposée par l'expert : 1) Fabriquer l'installateur remis dans un flux GitHub Actions déclenché par l'étiquette v<version>, sur une machine jetable. 2) Ajouter actions/attest-build-provenance (épinglée par empreinte) sur le .exe et publier l'attestation avec l'empreinte. 3) Dans build-stamp.mjs, remplacer now() par la date du commit (git log -1 --format=%cI) ou par SOURCE_DATE_EPOCH. 4) Trouver la source du désordre de Vite (ordre des greffons, découpage automatique) et figer le découpage (build.rollupOptions.output.manualChunks). Ajouter un essai qui construit deux fois et compare les empreintes.
- Référentiel : SLSA v1.0, niveaux Build L2 et L3 (provenance, fabrication hébergée et isolée) ; OWASP SAMM, Implementation / Secure Build niveau 2 ; ANSSI, recommandations pour un développement sécurisé (maîtrise de la chaîne de production).

### EFC-02 — Les parcours d'écran ne bloquent rien et sont rouges 24 fois sur 50 ; les 6 dernières recettes Windows sur main sont rouges

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : ESS-01, ESS-02, ESS-04
- Consigne : Faire : registre des parcours instables, remplacement des attentes fixes par des attentes sur un état, correction des 2 parcours rouges. Rendre un sous-ensemble de parcours bloquant à chaque demande et exiger une recette Windows verte : décision du propriétaire, proposition seulement.
- Constat : Le seul essai de l'application assemblée (948 parcours) est lancé à la main, jamais avant une intégration. Son taux de réussite est de 40 %. Sur la version auditée, 2 parcours échouent. Les 7 recettes Windows lancées sur main depuis le 17/12 sont rouges.
- Preuve relevée : gh api …/workflows/parcours-ecran.yml/runs?per_page=50 : 20 verts, 24 rouges, 6 annulés ; sur main, 2 verts sur 4. Passage 50353799076 sur e1751fd : 946 verts, 2 rouges (mandat-b3-notes.spec.ts:70, « locator.check: Timeout 30000ms » ; tl3-filtres-complets.spec.ts:390, « Liste … element(s) not found »), 19 ignorés. Recette Windows sur main : 7 passages, 7 rouges ; le dernier (50317638185) donne 1 rouge et 71 ignorés sur l'application installée, plus 1 rouge de durée (15,9 s pour un seuil de 2 s). 96 attentes fixes waitForTimeout dans 53 fichiers e2e.
- Correction proposée par l'expert : 1) Ajouter à verifications.yml un sous-ensemble court de parcours (fumée, 10 minutes au plus) sur chaque PR. 2) Tenir un registre des parcours instables : marquer test.fixme avec un ticket, viser 0 rouge au hasard sur 5 passages de suite. 3) Remplacer les waitForTimeout par des attentes sur un état (expect.poll, toBeVisible). 4) Exiger dans version-remise.mjs une recette Windows verte, et non seulement l'afficher.
- Référentiel : OWASP SAMM, Verification / Requirements-driven Testing niveau 2 ; ISO/IEC 25010, fiabilité ; pratique « tests instables en quarantaine ».

### EFC-03 — main non protégée : une PR verte (#131) a cassé main, et un robot tiers (Devin) a pu écrire dans le dépôt

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : FAB-04, ESS-05
- Consigne : La règle sur `main` (protection, statuts exigés, file de fusion) est un geste du propriétaire dans les réglages : ne pas le faire. Tu peux ajouter le déclencheur `merge_group` aux flux et la liste exacte des statuts à exiger dans la proposition.
- Constat : La PR #131 était verte sur toutes ses vérifications. Une fois fusionnée, main est devenu rouge à la vérification des types. Aucune protection ni file de fusion n'oblige à revérifier une PR sur la dernière version de main.
- Preuve relevée : Commit 328be5a (tête de la PR #131) : 8 vérifications vertes (gh api …/commits/…/check-runs). Fusion 5c3922b du 18/12 à 00:08 : passage 50189581511 rouge, « error TS6133: 'ouvrirProjet' is declared but its value is never read » dans tests/e2e/b2-menu-projet-reunion.spec.ts:16. gh api …/branches/main : {"protected":false}. Sur 28 passages de main, 2 sont rouges.
- Correction proposée par l'expert : Dans Settings > Rules, créer une règle sur main : PR obligatoire, statuts exigés (« contrôles et tests unitaires », les 4 parts Vitest, CodeQL, gitleaks), « Require branches to be up to date » ou file de fusion (merge queue), interdiction des poussées forcées. Ajouter « merge_group » aux déclencheurs de verifications.yml et securite.yml.
- Référentiel : SLSA v1.0, Source track (revue et contrôles avant intégration) ; OWASP SAMM, Implementation / Secure Build niveau 1.

### EFC-04 — Lecteur .mpp, passerelle ODB et droits Windows presque jamais essayés par le contrôle bloquant ; un essai sort à vide

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : ESS-01 (prolongé)
- Constat : Sous Linux, le contrôle bloquant ignore presque tous les essais du lecteur .mpp, de la passerelle ODB et des droits Windows. Le lecteur .mpp est pourtant livré dans l'installateur. Un essai d'inspection du paquet .mpp sort sans rien vérifier quand le composant manque.
- Preuve relevée : Passage 50350255448 (main, e1751fd) : imp-mpp-lecteur 10 ignorés sur 12, imp-mpp-import 6 sur 6, imp-mpp-empreintes 1 sur 1, imports-odb 24 sur 24, workspace-acl 5 sur 5, acl-ntfs 17 sur 81, d234-changement-dossier-windows 8 sur 8. verifications.yml:78-79 et 112-115 n'exigent que ONE, ONE_WASM et LIBREOFFICE ; PROJECT_OS_REQUIRE_MPP et PROJECT_OS_REQUIRE_JAVA n'y figurent pas. tests/unit/check-package-extra-resources.test.ts:284 : « if (!existsSync(preparedMpp)) return; ». docs/STATUS.md : « .mpp … jamais essayé sous Windows ».
- Correction proposée par l'expert : 1) Préparer le lecteur .mpp dans scripts/ci/preparer-linux.sh (le JDK 21 du runner suffit) et ajouter PROJECT_OS_REQUIRE_MPP=1 dans verifications.yml. 2) Remplacer les « return » silencieux par ctx.skip(motif) ou it.skipIf. 3) Publier dans le journal un tableau des essais ignorés par composant, avec un plafond qui échoue s'il augmente.
- Référentiel : OWASP SAMM, Verification / Requirements-driven Testing ; ISTQB, couverture des exigences.

### EFC-05 — Alertes Dependabot et signalement privé des failles éteints ; Electron 44.13.3 non monté

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : FAB-03, FAB-07, ESS-06
- Consigne : Faire seulement : monter Electron sur la dernière correction de la ligne 44 (en phase avec scripts/prepare-sources-tierces.mjs et resources/LOGICIELS-LIBRES.txt, règle OPS-N03) et ajouter SECURITY.md. Activer les alertes et le signalement privé : geste du propriétaire. Passage programmé de l'audit npm : écart à D-365, proposition.
- Constat : npm audit n'est lancé qu'à chaque PR ou fusion. Les alertes Dependabot et le signalement privé des failles sont éteints. Aucun passage programmé n'existe (choix D-365). Electron 44.13.3, publié le 18/12, n'est pas monté.
- Preuve relevée : gh api …/dependabot/alerts → 403 « Dependabot alerts are disabled for this repository ». gh api …/private-vulnerability-reporting → {"enabled":false}. npm view electron dist-tags : 44-x-y = 44.13.3 (18/12 à 07:54), latest = 45.8.2 ; node_modules/electron/package.json : 44.13.2. Dernière vérification Dependabot : 17/12 à 12:51, avant cette sortie. npm audit complet : 11 modérées, toutes dans les outils de construction et inscrites dans VULNERABILITES_EXCEPTIONS.md.
- Correction proposée par l'expert : 1) Activer « Dependabot alerts », « Dependabot security updates » et « Private vulnerability reporting » (Settings > Code security), et ajouter SECURITY.md. 2) Ajouter un déclencheur schedule hebdomadaire au seul travail check-audit (2 minutes, gratuit), à soumettre au propriétaire en écart à D-365. 3) Monter Electron 44.13.3 maintenant ; planifier Electron 46 avant le 2 mars 2027.
- Référentiel : OWASP SAMM, Operations / Environment Management (gestion des correctifs) ; ANSSI, maintien en condition de sécurité ; CRA (règlement européen sur la cyber-résilience), gestion des vulnérabilités.

### EFC-10 — Les parcours d'écran tournent sur l'application non empaquetée et sans bac à sable de Chromium

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : La demande 145 (ouverte) modifie tests/e2e/app.ts : attends sa fusion ou garde un changement minimal dans ce fichier.
- Constat : Sous Linux, les 948 parcours lancent dist/main/main.js en mode développement, avec --no-sandbox. Les gardes propres au paquet (fusibles, aiguillages de développement ignorés) et le bac à sable du système n'y sont pas éprouvés.
- Preuve relevée : Sonde EFC (sondes/efc-mode-essai.spec.ts), lancée dans l'application réelle : app.isPackaged=false, argv=["--no-sandbox", ".../dist/main/main.js"], Electron 44.13.2, Node 24.24.0. tests/e2e/app.ts:214 : « if (process.platform === 'linux') args.unshift('--no-sandbox') », alors que scripts/ci/preparer-linux.sh règle AppArmor justement pour le bac à sable. Seuls les parcours FIN-B2 (helpers/fin-b2-lancement.ts) s'en passent.
- Correction proposée par l'expert : 1) Lancer les parcours sans --no-sandbox quand le processus n'est pas root (process.getuid() !== 0), ce qui est le cas sur les runners GitHub. 2) Ajouter au flux « Parcours d'écran » une part qui joue un échantillon sur le paquet Linux (npm run dist:linux, PROJECT_OS_E2E_EXECUTABLE).
- Référentiel : OWASP SAMM, Verification / Security Testing ; documentation Electron, « Process Sandboxing ».

### EFC-11 — L'Aide promet une étiquette v0.9.N par version remise ; aucune des 6 versions remises n'en a

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Six versions ont été remises (0.4.0 à 0.9.0), mais aucune n'a d'étiquette git. L'Aide affirme pourtant que « chaque version remise porte l'étiquette v0.9.N dans GitHub ».
- Preuve relevée : scripts/distributed-versions.mjs : ['0.4.0', …, '0.9.0']. gh api …/tags : seulement sources-tierces-c536e71aae68 et sources-tierces-a1b6b3301f0b ; git tag local vide. Capture 01-aide-version-construction.png : « Chaque version remise porte l'étiquette « v0.9.N » dans GitHub ».
- Correction proposée par l'expert : Retrouver dans l'historique le commit de chaque remise passée (date d'envoi, numéro de version dans package.json) et poser une étiquette annotée v0.4.0 à v0.9.0, avec la mention « reconstituée ». Sinon, corriger le texte de l'Aide pour dire « à partir de 0.9.1 ».
- Référentiel : OWASP SAMM, Implementation / Secure Deployment (traçabilité des versions) ; ISO/IEC 27001:2022, mesure 8.32 (gestion des changements).

### EFC-14 — Aucune mesure de couverture des essais, et Playwright n'interdit pas un test.only oublié

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Aucun outil ne mesure la part du code exercée par les essais. Les mesures de qualité n'ont aucun seuil qui échoue. Playwright n'interdit pas test.only : un oubli réduirait la campagne sans alerte.
- Preuve relevée : Aucun paquet @vitest/coverage-* dans node_modules/@vitest ; aucune occurrence de « coverage » dans vitest.config.mts, config-essais.mts ou les workflows. docs/STATUS.md : « Aucun budget n'échoue ». playwright.config.ts : pas de forbidOnly. Recette Windows 50317638185 : essai de durée rouge, 15 902 ms pour un repère de 2 s.
- Correction proposée par l'expert : 1) Ajouter @vitest/coverage-v8 (licence MIT), publier le taux par dossier, sans seuil bloquant au début, puis fixer un plancher par dossier. 2) Mettre forbidOnly: !!process.env.CI dans playwright.config.ts. 3) Faire des mesures de durée de simples relevés hors CI, ou multiplier leurs seuils par le profil lent.
- Référentiel : OWASP SAMM, Verification / Requirements-driven Testing niveau 2 ; ISO/IEC 25010, testabilité.

### EFC-15 — Images de recette non figées, Node des essais différent de celui du produit, CodeQL sans requêtes étendues

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Deux tâches de recette utilisent « ubuntu-latest ». Les essais du moteur tournent sous Node 24.21.0, alors que le produit embarque Node 24.24.0. CodeQL n'utilise que les requêtes par défaut.
- Preuve relevée : recette-windows.yml:65 et 168 : runs-on: ubuntu-latest. verifications.yml : NODE_VERSION '24.21.0' ; les flux qualification-*-windows.yml utilisent '24.19.0'. Sonde EFC : process.versions.node = 24.24.0 dans Electron 44.13.2. securite.yml : codeql-action/init sans « queries: security-extended ».
- Correction proposée par l'expert : Figer ubuntu-24.04 partout. Aligner NODE_VERSION sur la version de Node d'Electron et le vérifier par un essai qui lit node_modules/electron. Ajouter « queries: security-extended » à CodeQL.
- Référentiel : SLSA, environnement de fabrication défini ; OWASP SAMM, Verification / Security Testing.

### FSE-08 — La recette Windows 11 ne joue aucun incident (restauration, arrêt forcé, disque plein, réseau, OneDrive, antivirus)

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau (voisin d'ESS-01)
- Constat : La recette manuelle sur Windows 11 couvre l'installation, la mise à jour et la désinstallation. Elle ne teste ni la restauration sur un poste neuf, ni l'arrêt brutal, ni le disque plein, ni le partage réseau, ni OneDrive, ni l'antivirus. La sauvegarde planifiée est marquée « Windows non vérifié ».
- Preuve relevée : docs/exploitation/RECETTE_WINDOWS_11 ; guide de sauvegarde, ligne 12. Les essais de cet audit ont tourné sous Linux : le comportement NTFS, SMB, DPAPI et antivirus n'est prouvé nulle part.
- Correction proposée par l'expert : Ajouter à la recette : restauration sur poste neuf, arrêt forcé dans le gestionnaire des tâches, clé USB pleine, dossier en lecture seule, partage réseau coupé, dossier OneDrive, analyse antivirus en cours, sauvegarde planifiée sur 24 h. Consigner les résultats à chaque version.
- Référentiel : ISO/IEC 25010 — maturité ; ITIL — validation et test des services

### RCD-08 — La montée de version n'est essayée que sur un petit espace fabriqué, jamais sur un espace réel de 0.9.0

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Note de la contre-vérification : « Le retour arrière n'est pas outillé » est faux (RETOUR_ARRIERE_STUDIO.md, sm34-retour-arriere.test.ts). Reste seulement le manque d'un espace réel de la version livrée.
- Constat : Le seul essai de mise à jour d'un espace ancien part d'un espace fabriqué « avant Studio », sans document ni pièce jointe. Aucun espace réel de la version 0.9.0 livrée n'est rejoué. Après mise à jour, revenir à 0.9.0 est refusé et seule la copie interne permet un retour.
- Preuve relevée : tests/fixtures/espace-reference/construire.ts:1-9 (« petit… aucun document, aucune pièce jointe », fabriqué avec le code actuel) ; tests/integration/sm21-mise-a-jour.test.ts (4 essais, réussis) ; aucune étiquette de version dans le dépôt (git tag vide), docs/guide/NOUVEAUTES.md:248 (0.9.0 remise) ; src/backend/db/migrations.ts:38-45 (refus WORKSPACE_TOO_NEW) ; 155 migrations dans 32 modules.
- Correction proposée par l'expert : Garder, à chaque remise d'installateur, un espace d'essai réaliste créé par cette version (tests/fixtures/espaces-livres/0.9.0.zip, rempli par acc-donnees-realistes). Ajouter un essai qui l'ouvre avec la version courante et compare toutes les lignes. Documenter dans l'Aide le retour arrière : restaurer « avant-migration-… » avec la version précédente.
- Référentiel : ISO/IEC 25010 fiabilité (récupérabilité), maintenabilité (testabilité)
