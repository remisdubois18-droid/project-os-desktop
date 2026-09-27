# Chantier CTRL — Contrôle des chevauchements entre chantiers

- **Branche** : `claude/youthful-brown-6f5hvz` (créée depuis `origin/claude/cool-curie-c6snmd` ; coordination
  `1e7af4f` fusionnée)
- **Session** : `session_01BSSctPtZnNSbC9rsWRW8X1`
- **Mission** : contrôler les chevauchements entre chantiers (fonctions développées deux fois, responsabilités
  ambiguës, fichiers attribués à plusieurs sessions, statuts contradictoires) et installer un contrôle permanent.
  Ce chantier ne développe aucune fonction de l'application et n'attribue rien : il propose, la coordination décide.
- **Dépend de** (lecture seule) : fiches de `docs/chantiers/`, `docs/STATUS.md`, `docs/chantiers/README.md`,
  `docs/coordination/`, branches des chantiers, code et tests de l'assemblage.

## Fichiers attribués (seuls modifiables)

- `docs/chantiers/controle/**` (registre des responsabilités, procédure, audit, alertes, message, cette fiche)
- `scripts/controle/**` (contrôle automatique et ses déclarations de types)
- `tests/unit/controle*.test.ts`, `tests/integration/controle*.test.ts`

Aucun contrat, registre de modules, fichier de la coordination (`CLAUDE.md`, `README.md`, `docs/STATUS.md`,
`docs/chantiers/README.md`, `docs/coordination/**`, `package.json`) ni fichier d'un autre chantier n'est modifié :
les changements nécessaires sont les questions CTRL-1 à CTRL-10 ci-dessous.

## Résultats livrés

1. Audit daté des chevauchements, classé par urgence, avec preuves : `audit-2026-09-27.md`.
2. Registre des responsabilités (un responsable par fonction, chevauchements connus CH-01 à CH-22) :
   `REGISTRE_RESPONSABILITES.md` (distinct du registre des décisions `docs/coordination/REGISTRE_DECISIONS.md`).
3. Procédure obligatoire en trois moments et consigne de l'agent de revue indépendant : `PROCEDURE.md`.
4. Contrôle automatique et tests : `scripts/controle/check-overlaps.mjs`, `scripts/controle/overlaps-lib.mjs`,
   `tests/unit/controle-chevauchements.test.ts`, `tests/integration/controle-chevauchements.test.ts`.
5. Alertes immédiates (`alertes.md`) et message au coordinateur (`MESSAGE-COORDINATEUR.md`).

## Demandes au coordinateur

Pour toutes : `Répondant attendu : coordination`, `Pris en charge par : aucune`, `Posée par : chantier CTRL — session
session_01BSSctPtZnNSbC9rsWRW8X1 — branche claude/youthful-brown-6f5hvz — commit 42a887a (CTRL-10 : 5aad48c) —
2026-09-27T00:35Z (CTRL-10 : 00:50Z)`,
`Session destinataire : session_01DicSTsgHcvBZyier39WbgU` (la coordination applique : ces fichiers sont les siens),
`Réponse en vigueur : aucune`, `Historique des réponses : aucune`. Aucune ne bloque ce chantier.

### CTRL-1 — Tableau des chantiers à mettre en accord avec les branches
- Statut : en attente d'une réponse
- Question exacte : « Peux-tu corriger les états du tableau de `docs/chantiers/README.md` et y ajouter le chantier CTRL ? »
- Contexte : A, C, D, E, F sont « intégré » alors que leurs branches portent 6, 3, 3, 1, 6 commits non intégrés ;
  G et H « lancé » alors qu'ils ont rendu leur compte rendu final ; la ligne Coordination revendique encore
  « Studio (B-3, UC-08, UC-11) », dont les fichiers sont à G ; la suite de E-3 dit « retenue pour une vague
  ultérieure » alors que G l'a réalisée (demande E-9).
- Options : (a) états « intégré (`…`) ; relance à intégrer (`tête`) » et ligne `CTRL — Contrôle des chevauchements |
  controle/FICHE.md | claude/youthful-brown-6f5hvz | session_01BSSctPtZnNSbC9rsWRW8X1` (recommandé) ; (b) laisser en
  l'état (le contrôle continuera de le signaler).
- Bloqué : rien. Peut continuer : tout.

