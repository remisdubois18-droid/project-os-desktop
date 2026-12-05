> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination ; repères [V] vérifié, [H] hypothèse, [P] proposition. *(Orchestrateur, D-282.)*

# Bilan de reprise : ODB et ODB-PACK (import des bases LibreOffice `.odb`)

J'ai tout lu dans `origin/main` (`c08da9a7e`) avec `git show origin/main:…`. L'arbre `/home/user/wt-i72` est sur `integ-d274c` (`dc9159bc3`), quelques commits en avance sur `origin/main`. Les chemins ci-dessous partent de `/home/user/wt-i72`.

Aucun fichier du dépôt n'a été modifié, rien n'a été poussé, vitest et la construction n'ont pas été lancés. J'ai seulement fait des essais sans effet :
- un appel `curl -I` vers les miroirs Debian ;
- deux témoins Bubblewrap ;
- des lectures `gh api` ;
- le téléchargement d'un paquet `.deb` pour lire sa licence, déposé dans `/tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/debs/`.

Repères : **[V]** vérifié, **[H]** hypothèse, **[P]** proposition.

## 1. Objectif d'origine

Permettre d'importer une table d'une base LibreOffice Base (`.odb`, HSQLDB ou Firebird embarqués) dans un projet (UC-06), avec aperçu, pertes signalées, transaction et annulation. Cela passe par LibreOffice installé séparément sur un poste Debian 13, toujours confiné par Bubblewrap, sans aucun repli non confiné. ODB-PACK devait livrer dans le paquet seulement notre passerelle Python, son manifeste et deux petites bases témoins, avec une inspection stricte, et aucun logiciel tiers.

## 2. Ce qui est réellement sur `origin/main`

**Code du lecteur [V]**
- `src/backend/modules/imports/odb.ts` (328 lignes) : contrôle préalable ZIP/XML (macros, liens externes, chiffrement, réglages non qualifiés), détection de Debian 13 par `/etc/os-release`, Bubblewrap exigé en version `0.12.0` exacte, contrôle des versions Python 3.13 et Java 21, empreinte du logiciel installé calculée avant et après chaque lecture, deux témoins relus avant « disponible ».
- Autres fichiers : `src/core/imports/odb.ts` (64 lignes), `src/backend/util/odb-isolation.ts` (381 lignes, 203 montages), `scripts/odb/project_os_odb.py` (17 955 octets), `resources/odb/{component.json, probes/hsqldb.odb, probes/firebird.odb}`.

**Branchement [V]**
- `imports.odbStatus` dans `imports/index.ts`, lecture dans `imports/service.ts` (l. 355-402).
- L'aperçu et l'exécution relisent chacun la base.
- Écran : `ImportWizard.tsx` l. 100 et 276-278. L'état du lecteur est demandé à chaque ouverture de l'écran, et le bouton « Réessayer le lecteur ODB » est affiché à tout le monde, Windows compris.
- Les corrections AUD-4 et V2-8 (codes techniques hors du message affiché) sont intégrées.

**Essais [V]**
- `tests/unit/imports-odb.test.ts`, `odb-isolation.test.ts`, `package-odb.test.ts` et `aud-4-odb-message.test.ts` tournent sans LibreOffice.
- `tests/integration/imports-odb.test.ts` (25 cas, marque `formats:odb:import` l. 242) et `tests/e2e/imports-odb.spec.ts` (×2) s'ignorent sans `PROJECT_OS_ODB_TEST_RUNTIME`. Ils sont ignorés dans toutes les vérifications depuis octobre (STATUS UC-06 : « rien n'est prouvé pour lui »).

**Matrice [V]**
- `src/core/imports/formats.ts` déclare ODB `covered`, fidélité 2, « Linux Debian 13 amd64 uniquement » ; `MATRICE.md` affiche « partiel F2 ».
- La décision **D-267 réponse 4** (« Oui, comme pour Access ») est appliquée dans `tests/unit/formats-matrix.test.ts` (l. 86-100, 225-244), par COORD-CORRECTIFS-D267 (`152ee11c`, clos).
- Sans lecteur préparé, la case est « non éprouvée sur ce poste ». `PROJECT_OS_REQUIRE_ODB=1` ou `FORMATS_PROOF_STRICT=1` la rendent de nouveau exigée.
- Depuis D-268, les vérifications complètes consignées donnent vitest à 0 échec.

