# Registre des anomalies — chantier Q (qualité)

Ce registre **décrit et prouve** seulement (NOUVEAU-V7-14) : il ne tient ni l'état de correction ni l'attribution. La
coordination recopie chaque anomalie retenue dans `docs/coordination/ECARTS.md` et `LIVRAISONS.md` ; la colonne
« Responsable selon le registre » cite `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` à la date du passage.

Chaque preuve est un test de `tests/qualite/` marqué `test.fail()` (la suite reste verte et se retourne à la
correction). Rejouer l'échec réel, sans la marque :

```
node scripts/build.mjs
QA_PREUVE=1 node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts -g QA-01
```

Gravité : **bloquante** (perte ou corruption de données, droit contourné, parcours impossible) ; **majeure**
(résultat faux sans avertissement, contournement coûteux) ; **mineure** (résultat visible et récupérable, texte
inexact).

## QA-01 — Fichier UTF-16 BE lu comme du Windows-1252, sans explication (UC-06)

- **Commit testé** : `7644a5a` (tête de la coordination), Linux, application construite (`dist/`).
- **Étapes** : créer un espace ; section « Import » ; nouveau projet, méthode simple ; choisir un fichier texte UTF-16
  BE avec BOM (`FE FF`), séparé par des tabulations (en-têtes `Intitulé`, `Responsable`, `Échéance`, `Statut`) ;
  « Analyser le fichier ».
- **Attendu** : le fichier est reconnu comme UTF-16 (colonnes lisibles), ou refusé avec une explication qui nomme
  l'UTF-16 (comme le fait le connecteur de tableur d'échange). Jamais une lecture silencieuse dans un autre encodage.
- **Obtenu** : « Détecté : Windows-1252 » ; colonnes nommées `þÿ\0I\0n\0t\0i\0t\0u\0l\0é\0`, `\0R\0e\0s\0p…` (octets
  nuls entre les lettres) ; aucune correspondance proposée ; seul message : « Associez une colonne au titre ». Rien
  n'empêche d'associer une de ces colonnes au titre et d'importer des titres illisibles.
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-01 … » ; cause lue dans `src/core/imports/encoding.ts`
  (`decodeBytes` : seul le BOM `FF FE` est reconnu ; `FE FF` n'est pas de l'UTF-8 valide, donc Windows-1252).
- **Responsable selon le registre** : `UC06.lecture-conversion` → H (clos) ; « vérification de l'UTF-16 de bout en
  bout » attribuée au chantier R, lot R6 (`docs/chantiers/R-noyau.md`).
- **Gravité** : mineure (résultat visiblement illisible, aucune écriture sans action humaine).
- **Rejeu du 2026-09-30 sur `ab8496e`** (assemblage avec R, `746a050`) : le fichier est refusé avec une explication
  qui nomme l'UTF-16 ; critère principal satisfait, marque `test.fail()` retirée. **Sur `c893e7b`** : le fichier est
  lu (colonnes reconnues). Reste : QA-05 (cas ambigu).

## QA-02 — Fichier UTF-16 LE sans BOM lu comme du Windows-1252, sans explication (UC-06)

- **Commit testé** : `7644a5a`, Linux.
- **Étapes** : comme QA-01, avec un fichier UTF-16 LE **sans** BOM.
- **Attendu** : reconnu (octets nuls alternés, motif sans ambiguïté pour un texte à majorité latine) ou refusé avec
  une explication qui nomme l'UTF-16.
- **Obtenu** : « Détecté : Windows-1252 », « Détecté : point-virgule » ; une seule colonne nommée
  `I\0n\0t\0i\0t\0u\0l\0é\0 \0R\0e\0s\0p…` ; aucune correspondance ; même message que QA-01.
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-02 … ».
- **Responsable selon le registre** : comme QA-01.
- **Gravité** : mineure.
- **Rejeu du 2026-09-30 sur `ab8496e`** : refusé avec explication ; marque retirée. **Sur `c893e7b`** : lu. Reste :
  QA-05 (cas ambigu).

## QA-03 — L'écran « Formats pris en charge » annonce « UTF-16 refusé » pour l'import CSV, qui l'accepte (UC-06)

- **Commit testé** : `7644a5a`, Linux.
- **Étapes** : section « Formats pris en charge » ; déplier « Valeurs séparées (CSV) (.csv) : détail et limites » de
  la ligne de l'import (détail « Aperçu sans écriture : encodage et séparateur détectés… »).
