# FIN-B2-VERIF-PLATEFORME — Vérifier sous Linux les fonctions de plateforme (UC-36, UC-38, UC-40, UC-41, UC-31)

- **Branche** : `claude/fin-b2-verif-plateforme`, depuis la tête `43fbdd8e` (D-214, 2026-11-12). Créée et poussée à l’étape 0.
- **Identifiant de chantier** : `FIN-B2-VERIF-PLATEFORME`. Lancé par ORCH, D-214 (consigne du propriétaire : fini pour samedi 2026-11-14).
- **UC** : UC-36 (périmètre réduit du recadrage du 2026-10-25, RC-4, RC-16), UC-38 (code isolé), UC-40, UC-41, UC-31 (moteur externe sur serveur simulé ; moteur local avec le travailleur factice). Couverts **seulement sur preuve** : un essai e2e qui joue le parcours réel (voir « Limites »).
- **Fiches d’origine lues** : K (`K-collaboration.md`), `UC36-C1` à `C6`, `CONC-UC36-*`, `P1a-partage`, `P1b-n-plus-un` (UC-36) ; I et N (`I-extensions.md`, `N-extensions-code.md`) (UC-38) ; M (`M-fournisseurs.md`, `M1-MOTS-MOTEUR.md`), `AP-T4-ACCORD`, `AP-T5-PANNEAU` (UC-40, UC-41) ; `C2-TRANSCRIPTION-CHEMIN-COURT` et le chantier M, mission 2 (UC-31).
- **Mise en garde (CLAUDE.md)** : aucune règle métier inventée ; aucune validation officielle exécutée à la place d’un humain ; la **grille des droits complète, l’équipe complète (SD) et les connecteurs par familles (CF) restent en pause** (recadrage du 2026-10-25) : ce lot n’y touche pas.

## Cartographie de départ ([V] = lu ou exécuté à `43fbdd8e`)

**Environnement** [V] : `npm ci` puis `node scripts/ensure-electron.mjs` réussis ; `node scripts/build.mjs` réussi ; `providers.spec.ts` vert (5,2 s). Le conteneur est **root** (`uid=0`) : Electron y tourne avec `--no-sandbox`, donc **aucun bac à sable d’extension** (échec explicite attendu). Les espaces de noms utilisateur existent (`unshare -Ur` réussi) : l’essai `extensions-host.spec.ts` avec `POS_E2E_SANDBOX_USER=ubuntu` **passe** (suite de sécurité complète du hôte isolé, 39,5 s) [V].

### UC-36 — Comptes, rôles, droits (périmètre réduit)

- **Existe** [V, titres des essais lus] : `access.spec.ts` (rôle personnalisé, attribution, refus expliqué, aperçu, relance), `access-code.spec.ts` (code local), `code-invitation.spec.ts` (créer, invitation, prendre le compte), `code-cle-recuperation.spec.ts`, `code-defaut-rattrapage.spec.ts`, `partage-projet.spec.ts` (création sans rôle, propriétaire, Lecture puis Modification, « Lit tout l’espace », transfert, N+1, désactivation d’un compte et projet sans propriétaire), `access-consequences*.spec.ts`, `team-setup.spec.ts`.
- **Ce qui manque en e2e** [H à vérifier par l’essai, l’essai est la preuve] : le **parcours des trois cas du recadrage dans un seul espace, avec refus constatés** : (1) un chef de projet modifie ses projets et n’en voit pas d’autres ; (2) il donne à un autre chef de projet la Lecture (le lecteur ne peut **rien écrire** : refus au serveur, pas seulement un bouton absent) puis la Modification (le compte écrit, et la trace dit qui) ; (3) un compte « Lit tout l’espace » (PMO ou DSI) **lit tout et ne modifie rien** ; compte **désactivé** : ne peut plus être pris, perd ses accès, ne sort pas des listes de l’administrateur ; **persistance après relance** de chaque état.
- **Ne pas toucher** : grille Aucun / Voir / Modifier, rôle « Intervenant », équipe complète.