**Paquet (ODB-PACK) [V]**
- `electron-builder.yml` (l. 64-73) place les 4 ressources dans les ressources communes, donc **aussi dans l'installateur Windows**, où elles restent inertes.
- `scripts/check-package.mjs` (`inspectOdbComponent`, l. 139 et 312-345) et `scripts/check-licenses.mjs` (l. 39) les inspectent. Les installateurs construits depuis passent ce contrôle.
- Rien ne reste à faire dans les 7 fichiers attribués à ODB-PACK.

**Branches non intégrées [V]**
- Seule `origin/reprise/2026-10-14-odb-nonregression` concerne ODB. Son commit propre `f0567502d` sépare les polices des essais de données et des essais de bureau dans `runtime.ts` et `e2e-installation.ts`. Il n'est pas intégré : PR #12 encore ouverte en brouillon, issue #7 ouverte.
- Les deux fichiers sont identiques à `origin/main` sur sa base : la modification s'appliquerait sans conflit.
- Les preuves d'octobre (`QUALIFICATION_COMPOSEE.json`, `odb-product-final-real-v3-1`…) n'existent dans **aucune** branche du dépôt.

**Documents en retard [V]**
- Q10 (`QUESTIONS_PROPRIETAIRE_STUDIO.md`) et le point (a).5 de `DECISIONS_OUVERTES_PROPRIETAIRE.md` sont encore présentés comme ouverts, alors que D-267 (4) les a tranchés.
- `COMPOSANTS_FACULTATIFS.md` (l. 63-65, 77-78) dit encore « échec de formats-matrix » et range ODB dans les cas « par plate-forme ».
- La note du registre (« proposition A/B avant code ») est dépassée : l'accord A/B a été donné le 13 octobre.

## 3. Ce qui reste réellement

1. **Aucune preuve réelle reproductible** (UC-06). La seule exécution réelle date du 13 octobre, dans un environnement disparu (`cache/odb-prototype/product-runtime`, non reproductible). Il n'y a ni script de préparation, ni liste de paquets figée, ni dates d'instantané Debian.
   - Constaté le 5 décembre [V] : `deb.debian.org`, `snapshot.debian.org` et `security.debian.org` répondent toujours CONNECT 403 ; l'hôte est Ubuntu 24.04.5 avec `bwrap` 0.9.0.
   - Il faut une machine Debian 13 amd64 ou un accès réseau ouvert. Travail : un script d'environ 200 lignes, un fichier de versions figées, un rapport. Aucun code produit attendu. Risque moyen.
