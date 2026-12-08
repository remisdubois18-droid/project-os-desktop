# Relance 1 de la tranche ch-rd-m (moment C, D-294 et D-295)

La coordination a fait une relecture indépendante en lecture seule de `b9890717b`. Verdict : « prête avec corrections », aucun
constat bloquant dans le code.

Points vérifiés et conformes :
- les onze versions neuves : différence avec leur source limitée à la version, au type « Réserve », au jeu de statuts « Suivi des
  réserves » et au bloc qualité ; aucune version existante modifiée ; formats gardés ;
- `library/index.ts`, `builtin/phases.ts` et `builtin/index.ts` ; installation d'office de la 1.4.0 ;
- l'avis d'un projet existant (`newerFollowable`, `followUpgradeHint`, `readUpgradeHint`) : lectures seules, geste nommé exactement comme
  l'écran de migration ;
- empreintes, `ECARTS.md`, attentes changées limitées aux nombres, listes et empreintes ;
- règles du produit ; aucun chevauchement avec id-mono.

Tu restes sur `claude/mandat-ch-rd-m`, avec les mêmes règles (`consignes/COMMUN.md`). La branche du mandat contient désormais id-mono
(`newId` croissant dans une même milliseconde) : ne la fusionne pas dans la tienne.

**Appliqués par la coordination sur l'assemblage (ne les fais pas sur ta branche)** : tes six passages (`sm16-diff-reference`, `a2-methodes-document`,
`methods`, `sm02-espace-reference`, `sm11`, `sm21`, `sm34`, `audit-lignes-poste`, `sm35-signature-methode`). Pour `sm35`, la relecture a
relevé que l'empreinte `AVANT_LOT.v2` part aussi de `phasesMethod` (`tests/helpers/journal-technique.ts`) : la coordination le traite.

## Décision nouvelle du propriétaire : D-295

Question posée : une réserve comptait dans l'avancement (une réserve ouverte faisait baisser le pourcentage du tableau de bord, du
portefeuille et des points d'avancement), alors que l'action qui la lève compte déjà. Réponse, mot pour mot : « Non, l'action suffit
(Recommandé) ».

**Attribution étendue pour cette relance (CH-342)**, en plus de tes fichiers :
- `src/core/domain/cockpit.ts` (`typeProgress` et un prédicat unique « compte dans l'avancement » seulement) ;
- `src/core/portfolio/indicators.ts` (calcul de l'avancement seulement, environ l. 135 : `work`) ;
- tout autre calcul d'avancement que tu trouves (par exemple les nombres d'éléments terminés et ouverts des documents générés,
  repris par l3-5c) : **nomme-le dans ta note avant d'y toucher**, et limite-toi au même prédicat ;
- leurs essais : cas ajoutés, et attentes rendues fausses par D-295 seulement.

## À faire

**R1. Une réserve ne compte pas dans l'avancement (D-295).**
- Un prédicat unique du noyau (par exemple `countsInProgress(def, type)` dans `cockpit.ts`) : un type compte s'il a des statuts, s'il ne
  porte ni l'usage risque ni l'usage coût (règle d'aujourd'hui), **et s'il n'est pas le type réserve de la méthode**
  (`resolveQualityConfig(def).config?.reserves?.typeKey`). La règle vaut pour toute méthode qui déclare un type réserve, fournie ou faite
  au Studio.
- Employé par `typeProgress` (tableau de bord, mesures des points, communications) et par le portefeuille (`indicators.ts`), et par tout
  autre calcul d'avancement trouvé (CH-12 : une seule règle).
- Inchangé : la réserve « Bloquante » reste dans les blocages ; la Recette, les listes, les retards et les rappels ne changent pas.
- Les points d'avancement déjà enregistrés gardent leurs valeurs figées.
- Essais : unitaire (le prédicat, avec une méthode fournie et une méthode du Studio), intégration (tableau de bord et portefeuille d'un
  projet avec une réserve ouverte : même pourcentage qu'avant sa création ; la réserve bloquante reste dans les blocages), mutation
  (prédicat sans la clause réserve).
- Guide 05 (§ « Méthodes fournies » et « La recette ») : une réserve ne compte pas dans l'avancement ; l'action qui la lève compte ; une
  réserve « Bloquante » compte dans les blocages.

**R2. Effets à dire dans le guide 05 et la note.**
- Un projet actif encore en `builtin.phases` 1.3.0 affiche « La version 1.4.0 existe… » et le bouton de migration.
- Une copie de la « Méthode par phases » faite au Studio part désormais de la 1.4.0, avec le type « Réserve » et le bloc qualité.

**R3. Note.**
- Nombre de cas de l'essai unitaire : 42 à la tête, pas 44.
- Capture `12-phases` : dis qu'elle a été revue (et ce qu'elle montre).
- Écris honnêtement que les cas d'écran (unit-web) et l'e2e de l'étape 3 n'ont pas été écrits rouges d'abord.
- Passage 6 (`sm35`) : complète-le (empreinte v2 aussi), même si la coordination le traite.

**R4. Non bloquants.**
- `phases.spec` : le commentaire dit « rien créé » ; ajoute l'assertion (aucune réserve ni action créée après « Ne rien suivre »).
- Ordre de `BUILTIN_METHODS` (1.4.0 juste après l'alias, convention A2) : garde-le, et dis-le dans la note.

## Fin

1. Rejoue tes essais, les voisins de ta consigne, plus `cockpit-*`, `portfolio-*`, `mandat-l3-5c-*`, `reports-*` et les essais du tableau de
   bord ; les suites complètes unit, unit-web et intégration avec l'historique complet ; `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps` ; ton e2e, `phases`, `mandat-ch-rd-reserves`, `mandat-l3-5c-portefeuille`, `bao-16-tableau-de-bord`.
2. Ajoute à ta note une section « Relance 1 ».
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