### UC-38 — Extensions à code isolé

- **Existe** [V] : `extensions-code.spec.ts` (inspection, signature, accord, **échec explicite sans isolation** en root), `extensions-host.spec.ts` (harnais du hôte isolé ; suite de sécurité complète seulement avec `POS_E2E_SANDBOX_USER`, sautée sinon), `-x3`, `-schedule`, `-panel`, `-applied`, `-apply`, `-panels-droit`.
- **Ce qui manque** [V] : un parcours **dans l’application assemblée**, avec le bac à sable réellement actif : installation d’une extension signée par l’écran, accord avec portée, **exécution qui rend un résultat**, **refus d’un accès non accordé** (tracé, rien ne sort), **exécution bornée** (boucle arrêtée à la durée maximale). Obstacle : `tests/e2e/app.ts` ajoute toujours `--no-sandbox` sous Linux ; il faut un lanceur propre à ce lot, joué sous un utilisateur non root.

### UC-40, UC-41 — Fournisseurs et assistants

- **Existe** [V] : `providers.spec.ts` (catalogue, réglage, test de connexion, activation consentie, assistant, propositions validées, relance), `providers-assistants-accord.spec.ts` (cases d’accord, refus sans case, nombre de requêtes inchangé), `providers-assistant-projet.spec.ts`, `providers-assistant-administration.spec.ts`, `providers-meeting-source.spec.ts`, `vault.spec.ts`. Serveur simulé : `tests/helpers/simulated/assistant-server.ts` (journal `requests`, `uploads`).
- **Ce qui manque** [H] : un parcours **de bout en bout centré sur la règle** : (a) un poste neuf, **sans aucun fournisseur**, fait tout le travail essentiel (projet, éléments, réunion, relance) sans onglet « Assistants » ni appel ; (b) **aucune requête** n’atteint le serveur tant que le fournisseur n’est pas testé **et** activé après accord (compteur de requêtes à zéro à chaque étape, sauf le test de connexion demandé) ; (c) l’activation **sans test réussi** et **sans accord** est refusée ; (d) **désactivation** : les envois cessent, rien d’autre ne change, les données du projet restent ; (e) la clé ne sort que vers son origine ; (f) un envoi après retrait de l’accord est refusé.

### UC-31 — Transcrire

- **Existe** [V] : `local-stt.spec.ts` et `c2-transcription.spec.ts` (moteur local, travailleur factice, avancement, annulation, rattachement, relance) ; `c2-moteur-reel.spec.ts` (vrai moteur, sauté si `build/engine` absent) ; `recordings.spec.ts` (le moteur externe n’y est que **non activable sans clé**, `server.uploads` vide) ; tests d’intégration `recordings.test.ts`, `providers.test.ts`.
- **Ce qui manque** [V] : **aucun e2e ne transcrit par le moteur externe** (« aucun coffre en e2e », STATUS). Possible ici : `PROJECT_OS_NO_KEYRING=1` + coffre applicatif créé par l’API, clé posée, point d’accès simulé. Parcours à écrire : accord d’enregistrement, import audio, **accord distinct d’envoi** (jeton à usage unique), transcription, texte affiché, extraction d’actions en propositions, **refus sans accord ou après retrait** (aucun octet envoyé), message d’erreur sans contenu.
- **Demande au propriétaire (Windows ou matériel)** : mesure du vrai moteur en français, vrai micro, vrai compte externe : **non faisables ici**, dits tels.

## Critères vérifiables