### CTRL-2 — Deux règles communes
- Statut : en attente d'une réponse
- Question exacte : « Acceptes-tu d'ajouter ces règles à `docs/chantiers/README.md` ? »
- Contexte : le doublon B / G (CH-01) a été repéré par le propriétaire, pas par une règle ; la coordination a modifié
  des fichiers de chantiers actifs sans l'annoncer (CH-04, CH-18) ; la demande E-7 n'a jamais atteint F (CH-10).
- Options : texte proposé — « 9. Contrôle des chevauchements : avant de lancer ou relancer un chantier, d'élargir un
  périmètre ou d'intégrer une branche, la coordination applique `docs/chantiers/controle/PROCEDURE.md` (contrôle
  automatique et revue indépendante en lecture seule). Un chevauchement non résolu bloque la partie concernée, pas le
  reste. » ; « 10. Un chantier n'élargit jamais seul son périmètre ni ne reprend une fonction d'un autre chantier :
  il le demande. Toute modification des fichiers d'un chantier actif est annoncée dans le journal de sa fiche ; toute
  demande qui vise les fichiers d'un autre chantier est recopiée dans la fiche du destinataire. »
- Bloqué : rien. Peut continuer : tout.

### CTRL-3 — Lettres de modules de `docs/ANALYSE.md` §4
- Statut : en attente d'une réponse
- Question exacte : « Peux-tu annoter le tableau des modules de `docs/ANALYSE.md` §4 ? »
- Contexte : il nomme « G — Extensions, fournisseurs, IA, transcription (UC-38, 40, 41, 31) » et « H — Droits,
  portefeuille, import, connecteurs, collaboration (UC-36, 21, 06, 39, 42) » (et E, F autrement que les chantiers
  réels) ; c'est l'origine de UC-36 attribué à H dans `STATUS.md` jusqu'à `0f3b248`.
- Options : phrase proposée sous le tableau — « Les lettres A à H de ce tableau désignent des modules de
  planification de la vague 0, pas les chantiers réels de `docs/chantiers/` ; responsables actuels :
  `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`. »
- Bloqué : rien. Peut continuer : tout.

### CTRL-4 — `docs/STATUS.md` : responsable de UC-11 et sens de la colonne
- Statut : en attente d'une réponse
- Question exacte : « Peux-tu remplacer « Coordination / B » pour UC-11 et préciser le sens de la colonne
  « Responsable » ? »
- Contexte : B est clos, l'éditeur de formules est à G ; plusieurs lignes portent deux responsables (UC-07 à UC-13,
  UC-33, UC-37) ; les tranches G et H décrivaient un état déjà dépassé à leur écriture (faire `git fetch` avant).
- Options : (a) colonne renommée « Réalisé par » et renvoi au registre pour le responsable actuel (recommandé) ;
  (b) un seul responsable actuel par ligne.
- Bloqué : rien. Peut continuer : tout.

