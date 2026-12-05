# ODB-FINALISATION — Import des bases LibreOffice (.odb) : documents à jour, conduite hors Debian 13, essais réels préparés

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes de ODB
  (`CORR-ODB.md`) et ODB-PACK (`CORR-ODB-PACK.md`), d'après leur bilan de reprise (lecture seule, niveau 1) ; passage CH-308.
  ODB-PACK : clos le 2026-12-05 (D-282), rien ne reste dans ses fichiers ; sa fiche est mise à jour par la tranche 1. La preuve réelle
  sur Debian 13 (tranche « T-D ») a été ajoutée le 2026-12-05 après la réponse du propriétaire à P1 (D-284) : voir sa section. *(Orchestrateur, moment A, D-282 ; mis à jour D-284.)*
- Relecture indépendante du moment A (niveau 1, Opus 5.5) : prête avec corrections ; neuf corrections reprises (C1 état d'ODB-PACK ;
  C2 volet preuve jamais dit « répondu », P1 et P2 inscrits comme questions ouvertes ; C3 conduite comparée au refus des `.ods` ;
  C4 ligne `limits` obligatoire et outil nommé ; C5 journal par tranche ; C6 essais (message de la l. 231 laissé à l'e2e, e2e ignoré
  avec motif sur un hôte Debian 13) ; C7 lignes de `COMPOSANTS_FACULTATIFS.md` ; C8 portage et reprise bornés, fonction pure pour
  le lanceur, PR #12 et issue #7 non fermées ; C9 `UC06.odb-tables` déplacée au registre). *(Orchestrateur, moment A, D-282.)*

## Décisions de la coordination (D-267, au plus prudent, réversibles)

- La **règle** de la preuve est tranchée par le propriétaire (D-267, réponse 4 : « Oui, comme pour Access ») : les documents qui la
  disent ouverte sont à corriger. Le **volet preuve** (produire la preuve réelle avant la diffusion : Q10 (b), option C d'`ODB.md`)
  **reste ouvert** : c'est **P1** ; le lecteur `.odb` sous Windows est **P2** (bilan `docs/chantiers/bilans-2026-12-05/ODB.md`, § 4).
  Ne jamais écrire « répondu » pour le volet preuve : P1 et P2 sont inscrits comme questions ouvertes.
- **Pas de lecteur `.odb` sous Windows dans ce chantier** (à proposer au propriétaire, P2) ; en attendant, l'écran donne la
  **conduite** : ouvrir la base dans LibreOffice Base, copier la table dans Calc, l'enregistrer en XLSX ou CSV, puis l'importer
  (même principe que le refus des `.ods`, `src/backend/modules/imports/service.ts` l. ~393-395).
- Bubblewrap reste exigé en version `0.12.0` exacte tant qu'une preuve ne montre pas autre chose ; les ressources ODB restent dans le
  paquet Windows (inertes) jusqu'à la prochaine recette Windows ; la matrice **dira** « dernière preuve réelle : 13 octobre 2026 »
  (tranche 1, point 2).

## Tranche 1 — documents et conduite hors Debian 13 (niveau 2 : Sonnet 5.5, effort moyen)

Branche `claude/odb-fin-1`, partie de `claude/orch-sauvegarde`. **UC** : UC-06. *(Orchestrateur, moment A, D-282.)*

1. **Documents** : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (Q10 seulement, l. ~77-81 : « volet règle répondu par D-267 (4) ;
   volet preuve renvoyé à P1, ouvert ») ; `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (point (a).5, l. ~13 : « règle répondue
   (D-267 (4)) ; restent P1 (prouver avant la diffusion) et P2 (lecteur Windows), bilan ODB § 4 » ; ligne Debian de la section (d),
   l. ~64 : « machine Debian 13 seulement si P1 (b) est retenue » ; **inscrire P1 et P2 comme questions ouvertes**, avec l'exemple
   et les choix du bilan ODB § 4, recommandation en premier) ; `docs/formats/COMPOSANTS_FACULTATIFS.md` (l. ~36, ligne « Lecteur ODF
   Base », l. ~63-65 et l. ~76-78 : plus d'« échec de formats-matrix », ODB rangé comme Access) ;
   `docs/chantiers/CORR-ODB.md` et `docs/chantiers/CORR-ODB-PACK.md` (note d'état : accord A/B du 13 octobre, restes repris ici).
2. **Conduite hors Debian 13** : `src/backend/modules/imports/odb.ts` (les deux messages `PLATFORM_UNSUPPORTED` seulement : la
   conduite ci-dessus, en mots simples, avec « XLSX ou CSV » ; suggestion de la relecture : commencer par « Les bases LibreOffice
   (.odb) ne sont pas lues sur ce poste : … », le message d'état s'affichant à tout le monde à l'écran d'import) ; `src/renderer/features/imports/ImportWizard.tsx` (l. ~276-278 : pas de
   bouton « Réessayer le lecteur ODB » quand l'état est `unsupported`) ; `docs/formats/ODB.md` (paragraphe « Disponibilité ») ;
   **obligatoire** : dans les `limits` d'ODB de `src/core/imports/formats.ts` (l. ~54 ou ~58), ajouter « dernière preuve réelle :
   13 octobre 2026 » et remplacer « Windows/macOS non qualifiés. » par la conduite ; régénérer `docs/formats/MATRICE.md` par
   `npm run formats:matrice` (sinon `tests/unit/formats-matrix.test.ts` l. ~416 rougit). **Ne pas toucher** le texte `partial` que
   `tests/e2e/formats.spec.ts` l. 145 vérifie mot pour mot.
3. **Essais rouges d'abord** : `tests/unit/imports-odb.test.ts` (le message de la l. ~260 contient « XLSX ou CSV », aucun code
   technique : il se teste en injectant `platform` ; le message de la l. ~231 n'est pas atteignable par `port.runtime`, car
   `/etc/os-release` est lu en dur : **il est laissé à l'e2e**) ; nouveau `tests/e2e/imports-odb-conduite.spec.ts` (sur un poste qui
   n'est pas un Debian 13 : pas de bouton « Réessayer » ; choisir `resources/odb/probes/hsqldb.odb` est refusé avec la conduite, sans
   aucune écriture ; **ignoré avec motif sur un hôte Debian 13** (lecture de `/etc/os-release`), où l'état serait `missing` ou
   `incomplete` et le bouton présent). **Mutations** : retirer la conduite ; rendre le bouton.
4. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest des essais ODB et de la matrice (un à la fois),
   `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-odb-conduite.spec.ts
   tests/e2e/formats.spec.ts`. **Jamais** : le registre, `.github/`, `odb-isolation.ts`, la passerelle Python, les bornes de sécurité.

## Tranche 2 — essais réels préparés, sans machine Debian (niveau 1 : Opus 5.5, effort moyen)

Branche `claude/odb-fin-2`, partie de `claude/orch-sauvegarde` ; en parallèle de la tranche 1 (fichiers distincts). **UC** : UC-06.

1. `tests/fixtures/imports/odb/e2e-installation.ts` : ne plus monter `/workspace` sans condition (l. ~52 ; Bubblewrap refuse une
   source absente) : monter le dépôt courant et seulement des dossiers qui existent ; profil de polices « bureau ».
2. `tests/fixtures/imports/odb/runtime.ts` : reprendre le commit `f0567502d` de `origin/reprise/2026-10-14-odb-nonregression`
   (séparation des polices des essais de données et des essais de bureau), **seulement les morceaux des deux fixtures** (pas
   `diagnostics/`, ni `SUIVI_REPRISE_PROJECTOS.md`, ni `tests/odb-fonts/*`) ; dire au journal ce qui est repris, ligne par ligne.
   **Ne fermer ni la PR #12 ni l'issue #7** : elles attendent la preuve réelle (T-D).
3. Nouveau `tests/unit/odb-fixtures.test.ts` : portage vitest de `tests/odb-fonts/profile.node.mjs`, lu par
   `git show f0567502d:tests/odb-fonts/profile.node.mjs` (absent de la base ; son chargeur passe par `node:vm` `SourceTextModule` :
   utiliser plutôt `vi.mock`), sur une arborescence fictive. Pour le lanceur, **sortir le calcul des arguments dans une fonction pure,
   avec la racine injectée** (`prepareE2eInstallation` lit la vraie racine `/`, copie `/usr/bin/bwrap` et exige
   `PROJECT_OS_ODB_TEST_RUNTIME`) : l'essai appelle cette fonction (vitest tourne aussi sous Windows). Rouges d'abord : le lanceur
   ne contient pas un `/workspace` absent ; le profil bureau choisit `/usr/share/fonts`.
4. Vérifications : `npm run typecheck`, vitest des essais unitaires ODB. Aucun code produit ; **jamais** `src/`, le registre,
   `.github/`. La preuve réelle (tranche T-D) n'est pas faite ici.

## Fichiers attribués

- Tranche 1 : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (Q10), `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` ((a).5 et ligne Debian de
  (d)), `docs/formats/COMPOSANTS_FACULTATIFS.md`, `docs/formats/ODB.md`, `docs/formats/MATRICE.md` (régénéré), `docs/chantiers/CORR-ODB.md`,
  `docs/chantiers/CORR-ODB-PACK.md`, `src/backend/modules/imports/odb.ts` (messages `PLATFORM_UNSUPPORTED`),
  `src/renderer/features/imports/ImportWizard.tsx` (bouton du lecteur ODB), `src/core/imports/formats.ts` (ligne `limits` d'ODB),
  `tests/unit/imports-odb.test.ts`, `tests/e2e/imports-odb-conduite.spec.ts` (nouveau), ce journal **sous « ### Tranche 1 »
  seulement**.
- Tranche 2 : `tests/fixtures/imports/odb/e2e-installation.ts`, `tests/fixtures/imports/odb/runtime.ts`,
  `tests/unit/odb-fixtures.test.ts` (nouveau), ce journal **sous « ### Tranche 2 » seulement**.
- Tranche T-D (D-284, voir sa section) : `scripts/odb/preuve-debian13.sh`, `scripts/odb/debian13-versions.txt`,
  `docs/formats/ODB_PREUVE_2026-12.md` (nouveaux), `docs/formats/ODB.md` (paragraphe de preuve), `docs/formats/COMPOSANTS_FACULTATIFS.md`
  (ligne ODB), `tests/fixtures/imports/odb/runtime.ts` et `tests/fixtures/imports/odb/e2e-installation.ts` (seulement si la racine
  l'exige), ce journal **sous « ### T-D » seulement**.
- Tranche T-E (D-286, voir sa section) : `src/backend/modules/imports/odb.ts` (message et cause « version » seulement), `src/renderer/features/imports/ImportWizard.tsx`,
  `tests/unit/imports-odb.test.ts`, `tests/unit/aud-4-odb-message.test.ts`, `tests/e2e/imports-odb-conduite.spec.ts`, ce journal **sous « ### T-E » seulement**.

## Journal

### Tranche 1

**Note de livraison (2026-12-05).** UC-06. Branche `claude/odb-fin-1`.

- **Fichiers modifiés** : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (Q10), `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` ((a).5 avec P1 et P2 inscrits comme questions ouvertes, ligne Debian de (d)), `docs/formats/COMPOSANTS_FACULTATIFS.md`, `docs/formats/ODB.md`, `docs/formats/MATRICE.md` (régénéré), `docs/chantiers/CORR-ODB.md`, `docs/chantiers/CORR-ODB-PACK.md`, `src/backend/modules/imports/odb.ts` (deux messages `PLATFORM_UNSUPPORTED`, une constante), `src/renderer/features/imports/ImportWizard.tsx` (pas de bouton si l'état est `unsupported`), `src/core/imports/formats.ts` (`limits` d'ODB ; texte `partial` inchangé), `tests/unit/imports-odb.test.ts`, `tests/e2e/imports-odb-conduite.spec.ts` (nouveau).
- **Essais rouges d'abord** : le nouvel essai unitaire (win32, darwin : message commençant par « Les bases LibreOffice (.odb) ne sont pas lues sur ce poste », contenant « XLSX ou CSV », sans code technique, et refus de `read`) échouait avant le code (2 échecs), puis passe (43/43).
- **Mutations tuées** : conduite retirée (ancien texte) → e2e rouge et 2 essais unitaires rouges ; bouton rendu inconditionnel → e2e rouge (`toHaveCount(0)`).
- **Vérifications exécutées** : `npm run typecheck` OK ; `npm run lint:boundaries` conforme ; vitest `imports-odb` 43/43 ; `npm run formats:matrice` 17 réussis, 1 ignoré ; `node scripts/build.mjs` OK ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-odb-conduite.spec.ts tests/e2e/formats.spec.ts` : 2 réussis (hôte Ubuntu 24.04, donc l'e2e de conduite a tourné ; le message de `installedRuntime` est couvert par lui seul) ; contrôle statique des chevauchements : aucun, au début et à la fin.
- **Limites** : e2e de conduite ignoré avec motif sur un hôte Debian 13 ; non exécuté sous Windows ni macOS réels (couvert là par l'essai unitaire avec `platform` injectée). Le bouton est brièvement visible avant la première réponse d'état. Aucune preuve réelle ODB produite (13 octobre 2026 reste la dernière). Registre, `.github/`, `odb-isolation.ts`, passerelle Python et bornes de sécurité non touchés.
- **Choix de la session, à confirmer** : (1) le message est le même pour Windows, macOS et Linux non-Debian 13 (« sur ce poste ») ; (2) la ligne `limits` dit « Dernière preuve réelle : 13 octobre 2026 » et la conduite, en remplacement de « Windows/macOS non qualifiés » ; (3) `COMPOSANTS_FACULTATIFS.md` : ODB rangé comme Access (« non éprouvée sur ce poste », `PROJECT_OS_REQUIRE_ODB=1` l'exige), d'après le code et `formats-matrix.test.ts` actuels.
- **Questions ouvertes du propriétaire** : **P1** (prouver l'import `.odb` avant la diffusion : (a) session cloud avec `snapshot.debian.org`, recommandé ; (b) poste Debian 13 ; (c) ne pas prouver) et **P2** (lecteur `.odb` sous Windows : (a) non, conduite affichée, recommandé ; (b) lecteur WebAssembly ; (c) confinement Windows). Le volet preuve n'est pas répondu.

### Tranche 2

Note de livraison (2026-12-05, branche `claude/odb-fin-2`, niveau 1). **UC** : UC-06 (préparation des essais réels seulement ;
UC-06 n'est pas clos par cette tranche). Aucun fichier de `src/`, du registre ni de `.github/` modifié ; aucune exécution GitHub Actions ;
PR #12 et issue #7 non touchées.

**Fichiers modifiés**
- `tests/fixtures/imports/odb/e2e-installation.ts` : nouvelle fonction pure `installationLauncherArguments({ hostRoot, repository,
  mirror, mirrored })` qui calcule les arguments Bubblewrap du lanceur à partir de la racine injectée (`/` en vrai) ; plus de
  `--bind /workspace /workspace` sans condition : le dépôt courant (`resolve('.')`) est monté en écriture, en dernier ; `/tmp` et `/dev`
  ne sont montés que s'ils existent ; un dépôt absent est refusé par un message clair. `prepareE2eInstallation` construit le miroir
  comme avant puis appelle cette fonction ; elle demande le profil de polices `desktop`.
- `tests/fixtures/imports/odb/runtime.ts` : profils de polices `data` (défaut) et `desktop` (repris de `f0567502d`, voir ci-dessous).
- `tests/unit/odb-fixtures.test.ts` (nouveau) : 32 essais.

**Repris de `f0567502d` (branche `origin/reprise/2026-10-14-odb-nonregression`), ligne par ligne** — les deux fixtures sur `HEAD`
étaient exactement la base de ce commit (blobs `0cf40834` et `663d03cf`), la reprise s'applique donc sans adaptation :
- `runtime.ts` : commentaire « Data-only checks keep the prepared fonts… » (3 lignes) ; `export type OdbTestFontProfile = 'data' | 'desktop';` ;
  signature `runtimeForTest(configuration, fontProfile: OdbTestFontProfile = 'data')` ; contrôle `if (fontProfile !== 'data' &&
  fontProfile !== 'desktop') throw new Error('Unsupported ODB fixture font profile');` placé avant tout accès disque ; branche
  `else if (slot.slot === 'fonts' && fontProfile === 'desktop') source = slot.target;`. Le fichier est identique à celui de `f0567502d`.
- `e2e-installation.ts` : commentaire « Preserve the host's visual font coverage only for desktop recipes… » et appel
  `runtimeForTest(join(root, 'configuration'), 'desktop')`. Le reste de ce fichier (fonction pure, montages) est de cette tranche.
- **Non repris** : `diagnostics/reprise-2026-10-14-odb/*`, `SUIVI_REPRISE_PROJECTOS.md`, `tests/odb-fonts/*` (le chargeur
  `fixture-loader.mjs` par `node:vm` `SourceTextModule` est remplacé par `vi.mock` ; `profile.node.mjs` est porté, pas copié ;
  `fontconfig-witness.mjs`, qui lance le vrai Fontconfig, n'est pas porté).

**Portage de `profile.node.mjs`** (lu par `git show f0567502d:tests/odb-fonts/profile.node.mjs`) : ses 28 essais sont portés un pour un
(dont les 8 profils invalides et les 2 cas « Bubblewrap intérieur absent ») ; différences : `node:fs` est enveloppé par `vi.mock` et
redirige `/usr/share/fonts` et `/etc/fonts` vers une arborescence fictive (l'original lisait les vrais dossiers de l'hôte), si bien que
les essais tournent aussi sous Windows ; le mode `0o400` n'est vérifié que hors Windows ; l'essai du lien symbolique crée une jonction
(type `junction`, sans effet hors Windows). Ajouts de la tranche : le profil bureau demande bien `realpathSync('/usr/share/fonts')`, et
4 essais du lanceur (pas de `/workspace` absent, dépôt monté en écriture après les montages en lecture seule, `/workspace` présent
monté en lecture seule, `/tmp` et `/dev` absents non montés, dépôt absent refusé).

**Commandes et résultats** (ce conteneur Linux, qui n'est pas un Debian 13 ; aucun `PROJECT_OS_ODB_TEST_RUNTIME`)
- `node scripts/controle/check-overlaps.mjs --statique --chantier ODB-FINALISATION` au début et à la fin : « aucun chevauchement
  trouvé » (une information : CH-137, responsabilité de la coordination sur `src/backend/modules/imports/**`, fichier de la tranche 1).
- Rouge d'abord : `npx vitest run tests/unit/odb-fixtures.test.ts` sur les fixtures d'origine → 17 échecs, 15 réussites (les 15 sont
  les comportements conservés : défaut `data`, préparé absent, repli sur l'hôte, octets de Firebird…). Après les fixtures : 32/32.
- Mutations : remettre `--bind /workspace /workspace` → 2 échecs ; retirer la branche `desktop` de `runtime.ts` → 3 échecs ; rétabli.
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : conformes.
- Vitest, un fichier à la fois : `tests/unit/imports-odb.test.ts` 41/41 ; `tests/unit/odb-isolation.test.ts` 53/53 ;
  `tests/unit/package-odb.test.ts` 33/33 ; `tests/unit/aud-4-odb-message.test.ts` 3/3.

**Limites**
- Aucune preuve réelle : ni Electron, ni Bubblewrap, ni LibreOffice Base n'ont tourné ; `tests/e2e/imports-odb.spec.ts` et
  `tests/integration/imports-odb.test.ts` restent ignorés ici (environnement préparé absent). La preuve sur Debian 13 (T-D) reste à faire
  et attend P1.
- Le portage ne reprend pas le témoin Fontconfig réel de `f0567502d` (`fontconfig-witness.mjs`) : la couverture visuelle des polices
  n'est pas démontrée par cette tranche.
- Le lanceur n'a pas été exécuté sur une vraie racine : seule la fonction pure est essayée, sur une arborescence fictive.

**Choix de la session, à confirmer** (prudents et réversibles)
- `/workspace`, quand il existe et ne contient pas le dépôt, est monté **en lecture seule** comme les autres dossiers (avant : en écriture,
  sans condition). Seuls le dépôt courant et `/tmp` restent en écriture. Si une recette écrivait ailleurs sous `/workspace`, elle
  échouerait visiblement : rétablir alors un montage en écriture ciblé.
- Les entrées de la racine sont parcourues dans l'ordre trié (avant : ordre de `readdirSync`), pour des arguments reproductibles.

**Questions ouvertes** : P1 (prouver avant la diffusion) et P2 (lecteur Windows), inchangées ; décider si le témoin Fontconfig réel doit
être porté pour la preuve T-D.

### Moment C (coordination, 2026-12-05)

Relecture indépendante : **tranche 1 conforme avec réserves, tranche 2 conforme**. Fusion sans conflit dans
`claude/orch-sauvegarde` (`11f82cc6d`, `3f5696efd`). Réserves de la tranche 1 traitées par la coordination (CH-314) :
1. `docs/formats/ODB.md` : l'ancien message est daté (constat du 17 octobre) et le message actuel décrit ;
2. `docs/chantiers/CORR-ODB-PACK.md` : « État : clos le 2026-12-05 (D-282) » ;
3. `docs/formats/COMPOSANTS_FACULTATIFS.md` : hors Linux x64, la marque ODB est toujours écartée, même exigée ;
4. `tests/e2e/imports-odb-conduite.spec.ts` : le refus à l'analyse vise le bandeau d'erreur (`getByRole('alert')`).
Restent : T-D (preuve réelle sur Debian 13) attend **P1** ; **P2** (pas de lecteur Windows) au propriétaire ; témoin Fontconfig
seulement dans T-D si P1 (a) ou (b).

## Tranche T-D — preuve réelle sur Debian 13 en session cloud (moment A, 2026-12-05) *(Orchestrateur, moment A, D-284)*

Décision **D-284** du propriétaire, P1 : « Preuve en session cloud (Recommandé) » (voie (a) du bilan ODB § 4) ; P2 : (a), pas de
lecteur Windows. **Niveau 3** (confinement Bubblewrap du lecteur) : Opus 5.5, effort élevé tant que Fable 5.2 manque. La session
tourne dans un environnement cloud qui autorise **la seule adresse** `snapshot.debian.org` (en plus des registres de paquets).
1. Script reproductible `scripts/odb/preuve-debian13.sh` (nouveau, environ 200 lignes [H]) : fabrique une racine Debian 13 amd64
   **figée à une date d'instantané** de `snapshot.debian.org` (dates écrites dans un fichier de versions figées
   `scripts/odb/debian13-versions.txt`, nouveau), avec les paquets du profil qualifié (`ODB.md`, `COMPOSANTS_FACULTATIFS.md` :
   LibreOffice Base 25.2.x, pilotes HSQLDB et Firebird, pyuno, Python 3.13, Java 21, Bubblewrap **0.12.0** exacte depuis
   `debian-security` ; si 0.12.0 n'existe pas dans l'archive, **arrêt** et rapport : rien n'est assoupli). Aucune autre adresse ;
   aucun secret ; rien d'installé sur l'hôte hors de la racine fabriquée et des dossiers de travail.
2. Dans cette racine, sous un compte **non privilégié** (le bilan a vérifié l'imbrication de bwrap sous uid 65534 ; elle échoue en
   root), jouer les essais réels déjà préparés par la tranche 2 : `tests/unit/odb-fixtures.test.ts`,
   `tests/integration/imports-odb.test.ts` (avec `PROJECT_OS_ODB_TEST_RUNTIME`), puis la case `formats:odb:import` avec
   `PROJECT_OS_REQUIRE_ODB=1` ; si le paquet Electron peut tourner dans la racine, l'e2e d'installation de la tranche 2 ; sinon le
   dire (limite, pas un échec du produit).
3. Rapport `docs/formats/ODB_PREUVE_2026-12.md` (nouveau) : commandes, versions réellement installées (avec empreintes des paquets),
   résultats essai par essai, limites (pas un vrai bureau ; noyau de l'hôte ; polices) ; témoin Fontconfig seulement s'il sert la
   preuve (relecture C d'ODB) ; **aucune** modification du produit : un défaut trouvé est décrit avec une proposition, pour une
   tranche suivante. Mettre à jour la ligne « Dernière preuve réelle » de `docs/formats/COMPOSANTS_FACULTATIFS.md` et le paragraphe de
   preuve d'`ODB.md` **seulement** si la preuve passe.
4. **Ne fermer ni la PR #12 ni l'issue #7** (la coordination décidera au moment C) ; aucune action GitHub.

**Fichiers attribués T-D** : `scripts/odb/preuve-debian13.sh`, `scripts/odb/debian13-versions.txt`, `docs/formats/ODB_PREUVE_2026-12.md`
(nouveaux) ; `docs/formats/ODB.md` (paragraphe de preuve), `docs/formats/COMPOSANTS_FACULTATIFS.md` (ligne ODB, « Dernière preuve
réelle ») ; `tests/fixtures/imports/odb/runtime.ts` et `tests/fixtures/imports/odb/e2e-installation.ts` seulement si la racine
l'exige (changement borné, dit au journal) ; ce journal (sous « ### T-D »). **Jamais** : `src/**`, `resources/odb/**`, les bornes de
sécurité, la passerelle Python, `.github/`, le registre.

### Corrections de la relecture du moment A de T-D (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-284.)*

Relecture indépendante (niveau 1, Opus 5.5) : « prête avec corrections » ; faisabilité essayée sur un hôte identique (Ubuntu 24.04.5,
root, bwrap 0.9.0). Branche `claude/odb-fin-td`, partie de `claude/orch-sauvegarde` ; **UC-06** ; `check-overlaps --statique
--chantier ODB-FINALISATION` au début et à la fin.
1. **Environnement** : la coordination lance la session dans un environnement personnel qui autorise `snapshot.debian.org` (approuvé
   par le propriétaire). Vérifier d'abord l'accès ; s'il est refusé (403 du relais) : **arrêt** et rapport, sans autre adresse.
2. **Adresses** : uniquement `https://snapshot.debian.org/archive/debian/<AAAAMMJJTHHMMSSZ>/` et `…/archive/debian-security/<…>/`
   (le relais ne sert que le HTTPS, `/root/.ccr/README.md`) ; apt passe par `https_proxy` et le magasin de certificats du système ;
   une redirection vers une autre adresse : arrêt.
3. **Outil de fabrication** : `mmdebstrap` (dépôts Ubuntu, licence Expat), installé sur l'hôte et cité au rapport ; c'est la seule
   installation permise sur l'hôte.
4. **Signatures** : interdits `--no-check-gpg`, `trusted=yes`, `--allow-insecure-repositories`. Le trousseau d'Ubuntu n'a que les
   clés jusqu'à bookworm : si les InRelease de trixie ne se vérifient pas, soit arrêt et rapport, soit chaîne de confiance (paquet
   `debian-archive-keyring` de trixie pris dans le même instantané et contrôlé par son empreinte dans un `Packages` déjà vérifié).
   `check-valid-until=no` est normal pour un instantané.
5. **Bubblewrap** : vérifier d'abord, sur `snapshot.debian.org` lui-même, que 0.12.0 existe et dans quelle archive ; fixer la version
   exacte trouvée (ex. `bubblewrap=0.12.0-1~deb13u1`) ; contrôle d'entrée du script : `/usr/bin/bwrap --version` = `bubblewrap
   0.12.0` dans la racine (le harnais **déclare** 0.12.0 sans la vérifier, `runtime.ts` l. 47 : un vert avec une autre version serait
   une fausse preuve). « Arrêt » = aucun document mis à jour, rapport négatif (versions trouvées par archive et par date), proposition
   pour une tranche suivante.
6. **Fichier de versions** : `nom=version` et SHA-256 de chaque paquet, pas seulement les dates ; le script vérifie la racine contre ce
   fichier et s'arrête au moindre écart.
7. Paquets d'essai permis en plus du profil, listés à part : `xvfb`, `xauth`, bibliothèques d'Electron, `util-linux`.
8. **Entrée dans la racine** : **jamais par chroot** (`unshare -Ur` y échoue) ni par un espace utilisateur extérieur (les fichiers de
   root y apparaissent en 65534, refusés par `odb.ts` l. 158-159) ; bwrap de l'hôte lancé en root, sans `--unshare-user`, avec `--bind
   <racine> / --proc /proc --dev /dev`, puis `setpriv` vers un **vrai** compte non root inscrit au `passwd` de la racine, `HOME` et
   `TMPDIR` accessibles en écriture.
9. **Node** : celui de l'hôte (≥ 22.13, `node:sqlite`), monté en lecture seule, jamais celui de Debian ; copie du dépôt et de
   `node_modules` accessible en écriture au compte d'essai (vitest écrit `node_modules/.vite`, l'intégration `test-results/`).
10. **Electron** : si son binaire ne peut pas être téléchargé, `npm ci --ignore-scripts` ; l'e2e devient une limite déclarée ; aucune
    adresse ajoutée.
11. **Rouge d'abord, dans la racine** : `PROJECT_OS_REQUIRE_ODB=1` sans runtime → case ODB « manquante » (`formats-matrix.test.ts`
    l. 90-94, 106-111) ; puis `PROJECT_OS_ODB_TEST_RUNTIME=/` (`runtime.ts` l. 30-43) ; intégration jouée **deux fois** avec le
    décompte des cas ; lire le **seul** verdict `odb/import` de la matrice (une autre case « manquante » dans la racine est une limite
    d'environnement) ; pas de `FORMATS_PROOF_STRICT` ; mesurer les bornes de 2 Gio et 30 000 entrées.
12. Témoin Fontconfig : **non porté** ; limite dite.
13. Si la preuve passe : la ligne `limits` de `src/core/imports/formats.ts` (l. 54) et `MATRICE.md` (l. 528, « 13 octobre 2026 ») sont
    mises à jour **par la coordination au moment C** ; `COMPOSANTS_FACULTATIFS.md` l. 36 (« aucun script dans le dépôt ») est corrigée
    dans tous les cas par T-D.
14. Rien de la racine, des `.deb` ni des caches dans le dépôt ; dossiers de travail hors du dépôt.
15. Téléchargements un à la fois, cache local, tentatives bornées ; un 403 : arrêt sans relance ; 429 ou 503 : tentatives bornées ; la
    fabrication tourne en arrière-plan.
16. Journal : sous un titre « ### T-D » créé à la fin de cette section de corrections.

### T-D

**Note de livraison (2026-12-05).** Branche `claude/odb-fin-td`. **UC** : UC-06 (import `.odb` : preuve réelle reproductible du
lecteur sur le profil qualifié ; UC-06 n'est pas clos ici, voir les limites). Rapport détaillé : `docs/formats/ODB_PREUVE_2026-12.md`.

- **Fichiers** : `scripts/odb/preuve-debian13.sh` et `scripts/odb/debian13-versions.txt` (nouveaux), `docs/formats/ODB_PREUVE_2026-12.md`
  (nouveau), `docs/formats/ODB.md` (paragraphe de preuve de « Disponibilité »), `docs/formats/COMPOSANTS_FACULTATIFS.md` (ligne ODB :
  « aucun script dans le dépôt » corrigé, Bubblewrap vérifié sur l'archive, dernière preuve), ce journal. `runtime.ts` et
  `e2e-installation.ts` **non modifiés** (la racine ne l'a pas exigé). Rien de `src/`, `resources/odb/`, la passerelle, les bornes de
  sécurité, `.github/` ni le registre ; aucune action GitHub ; PR #12 et issue #7 non touchées.
- **Environnement** : `snapshot.debian.org` joignable (HTTP 200, vérifié d'abord). Seule installation sur l'hôte : `mmdebstrap 1.4.3-6`
  (Ubuntu, Expat). Racine et `.deb` hors du dépôt (`/home/user/odb-td-work`).
- **Commandes et résultats** (racine Debian **13.8**, instantané `debian` `20261130T210532Z`, compte non root `odbessai`, entrée par le
  bwrap de l'hôte puis `setpriv`) :
  - `preuve-debian13.sh … confiance` : chaîne Ubuntu → clé bookworm → InRelease de trixie → `Packages` → `debian-archive-keyring 2025.1`
    → trois signatures valides ; aucune option d'assouplissement. `racine` : 371 paquets, 374 adresses toutes `snapshot.debian.org`.
    `verifier` : racine conforme au fichier figé (noms, versions, SHA-256, index signé), **`bubblewrap 0.12.0`** dans la racine ;
    mutations (empreinte, version) → arrêt. Seconde fabrication indépendante : conforme.
  - Rouge d'abord : `PROJECT_OS_REQUIRE_ODB=1` sans runtime → `formats:odb:import` **manquante**.
  - `tests/integration/imports-odb.test.ts` avec `PROJECT_OS_ODB_TEST_RUNTIME=/` : **25/25**, puis **25/25** (LibreOffice 25.2.3.2,
    HSQLDB 1.8.0, Firebird 4.0.5 ; empreinte du runtime identique aux deux passes).
  - Matrice avec `PROJECT_OS_ODB_TEST_RUNTIME=/ PROJECT_OS_REQUIRE_ODB=1` : `formats:odb:import` **prouvée** (restent « manquantes »
    `one:import` et `one:preview`, lecteur OneNote non construit dans la racine : limite d'environnement) ; pas de `FORMATS_PROOF_STRICT`.
  - `node scripts/build.mjs` puis e2e `tests/e2e/imports-odb.spec.ts` sous `xvfb-run` : **2/2**, puis **2/2**.
  - `tests/unit/odb-fixtures.test.ts` : **31/32** sous le compte non root (32/32 en root) : défaut d'essai, voir ci-dessous.
  - Bornes de l'empreinte : 4 203 entrées, 591 870 913 octets (bornes 30 000 et 2 Gio).
  - Hôte : `tests/unit/package-odb.test.ts` 33/33, `tests/unit/formats-tiers.test.ts` 2/2 ; `check-overlaps --statique --chantier
    ODB-FINALISATION` au début et à la fin : aucun chevauchement.
- **Écarts à la consigne, constatés** : `--proc /proc` (correction 8) empêche le bwrap intérieur de monter son `/proc` (EPERM) ;
  l'entrée lie le `/proc` de l'hôte. `/dev/shm` posé en 1777 (sinon Electron s'arrête). L'archive `debian-security` est vérifiée mais
  pas employée : Bubblewrap 0.12.0-1~deb13u1 est aussi dans `debian` (même fichier), et la sécurité apporterait LibreOffice 26.8.
- **Défauts et propositions (non corrigés ici)** : (1) **LibreOffice 26.8 dans `trixie-security` depuis le 2026-11-30**, refusé par
  la passerelle et `probeSchema` (`^25.2.`) : sur un Debian 13 à jour, l'import `.odb` est indisponible [déduit du code, non exécuté] ;
  proposition : tranche de qualification de 26.8 (niveau 3). (2) L'inventaire exige `libXft`, `libpaper`, `libtcl8.6`, `libtk8.6`
  qu'aucune dépendance du profil n'amène (ajoutés à part) ; proposition : réduire l'inventaire ou nommer ces paquets. (3)
  `odb-fixtures.test.ts` réécrit un fichier 0400 au second appel de `runtimeForTest` (EACCES hors root) ; proposition : un dossier par
  appel. (4) Toute consigne future d'entrée doit éviter `--proc /proc`.
- **Limites** : pas un vrai bureau (9 fichiers de polices, xvfb), noyau et Node de l'hôte, Debian 13.8 sans les mises à jour de
  sécurité de LibreOffice ; e2e par la recette d'installation simulée, pas d'installation native ; témoin Fontconfig non porté ;
  rien sous Windows ni macOS.
- **Questions ouvertes** : qualifier LibreOffice 26.8 (ou quoi faire du lecteur sur un Debian 13 à jour) ; mise à jour de la ligne
  `limits` de `formats.ts` et de `MATRICE.md` (coordination, moment C) ; sort de la PR #12 et de l'issue #7 (coordination).

### Moment C de T-D (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**, aucune bloquante ; la fabrication et les essais dans la racine sont ceux déclarés
par la session (non refaits ici). Intégrée (`951f4c9f6`). Retouches de la coordination (CH-321) : origine du paquet 26.8 corrigée au
rapport (archives amont seulement dans `debian` le 2026-11-10 ; paquet `-0+deb13u1` seulement dans `debian-security`, le 2026-11-30) ;
« serait indisponible (déduit du code, non exécuté) » ; phrase « installation Debian 13 ordinaire » dans `COMPOSANTS_FACULTATIFS.md` ;
ligne `limits` de `formats.ts` et `MATRICE.md` régénéré (correction 13). **La correction 8 de la consigne était inexacte** :
`--proc /proc` à l'extérieur empêche l'imbrication de Bubblewrap (reproduit par la relecture : code 1, EPERM) ; `--bind /proc /proc`
est accepté. Constat majeur : sous Debian 13 à jour (LibreOffice 26.8), le lecteur répond « version non qualifiée » sans donner la
conduite Calc → XLSX/CSV : **question au propriétaire**. Tranches proposées : (a) conduite quand la version n'est pas qualifiée,
sans bouton « Réessayer » ; (b) qualification de LibreOffice 26.8 (niveau 3) ; (c) inventaire (libXft, libpaper, libtcl, libtk) ;
(d) `odb-fixtures.test.ts` sous un compte non root ; (e) facultatif : `gpgv --output` dans `hash_index`. PR #12 et issue #7 : non
touchées.

## Tranche T-E — conduite quand la version de LibreOffice n'est pas qualifiée (moment A, 2026-12-05) *(Orchestrateur, D-286.)*

**Niveau 2** (Sonnet 5.5, effort moyen) : messages et écran, aucune borne de sécurité. Sous Debian 13 à jour (LibreOffice 26.8), le
lecteur répond « version non qualifiée » (`ENGINE_INCOMPLETE`) sans conduite et avec un bouton « Réessayer » inutile.
1. Quand le refus vient d'une **version de LibreOffice non qualifiée** (passerelle `project_os_odb.py` l. ~279-281, `probeSchema`
   `^25\.2\.` de `odb.ts`), l'écran d'import donne la même conduite que hors Debian 13 (`ODB_CONDUITE` : Base → Calc → XLSX ou CSV),
   précédée d'une phrase simple (« La version de LibreOffice de ce poste n'est pas encore reconnue par Project OS. »), **sans** bouton
   « Réessayer le lecteur ODB » ; à l'analyse d'un `.odb`, refus avec la même conduite. Le refus reste un refus : rien n'est lu, rien
   n'est écrit.
2. Les autres causes d'« incomplet » (empreinte, permissions, inventaire, confinement) gardent leur message et leur bouton.
3. Essais rouges d'abord : version 26.8 simulée par la doublure de la tranche 2 → conduite, pas de bouton ; autre cause → inchangé ;
   `aud-4-odb-message` et e2e `imports-odb-conduite` verts.
**Fichiers attribués T-E** : `src/backend/modules/imports/odb.ts` (message et classement de la cause « version », sans toucher aux
bornes, à l'inventaire ni à l'empreinte de la passerelle), `src/renderer/features/imports/ImportWizard.tsx` (bouton et conduite),
`tests/unit/imports-odb.test.ts`, `tests/unit/aud-4-odb-message.test.ts`, `tests/e2e/imports-odb-conduite.spec.ts`, ce journal sous
« ### T-E ». **Jamais** : `scripts/odb/project_os_odb.py` et son empreinte, `resources/odb/**`, `odb-isolation.ts`, `.github/`, le
registre. Ensuite : **T-F** (qualification de LibreOffice 26.8, niveau 3), après T-E.
