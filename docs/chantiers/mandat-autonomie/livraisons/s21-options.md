# Livraison s21-options — comparer côte à côte deux options d'une demande urgente, sans rien écrire avant la décision (mandat D-288, vague 8)

- Branche `claude/mandat-s21-options`, base `5e40bbc290206923873307c606a75af15d54bc79` (branche `claude/mandat-autonomie-cp`), consigne
  `docs/chantiers/mandat-autonomie/consignes/s21-options.md`, passage au registre CH-367.
- Lignes couvertes : **S21** (situation 21) ; UC-15, UC-16.
- Décisions suivies : D-288 (développement et vérification, données fictives), D-290 Q10 (l'effet d'une économie reste choisi après la
  décision, x-d2), D-292 (une tranche = une conversation). Rien n'est écrit avant la décision d'une personne.
- Relance 1 (moment C, consigne `consignes/s21-options-relance1.md`, verdict de la coordination « prête avec corrections ») : traitée,
  voir « Relance 1 » plus bas. Extension d'attribution : `src/core/stakeholders/recommended.ts`, fonction `recommendedRaci` seulement.
- Statut : **livré sur la branche, non intégré**. « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination.

## Ce que le chef de projet peut faire

Dans **Impacts et fins réelles**, la section nouvelle **Comparer deux options** : Claire choisit **Option A** et **Option B** parmi les
demandes de changement du projet et lit côte à côte, comme si chacune était approuvée, ce que chaque option repousse, ce qu'elle coûte,
qui l'approuve et ce qui manque pour décider. Rien n'est écrit ; la décision reste la transition de la demande sur sa fiche, et l'option
approuvée suit ensuite le report existant.

Situation 21 jouée (e2e) : A « Décaler la recette de deux semaines » (+10 jours de travail, liée à la recette du 13 au 17/10/2031, suivie du
jalon « Mise en service » du 20/10/2031), B « Renfort externe » (+8 000 €, enveloppe 50 000 €) :

| Question | Option A : C-1 | Option B : C-2 |
|---|---|---|
| Décision | À décider (« En instruction ») : transition « Approuver » sur sa fiche. **Ouvrir C-1 pour décider** | idem pour C-2 |
| Effet sur le planning | 2 éléments repoussés : A-1 (+ 10 j), D-1 (+ 9 j). | Impact sur le délai nul : rien ne bouge. |
| Jalons repoussés | D-1 au 31/10/2031 (+9 jours de travail). | Aucun. |
| Fin du projet | 20/10/2031 → 31/10/2031 (+9 jours de travail). | Inchangée : 20/10/2031. |
| Effet sur le budget | Aucun effet sur le budget. | +8 000 € : ligne nouvelle « Changement C-2 : Renfort externe ». |
| Prévu et enveloppe | Aucun écart. | Prévu du projet : +8 000 €. Enveloppe : 50 000 € → 58 000 € |
| Qui approuve | Marie Martin (« A » de la matrice RACI) | Marie Martin (« A » de la matrice RACI) |
| Ce qui manque pour décider | Rien : l'option peut être décidée. | Rien : l'option peut être décidée. |

Au-dessus du tableau, une phrase (zone `role="status"`) dit l'état de la décision, lu du statut des deux demandes :
- les deux en attente : « Rien n’est écrit tant qu’aucune option n’est approuvée. Décidez sur la fiche de la demande ; l’option approuvée
  suit ensuite le report existant. » ;
- A approuvée, B encore en instruction (relance 1, au conditionnel) : « C-1 est approuvée ; C-2 reste « En instruction ». Si C-2 était une
  autre option de la même demande, rejetez-la sur sa fiche pour garder la trace « non retenue ». » (le bouton **Ouvrir C-2 pour décider**
  reste offert) ;
- A approuvée, B rejetée : « C-1 retenue ; C-2 non retenue (trace : son statut « Rejetée »). » ;
- les deux approuvées : « Les deux demandes sont approuvées. Si elles étaient deux options de la même demande, vérifiez la décision sur
  leurs fiches ; rien n’est choisi à votre place. » ;
- les deux rejetées ou annulées : « Aucune option retenue : les deux demandes sont rejetées ou annulées. ».

