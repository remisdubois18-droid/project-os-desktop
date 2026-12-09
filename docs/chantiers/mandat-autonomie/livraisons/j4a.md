# Livraison j4a — absence datée du titulaire d'un rôle du projet, avec ses délégataires prévus par la méthode (mandat D-288, vague 7)

- Branche `claude/mandat-j4a`, base `1362d06fbae6774dc3b57edd9c64d217ba79558a` (branche `claude/mandat-autonomie-cp`), passage au
  registre CH-351. Consigne : `docs/chantiers/mandat-autonomie/consignes/j4a.md` ; cadrage `cadrage/v7-j4.md` (variante A+, lecture M1).
- **Statut : livré** (sur la branche ; à intégrer et vérifier sur le produit assemblé par la coordination).
- Décisions respectées : D-297 (délégataire prévu par la méthode, jamais choisi ; trace nommant délégataire, titulaire et période),
  D-64 (rien n'est effacé ; retrait marqué), D-289 Q4 (deux postes en intégration seulement), D-291 Q25 (aucun compte en V1).
  D-298 et D-301 : **rien ici** (j4b).

## Ce que le chef de projet peut faire

Dans **Étapes et jalons → Rôles du projet**, sur la ligne d'un rôle attribué, Claire ouvre **Absence du titulaire…**, saisit deux dates
et **Enregistre** : la ligne dit « Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») », la note du
point réservé dit « Marie Martin est absente du 10/12 au 20/12 : Luc Petit peut décider à sa place. », l'historique trace l'absence.
**Retirer** la marque « retirée », sans l'effacer.

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| S04-b (absence datée, tracée, gardée) | saisie, refus, garde après réouverture, retrait marqué, changement de titulaire (gardée, sans effet), A+ | unitaire `tests/unit/mandat-j4a-absence.test.ts` (15) ; intégration `tests/integration/mandat-j4a-absence.test.ts` (8, horloge fixée au 15/12/2026) ; e2e `tests/e2e/mandat-j4a-absence.spec.ts` |
| S04-b (connue des autres postes) | absence connue du poste B, même identifiant et même texte partout, retrait répliqué, deux absences concurrentes, même absence déclarée des deux côtés, même absence retirée des deux côtés (conflit présenté et arbitré) | intégration `tests/integration/mandat-j4a-deux-postes.test.ts` (5 ; deux postes et un point réels, en processus ; `replicatedFingerprints` identiques) |
| UC-20 (valider un jalon : délégation du décideur) | note `ApprovalNote` pendant l'absence ; trace de décision « pendant l'absence de … du … au … » (poste seul et délégataire en équipe simulée), identique au point malgré une horloge du point décalée de quatre jours | unit-web `tests/unit-web/mandat-j4a-roles.test.ts` ; intégration poste seul et deux postes ; e2e |
| UC-09 (rôles prévus par la méthode, en lecture) | délégataires prévus lus de la méthode (M1), jamais choisis ; méthode sans délégataire dite | unitaire ; unit-web |

**Non couvert ici** (motif) :
- visa par délégation accepté par le jalon, rôle figé au moment du visa (D-298), date déclarée d'un visa reçu (D-301) → **j4b** ;
- délégataires de visa déclarés au niveau du rôle (variante M2) : non retenue par la consigne ;
- absences de l'agenda personnel (`workcal`) : non reliées (cadrage § 4.4, proposition écartée) ;
- deux postes Windows, écran à deux postes : hors V1 (D-289 Q4) ; Q12 : aucun poste Windows ni fichier Office réel joué.

## Changements visibles (justifiés, testés)

- « Rôles du projet » : bouton **Absence du titulaire…** sur la ligne d'un rôle **attribué**, seulement avec le droit d'attribuer les
  rôles et un projet actif ; liste des absences sous la personne (états « En vigueur », « À venir », « Passée », « Retirée », « Sans effet »)
  avec **Retirer**. Sans absence, la section est rendue **au caractère près comme sur la base**, bouton nouveau mis à part (unit-web,
  rendu relevé sur `1362d06f`) ; sans droit d'écrire, rendu identique à la base.
- Fenêtre « Absence du titulaire » (`Modal` existante) : **Du**, **Au**, **Enregistrer**, **Annuler** ; refus dit dans la fenêtre
  restée ouverte ; Échap la referme et rend le focus au bouton (e2e) ; focus initial sur **Du** (e2e).