1. **UC-36** : `tests/e2e/fin-b2-comptes.spec.ts` joue les trois cas, les refus au serveur (appel API direct refusé pour le lecteur et pour le PMO), le compte désactivé, la relance ; `tests/integration/fin-b2-*` pour un défaut trouvé.
2. **UC-38** : `tests/e2e/fin-b2-extension-isolee.spec.ts` joue installation, accord, exécution (résultat), refus non accordé (tracé), boucle bornée, **avec le bac à sable actif** (utilisateur non root) ; sans bac à sable, le même fichier prouve l’échec explicite et le dit (pas de faux vert).
3. **UC-40, UC-41** : `tests/e2e/fin-b2-fournisseurs.spec.ts` : règles (a) à (f) ci-dessus, compteur de requêtes du serveur simulé.
4. **UC-31** : `tests/e2e/fin-b2-transcription-externe.spec.ts` ; le moteur local garde `local-stt` et `c2-transcription`, rejoués verts.
5. Chaque essai : rouge d’abord pour la bonne raison, commité avant le code de correction ; chaque vert à l’écriture a sa **mutation** constatée rouge puis annulée (journal ci-dessous) ; `npm run typecheck` à 0 ; `npm run lint:boundaries` et `npm run lint:overlaps` propres ; `npx vitest run` et `node scripts/run-e2e.mjs` complets, résultats exacts ci-dessous.

## Fichiers attribués (D-214)

- Essais neufs : `tests/e2e/fin-b2-*`, `tests/integration/fin-b2-*` (et `tests/e2e/helpers/fin-b2-*` pour le lanceur sans `--no-sandbox`, **exception justifiée** : fichier neuf, sans effet sur `app.ts`).
- Correctifs de défauts : `src/backend/modules/access/**`, `src/core/access/**` (hors grille complète), `src/backend/modules/extensions/**`, `src/backend/modules/providers/**`, `src/renderer/features/access/**`, `src/renderer/features/providers/**`, module de transcription (hors file et partage des enregistrements, à FIN-A).
- Lots parallèles, **non touchés** : FIN-A (`sync/**`, `recordings/**` file et partage, écrans de synchronisation), FIN-B1 (modules et écrans de projet), FIN-D (`documents/**`, formats).
- Documents : cette fiche. `docs/STATUS.md` n’est **pas** modifié ici : mes lignes d’UC sont proposées plus bas, ORCH les écrit.

## Branches non intégrées (P-8)

[V] `git fetch --all --prune` : 425 branches distantes. Candidates lues par nom : `claude/uc36-c1-noyau`, `c2-ecrans`, `c3-essais`, `c3b-e2e`, `conc-uc36-add`, `conc-uc36-code-defaut`, `chantier-i-extensions`, `chantier-n-extensions-code`, `chantier-m-fournisseurs`, `c2-transcription-chemin-court` : leurs travaux sont **déjà intégrés** (lignes de `STATUS.md`, essais présents à la tête). Aucune branche `fin-*` de ces fonctions autre que les lots parallèles. Aucun doublon : mes essais sont neufs, aucune fonction n’est recopiée.

## Interdits (« Jamais »)

- Jamais la grille des droits complète, l’équipe complète (SD), les connecteurs par familles (CF), les méthodes fournies figées, les fichiers d’un autre lot FIN.
- Jamais « vérifié (Linux) » sans un essai e2e qui joue le parcours réel et est exécuté.
- Jamais `Expression_Besoin`. Jamais une règle métier Exempleville dans le noyau.
- Jamais une dépendance obligatoire à un serveur, à un cloud ou à un modèle IA pour une fonction essentielle. Aucune dépendance neuve ajoutée.
- Jamais une migration (aucune prévue ; si un défaut l’exigeait : figée, à sens unique, ajoutée à `tests/unit/migrations-frozen.test.ts`).
- Jamais de validation officielle ni de décision métier à la place d’un humain.

## Journal

- 2026-11-12 — Étape 0 : fiche écrite sur le code réel ; environnement préparé (voir « Cartographie de départ »).
- 2026-11-12 — Étape 1 : `fin-b2-comptes.spec.ts` (UC-36) vert, trois mutations rouges puis annulées ; `npm run typecheck` à 0, `lint:boundaries` conforme, `lint:overlaps` « aucun chevauchement trouvé ».