2. **Essai Electron inutilisable hors de l'environnement d'octobre [V]**. `tests/fixtures/imports/odb/e2e-installation.ts` l. 52 monte `/workspace` sans condition.
   - Bwrap refuse une source absente (« Can't find source path », essayé ici) ; `/workspace` n'existe pas dans cette session et probablement pas chez le propriétaire.
   - Correction d'environ 10 lignes, à faire avant toute preuve.
3. **Installation réelle sur un poste de bureau jamais essayée** (« non revendiquée » dans la matrice). Le produit monte tout `/usr/share/fonts` et calcule l'empreinte de l'ensemble deux fois par lecture.
   - La branche #7 a mesuré 833 Mo de polices pour le profil bureau. Les bornes sont de 2 Gio et 30 000 fichiers.
   - [H] Sur un bureau Debian bien garni en polices, risque de refus « ENGINE_INCOMPLETE » ou de lenteur à chaque ouverture de l'écran d'import, avec 2 lancements de LibreOffice pour l'état puis 4 par lecture. Seul un vrai poste Debian 13 peut le dire.
4. **Polices (#7)** : la modification candidate, uniquement côté essais, n'est ni intégrée ni mesurée de bout en bout. Elle n'a de sens qu'avec le point 1.
5. **Windows** : le produit répond « non pris en charge » (voulu). Mais l'écran montre à toute personne sous Windows une phrase technique (« profil Linux Debian 13 amd64 qualifié ») et un bouton inutile, sans dire quoi faire.
   - Rappel [V] : `.ods` n'est pas lu directement (`service.ts` l. 394). La conduite doit donc renvoyer vers XLSX ou CSV.
   - Petite tranche, environ 20 lignes de produit et 60 lignes d'essais.
6. **Bubblewrap figé à `0.12.0` exacte**. [H] Une mise à jour de sécurité Debian vers une autre version rendrait ODB indisponible : l'échec est sans danger, mais silencieux pour la personne. La version 0.12.0 pour Debian 13 n'est connue que par une source web non vérifiée sur l'archive (`ODB.md`).
7. **Documents en retard** (§ 2) : uniquement de la documentation.

**Ce qui exige la machine du propriétaire**
- Debian 13 réel : le point 3, et le point 1 s'il retient la voie (b) ci-dessous.
- Windows réel : rien pour ODB, sauf s'il veut un lecteur Windows. Il suffirait d'ajouter à la recette humaine 12B la vérification de la conduite affichée.

**Voie cloud, élément vérifié** : l'imbrication des espaces de noms (bwrap dans bwrap, avec `--disable-userns --cap-drop ALL`) **réussit sous un compte non privilégié (uid 65534)** et échoue en root (montage de `/proc` refusé). Une racine Debian 13 complète dans la session est donc plausible [H].

## 4. Décisions du propriétaire

**Déjà tranché, ne pas redemander [V]** : options A/B d'`ODB.md` et Q10, volet règle. D-267 (4) a retenu B (preuve écartée comme pour Access), appliqué dans le code. Il ne reste que le volet « produire la preuve » (option C de `ODB.md`, Q10 (b)).

**P1 — Prouver l'import `.odb` avant la diffusion ?**
Exemple : Sophie, sous Debian 13, importe « suivi-alpha.odb ». Rien dans le dépôt ne prouve que cela marche encore ; la dernière preuve date du 13 octobre, dans un environnement disparu.
- **(a) Recommandé** : prouver une fois dans une session cloud en autorisant une seule adresse, `snapshot.debian.org`, pour fabriquer un Debian 13 figé à une date. Raison : rien à fournir de votre part, refaisable à l'identique, pas de minutes GitHub ; l'imbrication nécessaire fonctionne (vérifié). Limite : ce n'est pas un vrai bureau, et le noyau n'est pas celui de Debian.
- (b) Prouver sur votre poste ou une machine virtuelle Debian 13 : plus fidèle (vraies polices, point 3), mais environ 1 à 2 h de votre temps [H].
- (c) Ne pas prouver : la case passe « non éprouvée » dans la matrice et à l'écran.

**P2 — Un lecteur `.odb` sous Windows ?**
Exemple : Sophie, sur son PC Windows de la structure, choisit « suivi-alpha.odb ».
- **(a) Recommandé** : non. L'écran lui dit d'ouvrir la base dans LibreOffice Base, de copier la table dans Calc, de l'enregistrer en XLSX ou CSV, puis de l'importer. Raison : coût faible, aucune nouvelle surface de sécurité, même conduite que pour `.mpp` et `.ods`.
- (b) Étudier un lecteur sans LibreOffice, en WebAssembly comme OneNote : il faudrait lire nous-mêmes les données internes HSQLDB 1.8 et la sauvegarde Firebird `.fbk`. Coût et risque de fidélité élevés. Aucune bibliothèque permissive identifiée [H] ; Firebird est sous IPL/IDPL (pas GPL), licences à vérifier.
- (c) Étudier LibreOffice sous Windows avec un confinement Windows (AppContainer) : gros chantier de sécurité et recettes Windows facturables.

**Ce que la coordination peut trancher seule, au plus prudent**
- Mettre les documents à jour (Q10 tranché).
- Garder Bubblewrap `0.12.0` exacte tant qu'une preuve ne montre pas autre chose.
- Afficher la conduite à l'écran de P2 (a), par analogie avec FIN-D 3 pour `.mpp`.
- Laisser les ressources ODB dans le paquet Windows jusqu'à la prochaine recette Windows.
- Choisir les dates d'instantané et la liste des paquets.
- Rattacher la modification des polices (#7) à la tranche de preuve, puis fermer la PR #12.
- Écrire dans la matrice « dernière preuve réelle : 13 octobre 2026 ».

## 5. Tranches proposées [P]

**T-A — Documents (niveau 2, aucune dépendance)**
- Fichiers : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (Q10 seulement), `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` ((a).5 et la ligne Debian de (d)), `docs/formats/COMPOSANTS_FACULTATIFS.md` (l. 58-80 et section ODB), `docs/chantiers/CORR-ODB.md`, `docs/chantiers/CORR-ODB-PACK.md`, `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (l. 82-83, 482, 484).
- Vérifications : `npm run lint:overlaps`, `controle-chevauchements*`. Environ 50 lignes.

**T-B — Conduite hors Debian 13 (niveau 2, aucune dépendance)**
- Fichiers : `src/backend/modules/imports/odb.ts` (les deux messages `PLATFORM_UNSUPPORTED` seulement), `src/renderer/features/imports/ImportWizard.tsx` (l. 276-278 : pas de « Réessayer » si `state === 'unsupported'`), `tests/unit/imports-odb.test.ts`, nouveau `tests/e2e/imports-odb-conduite.spec.ts`, `docs/formats/ODB.md` (paragraphe « Disponibilité »), et éventuellement `src/core/imports/formats.ts` (ligne `limits` d'ODB) avec `docs/formats/MATRICE.md` régénéré.
- Ne pas toucher au texte `partial`, que `tests/e2e/formats.spec.ts` l. 145 vérifie mot pour mot.
- Rouges d'abord : le message doit contenir « XLSX ou CSV » ; pas de bouton sur une plate-forme non prise en charge ; choisir `resources/odb/probes/hsqldb.odb` est refusé avec la conduite, sans aucune écriture (`projects.list` vide).
- Mutations : retirer la conduite, rendre le bouton.

**T-C — Préparer les essais réels, sans machine Debian (niveau 1, aucune dépendance)**
- Fichiers : `tests/fixtures/imports/odb/e2e-installation.ts` (monter le dépôt courant et seulement les dossiers existants à la place de `/workspace` ; profil de polices « bureau »), `tests/fixtures/imports/odb/runtime.ts` (reprise de `f0567502d`), nouveau `tests/unit/odb-fixtures.test.ts` (portage vitest de `tests/odb-fonts/profile.node.mjs` sur une arborescence fictive).
- Rouges d'abord : le lanceur ne doit pas contenir `/workspace` absent ; le profil bureau doit choisir `/usr/share/fonts`.
- Vérifications : typecheck des deux projets, les essais unitaires ODB.

**T-D — Preuve réelle Debian 13 (niveau 3, Fable : qualification du confinement)**
- Dépend de P1 et de T-C.
- Fichiers : `scripts/odb/prepare-test-runtime.sh` (ou `debian13-rootfs.sh` avec mmdebstrap, licence Expat vérifiée sur le paquet 1.4.3-6, outil d'essai jamais livré), `scripts/odb/test-runtime.lock.json` (dates d'instantané `debian` et `debian-security`, paquets, versions, SHA-256), `docs/revue/VERIFICATION_ODB_DEBIAN13_<date>.md`, sections ODB de `ODB.md` et `COMPOSANTS_FACULTATIFS.md`, `formats.ts` (ligne `limits`) avec `MATRICE.md`, `CORR-ODB.md`.
- Rouge d'abord : `PROJECT_OS_REQUIRE_ODB=1 npx vitest run tests/unit/formats-matrix.test.ts` doit dire « manquante ».
- Puis, avec `PROJECT_OS_ODB_TEST_RUNTIME` posé : intégration 25/25, matrice en `FORMATS_PROOF_STRICT=1`, e2e `imports-odb.spec.ts` ×2 joués deux fois.
- En voie (b) seulement : `status(true)` sur l'installation native, avec durée et bornes 2 Gio / 30 000 mesurées.
- Aucun refus de sécurité ne doit être affaibli ; chaque rouge est gardé.

**T-E — Conditionnelle (niveau 3)**
Seulement si T-D montre un dépassement des bornes ou une autre version de Bubblewrap : ajustement dans `odb.ts` et `odb-isolation.ts`, avec nouvelle relecture de sécurité. À ne pas lancer maintenant.

## 6. Clôture

- **ODB-PACK** : peut être clos **dès T-A**. Rien ne reste ; sa fonction `TECH.odb-pack` reste intégrée sous COORD.
- **ODB (CORR-ODB)**, avec la ligne parallèle `preuve-odb` du 16 octobre : à **fusionner en un seul chantier** et à clore après T-A, T-B, T-C et T-D (P1 (a) ou (b)), ou après T-A et T-B si P1 (c). La PR #12 et l'issue #7 se ferment avec T-D.
- Un lecteur Windows (P2 (b) ou (c)) serait un **chantier nouveau**, pas un reste de ceux-ci.
- L'état visé reste « partiel F2 » : même avec T-D, l'installation native n'est revendiquée qu'en voie (b).