- Note d'approbation (sortie, point, clôture) : une phrase de plus **seulement** pendant une absence en vigueur ; rendu identique à la
  base sinon (unit-web, au caractère près).
- Historique : « Rôle « … » : absence de … du … au … », « …, délégataires prévus relus », « … retirée » ; décision prise pendant
  l'absence : fin de résumé « — pendant l'absence de … du … au … ». Les projets sans absence ne changent pas.
- Aucune feuille de style touchée ni ajoutée (classes existantes : `small`, `Modal`, `Button`).

## Règles (une seule implémentation chacune)

- `src/core/domain/role-absence.ts` (nouveau, pur) : `absenceDatesError` (bornes 2000-2999, format, début après fin — même phrase au
  noyau et à l'écran : l'écran réexporte la fonction, `roleAbsenceFormError`), `isAbsenceHolder` (par le compte s'il y en avait un,
  sinon par le nom), `absenceCovers` (bornes comprises), `absenceOn`, `absenceState`, `plannedDelegateRoles` (M1 : union des
  `delegateRoles` des sorties, points et clôture **réservés** dont le rôle est le décideur, dans l'ordre de la méthode), `delegatesAt`
  (relevé A+), textes, forme canonique `canonicalAbsences`.
- Jour local : `dayOfInstant` de `obligations.ts` (règle existante, lue seulement), appliqué à `now()` (heure d'origine au rejeu).
- `phases.ts` : `writeAbsence` (dans la transaction d'`assignRole`), `writeAssignments` (forme canonique unique, rôles triés, absences
  triées par début puis identifiant), `roleViews` (membre `absences` seulement si le rôle en a), `reservedApproval` (`holderAbsence`
  depuis l'absence relevée, A+), `assertReservedDecider` (trace ; **garde EXT-A-7 inchangée**).

## Données, contrat, migration, droit

- Stockage : colonne JSON existante `projects.role_assignments`, forme du cadrage § 4.1 :
  `role_assignments[<rôle>].absences?: [{ id, from, to, holder: { person, accountId }, delegates: [{ roleKey, label, person,
  accountId }], withdrawnAt? }]`. **Aucune migration.**
- **Identifiant d'une absence** (relance 1, C2) : tiré au poste d'origine par `newEntityId()` et porté par l'opération (identifiants
  imposés `createdIds`) ; plus aucun identifiant tiré du contenu.
- Rôle vidé qui garde ses absences (relance 1, C4) : `{ person: null, accountId: null, label, absences }` ; lu comme « non attribué »
  par tous les lecteurs de l'attribution (`assignments`).
- Contrat (ajouts seuls, réponses d'avant égales) : `phases.assignRole.absence?: { from, to, holder, delegates } | { withdraw }`
  (relance 1 : relevé porté par l'appel) ; `ProjectRoleView.absences?`
  (`ProjectRoleAbsenceView[]`) ; `ProjectRoleAbsence`, `RoleAbsenceState`, `ProjectRoleAbsenceView` (types nouveaux) ;
  `MilestoneApprovalView.holderAbsence?`.
- Droit : aucune méthode nouvelle ; catalogue et totaux inchangés (`phases.assignRole` porte l'absence).

## Constat de synchronisation (consigne § 3, zone SD : aucun passage demandé)

> **Remplacé en partie par la relance 1** (section « Relance 1 », C1 à C3) : identifiant tiré à l'origine, relevé porté par
> l'opération, aucune absence refusée au rejeu reçu ; les mêmes dates déclarées sur deux postes donnent **deux** absences, mêmes partout.

- La trace utilise la clé `absences.<rôle>.<absence>` (hors du préfixe `roles.`) : `sync/recovery.ts` ne la lit pas comme une personne.
- Deux absences **différentes** du même rôle écrites sur deux postes : aucune gêne, les deux partout (clés différentes).
- La **même** absence déclarée sur deux postes : même identifiant ; au point, la seconde est un réenregistrement sans changement ; aucun
  conflit, une seule absence partout.
- La **même** absence retirée sur deux postes : conflit `same-field` présenté sur le poste refusé (clé `absences.<rôle>.<id>`, choix
  « Prendre acte »), arbitré ; au rejeu, la marque de l'opération reçue remplace l'autre (l'ordre du point décide), donc les trois
  espaces concordent. En appel direct, retirer une absence déjà retirée reste refusé (« Cette absence est déjà retirée. »).
- Constat : une première version avec la clé `absences.<rôle>` et un identifiant tiré au hasard **divergeait** (absence refusée au
  point gardée sur le poste B, liste additive) ; corrigé par la clé par absence et l'identifiant tiré du contenu, sans toucher `sync/**`.
- Limite écrite (R5 du cadrage) : un poste d'une version antérieure qui réattribue le rôle réécrirait la colonne sans `absences`. Hors V1.
- Limite : `recovery-fields.ts` inchangé ; une absence refusée n'est pas versée au dossier de récupération (la trace reste à l'historique
  du poste).

## Fichiers modifiés

- `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts`
- `src/core/domain/role-absence.ts` (nouveau)
- `src/backend/modules/core/phases.ts`
- `src/renderer/features/projects/PhasesTab.tsx` (`ProjectRoles`, `ApprovalNote`, fenêtre nouvelle `RoleAbsenceDialog` et
  `roleAbsenceFormError` dans le même fichier ; `DecisionDialog` non touché)
- `docs/guide/05-phases-jalons.md` (paragraphe « Absence du titulaire »)
- Relance 1 (extension CH-351) : `src/renderer/features/sync/ConflictsSection.tsx` (`keyLabel` seulement),
  `src/renderer/features/history/journal-labels.ts` (`changeLabel` seulement)
- Essais neufs : `tests/unit/mandat-j4a-absence.test.ts`, `tests/unit-web/mandat-j4a-roles.test.ts`,
  `tests/integration/mandat-j4a-absence.test.ts`, `tests/integration/mandat-j4a-deux-postes.test.ts`, `tests/e2e/mandat-j4a-absence.spec.ts`
- Cette note.

## Commandes exécutées (Linux, historique complet : `git fetch --unshallow origin`, `git cat-file -e 990da057^{commit}` réussi)

| Commande | Résultat |
|---|---|
| Essais neufs sur la base (arbre jetable `git worktree add … 1362d06f`, seuls fichiers d'essai copiés) : unitaire, unit-web, intégration ×2 | **rouges** : 4 fichiers en échec, 16 essais rouges, 2 verts (les gardes « rendu d'avant » : note sans absence, vue sans absence) ; l'unitaire échoue à l'import du module absent |
| e2e neuf sur la base (`node scripts/build.mjs` puis `run-e2e.mjs`, dans l'arbre jetable) | **rouge** : 1 échec (bouton « Absence du titulaire… » absent) |
| `npx vitest run` j4a (4 fichiers) | 35 verts (15 + 7 + 8 + 5) |
| voisins vitest : `mandat-j2b-preuve`, `sm17-obligations`, `mandat-j3-approbation-ecrans`, `mandat-j3b-demande-decision` (unit-web), `mandat-j3-approbation-reservee`, `mandat-j3-rejeu`, `phases`, `recovery-fields-inventory`, `sync-roles-conflits`, `phase-roles`, `access-phase-roles`, `mandat-s05-methode-adaptable` (intégration), avec les 4 j4a | 16 fichiers, **179 verts** |
| `npx vitest run tests/unit/` | 777 fichiers verts, 2 sautés ; **11 494 verts**, 49 sautés, 0 rouge |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` j4a + `fin-b1-roles`, `mandat-j3-go-mep`, `mandat-j3b-demande-decision`, `mandat-l2-preuve-jalon`, `mandat-s05-methode-adaptable`, `mandat-s24a-avis-specialises`, `phase-roles`, `phases`, `pil-champ-personne` `--trace off` | 10 fichiers, **30 verts** (1,8 min) |
| après relecture : unitaire + unit-web j4a ; e2e `mandat-j4a-absence`, `phase-roles`, `fin-b1-roles` (build refait) | 22 verts ; 6 verts |
| `npm run typecheck` | sans erreur (aussi après relecture) |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` (sans `test-results/`) | 3 erreurs, **identiques à la base** (liens de `04-projets-vues.md`, non touché) ; aucune dans le 05 |

## Mutations (une à la fois, rouges, restaurées par `git checkout -- <fichier>`)

| Mutation | Essai qui rougit |
|---|---|
| borne de fin exclusive (`day < absence.to`) | unitaire : 1 rouge (« le 20 accepté ») |
| titulaire de l'absence non comparé (`isAbsenceHolder` toujours vrai) | unitaire + intégration : 3 rouges |
| forme canonique qui perd `absences` au changement de personne | intégration : 1 rouge |
| délégataires lus aujourd'hui au lieu de l'absence (A+) | intégration : 1 rouge (« réenregistrer… ») |
| `clockNow()` au lieu de `now()` pour le jour de la trace | deux postes : 1 rouge (trace différente au point) |

## Commits

- `797c820f62436733172f20ce385c3166f3445047` j4a (4.1, 4.2) : absence datée du titulaire d'un rôle — règle pure, contrat, service
- `3b59bcce976816c09dbe34fd4c7dff40675e1f39` j4a (4.3, 4.4) : écran « Absence du titulaire », réplication à deux postes, guide 05
- `92b571d8190497f166a29b18162f17b547b2a05f` j4a : note de livraison
- `5e24cad2ad97c5f038887fe17be5d5bf83f1e510` j4a : suites de la relecture indépendante
- le commit qui ajoute cette section (hash donné dans le compte rendu de fin).

## Relecture indépendante

Agent en lecture seule, avec le code et les consignes, sans mes conclusions. Il a rejoué les quatre fichiers vitest j4a : tous verts.

**Retenu et corrigé** (commit suivant la note) :
- guide 05 : « un rôle non attribué est refusé dans la fenêtre » était faux (aucun bouton sur un rôle non attribué) ; « listées par
  état » remplacé par « listées par date de début, chacune précédée de son état » ;
- focus après **Retirer** : le bouton disparaît ; le focus revient au bouton « Absence du titulaire… » de la ligne (e2e : vérifié) ;
- en-tête de l'unitaire : le relevé A+ « jamais relu ensuite » est prouvé en intégration, non en unitaire (texte corrigé).

**Non retenu, avec la raison** (écrit dans « Choix à confirmer » ou « Limites ») :
- *Retrait de l'attribution qui ôte les absences de la colonne* (D-64) : gardées dans `data.absences` de la ligne d'historique ;
  garder une entrée de rôle sans personne changerait la forme lue par `reservedApproval`, `evidenceSources`, la reprise
  (`recovery.ts`) et les autres modules. Choix 5, **à trancher avant j4b** (un visa du délégataire ne pourra pas s'appuyer sur une
  absence dont le rôle a été vidé puis réattribué).
- *Un délégataire peut déclarer lui-même l'absence du titulaire* (cadrage § 2.3) : non gardé ; sans effet en V1 (aucun compte). Choix 10.
- *Retrait concurrent : garder la marque la plus ancienne* : essayé d'abord ; **diverge** dans les faits, car le point refuse le second
  retrait comme conflit et le poste refusé garde sa propre marque, plus ancienne, en recevant l'autre. La règle « la marque de
  l'opération reçue remplace » suit l'ordre du point et concorde (essai à deux postes). Limite : si le point acceptait un jour deux
  retraits concurrents sans conflit, la règle serait à revoir.
- *« absente » au féminin* : texte exact de la consigne ; question posée au propriétaire.
- *Même absence déclarée deux fois* : l'historique du poste émetteur dit « absence de … », celui des autres postes et du point « …,
  délégataires prévus relus » ; tables répliquées identiques. Limite écrite.
- *Absence déclarée sur A pendant que B change la personne du rôle* : si le point applique B d'abord, l'opération de A y est refusée
  (« L'absence se déclare pour la personne qui tient le rôle… ») ; chemin non essayé. Limite écrite (R4).
- *Essai unit-web du refus qui ne joue pas l'envoi* : le rendu statique ne joue pas d'événement ; le refus réel dans la fenêtre restée
  ouverte est prouvé par l'e2e. Les props `initial` et `initialError` de `RoleAbsenceDialog` servent à ce rendu.

## Choix de la session, à confirmer

1. **Délégataires prévus (M1)** et **variante A+**, **stockage** dans la colonne JSON, **saisie** par `phases.assignRole`, **trace**
   hors du préfixe `roles.`, **décision** (garde EXT-A-7 inchangée, trace qui cite l'absence), **jamais de motif** : lectures de la
   coordination, appliquées telles quelles.
2. Clé de trace **par absence** (`absences.<rôle>.<absence>`) plutôt que par rôle ; identifiant tiré à l'origine (relance 1).
3. Avec `absence`, l'appel n'écrit que l'absence : `person` doit être le titulaire actuel (sinon refus « changez d'abord l'attribution ») ;
   `accountId` absent = compte gardé ; donné et différent = refus.
4. (Relance 1) Déclarer de nouveau les **mêmes dates** pour le même titulaire, absence non retirée : **refusé** au poste d'origine
   (« Cette absence est déjà déclarée … retirez-la puis déclarez-la de nouveau ») ; la relecture des délégataires passe par retirer puis
   déclarer (un réenregistrement en place dépendait de l'état du poste qui rejoue). Au rejeu, aucune absence n'est refusée pour ce motif :
   deux postes qui déclarent les mêmes dates sans se voir obtiennent deux absences, les mêmes partout. Les absences qui se chevauchent
   sont acceptées ; la première dans l'ordre gardé vaut.
5. (Relance 1, C4) Vider la personne du rôle **garde** ses absences (D-64) : rôle non attribué, absences « sans effet » ; elles revalent
   si la même personne reprend le rôle.
6. Titulaire comparé par le **compte** s'il en avait un à l'enregistrement, sinon par le **nom** (la même personne reliée plus tard à un
   compte garde son absence) ; état « Sans effet » quand le titulaire a changé.
7. Dates écrites « jj/mm » si les deux dates sont de la même année, entières sinon.
8. Trace de décision : citée aussi sur le poste seul (« station ») quand le jour de la décision tombe dans l'absence.
9. Délégataire dont le rôle n'était pas attribué à la déclaration : gardé avec personne nulle ; écran « « Suppléant » (non attribué) » ;
   note du jalon « aucun délégataire prévu n'était nommé quand l'absence a été déclarée ».
10. (Relance 1, C7) En équipe, un compte qui tient un rôle délégataire prévu ne déclare pas lui-même l'absence du titulaire (refus
   `FORBIDDEN` expliqué, au poste d'origine seulement ; retirer reste permis). Sans effet sur un poste seul.
11. (Relance 1) Le relevé (titulaire, délégataires) est **envoyé par l'appelant** tel qu'il le voit et contrôlé au poste d'origine contre
   la règle unique ; un relevé périmé est refusé (`CONFLICT`, « rouvrez la fenêtre »). Au point, seuls les rôles délégataires sont
   contrôlés contre la méthode ; les personnes relevées à l'origine font foi.

## Relance 1 (moment C, consigne `consignes/j4a-relance1.md` sur `116589396`)

| Point | Fait | Preuve |
|---|---|---|
| C1 | Au rejeu reçu (`callInfo().replaySource === 'received'`), aucun contrôle de l'état local : l'absence acceptée par le point est écrite telle que portée par l'opération, même si le titulaire a changé ici (« sans effet ») ; un retrait d'absence inconnue ici n'échoue pas. | deux postes : « C1, A-puis-B » et « C1, B-puis-A » ; mutation MC1 : 5 rouges |
| C2 | Identifiant tiré au poste d'origine (`newEntityId`), porté par `createdIds`. A déclare puis retire, B déclare les mêmes dates : deux absences, mêmes identifiants partout, aucun conflit. | deux postes « mêmes dates (C2) » ; mutation MC2 (identifiant d'après l'état) : 1 rouge |
| C3 | Titulaire et délégataires relevés **envoyés par l'appelant** (`absence.holder`, `absence.delegates`), contrôlés au poste d'origine contre `delegatesAt`, puis portés par l'opération ; la valeur de la trace contient l'absence entière (dates, titulaire, délégataires). | deux postes « C3 » dans les deux ordres ; intégration (relevé périmé refusé, délégataire hors méthode refusé) ; mutation MC3 : 2 rouges |
| C4 | Vider le rôle garde ses absences (personne nulle, même forme canonique) ; Marie → personne → Marie retrouve l'absence. | intégration « changer la personne du rôle, ou le vider » ; mutation MC4 : 1 rouge |
| C5 | Note d'approbation à source unique : délégataires du relevé ; s'ils diffèrent d'aujourd'hui, « Depuis la déclaration de l'absence, le rôle « … » est tenu par … ». Jalon sans délégataire : « … aucun délégataire pour ce jalon ». | unit-web (2 essais) ; unitaire |
| C6 | `keyLabel` : « absence du titulaire du rôle « … » » ; `changeLabel` : « Absence du titulaire du rôle « Responsable du budget » ». Jamais l'identifiant. Les dates sont dans la valeur montrée à côté (`keyLabel` ne reçoit que la clé). | unit-web (2 essais) ; essais existants des libellés : 6 fichiers, 27 verts |
| C7 | En équipe, refus `FORBIDDEN` expliqué pour le compte d'un rôle délégataire prévu ; un autre compte déclare. | intégration « équipe simulée » ; mutation MC7 : 1 rouge |
| C8 | « Saisissez la date de début / de fin » ; jamais « AAAA-MM-JJ » ; bornes `MIN_DATE`/`MAX_DATE` de `workdays.ts` ; état dit une fois ; « relevés », « relus » ôtés des textes visibles ; la fenêtre montre le délégataire prévu avant l'enregistrement. | unitaire, unit-web, e2e (champ vidé) |
| C9 | Cette note : réplication limitée à ce que prouvent les essais ; accès limité ; homonyme (Limites). | — |

**Mécanisme pour les valeurs relevées.** Le mécanisme existant des méthodes répliquées est `journalUnder` avec la liste fermée
`JOURNAL_ADDABLE_KEYS` de `src/backend/api/dispatcher.ts` (`projects.create` : `methodVersion` ; `methods.createDraft` : `methodUid`).
L'employer demanderait d'y ajouter `phases.assignRole`, un fichier hors de ma liste. **Choix retenu sans passage** : la forme de
`rev`. L'appelant envoie ce qu'il voit (titulaire, délégataires), le poste d'origine le contrôle contre la règle unique, et ces
paramètres voyagent tels quels dans l'opération. Aucun délégataire n'est choisi : un relevé qui diffère est refusé. **Passage
facultatif**, si la coordination préfère que le noyau complète lui-même l'opération : `dispatcher.ts`, `JOURNAL_ADDABLE_KEYS`, ajouter
`'phases.assignRole': ['absenceRecord']`. Les paramètres envoyés par l'appelant deviendraient alors facultatifs.

**Accès limité (C9, constat de lecture du code, non essayé ici).** `access/service.ts` (`filterModuleView`, `phases.overview` et
`phases.assignRole`) filtre les contrôles et les décisions d'un compte à lecture partielle, pas `roles`. Un compte qui lit
`phases.overview` d'un projet voit donc toutes les absences de ses rôles, comme il voit déjà les personnes attribuées : dates,
titulaire, délégataires, jamais de motif. Un compte qui ne lit pas le projet n'obtient pas la vue. En V1 (poste seul, D-291 Q25), sans
objet.

**Réplication : ce que les essais prouvent** (`tests/integration/mandat-j4a-deux-postes.test.ts`, 9 essais, deux postes et un point
réels, `replicatedFingerprints` égales dans chacun) :
- absence connue de l'autre poste, retrait répliqué ;
- deux absences différentes écrites en même temps ;
- mêmes dates déclarées sur deux postes (C2) ;
- titulaire changé en même temps, dans les deux ordres (C1) ;
- Suppléant changé en même temps, dans les deux ordres (C3) ;
- même absence retirée sur deux postes : conflit présenté et arbitré ;
- trace de décision identique au point malgré une horloge décalée.

Non prouvé : la méthode du projet migrée sur un poste en même temps qu'une absence est déclarée sur l'autre. Au point, le contrôle
des rôles délégataires pourrait alors refuser l'opération, et le poste d'origine garderait son absence. Limite écrite.

**Commandes de la relance 1**

| Commande | Résultat |
|---|---|
| `npx vitest run` j4a (4 fichiers) | 17 + 11 + 9 + 9 = **46 verts** |
| voisins vitest (mêmes 16 fichiers qu'avant) | **190 verts** |
| libellés : `aud-8-journal-actions`, `code-journal-libelles`, `conflits-libelles`, `g46-journal-integrite-erreur`, `v2-6-journal-genres`, `w4-1-journal-detail-libelles` | 6 fichiers, **27 verts** |
| `npx vitest run tests/unit/` | en cours au moment de ce commit ; chiffre ajouté au commit suivant |
| e2e j4a + 9 voisins (build refait) | en cours au moment de ce commit ; chiffre ajouté au commit suivant |
| mutations MC1, MC2, MC3, MC4, MC7 | toutes rouges (5, 1, 2, 1, 1 essais), restaurées |
| `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | sans erreur ; conformes ; « aucun chevauchement trouvé » |

## Passages demandés à la coordination

- `src/core/access/profiles.ts`, ligne 417, raison de `phases.assignRole` : remplacer par
  « noyau des jalons, l. 396-443 : attribue un rôle de projet à une personne, ou le lui retire (`person: null`), et l'absence datée du
  titulaire ; une part d'affectation, un détail. » (passage facultatif ; aucun essai ne la fige à ma connaissance — à vérifier par la
  coordination avec `equipe-droits-*`).
- `docs/CONTRACTS.md` § 8, ligne proposée :
  `| 2026-12-09 | src/core/contracts/api/core.ts, src/core/contracts/entities.ts (mandat D-288, tranche j4a, CH-351 ; D-297) | phases.assignRole.absence? ({ from, to, holder, delegates } | { withdraw }) ; ProjectRoleView.absences? (ProjectRoleAbsenceView[]) ; types ProjectRoleAbsence, RoleAbsenceState, ProjectRoleAbsenceView ; MilestoneApprovalView.holderAbsence? ; aucune migration (colonne JSON projects.role_assignments) | Additif |`
- `sync/**` : **aucun passage** (constat ci-dessus).
- Essais existants devenus faux : **aucun** trouvé dans les voisins rejoués ni dans `tests/unit/`.

## Phrases du guide pour la coordination

Aucune : le seul guide touché est le 05 (paragraphe « Absence du titulaire », juste avant « Décider un jalon »).

## Ce que j4b devra lire de la forme de données

- `role_assignments[<rôle>].absences[]` : `from`, `to` (bornes comprises), `holder` (comparer par `isAbsenceHolder` avec le titulaire
  d'aujourd'hui), `delegates[]` (personnes et comptes relevés à l'enregistrement, rôle par rôle, à filtrer par les `delegateRoles` du
  jalon qui demande le document), `withdrawnAt` (retirée : sans effet).
- Règle à réutiliser : `absenceOn(holding, day)` et `absenceCovers` de `role-absence.ts`, avec le jour local du visa (`dayOfInstant`).
- Vue : `ProjectRoleView.absences` (avec `state`) ; les écrans `ExpectedDocuments` et `DecisionRequestDialog` la reçoivent déjà par
  `phases.overview.roles`.

## Questions pour le propriétaire

- **Genre des textes imposés** : la consigne fixe « Marie Martin absente du … » et « … est absente … ». Pour un titulaire masculin le
  texte reste « absente ». Choix prudent retenu : le texte exact de la consigne ; une tournure neutre possible serait « absence de Luc
  Petit du … au … ». À trancher.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; Linux seulement.
- Deux postes : en processus, en intégration ; aucun écran à deux postes (D-289 Q4).
- Jour local lu dans le fuseau du processus (R3 du cadrage) : un point dans un autre fuseau peut juger autrement vers minuit ; la trace de
  décision suit l'heure d'origine (`now()`), donc reste la même partout.
- R2 (rétroactivité) : une absence saisie après coup est acceptée ; l'historique en garde la date d'enregistrement.
- (Relance 1) Les deux limites d'historique et de refus au point écrites après la première relecture sont levées : plus de
  réenregistrement en place, aucun refus d'état local au rejeu (essais C1 dans les deux ordres).
- Homonyme sans compte (R6) : un titulaire relevé sans compte est comparé par son nom ; un homonyme sans compte qui prend le rôle
  ferait revaloir l'absence. À reprendre en j4b (visa par délégation).
- `node docs/guide/verifier-guide.mjs` : si `test-results/screens` est présent mais partiel (e2e ciblés), il signale des captures
  absentes ; rejoué sans ce dossier : 3 erreurs, identiques à la base.
- L'export lisible n'a pas les rôles (cadrage § 5) : les absences n'y figurent que par l'historique.