- 2026-11-12 — Étape 2 : `fin-b2-extension-isolee.spec.ts` (UC-38) vert avec bac à sable réel (sous `ubuntu`), quatre mutations rouges puis annulées ; typecheck 0, boundaries conforme, overlaps propre.

- 2026-11-12 — Étape 3 : `fin-b2-fournisseurs.spec.ts` (UC-40, UC-41) vert, quatre mutations rouges puis annulées, une restée verte et expliquée ; typecheck 0, boundaries conforme, overlaps propre.

- 2026-11-13 — Étape 4 : `fin-b2-transcription-externe.spec.ts` (UC-31) vert, trois mutations rouges puis annulées ; typecheck 0, boundaries conforme, overlaps propre.

- 2026-11-13 — Étape 5 : `fin-b2-transcription-locale.spec.ts` (UC-31, moteur local factice) vert, mutation rouge ; deux versions vacuantes écartées.

- 2026-11-13 — Passes complètes : vitest 19 échecs tous connus ; e2e 563 réussis, 3 échecs dont 2 réussissent seuls (voir « Passes complètes finales »).

## Résultats

### Étape 1 — UC-36 (2026-11-12)

- **Essai** : `tests/e2e/fin-b2-comptes.spec.ts` (1 parcours, 9 s) : espace d’équipe de 4 comptes ; Pia « lit tout l’espace » ; Nina et Max créent chacun leur projet et ne voient pas ceux des autres (refus `FORBIDDEN` au serveur, `items.list`, `items.create`, `items.update`) ; Nina donne la Lecture à Max (liste vue, **toutes les écritures refusées**, contenu intact, ne gère pas les accès) puis la Modification (Max écrit) ; Pia lit les deux projets, **n’écrit, ne supprime, ne partage et ne crée aucun compte** (refus) ; compte désactivé : `access.selectAccount` refusé, droits effectifs « Compte désactivé : toutes ses opérations sont refusées », réactivation ; relance : compte choisi, relais et lecture complète conservés.
- **Défaut trouvé** : aucun. L’essai est vert à l’écriture sur le code d’origine ; la preuve est donc les mutations ci-dessous.
- **Mutations constatées rouges puis annulées** : (M1) `service.ts:4764` : le niveau « read » donne le rôle Modification → rouge « `items.create` aurait dû être refusé » ; (M2) `selectAccount` ne refuse plus un compte désactivé → rouge « `access.selectAccount` aurait dû être refusé » ; (M3) `service.ts:3104` : le compte désactivé n’est plus signalé → rouge sur la phrase des droits effectifs. Première tentative de M1 sur `sharing.ts` `roleOfLevel` restée verte : cette fonction n’est pas appelée par le partage (le service choisit le rôle lui-même) ; mutation déplacée au vrai point d’appel.
- **Limite** : un seul poste (compte choisi à la main) ; les écrans de refus ne sont pas regardés par une personne ; la gestion par rôles libres (grille) n’est pas jouée (en pause).

### Étape 2 — UC-38 (2026-11-12)