- **Attendu** : la limite affichée est cohérente avec l'import, qui lit l'UTF-16 LE avec BOM (« Texte Unicode »
  d'Excel), vérifié par le premier test de `import-utf16.spec.ts` (détecté, accents conservés, import, relance).
- **Obtenu** : « Limite : Une seule table par fichier ; UTF-16 refusé (enregistrer en CSV UTF-8). »
  (`src/core/imports/formats.ts`, texte repris du connecteur, qui lui refuse l'UTF-16).
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-03 … ».
- **Déjà connu** : correction « UTF-16 de la matrice » confiée à la coordination (NOUVEAU-V7-09,
  `docs/chantiers/R-noyau.md` lot R6). Inscrit ici pour la preuve rejouable seulement.
- **Responsable selon le registre** : coordination (`src/core/imports/formats.ts`, déclarations de l'import, EC-45).
- **Gravité** : mineure (texte inexact).
- **Rejeu du 2026-09-30 sur `80c3b04`** (correction de la coordination `f8de8b3`) : la limite affichée est cohérente ;
  marque `test.fail()` retirée.

## QA-04 — Parcours 3 : l'action validée depuis l'assistant n'est pas reliée à la réunion (UC-33, UC-41)

- **Commit testé** : `7aa9666` (tête de la coordination fusionnée), Linux.
- **Étapes** : projet (méthode simple) ; onglet « Réunions » : planifier R-1, étape « Tenue », saisir et enregistrer
  les notes générales ; « Fournisseurs » : régler Ollama (local) vers un serveur simulé local, tester, activer avec
  accord ; onglet de projet « Assistants » : coller les notes de R-1, « Voir les données envoyées », envoyer ;
  valider la proposition « Envoyer le compte rendu aux participants » ; revenir à R-1, étape « Propositions ».
- **Attendu** : parcours 3 de `docs/USE_CASES.md` (« préparer → noter → proposer éléments → valider humainement → même
  action dans toutes les vues ») : l'action proposée par l'assistant à partir des notes d'une réunion est reliée à
  cette réunion (« Éléments produits par cette réunion », provenance), comme une proposition faite depuis les notes.
  Le contrat le prévoit : `providers.run` accepte `sourceItemId`, « objet source facultatif (ex. la réunion), relié
  aux objets créés par validation » (`src/core/contracts/api/providers.ts`).
- **Obtenu** : « Éléments produits par cette réunion (0) — Aucun élément accepté pour l'instant. » L'écran
  « Assistants » n'offre aucun choix de réunion source et n'envoie jamais `sourceItemId`
  (`src/renderer/features/providers/AssistantsTab.tsx`, `input` sans `sourceItemId`) ; l'assistant ne se lance pas
  depuis la réunion.
- **Témoin** : le même envoi fait par l'API avec `sourceItemId` = R-1 relie bien l'action validée à la réunion (test
  « témoin QA-04 », réussi) : seul l'écran manque.
- **Preuve** : `tests/qualite/parcours3-reunion-assistee.spec.ts`, tests « QA-04 … » et « témoin QA-04 … ».
- **Responsable selon le registre** : `UC41.assistants-ia` → M.
- **Gravité** : mineure (l'action est créée et visible dans toutes les vues ; seul le lien à la réunion manque).
- **Clôture (2026-10-05, assemblage `f76fbd98`, correction de M `cae13ed`, « Chantier M : QA-04, réunion source dans
  l'onglet « Assistants » (sourceItemId), e2e », du 2026-09-30)** : l'onglet « Assistants » offre « Réunion source
  (facultatif) » et transmet `sourceItemId`. Le test de Q, marqué jusqu'ici en échec attendu, ne choisissait jamais la
  réunion à l'écran (constat de la coordination, LIV-20261005-0700-Q ; Q n'avait pas repris la correction de M à ses
  intégrations suivantes, constat de Q) : il la choisit désormais (« R-1 — Comité du lundi », les notes remplissent le
  texte envoyé), et R-1 montre l'action validée parmi les éléments qu'elle a produits. Test « QA-04 garde parcours 3 … »
  réussi 3 fois sur 3 sous Linux ; la même garde sans choix de la réunion source échoue (« toContainText »), ce qui
  confirme qu'elle exerce bien le choix fait à l'écran. Marque d'échec attendu retirée ; garde de non-régression.

## QA-05 — Fichier UTF-16 refusé, mais l'écran affiche l'encodage détecté et des lignes de la lecture refusée (UC-06)

- **Première constatation** : `ab8496e` (2026-09-30), UTF-16 BE avec BOM et UTF-16 LE sans BOM à majorité latine :
  refus nommant l'UTF-16 à côté de « Détecté : Windows-1252 ». Ces deux fichiers sont **lus** depuis la tête de R
  intégrée dans `c893e7b` (revue MC11-R-8) : ce cas n'est plus rejouable, le test a été réécrit sur le cas résiduel.
- **Commit testé (cas résiduel)** : `c893e7b` fusionné dans la branche de Q, Linux.
- **Étapes** : « Import », nouveau projet, méthode simple ; fichier texte UTF-16 LE **sans** BOM, tabulations, en-têtes
  et valeurs en cyrillique (`Название`, `Ответственный`, `Срок`, `Статус`, deux lignes) ; « Analyser le fichier ».
- **Attendu** (précisé par la coordination le 2026-09-30, MC12-Q-1, choix réversible) : **un aperçu refusé ne montre
  que le refus** : ni encodage « détecté », ni « N ligne(s) de données (en-tête ligne N) » (0 compris), ni « Le
  fichier est vide : aucune ligne d'en-tête », ni « Associez une colonne au titre ».
- **Obtenu** : alerte « Ce fichier contient des octets nuls : texte UTF-16 non reconnu avec certitude, ou fichier qui
  n'est pas du texte. Il n'est pas lu : enregistrez-le en « Texte Unicode » ou en CSV UTF-8 depuis votre tableur. » ;
  au-dessus : « suivi-cyrillique.txt — 4 ligne(s) de données (en-tête ligne 1) », « Encodage : Automatique (UTF-8) —
  Détecté : UTF-8 », « Détecté : tabulation ».
- **Rejeu du 2026-09-30 sur `7ecc59a`** (avec la correction de R `2f97a94`) : plus d'encodage détecté ; restent
  « suivi-cyrillique.txt — 0 ligne(s) de données (en-tête ligne 0) », « Encodage : Automatique (—) », « Séparateur :
  Automatique (—) », et, dans l'alerte, après le refus « octets nuls », « Associez une colonne au titre (ou, pour des
  mises à jour seulement, à la référence). » et « Le fichier est vide : aucune ligne d'en-tête. ». Le test vérifie les
  quatre points (`expect.soft` : chaque écart est listé).
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-05 … » (`QA_PREUVE=1 … -g QA-05`) ; constat de service
  identique dans la revue `revues/2026-09-30-moment-C-MC11-R.md` (MC11-R-8 : 6 lignes avec son fichier d'essai).
- **Responsable selon le registre** : `UC06.lecture-conversion` et `UC06.assistant` → H (clos) ; livrée à R (lot R6)
  par la coordination (LIV-20260930-2130-Q, option (a) de Q-5).
- **Gravité** : mineure (import bloqué, message juste ; l'affichage autour le contredit).
- **Clôture (2026-10-01, assemblage `b44cce0`, correction de R `0b3ec32`)** : test « QA-05 … » réussi avec et sans
  `QA_PREUVE=1` ; l'aperçu ne montre que le refus : « suivi-cyrillique.txt — aucune ligne lue (voir le problème
  signalé) », encodage et séparateur « Automatique (—) », alerte « octets nuls » seule. Marque `test.fail()` retirée ;
  le test reste comme garde de non-régression.

## QA-06 — Un responsable de projet ne peut pas attribuer les rôles de son projet : « phases.assignRole » évaluée sur l'espace (UC-09, UC-36)

- **Commit testé** : `7ecc59a` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes** : méthode par phases copiée avec deux rôles de projet (« Chef de projet » pilote la phase 1, « Sponsor »
  décide de son jalon) ; projet ; espace d'équipe ; compte Lou avec un rôle copié de « Responsable de projet »,
  attribué sur ce projet ; poste B rejoint sous Lou ; « Phases et jalons », « Personne du rôle « Chef de projet » » :
  « Lou Martin », « Enregistrer ».
- **Attendu** : ADR-R7 (fiche R) : « `phases.assignRole` au catalogue de K : nature `write`, portée projet ». Un
  responsable du projet (lectures et écritures sur ce projet) peut donc attribuer les rôles de ce projet ; l'attribution
  part au point et arrive sur l'autre poste.
- **Obtenu** : alerte « Opération refusée : le compte « Lou » n'a pas la permission « phases.assignRole »
  (phases.assignRole) sur l'espace — aucun rôle attribué à ce compte ne l'accorde. » ; le rôle reste « non attribué ».
  `phases.assignRole` n'a aucune entrée dans `src/core/access/catalog.ts` : elle relève de la règle par défaut (portée
  « espace », accordée seulement par son nom, le groupe `default` ou « toutes les capacités »). Le test unitaire
  `tests/unit/access.test.ts` l'affiche pour information : « sous la règle par défaut : phases.assignRole ». Seul un
  administrateur peut attribuer un rôle de projet.
- **Témoin** : la même attribution faite par l'administrateur sur le poste A est reçue et affichée sur B (test
  « rôles de projet : attribution faite sur un poste (administrateur)… », réussi).
- **Preuve** : `tests/qualite/roles-projet-equipe.spec.ts`, test « QA-06 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh roles-projet -g QA-06`).
- **Responsable selon le registre** : `UC36.comptes-droits` → K (`src/core/access/**`, seul emplacement des précisions
  du catalogue) ; fonction `UC09.roles` → R.
- **Limite déjà écrite** : `docs/STATUS.md` (UC-09, limites : « `phases.assignRole` absent du catalogue de K (en mode
  équipe, seul un administrateur attribue) ») ; guide, chapitre 5 (`docs/guide/05-phases-jalons.md` : « En espace
  d'équipe, seul un administrateur les attribue. ») ; fiche R. Écrit à tort « sans avertissement » au passage 7.
- **Cause précisée (revue MC13-Q)** : la règle par défaut n'accorde la méthode que par son nom, le groupe `default` ou
  « toutes les capacités », et toujours sur l'**espace** : une attribution du groupe `default` ou de la capacité
  `phases.assignRole` **sur le projet** ne suffit pas.
- **Effet associé (revue MC13-Q-2, pour K)** : avec la capacité `phases.assignRole` attribuée sur le projet,
  `access.myPermissions({ projectId })` répond « accordée » pour ce projet, alors que l'appel est refusé « sur
  l'espace » : l'aperçu des permissions contredit la décision pour cette seule méthode.
- **Gravité** : **mineure** (choix réversible de la coordination, MC13-Q-1 : refus explicite, rien d'écrit,
  contournement simple, limite déjà écrite). Gravité « majeure » du passage 7 retirée.
- **Clôture (2026-10-01, assemblage `cde9ca3`, correction de K LK9)** : test « QA-06 … » réussi (Lou, responsable du
  projet, attribue « Chef de projet » par l'écran sur B ; l'attribution arrive sur A, tracée au nom de Lou ; Obs refusé).
  Marque `test.fail()` retirée ; le test reste comme garde de non-régression.

## QA-07 — Proposition acceptée sur un poste, « en attente » puis rejetable sur l'autre, sans écart présenté (UC-34, UC-42)

- **Commit testé** : `b44cce0` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes** : espace d'équipe ; A (Camille, administrateur) crée l'action X « Titre initial », synchronise ; B (Lou,
  responsable du projet) reçoit X, crée une proposition de modification de X (titre « Titre proposé par Lou »),
  synchronise ; A la reçoit. Puis, sans synchroniser : B modifie X (« Titre local de Lou ») ; A **accepte** la
  proposition ; A synchronise, puis B.
- **Attendu** : aucune perte (tenu, voir ci-dessous) **et** un état cohérent de la proposition : sur B, elle devient
  « acceptée » comme sur A et au point, ou l'écart est présenté (conflit ou divergence à arbitrer) ; B ne doit pas
  pouvoir prendre en silence une décision contraire.
- **Obtenu** :
  - B : « 0 opération(s) envoyée(s), 1 refusée(s) par le point, 0 reçue(s) et appliquée(s), 1 reçue(s) non
    appliquée(s) ici » ; journal de B, `received.failed` : `proposals.accept` (Camille) « Proposition périmée : l'objet
    a changé depuis la proposition. Rien n'a été modifié ; rejetez-la ou demandez une nouvelle proposition. » ;
    `divergences: []`.
  - Conflit « même champ » ouvert sur B (`mine` « Titre local de Lou », `theirs` « Titre proposé par Lou ») : tenu. Mais
    avant l'arbitrage, le titre de X sur B est encore « Titre local de Lou », alors que la section des conflits dit
    « L'état du point est déjà appliqué ici ».
  - Après « Garder celle du point » et deux synchronisations : titres convergents ; la proposition reste **« pending »
    sur B**, « accepted » sur A ; aucun conflit ouvert, aucune divergence.
  - Sonde : Lou **rejette** cette proposition sur B : accepté localement ; à la synchronisation, « 1 refusée(s) par le
    point » ; état final : **« accepted » sur A, « rejected » sur B**, aucun conflit ni divergence présentés.
- **Preuve** : `tests/qualite/propositions-deux-postes.spec.ts`, test « QA-07 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh propositions -g QA-07`) ; le parcours voisin (conflit, arbitrage, convergence du
  titre, nouvelle proposition après le refus) réussit.
- **Responsable selon le registre** : `UC42.conflits-c4` et `UC42.synchronisation` → K (rejeu d'une opération reçue
  refusée, présentation des écarts).
- **Rejeu du 2026-10-01 sur `cde9ca3`** (avec LK9) : toujours présente : après l'arbitrage de **chaque** conflit ouvert
  (« Garder celle du point »), proposition « accepted » sur A, « pending » sur B, `divergences: []`. LK9 ouvre désormais
  deux conflits pour ce scénario (QA-08) ; le test arbitre chaque carte, il échoue sur sa propre vérification.
- **Gravité** : majeure (résultat faux : l'onglet « Propositions » de B montre un état contraire à celui de l'équipe et
  permet une décision contradictoire ; seul avertissement : une ligne « reçue, non appliquée ici » du journal de
  synchronisation ; aucune donnée d'objet perdue).
- **Clôture (2026-10-01, assemblage `96e1642` contenant `45e3c65`, correction de K LK10)** : test « QA-07 … » réussi avec et sans
  `QA_PREUVE=1` : statut « accepted » sur A et sur B, `divergences: []`, aucun conflit ouvert après l'arbitrage. Marque
  retirée ; le test reste comme garde de non-régression.

## QA-08 — Deux conflits pour une même divergence ; des choix différents laissent les postes divergents sans signalement (UC-42)

- **Déjà connu** : régression MC14-K-1 de la revue `revues/2026-10-01-moment-C-MC14-K.md` (essais QA07s, QA07m au
  niveau du service). Inscrit ici pour la preuve rejouable dans l'application assemblée (demande de la coordination,
  MC14-Q-1).
- **Commit testé** : `cde9ca3` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes** : scénario de QA-07 (proposition de B acceptée sur A pendant une modification locale de B ;
  synchronisation de A puis de B) ; puis, sur B, choix différents sur les conflits ouverts : « garder la mienne » sur le
  conflit issu de l'acceptation, « garder celle du point » sur l'autre (`sync.resolveConflict`) ; synchronisations B, A,
  B.
- **Attendu** : une divergence (le titre de X) donne **un** conflit ; quels que soient les choix, les postes convergent
  ou l'écart reste présenté.
- **Obtenu** : **deux** conflits `same-field` ouverts sur `title`, aux mêmes valeurs (`mine` « Titre local de Lou »,
  `theirs` « Titre proposé par Lou ») : « Proposition acceptée au point par Camille, non appliquée ici : objet modifié
  sur ce poste depuis sa réception… » et « Conflit : title modifié(s) aussi sur un autre poste depuis votre lecture… ».
  Après les choix mixtes : **A « Titre local de Lou », B « Titre proposé par Lou »**, 0 conflit ouvert, 0 divergence.
- **Preuve** : `tests/qualite/propositions-deux-postes.spec.ts`, test « QA-08 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh propositions -g QA-08`) ; le parcours voisin arbitre chaque carte par l'écran et
  converge.
- **Responsable selon le registre** : `UC42.conflits-c4` → K.
- **Gravité** : majeure (résultat faux sans avertissement : les deux postes gardent des valeurs différentes, aucun
  conflit ni divergence présentés ; contournement : arbitrer les deux cartes de la même façon).
- **Clôture (2026-10-01, assemblage `96e1642`, correction de K LK10)** : un seul conflit pour le titre ; « mine » puis « theirs »
  (deux tests « QA-08 garde … ») font converger A et B sur la valeur choisie. Marque retirée ; le parcours principal
  exige désormais exactement une carte (MC15-Q-2).

## QA-09 — Même proposition acceptée hors ligne sur deux postes avec des valeurs différentes : divergence sans signalement (UC-34, UC-42)

- **Déjà connue** : réserve MC15-K-1 (régression LK10) de la revue `revues/2026-10-01-moment-C-MC15-K.md`, scénario T3b
  (trois postes, au niveau du service). Inscrite ici pour la preuve dans l'application assemblée, à deux postes (B, auteur
  de la proposition, l'accepte lui-même hors ligne).
- **Commit testé** : `96e1642` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes** : X créée sur A, synchronisée ; B propose un nouveau titre de X, synchronise ; A reçoit. Hors ligne : A
  accepte avec « Version de Camille » (`overrides`), B accepte avec « Version de Lou ». Synchronisations A, B, A.
- **Attendu** : les deux postes convergent, ou l'écart est présenté (conflit ou divergence à arbitrer).
- **Obtenu** : A « Version de Camille », **B « Version de Lou »**, 0 conflit ouvert, 0 divergence.
- **Preuve** : `tests/qualite/propositions-deux-postes.spec.ts`, test « QA-09 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh propositions -g QA-09`).
- **Responsable selon le registre** : `UC42.conflits-c4` → K.
- **Gravité** : majeure (valeurs différentes durables entre postes, sans avertissement).
- **Clôture (2026-10-01, assemblage `79f6d36`, correction de K LK11)** : un conflit `same-field` sur `title` (`mine` « Version de
  Lou », `theirs` « Version de Camille ») est présenté sur B ; « theirs » fait converger A et B. Test réécrit en garde
  stricte (MC16-Q-2 : conflit du titre exigé, branche « divergences » retirée), réussi ; marque retirée.

## QA-10 — Proposition rejetée au point mais acceptée sur un poste, ou acceptée deux fois : la décision converge, l'effet non (UC-34, UC-42)

- **Déjà connue** : réserve MC15-K-2 de la revue `revues/2026-10-01-moment-C-MC15-K.md`, scénarios RJ2t, RJ2c, T3e
  (défaut antérieur). Inscrite ici pour la preuve dans l'application assemblée, à deux postes.
- **Commit testé** : `96e1642` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes et obtenu** (après arbitrage de chaque conflit ouvert de B : la valeur du point si le choix existe, sinon
  « prendre acte », puis synchronisations) :
  - **RJ2t** : B propose le passage de X à « En cours » ; A la **rejette** et synchronise ; B, hors ligne, l'**accepte**
    puis synchronise. Seul conflit : `proposal-decision` (« prendre acte »). Statut de la proposition sur B : « rejected »
    (comme au point), mais **X « en_cours » sur B, « a_faire » sur A**.
  - **RJ2c** : B propose une création ; A la rejette ; B l'accepte hors ligne. Seul conflit : `proposal-decision`. L'objet
    « Créée par proposition » **existe sur B seul**, 0 conflit ouvert ensuite.
  - **T3e** : B propose une création ; A et B l'acceptent hors ligne. **Chaque poste garde son propre objet** (identifiants
    différents, aucun n'a celui de l'autre), 0 conflit.
- **Attendu** : l'effet de la décision de l'équipe est le même sur les deux postes (objet dans le même état, objet créé
  présent une seule fois et partout), ou l'écart est présenté avec un choix qui réaligne.
- **Preuve** : `tests/qualite/propositions-deux-postes.spec.ts`, trois tests « QA-10 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh propositions -g QA-10`).
- **Responsable selon le registre** : `UC42.conflits-c4` → K.
- **Gravité** : majeure (objet dans un état ou présent sur un seul poste, sans avertissement après « prendre acte »).
- **Rejeu du 2026-10-01 sur `79f6d36` (correction de K LK11)** :
  - **RJ2t clos** : conflits `proposal-decision` (« prendre acte ») et `transition-invalid` (« theirs ») ; X « a_faire »
    sur A et B. Marque retirée, garde conservée.
  - **RJ2c clos** : conflits `proposal-decision` et `deleted-modified` (« theirs » retire l'objet de B) ; aucun objet sur
    A ni B. Marque retirée, garde conservée.
  - **T3e toujours présent, sous une autre forme** : deux conflits `deleted-modified` sur B ; l'objet propre à B est
    retiré (« theirs ») ; l'objet de A est **signalé** sur B avec le seul choix « prendre acte » (« rejoindre de nouveau
    l'espace le fait venir »). État final : A a son objet, **B n'en a aucun**. Attendu non atteint : un seul objet, le
    même sur les deux postes, ou un choix qui réaligne. Marque conservée.
  - **T3e, rejeu du 2026-10-01 sur `6221106` (LK12, MC17-Q-4)** : même état final (A a son objet, B aucun ; seul « prendre acte »
    offert pour l'objet de A). Le compte rendu de synchronisation de B ajoute désormais, à chaque synchronisation :
    « 1 objet(s) du point absent(s) de ce poste (les opérations reçues sur eux n'y sont pas appliquées ; rejoindre de
    nouveau l'espace les fait venir). ». L'écart est donc dit, mais aucun choix ne réaligne : marque conservée.
  - **T3e clos (2026-10-01, assemblage `20825d9`, K-15 de K)** : l'acceptation de B, refusée par le point, repasse « en attente »,
    puis celle de A est rejouée sur B : **le même objet** (même identifiant) sur A et sur B ; arbitrages faits
    (`reference` : prendre acte ; `deleted-modified` : theirs). Test « QA-10 garde T3e … » réussi ; marque retirée.
    **QA-10 close** (RJ2t, RJ2c, T3e).

## QA-11 — Refus pour droit retiré présenté comme « proposition déjà décidée » (UC-36, UC-42)

- **Déjà connue** : régression MC16-K-1 (LK11) de la revue `revues/2026-10-01-moment-C-MC16-K.md`, essai FB1 (au niveau
  du service). Inscrite ici pour la preuve dans l'application assemblée, à deux postes.
- **Commit testé** : `79f6d36` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes** : A (Camille) crée une proposition de création, synchronise ; B (Lou, responsable du projet) la reçoit. A
  retire à Lou le rôle « Responsable » et lui attribue « Lecture » sur le projet, synchronise. B, hors ligne (droit
  local encore en place), **accepte** la proposition, puis synchronise.
- **Attendu** : refus du point pour **droit retiré** : code `FORBIDDEN`, message sur la permission manquante (comme
  avant LK11) ; aucun message de « décision déjà prise ».
- **Obtenu** : journal de B : `proposals.accept` « refusée par le point », code **`CONFLICT`**, message « Proposition déjà
  décidée au point (une proposition n'est décidée qu'une fois), en sens contraire : la décision de l'équipe est
  appliquée sur ce poste à la réception. » ; conflit `right-removed` ouvert sur B avec ce même message ; la proposition
  est **« pending »** sur A (et au point).
- **Preuve** : `tests/qualite/propositions-deux-postes.spec.ts`, test « QA-11 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh propositions -g QA-11`).
- **Responsable selon le registre** : `UC42.conflits-c4` → K (`authority.ts`, message de refus).
- **Gravité** : mineure (refus correct, rien d'appliqué ni de perdu ; message et code faux, qui orientent mal la personne).
- **Clôture (2026-10-01, assemblage `6221106`, correction de K LK12)** : test « QA-11 garde … » réussi : refus `FORBIDDEN`, aucun
  message de « décision déjà prise », proposition « pending » sur A. Marque retirée ; garde conservée.

## QA-12 — Transition devenue impossible au point, acceptée hors ligne : conflit sans objet ni valeurs, « Garder celle du point » ne réaligne rien (UC-14, UC-34, UC-42)

- **Déjà connue** : réserve MC17-K-1 de la revue `revues/2026-10-01-moment-C-MC17-K.md` (essai TB1b, workflow modifié par
  SQL au point). Inscrite ici avec un scénario réaliste dans l'application : une **migration de méthode** reçue par le
  point avant l'acceptation hors ligne.
- **Commit testé** : `6221106` fusionné dans la branche de Q, Linux, deux instances et un point réel (trousseau).
- **Étapes** : méthode « qualite.tb » 1.0.0 (copie de la méthode simple : toutes les transitions des actions permises) ;
  espace d'équipe, projet sur 1.0.0 ; X créée sur A, synchronisée ; B (Lou) propose le passage de X à « En cours »,
  synchronise ; A reçoit. A importe la version 1.1.0 (actions : seules « À faire » → « Annulée » et retour), **migre le
  projet** (`projects.migrate`), synchronise. B, hors ligne (encore en 1.0.0), **accepte** la proposition, puis
  synchronise ; tout conflit ouvert sur B est arbitré « Garder celle du point » ; synchronisations B, A.
- **Attendu** : le refus du point est présenté sur l'objet X avec ses valeurs (« En cours » ici, « À faire » au point) ;
  « Garder celle du point » remet X à « À faire » et la proposition dans l'état du point.
- **Obtenu** : B : « 1 refusée(s) par le point, 2 reçue(s) et appliquée(s) » ; conflit `transition-invalid`, message « Le
  passage de « À faire » à « En cours » n'est pas prévu par le workflow. », **`entityId` = identifiant de la
  proposition** (pas de X), champ `state` avec `mine: null`, `theirs: null`. Après « Garder celle du point » : 0 conflit
  ouvert ; **X « en_cours » sur B, « a_faire » sur A ; proposition « accepted » sur B, « pending » sur A**.
- **Preuve** : `tests/qualite/propositions-deux-postes.spec.ts`, test « QA-12 … » (`QA_PREUVE=1 sh
  tests/qualite/avec-trousseau.sh propositions -g QA-12`).
- **Responsable selon le registre** : `UC42.conflits-c4` → K (`authority.ts`, `conflictOfRefusal`).
- **Gravité** : majeure (après un arbitrage annoncé comme réalignant, objet et proposition restent différents entre les
  postes, sans avertissement hormis le journal de synchronisation).
- **Rejeu du 2026-10-01 sur `dc65187`** (avec LK13 de K) — **en partie levée** : le conflit désigne désormais X avec ses valeurs ;
  « Garder celle du point » est **refusé** avec un message exact (« Le workflow ne permet pas de revenir ici au statut du
  point (« a_faire ») : prenez acte (le statut de ce poste y reste, non synchronisé). Le passage de « En cours » à « À
  faire » n'est pas prévu par le workflow. ») ; seul « prendre acte » aboutit. **Reste** : X « en_cours » sur B,
  « a_faire » sur A ; proposition « accepted » sur B, « pending » sur A ; 0 conflit ouvert ; les comptes rendus
  suivants de B (« 0 opération(s) envoyée(s), 0 refusée(s) par le point, 0 reçue(s) et appliquée(s). ») ne disent plus
  l'écart.
- **Attendus séparés (décision MC18-Q-1 de la coordination, choix réversible ; MC18-Q-2)** :
  - **QA-12a** — l'écart d'**état de l'objet** que le workflow du poste interdit de réaligner est une limite acceptée,
    **à condition de rester signalé** : attendu, X converge, ou un conflit reste ouvert, ou les comptes rendus suivants
    de B disent l'écart. Obtenu : rien de cela. Marque conservée.
  - **QA-12b** — l'écart de **statut de la proposition** est une anomalie (livrée à K : remise « en attente » au
    branchement K-15) : attendu, même statut sur B qu'au point. Obtenu : « accepted » / « pending ». Marque conservée.
  - Le test arbitre sans lever d'erreur (« theirs » essayé, refus journalisé, puis « prendre acte ») ; chaque attendu a
    son test (« QA-12a … », « QA-12b … »), qui se retournera seul à la correction correspondante.
- **Clôture (2026-10-01, assemblage `20825d9`, LK14 de K)** :
  - **QA-12a** : X reste « en_cours » sur B et « a_faire » au point (limite acceptée, MC18-Q-1), et **chaque compte
    rendu suivant de B le dit** : « 1 objet(s) au statut différent de celui du point (conflit pris en acte, statut non
    réalignable ici). ». Le test exige cette phrase entière, parenthèse comprise, avec le nombre borné (« 1 », jamais « 11 ») et
    suivie de « . » ou « , » (MC19-Q-2 ; MC20-Q-1 ; MC21-Q-1 et MC21-Q-2, le 2026-10-01).
  - **QA-12b** : à la synchronisation, B dit « 1 proposition(s) acceptée(s) ici, refusée(s) par le point : remise(s) en
    attente sur ce poste. » ; proposition « pending » sur A et sur B.
  - Marques retirées ; tests renommés « garde ». **QA-12 close.**

## QA-13 — Conflit de note de réunion ou de rôle : le message de la carte cite la clé brute, identifiant du point compris (UC-42, UC-09)

- **Commit testé** : `0b72e92` (tête de `claude/scr-integration` au départ de COLLAB-S4-PREUVE), Linux, deux instances et un point réel (trousseau).
- **Étapes** : réunion avec un point d'ordre du jour « Budget », synchronisée sur A et B ; A écrit les notes du point, synchronise ; B (qui n'a pas tiré) écrit d'autres notes, synchronise ; écran « Point de synchronisation » de B.
- **Attendu** : le paragraphe de message sous le titre de la carte parle en clair (comme le tableau en dessous : « notes du point « Budget » »).
- **Obtenu** : « Conflit : agenda.<identifiant du point>.notes modifié(s) aussi sur un autre poste… » ; de même « Conflit : generalNotes modifié(s)… » (notes générales) et « Conflit : roles.chef.accountId modifié(s)… » (compte d'un rôle). Le tableau « Valeurs en conflit » et la ligne de l'objet sont lisibles.
- **Constat voisin (non testé, QA-14 proposée)** : pour le compte associé à un rôle, un compte sans la permission « Lister les comptes » (Lou, responsable du projet) voit « un compte de l'espace » des deux côtés : lisible, jamais un identifiant, mais les deux comptes ne se distinguent pas ; la ligne de l'objet dit « attribué à Claire (au lieu de Claire) ».
- **Preuve** : `tests/qualite/equipe-deux-instances.spec.ts`, test « QA-13 … » (`QA_PREUVE=1 sh tests/qualite/avec-trousseau.sh equipe-deux-instances -g QA-13` : échec réel lu, message cité ci-dessus).
- **Responsable selon le registre** : `UC42.conflits-c4` → K (`sync-server/authority.ts:2551`, message de refus ; texte repris par `sync/service.ts`) — à confirmer par la coordination (non modifié par ce chantier).
- **Gravité** : mineure (résultat visible et récupérable, texte technique).
- **QA-13 close (CORR-QA13-14, 2026-10-27, base `650cceed`)** : corrigée **côté poste** (`ConflictsSection.tsx`, `conflictMessage`) : les clés citées par le message du point sont remplacées par les libellés du tableau (« notes du point « Budget » », « notes de la réunion », « compte associé au rôle « chef » »), seulement quand la liste citée est exactement celle des champs du conflit ; le texte du point, le protocole et le journal sont inchangés. Preuve : `tests/unit-web/conflits-libelles.test.ts` (rouge puis vert) ; `sh tests/qualite/avec-trousseau.sh equipe-deux-instances` deux passes, 4 réussis ; capture relue (message « Conflit : notes du point « Budget » modifié(s)… »).
- **QA-14 close (CORR-QA13-14, 2026-10-27)** : sans « Lister les comptes », le poste distingue les valeurs sans rien révéler ni accorder de droit : « un compte de l’espace (le vôtre) » pour le compte courant du poste (état d'accès déjà lu par l'écran), « un autre compte de l’espace » pour l'autre ; le nom reste affiché quand la liste est lisible. Choix réversible (libellés dans `unknownAccountLabels`). Preuve : mêmes essais ; capture relue (« (vide) | un compte de l’espace (le vôtre) | un autre compte de l’espace »). Reste, hors fichiers attribués : la phrase du point « attribué à Claire (au lieu de Claire) » (`core/phases.ts:225`), voir la demande de la fiche.
- **Anomalies QA closes par S4** : aucune des cinq (A2, A3, A5, A6, RV1) ne figurait au registre ; leur preuve exécutée est dans le test « S4 conflits à deux postes … » du même fichier.

## QA-15 — Rejoindre une équipe : l'étape « Choisir mon compte et définir mon code » n'apparaît pas toujours quand l'enregistrement du jeton échoue (UC-36, UC-42)

- **Commit testé** : `a658157` (base `a65815795265be7c1278154cfeeafcc6217b0917`), Linux, deux instances (second poste sans coffre).
- **Étapes** : sur un second poste sans espace, rejoindre une équipe avec un jeton valide ; sans coffre, `sync.join` ouvre l'espace puis refuse d'enregistrer le jeton.
- **Attendu** : l'étape finale « Choisir mon compte et définir mon code » s'affiche (espace d'équipe, aucun compte choisi, comptes sélectionnables).
- **Obtenu** : dans ≈ 17 % des passes (11 sur 67), l'espace s'ouvre sans l'étape ; bandeau « Aucun compte choisi sur ce poste », bouton « Choisir mon compte ».
- **Cause** : `JoinWizard.tsx:79` efface le marqueur de jonction si l'écran est encore monté au rejet ; le démontage dépend de l'événement `workspace.changed` (`App.tsx:36`), sans ordre garanti avec la réponse.
- **Preuve** : `tests/e2e/team-setup.spec.ts:457` en boucle ; détail dans `docs/chantiers/INSTAB-TEAM-SETUP.md`.
- **Responsable selon le registre** : à confirmer par la coordination.
- **Gravité** : mineure (récupérable par « Choisir mon compte », mais parcours guidé de D-50 non garanti ; rend l'e2e instable).
- **Statut** : **corrigée** (branche `claude/corr-qa15-joinwizard`, base `0d9ffaf`). Correction : au rejet de `sync.join`, `JoinWizard.tsx` relit `workspace.current` et `shouldClearJoinPending` (`join-finish.ts`) n'efface le marqueur que si l'espace rejoint ne s'est pas ouvert ; plus aucune dépendance à l'ordre avec `workspace.changed`.
- **Preuve** : `tests/unit-web/join-marqueur.test.ts` (rouge 2/4 avec l'ancien comportement, vert 4/4) ; `team-setup.spec.ts` en boucle : avant 30 passes / 3 échecs (ligne 457), après 40 passes / 0 échec ; `access-code` et `code-defaut-rattrapage` verts.
