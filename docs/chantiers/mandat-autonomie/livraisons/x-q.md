# X-Q — chaînes risque → action, risque réalisé → problème, test en échec → réserve, garde du procès-verbal (vague 3, sans CH-RD)

- Mandat D-288, conditions transverses, vague 3 (CH-332). Branche `claude/mandat-x-q`, partie de `0b5c9fbb8`
  (`claude/mandat-autonomie-cp`). Données fictives seulement.
- Lignes du registre : **CH-RA**, **CH-TR**, **S23**, **S22** (en partie : sans courriel au sponsor, Q7), **OUT-1**.
  CH-RD est exclu (phases.ts et PhasesTab.tsx à J3) : la section « Réserves des décisions de jalon » de l'onglet Recette
  est inchangée.
- UC concernés : UC-17 (RAID, risques), UC-15 (actions), UC-16 et UC-25 (recette, procès-verbal), UC-11 en partie
  (matrice de traçabilité).

## Ce qui change (visible)

1. **Onglet RAID — colonne « Traitement »** (sections Risques, Problèmes et Actions ; jamais Décisions) :
   - pour un risque : ses actions reliées (« Actions : A-1 … »), ses problèmes reliés (« Risque réalisé : PB-1 … »),
     sinon « Aucun traitement relié » ;
   - pour une action : « Traite : RQ-1 … » ; pour un problème : « Risque d’origine : RQ-1 … » ;
   - lien lu : `relates` (lien simple existant), dans un sens ou dans l'autre ; aucun genre nouveau.
2. **Gestes du RAID** (dans la cellule d'un risque), seulement si `items.create` et `links.create` sont à « oui » (lus sans
   trace) ET si le projet se modifie (ni clôturé, ni archivé, ni copie) :
   - « Créer une action de traitement » : action reliée au risque, titre « Traitement du risque RQ-1 : … », description =
     origine + mesures du risque (`treatmentFields`) ; ni personne, ni échéance, ni priorité préremplies ;
   - « Le risque s’est réalisé » : problème relié (type coché au Studio), titre du risque, description = origine,
     description du risque, mesures ; le risque **garde son état** (la page le dit) ; le **bouton** disparaît quand un
     problème est déjà relié, mais un geste engagé reste affiché après la relecture des liens (confirmation, phrase
     « Le risque garde son état », « Ouvrir PB-x », « Annuler ») ; après « Annuler », le bouton revient.