- **Essai** : `tests/e2e/fin-b2-extension-isolee.spec.ts` + lanceur `tests/e2e/helpers/fin-b2-lancement.ts`. Parcours joué **avec le bac à sable réellement actif** : Electron sous utilisateur non root, `chromiumSandbox: true` (Playwright ajoute sinon `--no-sandbox`) ; l’application elle-même annonce `extensions.isolation.available = true`. Sous root, le premier essai relance ce même fichier sous `POS_E2E_SANDBOX_USER` (`su`, `xvfb-run`) et exige « 1 passed » ; sans la variable il est sauté **en le disant** (le conteneur ORCH doit la poser : `POS_E2E_SANDBOX_USER=ubuntu node scripts/run-e2e.mjs …`).
- **Parcours** (14 s) : extension signée installée par l’écran (signature affichée, accord de « Lire des données », portée « un type d’objet » d’un projet) ; exécution par l’écran : **résultat rendu** ; 5 appels dont 1 accepté et 4 refusés et tracés (projet voisin, autre type d’objet, écriture, secret) : aucun contenu voisin dans le résultat, aucun objet créé ; boucle infinie : issue `limit`, « Durée maximale dépassée », résultat nul, arrêtée en moins de 30 s (borne réelle 10 s) ; application utilisable ensuite ; accord retiré : l’exécution se termine mais **les cinq appels sont refusés** (0 accepté).
- **Défaut trouvé** : aucun (vert à l’écriture après correction de mes attentes : `calls` compte les seuls appels acceptés). Premières exécutions rouges pour des raisons d’essai, non de produit : lanceur qui ajoutait `--no-sandbox` (Playwright), rubrique « Extensions » rangée sous « Plus » (dépliage recopié dans le lanceur).
- **Mutations constatées rouges puis annulées** : (MA) `broker.ts` : un accord retiré reste honoré (`AND revoked_at IS NULL` ôté) → rouge (`calls` 1 au lieu de 0 après retrait) ; (MB1) `broker.ts:416` : portée non contrôlée avant la lecture → rouge (refus 2 au lieu de 4) ; (MB2) en plus, filtre de sortie ôté → rouge (refus 3) ; (MC) `permissions.ts` : durée maximale 10 s portée à 60 s → rouge « boucle arrêtée après 60080 ms ». Une première mutation de `broker.ts:389` est restée verte : ligne d’un autre chemin (fonction d’aide), non celle de `items.list`.
- **Limite** : Linux, un utilisateur non root du conteneur ; **Windows et macOS : code désactivé** (SEC-2d), X4 (poste Linux de recette, R-43) non rejoué ; un seul poste.

### Étape 3 — UC-40 et UC-41 (2026-11-12)

- **Essai** : `tests/e2e/fin-b2-fournisseurs.spec.ts` (+ `tests/e2e/helpers/fin-b2-api.ts`, appels bruts avec refus), 1 parcours de 3 s sur le serveur simulé existant. (a) Poste neuf sans fournisseur : projet, éléments, réunion, onglet « Assistants » absent, aucun envoi possible (`preview` et `run` refusés), **0 requête** ; (b) créer et régler une connexion : 0 requête ; activation sans test réussi refusée (raison en détail) ; (c) le test de connexion est le seul appel (requêtes de lecture des modèles et « Test de connexion » seulement) ; accord `false` ou sans assistant refusé ; (g) accord limité à l’assistant « Projet » : « Réunion — actions » refusé, sans requête ; accord complet : l’aperçu n’envoie rien, l’envoi refuse une empreinte altérée **et** un texte modifié après l’aperçu (0 requête), puis part avec l’empreinte exacte (+1 requête) et ne crée **aucun objet** (propositions seulement) ; (e) changement de modèle : connexion désactivée, plus d’envoi tant qu’elle n’est ni retestée ni reconsentie ; (f) désactivation puis retrait : plus aucun envoi, données du projet intactes, essentiel continu ; relance : aucune connexion activée, aucun envoi.
- **Défaut trouvé** : aucun. Vert à l’écriture (corrections de mes attentes : `status` est le statut du catalogue, l’état est `enabled` ; la réunion est un objet du projet).
- **Mutations constatées rouges puis annulées** : (P1) `service.ts:826` : connexion non activée acceptée → rouge ; (P2) `service.ts:919` : empreinte de l’aperçu ignorée → rouge ; (P3) `service.ts:539` : un changement de modèle ne désactive plus → rouge ; (P5) `core/providers/consent.ts:182` : l’assistant non nommé par l’accord accepté → rouge. **(P4) `service.ts:857` (contrôle de l’accord à l’envoi) est resté vert** : à l’aperçu, `checkPreviewConsent` refuse déjà ; le contrôle de l’envoi ne se distingue que pour la source « transcription » (genre de données), jouée à l’étape 5 (UC-31) et par `providers-consent-assistants.test.ts`.
- **Limite** : fournisseur **simulé** (aucun vrai compte, ni Ollama réel) ; clé au coffre liée à son origine non rejouée ici (Ollama sans clé ; couvert par les essais d’intégration et par l’étape 5 pour la transcription externe) ; assistants « Projet » et « Administration » : leurs essais existants (`providers-assistant-*.spec.ts`) sont rejoués verts à l’étape finale.