### CTRL-5 — Consigne commune dans `CLAUDE.md`
- Statut : en attente d'une réponse
- Question exacte : « Acceptes-tu d'ajouter une ligne à la section « Construction » de `CLAUDE.md` ? »
- Contexte : `CLAUDE.md` est lu par toutes les sessions ; la procédure n'est efficace que si chacune la connaît.
- Options : ligne proposée — « Avant de lancer, d'élargir ou d'intégrer un chantier, applique la procédure de contrôle
  des chevauchements (`docs/chantiers/controle/PROCEDURE.md`) ; chaque fonction a un seul responsable, inscrit au
  registre (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`) ; cherche aussi dans les branches non intégrées
  avant d'affirmer qu'une fonction manque. »
- Bloqué : rien. Peut continuer : tout.

### CTRL-6 — Lignes « UC » des fiches G et E
- Statut : en attente d'une réponse
- Question exacte : « Peux-tu compléter les lignes « UC » des fiches G et E ? »
- Contexte : G possède tous les fichiers du Studio mais sa ligne UC ne cite ni la maintenance du Studio v1 (UC-07,
  UC-09, UC-10, UC-12) ni les blocs de modules (UC-17, UC-18, demande E-3) ; E possède les encarts du tableau de bord
  (UC-15) écrits dans ses dossiers. Le contrôle le signale (`UC_HORS_FICHE`).
- Options : G — « + maintenance du Studio v1 (UC-07, UC-09, UC-10, UC-12) ; blocs de modules (UC-17, UC-18) » ;
  E — « + UC-15 (encarts du tableau de bord) ».
- Bloqué : rien. Peut continuer : tout.

### CTRL-7 — `docs/coordination/LIVRAISONS.md` et `ECARTS.md`
- Statut : en attente d'une réponse
- Question exacte : « Peux-tu consigner les relances de A, C, E et F et corriger EC-19 ? »
- Contexte : A, C, E, F y sont « clos, intégré » alors que leurs relances sont poussées et non intégrées ; seules
  celles de B et D figurent dans « Relances hors coordination » ; EC-19 dit la performance du portefeuille « non
  mesurée » alors que F l'a mesurée jusqu'à 30 000 objets (`6ca730b`, note `f0b87df` § 4).
- Options : consigner les relances (commits et objet) et fermer EC-19 par l'intégration de la mesure de F (CH-21).
- Bloqué : rien. Peut continuer : tout.

### CTRL-8 — Contrôle statique dans `npm run check`
- Statut : en attente d'une réponse
- Question exacte : « Acceptes-tu d'ajouter deux scripts à `package.json` ? »
- Contexte : le mode `--statique` (registre, fiches, suivi, sans git) échoue seulement sur un chemin attribué à deux
  chantiers actifs ou une fonction à deux responsables ; vérifié : code 0 sur l'état actuel.
- Options : `"lint:overlaps": "node scripts/controle/check-overlaps.mjs --statique"`, inséré dans `check` après
  `lint:boundaries` ; `"overlaps": "node scripts/controle/check-overlaps.mjs"` pour les moments A, B, C.
- Bloqué : rien (le contrôle se lance déjà par `node`). Peut continuer : tout.

### CTRL-9 — Commandes dans `docs/DEVELOPMENT.md`
- Statut : en attente d'une réponse
- Question exacte : « Peux-tu ajouter les deux commandes au tableau de `docs/DEVELOPMENT.md` ? »
- Contexte : suite de CTRL-8.
- Options : `npm run lint:overlaps` (registre et fiches, sans git, dans `check`) ; `npm run overlaps` (contrôle
  complet avec branches et fusions à blanc, après `git fetch`).
- Bloqué : rien. Peut continuer : tout.

### CTRL-10 — Responsable des fichiers du Studio après l'intégration de G
- Statut : en attente d'une réponse
- Question exacte : « Qui possède désormais les fichiers du Studio (`src/core/studio/**`, `src/renderer/features/studio/**`) ? »
- Contexte : G est intégré (`89561c8`) et n'a plus de travail en attente ; restent à faire dans ces fichiers : le
  défaut résiduel de CH-02 (`moveFieldToSection` et `forgetField` produisent des sections vides refusées par le
  contrat, test qui le consacre), le branchement de l'exemple « Réunions » de C (CH-09), et les parties Studio des
  écarts EC-10 (`projectForm`) et EC-11 (`TransitionDef.typeKeys`). Sans responsable désigné, le risque est de voir
  la coordination et un futur chantier y travailler en même temps (comme B, G et la coordination avant le 23:47).
- Options : (a) relancer G pour ces quatre points (moment A de la procédure) ; (b) un nouveau chantier « Studio 3 » ;
  (c) la coordination, en l'inscrivant au registre et en déclarant G clos.
- Bloqué : CH-02 et CH-09 (partie Studio). Peut continuer : tout le reste.

## Journal

- 2026-09-27 00:10 UTC — alertes A-1 à A-3 poussées (`b9f05e2`) : tests de G et H bâtis sur des méthodes fournies
  retirées, conflit de F, CSV de H.
- 2026-09-27 00:25 UTC — contrôle automatique, registre et tests (`6761ff4`) ; coordination `63c344c` fusionnée.
- 2026-09-27 00:35 UTC — audit, procédure, message (`7e5e5e3`) ; coordination `1e7af4f` fusionnée (`42a887a`) ;
  registre aligné sur `docs/coordination/` (écarts EC, protocole des questions) ; questions renumérotées CTRL-n pour
  éviter la collision avec les questions C-1 à C-5 du chantier C.
- 2026-09-27 00:50 UTC — coordination `0f3e73a` fusionnée (`5aad48c` : G intégré, réponses H-3 et H-5) ;
  `npm run verify` sur cette branche : 36 fichiers / 345 tests, 25 parcours e2e, code 0 — preuve indépendante de
  l'intégration de G ; CH-01 et CH-03 passés à « résolu » ; faux positif de fusion croisée (intégration partielle de
  D) corrigé, test d'intégration qui échoue avec l'ancienne méthode ; question CTRL-10.
- Vérifications : voir l'audit, § 6.