Ce qui manque est dit en mots : impact sur le délai ou sur le coût non chiffré ou non réglé pour ce type, impact décimal (« à donner en
jours de travail entiers »), éléments concernés à lier, jours de l'équipe non lus, budget qui ne suit pas le prévu, personne qui approuve
non désignée. Sans lecture des éléments concernés : « Les éléments concernés ne sont pas lus pour votre compte : les options ne sont pas
comparées. ». Même demande choisie deux fois : « Choisissez deux demandes différentes. ». Moins de deux demandes : « Il faut au moins deux
demandes de changement pour comparer des options. ».

## Règles (une seule implémentation chacune, CH-12)

- **Règle pure** `compareOptions` (`src/core/changes/report-plan.ts`) : pour chaque option, **comme si elle était approuvée**, le plan du
  report par `planChangeReport` tel quel ; l'effet au budget par `budgetReportAmount`, `envelopeRaiseOf` (hausse) et `savingAmount`
  (économie, jamais une ligne) tels quels ; les jalons repoussés (pas du plan dont l'élément est un jalon) ; la fin du projet (fin la plus
  tardive des éléments datés non annulés) avant et après, l'écart compté en jours de travail de l'équipe (`countWorkdays`) ; ce qui manque ;
  la décision lue du statut, jamais déduite (catégorie `done` : retenue ; `cancelled` : non retenue, tracée par ce statut et son motif ;
  une demande encore en attente face à une option approuvée : `other_approved`, dite au conditionnel, jamais « non retenue »). Aucune
  décision n'est prise ici.
- **Même entrée que l'aperçu seul** : `planInputOf` (`report.ts`) sert désormais à `reportPlanOf` (aperçu seul, inchangé) et à `compareOf`
  (comparaison) : éléments et dépendances du modèle du Gantt, jours de chaque personne, jours de l'équipe. Le budget suit `budgetReportSetup`
  et `envelopeValueOf`, comme l'aperçu du report au budget.
- **Rôle qui approuve** : la lettre « A » (« Approuve et rend compte ») de la matrice RACI de la demande, lue par `computeRaciMatrix`
  (BAO-12) sans recopie. Liens lus par `loadApproverLinks` (`callIfAllowed`, sans trace : sans le droit, rien n'est appelé, aucun refus
  inscrit). Voir « Choix de la session, à confirmer ».
- **Lecture seule** : la section n'a aucun appel d'écriture ; son seul geste ouvre la fiche de la demande (`ctx.openItem`), où se fait la
  décision existante (**Approuver**, **Rejeter**, commentaire exigé par la méthode).

## Lignes couvertes et preuves