### Étape 4 — UC-31, moteur externe (2026-11-13)

- **Essai** : `tests/e2e/fin-b2-transcription-externe.spec.ts` (1 parcours, 5 s), poste sans trousseau (`PROJECT_OS_NO_KEYRING`), **vrai coffre applicatif** créé, deux serveurs simulés locaux. Import refusé sans accord d’enregistrement ; accord ; import ; connexion « Transcription externe » créée, **clé au coffre** (jamais rendue) ; avant activation, ni aperçu ni envoi ; test de connexion : **0 audio envoyé** ; activation après accord ; aperçu : 0 audio envoyé ; `consent: false` et empreinte altérée refusés (0 envoi) ; envoi confirmé : **un seul envoi**, vers l’origine de la connexion, avec la clé (en-tête), modèle réglé, texte transcrit rendu et **conservé** ; extraction d’actions par un assistant simulé : propositions seulement (aucun objet créé) ; **retrait de l’accord d’enregistrement** : plus de transcription, d’extraction ni d’import, **0 requête de plus** ; changement d’adresse : connexion désactivée, **clé effacée du coffre**, l’autre serveur ne reçoit jamais la clé ; relance : texte conservé, aucun envoi.
- **Défaut trouvé** : aucun. Une attente de mon essai était fausse (le produit efface la clé quand l’adresse change au lieu de la marquer « à ressaisir » : plus strict) ; essai corrigé sur le comportement réel.
- **Mutations constatées rouges puis annulées** : (T1) `recordings/service.ts:1164` : empreinte de l’aperçu ignorée → rouge ; (T2) l’accord d’enregistrement n’est plus relu ni à l’envoi (`:1165`) ni à la remise (`:1404`) → rouge ; (T3) la clé suit un changement d’adresse (`providers/service.ts:538` et `secret-binding.ts:38`) → rouge. Remarque : chacune des deux protections de T2 (envoi, remise) et de T3 (effacement, liaison d’origine) est **doublée** par l’autre ; une seule des deux retirée n’est pas détectable de l’extérieur (c’est voulu : défense en profondeur).
- **Base de référence** : en rejouant les essais de mon périmètre avant toute modification, deux échecs sont apparus (`extensions.spec.ts:29`, `extensions-apply.spec.ts:47`, « Nom de l’espace » introuvable) : **artefact de ma passe** (j’avais reconstruit `dist/` pendant son exécution pour mes mutations). Rejoués seuls : **réussis**. Aucune reconstruction pendant les passes finales.
- **Limite** : serveur simulé ; **aucun vrai compte externe, aucun vrai micro, aucun vrai moteur** (demande au propriétaire, sous Windows) ; l’écran de la transcription externe est joué par l’interface de programmation (l’écran du moteur local est joué dans `c2-transcription.spec.ts` et `local-stt.spec.ts`) ; le contrôle de l’accord par genre de données à l’envoi (`providers/service.ts:857`) ne se distingue que pour une source « transcription » avec un accord incomplet : non atteignable par l’interface (genres déduits des assistants nommés), reste à `providers-consent-assistants.test.ts`.

### Étape 5 — UC-31, moteur local avec le faux travailleur (2026-11-13)