3. **Onglet Recette — section « Exécutions en échec »** (seulement s'il en existe une visible) : exécution, cas de test,
   campagne, réserves déjà reliées (avec leur état), et « Ouvrir une réserve » : la réserve naît à l'**état initial** de
   ses statuts (jamais « Bloquante » d'office), reliée à l'exécution (`relates`) et, si la méthode déclare
   `reserves.campaignField`, à sa campagne. Méthode sans ce champ : la page le dit (la réserve compte pour la garde du
   procès-verbal, mais n'apparaît pas dans ses listes).
4. **Geste commun** (`components/linked-create.tsx`) : `items.create` puis `links.create` ; verrou contre le double clic ;
   lien en panne → l'élément est gardé, la page le dit (`role=alert`) et « Relier à nouveau » ne rejoue que le lien ;
   « Annuler » = `items.delete` avec la révision de création (corbeille, restaurable) puis `links.delete` ; un élément
   modifié depuis sa création est gardé, avec son lien (la page le dit). « Annuler » n'apparaît qu'avec `items.delete` et
   `links.delete` à « oui ».
5. **Garde du procès-verbal** (S23) : au clic sur « Procès-verbal », si la campagne a une réserve **bloquante ouverte**
   (état marqué `blocked` ; réserves de la campagne par `campaignMembership`, ou reliées par `relates` à la campagne ou à
   l'une de ses exécutions), la fenêtre de génération ne s'ouvre pas ; un panneau `role=alert` « Procès-verbal favorable
   refusé. » nomme les réserves et offre « Procès-verbal de refus ou d’ajournement » : même fenêtre, phrase du refus en
   tête (« 1 réserve bloquante ouverte (RS-1) : ce procès-verbal ne peut pas être favorable. La décision de refus ou
   d’ajournement reste à écrire par la personne. »). Une réserve levée dans sa fiche fait disparaître le panneau ; le
   procès-verbal s'ouvre alors comme avant. Le bouton « Procès-verbal » reste **désactivé tant que les liens sont en
   cours de lecture** ; si les liens ne sont pas lus (droit absent ou lecture en échec), une phrase le dit sous le tableau
   des campagnes (`PV_NO_LINKS`). Le tableau des campagnes dit à côté de son compte « Réserves ouvertes » les réserves
   reliées **seulement par lien** (« + 1 reliée par lien, dont 1 bloquante »), par la même règle que la garde
   (`linkedOnlyReserves`) : son compte reste celui d'avant (`qualityOverview`, `campaignMembership`).
6. **Matrice de traçabilité** : une réserve ou une action reliée à une **exécution** d'un cas de test compte dans la ligne
   de son exigence (comme les anomalies).

Projets existants : aucune donnée changée, aucune migration. La colonne « Traitement » et la section « Exécutions en
échec » apparaissent d'elles-mêmes (la seconde seulement s'il y a une exécution en échec), avec leur phrase d'explication.
`pvDialogProps` sans réserve bloquante rend exactement la même sortie qu'avant (essai).

## Fichiers

Nouveaux : `src/core/raid/treatments.ts`, `src/core/quality/chains.ts`, `src/renderer/components/linked-create.tsx`,
`src/renderer/features/raid/RaidTreatments.tsx`, `src/renderer/features/quality/FailedExecutions.tsx`,
`tests/unit/mandat-x-q-chaines.test.ts`, `tests/unit-web/mandat-x-q-ecrans.test.ts`,
`tests/integration/mandat-x-q-chaines.test.ts`, `tests/e2e/mandat-x-q-chaines.spec.ts`, cette note.

Modifiés : `src/core/quality/proces-verbal.ts` (`blocking` facultatif), `src/core/quality/traceability.ts` (exécutions),
`src/renderer/features/raid/RaidTab.tsx`, `src/renderer/features/raid/raid-data.ts` (`items.delete` dans `canWrite`,
`loadTreatments`), `src/renderer/features/raid/raid.css`, `src/renderer/features/quality/RecetteTab.tsx`
(`requestProcesVerbal`, `PvRefusal`, section des échecs), `src/renderer/features/quality/quality.css`.

Réutilisé (aucune seconde copie) : `sectionOfType`, `problemTypeKeys`, `resolveRisksConfig` (`treatmentFields`),
`campaignMembership`, `reserveStatus`, `outcomeOf`, `refField`, `byRef`, `pvDialogProps`, `openProcesVerbal`,
`callIfAllowed`, `permissionFor`, `decisionFor`, `canWrite`, `plural`. La règle « réserve bloquante d'une campagne » n'existe
qu'une fois (`pvBlockingReserves`, sur `linkedOnlyReserves`), employée par l'écran et par la garde. Le genre de lien des
chaînes n'est défini qu'une fois : `CHAIN_LINK_KIND` (`core/raid/treatments.ts`), importé par le geste commun (écriture),
`computeTreatments`, `quality/chains.ts` et `raid-data.ts` (lectures) ; `TREATMENT_LINK_KIND`, `RESERVE_LINK_KIND` et
`LINKED_KIND` sont retirés (un essai vérifie qu'aucun autre fichier de la tranche n'écrit `'relates'`).

Contrat : **aucun changement** (`items.create`, `items.delete`, `links.create`, `links.delete`, `links.list` existants).
Migration : **aucune**.

## Vérifications exécutées (Linux)

- Essais rouges d'abord : sur la base `0b5c9fbb8`, les quatre fichiers nouveaux échouent (vitest : 3 fichiers en échec,
  modules absents ; e2e sur une extraction de la base dans le bloc-notes : 3/3 en échec, « Exécutions en échec » et la
  colonne « Traitement » introuvables).
- Après implémentation : vitest des quatre essais nouveaux 50/50 ; e2e `mandat-x-q-chaines.spec.ts` 3/3 (relecture : ce 3/3
  reposait sur une course pour (a) ; voir « Relecture indépendante : reprise »).
- Après la reprise de la relecture : vitest des trois fichiers X-Q 57/57 ; e2e `mandat-x-q-chaines.spec.ts` 4/4, puis
  `--repeat-each 8` 32/32 ; sept mutations nouvelles, chacune rougit un essai, puis restaurée (garde sans liens, échec =
  non réussi, refus sans `blocking`, geste réalisé démonté, bouton actif pendant la lecture, écart non dit, bouton non
  offert montré) ; non-régression vitest raid-*, bao14-*, risks, aud-*-pluriels, onglets-projet-garde, recette-windows-flux,
  restes-d281-recette-versions, conditions-linked, migrations-frozen, aud-4/aud-7-mots + X-Q : 49 fichiers, 604 réussis,
  1 ignoré ; e2e bao14-recette, raid, raid-decisions, raid-rappels, raid-revue, risks, sm30-recette-principale : 33/33 ;
  `npm run typecheck`, `lint:boundaries`, `lint:overlaps` : conformes.
- Mutations (six, chacune rougit au moins un essai, puis restaurée) : lien non posé (8 essais rouges) ; état levé compté
  comme bloquant (5) ; garde ignorée (2) ; annulation d'un élément modifié (2) ; second élément à la reprise (2) ; matrice
  sans les exécutions (2).
- Non-régression (OUT-1) : e2e risks, raid, raid-decisions, raid-revue, raid-rappels, bao12-raci, bao10-marches,
  bao19-sprints, changements, changements-fins, changements-report-budget, changements-report-planning, bao14-recette,
  sm30-recette-principale + le nouveau : 46/46 ; vitest raid-*, bao14-*, risks, aud-*-pluriels, onglets-projet-garde :
  40 fichiers, 276/276 ; `npm run typecheck`, `lint:boundaries`, `lint:overlaps` : conformes.
- Scénario de panne : coupure de `links.create` (pont d'essai) → un seul élément, un seul lien après « Relier à nouveau ».
  Version concurrente : « Annuler » d'un élément modifié depuis → refus du noyau, élément et lien gardés.
- Accès limité (intégration, mode équipe) : Observateur → liens lus, aucun droit d'écrire, aucun appel d'écriture, aucun
  refus inscrit ; compte sans le groupe « Liens » → `links.list` non appelé, phrase sans liste, aucun refus inscrit ;
  écrans : sans `documents.generate` pas de bouton « Procès-verbal » ; copie partielle : section des échecs limitée aux
  réserves lues avec `PARTIAL_TEXT` ; projet clôturé ou archivé : aucun bouton (écran et e2e).

## Relecture indépendante : reprise (2026-12-07)

| Point de la relecture | Suite | Preuve |
| --- | --- | --- |
| **Bloquant S22** : le geste « Le risque s’est réalisé » était démonté dès la relecture du lien (`RaidTreatments.tsx`, `entry.problems.length === 0 && …`) ; confirmation, phrase, « Ouvrir PB-x » et « Annuler » perdus ; e2e (a) instable (3/8). | **Appliqué.** Le geste est toujours monté (même clé) ; `LinkedCreate` reçoit `offered` : non offert, seul le bouton initial est masqué (rien à l'état `idle`), un geste engagé garde son état. e2e (a) rendu déterministe : il attend la relecture (problème dans la colonne et dans la section Problèmes), vérifie la phrase et « Ouvrir PB-1 », clique « Annuler » à l'écran (corbeille, 1 lien retiré, risque inchangé, bouton revenu), recrée, revérifie la phrase après relecture, puis relance l'application. | Rouges d'abord : vitest « réalisé relu : le geste reste monté » et « vue non offerte » ; e2e (a) sur une extraction du commit précédent (`5c2719b8d`) : échec l. 93 (« Élément PB-1 créé et relié à RQ-1. Le risque garde son état » introuvable). Après : e2e 4/4, puis `--repeat-each 8` : 32/32. Mutation « geste démonté » : rouge. |
| Réserve : câblage de la garde (`links: links.data ?? []`) non couvert. | **Appliqué.** Essai d'écran sur l'onglet câblé (arbre rendu de `RecetteTab`, méthode sans `reserves.campaignField`, réserve bloquante reliée seulement à l'exécution) : `pv.open` ne rappelle pas `generate` ; sans le lien, il l'appelle. Nouvel e2e (d), même méthode : « Ouvrir une réserve » → « Bloquante » → « Procès-verbal » refusé. | Mutation `links: []` : rouge (essai d'écran). e2e (d) vert ; rouge sur le commit précédent (l. 247). |
| Réserve : garde ouverte pendant la lecture des liens. | **Appliqué.** `busy` du bouton vrai tant que `links.data === undefined` (hors erreur) ; liens refusés ou en échec : phrase `PV_NO_LINKS` sous le tableau des campagnes (seulement si le bouton est offert). | Essai d'écran (bouton `disabled`, phrase) ; mutation « bouton actif pendant la lecture » : rouge. |
| Réserve : deux comptes divergents (tableau par `campaignMembership`, garde avec les liens). | **Appliqué en partie : l'écart est dit à l'écran.** `campaigns.ts` (`qualityOverview`) n'est pas attribué à la tranche : son compte n'est pas changé. La cellule « Réserves ouvertes » ajoute « + N reliée(s) par lien, dont M bloquante(s) » (`linkedReserveCounts`, même règle `linkedOnlyReserves` que la garde). Aligner le compte lui-même : à décider par la coordination (point ouvert). | Essai unitaire (`linkedOnlyReserves`, `linkedReserveCounts`, aucune réserve comptée deux fois), essai d'écran, e2e (d) ; mutation « écart non dit » : rouge. |
| Réserve : essai peu discriminant sur les exécutions en échec. | **Appliqué.** La fixture a une exécution « à exécuter » et une « abandonnée ». | Mutation `outcomeOf(...) !== 'passed'` : rouge. |
| Réserve : `openProcesVerbal` sans `blocking` non vu hors e2e. | **Appliqué.** Le geste du refus est câblé dans `PvAction.openRefusal` (le panneau l'appelle) ; essai d'écran sur l'onglet câblé : la première note de la fenêtre est la phrase du refus. | Mutation « refus sans `blocking` » : rouge. |
| Réserve : genre `relates` défini trois fois. | **Appliqué.** Une seule source, `CHAIN_LINK_KIND`. | Essai unitaire sur les sources. |

Aucun point refusé.

## Choix de la session, à confirmer

- Lien `relates` (aucun genre nouveau) ; entrée unique par l'onglet RAID (ni fiche du risque, ni onglet Risques).
- « Le risque s’est réalisé » sans transition automatique du risque (Q22).
- S22 sans courriel au sponsor (Q7) : aucune notification envoyée.
- Mesures du risque reprises dans la description de l'élément créé ; action sans personne ni échéance préremplies.
- Réserve créée à l'état initial, jamais « Bloquante » d'office.
- Garde du procès-verbal au point d'entrée (bouton), décision du procès-verbal toujours en texte libre (Q21) : le
  logiciel ne peut pas empêcher qu'on écrive « favorable » dans la fenêtre ouverte par le geste de refus ; la phrase du refus
  y est dite en tête.
- Méthode sans `reserves.campaignField` : la page le dit ; la réserve reliée par `relates` à une exécution compte pour la
  garde, pas pour les listes du procès-verbal.
- Projets existants : la section des échecs et la colonne apparaissent, expliquées.
- « Annuler » = corbeille (restaurable), jamais une suppression définitive.
- Matrice étendue aux réserves et actions reliées aux exécutions.
- Droits lus sans trace (`permissionFor`, `decisionFor`) ; liens par `callIfAllowed` ; les droits `links.*` de la recette
  ne sont lus que s'il existe une exécution en échec visible et si le projet se modifie.
- Sans lecture des liens, aucun geste de chaîne (l'écran ne pourrait pas montrer ce qu'il vient de relier).
- Liens refusés ou lecture en échec : « Procès-verbal » reste offert (la garde compte alors les seules réserves de la
  campagne par son champ), et la page le dit (`PV_NO_LINKS`) ; il n'est désactivé que pendant la lecture.
- Tableau des campagnes : compte « Réserves ouvertes » inchangé, réserves reliées seulement par lien dites à côté
  (« + N reliée(s) par lien, dont M bloquante(s) »).
- Après « Annuler » d'un problème, « Le risque s’est réalisé » est de nouveau offert (aucun problème relié).

## Limites

- Windows, recette humaine et messagerie du sponsor (Q7) non qualifiés ; décision du PV en texte libre (Q21).
- S22 : « suivre l'action et la retrouver au point d'avancement suivant » repose sur l'existant (RAID, rapports) ; aucune
  reprise automatique dans un point d'avancement n'est ajoutée.
- La garde du procès-verbal porte sur ce que le compte lit (éléments et liens) ; un compte qui ne lit pas une réserve ne
  la voit pas compter.

## Phrases du guide pour la coordination

(Phrases revues après la relecture indépendante.)

**Guide 06 (`docs/guide/06-risques-budget.md`), section « RAID : risques, actions, problèmes, décisions »**, après la liste
des colonnes (après « … avec une phrase qui le dit. », vers la l. 46) :

> **Traitement.** La colonne **Traitement** relie risques, actions et problèmes : pour un risque, ses actions et ses
> problèmes reliés ; pour une action, le risque qu’elle traite ; pour un problème, le risque d’origine. **Créer une action
> de traitement** crée une action reliée au risque, avec son titre et ses mesures repris dans la description (la personne
> en charge et l’échéance se choisissent dans la fiche). **Le risque s’est réalisé** crée un problème relié, avec le titre,
> la description et les mesures du risque ; le risque garde son état : passez-le vous-même à l’état voulu (la page le
> rappelle). **Annuler** met
> l’élément créé à la corbeille et retire le lien, sauf s’il a été modifié depuis ; si le lien n’a pas pu être posé,
> **Relier à nouveau** le pose sans recréer l’élément. Ces boutons n’apparaissent que si votre compte peut créer des
> éléments et des liens, sur un projet qui n’est ni clôturé ni archivé ; un compte qui ne lit pas les liens voit une phrase
> à la place de la colonne.

**Guide 05 (`docs/guide/05-phases-jalons.md`), section « La recette »** — après la l. 241 (fin du point « Réserves ») :

> - **Exécutions en échec** : chaque exécution en échec, son cas de test, sa campagne et les réserves déjà reliées.
>   **Ouvrir une réserve** crée une réserve à l’état initial de ses statuts, reliée à l’exécution et, si la méthode relie
>   une réserve à sa campagne, à cette campagne (sinon la page le dit). La rendre bloquante ou la lever se fait dans sa
>   fiche. Le bouton n’apparaît qu’avec le droit de créer des éléments et des liens, sur un projet qui n’est ni clôturé ni
>   archivé.

— après la l. 252 (« … même s’il existe un procès-verbal précédent. ») :

> Si la campagne a une **réserve bloquante** ouverte, **Procès-verbal** n’ouvre pas la fenêtre : un avis nomme les
> réserves et propose **Procès-verbal de refus ou d’ajournement** (la décision reste à écrire par vous) ; levez la réserve
> dans sa fiche pour générer un procès-verbal favorable. Une réserve reliée à la campagne seulement par un lien (méthode
> qui ne relie pas une réserve à sa campagne) compte aussi : le tableau des campagnes l’indique à côté de « Réserves
> ouvertes » (« + 1 reliée par lien, dont 1 bloquante »). Si votre compte ne lit pas les liens du projet, une phrase sous
> le tableau dit que ces réserves ne sont pas comptées.

Et dans le point « Matrice de traçabilité » (l. 243), « les actions et les réserves reliées » peut devenir « les actions et
les réserves reliées (à l’exigence, à un cas de test ou à l’une de ses exécutions) ».

## Points ouverts

- Compte « Réserves ouvertes » du tableau des campagnes : `qualityOverview` (`src/core/quality/campaigns.ts`, l. 232,
  `reserves: countReserves(members.reserves…)`, fichier non attribué à X-Q) ne compte que les réserves de la campagne par
  son champ. Pour aligner le compte lui-même sur la garde, il faudrait y ajouter les réserves de `linkedOnlyReserves`
  (`core/quality/chains.ts`) — mais `chains.ts` importe `campaigns.ts` : la règle devrait alors descendre dans
  `campaigns.ts`. En attendant, l'écart est dit à l'écran.
- Q7 (messagerie du sponsor), Q21 (décision structurée du procès-verbal), Q22 (risque réalisé : transition du risque) :
  non répondues ; choix prudents ci-dessus.
- Faut-il aussi offrir le geste depuis la fiche du risque ou l'onglet « Risques » (cartographie CH-RA) ? Fichiers non
  attribués (`RisksTab.tsx`, `ItemEditor.tsx`) : non fait.