| Exigence de la consigne | Preuve |
|---|---|
| Deux options : planning et budget | unitaire `mandat-s21-options` (« A décale la recette… ; B coûte 8 000 € ») ; intégration « aucune écriture… chiffres de la situation 21 » ; e2e |
| Option sans effet | unitaire « impacts nuls : aucun élément repoussé, fin inchangée, aucun montant » |
| Données manquantes dites | unitaire (neuf manques, jours non lus, aucun élément daté) ; unit-web « données manquantes dites », « matrice RACI non lue » ; e2e (option C « à chiffrer ») |
| Mêmes chiffres que l'aperçu seul (essai croisé) | unitaire « essai croisé » (`planChangeReport`, `envelopeRaiseOf`) ; intégration : plan de la comparaison = `reportPlanOf` après approbation, puis écrit par `applyReport` ; budget : = `budgetPreviewOf` après approbation de B ; e2e : dates de l'aperçu existant = dates de la comparaison |
| Montants en euros, jours de travail du calendrier | unit-web et e2e (« +8 000 € », « +9 jours de travail », calendrier du lundi au vendredi) |
| Rôle approbateur par la règle existante | unit-web, intégration, e2e (Marie Martin, « A ») ; mutation M3 |
| Vue côte à côte, clavier, aucune couleur seule | unit-web (listes étiquetées, boutons natifs nommés, tableau avec légende et en-têtes, décision en toutes lettres, aucune classe de couleur) ; e2e (fiche ouverte au clavier, touche Entrée) |
| Aucune écriture avant le choix | intégration (méthodes reçues par le pont : lectures seules ; historique et `rev` inchangés) ; unit-web (aucun appel, aucun appel d'écriture dans la section) ; e2e (éléments, historique et liens relus inchangés) |
| Choix → chemin existant | intégration et e2e : A approuvée sur sa fiche, aperçu du report puis confirmation, dates écrites = dates comparées |
| Option non retenue tracée | intégration et e2e : B rejetée avec son motif, statut « Rejetée » et motif dans l'historique ; comparaison « C-2 non retenue » |
| Panne | e2e : option C sans impact ni « A » (donnée manquante) ; intégration : compte sans `links.list` (accès limité) |
| Accès limité (espace d'équipe simulé, D-291 Q25) | intégration : compte « Lou » sans `links.list` : ni éléments concernés ni matrice lus, aucun appel, aucun refus au Journal ; unit-web : section sans comparaison |

Non couvert : aucun poste Windows ni fichier Office réel joué (Q12) ; la comparaison de plus de deux options ; les impacts autres que délai et
coût (sécurité, formation : restent des champs de la méthode, montrés sur la fiche).

## Changements visibles (justifiés, testés)

- Section nouvelle **Comparer deux options** dans **Impacts et fins réelles**, entre la liste des demandes et **Report au planning**,
  seulement quand les impacts sont réglés pour la méthode (comme les sections de report). L'aperçu seul et le report au budget sont
  inchangés (essais voisins verts) ; la section ne lit que, et ne garde pas les options choisies.
- **Changement existant (relance 1, R1)** : au Studio, « Partir de l’exemple recommandé » des parties prenantes met aussi les types de
  demande de changement dans les lignes de la matrice RACI (aucune lettre posée). Visible : la phrase des ajouts (« matrice RACI sur
  « Livrables », « Actions », « Demandes de changement » » pour la méthode par phases) et, sur un projet qui suit une méthode ainsi
  complétée, des lignes de demandes dans la matrice. Une méthode déjà publiée et les projets qui la suivent ne changent pas ; une matrice
  déjà réglée garde ses lignes. Testé (unitaire, intégration, e2e `bao12-raci` vert).

## Contrat, migration, droit

- Aucun contrat, aucune migration, aucun droit. Les options sont des demandes de changement existantes ; la paire choisie n'est pas gardée
  (état de l'écran). Aucune ligne à proposer pour `docs/CONTRACTS.md` § 8.
- Aucune feuille de style touchée ni créée (classes existantes : `card`, `table`, `table-wrap`, `changes-link-form`, `changes-affects`).

## Fichiers modifiés

- `src/core/changes/report-plan.ts` (ajout en fin : `compareOptions` et ses types ; imports).
- `src/renderer/features/changes/report.ts` (`planInputOf` extrait de `reportPlanOf` sans changement de résultat ; `APPROVER_LINK`,
  `loadApproverLinks`, `approverOf`, `approveLabelOf`, `CompareData`, `compareOf`).
- `src/renderer/features/changes/ReportSection.tsx` (ajout en fin : textes, `OptionsCompareView`, `OptionsCompareSection`).
- `src/renderer/features/changes/ChangesTab.tsx` (une ligne : la section est rendue).
- `docs/guide/05-phases-jalons.md` (un paragraphe « Comparer deux options », partie « Impacts, report et dates réelles »).
- Essais neufs : `tests/unit/mandat-s21-options.test.ts`, `tests/unit-web/mandat-s21-options.test.ts`,
  `tests/integration/mandat-s21-options.test.ts`, `tests/e2e/mandat-s21-options.spec.ts`.
- Cette note.

## Commandes exécutées (Linux) et résultats

- Historique : `git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` réussit.
- **Rouges sur la base** (dossier jetable `git worktree add` sur `5e40bbc29`, essais neufs seuls copiés) : unitaire 12 échecs sur 12
  (`compareOptions is not a function`) ; unit-web 7 sur 7 (composant absent) ; intégration 4 sur 4 (`R.loadApproverLinks is not a function`).
- **Verts sur la branche** (après les suites de la relecture) : unitaire 15/15, unit-web 9/9, intégration 4/4 (fichiers `mandat-s21-options`).
- Voisins (`changements-*`, `mandat-x-d*`, `changes*`, et les miens), après les suites de la relecture : unitaire 7 fichiers, 82 essais ;
  unit-web 6 fichiers, 63 essais ; intégration 8 fichiers, 46 essais — tous verts.
- `npx vitest run tests/unit-web/` : 521 fichiers, 5 282 essais ; un seul échec, mon fichier, lancé avant un dernier ajustement de l'essai
  (rejoué ensuite : 7/7).
- `npx vitest run tests/unit/` (avant les suites de la relecture) : 789 fichiers réussis, 2 ignorés ; 11 648 essais réussis, 49 ignorés.
- Guide : `pil-guide-constat`, `cal-mots-depart` : 11/11.
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ». `npm run lint:overlaps`
  (statique) : « aucun chevauchement trouvé ».
- e2e : `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-s21-options.spec.ts --trace off` :
  1 réussi (premier essai rouge sur mon libellé de liste, « (Demandée) » au lieu de « (En instruction) », corrigé dans l'essai). Captures
  `s21-options-01-cote-a-cote`, `s21-options-02-decision`. Après les suites de la relecture, produit reconstruit et e2e rejoués avec les
  voisins (`mandat-s21-options`, `changements-report-planning`, `changements-report-budget`, `mandat-x-d2-economie`) : 5 réussis.
  L'e2e vérifie aussi qu'après le report de C-1 la comparaison dit « Déjà reportée au planning (A-1, D-1) ».

## Mutations (une à la fois, restaurée par `git checkout` du fichier)

| Mutation | Essais rouges |
|---|---|
| M1a : un appel `items.update` dans la section (écriture avant le choix) | unit-web 1 |
| M1b : une écriture `projects.update` dans le chargeur des liens « A » | intégration 1 |
| M2a : enveloppe calculée sur montant + 1 (chiffre différent de l'aperçu seul) | unitaire + intégration : 4 |
| M2b : plan calculé avec le statut réel au lieu de « si approuvée » | unitaire + intégration : 8 |
| M3 : lettre « R » au lieu de « A » pour qui approuve | unit-web + intégration : 2 |
| M4 : trace « non retenue » toujours vraie (première branche) | survivait ; essai unitaire « A approuvée, B encore en attente » ajouté ; puis unitaire + unit-web : 2 |
| M4' : idem, seconde branche | unitaire + intégration : 2 |
| M5 : un élément annulé compté dans la fin du projet | unitaire 4 |
| M6 : traces d'un report déjà posé ignorées par la comparaison | unit-web 1 |
| M7 : enveloppe relevée alors que le budget ne suit pas le prévu | unitaire 1 |

## Relecture indépendante

Relecture par un agent en lecture seule (code et consigne, sans mes conclusions). Retenu et corrigé (commit `756dc75a4`) :
1. une option déjà reportée était chiffrée de nouveau sur les dates repoussées : la comparaison lit les traces (`planningTraces`,
   `budgetTraces`) et dit « Déjà reportée au planning (…) : la comparaison ne recalcule pas ce report. » (unit-web, e2e, mutation M6) ;
2. budget qui ne suit pas le prévu : l'enveloppe était annoncée relevée alors que l'aperçu seul ne propose rien ; l'enveloppe reste
   inchangée et la cellule dit « le budget de la méthode ne suit pas le prévu, rien ne serait reporté. » (unitaire, mutation M7) ;
3. fin du projet dite « Inchangée » quand un élément passe sur un jour travaillé de sa personne seule : la date est dite dès qu'elle
   change (unitaire) ;
4. dépendances non lues : la phrase de l'aperçu seul est reprise ; dépendances en boucle ou trop d'éléments : « planning non calculé »
   dans ce qui manque (unitaire, unit-web) ;
7. essai « aucun tableau » complété (absence de `<table`) ;
8. matrice RACI non lue distinguée de « personne non désignée » ; partie prenante sans nom dite ;
12. libellé de la transition d'approbation : jamais une clé interne ;
13. zone d'état (`role="status"`) toujours présente, limitée à une phrase (le tableau n'est plus annoncé en entier).

Non retenu, avec la raison :
5. l'essai croisé unitaire appelle la même fonction : vrai, il fige l'absence de seconde copie ; la preuve croisée réelle est en intégration
   (`reportPlanOf` après approbation, puis `applyReport`) et en e2e (dates de l'aperçu existant). Gardé tel quel.
6. calendrier propre d'une personne non joué en intégration : la même aide `planInputOf` sert à l'aperçu seul et à la comparaison (aucune
   copie possible) ; limite écrite ci-dessous.
9. éléments que l'aperçu seul ne peut pas écrire (`reportWrites`, élément introuvable) et mention des jours de l'équipe : non repris dans la
   comparaison, qui dit le plan ; l'aperçu seul le dit au moment d'écrire. Limite écrite.
10. `projectEnd` du portefeuille (`core/portfolio/workload-scenario.ts`) : autre entrée (scénario de charge), hors de mes fichiers attribués ;
    rapprocher les deux est un passage possible pour la coordination (voir « Passages »).
11. La rangée « Écart au budget » (renommée « Prévu et enveloppe » à la relance 1) montre la hausse du prévu et de l'enveloppe ; l'écart à la référence initiale reste dans « Écarts au budget et
    décisions » (x-d, x-d2), non recalculé ici.

## Commits

- `f7b2d181ef3bc0908d2a39787020d7537adaad24` — règle pure `compareOptions` et essais unitaires.
- `aac7c27a3462e15d8377f2274bc2dbce51dcaef1` — écran « Comparer deux options », essais unit-web et intégration.
- `de470afac8b22851e44258521db1a9192d49d688` — e2e situation 21, guide 05, bouton gardé pour rejeter l'option non retenue.
- `fbe41be33e8532a974815a22b116aee6f944527f` — essai « A approuvée, B en attente » (mutation M4), brouillon de cette note.
- `756dc75a40c6291cadbe37e6efe94776a1498457` — suites de la relecture indépendante.
- Le commit qui porte cette note complète suit.

## Relance 1 (moment C, CH-367)

Fusion de `origin/claude/mandat-autonomie-cp` (commit de fusion `d25cccbc6`), puis un commit par point :

- **R1** (`79b19c33f`, `2dacf12a0`) : `recommendedRaci` met aussi les types du trait `change` dans les lignes de l'exemple (même borne de 20) ;
  aucune lettre posée. Appliqué à « Méthode par phases » : `activityTypes` = `livrable`, `action`, `changement` ; la phrase des ajouts dit
  « matrice RACI sur « Livrables », « Actions », « Demandes de changement » » (unitaire). L'intégration et l'unit-web prennent l'exemple
  tel quel. **e2e : la lettre « A » est posée par l'écran de la matrice RACI** (onglet Parties prenantes, Matrice RACI), plus par l'API.
  Une méthode dont la matrice est déjà réglée garde ses lignes (l'exemple ne la remplace pas) : il faut alors y ajouter le type de demande
  dans le bloc (le Studio n'a pas d'éditeur guidé des lignes RACI) ; limite écrite.
  Essais existants : aucune attente nommée ne change. `bao12-recommande` compare la phrase des ajouts sur la Méthode simple 1.3.0, sans
  type de demande, et n'emploie « Cinq temps » (qui en a un) que pour la garde du type `partie_prenante`, sans lire les lignes de la
  matrice ; `bao12-raci` emploie une méthode d'essai sans type de demande.
- **R2** (`790045fc9`, `9a26576e0`) : une demande en attente face à une demande approuvée n'est plus « non retenue » par déduction
  (décision `other_approved`) ; phrase, cellule (« « En instruction » : si c’est une autre option de la même demande que C-1, rejetez-la sur
  sa fiche pour garder la trace « non retenue ». ») et cas des deux approuvées au conditionnel ; guide 05 à jour. « Non retenue » n'est dit
  qu'après le rejet par la personne.
- **R3** (`9a26576e0`) : rangée renommée **Prévu et enveloppe** (C3) ; `loading` attend aussi les traces du report et les jours des
  personnes (C4) ; projet non modifiable : « Ce projet n’est pas modifiable : aucune décision n’est offerte. » au lieu du bouton, et
  enveloppe sans droit : « L’enveloppe ne serait pas relevée pour votre compte : il ne peut pas modifier la fiche du projet. » (C6) ;
  lecture en échec : le bandeau d'erreur commun (`ErrorBanner`), plus de roue sans fin (C7) ; `useMemo` sur la paire et les données lues
  (C8) ; la règle dit que la paire n'est pas gardée.
- **R4** (`2dacf12a0`) : guide 05 — comment faire apparaître qui approuve (« Partir de l’exemple recommandé », puis lettre « A » dans la
  matrice du projet) ; limites (deux options en attente comptées dans le cumul « En attente » jusqu'au rejet de l'une ; demande d'origine
  reliée à aucune option). Les sections d'autres tranches du guide 05 ne sont pas touchées.

Rejoués après la relance :
- fichiers `mandat-s21-options` : unitaire 16/16, unit-web 14/14, intégration 4/4 ;
- voisins et essais touchés par R1 (`changements-*`, `mandat-x-d*`, `changes*`, `*recommand*`, `*module-blocks*`, `bao12*`) : unitaire 13
  fichiers, 154 essais ; unit-web 7 fichiers, 76 essais ; intégration 14 fichiers, 81 essais — tous verts ;
- `tests/unit/` complet, sur la tête finale : 789 fichiers réussis, 2 ignorés ; 11 651 essais réussis, 49 ignorés ;
- produit reconstruit, e2e `mandat-s21-options`, `changements-report-planning`, `changements-report-budget`, `mandat-x-d2-economie`,
  `bao12-raci` : 7 réussis ;
- `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` (statique) : aucun chevauchement ;
  guide : `pil-guide-constat`, `cal-mots-depart` 11/11.

## Relance 2 (relecture de conformité, CH-367)

Fusion de `origin/claude/mandat-autonomie-cp`, puis un commit par point (essai rouge d'abord pour R1) :

- **R1** (`4f5822ba3`) : projet non modifiable — aucune invitation à décider ni à rejeter, ni dans la phrase du haut ni dans les cellules ;
  une seule phrase, « Ce projet n’est pas modifiable : aucune décision n’est offerte. », dit pourquoi (seule, ou après « C-1 est approuvée ;
  C-2 reste « En instruction ». » / « Les deux demandes sont approuvées. ») ; les cellules disent le statut seul. Essai unit-web sur les
  textes (rouge avant le code). Aussi : un échec de lecture n'est plus annoncé deux fois (bandeau seul, zone d'état vide).
- **R2** (`47c6b0815`) : guide 05 — le vrai chemin : copier la méthode fournie (**Méthodes**, **Copier**), « Partir de l’exemple
  recommandé » au Studio, publier ; pour un projet déjà créé, **Changer pour une copie de cette méthode** dans la Fiche projet (guide 03) ;
  puis la lettre « A » dans la matrice du projet. Tant que ces gestes ne sont pas faits, la comparaison dit « ne couvre pas ». Limite : une
  matrice déjà réglée garde ses lignes.
- **R3** (`fffe1fcf6`, puis cette note) : commentaire de `compareOptions` à jour ; l'essai « aucune lettre posée » vérifie
  désormais la matrice réelle (`computeRaciMatrix` après l'exemple : une ligne pour la demande, aucune lettre ; `approverOf` dit « Aucun
  « A » ») ; phrases périmées de cette note corrigées (décision déduite, « aucun texte existant ne change », « Écart au budget »,
  `bao12-recommande`).
- Les phrases d'autres tranches posées par la coordination au guide 05 ne sont pas touchées.

**Mutations rejouées sur la tête de la relance 2** (une à la fois, restaurées par `git checkout` du fichier) : M1a, M1b, M2a, M2b, M3, M4,
M4', M5, M6, M7, plus M8 (`other_approved` remplacé par « non retenue » : 3 rouges), M9 (`recommendedRaci` sans le trait `change` : 1
rouge), M10 (invitation gardée sur projet non modifiable : 1 rouge) — toutes rougissent.

Rejoués après la relance 2 : fichiers `mandat-s21-options` unitaire 16/16, unit-web 14/14, intégration 4/4 ; voisins (`changements-*`, `mandat-x-d*`, `changes*`, `*recommand*`, `*module-blocks*`, `bao12*`) unit-web 7 fichiers,
76 essais, intégration 14 fichiers, 81 essais ; `tests/unit/` complet : 789 fichiers réussis, 2 ignorés (11 651 essais réussis, 49
ignorés) ; produit reconstruit, e2e `mandat-s21-options`, `changements`, `changements-fins`, `changements-report-budget`,
`changements-report-planning`, `bao12-raci`, `bao12-registre-carte` : 9 réussis ; `npm run typecheck` sans erreur ;
`npm run lint:boundaries` conforme ; `npm run lint:overlaps` (statique) : aucun chevauchement ; guide : `pil-guide-constat`,
`cal-mots-depart` 11/11.

## Relance 3 (contrôle de la relance 2, CH-367)

Fusion de `origin/claude/mandat-autonomie-cp`, puis :

- **R1** (`309554efb`) : sur un projet non modifiable, la rangée « Ce qui manque pour décider » dit « Rien ne manque. » au lieu de « Rien :
  l’option peut être décidée. », qui contredisait « aucune décision n’est offerte ». Essai unit-web (absence de « peut être décidée » et
  texte exact) rouge d'abord ; mutation (texte d'origine remis) : 1 rouge.

Rejoués : `mandat-s21-options` unitaire 16/16, unit-web 14/14, intégration 4/4 ; produit reconstruit, e2e `mandat-s21-options` réussi ;
`npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme.

## Choix de la session, à confirmer

1. **Rôle qui approuve = lettre « A » de la matrice RACI de la demande.** Aucune règle n'attribue aujourd'hui un rôle approbateur à une
   demande de changement (les transitions n'ont pas de rôle ; `deciderRole` n'existe que pour les jalons). La lettre « A » (« Approuve et
   rend compte ») est la seule règle existante qui désigne, par élément, qui approuve ; elle est lue sans recopie. Sans matrice couvrant les
   demandes, la page le dit et le compte dans « ce qui manque ». Choix prudent et réversible (aucune donnée nouvelle).
2. **Options = deux demandes de changement existantes**, choisies à l'écran ; la paire n'est pas gardée (aucun contrat, aucune écriture
   avant décision). À rechoisir après une relance.
3. **Trace « non retenue » = la décision existante** (transition « Rejeter » avec son motif, gardée au statut et à l'historique). La
   comparaison ne rejette jamais elle-même l'autre option : elle le demande et offre d'ouvrir sa fiche.
4. **Fin du projet** = fin la plus tardive des éléments datés non annulés (terminés compris) ; les jalons d'étape ne comptent pas (ils ne
   bougent jamais). Écart en jours de travail de l'équipe.
5. Une option déjà approuvée et déjà reportée est comparée sur les dates actuelles (déjà repoussées) : la comparaison sert avant la
   décision ; après, la section du report dit « Déjà reportée ».

## Passages demandés à la coordination

Aucun passage indispensable : tous les fichiers touchés sont attribués à la tranche. Proposition facultative (relecture, point 10) : une
seule aide « fin la plus tardive des éléments non annulés » pour `compareOptions` (`src/core/changes/report-plan.ts`, `projectEnd`) et le
scénario de charge (`src/core/portfolio/workload-scenario.ts`, `projectEnd`), à confier au responsable du portefeuille.

## Phrases du guide pour la coordination

Aucune : le seul guide touché est le guide 05, attribué à la tranche (paragraphe « Comparer deux options », placé avant « Report au
planning »).

## Questions pour le propriétaire

Aucune. Q-S21-a (qui approuve : la lettre « A » de la matrice RACI) et Q-S21-b (trace « non retenue » : le statut « Rejetée » et son
motif, posés par la personne ; aucun lien nouveau) ont été tranchées par la coordination (relance 1, choix réversibles) et, selon la
relance 2, ne vont pas au propriétaire. Les choix 1 à 3 ci-dessus sont donc confirmés par la coordination.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; essais sous Linux.
- Deux options à la fois ; impacts comparés : délai et coût seulement (les autres impacts restent des champs de la fiche).
- La section n'impose pas que les deux demandes soient des variantes d'une même demande : elle compare deux demandes quelconques du projet.
- Deux options en attente comptent toutes deux dans le cumul « En attente » (`core/changes/impacts.ts`) jusqu'au rejet de l'une ; la
  demande d'origine n'est reliée à aucune option.
- Une méthode dont la matrice RACI est déjà réglée ne reçoit pas les demandes de changement par l'exemple recommandé.
- Calendrier propre d'une personne : couvert en unitaire (samedi travaillé), non joué en intégration ni en e2e.
- La comparaison ne reprend pas les éléments que l'aperçu seul refuserait d'écrire au moment de confirmer (élément changé ou introuvable).
- Deux postes peuvent décider différemment avant synchronisation ; la comparaison lit l'état du poste.