- **État de départ** [V, exécuté] : `local-stt.spec.ts` et `c2-transcription.spec.ts` (2 parcours) **réussis** dans la passe de référence : catalogue, contrôle du moteur sans réseau, activation consentie, import, transcription en un geste, avancement, annulation, rattachement, relance. Ils prouvent le chemin de l’écran avec le faux travailleur ; **le vrai moteur n’y est pas joué**.
- **Essai neuf** : `tests/e2e/fin-b2-transcription-locale.spec.ts` (2 s) : la règle d’accord sur le moteur local : connexion locale créée (aucune donnée hors du poste), contrôlée, activée ; accord d’enregistrement retiré → « Transcrire » affiche l’alerte « accord d’enregistrement … retiré » et **aucun texte n’existe** ; accord redonné → transcription faite (texte du faux travailleur affiché).
- **Défaut trouvé** : aucun. Deux premières versions de l’essai étaient **vacuantes** (constatées par mutation restée verte) : un appel API refusé pour une autre raison (le moteur local exige le son préparé par l’écran) et un compteur lu avant la fin du travail ; remplacées par l’attente de l’alerte exacte.
- **Mutation constatée rouge puis annulée** : `recordings/service.ts` : accord d’enregistrement non relu avant l’envoi (`:1165`), à la remise (`:1404`) **et** après réception (`:1247`) → rouge (l’alerte n’apparaît plus). Avec les seuls deux premiers retirés, l’essai reste vert : la troisième couche (résultat jeté après réception) rattrape — défense en profondeur ; pour un moteur **externe**, l’audio serait déjà parti, ce que l’étape 4 constate (compteur d’envois).
- **Ce qui demande le vrai moteur, un vrai micro ou Windows (au propriétaire, dit tel quel)** : qualité et vitesse de la transcription en français (mesure sous Windows, R-34, M-8) ; transcription hors ligne après une installation propre (CH-V) ; micro réel (UC-30) ; vrai compte de transcription externe ; `c2-moteur-reel.spec.ts` (vrai moteur) saute ici (dossier `build/engine` absent).

### Passes complètes finales (2026-11-13, tête `a30eeafa`, aucune source modifiée depuis `43fbdd8e`)

- **`npx vitest run`** : 1 405 fichiers réussis, 6 en échec, 3 sautés ; **15 406 tests réussis, 19 en échec**, 147 sautés, 1 échec attendu. Les 19 échecs sont **tous des échecs connus du conteneur** : `documents-one` (4), `formats-pieces` intégration (1) et unitaire (1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun échec nouveau, aucun dans mon périmètre.
- **`node scripts/run-e2e.mjs` complet** (269 fichiers, en quatre tranches ; `POS_E2E_SANDBOX_USER=ubuntu`, donc le parcours isolé d’UC-38 y est **joué**, non sauté) : **563 réussis, 3 en échec, 7 sautés**. Échecs : `documents-one` (connu du conteneur) ; `connectors-lignes-signalees` et `f1b-signature-fichier` (hors de mon périmètre) : **rejoués seuls, ils réussissent** (3 réussis) : instabilité sous charge, non un défaut. Un premier passage complet, interrompu par un redémarrage du conteneur à 259 parcours, avait montré les mêmes trois échecs.
- Mes sept essais neufs et les essais de mon périmètre (`access*`, `code-*`, `partage-projet`, `team-setup`, `extension*`, `providers*`, `local-stt`, `c2-*`, `recordings`, `vault`, `permissions`) : réussis. Sautés, et dits : `c2-moteur-reel` (vrai moteur absent), `extensions-host` second parcours sans la variable (joué avec), deux parcours `vault` empaquetés, `recordings-micro` selon l’environnement.
- `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conforme ; `npm run lint:overlaps` : « aucun chevauchement trouvé ».

## Demandes

- **D1 (ORCH)** : poser `POS_E2E_SANDBOX_USER=ubuntu` (ou tout utilisateur non root) dans le lanceur e2e du conteneur ; sans elle, le parcours isolé réel d’UC-38 saute en le disant et seul l’échec explicite sans isolation est prouvé.
- **D2 (ORCH, registre)** : inscrire ce lot au registre des responsabilités et au README des chantiers (non fait ici : fichiers hors de mon attribution).
- **D3 (propriétaire, Windows ou matériel)** : qualité et vitesse du moteur local en français (R-34, M-8) ; transcription hors ligne après installation propre ; micro réel ; vrai compte de transcription externe ; vrai compte d’assistant (OpenAI, Anthropic, Gemini) et Ollama réel ; extensions à code sous Windows et macOS (désactivées, X4) ; recette humaine Windows 11.
- **D4 (à trancher, non bloquant)** : à l’aperçu comme à l’envoi, le contrôle de l’accord par genre de données n’est atteignable par l’interface que pour les assistants nommés ; le cas « source transcription avec accord incomplet » reste prouvé par intégration seulement.
- **D5 (instabilité, hors lot)** : `connectors-lignes-signalees` et `f1b-signature-fichier` échouent sous charge dans la passe complète et réussissent seuls ; à regarder par leurs responsables (connecteurs en pause ; `f1b`).

(à remplir)

## Proposition de lignes de `docs/STATUS.md` (ORCH les écrit)

Proposées, à écrire par ORCH. **Aucune ligne ne passe à « vérifié » au-delà de ce que prouve un essai e2e exécuté ; chaque ligne garde ses limites.**

- **UC-36** : *intégré (Linux)* → **vérifié (Linux) pour le périmètre réduit du recadrage du 2026-10-25** (chef de projet en modification, relais en Lecture puis Modification, PMO ou DSI « lit tout l’espace » en lecture seule, compte désactivé, relance) : e2e `fin-b2-comptes.spec.ts` (refus constatés au serveur) avec `partage-projet`, `access`, `access-code`, `code-invitation`, `code-cle-recuperation`, `code-defaut-rattrapage`, `team-setup` ; trois mutations rouges. **Reste inchangé** : grille des droits complète, équipe complète (SD) en pause ; deux postes réels jamais essayés ; recette Windows 11.
- **UC-38** : *code isolé intégré (Linux)* → **code isolé vérifié (Linux)** : e2e `fin-b2-extension-isolee.spec.ts` avec bac à sable réel (utilisateur non root) : installation par l’écran, accord et portée, exécution avec résultat, quatre accès non accordés refusés et tracés, boucle arrêtée à 10 s, accord retiré → tout refusé ; quatre mutations rouges. **Reste** : Windows et macOS (code désactivé, X4), poste Linux de recette.
- **UC-40** : *intégré (Linux)* → **vérifié (Linux) sur serveur simulé** : e2e `fin-b2-fournisseurs.spec.ts` (essentiel intact sans fournisseur, aucune requête sans test, accord et activation, empreinte, changement de modèle, désactivation, retrait) ; quatre mutations rouges. **Reste** : un vrai compte par capacité, coffre système sur un vrai compte standard, Windows.
- **UC-41** : *intégré (Linux)* → **vérifié (Linux) sur serveur simulé** pour les règles d’accord par assistant et l’absence d’appel (même essai, avec `providers-assistant-*`, `providers-assistants-accord`) ; **reste** : vrai compte, Ollama réel, Windows.
- **UC-31** : *intégré (Linux)* → **moteur externe vérifié (Linux) sur serveur simulé** (e2e `fin-b2-transcription-externe.spec.ts` : coffre réel, accord d’envoi distinct, un seul envoi, clé liée à son origine, extraction en propositions, aucun envoi après retrait ; trois mutations rouges) ; **moteur local : parcours e2e avec le faux travailleur, vérifié (Linux)** (`local-stt`, `c2-transcription`, `fin-b2-transcription-locale`). **Reste, au propriétaire** : le vrai moteur en français, le vrai micro, un vrai compte externe, Windows (R-34, M-8).

## Clôture (ORCH, 2026-11-13)

FIN-B2 intégré et clos par l'intégration g44 (D-215) ; correctifs de revue, réponses aux Demandes et limites : D-215.
