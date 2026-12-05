# EQUIPE-DROITS — Équipe et droits (fiche de chantier)

> **Décisions du propriétaire (mot pour mot, `docs/DECISIONS.md`, D-274)**
> - 2026-11-27, choix des chantiers : « Équipe et droits » fait partie des seize chantiers choisis (« lance tout ceux qui peut l'être en
>   parallèle »).
> - 2026-11-27, question 1 (les droits restent-ils simples ?) : « **Construire la grille fine** » — Aucun / Voir / Modifier / Valider, sujet
>   par sujet.
> - 2026-11-27, question 2 (qui vise les temps du chef de projet lui-même ?) : « **Un autre, par ex. Paul (Recommandé)** » — personne ne
>   vise ses propres temps ; seul sur le projet, ses heures restent comptées et marquées « non visées ».
> - D-267 (confirmée le 2026-11-23) : une fuite se corrige tout de suite, par le choix prudent (ne rien révéler), sans question et sans
>   changer aucun rôle ni aucun droit.
> - **2026-12-01, D-275 (remplace la question 1 du 2026-11-27)** : « Je sais pas ce que tu fais mais pour moi les droits c'est simple accès
>   lecture, accès en modification, droit suppression et c'est tout la on part trop dans le détail juste ces 3 droits doivent être possible sur
>   chaque documents ou espace c'est tout pas besoin d'aller plus dans le détail » ; « oui 3 droits et il faudra avoir la possibilité de créer
>   des profils afin de les affecté aux comptes pour ne pas a avoir a refaire chaque droit a la main pour chaque compte » ; « la lecture on peut
>   la mettre sur tous le projet par contre la modification ou suppréssion il faut faire par documents je penses tu suggères quoi ? » ; puis, à
>   la suggestion de la coordination : « **Oui, par rubrique (Recommandé)** » — Lecture sur tout le projet ; Modification et Suppression
>   rubrique par rubrique (Tâches, Risques, Budget, Documents…) ; profils tout prêts à donner en un clic. *(Orchestrateur, D-275.)*
> *(Orchestrateur, moment A, D-274.)*

Légende : **[D]** décision citée ; **[V]** vérifié dans l'arbre ; **[C]** choix de la coordination ; **[H]** hypothèse ; **[P]**
proposition ; **[O]** point ouvert.

- **Origine** : brouillon de la coordination écrit sur l'arbre de `b379be875`, relu au niveau 3 (« prêt avec corrections » : trop de questions, trois
  chevauchements de registre, étapes 7 et 8 non lançables) ; toutes les corrections sont appliquées ci-dessous ; consignes des étapes 1a, 3a et G-0 relues au niveau 3 (« prêtes avec corrections », seize
  corrections faites). *(Orchestrateur, moment A, D-274.)*
- **UC** : UC-36 (comptes, rôles, droits), UC-08 (visibilité selon les droits), UC-42 (même espace depuis plusieurs postes), UC-18 (temps),
  UC-03 (sauvegardes). Aucun UC n'est dit « vérifié » sans l'essai sur deux vrais postes (REV-EQ-5, `docs/STATUS.md`) ; UC-42 reste
  « non vérifié ».
- **État** : actif à partir de l'envoi des étapes 1a, 3a et G-0 (2026-11-27).
- **Branche** : une branche par étape, nommée à l'étape (`claude/equipe-droits-1a`, `claude/equipe-droits-3a`, `claude/equipe-droits-g0`),
  depuis la tête de `claude/orch-sauvegarde`.

## Ce qui est déjà tranché (ne pas redemander)

| Décision | Contenu utile ici |
|---|---|
| RC-2, RC-16 [D] | partage simple en place : Lecture, Modification, Propriétaire ; tout compte crée ses projets et gère qui y accède |
| RC-17 [D] | seul le propriétaire (et l'administrateur) gère la liste des accès ; changement de propriétaire prévu, l'historique garde qui l'était |
| RC-4, RC-21, RC-23 [D] | PMO ou DSI lisent tout ; N+1 en lecture seule sur les projets de son équipe |
| D-31 [D] | tout compte actif crée un projet et en devient propriétaire |
| UC08-SIMPLIFIER, REV-DR-8 [D] | « je bouche toutes les fuites », partout |
| D-255 [D] | la liste des personnes est tenue aussi par les chefs de projet, y compris lier une personne à un compte |
| D-260, D-261 [D] | Observateur : lecture seule ; Valideur : saisit ses propres temps |
| D-264, D-265 [D] | duplication partielle refusée ; motif d'un refus de temps lu par la personne et le responsable seulement |
| D-274 (1) [D] | **remplacée par D-275 le 2026-12-01** (ci-dessous) ; texte d'origine : **grille fine à construire** : la conception de la fiche UC08 (`docs/conception/propositions-2026-10-17/uc08-visibilite.md`, § 2.2 et § 3.8, v19.3) est la base, à recaler sur le code d'aujourd'hui (étape G-0) |
| D-274 (2) [D] | personne ne vise ses propres temps (règle déjà appliquée par BAO-4) |
| D-274 (1) et UC08-SIMPLIFIER [D] | D-274 (1) remplace UC08-SIMPLIFIER (`DECISIONS.md` l. 470) pour la grille ; Q-UC08-COUT (l. 610) reste la base du chiffrage |
| D-275 [D] | **droits simples** : Lecture sur un projet entier (ou tout l'espace) ; Modification et Suppression rubrique par rubrique (Suppression ⊃ Modification ⊃ Lecture ; viser compris dans Modification) ; profils nommés donnés aux comptes, changés pour tous ceux qui les ont ; rôles « sur mesure » remplacés par les profils ; grille fine arrêtée (lecture de la coordination complète : `DECISIONS.md`, ligne D-275) |

**Appliqué sans question (choix prudents, à dire au propriétaire dans le compte rendu)** [C] *(Orchestrateur, moment A, D-274.)*
- Absences : validées par l'administrateur ou le N+1, jamais par soi-même (RC-21, D-136) ; la question 3 du brouillon est retirée.
- Sondages : un compte en Lecture ne répond pas lui-même dans le projet ; fichier de réponse ou recopie (`survey.answer` est une écriture du
  projet) ; la question 5 du brouillon est retirée.
- Migration annulée après un partage (question 4 du brouillon) : **non posée** ; la règle actuelle, la plus stricte (tout geste compte,
  partage compris), est gardée ; elle reste au rang (b) des décisions ouvertes.
- Historique : les lignes d'accès et le motif d'un changement de propriétaire ne sont plus montrés qu'à qui lit la liste des accès
  (propriétaire, administrateur), et au compte dont la ligne parle (étape 1a).
- Fusion dans sa propre personne (Q-5a-1, par analogie avec la réponse 10) : refusée en équipe, même pour l'administrateur ; un autre la fait
  (étape 5b). *(Orchestrateur, intégration, D-274.)*
- Responsable (N+1) : il lit les projets de son équipe quand son collaborateur les lit en entier, sans l'historique des demandes à
  l'assistant ; rien depuis un accès limité (étape 1c). *(Orchestrateur, intégration, D-274.)*
- Grille : le visa d'un document se lit sur « Documents : Voir » et se pose sur « Documents : Valider » (G1a). *(Orchestrateur, intégration, D-274.)*

## Inventaire (33 points, nature et suite)

L'inventaire du brouillon (`b379be875`) est repris tel quel, avec les reclassements de la relecture. Nature : **F** fuite (D-267) ; **R**
règle de droits, désormais portée par la grille (D-274 (1)) ; **T** technique ; **=** déjà tranché. *(Orchestrateur, moment A, D-274.)*

| N° | Point | Nature | Suite |
|---|---|---|---|
| 1 | qui lie une personne à un compte (trace) | = D-255 + T | étape 5 |
| 2 | rôles « Valideur » existants non mis à jour | sans objet [H : aucun espace réel diffusé, D-59] | — |
| 3 | qui est le chef de projet qui vise | = RC-16 (Modification vise) | — |
| 4 | viseur qui lit tout ; périodes ; notes à une fusion | (a) grille ; (b)(c) T | grille ; BAO-4 |
| 5 | visa de ses propres temps | = D-274 (2) | étape 5 |
| 6 | compte lié à aucune personne : avertissement au viseur | T | étape 5 |
| 7 | qui lit « dont N non visées » | = choix prudent appliqué | — |
| 8 | report par un compte sans `links.delete` | grille | G2 |
| 9 | `items.list` plus large que « Lire » (D23) | F | étape 1b (LST) |
| 10 | migration annulable après un partage | règle gardée (stricte) | — |
| 11 | écriture de service sur un projet inexistant : « introuvable » du noyau (COORD D3, L2) | F | **étape 1a** |
| 12 | compte qui écrit partout sans rien lire (L3, L4) | grille (rôle « écrit sans lire » impossible) | G1a |
| 13 | attributions et refus des autres comptes visibles dans l'historique, motif du changement de propriétaire compris | F | **étape 1a** |
| 14 | cinq copies de la recette « lit chaque élément » | T (extension de `readsWholeProject`, pas un port de plus) | étape 2 |
| 15 | refus inscrit par ligne lue sans historique (BAO-8) | T | étape 2 |
| 16 | cartes des sauvegardes montrées sans le droit (SAV-8) | T | **étape 3a** |
| 17 | sondage depuis un autre poste | retiré (B4) | — |
| 18 | sécurité fine par domaine (SEC-3r) | grille | G1a |
| 19 | grille Aucun / Voir / Modifier / Valider | D-274 (1) | **G-0**, puis G1a à G4b |
| 20 | tranches UC08 FF, PW, G4a, RJ, REGEN-P, FIP-a/b, T1*, T2a/T2b | T et grille | après G-0 |
| 21 | notes définitives de PIL-B (D-PIL-1) | grille | après G2 |
| 22, 23 | assistants (publication, modules) | hors chantier (après la v1) | — |
| 24 | marque de dépassement d'un lecteur partiel au portefeuille | T | étape 2 |
| 25 | BAO-21 Q6 (« Pour vous » d'un lecteur partiel) | grille (lecteur par élément) | après G1b |
| 26 | congés entre postes | conception d'abord (B3) ; hors des étapes de cette semaine | [O] |
| 27 | mots des refus et des droits ; « + Action » proposé à un lecteur | T (« + Action » : 3a ; mots : 3b, après G-0) | 3a, 3b |
| 28 | course des droits sur les onglets de « Membres » | T | **étape 3a** |
| 29, 30, 31 | disque monté ; trace d'un courriel ; influence et intérêt, qui crée un sondage | déjà posés ou = RC-16 | — |
| 32 | équipe complète (documents en équipe) | hors chantier | — |
| 33 | deux vrais postes jamais essayés | vérification humaine du propriétaire | étape 9 |

## Fichiers attribués (seuls modifiables)

- `tests/integration/equipe-droits-*.test.ts`
- `tests/unit/equipe-droits-*.test.ts`
- `tests/unit-web/equipe-droits-*.test.ts`
- `tests/e2e/equipe-droits-*.spec.ts`
- `docs/conception/grille-droits-2026-11-27.md`
- `docs/conception/droits-simples-2026-12-01.md` (étape S0, D-275)
- `docs/chantiers/EQUIPE-DROITS.md`

## Passages bornés

- **CH-295** (étape S0, D-275) : la conception des droits simples et le journal de cette fiche ; aucun fichier de `src/`, `tests/` ni `.github/`. *(Orchestrateur, moment A, D-275.)*

- CH-262 : `src/backend/modules/access/service.ts` (`filterHistoryEvents`, la garde nouvelle et son prédicat factorisé avec
  `assertSharingCaller`) et `src/core/access/history-module-rule.ts` (port étendu) — étape 1a.
- CH-263 : `src/backend/modules/backup/audit.ts` (relecture du port avant le `switch` de `AccountJournal.shown`) — étape 1a.
- CH-264 : `src/backend/modules/core/projects.ts`, `items.ts`, `links.ts`, `proposals.ts` (ordre décision de service puis `get`) — étape 1a.
- CH-265 : `src/renderer/features/backup/BackupPage.tsx`, `common.tsx` — étape 3a.
- CH-266 : `src/renderer/features/access/MembersPage.tsx` (course des onglets) — étape 3a.
- CH-267 : `src/renderer/features/projects/ProjectPage.tsx` (l. 288-296, bouton et menu de création) — étape 3a.
- CH-272 : `src/backend/modules/people/**`, `src/renderer/features/people/**`, `tests/integration/bao4-fusion.test.ts` (essais 8 (a) et 8 (b)) — étape 5b.
- CH-273 : `src/backend/modules/access/service.ts` (l. 831, appel de `derivedReads`) — étape 1c.
- CH-277 : `src/backend/modules/access/service.ts` (`filterResult` : `items.list`, `links.list`, `baselines.list` ; `maskDependencies`, `readsProjectDependencies`, `ACCESS_NOTICES`), `src/core/access/masking.ts`, `src/core/portfolio/dependencies.ts` (`REPLACEMENT_END_LABEL` et son commentaire), commentaires de `src/renderer/features/portfolio/shared.tsx` et `src/core/portfolio/dependency-graph.ts`, `src/core/finance/earned-value.ts` (`wholeProjectReadable`, après l'intégration de la relance 3 de BAO-24), `src/backend/modules/reports/service.ts` (`readableItems`), essais du masquage et des liens nommés par la consigne (attentes changées volontairement) — étape 1b.
- CH-283 : relance 1 de 1b (décisions (d) à (h) et 1b-D1 à D4) : `src/backend/modules/core/links.ts` (`create`, après l. 166), `src/backend/modules/core/handlers.ts` (l. 294-297), `src/backend/modules/core/proposals.ts` (import seul), `src/core/finance/earned-value.ts` (`wholeProjectReadable`), `tests/integration/sec-portfolio-activite.test.ts` et `sec-lectures-copie-illisible.test.ts` (lignes de 1b-D2), `src/renderer/features/projects/history-text.ts` (l. 241), `src/core/portfolio/dependencies.ts` (l. 146), écrans de (f) (liste limitative de la consigne), `src/backend/modules/documents/bao16-dashboard.ts`, `src/backend/modules/providers/anonymize.ts` (l. 96), guide 13 — relance 1 de 1b.
- CH-292 : étape 3b, mots des droits et des refus (texte seulement) : `src/core/access/decision.ts` (l. 288-293), `src/backend/modules/access/service.ts` (l. 236-242 et 1252, lignes disjointes de CH-277 et de G1b), `src/core/access/catalog.ts` (l. 1178), `src/renderer/features/access/PermissionsTable.tsx` (l. 58-59), essais aux attentes changées nommés par la consigne — étape 3b.
- CH-291 : étape 5 (historique du lien personne-compte ; avertissement au viseur) — voir la consigne (a) à (d).
- CH-293 : 1b-suite (voir sa consigne) ; CH-294 (a) à (f) : étape 2 (voir sa consigne). Ordre sur `access/service.ts` : 3b, 1b-suite et étape 2 en parallèle sur des lignes disjointes ; G1b-1 après l'intégration de 3b, sur ses seules lignes ; 1b-suite et étape 2 intégrées avant G1b-2.
- CH-288, CH-289, CH-290 : tranches G1b-1, G1b-2, G1b-3 — voir la consigne de G1b (non lancée).
*(Orchestrateur, moment A, D-274.)*

## Étape 0 — inscriptions et transferts (coordination, faite le 2026-11-27)

- Chantier inscrit au registre ; fonctions et passages nommés (CH-262 à CH-265). *(Orchestrateur, moment A, D-274.)*
- **UC08** (chantier « actif » depuis le 2026-10-20, sans session) : passé à **« clos, repris par EQUIPE-DROITS »** ; sa fiche
  reste la référence de conception. Les tranches LST, FIP-a, FIP-b, T1*, T2a, T2b, G0 à G4b, G1r-b passent à EQUIPE-DROITS, chacune à
  son lancement, par son propre moment A. *(Orchestrateur, moment A, D-274.)*
- **`UC03.boutons-absents`** (SAV, « prévu », « après le contrat de la grille ») : **transférée** à EQUIPE-DROITS, étape 3a. Choix de la
  coordination : la carte suit la décision actuelle (`decisionFor`), qui suivra la grille quand G1b la branchera ; aucune attente
  du contrat. Annonce P-6 au journal de SAV. *(Orchestrateur, moment A, D-274.)*
- **`UC20.voir-tout-pilotage`** (PIL, intégré, « une seule fonction ») : reste à PIL ; l'étape 2 l'**étend** par un passage nommé à son
  lancement, au lieu d'un port de plus (relecture, B2). *(Orchestrateur, moment A, D-274.)*
- Zone `src/backend/modules/access/**` et `src/core/access/**` (IDENTITE, clos) : tenue par la coordination ; chaque étape reçoit un
  passage borné. *(Orchestrateur, moment A, D-274.)*

## Étape 1a — deux fuites (n° 13 et n° 11), lancement (moment A, ORCH)

- **Niveau 3, Fable 5.2** (droits et donnée personnelle : le motif d'un changement de propriétaire peut être une raison de santé,
  RC-17). Branche `claude/equipe-droits-1a`. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **N° 13** : dans l'historique d'un projet (`filterHistoryEvents`, `src/backend/modules/access/service.ts`, l. 2809 à la tête de
   lancement) et dans le Journal, les événements d'accès (attribution, retrait, changement de propriétaire **avec son motif**, refus non
   neutres d'un autre compte) ne sont rendus qu'à un compte qui lit la liste des accès du projet : **même contrôle que
   `assertSharingCaller`** (`service.ts` l. 5195 : propriétaire actif du projet, ou `access.assign` accordée sur l'espace) ; prédicat sans
   trace ni refus inscrit, factorisé avec `assertSharingCaller`, **jamais la seule décision du catalogue** (`access.projectShares` seule
   rendrait les lignes à un rôle libre que `projectShares()` refuse). Un autre lecteur ne les reçoit pas, **sauf la ligne qui parle de
   lui**. Ni compte, ni « N lignes masquées » qui trahirait leur nombre.
   - **Événements visés**, reconnus par l'action : `access.assigned`, `access.unassigned` (genre `access_assignment`),
     `access.owner_changed` (genre `project`, `entityId` = le projet ; motif dans `data.motif` et répété dans `data.summary`),
     `access.denied` non neutre (genre `access_denial`).
   - **La règle ne fait que retirer** : la ligne qui parle du compte n'est gardée que si la règle d'aujourd'hui la rendait déjà.
     « Parle de lui » : `data.accountId` (attribution, retrait, refus) ; `data.from` ou `data.to` (changement de propriétaire). Un refus
     gardé conserve son motif neutre pour qui n'administre pas l'espace (`neutralForReader`, l. 2954). Garde placée **avant toutes les
     voies** (à côté de celle des refus neutres, l. 2832), raccourci « lit tout » (l. 2816-2822) et copie détenue (l. 2839) compris ;
     `history.list`, `lastKeptEvents` et `filterHistoryForAccount` en héritent.
   - **CH-12** : une seule règle. Un module n'importe pas `access` (`scripts/check-boundaries.mjs` l. 135-136) : le Journal
     (`src/backend/modules/backup/audit.ts`, CH-263) la reçoit **par un port de `src/core/access/history-module-rule.ts`** (type
     d'événement étendu de `action`, ou second port dans ce fichier ; CH-262), inscrit par `access/service.ts` (l. 661) et relu par
     `audit.ts` (l. 850) avant le `switch` de `AccountJournal.shown` ; **repli fermé** (sans port : ligne d'accès non montrée). Jamais
     une copie.
2. **N° 11** (COORD D3, limite L2) : une écriture de service (connecteur, import, assistant) sur un projet inexistant rend **le même
   refus, mot pour mot et de même code**, que sur un projet que le compte ne lit pas. Constat de la relecture : le contrôle est
   `ProjectService.get` (`src/backend/modules/core/projects.ts` l. 162-166), appelé avant `authorizeServiceWrite` par chaque écriture ;
   `get(id)` ne connaît ni la méthode ni l'action, que porte le refus fantôme (`access/service.ts` l. 906-909). Correction : sur les trois
   chemins de service, **la décision de service est demandée avant `projects.get`** quand un appel de service est en cours :
   `items.ts` (l. 139), `links.ts` (l. 162), `proposals.ts` (l. 344) ; un compte qui liste tous les projets garde « Projet introuvable. »
   (`listsEveryProject`) ; `phases.ts`, `baselines.ts`, `project-migration.ts` : limite écrite au journal et au guide. Passage CH-264.
3. Aucun rôle, aucun droit, aucune ligne du catalogue ne change ; aucune méthode, aucune table.

**Fichiers** : `src/backend/modules/access/service.ts` et `src/core/access/history-module-rule.ts` (CH-262),
`src/backend/modules/backup/audit.ts` (CH-263 ; la coordination y a ajouté le libellé `document_review` pour BAO-21 : ajouts disjoints),
`src/backend/modules/core/{projects,items,links,proposals}.ts` (CH-264), essais `tests/integration/equipe-droits-1a-*.test.ts`, cette
fiche. `access/service.ts` porte aussi CH-237 (commentaires l. 2173-2174 et 2193, intégrés) et CH-179 (4c-3, `budgetOfReadLines`, plus
tard) : autres lignes. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Marc propriétaire d'Alpha, Tom en Lecture, Ana à qui l'accès est donné puis retiré, puis changement de
propriétaire de Marc à Paul avec le motif « arrêt maladie » : Tom ne reçoit aucune de ces lignes, ni dans `history.list` ni dans le
Journal, et reçoit la sienne si la règle d'aujourd'hui la lui rendait ; **avant le transfert, Marc les reçoit toutes ; après, Paul et
l'administrateur les reçoivent toutes, et Marc ne reçoit plus que les siennes (dont le changement de propriétaire)** ; un rôle libre qui a
`access.projectShares` sans être propriétaire ne les reçoit pas ; réponse identique pour Tom avec ou sans ces événements (comparaison
exacte). Projet fantôme : même code et même message que pour un projet non lu, sur les trois chemins de service.
**Attentes changées volontairement** (dites au journal avec l'ancienne et la nouvelle attente) : `acces-historique-lecture.test.ts`
l. 229-244 (refus de Xs lu par Vp et par « Tout ») ; `coord-d268-relance5-historique.test.ts` l. 137 (dernière activité de Bêta) ;
mutation 3 de `coord-d268-historique-module` (fiche COORD l. 989) : nouveau témoin à écrire. D'autres essais citent `access.denied` :
la session les rejoue tous et liste chaque rouge. Annonce P-6 au journal de COORD-FUITES-D268 (faite). *(Orchestrateur, moment A, D-274.)*

**Mutations** : (a1) ligne d'accès rendue à un lecteur ; (a2) sa propre ligne retirée ; (a3) motif gardé ; (a4) Journal non filtré ;
(a5) projet fantôme distinct ; (a6) raccourci « lit tout » non filtré ; (a7) prédicat réduit à `access.projectShares` ; (a8) port
absent rendu ouvert dans le Journal. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

**Limite à dire au propriétaire** : après la correction, un lecteur ne voit plus par aucun écran qui est propriétaire du projet. *(Orchestrateur, moment A, D-274.)*

## Étape 3a — droits annoncés à l'écran, lancement (moment A, ORCH)

- **Niveau 1, Opus 5.5, effort moyen** [C] : écran seulement, le serveur refuse déjà ; aucune méthode, aucun droit changé ; relecture de
  niveau 3 au moment C. Branche `claude/equipe-droits-3a`. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Cartes des sauvegardes (SAV-8, n° 16)** : dans `src/renderer/features/backup/BackupPage.tsx` (cartes « Sauvegarder », « Restaurer »,
   « Exporter », l. 487-527), une carte n'est montrée que si la décision de son droit est « oui » (`decisionFor`, sans trace, comme la
   programmée, `common.tsx` l. 21-25). Droits : `backup.create` (Sauvegarder), `backup.restore` (Restaurer, **y compris** « Restaurer cette
   sauvegarde… » l. 427 et « Restaurer… » des sauvegardes automatiques l. 624), `backup.exportData` (Exporter). « Vérifier »
   (`backup.inspect`, une lecture) reste montrée même sans le droit : le refus éventuel est dit, limite écrite. Une phrase dit pourquoi
   une carte manque.
2. **Course des onglets « Membres » (n° 28 ; décisions ouvertes (b) 16 ; reste ouvert de D235-COURSE-DROITS)** :
   `src/renderer/features/access/MembersPage.tsx` (requêtes l. 439, 526-529, 722-724, 806-809, 896-897) : un écran monté derrière un droit
   lu par son parent n'appelle rien tant que le compte change ; aucun refus inscrit pour un compte qui n'a rien tenté. Modèle d'essai :
   `tests/unit-web/d235-course-droits.test.ts`.
3. **« + Action » proposé à un compte en lecture (n° 27, première moitié)** : les boutons de création d'un élément ne sont pas montrés quand
   `decisionFor('items.create', …)` n'est pas « oui » ; à « partiel », le bouton reste et le refus éventuel est dit sans nom de méthode.
   Fichier : `src/renderer/features/projects/ProjectPage.tsx` l. 288-296 (`+ {primaryType.label}` et le menu des autres types,
   aujourd'hui sous la seule condition `projectWritable`) ; le droit est lu par `decisionFor` de `components/permissions.ts`, **sans aide
   nouvelle copiée** (six lectures du droit de créer existent déjà : `stakeholders/creation-right.tsx` l. 12-14, `RecetteTab.tsx` l. 348,
   `WbsSection.tsx` l. 150, `ProcurementTab.tsx` l. 187, `RaidTab.tsx` l. 122, `TaskFromBranch.tsx` l. 40 : réemploi de la plus générale,
   ou demande au coordinateur si aucune ne convient).
4. Les mots des droits (« (items.create) », « accordée(s) », « dérogation tracée ») ne sont **pas** touchés : étape 3b, après G-0.

**Fichiers** : `src/renderer/features/backup/BackupPage.tsx`, `common.tsx` (CH-265, zone SAV), `src/renderer/features/access/MembersPage.tsx`
(CH-266, onglets seulement), `src/renderer/features/projects/ProjectPage.tsx` l. 288-296 (CH-267, zone COORD), essais `tests/unit-web/equipe-droits-3a-*`,
`tests/e2e/equipe-droits-3a-*.spec.ts`, cette fiche. Jamais `src/backend/**`, `src/core/access/**`, les contrats. *(Orchestrateur, moment A, D-274.)*

**Rappel du moment C** : la course (point 2) a été traitée au niveau 3 pour D235 : relecture de niveau 3. *(Orchestrateur, moment A, D-274.)*

**Mutations** : (b1) carte montrée sans le droit (dont l. 427 et l. 624) ; (b2) « Vérifier » cachée ; (b3) bouton montré à un lecteur ; (b4) refus inscrit pendant
la course. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

## Étape G-0 — conception recalée de la grille fine (moment A de la grille)

- **Niveau 3, Fable 5.2** (droits). **Aucun code** : un document de conception et un texte de contrat prêt à écrire. Branche
  `claude/equipe-droits-g0`. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. Relire la conception de la grille de la fiche UC08 (§ 2.2, § 2.4, § 3.8, § 3.11, § 3.12 ; v19.3, octobre) et la **recaler sur la tête
   de lancement** : ce qui existe déjà (LIRE, HIST, BLANC, PIL-V, partage simple RC-16, rôles et préréglages de `presets.ts`, modules
   ajoutés depuis : temps, budget, achats, changements, analyses, sondages, visa d'un document…), ce qui a changé de place, ce qui
   n'a plus d'objet. Chaque constat avec fichier et ligne.
2. Écrire le **texte exact du contrat G0** : `src/core/contracts/api/access.ts`, `src/core/access/domains.ts`, `src/core/access/catalog.ts`
   (entrées des méthodes nouvelles), `src/backend/modules/access/index.ts` (gestionnaires `UNSUPPORTED`), `src/backend/modules/types.ts`,
   et les essais qui figent le catalogue ; vérifié par `tsc` **et** `tests/unit/access.test.ts` (« plafond ») sur une copie jetable hors
   dépôt. **Dire lequel fait foi** entre les quatre niveaux de D-274 (1) (« Aucun / Voir / Modifier / Valider ») et le contrat v19.3
   (`none` / `view` / `edit` + `validate` + `concerns`, l. 339-341), et pourquoi ; si « le concerne » ou les neuf modèles restent, le
   poser en question au propriétaire.
3. La **liste des lignes de la grille** (sujets) recalée sur les modules d'aujourd'hui, avec, pour chacune, les méthodes du catalogue
   qu'elle couvre ; les cas que la grille ne fait pas en v1 (§ 2.2.7) ; ce que deviennent les rôles et préréglages existants (G3) ;
   la **cohabitation avec le partage simple** (RC-16, RC-17, `src/core/access/sharing.ts`, contrôle « propriétaire ou administrateur »
   de `assertSharingCaller`, `service.ts` l. 5195-5210) et avec les cinq préréglages actuels (`presets.ts`).
4. Le **découpage** G1a à G4b, T1*, T2a/T2b, LST, FIP-a/b recalé, avec leurs fichiers, leurs files sur `access/service.ts` et
   `catalog.ts`, leurs essais et leurs préalables ; un **chiffrage refait** (heures d'agent, « au moins »).
5. Les **questions au propriétaire** que la grille soulève vraiment (règles métier nouvelles seulement), chacune avec un exemple simple et
   une recommandation ; les cas rares tranchés au plus prudent et dits.

**Fichiers** : `docs/conception/grille-droits-2026-11-27.md` (nouveau), cette fiche (journal). Lecture de tout le reste. Jamais un fichier
de `src/`. *(Orchestrateur, moment A, D-274.)*

**Suite** : relecture indépendante de niveau 3 ; commit du contrat G0 par la coordination (un seul titulaire) ; questions posées en
une fois ; puis G1a. *(Orchestrateur, moment A, D-274.)*


## Étape 5a — on ne se relie pas soi-même à une personne, lancement (moment A, ORCH)

Consigne relue au niveau 2 (« prête avec corrections », cinq corrections faites). *(Orchestrateur, moment A, D-274.)*

> **Décision du propriétaire (D-274, réponse 10, mot pour mot)** : à « Marc, chef de projet, fusionne la personne « Claire » dans la
> personne « Hugo » (Hugo n'a pas de compte). Puis Marc relie son propre compte à « Hugo » : il voit alors les heures et les notes de
> Claire comme si c'étaient les siennes. Qui peut relier une personne à un compte ? » : « Pas soi-même (Recommandé) » — « Un chef de
> projet ou l'administrateur relie une personne au compte d'un autre, jamais au sien. Pour se relier soi-même, il faut quelqu'un
> d'autre. » *(Orchestrateur, moment A, D-274.)*

- **Niveau 3, tenu par Opus 5.5 à effort élevé** (réponse 8 : Fable indisponible jusqu'au 2026-11-28 à 16 h UTC) : règle de droits et
  données personnelles. Branche `claude/equipe-droits-5a`. **UC** : UC-36, UC-18. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. `people.setAccount` refuse de relier une personne **au compte de l'acteur** (`accountId` égal au compte courant), en équipe, quel que
   soit son droit (administrateur compris) ; refus `FORBIDDEN` ou `VALIDATION` (à choisir au plus prudent, sans fuite : il ne dit rien de
   plus que le droit d'aujourd'hui), texte : « Vous ne pouvez pas vous relier vous-même à une personne de la liste : demandez-le à un autre
   chef de projet ou à l'administrateur. » ; rien n'est écrit ; délier (`accountId: null`) reste permis. **Compte courant** :
   `this.s.actor.id` (déjà employé `service.ts` l. 231) ; garde dans `setAccount` après la vérification du compte (`UNKNOWN_ACCOUNT`,
   l. 154) et **avant** le refus « déjà lié » (l. 155), pour couvrir aussi la personne déjà liée à un autre compte ; hors équipe rien ne
   change (`NOT_TEAM`, l. 152).
2. **Chercher tous les autres chemins** qui aboutissent au même effet (une personne qui porte déjà des temps, des notes ou des alias se
   retrouve reliée au compte de l'acteur, par lui) : `people.add` et `people.rename` (lien automatique par le nom d'un compte),
   `people.merge` vers une personne reliée à l'acteur (garde `ownPerson` de BAO-4 D4, `service.ts` l. 231 : la vérifier), `unmerge`,
   restauration d'un ancien nom. Constats de la relecture : `rename` ne lie jamais (l. 99-111) ; `unmerge`, `remove`, `markDistinct` et
   `restoreName` ne touchent pas `account_id` ; **`merge`** : quand la gardée est créée liée au compte de l'acteur (l. 218), `ownPerson`
   (l. 231) bloque le suivi des temps de l'absorbée mais l'alias est posé (l. 229) et rien n'est dit des notes : dire ce qu'elles
   deviennent, et un essai. Pour chacun : constat au journal ; si le chemin donne l'effet interdit, même refus ; sinon, essai qui le
   prouve. Un lien automatique sur une personne **neuve** (aucun temps, aucune note, aucun alias) reste permis (rien n'est révélé).
3. Aucun rôle, aucune ligne du catalogue, aucun préréglage ne change ; hors équipe (poste seul), rien ne change.
4. Écran : `src/renderer/features/people/PeopleList.tsx` (l. 102, `free` ; l. 181-196, le choix « Compte lié à … ») : la ligne reçoit
   `currentAccount` (`access.status`, déjà lu l. 254) ; son propre compte n'est pas proposé (ou désactivé avec la phrase du point 1) ; si
   la personne est déjà liée à l'acteur, l'option actuelle reste. Guide du chapitre 6 (« Temps passés », liste des personnes) : se délier
   est permis ; se relier demande quelqu'un d'autre.

**Fichiers** : `src/backend/modules/people/**` (passage CH-269, zone RES-PERS2 close, tenue par la coordination),
`src/renderer/features/people/**` (fenêtre du lien seulement, s'il existe ; sinon le fichier qui la porte, nommé au journal), guide 06
(une phrase), essais `tests/integration/equipe-droits-5a-*.test.ts`, `tests/unit-web/equipe-droits-5a-*.test.ts`, cette fiche.
**Attentes changées volontairement** (le lien fait par un autre compte ; ancienne et nouvelle attente dites au journal) :
`tests/integration/res-pers2-suite.test.ts` l. 105 ; `tests/integration/bao4-visa.test.ts` l. 342 et 437 (`probe` l. 335-343, fichier de
BAO-4) ; `tests/integration/res-pers-personnes.test.ts` l. 234 et 239 ; `tests/integration/res-pers-relance1.test.ts` l. 105 et 111. Au début,
chercher `setAccount` dans `tests/` et lister tout autre essai qui relie une personne au compte courant. Jamais `access/**`,
`catalog.ts`, `presets.ts`, les contrats. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Marc (Responsable d'Alpha) fusionne « Claire » dans « Hugo », puis tente de relier Hugo à son propre compte :
refusé, rien d'écrit, Marc ne lit pas les temps de Claire ; l'administrateur relie Hugo au compte de Marc : permis ; Paul relie Hugo au
compte de Marc : permis ; Marc délie sa propre personne : permis ; poste seul : inchangé ; chaque autre chemin du point 2. **Mutations** :
(s1) comparaison au compte courant retirée ; (s2) refus aussi au délier ; (s3) administrateur exempté ; (s4) un chemin du point 2 laissé
ouvert. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

## Étape 5b — on ne fusionne pas un nom dans sa propre personne, lancement (moment A, ORCH)

> **Décision de la coordination (D-274, Q-5a-1 ; par analogie avec la réponse 10 « Pas soi-même », au plus prudent ; réversible)** : en
> équipe, une fusion dont la personne gardée **est** celle du compte qui fusionne, ou **le devient** par cette fusion, est refusée ; un
> autre chef de projet ou l'administrateur la fait. Exemple : Marc, dont la personne « Marc » est liée à son compte, ne fusionne pas
> « Claire » dans « Marc » ; l'administrateur le peut, et les temps et les notes de Claire suivent alors Marc. *(Orchestrateur, moment A, D-274.)*

- **⚠️ Niveau 3, tenu par Opus 5.5 à effort élevé** (réponse 8) : règle de droits et données personnelles. Branche `claude/equipe-droits-5b`,
  partie de `551fa52bf`. **UC** : UC-36, UC-18. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. `people.merge` (`src/backend/modules/people/service.ts`, `merge`, l. 206-250) : en équipe (`accounts !== null`), refus `FORBIDDEN`, texte
   « Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur. » quand
   la personne gardée est liée au compte de l'acteur (`kept.accountId === this.s.actor.id`) **ou le serait** (personne gardée créée sous le
   nom du compte de l'acteur et liée à lui, l. 226-231). Le refus vient **après** les refus d'aujourd'hui (`planMerge`, deux comptes) et
   **avant toute écriture** ; il ne dit rien de plus qu'eux (même texte et même code dans tous les cas). Administrateur compris. Poste
   seul : rien ne change (essai 8 (f) de BAO-4 inchangé).
2. **Tous les chemins** vers une fusion : l'écran (`src/renderer/features/people/merge-dialog.tsx`, propositions de `PeopleList.tsx`),
   l'acceptation d'une proposition de fusion, le rejeu (EC-56 : l'acteur est le compte auteur, comme en 5a). Pour chacun : constat au
   journal et essai. Dire ce que devient au rejeu une fusion faite avant 5b et reçue d'un poste resté sur l'ancienne version (même choix
   que 5a, à confirmer par un essai ou à écrire comme limite).
3. La garde `ownPerson` (l. 240) reste (fusions déjà faites) ; son commentaire est mis à jour.
4. Écran : dans la fenêtre de fusion et les propositions, sa propre personne n'est pas proposée comme personne gardée en équipe (ou le
   bouton est désactivé avec la phrase du point 1). Guide 06 (« Temps passés », liste des personnes) : une phrase.
5. Aucun rôle, aucune ligne du catalogue, aucun préréglage, aucun contrat ne change (commentaire du contrat de `people.merge` : demande à la
   coordination, texte proposé au journal).

**Fichiers** : `src/backend/modules/people/**` et `src/renderer/features/people/**` (passage CH-272, zone RES-PERS2 close, tenue par la
coordination), guide 06 (une phrase), essais `tests/integration/equipe-droits-5b-*.test.ts`, `tests/unit-web/equipe-droits-5b-*.test.ts`,
cette fiche. **Attentes changées volontairement** (ancienne et nouvelle au journal) : `tests/integration/bao4-fusion.test.ts`, essais 8 (a)
et 8 (b) seulement (fichier de BAO-4, passage CH-272) ; au début, chercher `people.merge` dans `tests/` et lister tout autre essai qui
fusionne vers la personne du compte courant. Jamais `access/**`, `catalog.ts`, `presets.ts`, les contrats. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Marc (Contributeur de Beta, personne « Marc » liée à son compte) fusionne « Claire » dans « Marc » : refusé,
rien d'écrit (liste, alias, temps, notes ; `canReestimate` et `minePlanned` sur l'élément de Claire inchangés) ; l'administrateur fait la
même fusion : permis, temps et notes de Claire suivent Marc ; Paul la fait : permis ; Marc fusionne « Claire » dans « Hugo » (sans compte) :
permis ; personne gardée créée sous le nom du compte de Marc : refusé ; poste seul : inchangé ; même texte et même code partout, aucun
`access.denied` de plus. **Mutations** : (f1) comparaison au compte courant retirée ; (f2) administrateur exempté ; (f3) cas « le devient »
laissé ouvert ; (f4) refus placé après une écriture ; (f5) filtre de l'écran retiré. Chacune tuée. Rejouer `res-pers*`, `bao4-*`,
`cal-personnes*`, `equipe-droits-5a-*`. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture indépendante du moment A (niveau 3 tenu par Opus 5.5, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. Remplacer « `merge`, l. 206-250) » par « `merge`, l. 206-246) ».

2. Remplacer « (`kept.accountId === this.s.actor.id`) **ou le serait** (personne gardée créée sous le nom du compte de l'acteur et liée à lui, l. 226-231). Le refus vient **après** les refus d'aujourd'hui (`planMerge`, deux comptes) et **avant toute écriture** »
   par « **ou le serait** (créée sous le nom du compte de l'acteur et liée à lui : `linked`, l. 230, bloc `if (plan.create)` l. 227-233). Le prédicat est celui de `ownPerson` (l. 240) : le lien réel `keptLink`, jamais `keptAccountId` (l. 213), qui compte aussi un compte du même nom lié à une autre personne (essai 8 (c)). Le lien à venir est calculé une seule fois, avant l'`INSERT` (l. 231) et le `DELETE` (l. 234), puis réemployé par le bloc de création. Le refus vient juste après le refus des deux comptes (l. 216-223), donc après `planMerge` (l. 209-210), et avant toute écriture ».
   - Raison : `kept` vaut `null` quand la personne gardée est créée (l. 211), et `keptAccountId` refuserait à tort les cas 8 (c) et « détour ».

3. Point 2, remplacer tout le texte par :
   « **Tous les chemins** vers une fusion :
   - À l'écran, une seule fenêtre appelle `people.merge` (`merge-dialog.tsx` l. 48). Elle s'ouvre depuis trois endroits : les propositions de la liste (`PeopleList.tsx` l. 380-392), la fusion libre (l. 394-410) et les propositions au-dessus de la charge (`merge.tsx`, `MergeProposalsBlock`, l. 60-72).
   - Aucune acceptation de proposition côté serveur : les propositions sont calculées à l'écran (`mergeProposals`, `src/core/people`).
   - Aucun rejeu : `people.merge` est propre au poste (`sync/recovery-fields.ts` l. 579 ; `people/index.ts` l. 5-8 et 45, `uncapturedMethods: ['people.*']` ; essai existant `bao4-deux-postes.test.ts` l. 148-176).
   - Constat au journal pour chaque chemin, avec ces références ; essai pour l'écran.
   - Limite à écrire : quand la liste sera partagée entre postes, la garde sera à revoir à la réception. »
   - Raison : « comme en 5a » est faux, 5a ne traite pas le rejeu (fiche l. 263-291) ; et aucune fusion n'est « reçue d'un autre poste ».

4. Remplacer « La garde `ownPerson` (l. 240) reste (fusions déjà faites) ; son commentaire est mis à jour. »
   par « La garde `ownPerson` (l. 240-243) reste, en défense pour le cas où la règle 5b, réversible, serait levée. En équipe, elle n'est plus atteinte, puisque la fusion est refusée avant : son commentaire le dit. Elle ne change rien aux fusions faites avant 5b (alias déjà posé, limite écrite ; « Défaire la fusion » reste possible). La mutation s4 de 5a devient équivalente en équipe : le dire au journal. »
   - Raison : la garde ne s'exécute qu'au moment de la fusion, elle n'agit donc pas sur les « fusions déjà faites ».

5. Point 4, remplacer tout le texte par :
   « Écran, **dans `MergeDialog` seulement** (les trois entrées l'ouvrent) :
   - En équipe, si l'une des deux écritures est la personne du compte courant, ou le deviendrait, « Fusionner » est désactivé et la phrase du point 1 est dite. L'autre sens est déjà refusé par le serveur : une personne liée ne s'absorbe pas (`planMerge` l. 273), le nom d'un compte non plus (`service.ts` l. 216).
   - « Ce sont deux personnes différentes » et « Ne rien fusionner » restent.
   - La phrase est une constante de `people-messages.ts`, égale mot pour mot au texte du serveur (essai, comme `SELF_LINK_NOTE`).
   - `PeopleList` passe le compte courant et les comptes, déjà lus l. 273-274, sans lecture nouvelle ; `MergeProposalsBlock` lit `access.status` une fois.
   - Guide `docs/guide/06-risques-budget.md`, section « Personnes : liste, choix et fusion confirmée » (l. 527) : réécrire la puce l. 590-594 (« rien ne suit quand la personne gardée est celle de votre propre compte », devenue fausse) et ajouter une phrase après celle de 5a (l. 605-607). »
   - Raison : la section « Temps passés » n'est pas la bonne. Masquer seulement un choix présélectionnerait un sens que le serveur refuse avec un autre texte.

6. CH-12, ajouter au point 1 :
   « Le prédicat « la personne gardée est ou deviendrait celle de ce compte » est **une seule fonction pure** dans `src/core/people/index.ts`, à côté de `planMerge`. `merge` et `MergeDialog` l'appellent tous les deux ; l'écran ne recopie pas la règle de la l. 230. »
   - Ajouter « `src/core/people/index.ts` (cette fonction seulement) » aux Fichiers et à CH-272 (zone RES-PERS2 close, CH-126).
   - À défaut : l'écran ne traite que `accountId === currentAccount`, et le cas « le devient » est laissé au message du serveur (limite écrite).

7. Remplacer « guide 06 (une phrase) » par « `docs/guide/06-risques-budget.md`, section « Personnes : liste, choix et fusion confirmée » seulement (l. 590-594 et 605-607 ; fichier commun à BAO-8 et BAO-4, à inscrire à CH-272) ».

8. Après « essais 8 (a) et 8 (b) seulement (fichier de BAO-4, passage CH-272) », ajouter :
   « ; `tests/integration/equipe-droits-5a-pas-soi.test.ts`, essais l. 227 et l. 253 : la fusion vers la personne de Marc, liée ou créée liée, réussissait ; elle est désormais refusée. « Le détour » (l. 266) et les autres essais de ce fichier ne changent pas.
   Gardes à laisser vertes sans les modifier (fichiers RES-PERS2) :
   - `tests/unit-web/res-pers2-ecran.test.ts` l. 140-145 : texte exact `<MergeDialog names={open.names} listed={known} known={known} refusable onDone={done}`, donc un prop nouveau va après `onDone={done}`.
   - Faux de `useQuery` qui alternent liste puis `access.status` (`res-pers2-ecran.test.ts` l. 28-33, `equipe-droits-5a-ecran.test.ts` l. 17-24) : aucun `useQuery` nouveau dans `PeopleList`.
   - `tests/unit-web/res-pers-relance1.test.ts` l. 20-23 et 67-68.
   S'il faut en changer une : demande à la coordination. »

9. Remplacer « Marc (Contributeur de Beta, personne « Marc » liée à son compte) »
   par « Marc (Responsable d'Alpha, ce qui lui donne `people.merge`, et Contributeur de Beta ; personne « Marc » liée à son compte ; sans 5b, la même fusion est permise et `canReestimate` passe à vrai, ce qui rend l'essai rouge d'abord) ».
   - Raison : le Contributeur n'a pas `people.merge` (`catalog.ts` l. 1272, « Pas le Contributeur », et l. 1282). Le refus viendrait du droit, avec un `access.denied` : l'essai passerait sans le code et ne tuerait pas f1.

10. Dans les essais, après « Paul la fait : permis ; », ajouter :
    « l'administrateur, dont la personne « Admin » est liée à son compte, fusionne « Claire » dans « Admin » : refusé (tue f2) ; personne gardée créée sous le nom du compte de Marc alors que ce compte est déjà lié à une autre personne : permis (8 (c)) ; Marc fusionne « Claire » dans sa personne « Marc » déliée : permis (détour de 5a) ; Marc fusionne « Paul » (nom d'un compte) dans « Marc » : refus des deux comptes (`VALIDATION`), pas celui de 5b ; ».
    - Raison : aucun essai listé ne tue f2, et aucun ne protège contre un refus trop large.

11. Remplacer « (f4) refus placé après une écriture »
    par « (f4) garde placée avant le refus des deux comptes ; (f6) `keptAccountId` à la place du lien réel ».
    - Raison : f4 telle qu'écrite est équivalente. La fusion tourne dans `this.s.tx` (l. 207) : un refus après une écriture annule tout, et « rien d'écrit » reste vrai. L'ordre se vérifie par lecture du code.

12. Remplacer « Rejouer `res-pers*`, `bao4-*`, `cal-personnes*`, `equipe-droits-5a-*`. »
    par « Rejouer `res-pers*` (intégration et `unit-web`), `bao4-*`, `cal-personnes*`, `equipe-droits-5a-*` (dont `equipe-droits-5a-ecran`), et les essais du guide `bao8-mots-outil`, `cal-mots-depart`, `bao26-nivellement` (comme en 5a). »

13. Hors de la section, deux ajouts de la coordination :
    - Dans « Appliqué sans question… à dire au propriétaire » (fiche l. 42-49), ajouter « Fusion dans sa propre personne (Q-5a-1, par analogie avec la réponse 10) : refusée en équipe, même pour l'administrateur ; un autre la fait (étape 5b). »
    - D-274 dans `DECISIONS.md` dit « est celle du compte qui fusionne », sans « ou le devient » : à compléter à l'intégration.

**Décisions de la coordination sur les points ouverts** *(Orchestrateur, moment A, D-274.)*
- Les cas rares sont tranchés comme la relecture le propose : l'administrateur seul ne fusionne pas dans sa propre personne (il donne
  d'abord le droit à un autre compte ; le guide le dit) ; les fusions faites avant 5b ne sont pas défaites d'office (limite écrite,
  « Défaire la fusion » reste permis) ; « Ce sont deux personnes différentes » reste permis ; le détour (personne déliée au nom de son
  compte) reste permis ; partage futur de la liste : garde à revoir à la réception (limite).
- La règle est dite au propriétaire par la coordination (réversible) ; aucune question n'est posée par la session.

## Étape 1c — le N+1 ne lit jamais plus que son subordonné, lancement (moment A, ORCH)

> **Décision de la coordination (D-274 ; demande 3 de G-0, règle des fuites D-267, au plus prudent ; réversible)** : la lecture dérivée du
> responsable (N+1) ne naît que d'un accès qui donne au subordonné **au moins la lecture de tout le projet**. Exemple : Carla a un rôle fait
> main « Actions d'Alpha » ; Sophie, sa responsable, ne lit pas Alpha par elle. Si Carla a Lecture ou Modification sur Alpha, ou en est
> propriétaire, Sophie lit Alpha (comme aujourd'hui). *(Orchestrateur, moment A, D-274.)*

- **⚠️ Niveau 3, tenu par Opus 5.5 à effort élevé** (réponse 8) : droits. Branche `claude/equipe-droits-1c`, partie de `551fa52bf`. **UC** :
  UC-08, UC-36. En parallèle de G1a (même fichier `sharing.ts`, lignes distinctes : 1c ne touche que `derivedReads` et son commentaire). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. `derivedReads` (`src/core/access/sharing.ts` l. 121-134) : une attribution limitée à un projet ne compte que si son rôle donne **au
   moins tout ce que donne le rôle système Lecture** sur ce projet (Propriétaire, Lecture, Modification, ou un rôle libre qui contient ces
   lectures, sur le projet entier). Un rôle limité à un type, à des objets ou à une règle (« @moi ») n'en donne aucune. La comparaison
   réemploie les aides de `src/core/access/decision.ts` (`selectorCovers`, `scopeCovers`) si l'une convient ; sinon une seule aide, dans
   `sharing.ts` (CH-12). Le commentaire de la fonction (l. 79-84) dit la règle.
2. Appelant : `src/backend/modules/access/service.ts` l. 831 (passage CH-273, cette ligne seule) donne les rôles. `delegation.ts` et
   `decision.ts` (consommateurs) ne changent pas.
3. Réception sur les postes : la lecture dérivée est calculée sur chaque poste à partir des attributions et des rôles reçus ; vérifier que
   `reach.ts` et la synchronisation n'en gardent aucune copie (constat au journal ; aucun changement attendu).
4. Guide 13 (« Comptes et équipe », responsable N+1) : une phrase.

**Fichiers** : `src/core/access/sharing.ts` (`derivedReads` et son commentaire), passage CH-273, guide 13 (une phrase), essais
`tests/unit/equipe-droits-1c-*.test.ts`, `tests/integration/equipe-droits-1c-*.test.ts`, cette fiche. Jamais `catalog.ts`, les contrats,
les écrans. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Sophie, N+1 de Carla ; Carla a un rôle libre limité au type « action » d'Alpha : Sophie ne lit ni le projet ni
ses éléments ni sa liste (refus neutre, rien de plus) ; Carla Lecture, Modification ou propriétaire d'Alpha : Sophie lit Alpha ; rôle libre
qui contient Lecture et plus : lit ; rôle « @moi » : ne lit pas ; chaîne N+2 : même règle ; retrait de l'accès de Carla : lecture retirée ;
deux postes (`partage-projet-deux-postes`) : même résultat. Rejouer `partage-projet*`, `tests/unit/access.test.ts`, `bao27-*`,
`acces-fuites-*`, `coord-d268-*`. **Mutations** : (n1) filtre retiré ; (n2) un seul droit de lecture suffit ; (n3) chaîne indirecte
ignorée. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture indépendante du moment A (niveau 3 tenu par Opus 5.5, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. **Mauvaises lignes.** `derivedReads` est aux l. 124-137 (la conception l. 65 le dit aussi).
   - Remplacer : `1. `derivedReads` (`src/core/access/sharing.ts` l. 121-134) : une attribution`
   - Par : `1. `derivedReads` (`src/core/access/sharing.ts` l. 124-137) : une attribution`

2. **Aide commune.** La consigne nomme une aide qui ne convient pas et ouvre la porte à une seconde implémentation (CH-12).
   - Remplacer : `réemploie les aides de `src/core/access/decision.ts` (`selectorCovers`, `scopeCovers`) si l'une convient ; sinon une seule aide, dans` + `` `sharing.ts` (CH-12). ``
   - Par : `réemploie l'aide commune « détient au moins » de `src/core/access/delegation.ts` : pour chaque permission de `SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.read]`, `asGranted` (l. 113) sur la portée de l'attribution, puis `canDelegate` (l. 79-110) avec les seules permissions du rôle de cette attribution (passées par `asGranted`). Aucune boucle « capacité par capacité » réécrite (CH-12) ; `scopeCovers` (portée contre une cible d'appel) ne convient pas. Le catalogue est un paramètre (`ACCESS_RULES` fourni par l'appelant), jamais importé dans `sharing.ts`. L'import `sharing.ts` → `delegation.ts` ferme un cycle déjà présent dans l'autre sens : toléré (usage dans les fonctions seulement), dit dans le commentaire ; un essai importe `sharing.ts` seul, en premier.`

3. **Préréglages, cas rares et piège avec G1a.**
   - Remplacer : `Un rôle limité à un type, à des objets ou à une règle (« @moi ») n'en donne aucune.`
   - Par : `Un rôle limité à un type, à des objets ou à une règle (« @moi ») n'en donne aucune. Conséquence assumée (au plus prudent, réversible, signalée au propriétaire) : les préréglages Contributeur, Valideur et Observateur (`presets.ts` l. 12-24, sans les quatre lectures de l'assistant, `catalog.ts` l. 711-716) n'en donnent pas ; Responsable de projet et Administrateur en donnent. Chaque attribution est jugée seule (deux rôles qui ensemble couvriraient Lecture : aucune). Rôle introuvable, accès personnalisé (`systeme-personnalise`, conception § 3.5 C8) : aucune. Les rôles ne sont jamais reconnus par leur identifiant (`isSharingRole`, `Object.values(SHARING_ROLE_IDS)` : G1a y ajoute `custom`) : seule la comparaison des permissions décide. Une attribution d'espace ne donne toujours rien (inchangé). Subordonné désactivé : règle de P1b inchangée (essai l. 229-232).`

4. **Appelant trop étroit.** Les rôles sont lus l. 828, à l'intérieur de l'objet littéral : la ligne 831 seule ne peut pas les passer.
   - Remplacer : `2. Appelant : `src/backend/modules/access/service.ts` l. 831 (passage CH-273, cette ligne seule) donne les rôles.`
   - Par : `2. Appelant : `src/backend/modules/access/service.ts` `load()` l. 822-833 (passage CH-273, cette fonction seule : les rôles lus dans une constante, puis `derivedReads(accounts, assignments, roles, ACCESS_RULES)`).`
   - La coordination élargit dans le même sens les lignes du registre `UC08.n1-pas-plus` (l. 709) et `CH-273` (l. 1576), qui disent « l. 831 ».

5. **Dépendance nouvelle aux rôles.** La lecture dérivée dépend désormais aussi des rôles.
   - Remplacer : `3. Réception sur les postes : la lecture dérivée est calculée sur chaque poste à partir des attributions et des rôles reçus ;`
   - Par : `3. Réception sur les postes : la lecture dérivée est calculée sur chaque poste à partir des attributions et des rôles reçus ; elle dépend désormais des rôles : vérifier que `updateRole` (l. 5070) et `deleteRole` (l. 5125), locaux ou rejoués, vident l'état (`invalidate`, l. 755) ; le point décide la réception par le même `load()` (`sync-server/authority.ts` l. 1921, 2119) ;`

6. **Fichiers manquants.**
   - Remplacer : `**Fichiers** : `src/core/access/sharing.ts` (`derivedReads` et son commentaire), passage CH-273, guide 13 (une phrase), essais`
   - Par : `**Fichiers** : `src/core/access/sharing.ts` (`derivedReads`, son commentaire et la ligne d'import, l. 7-8, à signaler à G1a), passage CH-273, `docs/guide/13-comptes-equipe.md` (la puce « un **projet de l'équipe** … », l. 215, réécrite : pas une phrase de plus qui la contredirait), `tests/unit/partage-projet.test.ts` (les trois appels de `derivedReads`, l. 167, 187, 191 : rôles et catalogue ajoutés, attentes inchangées), essais`

7. **Essais qui prouvent vraiment la règle.** Plusieurs essais listés passent déjà sans le code ; le cas N+2 doit être négatif.
   - Remplacer : `chaîne N+2 : même règle ; retrait de l'accès de Carla : lecture retirée ;`
   - Par : `chaîne N+2 : le N+2 ne lit pas non plus par le rôle limité de Carla ; rôle avec « Lire un projet » seul (`projects.get`) sur Alpha : Sophie ne lit pas ; préréglage Contributeur copié, sur Alpha : ne lit pas, Responsable de projet : lit ; rôle à lecture de nature mais de portée « Beta », attribué sur Alpha : ne lit pas ; deux attributions qui ensemble couvriraient Lecture : ne lit pas ; attribution `systeme-personnalise` avec grille (état unitaire) : ne lit pas ; rôle libre de Carla modifié (`updateRole`) pour perdre une lecture : lecture de Sophie retirée aussitôt, et sur l'autre poste après synchronisation ; onglet Partage du propriétaire (`managerReaders`) sans Sophie, `accountReach` de Sophie = `none`, aperçu sans « Responsable (N+1) » ; retrait de l'accès de Carla : lecture retirée ;`

8. **Mutations.** (n3) ne touche pas le code nouveau, car `subordinatesOf` ne change pas.
   - Remplacer : `**Mutations** : (n1) filtre retiré ; (n2) un seul droit de lecture suffit ; (n3) chaîne indirecte ignorée. Chacune tuée.`
   - Par : `**Mutations** : (n1) filtre retiré ; (n2) une seule permission de lecture suffit ; (n3) règle de la permission ignorée (« @moi » accepté) ; (n4) portée ignorée (type ou objet accepté) ; (n5) « Lire un projet » seul suffit (patron `entire` de `reach.ts`) ; (n6) rôles reconnus par identifiant (`levelOfRole`/`isSharingRole`) au lieu des permissions ; (n7) intersection avec la portée de l'attribution ignorée ; (n8) union des attributions au lieu d'une à une. Chacune tuée.`

9. **Essais à rejouer.**
   - Remplacer : `` `acces-fuites-*`, `coord-d268-*`. **Mutations** ``
   - Par : `` `acces-fuites-*`, `coord-d268-*`, `equipe-droits-g0-*` (et `equipe-droits-g1a-*` si G1a est intégrée d'abord : son `it` nommé du N+1 change, il est recalé par l'intégration, pas par 1c). **Mutations** ``

**Décisions de la coordination (elles remplacent les corrections 3 et 7 là où elles diffèrent)** *(Orchestrateur, moment A, D-274.)*
- **Règle retenue (au plus prudent, réversible, sans question au propriétaire)** : la lecture dérivée du N+1 garde ce qui marche
  aujourd'hui pour les préréglages (« Sophie lit les projets de son équipe », D-274 (1)) et ne donne jamais plus que le subordonné :
  1. `MANAGER_READ_PERMISSIONS` devient **la lecture de chaque groupe du catalogue sauf `providers`** (sélecteurs `group`, nature
     `read`) : le N+1 ne lit plus, par sa lecture dérivée, l'historique des demandes à l'assistant (`providers.preview`, `providers.runs`,
     `providers.askPreview`, `providers.askRuns`), que Contributeur, Valideur et Observateur ne lisent pas non plus. Si la liste des groupes
     (`ACCESS_GROUPS`, `catalog.ts` l. 68) ne peut pas être lue sans cycle, elle est passée en paramètre comme le catalogue ; le dire.
  2. Une attribution limitée au projet ne fait naître la lecture dérivée que si les permissions de **son** rôle couvrent ces
     permissions-là (aide `canDelegate`, correction 2). Ainsi : Propriétaire, Lecture, Modification, Responsable de projet,
     Contributeur, Valideur, Observateur → Sophie lit Alpha (sans l'assistant) ; rôle libre limité à un type, à des objets, à une règle
     « @moi », « Lire un projet » seul, deux attributions qui ensemble couvriraient → aucune lecture dérivée.
  3. Essais (remplacent ceux de la correction 7 qui diffèrent) : préréglage Contributeur sur Alpha → Sophie lit Alpha mais **pas**
     `providers.runs` d'Alpha ; Lecture sur Alpha → Sophie lit Alpha mais pas `providers.runs` ; rôle « Actions d'Alpha » → ne lit pas ;
     les autres cas de la correction 7 inchangés. `tests/unit/partage-projet.test.ts` l. 217 (« même étendue que le rôle Lecture ») :
     attente changée volontairement en « Lecture sans le groupe `providers` » (ancienne et nouvelle au journal). Mutation de plus :
     (n9) groupe `providers` gardé dans `MANAGER_READ_PERMISSIONS`.
  4. Guide 13 : la puce l. 215 le dit (le responsable lit les projets de son équipe quand son collaborateur les lit en entier, sans
     l'historique des demandes à l'assistant).
- **Subordonné désactivé** (le N+1 continue de lire) : hors de 1c, inscrit comme demande pour l'étape 2. **Versions mélangées** : noté au
  journal, rien à construire.

## Tranche G1a — la grille compilée, noyau pur, lancement (moment A, ORCH)

- **⚠️ Niveau 3, tenu par Opus 5.5 à effort élevé** (réponse 8) : droits. Branche `claude/equipe-droits-g1a`, partie de `551fa52bf` (contrat G0
  appliqué par la coordination : `551fa52bf`). **UC** : UC-08, UC-36. Chiffrage : au moins 7 h (conception § 4.3). *(Orchestrateur, moment A, D-274.)*
- **Référence** : `docs/conception/grille-droits-2026-11-27.md` § 2 (contrat), § 3.1 à 3.3 (sujets, compilation, classement), § 4.1 (ligne
  G1a) ; réponses 11 (Valider comprend Modifier), 12 (un sujet se donne en entier), 13 (aucun profil prêt) ; question 4 tranchée « oui »
  (la fiche du projet est toujours au moins sur Voir). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. `src/core/access/domains.ts` : table des **places** de chaque capacité du catalogue (ligne et niveau, ou « hors grille ») et socle (§ 3.2,
   règle 7 ; examiner une par une les lectures `anyScope`, dont `resources.person`, `recordingShares.grants`, `methods.archivedDrafts`,
   `connectors.m365Accounts`). Refaire la sonde du § 3.3 **sur la tête** (le nombre de capacités a pu changer depuis 666 : le dire).
2. `src/core/access/grid.ts` : `compileGrid(grille, types de la méthode)` pure → `AccessPermission[]` d'aujourd'hui, jamais enregistrée ;
   règles 1 à 8 du § 3.2 (famille E type par type, L, K seulement si toutes les lignes d'éléments sont au moins sur Modifier, lignes de
   module, resserrement, socle) ; grille `null` ou incomprise → liste vide.
3. `src/core/access/sharing.ts` : identifiant et libellé du rôle système de l'accès personnalisé (`SHARING_ROLE_IDS.custom`), niveau
   `custom` hors de `HeldLevel` tant que G1b n'est pas là. **Seulement ces constantes** : 1c change `derivedReads` en parallèle.
4. `src/core/access/index.ts` : exporte `domains.ts` et `grid.ts`.
5. **Rien de branché** : aucun fichier du serveur, ni `catalog.ts`, ni migration, ni écran, ni contrat (tout besoin de contrat :
   demande à la coordination).

**Fichiers** : `src/core/access/{domains,grid,sharing,index}.ts` (`sharing.ts` : constantes du rôle système seulement), essais
`tests/unit/equipe-droits-g1a-compilation.test.ts` et `tests/integration/equipe-droits-g1a-sens-inchange.test.ts`, la conception (si le
classement change), cette fiche. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (§ 4.1, ligne G1a) : instantané des places (0 orpheline, 0 double ; une méthode ajoutée ailleurs fait échouer
l'essai tant que sa place n'est pas relue) ; chaque niveau compile le précédent ; K seulement si tout est sur Modifier ; resserrement ; tout
sur Voir ⊆ Lecture et tout au plus haut ⊆ Modification, capacité par capacité (jamais plus que le partage simple) ; grille `null` → liste
vide ; `sens-inchange` : décisions d'aujourd'hui sur un jeu fixe (Marc, Paul, Tom, Nadia, Sophie ; un rôle libre par type ; un rôle à
règle « @moi »), instantané. **Le cas « N+1 d'un compte à rôle limité » change avec 1c** : ne pas le figer dans l'instantané, ou le mettre
dans un `it` à part, nommé, que l'intégration recalera. **Mutations** : niveau qui ne compile pas le précédent ; K sans condition ; capacité
« hors grille » compilée ; une capacité classée deux fois. Chacune tuée. Rejouer `tests/unit/access.test.ts`, `equipe-droits-g0-*`,
`partage-projet*`. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture indépendante du moment A (niveau 3 tenu par Opus 5.5, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. Remplacer :
   « 3. `src/core/access/sharing.ts` : identifiant et libellé du rôle système de l'accès personnalisé (`SHARING_ROLE_IDS.custom`), niveau `custom` hors de `HeldLevel` tant que G1b n'est pas là. **Seulement ces constantes** : 1c change `derivedReads` en parallèle. »

   par :
   « 3. `src/core/access/sharing.ts` : deux constantes nouvelles **hors de `SHARING_ROLE_IDS`** : `CUSTOM_SHARING_ROLE_ID = 'systeme-personnalise'` et `CUSTOM_SHARING_ROLE_NAME = 'Partage : Personnalisé'` (conception § 3.5 C5 ; `api/access.ts` l. 115 ; essai G0 l. 154). Ne changent pas : `SHARING_ROLE_IDS`, `SharingRoleId`, `isSharingRole`, `levelOfRole`, `SHARING_ROLE_PERMISSIONS`, `SHARING_ROLE_NAMES`, `HeldLevel`, `ShareLevel` et l'import de la l. 7. Les y mettre ferait rougir `tests/unit/partage-projet.test.ts` l. 50 et 86, verrouillerait le rôle par `isSharingRole` (`service.ts` l. 5074 et 5129) et ferait compter l'accès personnalisé comme un partage par 1c (contraire à C8). G1b décidera de les y ranger. Ajout après `isSharingRole` (l. 49-51), loin des l. 77-137 de 1c. **Seulement ces constantes.** »

2. Remplacer :
   « 2. `src/core/access/grid.ts` : `compileGrid(grille, types de la méthode)` pure → `AccessPermission[]` d'aujourd'hui, jamais enregistrée ; »

   par :
   « 2. `src/core/access/grid.ts` : `compileGrid(grille: AccessGrid | null, projectId: string, types: readonly Pick<ObjectTypeDef, 'key' | 'traits'>[])`, fonction pure → `AccessPermission[]` d'aujourd'hui, jamais enregistrée.
   - Seulement des sélecteurs `{ kind: 'capability', method }` : jamais `group`, `nature` ni `all`, pour qu'une méthode non classée ne soit accordée par aucune case (règle 1).
   - Aucune `rule`.
   - Portée `{ kind: 'project', projectId }` ou `{ kind: 'type', typeKey, projectId }` : jamais l'espace, jamais un type sans projet.
   - La grille est relue par `accessGridSchema` (contrat l. 307) ; un refus rend une liste vide.
   - Aides réemployées (CH-12) : `accessGridLevel`, `accessLevelAtLeast`, `gridLineOfTraits`. »

3. Après « grille `null` ou incomprise → liste vide. », ajouter :
   « Choix prudents :
   - « Toutes les lignes d'éléments » (pour K et pour le resserrement) désigne les dix lignes `phases`, `actions`, `decisions`, `risques`, `changements`, `livrables`, `budget`, `reunions`, `documents`, `autres`, que la méthode leur donne un type ou non (une case absente vaut Aucun).
   - Une capacité de la famille E dont la cible ne porte pas de type (`board.get`, `board.moveCards`, `label.get`, `checklist.counts`…) n'est compilée sur le projet qu'avec le resserrement. Sinon elle n'est pas accordée, et le journal la nomme.
   - L n'est compilée que si au moins un type de la méthode est sur une ligne au moins sur Voir.
   - Une méthode à `equivalentTo` (rejeu) a la place de sa source. »

4. Après « `connectors.m365Accounts`) », ajouter :
   « Critère du socle : une lecture `anyScope` vaut pour tout l'espace, et un accès personnalisé lit toujours `projects.get`. Ne reste donc au socle qu'une lecture qui ne rend aucune donnée d'un sujet (projets, méthodes, modèles, convertisseurs). `resources.person` (`resources/service.ts` l. 222-250 : affectations et charge des projets lus) est « hors grille » pour un accès personnalisé et nommée pour G1b. Dans le doute, hors du socle. Une lecture de `projet` qui rend les données d'un autre sujet n'y reste que si son module redemande la capacité de ce sujet (exemple : `reports/service.ts` l. 177-178, `readsStoredBudget`) ; sinon elle va sur la ligne de ce sujet, ou hors grille. Le visa d'un document est à la tête (`docReview.*`, `catalog.ts` l. 954-963) : à classer (voir les points ouverts). »

5. Remplacer :
   « instantané des places (0 orpheline, 0 double ; une méthode ajoutée ailleurs fait échouer l'essai tant que sa place n'est pas relue) »

   par :
   « instantané des places, écrit en clair dans le fichier d'essai (aucun `toMatchSnapshot` : le dépôt n'en a aucun, `__snapshots__` serait hors des fichiers attribués, et `-u` le réécrirait sans relecture).
   - La table est rangée par place (ligne × niveau, socle, hors grille), pour qu'une méthode classée deux fois reste possible et soit vue.
   - Chaque méthode de `buildRules(API_MODULE_PARAMS)` a une seule place, et chaque méthode de la table existe au catalogue (0 orpheline, 0 double, 0 périmée).
   - Sont « hors grille » par règle, sans liste : les méthodes d'administration, les toujours permises, et les méthodes à cible espace sans `anyScope`.
   - Seule une lecture ou une écriture nouvelle à cible projet, élément ou entité fait échouer l'essai, avec un message qui nomme la méthode et la procédure.

   **Procédure pour les autres chantiers** (demande G1a-D1, à inscrire au registre et à `docs/CONTRACTS.md` par la coordination) : une session qui ajoute une méthode lui donne sa place dans `domains.ts` (une ligne ; « hors grille » si elle ne sait pas), par un passage nommé comme pour `catalog.ts`, ou bien la coordination le fait au moment C. EQUIPE-DROITS relit ces places avant G1b. »

6. Remplacer :
   « tout sur Voir ⊆ Lecture et tout au plus haut ⊆ Modification, capacité par capacité (jamais plus que le partage simple) »

   par :
   « tout sur Voir ⊆ Lecture et tout au plus haut ⊆ Modification, capacité par capacité. La comparaison se fait par `decide` (`decision.ts`) sur un même état pur : d'un côté un rôle libre portant `compileGrid(…)`, attribué sur Alpha ; de l'autre, comme témoins, les rôles système Lecture et Modification sur Alpha. Elle porte sur chaque capacité du catalogue et sur les cibles Alpha (projet, chaque type, un élément), Bêta et l'espace (jamais plus que le partage simple).
   - Aucune aide de comparaison nouvelle dans `src/` (CH-12).
   - « Chaque niveau compile le précédent » se compare de la même façon.
   - Dans `compileGrid` d'une grille tout au plus haut, aucune méthode hors grille : `projects.delete`, `archive`, `migrate`… sont des écritures, que « ⊆ Modification » ne voit pas. »

7. Remplacer :
   « ne pas le figer dans l'instantané, ou le mettre dans un `it` à part, nommé, que l'intégration recalera. »

   par :
   « ne pas le figer (aucune attente posée sur une fuite connue, D-267).
   - Dans le jeu, le compte au rôle libre par type et celui au rôle « @moi » n'ont pas de responsable.
   - Sophie n'est N+1 que de comptes en Lecture, en Modification ou propriétaires : 1c ne change pas ces cas.
   - `sens-inchange` est un **témoin** : vert dès le départ, il fige l'existant pour G1b. Sa force est prouvée par la mutation m9. »

8. Remplacer :
   « une capacité classée deux fois. Chacune tuée. »

   par :
   « une capacité classée deux fois ; (m5) resserrement appliqué alors qu'une ligne d'éléments diffère ; (m6) sélecteur `group` ou `nature` au lieu de `capability` (une méthode fictive non classée devient accordée) ; (m7) portée sans projet (type sans `projectId`, ou espace), donc une décision accordée sur Bêta ; (m8) grille refusée par `accessGridSchema` compilée quand même (`enregistrements` au-dessus de `reunions`) ; (m9) une décision d'aujourd'hui changée dans `decision.ts` (`intersectScope` ignore le projet d'un type), donc `sens-inchange` rouge. Chacune tuée. »

9. Remplacer :
   « Rejouer `tests/unit/access.test.ts`, `equipe-droits-g0-*`, `partage-projet*`. »

   par :
   « Rejouer `tests/unit/access.test.ts`, `equipe-droits-g0-*` (vert sans retouche : le texte G0 de `domains.ts` reste tel quel, seulement des ajouts), `tests/unit/partage-projet.test.ts` et `tests/integration/partage-projet*.test.ts` (pas l'e2e : rien n'est branché). Lancer aussi `npm run typecheck`, `npm run lint:boundaries`, et `check-overlaps --statique --chantier EQUIPE-DROITS` au début et à la fin. »

10. Après la phrase « **Fichiers** : … cette fiche. », ajouter :
    « Passage borné à inscrire par la coordination avant l'envoi (CH-274) : `src/core/access/{domains,grid,index}.ts`. `sharing.ts` est couvert par CH-273. Le contrôle signale aujourd'hui `FICHIER_HORS_ATTRIBUTION` pour UC08.grille-g1a (registre l. 711). »

**Décisions de la coordination sur les points ouverts** *(Orchestrateur, moment A, D-274.)*
- **Visa d'un document dans la grille** (au plus prudent, réversible ; la question pourra être montrée au propriétaire avec la maquette
  de G2) : les lectures `docReview.*` sur `documents`, Voir ; **toutes les écritures `docReview.*` sur `documents`, Valider** (le service
  garde « seul le relecteur nommé »).
- Cas rares des corrections 3 et 4 : tranchés comme la relecture le propose.
- **Témoin `sens-inchange` et 1c** : 1c change la lecture dérivée du N+1 (sans le groupe `providers`, et rien depuis un rôle limité) ; le
  témoin ne fige **aucune décision d'un N+1** (Sophie n'y est pas responsable), pour ne pas dépendre de l'ordre d'intégration.
- Passage CH-274 inscrit par la coordination (`src/core/access/{domains,grid,index}.ts`) ; la procédure G1a-D1 sera inscrite au registre et
  à `docs/CONTRACTS.md` à l'intégration de G1a.

## Tranche G1a, relance 1 (relecture du moment C et réponse 15, moment A, ORCH)

> **Décision du propriétaire (D-274, réponse 15, mot pour mot)** : à « Marc met « Temps : Modifier » pour Paul sur le projet Alpha.
> Qu'est-ce que Paul peut faire ? » : « ses heures mais le terme modifier est pas bon car tous le monde doit pouvoir modifier ses propres
> heures ». *(Orchestrateur, moment A, D-274.)*

- **Niveau 3 : Fable 5.2** (droits). Branche `claude/equipe-droits-g1a` (la même), partie de sa tête `82c781666` ; fusionner d'abord
  `claude/orch-sauvegarde` (tête `0f75fdb3d` ou plus récente, qui contient G1a et 1c intégrées, l'appel de `derivedReads` de l'essai
  témoin déjà aligné) et le dire au journal. **UC** : UC-08, UC-36. *(Orchestrateur, moment A, D-274.)*
- Relecture du moment C (niveau 3, Fable 5.2) : « conforme avec réserves » ; R1 et R2 à corriger avant G1b. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Réponse 15 (G1a-Q1 close)** : `timesheets.set` et `timesheets.setRemaining` (ses propres heures et son reste à faire) vont au
   **socle** : accordés à toute grille dès qu'elle existe, quel que soit le niveau de « Temps ». « Temps : Voir » = voir les heures de
   l'équipe ; « Modifier » = saisir celles des autres (`timesheets.setFor`), capacités, affectations ; « Valider » = visa (jamais sur ses
   propres heures, réponse 2, contrôle du service inchangé). L'invariant « tout sur Voir ⊆ Lecture » garde ces deux capacités à part,
   nommées dans l'essai (le partage Lecture recevra la même règle avec G1b, lecture de la coordination). Conception § 3.3 (table B) et
   § 5.2 point 5 recalés dans le même sens.
2. **R1** : l'essai des comptes ne fige plus les totaux (`catalogue`, `parRegle`, `administration`, `toujours`) ni la liste des
   méthodes à `equivalentTo` : il garde l'égalité `parRegle + classées === catalogue`, « 0 orpheline, 0 double, 0 périmée » et la règle de
   `equivalentTo` ; les totaux vont au journal. Une méthode d'administration ou toujours permise ajoutée ailleurs ne fait plus échouer
   l'essai ; une lecture ou une écriture nouvelle à cible projet, élément ou entité le fait, avec un message qui nomme la méthode et la
   procédure G1a-D1.
3. **R2 (au plus prudent)** : dans `compileGrid`, les capacités de la ligne `ia` ne sont compilées que si les dix lignes d'éléments sont au
   moins sur Voir ; `recordings.previewExtraction` et l'extraction des actions seulement si `enregistrements` est au moins sur Voir. Essai
   par `decide` : grille `{ ia: 'view' }` seule → `providers.preview` et `recordings.previewExtraction` refusées sur une réunion d'Alpha.
   Mutation : garde retirée (rouge).
4. **Mineurs** : un essai lie `GRID_ELEMENT_LINES` à `gridLineOfTraits` ; G1a-D2 complété (R2, `import:edit` seule qui écrit sans lire,
   à rejouer en G1b) ; le resserrement « au moins à ce niveau » est gardé (relecture : sûr), dit dans la conception.
5. Rejouer `access`, `equipe-droits-g0-*`, `equipe-droits-g1a-*`, `equipe-droits-1c-*`, `partage-projet*`.

**Fichiers** : ceux de G1a (passages CH-273 et CH-274) et la conception. Rien de branché. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 3, Fable 5.2, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. **Attendu 1 — l'essai de cohérence des places rougira, non listé.** `tests/unit/equipe-droits-g1a-compilation.test.ts:215-233` exige « socle = lectures de l'espace à `anyScope` » et refuse toute écriture placée sur Voir.
   - Remplacer : « L'invariant « tout sur Voir ⊆ Lecture » garde ces deux capacités à part, nommées dans l'essai »
   - Par : « Les deux capacités sont nommées une seule fois, dans une constante exportée de `domains.ts` (par exemple `GRID_OWN_TIME_WRITES`), lue par `grid.ts` et par les essais. L'essai de cohérence (l. 215-233) admet au socle les lectures de l'espace à `anyScope` et exactement ces deux écritures, rien d'autre. Les trois comparaisons à Lecture (l. 375-379, l. 388-398, l. 400-408) retirent ces deux capacités, par leur nom, et vérifient qu'elles sont bien dans Modification. Commentaires du socle recalés (`domains.ts:85`, `domains.ts:129`, `grid.ts:107`, essai l. 255). »

2. **Attendu 1 — aucun essai ni mutation ne prouve la règle.** Ajouter à la fin de l'attendu 1 :
   - « Essai par `decide` : grille `{ actions: 'edit' }` (Temps sur Aucun), puis grille vide → `timesheets.set` et `timesheets.setRemaining` accordées sur Alpha, refusées sur Bêta et sur l'espace ; `timesheets.setFor`, `timesheets.erasePerson`, `timesheets.approve` refusées. « Temps : Modifier » → `setFor` accordée, `approve` refusée. Mutations : les deux capacités remises en `temps:edit` (rouge) ; `timesheets.setFor` ajoutée au socle (rouge). »

3. **Attendu 1 — conception incomplète.**
   - Remplacer : « Conception § 3.3 (table B) et § 5.2 point 5 recalés dans le même sens. »
   - Par : « Conception § 3.3 (table B l. 836-838 ; ligne `temps` de la table l. 853, 6 → 4 sur Modifier), § 3.4 (l. 893-894 : le refus par `readsWholeProject` n'existe pas pour `providers.*`, remplacé par la règle R2) et § 5.2 point 5 recalés dans le même sens. »

4. **R2 — un essai existant rougira, non listé.** L. 501-507 du même fichier attend `assistantFill.*` type par type pour `{ ia: 'edit', actions: 'edit', risques: 'view' }` ; avec la garde, cette grille ne compile plus rien de la ligne `ia`. Ajouter à l'attendu 3 :
   - « L'essai l. 501-507 change : cette grille ne compile plus aucune capacité `ia` (attendu `[]`). Le cas positif est rejoué avec les dix lignes d'éléments au moins sur Voir (`assistantFill.fill` seulement sur les types au moins sur Modifier). »

5. **R2 — une seule garde prouvée sur deux, et niveau non dit pour `ia:edit`.**
   - Remplacer : « Essai par `decide` : grille `{ ia: 'view' }` seule → `providers.preview` et `recordings.previewExtraction` refusées sur une réunion d'Alpha. Mutation : garde retirée (rouge). »
   - Par : « Essais par `decide` : (a) `{ ia: 'view' }` seule → `providers.preview` et `recordings.previewExtraction` refusées sur une réunion d'Alpha ; (b) dix lignes sur Voir, `ia` sur Modifier, `enregistrements` sur Aucun → `providers.preview` accordée, `recordings.previewExtraction`, `recordings.extractActions` et `recordingShares.publishProposals` refusées ; (c) la même avec `enregistrements` sur Voir → accordées. Deux mutations, une par garde (rouge chacune). Monter une case ne retire jamais rien (essai « chaque niveau compile le précédent » vert sans retouche). »
   - `recordingShares.publishProposals` (`ia:edit`, `catalog.ts:773`, « propositions extraites d'une transcription ») n'est pas nommée par la consigne : la mettre sous la garde `enregistrements`, au plus prudent.

6. **R1 — pas de preuve.** L'essai des orphelines nomme déjà la méthode et la procédure (l. 197-198), donc rien à construire ; mais rien ne prouve le nouveau comportement. Ajouter à l'attendu 2 :
   - « Le contrôle des places est une fonction pure sur une liste de règles, essayée avec deux règles factices : une méthode d'administration ajoutée → vert ; une lecture à cible projet ajoutée sans place → rouge, message qui nomme la méthode et G1a-D1. Titre de l'essai l. 202 recalé (plus de « 675 »). »

7. **Fidélité à D-274.**
   - Remplacer : « (le partage Lecture recevra la même règle avec G1b, lecture de la coordination) »
   - Par : « (le partage Lecture recevra la même règle avec G1b, lecture de la coordination, à dire au propriétaire avant G1b ; rien ne change pour Lecture dans cette relance) ».

8. **Liste des fichiers trop vague pour un niveau 3.**
   - Remplacer : « ceux de G1a (passages CH-273 et CH-274) et la conception. »
   - Par : « `src/core/access/domains.ts`, `src/core/access/grid.ts`, `tests/unit/equipe-droits-g1a-compilation.test.ts`, `docs/conception/grille-droits-2026-11-27.md`, la fiche (journal, G1a-D2). `tests/integration/equipe-droits-g1a-sens-inchange.test.ts`, `sharing.ts`, `catalog.ts`, `presets.ts` et le module `timesheets` ne changent pas. »

9. **Notation des grilles.** `{ ia: 'view' }` vaut `grid({ ia: 'view' })` de l'essai, soit `{ cells: { ia: 'view' } }` au contrat ; le dire en une parenthèse.

**Décisions de la coordination** *(Orchestrateur, moment A, D-274.)*
- **Réponse 16 du propriétaire (2026-11-30)** : Lecture et Observateur restent en lecture seule, même pour leurs heures (D-260 confirmée) ;
  la correction 7 devient : « rien ne change pour Lecture ni pour l'Observateur ; la réponse 15 vaut pour tout accès personnalisé de la
  grille ». Le socle de la grille garde donc les deux écritures de ses propres heures, et l'écart avec Lecture est voulu (nommé dans
  l'essai).
- **« IA : Modifier »** (au plus prudent) : les capacités `ia:edit` ne sont compilées que si les dix lignes d'éléments sont **au moins sur
  Modifier** (aucune proposition créée sur un type que le compte ne modifie pas) ; `ia:view` reste à « au moins Voir ». Essai et mutation en
  plus.
- Cas rare : Paul, « Actions : Voir » et en charge d'une action, en réestime le reste à faire par le socle (règle actuelle du Valideur,
  D-261) : inscrit à G1a-D2, montré avec la maquette G2.

## Étape 1b — LST : une liste ne rend que ce que le compte lit, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « à corriger », trois bloquants (B1 gardes « lit tout » des consommateurs, B2 mention de l'extrémité réduite, B3 `conflictCount`) et sept mineurs, tous repris ci-dessous. *(Orchestrateur, moment A, D-274.)*

> **Décisions de la coordination (D-274 ; règle des fuites D-267, au plus prudent ; réversibles ; signalées au propriétaire)** *(Orchestrateur, moment A, D-274.)*
> 1. **C-37 (c)**, resté ouvert depuis la v19.3 : dans la vue des dépendances, la clause (b) « projet lu » ne rend une extrémité **en
>    clair** que si le compte lit **chaque élément vivant** de ce projet (`readsWholeProject`, l. 2356) ; sinon l'extrémité est réduite
>    (autre projet que l'extrémité en clair) ou masquée (même projet), selon les points (2) et (3) du § 3.5. Clause (c) inchangée. Pia
>    reçoit ce que reçoit un compte qui ne lit pas « Travaux » (R-48), jamais plus. Exemple : Pia lit « Travaux » sous « @moi » ; une
>    action de « Travaux » qui ne la nomme pas apparaît, dans l'onglet « Dépendances » d'un autre projet, par sa référence, son titre et
>    son état seulement ; Léa, qui lit tout « Travaux », la voit en clair.
> 2. **Jamais un total partiel présenté comme complet** : un consommateur qui compte ou totalise les éléments d'un projet ne le fait comme
>    « tout le projet » que si le compte lit chaque élément ; sinon il garde son refus ou sa mention « partiel » d'aujourd'hui. Exemple :
>    Wil liste tous les éléments de « Travaux » mais n'en lit que les actions ; sa valeur acquise reste « lecture partielle » (jamais un
>    total fait des seules actions).
> 3. **Mention de l'extrémité réduite** : `REPLACEMENT_END_LABEL` (`src/core/portfolio/dependencies.ts` l. 18) passe de « hors de la
>    copie détenue » à « **non consultable ici** », vrai sur une copie (objet absent) comme sur un poste qui détient le projet (objet non
>    lu). Les trois affichages qui lisent la constante (`shared.tsx` l. 56-65, `dependencies.ts` l. 64-65, `dependency-graph.ts` l. 27,
>    donc l'export `.vsdx`) ne changent pas de code ; seuls la constante et les commentaires qui citent l'ancien texte changent.

- **⚠️ Niveau 3 : Fable 5.2.** Raison : fuite (inventaire n° 9, D23) et règle de droits ; environ 1 600 lignes, au moins 16 h (conception
  § 4.4), plus les trois consommateurs de la décision 2. Branche `claude/equipe-droits-1b`, partie de ``5412d8873` ou plus récente` (branche
  `claude/orch-sauvegarde`). **UC** : UC-08, UC-16, UC-21, UC-36. Passage **CH-277**. *(Orchestrateur, moment A, D-274.)*
- **Référence** : fiche UC08 `docs/conception/propositions-2026-10-17/uc08-visibilite.md` § 3.5 (v19.3, l. 795-860 : règle, essais,
  mutations, limites n4 et n5) ; conception de la grille `docs/conception/grille-droits-2026-11-27.md` l. 72, 806 et 965 (1b préalable
  de G1b). **Source non intégrée** : `abc36fbdd` (branche `claude/chantier-uc08-visibilite`, « construite, NON relue », base d'octobre)
  et son rapport (`d705ade1c`, `.../pause-2026-10-25/lst-rapport.md`) : à lire comme source d'idées et d'essais, **jamais fusionné ni
  recopié sans relecture** ; la tête a changé (1a, LIRE, HIST, BAO-8, D28, filtres ajoutés depuis). *(Orchestrateur, moment A, D-274.)*
- **Constats de la coordination sur la tête ``5412d8873` ou plus récente`** (relus par la relecture du moment A ; à revérifier au début, écarts au journal) :
  1. `filterResult` (`src/backend/modules/access/service.ts` l. 1484) reçoit déjà `params` (`access/index.ts` l. 185) : la limite (a) du
     rapport d'octobre (projet demandé déduit de la réponse) **tombe** ; le filtre lit `params.projectId`. Aucun passage sur `index.ts`.
  2. Aucun cas `items.list`, `links.list` ni `baselines.list` dans `filterResult` ; modèle : `meetings.list`, l. 1603-1609.
  3. Le filtre s'applique **aussi aux appels imbriqués** (`src/backend/api/dispatcher.ts` l. 409, dans `execute`) : `items.list` est appelé
     en interne par `documents/export-view.ts` l. 69, `export-board.ts` l. 49, `timeline-pdf.ts` l. 33, `bao16-dashboard.ts` l. 34,
     `finance/earned-value.ts` l. 85, `reports/service.ts` l. 215 et 220, `extensions/broker.ts` l. 421, `providers/anonymize.ts` l. 96,
     `providers/contexts/project.ts` l. 91, `providers/fill.ts` l. 156 ; `baselines.list` par `reports/service.ts` l. 499 ; aucun appel
     imbriqué de `links.list`.
  4. Les gardes « lit tout » des consommateurs lisent la **capacité** `items.list`, pas la lecture de chaque élément :
     `src/core/finance/earned-value.ts` l. 545-548 (`wholeProjectReadable`) ; `reports/service.ts` l. 215 (`scope: null`, corrigé en
     partie l. 477 par `readsEachItem`) ; `documents/bao16-dashboard.ts` l. 34 (aucune garde).

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **`items.list`** : la règle du § 3.5 (élément gardé si `itemReader(...).item`, même décision que `items.get`, invité et copie compris ;
   raccourci `readsEveryItem(account, params.projectId)` ; `ids` : élément illisible et identifiant inconnu, même réponse ; corbeille
   `includeDeleted` : même règle).
2. **`links.list`** : règles (1) à (4) du § 3.5 avec `params.projectId` (et `includeIncoming`, `itemId`) ; raccourci du lecteur sans
   condition du projet demandé, sans décision.
3. **Vue des dépendances** (`maskDependencies`, l. 3265 ; `src/core/access/masking.ts`, réduction **à côté de `maskEnd`**, l. 19) :
   points (1) à (3) du § 3.5, avec la clause (b) resserrée par la décision 1 (`readsProjectDependencies`, l. 3302, à relire : dire au
   journal si (b) y est déjà, et comment ; mémo par projet gardé, `projects`, l. 3269) ; `replacementEnd` et `dependencyConflicts`
   (`src/core/portfolio/dependencies.ts` l. 47 et 71) importés sans changement ; **`conflictCount` recompté et arêtes retriées après
   réduction** (`portfolio/service.ts` l. 642 le calcule avant le filtre ; contrat `api/portfolio.ts` l. 218 inchangé). Si
   `lint:boundaries` refuse l'import (`dependencies.ts` l. 11 importe déjà `masking.ts`), la réduction reste dans `maskDependencies`
   (comme en octobre), dit au journal.
4. **Décision 3** : la constante `REPLACEMENT_END_LABEL` et les commentaires qui citent l'ancien texte (`dependencies.ts` l. 17,
   `shared.tsx` l. 53-55, `dependency-graph.ts` l. 7) ; les essais qui lisent l'ancien texte par la constante sont recalés (ancienne et
   nouvelle attente au journal). Les autres emplois du texte, hors de la constante (`core/links.ts`, `history-text.ts`,
   `ProjectHistory.tsx`), décrivent une copie : inchangés.
5. **`baselines.list`** : `changeId: null` quand le compte ne lit pas la demande de changement d'origine
   (`src/backend/modules/core/baselines.ts` l. 46 ; contrat `entities.ts` l. 584 inchangé) ; essai écrit (§ 3.5 : « lecture du code »).
6. **Décision 2, consommateurs** (passage CH-277, ces passages seuls) :
   - `src/core/finance/earned-value.ts`, `wholeProjectReadable` (l. 545-548) : exige aussi une décision entière (`always`, `granted`) sur
     `items.get`. **Ce fichier est tenu par BAO-24 (relance 2 intégrée, relance 3 lancée le 2026-12-01)** : ce point se fait **en dernier**, après avoir fusionné
     `claude/orch-sauvegarde` **qui contient la relance 3 intégrée** (journal d'intégration de la fiche BAO-24) ; sinon, demande à la
     coordination et laisser ce point. Essais `bao24-*` : relancés, jamais modifiés ; un essai nouveau
     `equipe-droits-1b-valeur-acquise` (Wil : « lecture partielle »).
   - `src/backend/modules/reports/service.ts`, `readableItems` (l. 214-221) : `scope: null` seulement si `readsEachItem(project.id,
     false)` ; sinon les types lus (comme l. 477) ; annonce P-6 à BAO-7.
   - `src/backend/modules/documents/bao16-dashboard.ts` : constat au journal (ce que montre le tableau à Wil après 1b). S'il présente un
     nombre ou un total comme celui du projet entier : demande à la coordination avec le texte proposé, sans changer le fichier.
   - Tous les autres appels d'`items.list` et `links.list` dans `src/backend` **et** `src/renderer` (environ 50) : une ligne au journal
     chacun (sa sortie change-t-elle pour un lecteur partiel, est-ce voulu) ; ceux qui copient ou totalisent sont nommés
     (`project-copy-run.ts` l. 300-302, `board-copy-run.ts` l. 249, `automation-run.ts` l. 166, `ProjectPage.tsx` l. 113,
     `my-work/data.ts` l. 301, `reminders/data.ts` l. 98, à confirmer) ; aucune correction d'écran : demande à la coordination.
7. **Limites n4 et n5** (§ 3.5) écrites dans la fiche ; guide 13 (`docs/guide/13-comptes-equipe.md`) : une phrase (une liste ne montre que
   ce que le compte lit ; une dépendance vers un élément non lu d'un autre projet montre sa référence, son titre et son état, « non
   consultable ici »). Relire `ACCESS_NOTICES` (`service.ts` l. 171) : mettre à jour son texte s'il dit le contraire.
8. Ni contrat, ni migration, ni `catalog.ts`, ni `domains.ts`, ni code d'écran (essais unit-web seulement). Tout besoin hors de ces
   fichiers : demande à la coordination.

**Fichiers** (CH-277) : `src/backend/modules/access/service.ts` (`filterResult` : cas `items.list`, `links.list`, `baselines.list` ;
`maskDependencies`, `readsProjectDependencies` ; `ACCESS_NOTICES`), `src/core/access/masking.ts` (réduction ; zone IDENTITE close, tenue
par la coordination), `src/core/portfolio/dependencies.ts` (constante et commentaire, décision 3), commentaires de
`src/renderer/features/portfolio/shared.tsx` et `src/core/portfolio/dependency-graph.ts` (décision 3), les passages de l'attendu 6,
guide 13 (une phrase), essais `tests/integration/equipe-droits-1b-*.test.ts`, `tests/unit/equipe-droits-1b-*.test.ts`,
`tests/unit-web/equipe-droits-1b-*.test.ts`, cette fiche. **Attentes changées volontairement** (annonce P-6 ; ancienne et nouvelle
attente au journal, fichier par fichier) : `tests/integration/acces-fuites-balayage-complet.test.ts` (`KNOWN_LIMITS['links.list']`),
`access-link-ends-mask`, `access-portfolio-export`, `portfolio-export-vsdx-droits`, `link-ends-portfolio`,
`tests/unit/access-masking.test.ts`, `tests/unit-web/portfolio-extremite-masquee.test.ts`, `portfolio-extremite-remplacement.test.ts`
(décision 3) ; au début, relevé par `grep` (`items.list`, `links.list`, `MASKED_ITEM_LABEL`, `isMaskedEnd`, `maskDependenc`,
`hors de la copie détenue`) de tout autre essai touché, listé au journal avant d'écrire. Un essai d'un chantier actif (`bao24-*`,
`bao8-*`) qui rougit : non modifié, demande à la coordination. Jamais `.github/`. *(Orchestrateur, moment A, D-274.)*

**Au début** : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` ; relever chaque numéro de ligne de cette
consigne sur la tête et écrire au journal ceux qui ont changé. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (§ 3.5, prénoms de la fiche UC08) : Tia, Wil (avec `ids`), Léa (dépendances entrante et sortante de « Secret »
gardées ; extrémités réduites : référence, titre, état, « non consultable ici », sans projet, type ni dates ; amont annulé → conflit,
amont en retard → aucun, `conflictCount` juste), Pia (« @moi » : lien interne retiré ; **et** décision 1 : extrémité d'une action de
« Travaux » qui ne la nomme pas, réduite et non en clair), arête entre deux projets non lus (masquée, gardée) ; gardes Lea et
Observateur de l'espace (réponse inchangée, compteur de décisions à zéro), Carla, lecteur d'un type avec `typeKeys`, poste à copie
partielle (charge D8 inchangée, nouvelle mention), poste seul (inchangé) ; `items.list` avec `includeDeleted` ; `links.list` avec
`itemId` (n5) ; `baselines.list` (et le rapport qui le lit : `baselineId`, `changeId`) ; Wil sur la valeur acquise, le rapport et le
tableau de bord BAO-16 (décision 2) ; un consommateur imbriqué par sortie changée (au moins l'export d'une vue). Charge : 1 500 éléments
sous 1 s ; `links.list` d'un lecteur du projet avec 500 dépendances hors projet sans décision (compteur) ; portefeuille de 20 projets
pour un lecteur partiel (mémo par projet). **Mutations** (§ 3.5, toutes), plus : (c1) clause (b) rendue au lecteur « @moi » ;
(p1) `params.projectId` ignoré (projet déduit de la réponse) ; (k1) `conflictCount` non recompté ; (w1) `wholeProjectReadable` sans
`items.get` ; (r1) `scope: null` rendu sur la seule capacité. Chacune tuée. **Rejeu** : `acces-*`, `access*`, `items*`, `links*`,
`link-*`, `views*`, `export*`, `pil*`, `portfolio*`, `copies*`, `masking*`, `history*`, `documents-export*`, `bao-7-*`, `changements-report-*`,
`bao24-*`, `bao16-*`, `bao8-*`, `extensions-*`, `providers*`, `equipe-droits-*`, `partage-projet*` ; `npm run typecheck`,
`npm run lint:boundaries` ; e2e `tranche1`, `portfolio`, `portfolio-export-vsdx`, `history-amont`, `ux-six-familles`,
`documents-export-vues`, `uc08-lecture-limitee`, `uc08-copie-regle`, `view-columns` par `PROJECT_OS_REQUIRE_ACCESS=1 node
scripts/run-e2e.mjs` après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-274.)*

**Rapport final** : les trois décisions ci-dessus rappelées en tête (à signaler au propriétaire), puis UC, fichiers, commandes,
résultats, limites, demandes. *(Orchestrateur, moment A, D-274.)*

## Étape 1b, relance 1 (relecture du moment C, moment A, ORCH)

- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « à corriger », quatre bloquants de rédaction (B1 lieu et rejeu de (d), B2 (g) contraire à D-256, B3 (h) et `baselines.compare`, B4 aide commune), repris ci-dessous ; (g) changée en conséquence. *(Orchestrateur, moment A, D-274.)*

- Relecture indépendante du moment C de 1b (niveau 3, Fable 5.2, tête `e146bcbbd`) : « **à corriger** » ; B1 (une extrémité masquée
  devient réduite par un lien que le compte pose lui-même), B2 (1b-Q1 confirmée : une extrémité supprimée non lue sort en clair), B3
  (1b-D1, valeur acquise, non faite) ; mineurs m1 (`baselines.list` rend `itemCount` du projet entier) et m2 (liste de masquage avant
  un assistant). Le reste est conforme (mutations c1, p1, k1, r1, M1a, M3, M4 tuées ; charge 3 sur 3). *(Orchestrateur, moment A, D-274.)*

> **Décisions de la coordination (D-274 ; règle des fuites D-267, au plus prudent ; réversibles ; signalées au propriétaire)** *(Orchestrateur, moment A, D-274.)*
> - **(d) Poser une dépendance exige de lire l'élément visé.** `links.create`, appelé par l'API (jamais au rejeu d'un poste), refuse une
>   cible que le compte ne lit pas (`items.get`), avec **exactement** la réponse d'un identifiant inconnu (« Élément introuvable »).
>   Les liens déjà posés ne changent pas (R-48). Exemple : Eve lit « Fermé », pas « Secret » ; elle ne peut pas relier son action à un
>   élément de « Secret », même si elle en a vu l'identifiant opaque ; Léa, qui lit les deux, le peut.
> - **(e) La clause (b) « projet lu » est retirée** (1b-Q1) : seules (a) élément lu et (c) « Lire les dépendances » sans condition rendent
>   une extrémité en clair ; une extrémité supprimée non lue est réduite ou masquée comme une autre.
> - **(f) Une liste devenue partielle ne se présente jamais comme complète, à l'écran non plus** (suite de la décision 2) : avec une
>   seule aide commune « lit chaque élément du projet » (aperçu des droits : `items.list` **et** `items.get` entiers : le prédicat du
>   point 3, `wholeProjectReadable`, réemployé par `readsAllItems` et par les écrans ; aucun autre, CH-12) : en-tête du projet et
>   corbeille : « N éléments que vous lisez » au lieu de « N éléments » ; Pareto : marqué partiel ; copie d'un tableau et
>   enregistrement comme modèle : refusés à un lecteur partiel, avec la même phrase que la copie d'un projet ; tri d'une colonne et
>   boutons de colonne des règles : désactivés pour un lecteur partiel, avec une phrase ; tableau de bord exporté (BAO-16) : sous le
>   titre, « Tableau de bord établi sur les éléments que votre compte lit (lecture partielle du projet). ».
> - **(g) Liste de masquage avant un assistant** (D-256 du propriétaire, « on anonymise au maximum ») : elle reste établie sur **tous**
>   les éléments du projet, comme avant 1b (lecture directe du service, hors filtre des droits), au plus prudent pour un envoi à un
>   service tiers. Exemple : Wil écrit « voir avec Durand » ; Durand n'est nommé que dans une décision qu'il ne lit pas ; « Durand » est
>   quand même masqué. Limite écrite (déjà vraie avant 1b) : l'aperçu de l'envoi peut laisser deviner qu'un nom figure dans le projet.
> - **(h) `baselines.list`** : `itemCount` ne compte jamais un élément que le compte ne lit pas (nombre des éléments lus du cliché, contrat
>   `number`, jamais `null` ; identifiants lus dans `project_baselines.snapshot`) ; même règle, et `changeId`, sur `cmp.baseline` de
>   `baselines.compare` et sur le résultat de `baselines.capture`.
> - 1b-D2 (deux essais SEC), 1b-D3 (`history-text.ts`, une seule mention), 1b-D4 (texte de `DEPENDENCY_RULES` proposé) : **accordées**.

- **⚠️ Niveau 3 : Fable 5.2.** Raison : fuites et droits. Branche `claude/equipe-droits-1b` (la même), partie de sa tête `e146bcbbd` ;
  fusionner d'abord `claude/orch-sauvegarde` (tête `3c2e1e87b` ou plus récente, qui contient la relance 3 de BAO-24 intégrée) et le dire au journal.
  **UC** : UC-08, UC-16, UC-21, UC-36. Passages CH-277 (inchangé) et **CH-283**. *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point, dans cet ordre *(Orchestrateur, moment A, D-274.)*
1. **(d)** `src/backend/modules/core/links.ts`, `create` (l. 156 et suivantes) : juste après `items.get(params.toId)` (l. 166), avant tout autre
   contrôle sur `to` : `designatedObject` + `decidedForCaller(…, 'items.get', …)` de `core/proposals.ts` (l. 132 et 161 ; jamais une
   seconde aide, CH-12) ; refus par `notFound('Élément', params.toId)`. Contrôlé à l'origine et au point, jamais au rejeu reçu
   (`attachmentCheckedHere`, `proposals.ts` l. 114). Seulement quand la méthode d'API `links.create` est appelée (option passée par
   `core/handlers.ts` l. 294-297, appels imbriqués d'un assistant ou d'une extension compris) ; appels internes inchangés
   (`meetings/service.ts` l. 608 et 1099, `proposals.ts` l. 604). Essai : Eve, refus identique pour un identifiant
   inconnu et pour un élément non lu ; Léa permise ; rejeu d'un lien reçu d'un poste : inchangé ; Eve rejouée au point : refusée ; genre
   invalide et cible non lue : même réponse qu'un identifiant inconnu ; acceptation d'une proposition dont la source n'est pas lue :
   inchangée ; aucun `access.denied` de plus que pour un identifiant inconnu. Mutations (d1) contrôle retiré ; (d2) réponse différente
   pour un élément non lu ; (d3) contrôle déplacé après la l. 168.
2. **(e)** clause (b) retirée de `readsProjectDependencies` ; essai Pia (action supprimée de Bruno : réduite, sans type ni dates) ;
   mutation (e1) clause (b) remise ;
   essai de charge recalé (compteur de `readsWholeProject` ; ancienne et nouvelle attente au journal) ; la mutation c1 devient sans
   objet (le dire).
3. **1b-D1** `src/core/finance/earned-value.ts`, `wholeProjectReadable` : exige aussi une décision entière (`always`, `granted`) sur
   `items.get` ; essai `equipe-droits-1b-valeur-acquise` (Wil : « lecture partielle », aucun chiffre) ; mutation w1. Essais `bao24-*` :
   relancés, jamais modifiés.
4. **1b-D2, D3, D4** : `tests/integration/sec-portfolio-activite.test.ts` (l. 158, 251, 291) et `sec-lectures-copie-illisible.test.ts`
   (l. 95) : « (non consultable ici) » ; `src/renderer/features/projects/history-text.ts` l. 241 : la constante au lieu du texte en dur ;
   `src/core/portfolio/dependencies.ts` l. 146 : texte de 1b-D4.
5. **(f)** l'aide commune, puis : `ProjectPage.tsx` l. 300, `ProjectTrashPanel.tsx` l. 127 et `project-trash-model.ts` l. 37-40,
   `BaselinesTab.tsx` l. 393 (nombre de (h)), `analyses/data.ts` l. 37-40 et `ParetoContent.tsx` l. 143, `KanbanView.tsx` l. 335-337,
   `CockpitView.tsx` (mêmes compteurs que le tableau de bord de BAO-16),
   `views/board-copy-run.ts` (l. 249 et l'écran qui l'appelle), `views/use-sort-state.ts` (l. 89), `views/automation-run.ts`
   (l. 166) et les boutons qui les appellent, `src/backend/modules/documents/bao16-dashboard.ts` (mention). Essais unit-web et
   intégration par écran (Wil : mention, refus ou bouton désactivé ; Léa, qui lit tout : inchangé) ; un e2e d'un lecteur partiel sur
   un tableau ; mutations (f1) garde retirée, une par écran. La liste des écrans est limitative : un autre écran trouvé est une demande
   à la coordination.
6. **(g)** `providers/anonymize.ts` (l. 96) : la liste des noms et des montants est lue directement par le service (hors `app.call`,
   donc hors filtre), jamais rendue au compte ; essai : Wil, nom saisi seulement dans un élément non lu → masqué ; nom de la liste des
   personnes → masqué ; mutation (g1) lecture remise par `items.list` filtré. Limite écrite au guide 13 (une phrase).
7. **(h)** `baselines.list`, `baselines.compare` (`cmp.baseline`, `access/service.ts` l. 1826-1844) et `baselines.capture` dans
   `filterResult` ; essai Pia (cliché de 4 éléments, en lit 1 : `itemCount` 1 ; `changeId` nul si la demande n'est pas lue) ; mutation
   (h1) nombre du cliché entier.
8. Guide 13 (`docs/guide/13-comptes-equipe.md`) : une phrase pour (d) et une pour (f).

**Fichiers** : ceux de CH-277 et de CH-283 (points 1 à 8), essais `equipe-droits-1b-*` (unit, unit-web, intégration, e2e), cette fiche.
Jamais `.github/`, ni un contrat (si (h) en demande un : demande à la coordination), ni `catalog.ts`. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : celui de la consigne de 1b, plus `sec-*`, `t5-*` et `t7-*` (tableaux), `analyses-*`, `bao-16-*`, `bao24-*`, `links*`,
`history*`, `providers*` ; `npm run typecheck`, `npm run lint:boundaries` ; e2e de la consigne de 1b **relancés après la fusion**, plus
celui du lecteur partiel, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-274.)*

**Rapport final** : les décisions (d) à (h) rappelées en tête, puis UC, fichiers, commandes, résultats, limites, demandes. *(Orchestrateur, moment A, D-274.)*

## Étape 3b — mots des droits et des refus à l'écran, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*

> **Ce que couvre « mots des droits » (relevé par la coordination sur la tête `0f935acbb`)** : la fiche ne le dit qu'en trois exemples
> (étape 3a, point 4 : « (items.create) », « accordée(s) », « dérogation tracée ») et par la demande W3-5-A (refus d'un compte en
> lecture qui montre le nom de la méthode ; `docs/chantiers/W3-5-EQUIPE-DEUX-POSTES.md` l. 44, `docs/chantiers/W4-2-EQUIPE.md` l. 26)
> et 3a-D3 (fiche l. 954). 3b s'en tient là : **des mots, aucune règle**. Aucun rôle, aucun droit, aucune décision (`allowed`,
> `outcome`), aucun code d'erreur, aucun `details` ne change. *(Orchestrateur, moment A, D-274.)*
>
> **Hors de 3b, et pourquoi** *(Orchestrateur, moment A, D-274.)* :
> - Noms des rôles (Lecture, Modification, Propriétaire : RC-2, RC-16) : décidés, inchangés.
> - Mots de la grille (Aucun / Voir / Modifier / Valider, seize sujets, « Partage : Personnalisé ») : contrat G0 (`domains.ts`) et
>   écran G2 ; le libellé d'`access.shareProject` (« Lecture ou Modification ») est changé par G1b. 3b n'écrit aucun mot que G2 ou G1b
>   remplacera : ni `SharingTab.tsx`, ni `domains.ts`, ni ce libellé.
> - Onglet « Rôles » de « Membres et rôles » : texte prévu par G3 (`MembersPage.tsx`) ; non touché.
> - `ACCESS_NOTICES` (`access/service.ts` l. 171-180) : passage CH-277 de 1b, et à réécrire avec la grille (G1b, G4a) ; non touché.
> - Écrans d'administration où le nom de la méthode sert de repère voulu : éditeur de rôle (`RoleEditor.tsx` l. 163), tableau
>   « Rôles » (`permissionText`), colonne « Capacité » de l'aperçu (`PermissionsTable.tsx` l. 149, nom de méthode l. 166), recherche « ex. créer un objet,
>   items.create » (l. 142), résumé du Journal « Refus : « … » (méthode) pour le compte … » (`access/service.ts` l. 1424) : gardés.

- **Niveau 1, Opus 5.5, effort moyen** [C] : des mots seulement, le serveur décide comme avant. Mais deux textes sont des refus
  **neutres** (D-267 : un élément qui existe sans être lu et un élément inexistant doivent rendre le même texte) : **relecture de
  niveau 3 au moment C**. Branche `claude/equipe-droits-3b`, partie de `dfe237deb` ou plus récente (branche `claude/orch-sauvegarde`). **UC** : UC-36,
  UC-08. *(Orchestrateur, moment A, D-274.)*

**Attendu** (lignes relevées sur la tête `0f935acbb` ; si 1b ou G1b ont été intégrées avant le lancement, repérer par le texte)
*(Orchestrateur, moment A, D-274.)*
1. **Refus sans nom de méthode (n° 27, seconde moitié ; W3-5-A)**. Le texte d'un refus montré à la personne ne contient plus
   « (items.create) » ni aucun autre nom de méthode ou de paramètre. Il garde le libellé du catalogue entre guillemets
   (« Créer un objet »), le même que dans l'éditeur de rôle. Le nom reste dans `details.capability` (inchangé) et dans le résumé du
   Journal (inchangé). Lieux :
   - `src/core/access/decision.ts`, `decide` : **le refus seulement** (l. 288-293). Le `what` de la l. 235 sert aussi aux messages
     « toujours permise » et « accordée » de l'aperçu : il ne change pas. Écrire le refus avec `« ${rule.label} »` seul. Une seule
     écriture du texte : pas de seconde fonction qui recopie la phrase (CH-12).
   - `src/backend/modules/access/service.ts` : `neutralReadMessage` (l. 237-238 : « « … » (méthode) — élément introuvable… »),
     `neutralSourceMessage` (l. 240-242 : « le fichier source (paramètre) ») et le message du fichier source non lu (l. 1252 :
     « (paramètre) »). Écrire « le fichier source » sans le nom du paramètre.
   - Par conséquence, sans y toucher : « Écriture refusée pendant l'import : … » (`src/core/access/service-writes.ts` l. 49) et le
     refus du projet fantôme (`phantomProjectMessage`) suivent le texte de `decide`. Le dire au journal, avec un essai.
   - **D-267** : les deux textes neutres restent identiques entre « existe sans être lu » et « n'existe pas » ; le projet non listé
     et le projet inexistant aussi. Les essais d'égalité existants (`coord-d268-*`, `acces-resume-projet-partiel`,
     `equipe-droits-1a-projet-fantome`) doivent rester verts sans changer leur comparaison, seulement le texte attendu.
2. **« (s) » de l'aperçu des droits (D-219, AUD-5 D-1, V2-5 D-10)**. `src/renderer/features/access/PermissionsTable.tsx` l. 58-59 :
   « N accordée(s), N accordée(s) ailleurs ou sous condition, N refusée(s), N toujours permise(s) » écrit avec `plural` de
   `src/renderer/components/text.ts` (réexport de `src/core/domain/text.ts` l. 42) ; aucune aide nouvelle (CH-12). Ni colonne, ni
   filtre, ni badge ne change.
3. **« dérogation tracée » (SM-29 R3)**. `src/core/access/catalog.ts` l. 1178, texte « toujours permise » d'`access.setStationPolicy`
   (montré dans « Mes permissions », colonne « Pourquoi ») : « (dérogation tracée) » devient « (exception justifiée, tracée) », le mot
   déjà employé par `LIMIT_NOTICE` (`access/service.ts` l. 166) et par SM-29. **Rien d'autre dans `catalog.ts`** : ni méthode, ni
   groupe, ni libellé ; le plafond de `tests/unit/access.test.ts` reste vert sans modification.
4. **Garde des mots rendue à « Mes permissions »**. `tests/e2e/w3-5-equipe-deux-postes.spec.ts` : `motsDeLaPersonne` (l. 35-53)
   retire l'exception `.access-effective` (commentaire l. 37-38 et l. 47). Si la garde trouve alors un autre mot (une apostrophe droite
   dans un libellé du catalogue, par exemple) : ne pas le corriger en douce ; le lister en demande à la coordination et remettre
   l'exception pour ce seul mot.
5. **Demande W3-5-A et 3a-D3**. Le `test.fixme` « Demande W3-5-A » (même fichier, l. 524-533) clique « + Action » sous un compte en
   lecture : depuis 3a, ce bouton n'est plus montré. Le retirer (avec son commentaire), et porter l'attente dans un essai de 3b qui
   passe par un droit « selon l'élément » (voir les essais). L'essai W3-5 n'est pas affaibli : son attente négative
   (`not.toContainText(/\b[a-z]+\.[a-zA-Z]+\b/)`) est reprise telle quelle.
6. **Guide**. `docs/guide/13-comptes-equipe.md`, section « Refus et aperçu des permissions » (l. 353-357) : une phrase (« Le refus dit
   l'opération par son nom en français ; le nom technique reste au Journal, pour l'administrateur. ») ; une ligne dans
   `docs/guide/CAPTURES_A_RELIRE.md` pour la capture `images/access-02-refus.webp`, qui montre l'ancien texte. **Seulement après
   l'intégration de la relance 1 de 1b** (CH-283 tient le guide 13) ; sinon, demande au coordinateur avec la phrase.
7. Aucune méthode, aucune table, aucun contrat ; jamais `SharingTab.tsx`, `MembersPage.tsx`, `domains.ts`, `grid.ts`, `sharing.ts`,
   `ACCESS_NOTICES`, `.github/`.

**Fichiers** (seuls modifiables) *(Orchestrateur, moment A, D-274.)* :
- `src/core/access/decision.ts` (refus de `decide`, l. 288-293 seulement) et `src/backend/modules/access/service.ts` (l. 236-242 et
  l. 1252 seulement) : passage CH-292, zone tenue par la coordination.
- `src/core/access/catalog.ts` (l. 1178, texte seulement) et `src/renderer/features/access/PermissionsTable.tsx` (l. 58-59) : même passage.
- `tests/e2e/w3-5-equipe-deux-postes.spec.ts` (l. 35-53 et 524-533), `tests/unit/aud-5-pluriels-plateforme.test.ts` (l. 3 et 31 :
  l'exception de `PermissionsTable.tsx` tombe) : même passage.
- Attentes changées volontairement, dans CH-292 (ancienne et nouvelle attente au journal, ligne par ligne) : voir « Passages à inscrire ».
- Guide (point 6), si 1b relance 1 est intégrée.
- Essais nouveaux : `tests/unit/equipe-droits-3b-*.test.ts`, `tests/integration/equipe-droits-3b-*.test.ts`,
  `tests/unit-web/equipe-droits-3b-*.test.ts`, `tests/e2e/equipe-droits-3b-*.spec.ts` ; cette fiche (journal).

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)*
- `equipe-droits-3b-refus` (intégration) : Marc, propriétaire d'Alpha ; Tom en Lecture ; Paul avec un rôle « Créer un objet » limité au
  type « risque » sur Alpha ; Nadia administratrice.
  - Tom crée une action dans Alpha : refusé, `FORBIDDEN`, le texte contient « Créer un objet » et aucun nom de méthode
    (`/\b[a-z]+\.[a-zA-Z]+\b/` absent, « (items.create) » absent) ; `details.capability` vaut toujours `items.create`.
  - Tom lit un élément de Bêta (projet non partagé avec lui), puis un identifiant qui n'existe pas : **les deux textes sont égaux** (comparaison exacte) et
    sans nom de méthode.
  - Tom ouvre un fichier source d'un document de Bêta : texte sans nom de paramètre, égal à celui d'un chemin inexistant.
  - Import de Paul sur une ligne refusée : « Écriture refusée pendant l'import : … » sans nom de méthode.
  - Nadia lit le Journal : le résumé du refus de Tom garde « (items.create) », mot pour mot comme avant.
- `equipe-droits-3b-mots` (unitaire) : `decide` refusé sans nom de méthode ; « toujours permise » et « accordée » inchangés (texte
  exact) ; le texte d'`access.setStationPolicy` sans « dérogation ».
- `equipe-droits-3b-apercu` (unit-web) : `PermissionsTable` rendu avec 1 et 3 accordées, 0 refusée : « 1 accordée », « 3 accordées »,
  aucun « (s) ».
- `equipe-droits-3b-refus-ecran` (e2e, produit assemblé) : Paul ouvre Alpha ; « + Action » est montré avec la note de 3a « Vos droits de création dépendent du type d’élément : l’enregistrement peut être refusé. » ; il crée une action : l'alerte dit « Opération refusée » et « Créer un objet », sans nom de méthode (attente de W3-5-A reprise
  telle quelle). Tom ouvre « Membres et rôles », « Mes permissions » : ni « (s) » ni « dérogation ».

**Mutations** (chacune appliquée, essai relancé, fichier rendu ; chacune tuée) *(Orchestrateur, moment A, D-274.)* :
(m1) nom de méthode remis dans le refus de `decide` ; (m2) nom de méthode remis dans `neutralReadMessage` seul (tuée par l'absence du nom dans le refus neutre de Tom) ; (m3) nom du paramètre remis dans un seul des deux textes du fichier source ; (m4) le résumé du Journal perd
le nom de méthode ; (m5) `details.capability` retiré ; (m6) `what` changé aussi pour « accordée » (l'aperçu perd son repère) ;
(m7) « (s) » remis dans `PermissionsTable` ; (m8) « dérogation » remis dans `catalog.ts` l. 1178.

**Rejeu** *(Orchestrateur, moment A, D-274.)* : `tests/unit/access.test.ts` (plafond, sans modification hors des lignes listées),
`access*`, `acces-*`, `coord-d268-*` (relance 2 comprise), `equipe-droits-1a-*`, `sec2*`, `partage-projet*`, `equipe-droits-*`, `aud-5-*`, `d235-*`, `bao4-droits`,
`conn-m365-droits`, `d233-disque-sans-lettre`, `sync-conflicts`, `sec2b-*`, `access-delegation`, `access-service-writes` ; au début,
chercher dans `tests/` tout essai qui attend un nom de méthode entre parenthèses dans un refus (`grep -rn "» ([a-z]*\.[a-zA-Z]*)" tests`
et `n’a pas la permission`) et lister chaque rouge ; `npm run typecheck`, `npm run lint:boundaries` ; essais du guide si le point 6
est fait ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/equipe-droits-3b-refus-ecran.spec.ts
tests/e2e/access.spec.ts tests/e2e/w3-5-equipe-deux-postes.spec.ts tests/e2e/equipe-droits-3a-droits-ecran.spec.ts
tests/e2e/sec2c-journal.spec.ts tests/e2e/team-setup.spec.ts tests/e2e/sec2b-import-dossier.spec.ts` après `node scripts/build.mjs`.
`tests/qualite/droits-interface.spec.ts` : attente l. 48 changée ; s'il ne se joue pas par `run-e2e.mjs`, le dire « non joué ».
*(Orchestrateur, moment A, D-274.)*

**Limites à écrire** *(Orchestrateur, moment A, D-274.)* : les messages « accordée » et « toujours permise » de l'aperçu gardent le nom
de méthode (repère voulu, colonne « Capacité ») ; un refus peut encore nommer un type par sa clé (« type « risque » ») ou un objet par
son identifiant (« accordée seulement sur l'objet … », `scopeText`) : les remplacer par des noms demanderait une lecture de plus, pas
seulement des mots ; les refus de délégation (`delegation.ts` l. 108, `access/service.ts` l. 799) et du point de synchronisation
(`sync-server/authority.ts`) gardent le nom de méthode (écrans d'administration) ; le refus d'une méthode absente du catalogue (`access/service.ts` l. 1142, cas de programmation) garde son nom ; `ACCESS_NOTICES` non relus.

**Rapport final** : UC, fichiers, commandes, résultats, mutations, limites, demandes ; ancienne et nouvelle attente de chaque essai
changé. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (inscrits au registre par la coordination)

- **CH-292 — EQUIPE-DROITS étape 3b : mots des droits et des refus (texte seulement)** ; titulaire de la zone :
  COORD (zone `src/core/access/**` et `src/backend/modules/access/**`, IDENTITE close ; `features/access/**` idem) ; accordé par la
  coordination :
  - `src/core/access/decision.ts` l. 288-293 (message du refus de `decide` ; l. 235 inchangée). **File partagée avec G1b** (fonction
    `UC08.grille-g1b`, registre l. 716, `decision.ts` dans ses fichiers) : voir les décisions, n° 1.
  - `src/backend/modules/access/service.ts` l. 236-242 (`neutralReadMessage`, `neutralSourceMessage`) et l. 1252 (message du fichier
    source). Lignes disjointes des morceaux de 1b (CH-277, branche `origin/claude/equipe-droits-1b` `e146bcbbd` : l. 37-49, 172-177,
    460, 1576, 2711, 3255, 3294 de la tête) et de CH-283 (qui ne touche pas ce fichier) ; et des lignes prévues par G1b (`AssignmentRow`, `load()`, `updateRole`).
  - `src/core/access/catalog.ts` l. 1178 (texte « toujours permise » d'`access.setStationPolicy`) ; file de `catalog.ts` (registre
    l. 1178) : une ligne de texte, comme celle que G1b prévoit pour `access.shareProject`, lignes distinctes.
  - `src/renderer/features/access/PermissionsTable.tsx` l. 58-59 (aucune autre session : G2 tient `SharingTab.tsx`, G3 `MembersPage.tsx`).
  - `tests/unit/aud-5-pluriels-plateforme.test.ts` l. 3 et 31 (AUD-5, clos : COORD).
  - `tests/e2e/w3-5-equipe-deux-postes.spec.ts` l. 35-53 et 524-533 (W3-5-EQUIPE-DEUX-POSTES et W4-2-EQUIPE, clos : COORD).
  - **Attentes changées volontairement** (texte attendu sans nom de méthode ; rien d'autre dans ces fichiers) :
    `tests/integration/access-recordings.test.ts` l. 217 ; `tests/integration/access.test.ts` l. 101, 106 ;
    `tests/integration/sec2c-journal.test.ts` l. 372 (SEC ; l. 396, résumé du Journal, **inchangée**) ;
    `tests/integration/coord-d268-relance1-refus.test.ts` l. 146, 181, 199 ; `tests/integration/coord-d268-refus-element.test.ts`
    l. 45 (aide `neutralRead`), 158, 183, 227, 312, 387 (l. 326, résumé, inchangée) ; `tests/integration/coord-d268-refus-projet.test.ts` l. 81, 87, 102, 110, 179, 197,
    209 ; `tests/integration/coord-d268-relance2-fichier-source.test.ts` l. 68 (« (${m.param}) ») ; `tests/integration/equipe-droits-1a-projet-fantome.test.ts` l. 65 (COORD-FUITES-D268 et EQUIPE-DROITS 1a, clos : COORD) ; `tests/integration/acces-resume-projet-partiel.test.ts` l. 174, 278, 307 ;
    `tests/unit/access.test.ts` l. 284 ; `tests/qualite/droits-interface.spec.ts` l. 48 ; `tests/e2e/access.spec.ts` l. 143
    (l. 74, 78, 182, 186 inchangées : rôle et Journal). Toute autre ligne rouge trouvée au début : demande à la coordination avant de la
    changer.
- **Guide (ajout à CH-292, ou à CH-283 à son intégration)** : `docs/guide/13-comptes-equipe.md` l. 353-357 (une phrase) et
  `docs/guide/CAPTURES_A_RELIRE.md` (une ligne) ; titulaire actuel du guide 13 : EQUIPE-DROITS 1b relance 1 (CH-283) ; **seulement après
  son intégration**.
- **Registre** : fonction nouvelle `UC36.mots-des-refus` (UC-36, UC-08), titulaire EQUIPE-DROITS, branche `claude/equipe-droits-3b`,
  fichiers ci-dessus ; ajouter `claude/equipe-droits-3b` à la ligne EQUIPE-DROITS (l. 455). `UC36.droits-annonces-t2` (l. 718) garde
  « après 3b ».

### Décisions de la coordination et du propriétaire (D-274)

1. **Ordre sur `decision.ts` avec G1b.** Décidé : 3b se lance maintenant. G1b part après l'intégration de 3b et recale ses lignes de
   `decision.ts` (3b n'y change que le texte du refus, l. 288-293).
2. **Portée du retrait du nom de méthode.** Accordé : retiré des **refus** seulement (tout compte peut les voir) ; gardé dans l'aperçu,
   l'éditeur de rôle, le tableau « Rôles », le Journal, les refus de délégation et du point. Choix de mots, pas règle de droits.
   W3-5-A était marquée « au propriétaire » (W3-5 l. 44) ; reclassée **T** par la fiche (l. 89, D-274).
3. **`ACCESS_NOTICES`** (jargon « écart EC-44, mission 3 », « K-4 », « règle « @moi » ») : petite étape 3c après G1b, à inscrire au
   tableau « Étapes suivantes ». Hors de 3b.
4. **Guide 13** : accordé. Point 6 seulement si la relance 1 de 1b est intégrée au lancement ; sinon la session rend la phrase en
   demande, et la coordination l'écrit à l'intégration.

## Étape 5 — avertissement au viseur sans personne liée (n° 6) et historique du lien personne-compte (n° 1), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves (un bloquant, B1) » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*
- Seconde relecture indépendante du moment A (niveau 3, Fable 5.2) : « conforme avec réserves » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*

> **Décisions du propriétaire (mot pour mot)** : D-255, liste des personnes : « Aussi les chefs de projet » ; D-274, réponse 2 : « Un autre,
> par ex. Paul (Recommandé) » (personne n'approuve ses propres heures) ; D-274, réponse 10 : « Pas soi-même (Recommandé) » ; D-274,
> réponse 27 : « Garder un historique (Recommandé) » (option décrite : « On garde « relié par Paul le 2 déc., retiré par Paul le 3 déc. »,
> comme la trace des changements de visa. Utile en cas de désaccord. Vu seulement par ceux qui gèrent la liste des personnes. »).
> Inventaire de cette fiche : n° 1 « qui lie une personne à un compte (trace) » (= D-255 + T, précisé par la réponse 27) et n° 6 « compte
> lié à aucune personne : avertissement au viseur » (T). **Aucun refus nouveau.** La seule règle de lecture nouvelle (l'historique est vu
> par qui tient la liste) vient de la réponse 27. *(Orchestrateur, moment A, D-274.)*

- **Niveau 3 (N3), Fable 5.2** (à défaut Opus 5.5 à effort élevé, signalé) : données personnelles (qui relie une personne à un compte) et
  visa de ses propres temps. Branche `claude/equipe-droits-5`, partie de `7de077288` ou plus récente (branche `claude/orch-sauvegarde`). **UC** : UC-36,
  UC-18. Préalable rempli : BAO-4 étape 3 intégrée (commits `960c98ebd` à `058a88cf7` dans la tête). *(Orchestrateur, moment A, D-274.)*
- **Constat vérifié (tête `0f935acbb`, lignes relues sur `dfe237deb`)** : rien n'est fait, ni sur la tête ni sur une branche non intégrée
  (`origin/claude/equipe-droits-1b` ne touche ni `people/**` ni `timesheets/**`). La table `people` n'a que `id`, `name`, `account_id`,
  `created_at` (`src/backend/modules/people/migrations.ts` l. 12-17) : qui a posé ou retiré un lien, et quand, n'est écrit nulle part. Le
  module n'écrit **aucun événement** (`people/service.ts` l. 2-5 ; `people/index.ts` l. 5-8) : la trace d'une fusion est sur l'alias
  (`confirmed_at`, `confirmed_by`, l. 53-57). Ses tables sont **propres au poste** (`replication.stationTables`, `people/index.ts` l. 45).
  **Aucune purge des données personnelles** pour la liste : `purge` dans `src/` ne vise que les enregistrements (`recordings/purge.ts`) et
  les temps d'un projet supprimé (`timesheets/service.ts` l. 764-768) ; l'effacement d'une personne est `people.remove` (l. 192-199).
  Côté visa, `reviewSettings` (`src/backend/modules/timesheets/service.ts` l. 834-892) prend `ownId` par `selfOf` (l. 184-189, l. 850) :
  un compte lié à aucune personne a `ownId` nul, aucune ligne `own`, et l'écran ne dit rien. Limite déjà écrite par BAO-4 (fiche BAO-4
  l. 1929-1930 et l. 1984-1985) : « un responsable dont le compte n'est rattaché à aucune personne […] n'est pas reconnu ». *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*

1. **Historique du lien (n° 1)**, table à part, signée comme l'alias, mais par l'identifiant du compte et non son nom ; **jamais** au
   Journal :
   - migration nouvelle `people.0003_account_links` (après l. 51 de `people/migrations.ts`) : table `people_account_links` (`id INTEGER
     PRIMARY KEY` pour l'ordre, `person_id TEXT NOT NULL`, `account_id TEXT NOT NULL` = compte relié, `by_account_id TEXT NOT NULL` =
     compte auteur, `changed_at TEXT NOT NULL`, `linked INTEGER NOT NULL CHECK (linked IN (0, 1))` : 1 posé, 0 retiré) ; index
     `(person_id, id)`. **Minimisation** : rien d'autre ; **aucun nom recopié** (comme `workcal_leave_requests.decided_by`). Les deux
     colonnes de compte finissent par `account_id` : `PERSON_ID_COLUMN` de `backup/anonymize.ts` (l. 224) les reconnaît déjà, donc
     l'export anonymisé les remplace sans toucher `anonymize.ts`. Le vérifier par un essai d'export réel.
   - **Propre au poste**, comme les trois autres tables de la liste : `people_account_links` est ajoutée à `stationTables`
     (`people/index.ts` l. 45 ; en-tête l. 5-8). Raison : la liste n'est pas répliquée ; un historique répliqué porterait des
     identifiants de personnes inconnus des autres postes et ferait entrer ces liens dans l'historique répliqué. Elle suit la liste
     dans l'export complet et dans l'export anonymisé (pas dans `STATION_ONLY_TABLES`, `backup/export.ts` non touché), jamais dans le
     fichier d'un projet. Aucun événement, aucune opération de synchronisation. `filterHistoryEvents` (tenu par 1b relance 1) n'est
     **pas** touché.
   - Une ligne (`this.s.now()`, `this.s.actor.id`) est écrite **par toute écriture qui pose ou retire un lien**, par une seule aide
     privée du service : `add` (lien automatique au nom d'un compte, l. 83) : posé ; `setAccount` vers un compte (l. 187, y compris
     l'échange avec un alias, l. 177) : posé ; si la personne était déjà liée à un **autre** compte : deux lignes, retiré (ancien) puis
     posé (nouveau) ; `setAccount` vers « Aucun compte » (l. 149 et l. 158), si la personne était liée : retiré ; `merge` quand il crée la
     personne gardée liée (`after.link`, l. 240) : posé. **Aucune ligne** quand on relie le même compte à la même personne
     (`person.accountId === accountId`) ni quand on délie une personne déjà sans compte. `rename`, `unmerge`, `markDistinct`,
     `unmarkDistinct` n'écrivent rien.
   - **Effacement avec la personne** : `remove` (l. 195-196) efface ses lignes dans la même transaction ; `merge` rattache celles de la
     personne absorbée à la personne gardée (`UPDATE people_account_links SET person_id`, après l. 242, même transaction ; borne de 20 réappliquée) : les temps suivent, la trace aussi. Un compte retiré de l'équipe garde ses lignes (identifiant seul).
   - **Borne** : 20 lignes par personne (`PERSON_ACCOUNT_LINKS_MAX`, constante privée de `people/service.ts`, `src/core/people/**` restant
     intact) ; à chaque écriture, les plus anciennes au-delà sont effacées dans la même transaction. Total borné par `PEOPLE_MAX` × 20.
   - **Lecteurs** (réponse 27 ; Q-5-4 close) : `read.ts` lit la table (une fonction nouvelle ; `readPeople` et `readPeopleDirectory`
     inchangés : la charge et les temps ne la voient pas). `PeopleService.list()` (rendu de `people.list` et de chaque écriture) ajoute
     `accountLinks` **seulement** si le compte de l'appel tient `people.setAccount` (décision à blanc, sans trace, même forme que
     `workcal/service.ts` l. 69-74, cible `{ projectId: null }` (`anyScope`, `decision.ts` l. 266), aide recopiée car l'import entre modules est interdit ; une erreur vaut « non ») ; absent sinon. Mode
     individuel : accordé. Contrat `src/core/contracts/api/people.ts` : `PeopleState` (l. 56-60) reçoit `accountLinks?:
     PersonAccountLinkRecord[]` (`personId`, `accountId`, `byAccountId`, `at`, `linked: boolean`), plus récent d'abord, **présent (même
     vide)** pour qui tient la liste. `PersonRecord` ne change pas. Aucun schéma d'appel ne change ; en-tête du contrat (l. 16-17) : une
     phrase.
   - Un lien posé avant la migration reste sans ligne : rien n'est inventé.
2. **Écran de la liste (n° 1)** : `src/renderer/features/people/PeopleList.tsx`, cellule « compte » (l. 175-183), seulement si
   `accountLinks` est présent : sous « compte de l'équipe », « liée par Paul, le … » (dernière ligne « posé » de ce compte), par
   `formatDateTime` déjà employé (l. 21 et 215), aucune autre mise en forme de date ; sans ligne : « lien posé avant cette version » (seulement en équipe, `team`).
   Dessous, « Historique du lien (N) » (seulement si N > 0), replié : « reliée au compte de Tom par Paul, le … » ou « déliée du compte de Tom par Paul, le … »,
   y compris pour une personne aujourd'hui sans compte. Noms tirés des comptes **déjà lus** (`accounts`, l. 274) ; compte inconnu : « un
   compte qui n'est plus actif ». Texte par **une seule** aide de `people-messages.ts`. **Aucun `useQuery` nouveau** dans `PeopleList`
   (faux de `useQuery` des essais 5a et RES-PERS2). Champ absent : rien n'est montré.
3. **Avertissement au viseur (n° 6)**, calculé **par le serveur** (une seule source, `selfOf` ; l'écran ne refait pas la règle à partir de
   `people.list`, CH-12) :
   - `TimesheetReviewSettings` (`src/core/contracts/api/timesheets.ts` l. 159-179) reçoit `ownPersonMissing?: true` : posé seulement en
     équipe, au viseur (`canReview`), en mode visa, quand `selfOf` ne rend aucune personne (`ownId` nul, l. 850). Absent sinon (poste seul,
     compte lié, non-viseur : le retour anticipé l. 847 le garantit).
   - `TimesheetReviewPeriodRow` (l. 111-137) reçoit `namedLikeCaller?: true` : avec `ownPersonMissing` seulement, sur la ligne d'une
     personne **sans compte lié** dont le nom ou une autre écriture est celui du compte (`this.s.actor.name`, par `sameName`). La
     comparaison est **une seule aide privée** du service, employée aussi par `counts` (l. 806-808 : même test nom et alias) ; pas de
     seconde comparaison.
   - **Aucun refus nouveau** (Q-5-2 close : avertir seulement) : les gestes restent offerts sur cette ligne. Si le compte est relié plus
     tard à cette personne, un visa qu'il y aurait posé cesse de compter (règle C1 déjà en place, `counts`) : un essai le montre.
   - Deux phrases nouvelles dans `src/core/timesheets/review.ts` (après l. 99), mot pour mot :
     `OWN_PERSON_MISSING` = « Votre compte n’est lié à aucune personne de la liste des personnes : l’outil ne reconnaît pas vos propres temps
     dans ce tableau. Ne visez pas vos propres temps ; demandez à un autre chef de projet ou à l’administrateur de relier votre compte à
     votre personne. » ; `NAMED_LIKE_CALLER` = « Cette personne porte le nom de votre compte : si ce sont vos temps, ne les visez pas. »
4. **Écran du visa** : `src/renderer/features/timesheets/ReviewView.tsx` : la phrase `OWN_PERSON_MISSING` **une fois**, au-dessus du
   tableau (après l. 104, `role="note"`, `data-timesheets="validation-sans-personne"`), si `settings.ownPersonMissing` ; la phrase
   `NAMED_LIKE_CALLER` dans la cellule de l'état (l. 130-140, `data-timesheets="validation-nom-du-compte"`). Commentaire d'en-tête (l. 1-8) :
   une ligne.
5. **Guide** `docs/guide/06-risques-budget.md` : section « Personnes : liste, choix et fusion confirmée » : l. 624-625 (« Qui tient la
   liste ») : l'historique des liens n'est lu que par l'Administrateur et les responsables de projet ; après la phrase de 5b (l. 684) :
   une phrase (chaque lien posé ou retiré garde qui et quand ; 20 lignes par personne ; effacé avec la personne ; lien ancien sans
   trace) ; l. 686-687 : l'export anonymisé remplace aussi le compte qui a relié ou délié une personne ; la date du lien et
   l'identifiant de qui exporte restent ; section « Temps passés », après l. 775 : une phrase (avertissement au viseur sans personne liée ; aucun refus ; un
   visa cesse de compter une fois le compte relié).
6. Aucun rôle, aucune ligne du catalogue, aucun préréglage ne change ; hors équipe (poste seul), rien ne change à l'écran du visa.

**Fichiers** (seuls modifiables) : `src/backend/modules/people/migrations.ts`, `read.ts`, `service.ts` (lignes du point 1),
`src/backend/modules/people/index.ts` (l. 5-8, l. 45), `src/core/contracts/api/people.ts` (l. 16-17 et 56-60),
`src/renderer/features/people/PeopleList.tsx` (imports l. 14-40 ; propriétés de `PersonRow` l. 82-103 ; l. 175-183 ; appel l. 345), `src/renderer/features/people/people-messages.ts` (une aide) — passage
CH-291 (a) ; `src/core/contracts/api/timesheets.ts` (l. 111-137 et 159-179), `src/core/timesheets/review.ts` (après l. 99),
`src/backend/modules/timesheets/service.ts` (l. 801-810 et 834-892 seulement), `src/renderer/features/timesheets/ReviewView.tsx` —
passage CH-291 (b) ; `tests/unit/migrations-frozen.test.ts` (une ligne après l. 266) et `tests/integration/sav-anon-inventaire.test.ts`
(`TABLES_FIGEES`, une entrée après l. 77 ; `INVENTAIRE`, un bloc après l. 217 : `id` technique, `person_id: ID`, `changed_at: DATE`,
`linked` technique ; les deux colonnes de compte sont traitées par l'aide) — passage CH-291 (c) ; `docs/guide/06-risques-budget.md`
(lignes du point 5) — passage CH-291 (d) ; essais `tests/integration/equipe-droits-5-*.test.ts`, `tests/unit-web/equipe-droits-5-*.test.ts`,
`tests/e2e/equipe-droits-5-*.spec.ts` ; cette fiche (journal). **Attentes changées volontairement** (ancienne et nouvelle au journal) :
`tests/integration/res-pers2-suite.test.ts` l. 485 (`stationTables`) et l. 487 (liste des migrations) ; `tests/integration/res-pers-personnes.test.ts`
l. 254 (`stationTables`) ; égalités strictes sur `PeopleState` rendue à qui tient la liste (`accountLinks: []` ajouté) :
`res-pers-personnes.test.ts` l. 44 et 59, `res-pers2-suite.test.ts` l. 230 et 233, `tests/e2e/res-pers2-suite.spec.ts` l. 102 et 147,
`tests/e2e/res-pers-personnes.spec.ts` l. 94. Au début, refaire cette recherche (`toEqual`, `toStrictEqual` sur un rendu de `people.*`) ;
toute autre égalité trouvée : demander à la coordination avant de la changer. **Jamais** : `access/**` (dont `filterHistoryEvents`),
`catalog.ts`, `presets.ts`, `backup/anonymize.ts`, `backup/export.ts`, `sync/**`, `src/core/people/**`, `.github/`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : *Historique* — Paul (Responsable d'Alpha) relie « Hugo » (sans compte) au compte de Claire : une ligne
(Hugo, Claire, Paul, date, posé) ; l'écran dit « liée par Paul, le … » ; Paul délie Hugo : ligne « retiré » par Paul, les deux lignes
restent ; l'administrateur relie de nouveau Hugo : ligne de l'administrateur ; Paul relie encore Hugo au même compte : aucune ligne
nouvelle ; l'administrateur relie Hugo, déjà lié à Claire, au compte de Tom : deux lignes (retiré Claire, posé Tom), par l'administrateur ;
Paul inscrit le nom d'un compte actif encore non lié : lien automatique, ligne de Paul ; Marc inscrit « Marc » (espace d'essai à part) :
lien automatique, ligne de Marc, l'écran dit « liée par Marc » ; fusion qui crée la personne gardée liée : ligne posée ; Paul délie Hugo déjà sans compte : aucune ligne ; délier avec
« reprendre l'ancien nom » : ligne « retiré » ; retirer Hugo : ses lignes effacées ; fusion qui absorbe une personne qui a des lignes :
lignes rattachées à la personne gardée, lues dans son historique ; 21 changements sur une personne : 20 lignes, la plus ancienne effacée ; personne liée avant la migration : aucune ligne,
l'écran dit « lien posé avant cette version » ; compte de Paul désactivé : « un compte qui n'est plus actif » ; Tom (Lecture) lit la
liste : `accountLinks` absent, l'écran ne montre ni « liée par » ni l'historique ; aucune ligne nouvelle dans `events`, aucune opération nouvelle
hors `people.*` dans `sync_ops` (poste seul : aucune) ; export anonymisé réel : les identifiants de Paul et de Claire y sont remplacés comme `account_id`, leurs noms n'y
figurent pas ; la date du lien y reste ; exporté par Paul lui-même, son identifiant reste (limite au rapport). *Viseur* — Marc
(Responsable d'Alpha, viseur) n'est lié à aucune personne ; la personne « Marc » existe sans compte (détour de 5a) et porte des temps
d'une période finie, saisis par Paul (`setFor`) : Marc reçoit `ownPersonMissing`, la ligne « Marc » porte `namedLikeCaller`, « Viser »
reste offert ; la ligne « Hugo » (sans compte, autre nom) ne porte rien ; Paul (lié à sa personne) ne reçoit rien ; Tom (Lecture) ne
reçoit ni états ni drapeau ; poste seul : rien ; Marc vise la période « Marc », puis l'administrateur relie Marc à « Marc » : le drapeau
disparaît, la ligne devient `own`, le visa de Marc devient `voided` (C1). Écran : phrase une fois, phrase de ligne, bouton « Viser »
présent. E2E : le parcours de Marc (avertissement, puis lien par l'administrateur, puis « Vos propres temps sont visés par un autre
responsable du projet. ») et la ligne « liée par … » avec son historique dans la liste. *(Orchestrateur, moment A, D-274.)*

**Mutations** (chacune tuée) : (t1) aucune ligne écrite par `setAccount` ; (t2) aucune par `add` ; (t3) aucune par la fusion qui crée une
personne liée ; (t4) aucune ligne « retiré » au délier (l'un des deux chemins) ; (t5) ligne écrite quand le même compte est relié de
nouveau ; (t6) nom du compte écrit à la place de l'identifiant ; (t7) historique rendu à tout lecteur ; (t8) changement de compte sans la
ligne « retiré » de l'ancien ; (t9) lignes gardées au retrait de la personne ; (t10) borne non appliquée ; (t11) lignes de la personne absorbée effacées ou laissées orphelines à la fusion ; (t12) ligne « retiré » écrite sans lien ; (v1) `ownPersonMissing` jamais
posé ; (v2) posé même quand le compte est lié ; (v3) posé hors équipe ; (v4) `namedLikeCaller` posé sur toute personne sans compte ; (v5)
gestes retirés sur la ligne `namedLikeCaller` ; (v6) phrase de l'écran montrée sans le drapeau. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `res-pers*` (intégration et `unit-web`), `bao4-*`, `cal-personnes*`, `equipe-droits-5a-*`, `equipe-droits-5b-*`, `sav-anon-*`,
`migrations-frozen`, `ia-anon-etape1`, `bao8-ressources`, essais du guide `bao8-mots-outil`, `cal-mots-depart`, `bao26-nivellement` (un
vitest à la fois) ; `npm run typecheck`, `npm run lint:boundaries` ; `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node
scripts/run-e2e.mjs` sur `equipe-droits-5-*`, `bao4-visa-equipe`, `bao4-note-visa`, `bao4-temps`, `equipe-droits-5b-fusion`,
`res-pers-personnes`, `res-pers2-suite`. *(Orchestrateur, moment A, D-274.)*

**Rapport final** : UC, fichiers, commandes et sorties réelles (rouges d'abord, puis vertes), mutations, limites (lien vers un **autre**
compte que le sien non détecté ; historique borné à 20 lignes par personne et effacé avec elle ; nom du compte relu à l'affichage ; liste
et historique propres au poste ; date du lien et identifiant de l'exportateur gardés dans l'export anonymisé ; à vérifier puis écrire : un
poste au logiciel plus ancien refuse-t-il la base migrée, comme au guide l. 774-775 ?), demandes (journal des contrats § 8 de
`docs/CONTRACTS.md`, empreinte de la migration, annonces P-6 à BAO-4 et SAV-ANON-COURRIELS ; libellés `people.*` de
`sync/recovery-fields.ts` l. 574-583, qui ne citent pas la table nouvelle, au titulaire de `sync/**`). Rien n'est « intégré » sans le
moment C. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire

- **CH-291 (a) — liste des personnes, historique du lien** : `src/backend/modules/people/migrations.ts` (migration
  `people.0003_account_links` après l. 51), `src/backend/modules/people/read.ts` (en-tête l. 1-6 ; une fonction ajoutée),
  `src/backend/modules/people/service.ts` (en-tête l. 1-18 ; imports l. 19-26 ; l. 43-45 ; l. 83 ; l. 147-158 ; l. 177 et 187 ; l. 192-199 ; l. 240-242),
  `src/backend/modules/people/index.ts` (l. 5-8, l. 45), `src/core/contracts/api/people.ts` (en-tête l. 16-17, `PeopleState` l. 56-60 ;
  aucun schéma), `src/renderer/features/people/PeopleList.tsx` (imports l. 14-40 ; propriétés de `PersonRow` l. 82-103 ; l. 175-183 ; appel l. 345), `src/renderer/features/people/people-messages.ts` (une aide
  ajoutée ; l. 49-50 non touchées), `tests/integration/res-pers2-suite.test.ts` (l. 230, 233, 485, 487),
  `tests/integration/res-pers-personnes.test.ts` (l. 44, 59, 254), `tests/e2e/res-pers2-suite.spec.ts` (l. 102, 147),
  `tests/e2e/res-pers-personnes.spec.ts` (l. 94), `FICHIER_ATTRIBUE_AILLEURS`. **Titulaire** : COORD (zone RES-PERS2 close, CH-126) ;
  contrat `people.ts` : journal § 8 de `docs/CONTRACTS.md` par la coordination.
- **CH-291 (b) — visa, avertissement au viseur** : `src/core/contracts/api/timesheets.ts` (`TimesheetReviewPeriodRow` l. 111-137, un champ
  après l. 136 ; `TimesheetReviewSettings` l. 159-179, un champ après l. 178), `src/core/timesheets/review.ts` (deux constantes après
  l. 99), `src/backend/modules/timesheets/service.ts` (l. 801-810 `counts` pour l'aide commune ; l. 834-892 `reviewSettings` ; lignes
  distinctes de CH-271 l. 46, 168-179, 321-324), `src/renderer/features/timesheets/ReviewView.tsx` (imports ; l. 1-8, après l. 104, l. 130-140),
  `FICHIER_ATTRIBUE_AILLEURS`. **Titulaire** : BAO-4 (aucune session BAO-4 en cours sur ces lignes ; annonce P-6 au journal de BAO-4) ;
  contrat `timesheets.ts` : journal § 8 par la coordination.
- **CH-291 (c) — export anonymisé et empreinte** : `tests/integration/sav-anon-inventaire.test.ts` (`TABLES_FIGEES`, une entrée après
  l. 77 ; `INVENTAIRE`, un bloc `people_account_links` après l. 217), `tests/unit/migrations-frozen.test.ts` (une ligne après l. 266,
  empreinte de `people.0003_account_links`, vérifiée par la coordination à l'intégration). **Titulaires** : SAV-ANON-COURRIELS (session à
  l'arrêt) et COORD (précédents CH-130, CH-242, RES-PERS2) ; annonce P-6 à SAV-ANON-COURRIELS. `backup/anonymize.ts` et `backup/export.ts`
  ne sont pas touchés.
- **CH-291 (d) — guide** : `docs/guide/06-risques-budget.md`, section « Personnes : liste, choix et fusion confirmée » (l. 624-625 ; après
  l. 684 ; l. 686-687) et section « Temps passés » (après l. 775), ajouts seuls. **Titulaires** : BAO-8 et BAO-4 (fichier commun ;
  précédents CH-240, CH-272) ; lignes distinctes de CH-253 (sous-section « Valeur acquise »).
- **Aucun passage** sur `src/backend/modules/access/service.ts` : `filterHistoryEvents` (1b relance 1, CH-277, CH-283) n'est pas
  nécessaire, l'historique n'entre pas au Journal (Q-5-3 close). Aucun ordre à fixer avec 1b r1. G1b (réponse 28 : `people.list` en
  lecture, noms seulement, dès « Modifier ») : `accountLinks` reste absent pour ces lecteurs, qui ne tiennent pas `people.setAccount`.
- Registre : fonctions nouvelles `UC36.lien-personne-historique` (n° 1) et `UC18.viseur-sans-personne` (n° 6), titulaire EQUIPE-DROITS,
  branche `claude/equipe-droits-5`.

### Décisions de la coordination et du propriétaire (D-274)

- **Q-5-1 — close par le propriétaire (réponse 27, mot pour mot ci-dessus) : historique des liens, dans cette étape.** Conception de la
  coordination, au plus simple et au plus prudent : une table `people_account_links` propre au poste, comme le reste de la liste ;
  identifiant de la personne, compte relié, compte auteur, date, sens ; aucun nom ; 20 lignes par personne ; effacée avec la personne
  (aucune autre purge n'existe pour la liste).
- **Choix de la coordination, signalés au propriétaire, au plus prudent : l'historique des liens d'une personne est effacé avec la personne retirée ; il est borné à 20 lignes par personne (les plus anciennes partent) ; à la fusion, il suit la personne gardée.**
- **Q-5-2 — close par la coordination : avertir seulement.** Aucun refus ; un visa posé ainsi cesse de compter dès que le compte est
  relié à cette personne (C1).
- **Q-5-3 — close par la coordination : aucune ligne au Journal dans cette étape.** Le module n'écrit aucun événement
  (`people/service.ts` l. 2-5).
- **Q-5-4 — close par la même réponse 27 (« Vu seulement par ceux qui gèrent la liste des personnes »).** Lecteurs de l'historique : les
  comptes qui tiennent `people.setAccount` (décision à blanc, sans trace) ; absent pour les autres (essai : Tom en Lecture).

## Tranche G1b — la grille fine branchée, lancement (moment A, ORCH)

- **Arrêtée le 2026-12-01 par D-275** (droits simples) : G1b-1 rendue et relue au moment C (« conforme avec réserves », `claude/equipe-droits-g1b-1`) **n'est pas intégrée** ; la branche est gardée pour mémoire (réemploi possible, à dire par S0) ; G1b-2 et G1b-3 ne sont pas lancées ; CH-288 à CH-290 sans objet. *(Orchestrateur, D-275.)*

- **G1b-1 lancée le 2026-12-01** (1b, sa relance 1 et 3b intégrées : tête `110ef79b6`). Consigne relue et corrigée le 2026-12-01 ; puis G1b-2 et G1b-3 l'une après l'autre, chacune après l'intégration de la précédente. *(Orchestrateur, moment A, D-274.)*

- Relecture indépendante du moment A (niveau 3, Fable 5.2, angle fuites et droits) : « à corriger » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*
- Relecture indépendante du moment A (niveau 3, Fable 5.2, angle faisabilité) : « à corriger » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*
- Seconde relecture indépendante du moment A (niveau 3, Fable 5.2) : « à corriger » ; corrections reprises (B3 par la décision « noms seulement »). *(Orchestrateur, moment A, D-274.)*

> **Décisions du propriétaire qui s'appliquent (D-274, `docs/DECISIONS.md` l. 282, mot pour mot)** *(Orchestrateur, moment A, D-274.)*
> - (1) « Construire la grille fine » : Aucun / Voir / Modifier / Valider, sujet par sujet.
> - (2) Personne ne vise ses propres temps.
> - (11) « Oui, Valider comprend Modifier ». (12) « Toutes les actions » (un sujet se donne en entier). (13) « Non, partir d'un accès existant ».
> - (15) « ses heures mais le terme modifier est pas bon car tous le monde doit pouvoir modifier ses propres heures ».
> - (16) Lecture et Observateur restent en lecture seule, même pour leurs heures. Lecture de la coordination : la réponse 15 vaut pour
>   Modification et pour tout accès personnalisé, jamais pour Lecture ni Observateur.
> - (17) « Seulement s'il modifie tout » : « Importer : Modifier » n'est compilé que si les dix lignes d'éléments sont au moins sur Modifier.
> - (28) « Liste en lecture dès « Modifier » (Recommandé) » : dès qu'un sujet d'éléments est sur Modifier, Paul lit la liste des
>   personnes (noms seulement, sans heures ni taux) pour les choisir ; il ne peut pas la modifier. Lecture de la coordination : construit
>   dans G1b (`people.list` en lecture, dès qu'une ligne d'éléments est au moins sur Modifier).
>
> **Décisions de la coordination (D-274 ; règle des fuites D-267, au plus prudent ; réversibles ; signalées au propriétaire)** *(Orchestrateur, moment A, D-274.)*
> - **(a) Trois tranches, la garde `UNSUPPORTED` tombe à la dernière.** G1b-1 : noyau, stockage, état de décision, réception. G1b-2 :
>   les consommateurs et les fuites, avec une grille posée par SQL dans les essais. G1b-3 : l'écriture ouverte et les deux postes. Tant
>   que G1b-3 n'est pas intégrée, aucun compte ne peut recevoir un accès personnalisé : chaque tranche se livre seule, sans risque.
> - **(b) La grille compilée ne passe jamais par les permissions d'un rôle.** Elle entre dans l'état de décision comme les lectures du
>   N+1 : une liste à part (`gridGrants`), calculée à la lecture de l'état, jamais écrite. Ainsi `derivedReads` ne la voit pas : C8 reste
>   vrai sans rien changer (demande 1c-D4).
> - **(c) Le rôle système « Partage : Personnalisé » reste hors de `SHARING_ROLE_IDS`.** Il n'est ni Lecture, ni Modification, ni
>   Propriétaire. Un prédicat commun « rôle système » le verrouille (ni modifié, ni supprimé, jamais attribué par `access.assign`).
> - **(d) Réception (conception § 3.6, à la lettre ; décision Q1)** : un accès personnalisé donne `entire` seulement si les **seize**
>   sujets sont au moins sur Voir ; sinon `partial`. Exemple : Paul a tout sur Modifier sauf « Risques : Aucun » ; son PC reçoit des
>   copies en lecture seule ; il modifie depuis un PC qui détient Alpha en entier. Limite déjà dite au propriétaire (§ 5.2 point 8).
>   Le point suit la même règle : il sert un projet en entier seulement à qui le reçoit en entier (D-274).
> - **(e) Lecture ne change pas** (réponse 16). Tom, en Lecture sur Alpha, ne saisit toujours pas ses heures. Un essai témoin le fige.
> - **(f) Postes et point de même version** (hypothèse de la conception § 5.3, gardée) : limite écrite, voir la décision Q2.

- **⚠️ Niveau 3 (N3) : Fable 5.2.** Raison : droits, fuites, réception par les postes. Trois sessions à la suite, jamais en parallèle
  (même fichier `service.ts`). Branches `claude/equipe-droits-g1b-1`, puis `-g1b-2`, puis `-g1b-3`, chacune partie de la tête de `claude/orch-sauvegarde` qui contient **1b, sa relance 1 et l'étape 3b intégrées** (la coordination le dira au journal avant l'envoi de G1b-1) (branche
  `claude/orch-sauvegarde`) **qui contient 1b et sa relance 1 intégrées**, puis la tranche d'avant intégrée. **UC** : UC-08, UC-36
  (G1b-3 : aussi UC-42 pour les deux postes). Aucun UC n'est clos : il n'y a pas d'écran (G2). *(Orchestrateur, moment A, D-274.)*
- **Chiffrage** (règle R-52, planchers) : G1b-1 au moins 6 h ; G1b-2 au moins 6 h ; G1b-3 au moins 9 h. Total : au moins 21 h. La
  conception disait 16 h (§ 4.3) ; s'ajoutent la réponse 17, les sept points de G1a-D2 à rejouer sur le service, et les deux postes. *(Orchestrateur, moment A, D-274.)*
- **Référence** : `docs/conception/grille-droits-2026-11-27.md` § 2 (contrat G0), § 3.2 à 3.6, § 4.1 (ligne G1b), § 4.2 (files),
  § 5.2 et 5.3 ; fiche : G0, G1a et sa relance 1, demandes G1a-D1, G1a-D2 (n° 1 à 7), 1c-D4 ; étape 1b et sa relance 1 (LST,
  décisions (d) à (h)). *(Orchestrateur, moment A, D-274.)*
- **Déjà fait, vérifié sur la tête `0f935acbb`** : contrat G0 (`src/core/contracts/api/access.ts` l. 113-118, 219-223, 226-352,
  664-669) ; `compileGrid` (`src/core/access/grid.ts` l. 85) ; places (`src/core/access/domains.ts` l. 154) ; constantes du rôle
  (`src/core/access/sharing.ts` l. 62-63). **Pas fait** : aucune colonne `grid`, aucun `gridGrants`, aucune branche `g1b`
  (`git branch -r --no-merged`, `git log --all`). La garde de la réponse 17 n'est pas dans `grid.ts` (seule la ligne `ia` est gardée,
  l. 135-140). *(Orchestrateur, moment A, D-274.)*
- **Les numéros de ligne ci-dessous sont ceux de la tête `0f935acbb`.** 1b ajoute environ 90 lignes à `service.ts` : relève-les de
  nouveau sur la tête de `claude/orch-sauvegarde` qui contient **1b, sa relance 1 et l'étape 3b intégrées** (la coordination le dira au journal avant l'envoi de G1b-1) avant d'écrire, par le nom de la fonction, et note les écarts au journal. *(Orchestrateur, moment A, D-274.)*

### G1b-1 — noyau, stockage, état de décision, réception (passage CH-288)

**Attendu**, un commit par point, dans cet ordre *(Orchestrateur, moment A, D-274.)*
1. **Réponse 17** — `src/core/access/grid.ts`, cas `'line'` (l. 133-154) : pour la ligne `import` au niveau Modifier, rien n'est
   compilé si `everyElementLine('edit')` est faux. Même forme que la garde de `ia` (l. 135-140) ; aucune aide nouvelle (CH-12).
   « Importer : Voir » ne change pas. Monter une case ne retire jamais rien. Commentaire d'en-tête recalé. Conception § 3.3 et
   § 5.2 recalées dans le même sens (une ligne chacune).
2. **Migration `access.0005_custom_grid`** — `src/backend/modules/access/migrations.ts`, après `access.0004_manager` (l. 109-116) :
   `ALTER TABLE access_assignments ADD COLUMN grid TEXT;` (vide partout) ; ligne du rôle `systeme-personnalise`, « Partage :
   Personnalisé », permissions `[]`, par `INSERT OR IGNORE`, dates fixes, comme `access.0003` (l. 77-107). Les migrations 0001 à 0004
   ne changent pas (essai des migrations figées).
3. **Lecture d'une attribution** — `service.ts`, `AssignmentRow` (l. 575-583) et `toAssignment` (l. 604-611) : `grid` rendue par
   `parseStoredAccessGrid` (contrat l. 342), et seulement si le rôle est `CUSTOM_SHARING_ROLE_ID` et la portée un projet ; sinon
   `null`. Jamais un second analyseur (CH-12).
4. **État de décision** — `src/core/access/decision.ts`, `AccessState` (l. 144-153) : champ **facultatif** `gridGrants?` (comme
   `derivedReads`), une entrée par attribution à grille (`assignmentId`, `accountId`, `projectId`, `permissions`). `grantsFor`
   (l. 161-202) et `heldPermissions` (`src/core/access/delegation.ts` l. 25-40) les lisent dans une boucle sœur de celle de
   `derivedReads` (l. 184-200 ; l. 35-38). Nom du rôle rendu : `CUSTOM_SHARING_ROLE_NAME`. Le rôle `systeme-personnalise` garde zéro
   permission dans `roles`.
5. **Calcul à la lecture de l'état** — `service.ts`, `load()` (l. 822-837) : pour chaque attribution à grille, `compileGrid(grille,
   projet, types de la méthode du projet)`. Les types viennent de `this.s.projects.methodOf(...)` (déjà lu l. 995). Projet
   introuvable, méthode illisible, grille `null` : aucune permission. Rien n'est écrit en base.
6. **Mémo** — un mémo ne survit jamais à un changement de la méthode du projet. La clé porte la méthode et sa version du projet
   (`projects.method_key`, `method_version`), relues à **chaque appel** de `load()`, avant de rendre l'état gardé (hors du
   `if (!this.state)`), quand au moins une attribution à grille existe ; une clé changée recalcule `gridGrants` seulement. Sans accès
   personnalisé, aucun coût. Si une version de méthode peut changer sans changer de numéro (brouillon), dis-le et ajoute ce qu'il
   faut à la clé. Aucun crochet nouveau dans `src/backend/modules/types.ts`.
7. **Verrous du rôle système** — `src/core/access/sharing.ts`, après l. 63 : un prédicat commun `isSystemRole(roleId)` (vrai pour les
   trois rôles de partage et pour le rôle personnalisé). `SHARING_ROLE_IDS`, `isSharingRole`, `levelOfRole`, `HeldLevel`,
   `ShareLevel`, `SHARING_ROLE_PERMISSIONS` et `derivedReads` ne changent pas. `service.ts` : `updateRole` (l. 5076) et `deleteRole`
   (l. 5131) lisent `isSystemRole` ; `assign` (l. 5191-5193) refuse aussi le rôle personnalisé, avec une phrase qui renvoie à l'onglet
   Partage (décision Q3).
8. **Écran, deux lignes seulement** (avancé de G1b-3 : le rôle paraît dès la migration) — `src/renderer/features/access/MembersPage.tsx`
   l. 789 : `isSystemRole` au lieu d'`isSharingRole` ; l. 852 : le filtre écarte aussi `CUSTOM_SHARING_ROLE_ID` (Lecture et Modification restent attribuables, comme aujourd'hui), pour que « Partage : Personnalisé » ne
   soit ni modifiable ni attribuable dans l'onglet « Rôles ». Aucun autre écran : le choix « Personnalisé » de l'onglet Partage est G2.
9. **Réception** — `src/backend/modules/access/reach.ts`, `projectReach` (l. 54-104) : la règle (a) (l. 60-64) ne compte pas les
   permissions venues d'une grille. Pour ce compte et ce projet : grille comprise et seize sujets au moins sur Voir → `entire` ;
   grille comprise sinon → `partial` ; grille `null` → rien de plus. Le niveau d'un sujet se lit par `accessGridLevel` et
   `accessLevelAtLeast` (contrat l. 290 et 243). Les autres attributions du compte gardent la règle d'aujourd'hui (Nadia, qui lit
   tout l'espace, reste `entire`). En-tête du fichier recalé (l. 1-22).
10. **Le point suit la même règle** — `service.ts`, `accountReadsProject` (l. 1055-1058) : vrai seulement si la réception du compte
    sur ce projet est `entire` (même calcul que `projectReach`, aucune seconde règle, CH-12). `src/backend/sync-server/authority.ts`
    (l. 562, 602-609, 1401, 1873, 2330) ne change pas : zone SD. L'équivalence de `sync-portee-copie-stable.test.ts` reste verte.
11. **Liste des personnes (réponse 28)** — `grid.ts` et `src/core/access/domains.ts` : `people.list` quitte « hors-grille » ; il est
    compilé sur le projet dès qu'une ligne d'éléments est au moins sur Modifier (`anyScope` le rend valable sans projet,
    `decision.ts` l. 265-266). Lecture seule : aucune autre capacité `people.*`. La place est une clé nouvelle dans `domains.ts` (pas au contrat), lue une fois dans `grid.ts`. Réponse 28, « noms seulement » : pour un compte dont `people.list` ne vient que de la règle de la réponse 28 (une ligne d'éléments au moins sur Modifier, sans autre droit sur la liste), la réponse est réduite par `filterResult` (`access/service.ts`, fichier de G1b) aux identifiants, noms et alias (textes) des personnes ; ni compte lié, ni signatures (`confirmedBy`, `confirmedAt`), ni refus de fusion (`distinct`, `decidedBy`), ni historique des liens, ni heure, ni taux. Un compte qui lit déjà la liste par un autre droit (Lecture, Modification, rôle) la reçoit comme aujourd'hui. Essais : Paul « Actions : Modifier » reçoit noms et alias seulement ; Tom en Lecture reçoit la liste entière comme aujourd'hui ; mutation (m11) réponse non réduite. Commentaire de `domains.ts` (l. 146-148) et instantané des places recalés.
12. **Rien d'ouvert** : `src/backend/modules/access/index.ts` ne change pas, la garde `UNSUPPORTED` (l. 98-102) reste. `catalog.ts`
    et le contrat ne changent pas ; les écrans non plus, hors les deux lignes du point 8.

**Fichiers** : `src/core/access/{grid,decision,delegation,sharing,domains}.ts` ; `src/backend/modules/access/{migrations,reach,service}.ts`
(`service.ts` : seulement les lignes des points 3, 5, 6, 7 et 10) ; `MembersPage.tsx` l. 789 et 852 ; essais
`tests/unit/equipe-droits-g1b-1-*.test.ts` et `tests/integration/equipe-droits-g1b-1-*.test.ts` ;
`tests/unit/equipe-droits-g1a-compilation.test.ts` (réponse 17 et `people.list` seulement) ; `tests/unit/migrations-frozen.test.ts`
(une entrée, passage ci-dessous) ; `tests/integration/access.test.ts` l. 79-80 et `tests/integration/partage-projet.test.ts` l. 207, et `tests/integration/partage-projet-deux-postes.test.ts` l. 136 (`[1, 1, 1, 1]`)
(attentes changées volontairement : quatre rôles système) ; `tests/e2e/partage-projet.spec.ts` l. 61 (`toHaveCount(4)`) ; la
conception ; cette fiche. Jamais `.github/`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (la grille est posée par SQL dans `access_assignments`, puisque rien ne l'écrit encore) *(Orchestrateur, moment A, D-274.)*
- Réponse 17, par `decide` : Paul, « Importer : Modifier » et « Risques : Aucun » → aucune écriture de la ligne `import` ; dix lignes
  sur Modifier → accordées ; « Importer : Voir » seul → lectures de la ligne inchangées.
- Paul sur Alpha (Actions : Voir ; Budget : Modifier ; Temps : Valider) : `items.get` accordé sur une action, refusé sur un risque et
  sur une réunion ; écriture d'une ligne de budget accordée ; rien sur Bêta ni sur l'espace hors socle.
- Ses heures (réponse 15) : Paul, grille vide : `decide` accorde `timesheets.set` et `setRemaining` sur Alpha, pas sur Bêta (le
  service, G1b-2 point 4).
- Témoin (réponse 16) : Tom, en Lecture sur Alpha, ne saisit pas ses heures. Vert dès le départ.
- Réponse 28 : Paul, « Actions : Modifier » : `people.list` accordé ; « Actions : Voir » seul : refusé ; `people.add`, `people.rename`,
  `people.setAccount` toujours refusés ; `resources.person` toujours refusé. La réponse de Paul ne porte que identifiants, noms et alias, ni `accountLinks` ni signatures ni `distinct` ; celle de Tom en Lecture est la liste entière, comme aujourd'hui.
- C6 : grille enregistrée en version 2, à sujet inconnu, ou texte illisible → aucun droit, `grid` rendue `null`.
- C8 : Sophie, N+1 de Paul, ne lit pas Alpha par l'accès personnalisé de Paul, même avec tout sur Voir. L'essai unitaire 1c
  « accès personnalisé » reste vert sans retouche.
- C7 : Nadia lit tout l'espace et a une grille sur Alpha → elle lit tout Alpha, et y modifie ce que la grille dit.
- Mémo : Carla ajoute un type à trait `risk` à la méthode d'Alpha (ou Alpha change de version de méthode) après le réglage → le type
  est couvert, ou fermé, selon la grille, dans la même session, sans rouvrir l'espace.
- Rien d'écrit : après mille décisions, `access_roles.permissions` du rôle personnalisé vaut toujours `[]`.
- Verrous : modifier, supprimer ou attribuer par `access.assign` le rôle personnalisé → refus, rien d'écrit.
- Réception : un sujet sur Aucun → `partial` ; seize sujets au moins sur Voir → `entire` ; grille incomprise → `none` ; Hugo, compte
  désactivé → `none`.
- Au point réel, grille posée par SQL : un sujet sur Aucun → le tirage et l'état réduit de Paul ne portent ni risque ni réunion, et
  l'audio d'Alpha répond `404` ; seize sujets au moins sur Voir → Alpha servi en entier.
- Dépôt : Paul, grille vide, cas ajouté selon la règle de `sync-depot-ecrivain-limite.test.ts` (essai 3) ; dire le résultat, ne rien
  élargir.
- Sens inchangé : `tests/integration/equipe-droits-g1a-sens-inchange.test.ts` vert **sans retouche**.

**Mutations** (chacune tuée) : (m1) garde de la réponse 17 retirée ; (m2) grille lue telle quelle, sans `parseStoredAccessGrid` ;
(m3) grille lue sur une attribution d'un autre rôle ou de portée espace ; (m4) permissions compilées rangées dans `roles` (Sophie
lit alors Alpha) ; (m5) mémo jamais vidé ; (m6) réception `entire` dès que « Lire un projet » est compilé ; (m7) réception sans le
test des seize sujets (quinze suffisent) ; (m8) `isSystemRole` sans le rôle personnalisé ; (m9) `accountReadsProject` laissé sur
`projects.get` ; (m10) `people.list` compilé dès « Actions : Voir » ; (m11) réponse de `people.list` non réduite pour Paul. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `access`, `partage-projet*`, `equipe-droits-g0-*`, `equipe-droits-g1a-*`, `equipe-droits-1b-*`, `equipe-droits-1c-*`,
`acces-fuites-*`, `coord-d268-*`, `sec2*`, `sec-*`, `sync-*` (réception, concordance, dossier de récupération, portée, dépôt),
`migrations-frozen`, `sav-anon-inventaire`, `backup-anonymisation`, `f1a-classement-tables`, `f2-sans-migration`, `t10-sources`,
`resources*`, et les essais unit-web de l'onglet « Rôles » ; `npm run typecheck`, `npm run lint:boundaries` ; e2e
`tests/e2e/partage-projet.spec.ts` et `equipe-droits-3a-droits-ecran.spec.ts` (le rôle système nouveau paraît dans l'onglet
« Rôles »), par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ;
`check-overlaps --statique --chantier EQUIPE-DROITS` au début et à la fin. Un essai d'un autre chantier qui rougit à cause de la
colonne nouvelle est une **demande**, jamais une attente changée en douce. *(Orchestrateur, moment A, D-274.)*

### G1b-2 — les consommateurs : aucune fuite avant d'ouvrir (passage CH-289)

**But** : avec une grille posée par SQL, Paul ne voit rien d'un sujet sur Aucun, nulle part. La garde `UNSUPPORTED` reste. *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point *(Orchestrateur, moment A, D-274.)*
1. **G1a-D2 n° 1 — « lit la fiche » n'est pas « lit le projet ».** Un accès personnalisé lit toujours `projects.get`. Relève chaque
   garde qui prend `projects.get` pour « lit tout le projet », et dis pour chacune : sûre (elle ne rend que la fiche), ou à corriger.
   Déjà relevées : dans `src/backend/modules/access/service.ts`, l. 1390, 1496 et 2701 (`withReadableModuleData`), 1564-1567
   (`projects.list` : le résumé entier, donc les `counts` de tout le projet, seulement si `readsWholeProject`, sinon `partialSummary`),
   1593, 1849, 2676, 2973, 3071, 3496 ; `src/backend/modules/recordings/shares.ts`, `readsProject` (l. 229-235, appelée l. 988, 1010,
   1036, 1067, 1089 : masque des partages, titre de la réunion) ; `src/backend/modules/sync/service.ts`, `entireProjectsNow`
   (l. 2440-2452) ; `src/backend/modules/resources/service.ts` (l. 273). À confirmer une par une : `documents/service.ts` l. 2515,
   `*/reads.ts` (`imports/reads.ts` l. 81 et 114, `timesheets/reads.ts` l. 78), `backup/audit.ts` l. 1129, `core/projects.ts` l. 183.
   Correction, au plus prudent : la garde demande la capacité du **sujet** (pour les partages d'enregistrements : celle de la ligne
   `enregistrements`), par l'aide qui existe déjà dans le module. Aucune aide nouvelle (CH-12). L'aide commune « lit chaque élément
   du projet » de la relance 1 de 1b (décision (f), `wholeProjectReadable`) est réemployée telle quelle là où il faut « tout le projet ».
2. **G1a-D2 n° 5 — ligne `ia` sur le service.** Paul, « IA : Modifier » et « Risques : Aucun » : `providers.preview`,
   `providers.ask`, `assistantFill.fill`, `recordings.previewExtraction`, `recordings.extractActions`,
   `recordingShares.publishProposals` refusés par le vrai service. Dix lignes sur Modifier et « Enregistrements : Voir » : accordés.
   La liste de masquage avant un assistant reste établie sur tous les éléments (D-256, décision (g) de 1b).
3. **G1a-D2 n° 6 et réponse 17 — `import` sur le service.** Paul, « Importer : Modifier » et « Risques : Aucun », importe un fichier
   de 30 risques : refus, aucun risque créé. Dix lignes sur Modifier : accordé.
4. **G1a-D2 n° 7 — ses heures sur le service.** Paul, « Temps : Aucun » : il saisit ses heures sur une action qu'il lit ; refus sur un
   élément qu'il ne lit pas (risque) ; il ne saisit jamais pour Tom (`timesheets.setFor`) ; « Temps : Valider » : il vise les heures
   de Tom, **jamais les siennes** (réponse 2). Cas rare : Paul, « Actions : Voir » et en charge d'une action, en réestime le reste à
   faire (règle du Valideur, D-261) ; l'essai le montre, rien n'est changé.
5. **Balayage des sorties.** Pour Paul (Actions : Voir ; Budget : Modifier ; Temps : Valider ; le reste sur Aucun, donc
   « Historique : Aucun »), aucun risque, aucune réunion, aucun document, ni leur titre, ni leur nombre, dans : `projects.list` et
   `projects.get` (compteurs), `items.list`, `links.list`, vue des dépendances (LST, 1b), `history.list` et le Journal (HIST),
   `search.run`, le portefeuille, les rapports, les exports d'une vue et du tableau de bord (mention « lecture partielle », décision (f)
   de 1b), la valeur acquise (« lecture partielle », 1b-D1), `resources.person` (hors grille : refusée), `baselines.list` (décision
   (h)). Avec « Historique : Voir » : il ne voit que les événements de ce qu'il lit. `people.list` par le vrai service : accordé à Paul « Actions : Modifier », refusé avec « Actions : Voir ».
6. **« Valider » sur `phases`** : Nadia, « Étapes : Valider » mais « Risques : Aucun », ne décide pas un jalon et ne clôture pas
   (elle ne voit pas tout le projet : `FULL_VIEW_WRITES`, `service.ts` l. 1265) ; avec les dix lignes au moins sur Voir, elle le peut.
7. **G1a-D2 n° 2 et n° 3 — limites dites, rien de changé** : les 19 capacités à cible mêlée et les 30 capacités E sans type restent
   fermées hors resserrement. Un essai le montre pour deux exemples (`meetings.updateAgendaPoint`, `board.moveCards`). Moins de
   droits, jamais plus. La réouverture par une cible de module est une tranche à part, avant G2 (décision Q4).
8. **G1a-D1** : relis les places des méthodes ajoutées au catalogue depuis G1a (liste au journal) ; une place qui change passe par
   `domains.ts` et son instantané.

**Fichiers** : `src/backend/modules/access/service.ts` (gardes du point 1 et filtres du point 5 ; liste au journal avant le premier
commit ; tout autre changement : le dire avant, par une demande) ; `src/core/access/domains.ts` et
`tests/unit/equipe-droits-g1a-compilation.test.ts` (point 8) ; les fichiers des passages ci-dessous (point 1) ; essais
`tests/integration/equipe-droits-g1b-2-*.test.ts` ; cette fiche. Une fuite trouvée dans un fichier non listé est une **demande à la
coordination**, avec le fichier, la ligne et l'essai rouge : jamais un contournement. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : un fichier par point (1 à 7), prénoms ci-dessus ; pour chaque sortie du point 5, le même essai avec
Léa (Modification sur Alpha) : réponse inchangée. **Mutations** (chacune tuée) : (n1) une garde du point 1 remise sur
`projects.get` ; (n2) garde `ia` retirée de `grid.ts` (le service accorde) ; (n3) garde `import` retirée ; (n4) `timesheets.setFor`
mis au socle ; (n5) le visa de ses propres heures permis ; (n6) pour deux sorties du point 5, le filtre retiré (rouge). *(Orchestrateur, moment A, D-274.)*

**Rejeu** : celui de G1b-1, plus `recordings*`, `providers*`, `imports*`, `timesheets*` et `bao4-*`, `bao24-*`, `analyses-*`,
`bao-16-*`, `history*`, `links*`, `t10-*` ; `npm run typecheck`, `npm run lint:boundaries`. Pas d'e2e. *(Orchestrateur, moment A, D-274.)*

### G1b-3 — l'accès personnalisé s'ouvre (passage CH-290)

**Avant l'envoi, rappel au propriétaire** (une phrase, pas une question) : « Lecture ne change pas ; un accès personnalisé, même
réduit, permet de saisir ses propres heures sur les éléments qu'il voit. » *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point *(Orchestrateur, moment A, D-274.)*
1. **Contrat (texte seulement, fait par la coordination en tête de tranche)** : commentaires de `src/core/contracts/api/access.ts`
   l. 221 et l. 664-665 (« tant que G1b n'est pas livrée ») recalés. Aucun type ne change.
2. **Garde retirée** — `src/backend/modules/access/index.ts` l. 98-102 : `access.shareProject` passe `level` et `grid` au service.
3. **`shareProject`** — `service.ts` l. 5362-5375, dans la même transaction : `assertSharingCaller` inchangé (C3) ; propriétaire
   refusé comme aujourd'hui ; compte désactivé refusé (C11) ; **pas d'élévation (C4), pour les trois niveaux (décision Q5)** :
   `assertDelegation` (l. 788-802) sur `compileGrid(grille, …)` passé par `asGranted` pour `custom`, sur
   `SHARING_ROLE_PERMISSIONS` du rôle visé pour `read` et `write` ; puis l'accès d'avant est retiré et l'attribution du rôle
   personnalisé est posée avec sa colonne `grid` (texte JSON de la grille validée). Même grille déjà en place : rien n'est écrit.
   `none` retire aussi un accès personnalisé. `read` ou `write` remplace un accès personnalisé.
4. **Un seul accès par projet (C1)** — `src/backend/modules/access/sharing.ts` : `projectSystemAssignments` (l. 11-13) rend aussi les
   attributions du rôle personnalisé ; `ownerAssignments` et `levelOf` (l. 16-29) ne changent pas de sens (`levelOf` saute une
   attribution sans niveau, sans assertion `!` ; il ne rend jamais `custom` : `ProjectAccessLevel` est figé au contrat).
   `setProjectLevel` (`service.ts` l. 5305-5310) retire donc aussi un accès personnalisé. `insertAssignment` (l. 5158-5181) reçoit
   la grille.
5. **Liste des accès** — `sharesView` (`sharing.ts` l. 31-55) : `gridShares` (contrat l. 219-223), trié par nom ; un compte à accès
   personnalisé n'est ni dans `shares` ni dans `candidates`. Paul ne lit pas cette liste, même avec tout sur Valider (C3).
6. **Transfert** — `transferProjectOwner` (l. 5377-5413) : le nouveau propriétaire perd son accès personnalisé ; l'ancien garde
   Lecture, Modification ou rien (inchangé, jamais « Personnalisé »).
7. **Retrait générique** — `unassign` (l. 5208-5232) : pour une attribution à grille, `assertDelegation` porte sur les permissions
   compilées (aujourd'hui la liste serait vide, donc sans contrôle ; décision Q3).
8. **Historique (C9)** — `access.assigned` et `access.unassigned` : le résumé dit la grille en clair, sujet par sujet, avec les mots
   de `ACCESS_LEVEL_LABELS` et les libellés de `GRID_LINE_DOMAINS` (`domains.ts` l. 13 et 25 ; aucune seconde table de mots). Ces
   lignes ne sont montrées qu'à qui lit la liste des accès, et au compte dont elles parlent (règle de l'étape 1a, inchangée).
9. **Aperçu** — `effective` (l. 5454) et `access.assignments` : la raison d'une capacité accordée nomme « Partage : Personnalisé » ;
   la réception rendue suit G1b-1. Aucun champ nouveau au contrat (la grille lue par son titulaire est T2a).
10. **Catalogue (texte seulement)** — `src/core/access/catalog.ts` l. 1214 : libellé « Partager un projet (Lecture, Modification ou
    Personnalisé) ». Aucune méthode, aucun groupe ; plafond 95 intact.
11. **Deux postes, au point réel** : Marc règle la grille de Paul sur son PC ; le PC de Paul la reçoit ; même décision sur les deux
    postes et au point ; concordance des tables égale ; le PC de Paul ne reçoit **aucune** copie d'un risque ni d'une réunion, ni
    leurs traces ; il reçoit Alpha en entier quand les seize sujets passent au moins sur Voir ; il perd ce qui dépassait quand un
    sujet repasse sur Aucun.
12. **Guide** — `docs/guide/13-comptes-equipe.md` : rien avant G2 (aucun écran) ; la limite du point 11 et celle de la décision Q2
    vont au journal, pour G4a.

**Fichiers** : `src/backend/modules/access/{index,service,sharing}.ts` ; `src/core/access/catalog.ts` (l. 1214, passage) ;
`tests/integration/equipe-droits-g0-indisponible.test.ts` (attentes changées volontairement : `custom` n'est plus refusé
`UNSUPPORTED` ; les refus `VALIDATION` et `FORBIDDEN` restent) ; essais `tests/integration/equipe-droits-g1b-3-*.test.ts` ; cette
fiche. Un essai existant qui rougit par la délégation pour `read` ou `write` (décision Q5) est une **demande**, jamais une attente
changée en douce. Jamais le contrat (point 1 : coordination), ni `.github/`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)*
- Marc, propriétaire d'Alpha, règle Paul (Actions : Voir ; Budget : Modifier ; Temps : Valider). Paul lit les actions, tient le
  budget, vise les heures de Tom et pas les siennes, ne voit ni risque ni réunion.
- Paul passe de Lecture à Personnalisé : ce qui dépassait est retiré dans la même opération ; de Personnalisé à Modification ; puis
  retrait : plus rien.
- `levelOf` : Paul, à accès personnalisé, n'est jamais rendu `owner`, `read` ou `write`.
- Tom (Lecture), Claire (Modification), un rôle libre limité à Alpha, et Paul lui-même (tout sur Valider) : refusés pour régler une
  grille ou lire la liste ; rien d'écrit ; refus tracé une fois.
- C4 : Carla, qui gère les droits de l'espace sans tenir le budget d'Alpha, est refusée pour « Budget : Modifier » ; Marc passe pour
  toute grille. Même refus au point réel : l'opération de Carla est rejetée, rien n'est servi à Paul.
- Décision Q5 : Carla gère les comptes, sans accès à Alpha : elle ne donne pas la Modification d'Alpha à Tom (`FORBIDDEN`, rien
  d'écrit) ; Marc la donne.
- Hugo, compte désactivé : refus de lui donner une grille ; désactivé après : son accès est gardé, ne décide plus rien, et figure
  dans `gridShares` avec `active: false`.
- Transfert : Marc donne Alpha à Paul (accès personnalisé) : Paul devient propriétaire, sa grille disparaît, Marc garde Lecture.
- Grille refusée par le schéma (sujet inconnu, `enregistrements` au-dessus de `reunions`) : `VALIDATION`, rien d'écrit.
- Renommer le compte, puis réduire la grille : la capacité est perdue ; `access_roles.permissions` inchangé.
- Historique : Marc voit la grille en clair ; Tom ne voit pas la ligne ; Paul voit la sienne.
- Deux postes (point 11), sur le modèle de `tests/integration/partage-projet-deux-postes.test.ts`.
- Dossier de récupération : `access.shareProject` reste classée `none()` (`src/backend/modules/sync/recovery-fields.ts` l. 315) ;
  l'inventaire reste vert ; si la grille demande un autre classement, c'est une demande.

**Mutations** (chacune tuée) : (o1) contrôle « propriétaire ou administrateur » retiré pour `custom` ; (o2) délégation retirée ;
(o3) l'accès d'avant gardé à côté de la grille (Paul garde Lecture) ; (o4) `custom` écrit comme Modification (constat 18 de la
conception) ; (o5) grille écrite sans passer par le schéma ; (o6) Paul laissé dans `candidates` ; (o7) `unassign` sans
délégation ; (o8) transfert qui garde la grille du nouveau propriétaire ; (o9) le point sert un risque au PC de Paul ; (o10)
délégation retirée pour `write` (Carla donne la Modification d'Alpha). *(Orchestrateur, moment A, D-274.)*

**Rejeu** : ceux de G1b-1 et G1b-2, plus `partage-projet-deux-postes`, `access-replay-scope`, `sync-capacites-equipe`,
`sync-protocole-negocie`, `sync-dossier-recuperation`, `recovery-fields-inventory` ; `npm run typecheck`,
`npm run lint:boundaries` ; e2e du partage et des membres (`tests/e2e/partage-projet.spec.ts`,
`equipe-droits-3a-droits-ecran.spec.ts`, `pil-boutons-droits.spec.ts`) par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
<fichiers>` après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-274.)*

**Rapport final de chaque tranche** : les décisions (a) à (f) et Q1 à Q6 rappelées en tête ; UC ; fichiers ; commandes et
résultats ; mutations une par une ; limites ; demandes ; questions. Jamais « terminé » : la grille n'a pas d'écran avant G2. Sépare
décision confirmée, hypothèse, proposition, résultat vérifié, point ouvert. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (avant l'envoi de chaque tranche)

| N° | Tranche | Fichier et lignes (tête `0f935acbb`) | Titulaire | Objet |
|---|---|---|---|---|
| CH-288 (a) | G1b-1 | `src/core/access/{grid,decision,delegation,sharing,domains}.ts` ; `src/backend/modules/access/{migrations,reach}.ts` ; `service.ts` : `AssignmentRow` l. 575-583, `toAssignment` l. 604-611, `load()` l. 822-837, `accountReadsProject` l. 1055-1058, `updateRole` l. 5076, `deleteRole` l. 5131, `assign` l. 5191-5193 | EQUIPE-DROITS (fonction `UC08.grille-g1b`, registre l. 716) ; `load()` : après CH-273 (1c, intégrée) ; `service.ts` : après CH-277 et CH-283 (1b, à intégrer d'abord) | noyau, stockage, état, réception, point, `people.list` |
| CH-288 (b) | G1b-1 | `src/backend/modules/access/reach.ts` l. 54-104 ; `service.ts`, `accountReadsProject` l. 1055-1058 | EQUIPE-DROITS ; **relecture par la synchronisation** (K et SD, demande 5 de G-0), pour les deux | réception d'un accès personnalisé ; le point suit la même règle |
| CH-288 (c) | G1b-1 | `tests/unit/migrations-frozen.test.ts` : une entrée `access.0005_custom_grid` dans `INTEGRATED` (après l. 278) et une dans `INTEGRATED_SOURCES` (après l. 440) | essai commun (précédents : `cf-CF0`, P1b) ; peut être fait par la coordination à l'intégration | règle 11 |
| CH-288 (d) | G1b-1, si rouge | `tests/integration/sav-anon-inventaire.test.ts` : une ligne `INVENTAIRE` pour `access_assignments.grid` (« technique » : niveaux par sujet, aucun nom) | SAV-ANON-COURRIELS ; précédent CH-242 : fait par la coordination à l'intégration | inventaire de l'export anonymisé |
| CH-288 (e) | G1b-1 | `src/renderer/features/access/MembersPage.tsx` l. 789 et l. 852 ; `tests/integration/access.test.ts` l. 79-80 ; `tests/integration/partage-projet.test.ts` l. 207 ; `tests/integration/partage-projet-deux-postes.test.ts` l. 136 ; `tests/e2e/partage-projet.spec.ts` l. 61 | COORD (zone IDENTITE close ; précédent CH-266) ; titulaire des trois essais à relever au registre | rôle système non modifiable, non attribuable ; quatre rôles système |
| CH-289 (a) | G1b-2 | `src/backend/modules/recordings/shares.ts`, `readsProject` l. 229-235 seulement | M (enregistrements ; CH-55, CH-57) | la garde demande la capacité du sujet |
| CH-289 (b) | G1b-2, seulement si la relecture le trouve à corriger | `src/backend/modules/sync/service.ts`, `entireProjectsNow` l. 2440-2452 ; `src/backend/modules/resources/service.ts` l. 273 | SD (K) ; BAO-5 | même objet ; sinon, constat « sûre » au journal, aucun passage |
| CH-290 (a) | G1b-3 | `src/core/access/catalog.ts` l. 1214 (texte du libellé) | COORD (file de `catalog.ts`, conception § 4.2) | libellé d'`access.shareProject` |
| CH-290 (b) | G1b-3 | `src/backend/modules/access/{index,service,sharing}.ts` : `index.ts` l. 98-102 ; `service.ts` l. 5158-5181, 5208-5232, 5305-5310, 5362-5413, 5454 ; `sharing.ts` l. 11-55 | EQUIPE-DROITS | écriture ouverte ; délégation pour les trois niveaux |
| Coordination | G1b-3, en tête | `src/core/contracts/api/access.ts` l. 221 et l. 664-665 (commentaires) ; une ligne au journal de `docs/CONTRACTS.md` | COORD (un seul titulaire du contrat) | texte du contrat |

Registre : la fonction `UC08.grille-g1b` (l. 716) se découpe en trois lignes (G1b-1, G1b-2, G1b-3), une branche chacune ; file de
`service.ts` : 1b et sa relance 1 → G1b-1 → G1b-2 → G1b-3 → T2a. Aucune session en cours n'est chevauchée si 1b est intégrée
d'abord : G1b ne touche ni `filterResult`, ni `maskDependencies`, ni `masking.ts`, ni les écrans de CH-283.

### Décisions de la coordination et du propriétaire (D-274)

Au plus prudent, réversibles, signalées au propriétaire. *(Orchestrateur, moment A, D-274.)*

- **Q1 — Réception : les seize sujets, à la lettre (conception § 3.6).** Un accès personnalisé reçoit `entire` seulement si les
  seize sujets sont au moins sur Voir. Exemple : Paul a tout sur Modifier sauf « IA : Aucun » ; son PC ne reçoit que des copies en
  lecture seule. La ligne `import` porte les connexions du projet, donc des données. À montrer au propriétaire avec la maquette G2.
  Pas une règle nouvelle : la limite déjà dite (§ 5.2 point 8).
- **Q2 — Poste ou point d'une version plus ancienne : hypothèse « même version » gardée.** Un poste ancien refuse `level: 'custom'`
  au schéma : il ne retire pas la Lecture que Paul avait. Aucun espace réel diffusé [H]. Limite écrite au journal et au guide (G4a).
  Demande à SD, pour plus tard : une capacité négociée (`sync-capacites-equipe`) peut-elle refuser un poste qui ne connaît pas la
  grille ? Ce serait une tranche à part.
- **Q3 — Accordé tel que proposé.** `access.assign` refuse le rôle personnalisé (G1b-1 point 7) ; `access.unassign` le retire, sous
  délégation des permissions compilées (G1b-3 point 7). Même traitement que le rôle Propriétaire pour l'attribution.
- **Q4 — Les 19 capacités de module (G1a-D2 n° 2) : une petite tranche « cibles de module », hors de G1b, AVANT G2.** Ordre du jour,
  participants, pièces jointes, propositions de réunion, visa d'un document. Titulaire de `catalog.ts`, comme RJ ; chiffrée au
  lancement. À inscrire au tableau « Étapes suivantes » de la fiche :
  `| G1b-4 | cibles de module au catalogue : les 19 capacités à cible mêlée (G1a-D2 n° 2) | G1b-3 intégrée ; avant G2 ; passage au titulaire de catalog.ts |`
- **Q5 — Donner un accès exige de tenir soi-même cet accès** (délégation sans élévation), aussi pour Lecture et Modification dans
  `shareProject`. Construit dans G1b-3 (point 3), essai Carla. Un droit existant change : **signalé au propriétaire**.
- **Q6 = réponse 28 du propriétaire.** `people.list` en lecture (noms, sans heures ni taux) dès qu'une ligne d'éléments est au moins
  sur Modifier. Construit dans G1b-1 (point 11, compilation), essai Paul « Actions : Modifier ».
- **Q6 bis — Réponse 28, « noms seulement » (D-274, au plus prudent, lettre de la réponse 28).** pour un compte dont `people.list` ne vient que de la règle de la réponse 28 (une ligne d'éléments au moins sur Modifier, sans autre droit sur la liste), la réponse est réduite par `filterResult` (`access/service.ts`, fichier de G1b) aux identifiants, noms et alias (textes) des personnes ; ni compte lié, ni signatures (`confirmedBy`, `confirmedAt`), ni refus de fusion (`distinct`, `decidedBy`), ni historique des liens, ni heure, ni taux. Un compte qui lit déjà la liste par un autre droit (Lecture, Modification, rôle) la reçoit comme aujourd'hui. Essais : Paul « Actions : Modifier » reçoit noms et alias seulement ; Tom en Lecture reçoit la liste entière comme aujourd'hui ; mutation (m11) réponse non réduite. *(Orchestrateur, moment A, D-274.)*
- **Rappel au propriétaire avant G1b-3** (une phrase, pas une question) : « Lecture ne change pas ; un accès personnalisé, même
  réduit, permet de saisir ses propres heures sur les éléments qu'il voit. »

## Étape 1b-suite — petites suites de la relance 1 de 1b, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « à corriger » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*

- Source : journal d'intégration de 1b et de sa relance 1 (2026-12-01, `integ-d274c`) ; demandes 1b-R1-D2, 1b-R1-D3 et 1b-R1-D5 (1) et (2)
  (« Demandes au coordinateur ») ; mineur m1 de la relecture du moment C de la relance 1 (niveau 3, Fable 5.2, « conforme avec
  réserves »). Les autres points de cette relecture sont faits ou écrits comme limites : R1 et 1b-R1-D1, D4 recalés à l'intégration ;
  m3 fait ; m2, m5, m6 écrits ; R3 = 1b-R1-D3 ci-dessous. *(Orchestrateur, moment A, D-274.)*

> **Décisions de la coordination (D-274 ; règle des fuites D-267, au plus prudent ; réversibles ; signalées au propriétaire)** *(Orchestrateur, moment A, D-274.)*
> - **(i) Poser un lien exige aussi de lire l'élément source** (m1 ; même règle que (d) pour la cible, réponse 26 du propriétaire).
>   Par la méthode d'API `links.create` (jamais au rejeu reçu, jamais aux appels internes du noyau), une source que le compte ne lit
>   pas (`items.get`) reçoit **exactement** la réponse d'un identifiant inconnu : `NOT_FOUND`, « Élément introuvable. », avec
>   l'identifiant de la source. Les liens déjà posés ne changent pas (R-48). Exemple : Eve tient « Créer un lien » sur « Fermé » ; elle
>   ne lit pas « Secret », ni l'action de Bruno dans « Fermé » (« @moi » ne la nomme pas). Elle ne relie ni un élément de « Secret »,
>   ni l'action de Bruno : « Élément introuvable. », comme pour un identifiant qui n'existe pas. Aujourd'hui, la source de « Secret »
>   lui répond « L'élément source doit appartenir au projet du lien. » : cela dit que l'identifiant existe. Léa, qui lit tout, le peut.
> - **(j) Le résumé d'un projet dans la liste des projets ne compte que les éléments que le compte lit** (1b-R1-D5 (2) ; même règle
>   que (h) pour une référence). Un compte qui lit la fiche (« Lire un projet ») sans lire chaque élément garde le résumé entier
>   (nom, code, description, dates, auteurs), mais ses `counts` sont recomptés sur ses seuls éléments lus, comme le résumé réduit.
>   Exemple : Pia lit la fiche de « Travaux » et, sous « @moi », 3 de ses 10 éléments ; sa carte dit « 2 en cours ou à faire ·
>   1 terminé », jamais les nombres des 10. Léa voit les nombres des 10. Aucune mention nouvelle sur la carte (comme le résumé réduit
>   d'aujourd'hui) : limite écrite.
> - **(k) Gestes de colonne** (Q4) : « Copier une colonne », « Déplacer toutes les cartes » et « Archiver toutes les cartes » réservés à
>   qui lit chaque élément du projet (même aide, même phrase que le tri) ; point 7 ci-dessous. *(Orchestrateur, moment A, D-274.)*
> - (i) et (j) **confirmés** par la coordination : une source non lue, même du même projet, reçoit `notFound` comme un identifiant
>   inconnu ; les compteurs d'un projet lu en partie sont recomptés sur les éléments lus, la fiche reste dans la liste. *(Orchestrateur, moment A, D-274.)*
> - 1b-R1-D2 (fichier propre de l'aide), 1b-R1-D3 (bouton de colonne grisé) et 1b-R1-D5 (1) (« N éléments » de la vue Liste) :
>   **accordées** ; ce sont des suites de (f), aucune règle nouvelle.

- **Niveau 3 (N3) : Fable 5.2** (à défaut Opus 5.5 à effort élevé, signalé). Raison : deux fuites d'existence ou de nombre (source
  d'un lien, `counts` d'un projet) et écrans d'un lecteur partiel ; environ 300 lignes. Branche `claude/equipe-droits-1b-suite`,
  partie de ``2d01b528a` ou plus récente` ou plus récente (branche `claude/orch-sauvegarde`, qui contient 1b et sa relance 1 intégrées). **UC** : UC-08,
  UC-16, UC-21, UC-36. Passage **CH-293**. *(Orchestrateur, moment A, D-274.)*
- **Constats vérifiés sur la tête `2d01b528a`** (à revérifier au début ; écarts au journal) : *(Orchestrateur, moment A, D-274.)*
  1. `readsEachItem` et `useReadsEachItem` sont dans `src/renderer/features/projects/views/use-sort-state.ts` (l. 17-47 : commentaire
     et deux fonctions ; imports l. 12-15 ; appel interne l. 62). Six imports : `ProjectTrashPanel.tsx` l. 11, `views/KanbanView.tsx`
     l. 89, `BaselinesTab.tsx` l. 23, `ProjectPage.tsx` l. 30, `CockpitView.tsx` l. 24, `src/renderer/features/analyses/data.ts` l. 11.
     Le libellé commun `readItemCountLabel` est dans `project-trash-model.ts` (l. 36-44), importé par `ProjectPage.tsx` l. 29. Essais
     qui lisent ces chemins : `tests/integration/equipe-droits-1b-r1-ecrans.test.ts` l. 29 ; `tests/unit-web/equipe-droits-1b-r1-ecrans.test.ts` l. 11.
     Aucun fichier `reads-each-item.ts` n'existe.
  2. `blockedOf` (`src/renderer/features/projects/views/use-automations.ts` l. 97-105) ne connaît pas `partial`. `readRights` le lit déjà
     (l. 62) ; `useAutomations` le passe à `readButtonContext` (l. 177-178) mais pas à l'écran (`AutomationsUi`, l. 116-152 ; rendu
     l. 290-296). Seul appelant concerné : `views/AutomationsDialog.tsx` l. 131. `CardAutomations.tsx` l. 93 ne liste que des boutons
     de carte (l. 42 ; portée « carte » = cible « carte », `automation-steps.ts` l. 164) : non touché. La phrase existe :
     `COLUMN_BUTTON_PARTIAL` (`views/automation-run.ts` l. 94), condition de l'aperçu l. 277.
  3. `views/ListView.tsx` l. 93 : `plural(rows.length, 'élément', 'éléments', 'Aucun élément')`, sans l'aide.
  4. `src/backend/modules/core/links.ts`, `create` : `items.get(params.fromId)` l. 175, `items.get(params.toId)` l. 176, contrôle (d)
     l. 177-181, puis l. 182 « L'élément source doit appartenir au projet du lien. » (`VALIDATION`). La capacité `links.create` est
     décidée sur le **projet** du lien (`catalog.ts` l. 272, `project()`) : la source n'est jamais décidée. `notFound` :
     `core/errors.ts` l. 3-5 (`{ id }` en détail).
  5. `src/backend/modules/access/service.ts`, `filterResult`, cas `projects.list` (l. 1557-1587) : `canRead('projects.get', p.id)`
     rend le résumé entier (l. 1576), donc les `counts` de tout le projet. `partialSummary` (l. 3666-3706) recompte déjà sur
     `readableItemsOf` (l. 3464) pour le résumé réduit. Raccourci existant : `readsEveryItem` (l. 2790). `ACCESS_NOTICES`, entrée
     « Listes filtrées » (l. 177) : dit le nombre des seuls éléments lus pour le résumé réduit seulement.
  6. Guide 13 (`docs/guide/13-comptes-equipe.md`) : « Poser un lien » l. 243-244 ; « Lecture partielle d'un projet » l. 245-248.
- **Sessions en cours et ordre** : 3b (CH-292) tient `service.ts` l. 236-242 et 1252, le guide 13 l. 353-357 et
  `tests/integration/acces-resume-projet-partiel.test.ts` l. 174, 278, 307 : lignes distinctes des tiennes ; si une attente de ce
  fichier doit changer, fais-le après l'intégration de 3b (fusion de `claude/orch-sauvegarde`), sinon demande. Étape 5 (CH-291) et
  TB-7 (CH-141, CH-287) : aucun fichier commun. G1b (CH-288 à CH-290, non lancée) tient `service.ts` aux lignes de sa consigne :
  1b-suite est intégrée **avant G1b-2** (pas obligatoirement avant G1b-1, qui ne touche pas ces lignes) ; le point 1 de G1b-2 sur `projects.list` devient « fait par 1b-suite, à revérifier » (décision de la coordination)
  après (j). *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point, dans cet ordre *(Orchestrateur, moment A, D-274.)*
1. **1b-R1-D2 — fichier propre de l'aide.** Nouveau `src/renderer/features/projects/reads-each-item.ts` : `readsEachItem`,
   `useReadsEachItem` (déplacés tels quels, commentaire compris, sans la phrase « rangée ici faute… ») et `readItemCountLabel`
   (déplacé de `project-trash-model.ts` l. 36-44). Aucun changement de comportement, aucune réexportation depuis l'ancien fichier
   (CH-12 : une seule définition). Imports changés : les six du constat 1, `ProjectPage.tsx` l. 29, `project-trash-model.ts`
   (`deleteDialogLines`), `use-sort-state.ts` (l. 12-15, `useSortRights` l. 62), commentaire de `analyses/data.ts` l. 36-41 (seulement si un mot y devient faux), et les
   deux essais du constat 1 (chemins seulement ; l'import de la l. 11 se coupe en deux). `BOARD_PARTIAL_READ` reste dans `use-sort-state.ts`. Vérifié par `grep` (une seule
   définition de chaque nom), `npm run typecheck`, `npm run lint:boundaries` (`analyses` importe `projects` : permis).
2. **1b-R1-D3 — bouton de colonne grisé.** `blockedOf` (l. 97-105) reçoit un quatrième paramètre `partial = false` ; juste après la
   ligne `writable` (l. 99) : `if (partial && spec.target.kind === 'column') return COLUMN_BUTTON_PARTIAL;` (même condition que
   `previewOf` l. 277, même phrase, importée d'`automation-run.ts`). `AutomationsUi` reçoit `partial: boolean` (après `writable`,
   l. 126) ; `useAutomations` le rend (l. 296, `d?.partial ?? false`). `AutomationsDialog.tsx` l. 131 passe `ui.partial`. Le commentaire
   de `readRights` (l. 44) dit vrai ensuite. L'aperçu et l'appui gardent leur garde (l. 277) : deux gardes, une condition.
3. **1b-R1-D5 (1) — vue Liste.** `views/ListView.tsx` : `useReadsEachItem(ctx.project)` ; l. 93 : copie inchangée
   (`copyScopeCount`), sinon rien tant que l'aide n'est pas lue, puis `readItemCountLabel(rows.length, readsEach)`, comme l'en-tête du
   projet (`ProjectPage.tsx` l. 304). Aucune autre vue : un autre écran trouvé est une demande.
4. **m1, décision (i).** `src/backend/modules/core/links.ts`, `create` : juste après `items.get(params.fromId)` (l. 175), **avant**
   `items.get(params.toId)` (l. 176) — pour qu'une source non lue réponde comme une source inconnue, quelle que soit la cible — la
   même garde que (d) l. 179 sur `from` (`opts.targetRead`, `attachmentCheckedHere`, `decidedForCaller(…, 'items.get',
   designatedObject(this.s, from.id).target, 'Source d’un lien')`), refus `notFound('Élément', params.fromId)`. Aucune seconde aide
   (CH-12). L'option garde son nom (`handlers.ts` non touché) ; son commentaire (l. 157-162) dit « source et cible ». Appels
   internes inchangés (`meetings/service.ts` l. 608 et 1099, `proposals.ts` l. 604).
5. **1b-R1-D5 (2), décision (j).** `access/service.ts` : une aide privée unique « nombres des éléments lus d'un projet », tirée de la
   boucle de `partialSummary` (l. 3683-3687), employée par `partialSummary` et par le cas `projects.list` : pour chaque projet de
   `entire` (l. 1576, et l. 1573 pour un projet supprimé), si `!readsEveryItem(account, p.id)`, `counts` recompté sur
   `readableItemsOf`, le reste du résumé inchangé. Raccourci du lecteur sans condition : aucune décision, aucune lecture. Projet
   sans élément lu mais fiche lue : gardé, `counts` à zéro. Copies et résumés réduits : inchangés. `ACCESS_NOTICES` « Listes
   filtrées » (l. 177) : « projets (lisibles : nombres des seuls éléments lus ; … » — texte seulement. Avant d'écrire : `grep` des
   appels imbriqués de `projects.list` qui lisent `counts` (portefeuille, « Mon travail », tableaux de bord) : une ligne au journal
   chacun (sa sortie change-t-elle, est-ce voulu) ; aucune correction hors de ce cas, demande à la coordination.
6. **Guide 13** : l. 243-244, « Poser un lien » : « relier un élément **ou partir d'un élément** » que son compte lit ; l. 245-248 :
   la vue Liste dit aussi « N éléments que vous lisez », les boutons de colonne sont grisés avec leur phrase, et la liste des projets
   ne compte que les éléments lus. Aucune autre ligne. **Guide 07** : `docs/guide/07-*.md` l. 10 dit encore « ou son projet » : la phrase est corrigée dans
   cette consigne (une phrase ; texte relevé sur la tête, écart au journal).
7. **Gestes de colonne, décision (k)** (Q4, au plus prudent, suite de (f) et du tri). « Copier une colonne », « Déplacer toutes les
   cartes » et « Archiver toutes les cartes » sont réservés à qui lit chaque élément du projet : même aide (`useReadsEachItem`),
   même phrase que le tri (`BOARD_PARTIAL_READ`). Fichiers du tableau à relever au début (menu de colonne ; `KanbanView.tsx`
   l. 89 déjà dans la liste) ; aucune règle serveur ici (limite m5 : l'API les permet encore).
8. Ni contrat, ni migration, ni migration, ni `catalog.ts`, ni `decision.ts`, ni `core/finance/earned-value.ts`, ni `handlers.ts`. Tout besoin hors
   de ces fichiers : demande à la coordination.

**Fichiers** (passage CH-293) : `src/renderer/features/projects/reads-each-item.ts` (nouveau),
`views/use-sort-state.ts` (l. 12-15, 17-47, 62), `project-trash-model.ts` (l. 36-44 et import), `ProjectTrashPanel.tsx` (l. 11),
`views/KanbanView.tsx` (l. 89), `BaselinesTab.tsx` (l. 23), `ProjectPage.tsx` (l. 29-30), `CockpitView.tsx` (l. 24),
`src/renderer/features/analyses/data.ts` (l. 11, 36-41), `views/use-automations.ts` (l. 44, 97-105, 126, 296),
`views/AutomationsDialog.tsx` (l. 131), `views/ListView.tsx` (imports l. 17-19, l. 33-35, l. 93), `docs/guide/07-*.md` (l. 10), fichiers du menu de colonne du tableau (point 7, à relever), `src/backend/modules/core/links.ts`
(l. 157-162, après l. 175), `src/backend/modules/access/service.ts` (l. 177, 1557-1587, 3666-3706 seulement), guide 13 (l. 243-248),
essais `tests/integration/equipe-droits-1b-r1-ecrans.test.ts` (l. 29) et `tests/unit-web/equipe-droits-1b-r1-ecrans.test.ts` (l. 11),
essais nouveaux `tests/{integration,unit-web}/equipe-droits-1b-suite-*.test.ts` et `tests/e2e/equipe-droits-1b-suite-*.spec.ts`, cette
fiche (journal). **Au début**, `grep` des attentes touchées (`counts` sur un rendu de `projects.list` ; « L’élément source doit
appartenir » (dont `tests/integration/links.test.ts`, COORD : attente sans doute inchangée, source lue) ; « éléments » dans les essais de la vue Liste ; listes d'appels exactes d'un écran qui rend `ListView` ou
`AutomationsDialog`) : liste au journal avant d'écrire. Un essai d'un autre chantier qui rougit : non modifié, demande (annonce P-6),
ancienne et nouvelle attente proposées. Jamais `.github/`. *(Orchestrateur, moment A, D-274.)*

**Au début** : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` ; relever chaque numéro de ligne de cette
consigne sur la tête et écrire au journal ceux qui ont changé. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)*
- *Aide* (point 1) : les essais `equipe-droits-1b-r1-*` restent verts, seuls leurs chemins changent ; `grep` : une définition de
  `readsEachItem`, `useReadsEachItem`, `readItemCountLabel`.
- *Bouton* (point 2, unit-web) : Wil (tous les droits du tableau, lit 2 cartes sur 3) ouvre les boutons du tableau : un bouton
  dont la cible est une colonne est grisé, sa phrase est `COLUMN_BUTTON_PARTIAL`, aucun appel `automation.beginRun` ; un bouton qui
  crée une carte (cible « nouvelle ») n'est pas grisé par cette règle ; Léa (lit tout) : actif ; projet clos : la phrase « ne se
  modifie pas » d'abord ; poste seul : actif.
- *Vue Liste* (point 3, unit-web) : Wil, « 2 éléments que vous lisez » ; Léa, « 3 éléments » ; avant la lecture de l'aide : aucun
  nombre ; copie reçue : texte de la copie inchangé ; poste seul : « 3 éléments ».
- *Source d'un lien* (point 4, intégration) : Eve, source dans « Secret » : `NOT_FOUND` « Élément introuvable. », détail `{ id: fromId }`,
  **identique** (code, message, détails) à un `fromId` inconnu ; source non lue dans « Fermé » (action de Bruno) : idem ; source non
  lue et cible inconnue : même réponse que source inconnue et cible inconnue ; source lue, cible non lue : réponse de (d) inchangée ;
  aucun `access.denied` de plus que pour un identifiant inconnu ; Léa et l'administrateur : lien posé ; poste seul : inchangé ; rejeu
  reçu (`source: 'received'`) : appliqué ; rejeu au point : refusé ; acceptation d'une proposition par Ida, qui ne lit pas l'élément créé (`fromId` du lien `produced_by`, `proposals.ts` l. 604 ; « @moi » ne la nomme pas) : lien posé, inchangé ; même preuve pour un appel de réunion (`meetings/service.ts` l. 608 ou 1099) si un compte y écrit sans lire `fromId`, sinon dit au journal ; appel par une extension (`app.call('links.create')`) : refusé de même.
- *Résumé d'un projet* (point 5, intégration) : Pia (« Lire un projet » sur « Travaux », « Lire un objet » sous « @moi », 3 de 10) :
  `counts` des 3, code, description et dates rendus ; Léa : `counts` des 10 ; Paul (lecture limitée au type « action ») : résumé
  réduit inchangé ; Tia (fiche seule, aucun élément lu) : projet listé, `counts` à zéro ; projet supprimé rendu à qui restaure :
  recompté de même ; copie partielle : inchangée ; invité qui lit la fiche : `counts` jamais supérieurs à sa liste ; écart dit au journal ; poste seul : inchangé ; un appel imbriqué de `projects.list` dont la sortie change :
  essayé. Charge : 20 projets de 500 éléments, lecteur « @moi » : `projects.list` sous 1 s (mesure au journal) ; lecteur sans
  condition : aucune décision par élément (compteur).
- *Gestes de colonne* (point 7, unit-web) : Wil (lit 2 cartes sur 3) : « Copier une colonne », « Déplacer toutes les cartes », « Archiver
  toutes les cartes » refusés avec la phrase du tri (aucun appel de l'API) ; Léa (lit tout) : permis ; poste seul : permis.
- *E2E* : un parcours de Wil (vue Liste : « … éléments que vous lisez » ; boutons du tableau : bouton de colonne grisé avec sa phrase ;
  liste des projets : nombres de ses éléments lus) ; Léa : inchangé.

**Mutations** (chacune tuée, puis retirée) : (k1) un des trois gestes de colonne laissé ouvert à Wil ; (k2) geste refusé aussi à Léa ; (a1) `readsEachItem` réexportée par `use-sort-state.ts` en seconde définition (tuée par le
`grep` écrit en essai) ; (b1) ligne de `blockedOf` retirée ; (b2) bouton grisé sans `partial` (Léa) ; (b3) `ui.partial` non passé par
`AutomationsDialog` ; (l1) vue Liste sans l'aide ; (l2) `null` de l'aide tenu pour « oui » ; (s1) contrôle de la source retiré ; (s2)
réponse `VALIDATION` ou `FORBIDDEN` pour une source non lue ; (s3) contrôle de la source placé après `items.get(params.toId)` ; (s4)
contrôle de la source fait sans `opts.targetRead` (tuée par l'essai d'Ida) ; (c1) recompte retiré ; (c2) recompte sans le raccourci `readsEveryItem` (compteur) ; (c3)
projet sans élément lu retiré de la liste ; (c4) résumé entier remplacé par le résumé réduit (code et dates perdus pour Pia). *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `equipe-droits-1b*`, `links*`, `link-*`, `access-link*`, `acces-*`, `access*`, `gantt*`, `t5-*`, `t6*`, `t8-*`, `t11*`, `t12*`,
`tl3*`, `views*`, `analyses*`, `bao22*`, `bao-16*`, `a5-*`, `projects*`, `portfolio*`, `my-work*`, `sec-*`, `extensions-*`, références
(un vitest à la fois) ; `npm run typecheck`, `npm run lint:boundaries` ; `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1
node scripts/run-e2e.mjs` sur `equipe-droits-1b-suite-*`, `equipe-droits-1b-r1-lecteur-partiel`, `tranche1`, `view-columns`,
`uc08-lecture-limitee`, `portfolio`, et les e2e des boutons de tableau (`t11-*`). *(Orchestrateur, moment A, D-274.)*

**Rapport final** : les décisions (i) et (j) rappelées en tête (à signaler au propriétaire), puis UC, fichiers, commandes et sorties
réelles (rouges d'abord, puis vertes), mutations, limites (aucune mention sur la carte d'un projet ; `PARTIAL_READ_DASHBOARD_NOTE` laissée dans `core/finance/earned-value.ts` (m4, BAO-24) ; `board.sortColumn` et les boutons
encore permis par l'API, m5 ; nombre « en retard » de la carte lu ailleurs, à dire), demandes. Rien n'est « intégré » sans le moment C. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire

- **CH-293 — EQUIPE-DROITS 1b-suite** (`FICHIER_ATTRIBUE_AILLEURS`) :
  - `src/renderer/features/projects/reads-each-item.ts` (nouveau) — EQUIPE-DROITS.
  - `src/renderer/features/projects/views/use-sort-state.ts` l. 12-15, 17-47, 62 — T6-COLONNES (clos, `T6.trier-colonne`) ; déjà
    sous CH-283.
  - `project-trash-model.ts` l. 36-44 et import, `ProjectTrashPanel.tsx` l. 11 — A5-CORBEILLE-SUITE ; déjà sous CH-283.
  - `views/KanbanView.tsx` l. 89, `BaselinesTab.tsx` l. 23, `ProjectPage.tsx` l. 29-30, `CockpitView.tsx` l. 24 — COORD (et BAO-16
    pour `CockpitView.tsx`, CH-146) ; imports seuls, déjà sous CH-283.
  - `src/renderer/features/analyses/data.ts` l. 11 et 36-41 — BAO-22 ; import et commentaire seuls ; annonce P-6.
  - `views/use-automations.ts` l. 44, 97-105, 126, 296 ; `views/AutomationsDialog.tsx` l. 131 — T11-AUTOMATISATION-1 (clos) : COORD ;
    `use-automations.ts` déjà sous CH-283 (5 lignes), `AutomationsDialog.tsx` nouveau.
  - `views/ListView.tsx` l. 17-19, 33-35, 93 — COORD (`UC16.multi-vues`) ; T8-VUES et TL3 clos.
  - `src/backend/modules/core/links.ts` l. 157-162 et après l. 175 — COORD (`UC21.dependances-noyau`), GANTT-LIENS (CH-128) ; annonce
    P-6 à GANTT-LIENS.
  - `src/backend/modules/access/service.ts` l. 177, 1557-1587, 3666-3706 — COORD (`acces-resume-projet`) ; lignes distinctes de CH-292
    (l. 236-242, 1252) ; avant CH-288 à CH-290 (G1b, non lancée).
  - `docs/guide/13-comptes-equipe.md` l. 243-248 — EQUIPE-DROITS (CH-283) ; distinctes de CH-292 (l. 353-357).
  - Essais `tests/integration/equipe-droits-1b-r1-ecrans.test.ts` l. 29, `tests/unit-web/equipe-droits-1b-r1-ecrans.test.ts` l. 11 —
    EQUIPE-DROITS ; `tests/integration/acces-resume-projet-partiel.test.ts` (seulement si une attente de `counts` y change ; lignes
    distinctes de CH-292 l. 174, 278, 307 ; après l'intégration de 3b) — COORD.
  - `docs/guide/07-*.md` l. 10 — titulaire à nommer à l'inscription (registre du guide 07) ; une phrase.
  - Titulaires de `views/AutomationsDialog.tsx` et `views/ListView.tsx` : non trouvés par nom de fichier au registre (motifs
    probables) ; à confirmer à l'inscription.
- Registre : `UC08.listes-lecture` (ligne 715) : ajouter la branche `claude/equipe-droits-1b-suite` et (j) ; `UC21.dependances-noyau`
  (ligne 537) : note « source et cible lues par l'API (décision (i)) ». Aucune fonction nouvelle.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **(i) et (j) confirmés.** Une source de lien non lue, même du même projet, reçoit `notFound` comme un identifiant inconnu ; les
   compteurs d'un projet lu en partie sont recomptés sur les éléments lus, la fiche reste dans la liste.
2. **(j) et G1b-2, point 1** : accordé ; la ligne correspondante de G1b-2 deviendra « fait par 1b-suite, à revérifier ».
3. **Ordre** : 1b-suite est intégrée avant G1b-2 (pas obligatoirement avant G1b-1, qui ne touche pas ces lignes).
4. **Gestes de colonne (1b-R1-D5 (3))** : décidé au plus prudent, suite de (f) et du tri : « Copier une colonne », « Déplacer toutes
   les cartes » et « Archiver toutes les cartes » réservés à qui lit chaque élément du projet (même aide, même phrase que le tri) ;
   point 7 de la consigne, essais (Wil refusé, Léa permise) et mutation. À signaler au propriétaire.
5. **1b-R1-D5 (4) et (5)** : compteurs de colonne laissés tels quels ; la phrase du guide 07 l. 10 est corrigée dans cette consigne
   (point 6, `docs/guide/07-*.md` l. 10 ajouté au passage).
6. **m4, seconde moitié** : `PARTIAL_READ_DASHBOARD_NOTE` reste dans `core/finance/earned-value.ts` (BAO-24) ; limite écrite.
7. **Sessions BAO-16 et BAO-22** : aucune session en cours sur `CockpitView.tsx` ni `analyses/data.ts` (confirmé).
8. **(m6), décidé par la coordination (au plus prudent, suite de (f))** : la carte d'un projet lu en partie porte aussi la mention « que vous lisez », par la même aide ; fichier de la carte (`ProjectMarks.tsx` ou celui qui rend le total) ajouté à CH-293, titulaire relevé au début et dit au journal ; essai Wil (mention), Léa (inchangée) ; mutation (k3) mention retirée.

## Étape 2 — une seule aide « lit chaque élément » (n° 14), bruit du Journal (n° 15), marque du portefeuille (n° 24), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « à corriger » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*

> **Ce que dit la fiche (mot pour mot)** : inventaire n° 14 « cinq copies de la recette « lit chaque élément » » (T : « extension de
> `readsWholeProject`, pas un port de plus ») ; n° 15 « refus inscrit par ligne lue sans historique (BAO-8) » (T) ; n° 24 « marque de
> dépassement d'un lecteur partiel au portefeuille » (T). Étape 0 : « `UC20.voir-tout-pilotage` (PIL, intégré, « une seule
> fonction ») : reste à PIL ; l'étape 2 l'**étend** par un passage nommé à son lancement, au lieu d'un port de plus ». Décisions qui
> s'appliquent : D-267 (au plus prudent, ne rien révéler) ; D-274, choix (b) et (f) de 1b (jamais un total d'une liste partielle
> présenté comme complet ; « N éléments que vous lisez »). **Aucun droit ne change** : aucune lecture ouverte, aucune fermée, aucun
> rôle, aucune ligne du catalogue. Les trois points sont techniques. Ce qui touche une règle est une question à la coordination
> (Q-2-1 à Q-2-5), jamais tranché en douce. *(Orchestrateur, moment A, D-274.)*

- **Niveau 3 (N3) : Fable 5.2** (à défaut Opus 5.5 à effort élevé, signalé). Raison : l'aide décide des gardes de fuites (« voir tout
  ce que cela reprend », totaux gardés d'un point, filtres du portefeuille et des comparaisons) ; un écart de parité ouvrirait une
  lecture. Branche `claude/equipe-droits-2`, partie de `2d01b528a` ou plus récente (branche `claude/orch-sauvegarde`, qui contient 1b et sa relance 1
  intégrées). **UC** : UC-08, UC-18, UC-21 ; UC-20 en raccord (jalons, clôture, références). Aucun UC n'est clos. *(Orchestrateur, moment A, D-274.)*
- **Préalables** : 1b et sa relance 1 intégrées [V, tête `2d01b528a`] ; BAO-4 étape 3 intégrée [V, consigne de l'étape 5] ; BAO-8 4d
  et sa relance 1 intégrées [V : `readOverrunHistory`, `src/core/finance/budget-overruns.ts` l. 402, dans la tête ; session commune
  budget du 2026-12-01 close sans changement de produit] ; passage PIL nommé : CH-294 (a) ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Ordre avec les sessions en cours** (Q-2-4, décidé) : 3b (CH-292) touche `access/service.ts` l. 236-242 et 1252 ; l'étape 2,
  d'autres lignes (point 1 à 5) : les deux vont en parallèle, la seconde intégrée relève ses lignes par le nom des fonctions.
  Étape 5 (CH-291) : guide 06 l. 624-687 et après l. 775 ; l'étape 2, l. 233-235 seulement : lignes disjointes. TB-7 : aucun fichier
  commun. **G1b-1 part après l'intégration de 3b, sur ses seules lignes ; l'étape 2 est intégrée avant G1b-2 ; jamais l'étape 2 et G1b-2 en même temps** (file de `service.ts`, conception
  `docs/conception/grille-droits-2026-11-27.md` l. 981 : 1b → étape 2 → G1b → T2a) ; G1b-2 (point 1) réemploie alors l'aide étendue.
  1b-suite (non lancée) : `service.ts` l. 177, 1557-1587, 3666-3706 et guide 07 l. 10 ; lignes disjointes ; son aide « nombres des éléments lus » réemploie `readableItemsOf`, pas une sixième copie (CH-12). L'étape 2 ne touche ni `src/core/access/**`, ni `load()`, ni `AssignmentRow`, ni les lignes de CH-288 à CH-290. *(Orchestrateur, moment A, D-274.)*
- **Constat vérifié (tête `2d01b528a`, `grep -rn "readsWholeProject\|readsEveryItem\|readsAllItems\|readsAllLiveItems\|readsEachItem\|wholeProjectReadable\|allItems\|allOfType" src`)** :
  la recette « le compte lit chaque élément du projet, un par un » est écrite **quatre fois** côté serveur :
  1. `src/backend/modules/access/service.ts`, `readsWholeProject` (l. 2381-2397) : fiche (`projects.get`), raccourci
     `readsEveryItem`, puis `itemReader` sur chaque élément vivant (lectures dérivées « invité » comprises). Appelée l. 1274
     (`FULL_VIEW_WRITES`) et l. 5588 (aperçu). Fonction de PIL (`UC20.voir-tout-pilotage`).
  2. même fichier, `readsAllItems` (l. 2399-2403) : compte `readableItemsOf` (l. 3464, permissions ordinaires seules)
     contre le nombre des éléments, supprimés compris sur demande ; sans la fiche. Appels : l. 1676, 1808, 1830, 1988, 3093, 3264.
  3. même fichier, `readsAllLiveItems` (l. 2372-2379) : alias de 2 sur les vivants. Appels : l. 2283, 2336, 2428.
  4. `src/backend/modules/reports/service.ts`, `readsEachItem` (l. 181-206) : décision à blanc `items.get` (`checkServiceWrite`)
     sur le projet, puis élément par élément. Appels : l. 178, 221, 484.
  Une cinquième, **par type** et non « tout le projet », est dans `src/backend/modules/documents/service.ts` (REGEN :
  `readsType` et `readsEach` l. 2377-2383 ; `assertReadsEveryUsedItem` l. 2508, `readsType` et `readsItem` l. 2578-2590 ; « tout »
  et `stats.*` l. 2529 et 2572-2575). L'écran a **un** prédicat d'aperçu, `wholeProjectReadable` (`src/core/finance/earned-value.ts`
  l. 575-586, décision (f) de la relance 1 de 1b), réemployé par `views/use-sort-state.ts` l. 26-41, `board-copy-run.ts` l. 251,
  `use-automations.ts` l. 62, `finance/earned-value.ts` (serveur) l. 70 et `documents/bao16-dashboard.ts` l. 41. **Ne sont pas des
  copies** (critère plus étroit, « sans condition ») : `allItems` et `allOfType` de `portfolio/reads.ts` l. 130-136,
  `imports/reads.ts` l. 116-122, `extensions/reads.ts` l. 102-104, `timesheets/reads.ts` l. 80-81, `backup/audit.ts` l. 1131-1133 ;
  `ImportService.partialAccount` (`imports/service.ts` l. 607-609) ; `partialFor` (`connectors/service.ts` l. 1819-1826) ;
  `entireReader` (`providers/contexts/project.ts` l. 47-55) ; `SOURCE_READS` (`project-copy/project-copy-run.ts` l. 236 et 279).
  Le brouillon (`b379be875`) ne nomme pas ses « cinq copies » ; la liste ci-dessus est celle de la tête [H : elle les couvre]. *(Orchestrateur, moment A, D-274.)*
- **Constat n° 15** : `src/core/finance/budget-overruns.ts` l. 381-424 lit `history.list({ entityId })` ligne par ligne ; une ligne
  lue dont le compte ne lit pas l'historique donne un refus inscrit (`access/service.ts` l. 1331, au plus un par ligne et par minute,
  `DENIAL_REPEAT_MS` l. 185). Deux appelants : l'écran (`BudgetOverrunSection.tsx` l. 64-75 et 222) et l'export du budget
  (`src/backend/modules/finance/budget-export.ts` l. 69-70). Le serveur a une décision à blanc par élément (`checkServiceWrite`) ;
  l'écran n'en a pas (l'aperçu ne connaît que l'espace ou un projet, `src/renderer/components/permissions.ts` l. 7-10). *(Orchestrateur, moment A, D-274.)*
- **Constat n° 24** : `filterPortfolioOverview` (`access/service.ts` l. 2406-2447) remet `paidOverrunKind` à `null`, avec
  `alerts: []`, pour un lecteur partiel (l. 2444, CH-171). Or le module calcule déjà la ligne sur les **seuls éléments lus**
  (`seenItems`, `src/backend/modules/portfolio/service.ts` l. 383-399 ; `budgetIndicator`, `src/core/portfolio/indicators.ts`
  l. 311-367, sorte l. 365). Coût écrit par BAO-8 (fiche BAO-8 l. 1084-1090) : « un lecteur partiel ne voit pas la marque, même pour
  ses lignes ». Ses montants (prévu, commandé, payé) et « Dépassement » sont ceux de ses lignes, sans mention [V : essai
  `bao8-portefeuille-marque.test.ts` l. 222-223]. *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point, dans cet ordre *(Orchestrateur, moment A, D-274.)*

1. **Matrice de parité, d'abord** (aucun code changé). `tests/integration/equipe-droits-2-parite.test.ts` fige la réponse
   d'aujourd'hui de chaque copie (1 à 4 du constat), pour chaque compte des essais et chaque projet, vivants et supprimés compris.
   Elle reste verte à chaque commit suivant. **Règle** : aucune réponse ne passe de « non » à « oui » ; une réponse qui passe de
   « oui » à « non » est une demande à la coordination avant d'être gardée. Un écart entre les copies (dérivées « invité », copie
   partielle, élément illisible) est écrit au journal, ligne par ligne. *(Orchestrateur, moment A, D-274.)*
2. **n° 14 — une seule aide dans `access`**. `readsWholeProject` (l. 2381-2397) prend des options `{ withDeleted?: boolean;
   card?: boolean }` ; par défaut, vivants et fiche exigée (réponse d'aujourd'hui de PIL, l. 1274 et 5588 inchangées). Raccourci
   gardé : `readsEveryItem` (l. 2790-2795). `readsAllItems` et `readsAllLiveItems` sont **retirées** ; leurs neuf appels appellent
   l'aide avec `card: false` (`withDeleted: true` aux l. 1676, 1808, 1830, 1988, 3093, 3264). Une seule lecture des éléments : la
   lecture SQL de `readableItemsOf` (charge) ou `itemReader`, jamais au choix : les neuf appels gardent la lecture ordinaire (`readableItemsOf`), `readsWholeProject` garde `itemReader` ; Uma le prouve (aujourd'hui : oui pour 1, non pour 2 et 3) ;
   une option explicite de l'aide garde à chaque appel sa réponse d'aujourd'hui (une recette, une option ; jamais deux corps).
   Commentaire de l'aide : « fonction unique de la recette « lit chaque élément » (PIL-V, D-PIL-2 ; EQUIPE-DROITS étape 2) ». *(Orchestrateur, moment A, D-274.)*
3. **n° 14 — l'aide atteinte par les autres modules, sans port de plus** (Q-2-1, accordé). `ServiceWriteTarget`
   (`src/backend/modules/types.ts` l. 699-717) reçoit un champ facultatif `everyItem?: 'live' | 'withDeleted'` (une ligne de
   commentaire). `authorizeServiceWrite` (`access/service.ts` l. 884-913), avant la branche de lecture (l. 896) : si `everyItem` est
   posé, la réponse est l'aide (`card: false`), sans trace ; seulement pour `method: 'items.get'` avec un `projectId` ; sinon refus
   (cas de programmation). Mode individuel : oui (l. 885, inchangée). Puis `reports/service.ts` : le corps de `readsEachItem`
   (l. 181-206) devient un seul appel `checkServiceWrite` avec `everyItem` ; ses trois appels (l. 178, 221, 484) ne changent pas.
   Le rejeu reçu (`receivedReplayCovers`, l. 899) reste décidé avant la branche ; réponse d'aujourd'hui gardée. Les essais de BAO-7 et de COORD-FUITES-D268 sur les totaux gardés et la portée d'un point restent verts **sans modification**. *(Orchestrateur, moment A, D-274.)*
4. **n° 14 — ce qui reste hors de l'étape, écrit au journal** (tableau : fichier, lignes, recette, suite) : la recette par type de
   REGEN (`documents/service.ts`, constat) va à la tranche `uc08-REGEN-P` (registre : « branchement de REGEN à son tour »), à
   inscrire au tableau « Étapes suivantes » ; les critères « sans condition » restent tels quels (les remplacer par « chaque
   élément » élargirait des lectures : règle, jamais ici) ; `wholeProjectReadable` reste le prédicat unique des écrans (son fichier
   propre : étape « 1b-suite », 1b-R1-D2). *(Orchestrateur, moment A, D-274.)*
5. **n° 15 — l'export du budget ne fait plus de refus**. `src/backend/modules/finance/budget-export.ts` l. 69-70 : avant chaque
   `history.list`, décision à blanc `checkServiceWrite({ method: 'history.list', target: { projectId, typeKey, objectId, subject } })`,
   sans trace, sur la ligne lue (même forme que `reports/service.ts` l. 68 et 155-160 ; cible lue comme l. 195-198). Refusée :
   aucun appel, la ligne vaut `null` (« Historique de cette ligne non lu par votre compte. », comme aujourd'hui). Accordée : appel
   comme aujourd'hui, le filtre de l'historique décide les événements. `src/core/finance/budget-overruns.ts` ne change pas.
   **Parité exigée** : pour chaque ligne de la matrice, décision à blanc accordée si et seulement si l'appel réel rend une liste
   (essai). Un écart : arrêt, demande. Décision par `ctx.session.checkServiceWrite` ; `call-context.ts` non touché. **L'écran ne change pas dans cette étape** (Q-2-2) : la limite reste écrite. *(Orchestrateur, moment A, D-274.)*
6. **n° 24 — la marque d'un lecteur partiel, dite partielle** (Q-2-3, accordé avec la limite de la relecture B3 ; signalé au propriétaire) :
   - `filterPortfolioOverview` l. 2444 : `alerts: []` gardé ; `paidOverrunKind` **gardé** (calculé sur les seules lignes lues) ;
     `partialRead: true` posé. Lecteur de tout le projet : ligne inchangée, champ absent.
   - Contrat `src/core/contracts/api/portfolio.ts` l. 84-102 : champ additif `partialRead?: true` ; commentaire de `paidOverrunKind`
     (l. 94-100) recalé. Ligne au journal § 8 de `docs/CONTRACTS.md` par la coordination.
   - Écran `src/renderer/features/portfolio/IndicatorsPanel.tsx` l. 248-268 : si `b.partialRead`, une ligne « Lignes que vous
     lisez » sous les montants (`muted small`) et « (lignes que vous lisez) » dans le libellé lu (l. 255) ; marque inchangée sinon.
   - Export `src/core/documents/portfolio-print.ts` l. 60 : « <marque> (lignes lues) » ou « — (lignes lues) » si `partialRead`.
   - Rien d'une ligne non lue : le lecteur partiel reçoit la même réponse quel que soit l'état d'une ligne qu'il ne lit pas.
   Si Q-2-3 n'est pas accordée : point non fait, limite gardée, rien d'autre. *(Orchestrateur, moment A, D-274.)*
7. **1c-D2 (rappel)** : subordonné désactivé, son N+1 continue de lire (règle de P1b). Rien à construire ; l'essai
   `tests/unit/partage-projet.test.ts` l. 234 est rejoué, inchangé et vert ; le dire au journal. *(Orchestrateur, moment A, D-274.)*
8. **Guides** : `docs/guide/06-risques-budget.md` l. 233-235 : l'export ne fait aucun refus ; l'écran, au plus un par ligne et par
   minute (inchangé). `docs/guide/07-portefeuille.md` l. 28-31 et l. 62-63 (si le point 6 est fait) : la marque d'un lecteur partiel,
   avec « lignes que vous lisez ». Une phrase chacun. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) *(Orchestrateur, moment A, D-274.)* :
- `src/backend/modules/access/service.ts` : l. 884-913 (branche `everyItem`), l. 2372-2403 (l'aide), les neuf appels du point 2,
  l. 2444 (point 6) — passage CH-294 (a). Rien d'autre dans ce fichier : jamais l. 236-242, 1252 (3b), ni les lignes de G1b.
- `src/backend/modules/types.ts` l. 699-717 — CH-294 (b).
- `src/backend/modules/reports/service.ts` l. 181-206 — CH-294 (c).
- `src/backend/modules/finance/budget-export.ts` l. 28 (import) et l. 69-70 — CH-294 (d).
- Point 6 seulement : `src/core/contracts/api/portfolio.ts` l. 84-102, `IndicatorsPanel.tsx` l. 248-268, `portfolio-print.ts` l. 60,
  attentes changées volontairement (ancienne et nouvelle au journal) : `tests/integration/bao8-portefeuille-marque.test.ts` l. 8,
  212-224, 228-247 (`paidOverrunKind: null` et `partialRead`), 278-290, 337-370 ; `tests/integration/coord-d268-relance3-portefeuille.test.ts`
  l. 195 (`partialRead: true` ajouté) — CH-294 (e).
- `tests/integration/equipe-droits-1b-charge.test.ts` l. 99-127 (attente l. 127 recalée : au plus un appel de l'aide par projet ; l'espion suit `readsWholeProject` ; `portfolio.dependencies` appelait `readsAllItems` (l. 3093). Ancienne et nouvelle attente au journal ; la décision (e) de 1b ne change pas).
- Guides : CH-294 (f). Essais nouveaux : `tests/integration/equipe-droits-2-*.test.ts`, `tests/unit-web/equipe-droits-2-*.test.ts` ;
  cette fiche (journal).
- **Jamais** : `src/core/access/**`, `catalog.ts`, `documents/service.ts`, `src/core/finance/**`, `BudgetOverrunSection.tsx`,
  `src/core/contracts/api/access.ts`, les `*/reads.ts`, `.github/`. Toute autre ligne rouge : demande à la coordination. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)*
- Comptes : Marc (propriétaire de Travaux et d'Alpha) ; Léa (Modification sur les deux, lit tout) ; Wil (« Lister les objets » sur
  l'espace, ne lit que les actions de Travaux) ; Pia (« @moi » sur Travaux) ; Tia (une lecture par type, qui couvre chaque type de la
  méthode de Travaux, sans portée « projet » : lit chaque élément sans le raccourci) ; Eve (un seul élément) ; Ugo (invité d'une réunion de Travaux) ; Uma (lit chaque type de Travaux sauf « réunion », invitée de sa seule réunion : lit chaque élément par la seule lecture dérivée) ; Nadia (PMO, lit tout l'espace) ; Paul (désactivé). Zoé (comme Tia, sans « Lire le projet ») : non pour `readsWholeProject`, oui pour les autres copies ; `phases.decide` refusé. Travaux a une action supprimée de Bruno que Pia ne lit pas.
- `equipe-droits-2-parite` (point 1) : chaque copie, chaque compte, vivants et supprimés : réponse d'aujourd'hui figée ; puis égale
  après chaque commit (Tia : oui partout ; Wil, Pia, Eve : non ; Pia avec supprimés : non ; Ugo : la réponse d'aujourd'hui de chaque
  copie, écart dit au journal ; Paul : non ; mode individuel : oui).
- `equipe-droits-2-chaque-element` (point 3) : `checkServiceWrite` avec `everyItem` : Léa, Tia, Nadia oui ; Wil, Pia, Eve non ;
  `withDeleted` : Pia non ; méthode autre qu'`items.get` : refus ; aucune ligne `access.denied` de plus. Rapport de Tia : portée
  « tout le projet » et totaux gardés rendus, comme aujourd'hui.
- `equipe-droits-2-export-historique` (point 5) : Alpha, lignes « Licences » et « Frais » ; Wil lit les deux lignes et l'historique
  de « Frais » seul. Export avec l'historique : **0** refus inscrit (aujourd'hui : +1) ; gestes de « Frais » dans le fichier ;
  « Licences » avec la phrase de ligne. Parité : sous Wil, appel réel de `history.list` refusé exactement pour les lignes refusées à
  blanc. Léa : fichier inchangé. Compte sans historique : aucun appel, comme aujourd'hui.
- `equipe-droits-2-portefeuille-marque` (point 6) : Pia lit « Frais », en dépassement non vu : `paidOverrunKind`
  `paid_overrun_optional`, `alerts` vides, `partialRead` vrai ; « Licences » non lue, dans quatre états (dépasse, vue, plus grande,
  sans dépassement) : réponse de Pia identique, sans « Licences » ni sa cause ; « Licences » seule en dépassement : `paidOverrunKind`
  nul ; Léa : ligne inchangée, champ absent ; aucun refus inscrit ; export : « Dépassement du commandé (lignes lues) ».
- `equipe-droits-2-marque-ecran` (unit-web) : cellule avec `partialRead` : marque et « Lignes que vous lisez » ; sans : identique à
  aujourd'hui (essai `bao8-portefeuille-marque` unit-web vert sans modification). *(Orchestrateur, moment A, D-274.)*

**Mutations** (chacune appliquée, essai relancé, fichier rendu ; chacune tuée) *(Orchestrateur, moment A, D-274.)* : (u1) l'aide ignore `withDeleted` ; (u2) fiche
non exigée par défaut (l. 1274 ; tuée par Zoé) ; (u3) `everyItem` ignoré (réponse du raccourci : Tia refusée) ; (u4) `everyItem` accepté pour une
autre méthode ; (u5) `readsAllItems` remise pour un appel (tuée par Uma : un appel passé à `itemReader` rend « oui ») ; (u6) décision à blanc retirée
de l'export (+1 refus) ; (u7) décision à blanc toujours refusée (gestes de « Frais » perdus) ; (u8) `paidOverrunKind` remis à nul ;
(u9) `partialRead` posé pour Léa ; (u10) mention absente de l'écran ; (u11) `paidOverrunKind` calculé sur toutes les lignes (la
réponse de Pia change avec « Licences »).

**Rejeu** *(Orchestrateur, moment A, D-274.)* : `equipe-droits-*`, `acces-*`, `access*`, `coord-d268-*`, `sec*`, `pil-*` et essais de `phases.decide`,
`projects.close`, `baselines.capture`, `bao-7-*` et `report*`, `bao8-*`, `bao24-*`, `bao-16-*`, `portfolio*`, `sec2a-*`,
`history*`, `links*`, `partage-projet*`, `migrations-frozen` (un vitest à la fois) ; `npm run typecheck`, `npm run lint:boundaries` ;
`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `bao8-*` et `portfolio*` (point 6 fait).
Au début : `git branch -r --no-merged HEAD` sur ces fichiers, et la procédure `docs/chantiers/controle/PROCEDURE.md`.

**Rapport final** : UC ; tableau des copies (avant, après) ; fichiers ; commandes et sorties réelles (rouges d'abord, puis vertes) ;
mutations ; écarts de la matrice ; limites (écran du budget : au plus un refus par ligne et par minute, jusqu'à la suite de Q-2-2 ;
REGEN et critères « sans condition » non touchés) ; demandes. Rien n'est « intégré » sans le moment C. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire

| N° | Fichier et lignes (tête `2d01b528a`) | Titulaire | Objet |
|---|---|---|---|
| CH-294 (a) | `src/backend/modules/access/service.ts` : l. 884-913 (`authorizeServiceWrite`, branche `everyItem`) ; l. 2372-2403 (`readsAllLiveItems`, `readsWholeProject`, `readsAllItems`) ; appels l. 1676, 1808, 1830, 1988, 2283, 2336, 2428, 3093, 3264 ; l. 2444 (`filterPortfolioOverview`, point 6) | COORD (zone IDENTITE close) ; **PIL** pour `readsWholeProject` (`UC20.voir-tout-pilotage`, registre l. 728 : passage nommé, l'étape 2 l'étend) ; CH-171 et CH-198 (BAO-8, COORD-FUITES-D268, clos) pour l. 2444 | aide unique ; branche à blanc ; marque |
| CH-294 (b) | `src/backend/modules/types.ts` l. 699-717 (`ServiceWriteTarget`, un champ facultatif et son commentaire) | COORD (contrat interne des modules ; conception § 4.2 : « G0 : rien ») | atteindre l'aide sans port de plus |
| CH-294 (c) | `src/backend/modules/reports/service.ts` l. 181-206 (corps de `readsEachItem`) | BAO-7 (précédents CH-189, CH-201, CH-206) ; annonce P-6 au journal de BAO-7 | copie retirée |
| CH-294 (d) | `src/backend/modules/finance/budget-export.ts` l. 28 (import) et l. 69-70 | BAO-8 (`BAO8.boite-a-outils`, registre l. 914) ; annonce P-6 au journal de BAO-8 | export sans refus inscrit |
| CH-294 (e), si Q-2-3 accordée | `src/core/contracts/api/portfolio.ts` l. 84-102 ; `src/renderer/features/portfolio/IndicatorsPanel.tsx` l. 248-268 ; `src/core/documents/portfolio-print.ts` l. 60 ; `tests/integration/bao8-portefeuille-marque.test.ts` l. 8, 212-224, 228-247, 278-290, 337-370 ; `tests/integration/coord-d268-relance3-portefeuille.test.ts` l. 195 | contrat : coordination (précédent CH-172), journal § 8 ; écran : F, COORD, BAO-7, BAO-8 (CH-169, CH-223 ; CH-259 de BAO-7, non lancée : autre cellule) ; export : BAO-16 (précédent CH-224) ; essais : BAO-8 et COORD-FUITES-D268 | marque d'un lecteur partiel, dite partielle |
| CH-294 (f) | `docs/guide/06-risques-budget.md` l. 233-235 ; `docs/guide/07-portefeuille.md` l. 28-31 et 62-63 | BAO-8 et BAO-4 (guide 06, fichier commun ; CH-291 (d) de l'étape 5 tient d'autres lignes : 624-687, après 775) ; BAO-8 (guide 07, précédent CH-235) | une phrase chacun |

Registre : fonction nouvelle `UC08.une-recette-chaque-element` (UC-08, UC-18, UC-21), titulaire EQUIPE-DROITS, branche
`claude/equipe-droits-2`, fichiers ci-dessus ; `claude/equipe-droits-2` ajoutée à la ligne EQUIPE-DROITS (l. 455). File de
`access/service.ts` : 1b (fait) → 3b (en cours, lignes disjointes) et **étape 2** → G1b-1 → G1b-2 → G1b-3 → T2a. Ligne nouvelle au
tableau « Étapes suivantes » : `| REGEN-P | la recette par type de REGEN branchée sur l'aide de l'étape 2 (documents/service.ts) | étape 2 intégrée |`.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

- **Q-2-1 accordé.** Champ facultatif `everyItem` de `ServiceWriteTarget` (`src/backend/modules/types.ts`), lu par
  `authorizeServiceWrite` ; ligne au journal des contrats par la coordination. Aucun port, aucune méthode, aucune trace.
- **Q-2-2 accordé.** Rien de neuf à l'écran dans l'étape 2 ; la décision par élément est renvoyée à T2a.
- **Q-2-3 accordé, avec la limite de la relecture (B3).** La marque d'un lecteur partiel est calculée sur ses seules lignes, dite
  « Lignes que vous lisez ». Limite écrite : `partialRead` révèle qu'au moins un élément vivant du projet n'est pas lu (présence seule,
  comme les comptes d'éléments). Lève un choix prudent écrit (CH-171, D-271) ; **signalé au propriétaire** avec l'exemple de Pia
  (« Frais » lue, « Licences » non lue).
- **Q-2-4 décidé.** L'étape 2 part maintenant ; G1b-1 part après l'intégration de 3b, sur ses seules lignes (`AssignmentRow`,
  `toAssignment`, `load()`, `accountReadsProject`, `updateRole`, `deleteRole`, `assign`) ; l'étape 2 est intégrée **avant** G1b-2 ;
  jamais l'étape 2 et G1b-2 en même temps.
- **Q-2-5 accordé dans la forme du bloquant B1.** Les neuf appels gardent `readableItemsOf`, `readsWholeProject` garde `itemReader` ;
  aucun alignement sur la réponse la plus large sans décision ; l'écart (Uma) est écrit au journal et rendu à la coordination.

## Étape S0 — conception des droits simples (D-275), lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections », quatre bloquants de rédaction (B1 saisie de ses heures en Lecture, B2 profils livrés d'office non tranchés, B3 la Modification supprime déjà aujourd'hui, B4 cinq sujets transverses) et onze mineurs ; toutes les corrections sont reprises ci-dessous. *(Orchestrateur, moment A, D-275.)*

> **Décisions du propriétaire (D-275, 2026-12-01, `docs/DECISIONS.md`, extraits mot pour mot, texte complet des cinq questions et réponses dans D-275 ; elles remplacent D-274 (1))** *(Orchestrateur, D-275.)*
> - « pour moi les droits c'est simple accès lecture, accès en modification, droit suppression et c'est tout la on part trop dans le
>   détail juste ces 3 droits doivent être possible sur chaque documents ou espace c'est tout pas besoin d'aller plus dans le détail »
> - « oui 3 droits et il faudra avoir la possibilité de créer des profils afin de les affecté aux comptes pour ne pas a avoir a refaire
>   chaque droit a la main pour chaque compte »
> - « la lecture on peut la mettre sur tous le projet par contre la modification ou suppréssion il faut faire par documents je penses »
>   (il ajoutait : « tu suggères quoi ? » ; à une question précédente sur un seul document : « je comprend pas la question soit plus
>   claire »)
> - À la suggestion « Lecture sur tout le projet ; Modification et Suppression rubrique par rubrique (Tâches, Risques, Budget,
>   Documents…) ; profils tout prêts à donner en un clic » : « **Oui, par rubrique (Recommandé)** » (exemple : sur Alpha, Paul lit
>   tout, modifie les tâches et les risques, ne touche pas au budget ; Marc lui donne le profil « Contributeur » en un clic).

> **Lecture de la coordination (D-275)** : Lecture sur un projet entier, ou sur tout l'espace (administrateur, PMO) ; le N+1 lit les
> projets de son équipe, comme aujourd'hui ; les droits ne créent plus de lecteur d'une partie d'un projet. Dans une rubrique, Suppression comprend Modification,
> qui comprend Lecture ; une rubrique se donne en entier ; viser reste compris dans Modification. Un profil est un réglage nommé (une
> case par rubrique) donné à un compte sur un projet ou sur tout l'espace ; le changer change les droits de tous ceux qui l'ont. Les
> rôles « sur mesure » de « Membres et rôles » sont remplacés par les profils ; propriétaire d'un projet et administrateur : inchangés.
> Réponses gardées de D-274 : (2) personne ne vise ses propres temps (D-274, non touchée par D-275) ; (15) et (16) ses propres heures se saisissent avec une
> Modification sur le projet, jamais en Lecture seule ; (17) importer exige Modification sur toutes les rubriques d'éléments ; (28) la
> liste des personnes se lit (noms seulement) dès qu'une rubrique d'éléments est en Modification. **Le propriétaire trouve qu'on est
> allé trop loin dans le détail : la conception vise le moins de cases et le moins de questions possible.** Un profil est créé par qui gère
> les accès. Une invitation à une réunion ne donne aucun droit sur le projet (question Uma close par déduction de la coordination, non
> par une réponse du propriétaire : S0 le garde au plus prudent). (24) à (26) et les choix (a) à (h) restent des protections tant qu'un
> lecteur partiel existe.

- **⚠️ Niveau 3 : Fable 5.2.** Raison : droits. **Aucun code** : un document de conception et un texte de contrat prêt à écrire.
  Branche `claude/equipe-droits-s0`, partie de la tête de `claude/orch-sauvegarde` au lancement. **UC** : UC-36, UC-08. Passage
  **CH-295**. *(Orchestrateur, moment A, D-275.)*

**Attendu** (document `docs/conception/droits-simples-2026-12-01.md`) *(Orchestrateur, moment A, D-275.)*
0. Le document s'ouvre par **une page en mots simples**, sans nom de fichier ni de méthode, que le propriétaire peut lire seul : les
   trois droits, la liste des rubriques, un profil en exemple (prénoms), ce qui change pour les comptes d'aujourd'hui.
1. **État réel à la tête**, chaque constat avec fichier et ligne : partage simple (`src/core/access/sharing.ts`, rôles Lecture,
   Modification, Propriétaire, migration `access.0003`) ; préréglages (`src/core/access/presets.ts`) et rôles libres de « Membres et
   rôles » (`src/renderer/features/access/MembersPage.tsx`, méthodes `access.*Role*`) ; natures (`ACCESS_NATURES`, `src/core/contracts/api/access.ts`
   l. 24 : lecture, écriture, administration ; appliquées dans `catalog.ts` l. 112-115 ; **aucune nature « suppression »** : les méthodes
   qui suppriment sont aujourd'hui de nature écriture) ; contrat G0 (`src/core/contracts/api/access.ts` : niveaux, lignes, `AccessAssignment.grid`, refus
   `UNSUPPORTED`) ; G1a (`src/core/access/domains.ts`, `grid.ts` ; rôle `systeme-personnalise` :
   `CUSTOM_SHARING_ROLE_ID`, `src/core/access/sharing.ts` l. 62) ; branche non intégrée
   `claude/equipe-droits-g1b-1` (lecture seule, pour réemploi) ; les **lecteurs d'une partie** d'un projet qui existent aujourd'hui et
   pourquoi (rôles libres, invitation à une réunion, N+1, autres) ; les aides de 1b, 1b-suite et de l'étape 2 (« lit chaque élément »).
2. **Le modèle**, écrit sans ambiguïté :
   a. **Rubriques** : une liste courte (viser au plus dix, avec les mots du propriétaire : Tâches, Risques, Décisions, Budget, Temps,
      Documents…), tirée des seize lignes du contrat G0 (`ACCESS_GRID_LINES`, `access.ts` l. 259-276 ; libellés et
      méthodes : `GRID_LINE_DOMAINS`, `domains.ts` l. 25) en les regroupant ; pour chacune, les types d'éléments
      rattachés et les méthodes du catalogue couvertes en Modification et en Suppression. Dire où vont les lignes sans contenu propre
      (fiche du projet, historique, importer et connecteurs, IA, enregistrements).
   b. **Suppression** : la liste complète des méthodes qui suppriment (éléments, liens, documents et versions, lignes de budget,
      pièces jointes, corbeille… ; qui supprime, archive, clôture ou rouvre **un projet entier** — aujourd'hui toute Modification :
      `projects.delete`, `projects.archive` ; proposition prudente : le propriétaire du projet et l'administrateur seulement), et les cas limites (restaurer depuis la corbeille, archiver, annuler, remplacer un fichier), chacun
      avec une proposition prudente et sa raison ; ce que voit un compte en Modification sans Suppression (bouton absent ou désactivé,
      refus dans les mots de l'étape 3b).
   c. **Hors rubriques** : ce que fait tout compte qui a au moins une rubrique en Modification sur le projet (ses propres heures et son
      reste à faire, réponses 15 et 16 : jamais avec la Lecture seule), ce que fait tout compte en Lecture (ses préférences, ses réponses
      gardées de l'assistant…), et ce qui reste à la gestion des accès (propriétaire du projet, administrateur) ; ce que Modification et
      Suppression « sur tout l'espace » ouvrent hors des projets (liste des personnes, méthodes, modèles, portefeuille, création d'un
      projet) : proposition prudente, rien de plus qu'aujourd'hui ; ce que la Lecture d'un projet n'ouvre pas (enregistrements soumis à
      accord, réponses de l'assistant d'un autre compte, taux et heures de la liste des personnes : réponse (28), noms seulement).
   d. **Profils** : contenu (nom, un choix par rubrique : rien au-delà de la Lecture, Modification ou Suppression) ; qui crée, change et
      supprime un profil ; où il se donne (un projet, plusieurs, tout l'espace) ; ce qui arrive aux comptes quand un profil change ou
      est supprimé ; profils livrés d'office : **point non tranché par le propriétaire** (il a validé « profils tout prêts à donner en un
      clic » avec l'exemple « Contributeur » ; D-274 (13) portait sur la grille). S0 décrit les deux lectures (a : seulement Lecture,
      Modification partout, Suppression partout ; b : en plus quelques profils d'exemple modifiables et supprimables, tirés des cinq
      préréglages de `presets.ts`, sans aucun nom ni règle Exempleville), en recommande une et en fait l'une des trois questions ; on ne donne jamais un profil plus large que ses propres droits.
   e. **Plusieurs postes** (synchronisation) : profils et attributions d'un poste à l'autre ; deux postes qui changent le même profil ;
      poste plus ancien. Dire ce qui demande une relecture par la synchronisation (SD).
   f. **Ce qui touche plusieurs rubriques**, chacun avec une règle prudente et sa raison (D-267 : au plus étroit) : (i) propositions et
      assistants : créer, accepter, rejeter une proposition (`proposals.*`, `providers.run`, `assistantFill.fill`) exige la Modification
      sur la rubrique de l'élément visé ; ce que devient ce que « Valider » ajoutait dans G1a (`validates` de `GRID_LINE_DOMAINS` :
      décider un jalon, prendre une référence, publier un compte rendu, accepter une proposition), rangé dans Modification comme
      aujourd'hui ou réservé ; (ii) liens (`links.create`, `links.update`, `links.delete`) entre deux rubriques ou deux projets : droit
      exigé de chaque côté, D-274 (26) gardée (il faut lire la cible) ; (iii) déplacer ou changer le type d'un élément d'une rubrique à
      une autre ; (iv) exports et fichier du projet : ce qu'un compte en Lecture exporte (tout le projet, puisqu'il le lit en entier), qui
      exporte et réimporte un projet complet, D-274 (25) gardée ou sans objet ; (v) plusieurs profils sur un même compte (un sur le
      projet, un sur tout l'espace ; partage simple et profil) : règle de cumul, le plus large par rubrique, et ce que montre l'écran.
3. **Conversion de l'existant** : rôles libres, préréglages, attributions et leurs portées, grilles (aucune à la tête : la migration `access.0005_custom_grid` n'est que sur la branche G1b-1 ; le dire et
   le vérifier) ; pour
   chacun une règle qui **ne donne jamais plus** qu'avant ; ce qui ne se convertit pas sans élargir : la liste montrée à
   l'administrateur (« à revoir »), et l'essai qui le prouvera. Cas à traiter à part, avec les deux règles possibles et une
   recommandation : les comptes en « Partage : Modification » aujourd'hui suppriment déjà (`items.delete` et `projects.delete` sont de
   nature écriture, `catalog.ts` l. 269 et 239). Soit ils deviennent « Suppression partout » (rien ne change pour eux), soit
   « Modification partout » (ils perdent la suppression, comme dans l'exemple validé en (2)). Aucune des deux n'élargit ; le choix
   revient au propriétaire : question candidate. Dire aussi ce que devient « Partage : Propriétaire » (Suppression partout, gestion des
   accès) et le N+1 (Lecture seule, inchangé).
4. **Ce que deviennent les travaux faits** : contrat G0 (champs gardés, changés ou retirés), G1a (réemploi ou retrait), branche G1b-1
   (ce qui se réemploie), protections de 1b, 1b-suite, étape 2, 3b et 5 (gardées ou sans objet, une par une), écrans
   (`MembersPage.tsx`, `RoleEditor.tsx` qui appelle `access.createRole` et `access.updateRole`, `PermissionsTable.tsx`,
   `SharingTab.tsx`), aperçu des droits (`ACCESS_NOTICES`), guides 13 (`docs/guide/13-comptes-equipe.md`) et 16
   (`16-partage-de-projet.md`) ; les essais qui figent G0 et G1a (`tests/unit/equipe-droits-g0-contrat.test.ts`,
   `equipe-droits-g1a-compilation.test.ts`, `equipe-droits-1c-n1.test.ts`) : gardés, changés ou retirés, attente par attente, jamais
   affaiblis sans le dire.
5. **Texte exact du contrat** de la première tranche (`src/core/contracts/api/access.ts` et fichiers liés), vérifié par `tsc` **et**
   `tests/unit/access.test.ts` (nombre de méthodes toujours permises, l. 193-196, au plus 95),
   `tests/unit/equipe-droits-g0-contrat.test.ts`, `equipe-droits-g1a-compilation.test.ts` et `equipe-droits-1c-n1.test.ts` sur une
   copie jetable **hors dépôt** ; jamais écrit dans `src/`.
6. **Découpage** en tranches (contrat, noyau, stockage et conversion, onglet Partage, écran des profils, retrait des rôles libres,
   retrait de la grille), avec fichiers, ordre sur `access/service.ts` et `catalog.ts`, essais, préalables, et un chiffrage en heures
   d'agent (« au moins ») ; pour chaque tranche, les essais de non-élargissement et leurs mutations (un compte en Modification sans
   Suppression ne supprime rien, par l'écran et par l'appel direct ; rubrique non donnée : refus sans fuite) ; trace au Journal de qui
   a donné, changé ou supprimé un profil.
7. **Questions au propriétaire** : seulement les règles métier nouvelles, **trois au plus**, chacune avec un exemple simple (prénoms)
   et une recommandation ; les cas rares tranchés au plus prudent (D-267) et listés à part.

**Fichiers** : `docs/conception/droits-simples-2026-12-01.md` (nouveau), cette fiche (journal, sous cette étape). Lecture de tout le
reste, branches non intégrées comprises. Jamais un fichier de `src/`, `tests/` ni `.github/`. *(Orchestrateur, moment A, D-275.)*

**Contrôle** : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`. *(Orchestrateur, moment A, D-275.)*

**Rapport final** : UC, fichiers, commandes, résultats, limites, questions proposées, cas tranchés. *(Orchestrateur, moment A, D-275.)*

**Suite** : relecture indépendante de niveau 3 de la conception ; questions posées en une fois ; contrat de la première tranche écrit par
la coordination (un seul titulaire) ; puis les tranches. *(Orchestrateur, moment A, D-275.)*

### Journal de l'étape S0

- 2026-12-01 — **étape S0, restitution de la session** (branche `claude/equipe-droits-s0`, depuis `eb198fa54`). *(Session EQUIPE-DROITS S0.)*
  - **UC** : UC-36, UC-08 (conception seule : aucun dit « vérifié »).
  - **Fichiers** : `docs/conception/droits-simples-2026-12-01.md` (nouveau), cette fiche (ce journal). Aucun fichier de `src/`,
    `tests/` ni `.github/`.
  - **Lu** [V] : contrat `access.ts`, `sharing.ts`, `presets.ts`, `domains.ts`, `grid.ts`, `catalog.ts`, `reach.ts`, migrations
    (tête : `access.0004_manager` ; `access.0005_custom_grid` seulement sur `claude/equipe-droits-g1b-1`, seize commits lus), écrans
    `features/access/`, essais G0, G1a, 1c. Catalogue compté par un essai jetable : 676 méthodes (116 d'administration, 258
    lectures, 302 écritures ; 95 toujours permises).
  - **Modèle proposé** [P] : neuf rubriques (Projet et étapes, Tâches, Risques, Décisions, Budget, Temps, Réunions, Documents,
    Autres éléments) tirées des seize lignes de G0 ; Lecture entière puis Modification et Suppression par rubrique ; la Suppression
    est une liste du noyau (aucune quatrième nature, `catalog.ts` non touché) ; un profil est un rôle qui porte un réglage
    (`AccessRole.profile`), droits calculés à la lecture de l'état ; aucune méthode nouvelle ; trois profils de base = les
    niveaux du partage ; gestes sur le projet entier réservés au propriétaire et à l'administrateur.
  - **Réemploi** [P] : le classement de G1a (`GRID_CAPABILITY_PLACES`, `gridLineOfTraits`) est gardé ; `compileGrid` n'est pas
    repris tel quel (il énumère les lectures) ; G1b-1 se réemploie par relecture (migration, droits calculés, verrou des rôles
    système, réponses 17 et 28), pas par fusion.
  - **Contrat de S1** [V] sur une copie jetable hors dépôt (`git archive` de `eb198fa54`), un vitest à la fois : `tsc` nœud et
    web 0 erreur ; `access.test.ts` 26 sur 26 ; `equipe-droits-g0-contrat` 15 sur 15 ; `equipe-droits-g1a-compilation` 36 sur 36 ;
    `equipe-droits-1c-n1` 10 sur 10 ; `integration/equipe-droits-g0-indisponible` 1 sur 1 ; `integration/access` 10 sur 10 ; essai
    jetable du contrat 5 sur 5 ; contre-épreuve : sans le refus `profile` de `access/index.ts`, `tsc` échoue. Texte exact au § 5.
  - **Contrôle** [V] : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` : « aucun chevauchement trouvé » (sortie 0).
  - **Découpage** [P] : huit tranches S1 à S8, au moins 42 heures d'agent (§ 6).
  - **Questions proposées** (trois, § 7.1) : profils d'exemple livrés ou non (recommandé : non) ; les comptes en « Modification »
    gardent-ils la suppression (recommandé : non) ; archiver demande-t-il la Suppression (recommandé : oui).
  - **Cas tranchés au plus prudent** : dix-neuf, listés au § 7.2 (Lecture sans l'historique de l'assistant ; projet entier au
    propriétaire ; restaurer = Suppression ; profils tenus par l'administrateur ; rôle d'avant qui ne lit qu'une partie jamais
    converti seul ; « Valideur » d'avant en Lecture, « à revoir » ; …).
  - **Limites** : rien de construit ; `npm run verify` non exécuté ; les listes de Suppression viennent des noms et libellés du
    catalogue, à relire service par service en S2 ; hypothèses [H] non vérifiées (dix-neuf méthodes de module, lien entre projets,
    « Annuler », poste ancien).
  - **Demandes au coordinateur** : S0-D1 relecture de la synchronisation sur le § 2.5 (colonne `profile`, fusion d'un rôle,
    poste ancien, point) ; S0-D2 passage à nommer sur le service des liens pour S5 ; S0-D3 inscrire au registre les tranches S1 à
    S8 à leur moment A ; S0-D4 dire au propriétaire les cas tranchés 1, 2 et 16, qui retirent quelque chose à des comptes
    d'aujourd'hui.

- 2026-12-01 — **étape S0, relance 1, restitution de la session** (branche `claude/equipe-droits-s0`, depuis `9808cb90e`). *(Session EQUIPE-DROITS S0, relance 1.)*
  - **Réponses du propriétaire rappelées (D-276, mot pour mot)** : (1) « Oui, quelques exemples » ; (2) « Il perd la suppression
    (Recommandé) » ; (3) « Suppression (Recommandé) ». Appliquées telles quelles ; aucune décision prise à sa place.
  - **Fusion** [V] : `git fetch origin claude/orch-sauvegarde && git merge --no-edit FETCH_HEAD` ; tête reçue `70d50a687` (la
    consigne nommait `8a214da95`, qui en est un ancêtre : vérifié par `git merge-base --is-ancestor`) ; fusion `f668a09`,
    **sans conflit** (`docs/chantiers/EQUIPE-DROITS.md` fusionné seul, les deux côtés gardés) ; aucun fichier de `src/` ne diffère
    de `eb198fa54`.
  - **UC** : UC-36, UC-08 (conception seule : aucun dit « vérifié »). **Fichiers** : `docs/conception/droits-simples-2026-12-01.md`,
    cette fiche (ce journal). Aucun fichier de `src/`, `tests/`, `.github/`, ni le registre, `DECISIONS.md`, `STATUS.md`.
  - **Un commit par groupe**, dans l'ordre : `41db774` (1), `0cb1275` (2), `8bc41ea` (3), `577c3e4` (4), `e26c9f4` (5),
    `c574d84` (6), `bd1a9f2` (7), `2b106a4` (8), puis le commit du point 9 et de ce journal.
  - **1. Réponses D-276 — fait** : § 0 (réponses, profils d'exemple, exemple de Marc et Paul gardé) ; § 7.1 (trois questions
    marquées répondues, réponse mot pour mot) ; § 3 (« Partage : Modification » devient « Modification » sans Suppression) ;
    § 2.2 (archiver = Suppression) ; § 2.4 (deux exemples, contenu marqué « lecture de la coordination, réversible », création,
    suppression, jamais recréés, rôle « Contributeur » déjà là, poste mis à jour après coup) ; § 6 (migration et essais des
    exemples, préalables de S1 et S2) ; § 7.2 cas 6 (plus étroit que la lecture de D-275) ; § 9. Contrôle [V] :
    `grep -n "question [123]"` sur la conception ne rend **aucune ligne**.
  - **2. B1 et m6 — fait**, § 2.5 : poste ancien (refus au rejeu, jamais rejoué, préalable de réalignement, essai), mot pour mot ;
    seul ajout : « (S3b depuis la coupe du § 6) » après « Préalable de S3 », pour rester juste après m9. m6 : « il n'y a pas de
    fusion… refusé sur `rev` » [V] (`service.ts` l. 5209) ; parenthèse et entrée « fusion d'un rôle » de « À relire par SD »
    retirées. Lignes citées relues [V] : `dispatcher.ts` l. 287, `sync/service.ts` l. 1385-1387 et 3120-3147.
  - **3. B2 — fait**, § 3 : proposition calculée sur tout ce que le profil donne une fois calculé ; exemple vérifié [V] dans
    `presets.ts` (l. 18-24, 46) et `catalog.ts` (`items.update` l. 263, `timesheets.set` l. 516) ; deux mutations à l'essai de S6.
  - **4. B3 — fait**, § 5.1 (commentaires de `AccessRole.profile` et d'`access.updateRole`), repris au § 5 et au § 2.4.
  - **5. B4 — fait**, § 2.1 règle 3 (règle, bouton ou répétition qui archive) ; essai et mutation ajoutés à S2 (§ 6).
  - **6. B5 et m7 — fait**, § 5.1 (champ `profiles` de `ProjectSharesView` avec son commentaire ; commentaire de
    `access.shareProject`), repris au § 5 et au § 2.4 (`access.roles` est d'administration, `catalog.ts` l. 1202 [V]).
  - **7. Mineurs — faits** : m1 § 2.3, § 3, § 7.2 cas 1 et § 0 (sept lectures, `catalog.ts` l. 714-719 et 726-734 [V]) ; m2 § 2.3
    et cas 1 (l'Observateur seul) ; m3 § 6 (préalable « relecture SD (B1 et le point ouvert du réalignement) » sur S3a et S3b)
    et § 3 (« les rôles système » retirés du temps 1) ; m4 § 2.6 (ii) ; m5 § 2.6 (v) ; m8 § 2.2 « Hors des projets », § 2.3 et
    § 7.2 cas 20 ; m9 § 6 (S3a, S3b ; passages nommés : SD sur S3b, GANTT-LIENS sur S5, BAO-4 sur S3a) ; m10 § 7.2 (une phrase
    simple par cas).
  - **8. Point ouvert — fait**, § 7.3 : réalignement d'un poste à jour sur un point plus ancien ([H], `sync/realign.ts`
    l. 923-925 relues [V] : colonnes communes seulement) ; parade proposée ; aucune version minimale trouvée (recherche par mots
    dans le code de la synchronisation, pas une preuve).
  - **9. Contrat de S1 revérifié** [V] sur une copie jetable hors dépôt (`git archive HEAD`, `node_modules` relié), un vitest à
    la fois, seul (le fichier de verrou de la consigne n'existait pas). Les diffs du § 5 du document sont **identiques** à ceux
    de la copie (comparés par un script). Sorties réelles :
    - `npx tsc -p tsconfig.node.json` : code de sortie 0 ; `npx tsc -p tsconfig.web.json` : code de sortie 0 ;
    - `tests/unit/access.test.ts` : `Tests 26 passed (26)` ; `equipe-droits-g0-contrat` : `Tests 15 passed (15)` ;
      `equipe-droits-g1a-compilation` : `Tests 36 passed (36)` ; `equipe-droits-1c-n1` : `Tests 10 passed (10)` ;
    - `tests/integration/equipe-droits-g0-indisponible.test.ts` : `Tests 1 passed (1)` ; `tests/integration/access.test.ts` :
      `Tests 10 passed (10)` ;
    - essai jetable du contrat (réécrit, B3 et B5 compris) : `Tests 5 passed (5)` ; ses types par un `tsc` dédié : 0 erreur ;
    - contre-épreuve 1 (sans le refus `profile` d'`access/index.ts`) : `index.ts(108,83): error TS2322: Type '"none" | "profile" |
      "read" | "write"' is not assignable to type '"none" | "read" | "write"'` ;
    - contre-épreuve 2 (sans la règle « `profile` exige `profileId` ») : `Tests 1 failed | 4 passed (5)` ;
    - contre-épreuve de type (`profile: 'x'` sur un rôle) : `TS2322: Type 'string' is not assignable to type 'AccessProfile'`.
  - **Contrôle** [V] : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin :
    « Verdict : aucun chevauchement trouvé » (sortie 0) les deux fois.
  - **Écarts relevés par rapport à la consigne** [V] : (a) « les noms de rôle ne sont pas uniques, `migrations.ts` l. 17 » : la
    table `access_roles` est aux l. 27-29, sans `UNIQUE` sur le nom ; mais le **service refuse** un second rôle du même nom
    (`service.ts` l. 5180 et 5210, `CONFLICT`, comparaison sans casse ni accents). (b) tête de `claude/orch-sauvegarde` :
    `70d50a687`, pas `8a214da95`. (c) `tsconfig.node.json` ne lit pas `tests/` : les types de l'essai jetable ont été contrôlés
    à part.
  - **Propositions de cette relance** [P], non décidées : exemple homonyme d'un rôle existant **non créé** (*choix de la
    coordination à confirmer*, § 2.4) ; S3 coupée en S3a (au moins 7 h) et S3b (au moins 4 h), total « au moins 43 heures » ;
    BAO-4 placé sur S3a ; faire revenir ce qui est archivé demande la même main qu'archiver ; cas 20 (m8).
  - **Hypothèses** [H] : une migration ne s'exécute qu'une fois par base (un exemple supprimé ne revient pas au redémarrage) ;
    perte de la colonne `profile` au réalignement sur un point plus ancien ; changement de type d'un élément (cas 12).
  - **Points ouverts** [O] : réalignement d'un poste à jour sur un point plus ancien (SD, avant S3) ; poste mis à jour après la
    suppression d'un exemple ailleurs (réalignement, ou marque « exemple supprimé » qui voyage) ; exemple homonyme ; les dix-neuf
    méthodes de module à cible « entité » (S2) ; lien entre projets ; « Annuler » face à la Suppression ; sort d'`access.presets`.
  - **Limites** : rien de construit ; `npm run verify` non exécuté ; B3 et B5 ne sont prouvés que par le type et le schéma (le
    service les prouvera en S3a) ; les phrases simples de m10 sont une rédaction, à relire avant d'être dites au propriétaire.
  - **Demandes au coordinateur** : **S0-D4 (reprise)** dire au propriétaire les cas tranchés qui retirent quelque chose aux
    comptes d'aujourd'hui : **1, 2, 3, 4, 10, 12, 15, 16, 17** (3, 4, 10 : perdus par Paul avec la réponse 2 ; 15 et 17 : un
    rôle d'avant non revu perd tout en S7), plus le **cas 20** ajouté par m8 (aujourd'hui tout compte archive un modèle de
    tableau) et le **cas 6** (plus étroit que la lecture de D-275) ; phrases prêtes au § 7.2. **S0-D5** confirmer ou changer le
    sort de l'exemple homonyme d'un rôle existant (§ 2.4). **S0-D6** faire trancher par SD, avant S3 : le réalignement (§ 7.3),
    le préalable de B1 (réaligner ou refuser de synchroniser) et le cas du poste mis à jour après la suppression d'un exemple.
    **S0-D7** nommer les passages : SD (S3b), GANTT-LIENS (S5), BAO-4 (S3a, à confirmer). S0-D1 à S0-D3 inchangées.


## Étapes suivantes (non lancées)

| Étape | Contenu | Préalables |
|---|---|---|
| S0 | **à lancer le 2026-12-01** (consigne ci-dessus) : conception des droits simples (D-275) | D-275 ; relecture indépendante de la consigne |
| 1b | **lancée le 2026-12-01** (consigne ci-dessus) : LST reconstruite sur la tête (n° 9 ; environ 1 600 lignes) | 1a intégrée ; G-0 relue (préalables remplis) |
| 2 | **lancée le 2026-12-01** (consigne ci-dessus) : une seule aide « lit chaque élément » (n° 14), bruit du Journal (n° 15), marque du portefeuille (n° 24) | 1b ; BAO-4 étape 3 et BAO-8 intégrées ; passage PIL nommé |
| 3b | **lancée le 2026-12-01** (consigne ci-dessus) : mots des droits et des refus | G-0 relue (rempli) |
| 5 | **lancée le 2026-12-01** (consigne ci-dessus) : avertissement au viseur sans personne liée (n° 6), historique du lien personne-compte (n° 1, réponse 27) | BAO-4 étape 3 intégrée (rempli) |
| G1a → G4b | **arrêtées (D-275)** ; G1a intégrée, rien de branché (S0 dit si elle est reprise ou retirée) ; G1b-1 non intégrée | G0 au contrat ; réponses du propriétaire |
| 3c | `ACCESS_NOTICES` (aperçu des droits) en mots, après la tranche des droits simples qui les change (D-275 ; découpage de S0) | G1b intégrée |
| cibles de module | **arrêtée (D-275)** ; à reprendre par S0 si les rubriques en ont besoin : les 19 capacités de module jamais accordées par une grille (ordre du jour, participants, pièces jointes, visa d'un document) : places au catalogue | avant G2 |
| 1b-suite | **lancée le 2026-12-01** (consigne ci-dessus) : fichier propre de l'aide « lit chaque élément » (1b-R1-D2), bouton de colonne grisé (D3), « N éléments » de la vue liste et total du résumé d'un projet (D5), source de lien non lue : réponse « introuvable » (m1) | 1b intégrée (fait) |
| REGEN-P | la recette par type de REGEN branchée sur l'aide de l'étape 2 (`documents/service.ts`) | étape 2 intégrée |
| 9 | ensemble sur le produit assemblé ; recette sur deux vrais PC par le propriétaire | étapes livrées |

## Demandes au coordinateur

- **1a-D1 — deux attentes d'essais hors de mes fichiers attribués, rouges exprès (annoncées par la fiche)** : je ne les ai pas
  modifiées (fichiers de COORD-FUITES-D268 et d'UC08). À changer par leur titulaire ou par un passage :
  - `tests/integration/acces-historique-lecture.test.ts` l. 229-244 (N-H1). Ancienne attente : Vp lit dans l'historique de
    « Travaux » le refus de Xs (motif neutre) et le sien ; « Tout » y lit au moins deux refus, tous au motif neutre. Nouvelle attente :
    Vp ne reçoit **que son propre refus** (motif neutre) — `denials.find(accountId === Xs)` est `undefined` ; « Tout » ne reçoit
    **aucun** refus d'un autre compte (`motifs.length >= 2` ne tient plus : seulement les siens s'il en a).
  - `tests/integration/coord-d268-relance5-historique.test.ts` l. 137. Ancienne attente : `'Sans connecteurs': ['item:created',
    'access_assignment:access.assigned']` (dernière activité de Bêta = l'attribution du rôle de « Bêta seul »). Nouvelle attente :
    `['item:created', 'project:created']` (sortie réelle du rejeu). Les lignes de « Marc Petit » (administrateur) et de « Bêta seul »
    (sa propre ligne) ne changent pas.
  - Mutation 3 de `coord-d268-historique-module` (fiche COORD l. 989, « retrait étendu aux autres événements du cas `default`
    (attribution du compte) ») : son témoin était l'attribution rendue à un lecteur ; le nouveau témoin est écrit dans
    `equipe-droits-1a-historique.test.ts` (la ligne du compte lui-même reste : « Tom », « Lib », « Marc » après le transfert ;
    mutation a2 tuée).
- **1a-D2 — guide** : la fiche demande d'écrire « au guide » la limite de `phases.ts`, `baselines.ts`, `project-migration.ts`
  (voir limites du journal) ; aucun fichier de guide ne m'est attribué.
- **1a-D3 — autres lecteurs de la table `events`** (non vérifiés, hors passage) : `extensions/service.ts`, `projectfile/*`,
  `backup/export.ts`, `backup/anonymize.ts`, `portfolio/service.ts` (hors port), `core/project-migration.ts`, les avis de
  changement et la réplication vers un poste lecteur. Je n'ai pas cherché s'ils rendent une ligne d'accès à un lecteur.
- **1a-D4 — ordre « validation avant décision » sur un projet qui existe sans être lu** : pendant une opération de service, un type
  inconnu de la méthode, un élément source introuvable ou un projet archivé répondent avant la décision de service
  (`VALIDATION` ou « Élément introuvable. »), alors qu'un projet inexistant rend maintenant le refus du projet fantôme. Demander la
  décision de service en premier sur un projet présent refuserait à tort un droit limité à un type ou à une règle (cible sans type
  ni valeurs) : non fait (règle « on ne fait que retirer, aucun droit ne change »). [P] à traiter avec la grille (n° 12). *(Session EQUIPE-DROITS 1a.)*

- **3a-D1 (lecture partagée du droit de créer)** : `useCreationRight` (`features/stakeholders/creation-right.tsx`, la plus générale des
  six lectures) ne peut pas être importée par `features/projects` (règle de `scripts/check-boundaries.mjs` : un module d'interface
  n'importe pas un autre, sauf `projects`). La page du projet lit donc `decisionFor('items.create', projectId)` directement dans
  `CreateItemGroup`, sans aide nouvelle. **Proposition** : déplacer `useCreationRight` dans `src/renderer/components/` (titulaire de
  `components/permissions.ts`) pour une seule lecture partagée. *(Session EQUIPE-DROITS 3a.)*
- **3a-D2 (liste des sauvegardes automatiques)** : `backup.listAutomatic` est appelée par `BackupPage` sans lecture préalable du droit
  (hors du périmètre de 3a, non touché). Pour un rôle sans ce droit, un refus serait inscrit à l'ouverture de l'écran. Non observé
  dans le parcours (Observateur : aucun refus inscrit). **Proposition** : même garde que les cartes (`useBackupAccess`), au titulaire
  SAV ou dans une étape suivante. *(Session EQUIPE-DROITS 3a.)*
- **3a-D3 (pour l'étape 3b)** : le `test.fixme` « Demande W3-5-A » (`tests/e2e/w3-5-equipe-deux-postes.spec.ts` l. 528) clique
  « + Action » sous un compte en lecture : depuis 3a, ce bouton n'est plus montré à ce compte. Le parcours sera à revoir quand 3b le
  réactivera (refus d'une création « selon l'élément », par exemple). *(Session EQUIPE-DROITS 3a.)*

Demandes de l'étape G-0 (2026-11-27) ; détail dans `docs/conception/grille-droits-2026-11-27.md`. *(Session G-0.)*

1. **[Fait par la coordination le 2026-11-27 : contrat G0 appliqué tel quel, empreintes identiques, 168 essais verts]** **Commit du contrat G0** par la coordination : texte exact au § 2.3 du document (deux différences `git apply`, trois fichiers
   nouveaux), empreintes au § 2.5 ; une ligne au journal de `docs/CONTRACTS.md`. Fichiers : `src/core/contracts/api/access.ts`,
   `src/core/access/domains.ts` (nouveau), `src/backend/modules/access/index.ts`, `tests/unit/equipe-droits-g0-contrat.test.ts`,
   `tests/integration/equipe-droits-g0-indisponible.test.ts`. **`catalog.ts`, `modules/types.ts` et `tests/unit/access.test.ts` ne
   changent pas** (§ 2.4) : aucune méthode nouvelle, plafond 95 intact.
2. **Registre** : inscrire les fonctions de la grille (une par tranche G1a, G1b, G2, T2a, T2b) et la file recalée du § 4.2 ; les
   rangs `uc08-G1c` (retirée, D-31), `uc08-G3` (réduite à un texte), `uc08-G1r-b` (reportée), `uc08-T1a` et `uc08-T1b` (selon la
   question 4) sont à retirer ou à marquer.
3. **Possible fuite à classer (D-267)**, hors de ma consigne, non corrigée : la lecture dérivée du N+1 naît de **toute**
   attribution limitée à un projet, quel que soit le rôle (`src/core/access/sharing.ts` l. 127), alors que le commentaire de la
   fonction dit « propriétaire ou accès partagé » (l. 79-82). Avec un rôle fait main limité à un type (« Carla ne voit que les
   actions d'Alpha »), son responsable lit aujourd'hui **tout** Alpha, donc plus qu'elle. Constaté par une sonde hors dépôt : `derivedReads`,
   avec Carla (responsable Sophie) et une attribution d'un rôle quelconque sur Alpha, rend la lecture d'Alpha à Sophie. Pour un accès personnalisé, le document
   tranche au plus prudent (aucune lecture dérivée, § 3.5 C8).
4. **Essai déjà rouge à la tête `15fd9b9be`**, sans rapport avec la grille : `tests/integration/w4-1-journal-genres-ecran.test.ts`
   (le libellé `document_review` est dans `src/backend/modules/backup/audit.ts`, pas dans
   `src/renderer/features/history/JournalPage.tsx`). Vu aussi rouge ici : `tests/unit-web/ui-sombre-clair-identique.test.ts`,
   cas « historique git présent » (dépôt de la session à historique partiel).
5. **Relecture de la synchronisation** à prévoir pour G1b : `src/backend/modules/access/reach.ts` change (§ 3.6) ; passage sur
   `src/core/access/index.ts` pour G1a (export de `domains.ts` et de `grid.ts`).
6. **Maquette de l'écran G2** à montrer au propriétaire avant G2 ; les quatre questions du § 5.1 à poser en une fois.

- **C-5a-1 (contrat, texte seulement)** — `src/core/contracts/api/people.ts` (commentaire de `people.setAccount`) ne dit pas encore le refus du lien
  à soi : proposer au responsable du contrat une ligne « En équipe, relier une personne au compte de l'appelant est refusé (`FORBIDDEN`, D-274
  réponse 10) ; délier reste permis. » Aucun schéma ne change. *(EQUIPE-DROITS, étape 5a.)*
- **C-5a-2 (essai d'un autre chantier)** — `tests/e2e/bao4-visa-equipe.spec.ts` (fichier de BAO-4, hors de la liste de la section) reliait Paul
  à son propre compte (l. 108) : sans changement il aurait échoué ; changé comme `bao4-visa.test.ts` (l'administrateur relie, main rendue à
  Paul). À faire connaître au titulaire BAO-4. Même cas, hors des lignes listées : `tests/integration/res-pers-relance1.test.ts` l. 151 (voir
  le journal). *(EQUIPE-DROITS, étape 5a.)*
- **C-5a-3 (registre)** — le contrôle statique signale `FICHIER_HORS_ATTRIBUTION` pour UC36.lien-personne-pas-soi
  (`src/backend/modules/people/**` absent des fichiers attribués à EQUIPE-DROITS ; passage CH-269) : à inscrire si le passage doit y figurer.
  *(EQUIPE-DROITS, étape 5a.)*
- **C-5b-1 (contrat, texte seulement)** — `src/core/contracts/api/people.ts` (commentaire de `people.merge`, l. 95-100) ne dit pas le refus de
  5b : proposer au responsable du contrat la ligne « En équipe, une fusion dont la personne gardée est, ou deviendrait, celle du compte
  appelant est refusée (`FORBIDDEN`, D-274, Q-5a-1) ; un autre chef de projet ou l'administrateur la fait. » Aucun schéma ne change.
  *(EQUIPE-DROITS, étape 5b.)*
- **C-5b-2 (textes de BAO-4, hors de mes lignes)** — la phrase fixe de la fenêtre `mergeTimesText` (`people-messages.ts` l. 49-50 : « … et, en
  équipe, si « X » est la personne de votre propre compte : ils y resteront comptés sans nom … ») et l'en-tête de
  `tests/integration/bao4-fusion.test.ts` (l. 1-5) décrivent encore la garde `ownPerson` comme un cas courant ; en équipe ce cas est désormais
  refusé avant. Non changés : la phrase est vérifiée mot pour mot par `tests/unit-web/bao4-fusion-texte.test.ts` l. 9 et
  `tests/e2e/bao4-fusion.spec.ts` l. 82 (fichiers de BAO-4, hors CH-272). **Proposition** au titulaire BAO-4 : retirer la clause « en équipe,
  si … votre propre compte » de la phrase et de ses deux essais. *(EQUIPE-DROITS, étape 5b.)*
- **C-5b-3 (fiche, ajouts de la coordination)** — la correction 13 de la relecture (une ligne dans « Appliqué sans question… », et « ou le
  devient » à compléter dans D-274 de `DECISIONS.md`) est écrite comme un ajout de la coordination : non fait par la session (section tenue
  par l'orchestrateur, `DECISIONS.md` réservé). *(EQUIPE-DROITS, étape 5b.)*

- **1c-D1 (registre, CH-273 ; attente hors des lignes listées)** — `tests/unit/partage-projet.test.ts` : en plus des trois appels de
  `derivedReads` et de l'essai l. 217 (listés), **l. 246** change, par conséquence directe de la décision (sélecteurs de groupe au lieu
  de la nature « lecture ») ; détail, ancienne et nouvelle attente au journal de l'étape 1c. À ajouter aux lignes de CH-273 si la
  coordination l'accepte. *(EQUIPE-DROITS, étape 1c.)*
- **1c-D2 (étape 2, rappel de la décision de la coordination)** — subordonné désactivé : son N+1 continue de lire (règle de P1b,
  essai `partage-projet.test.ts` l. 229-232, inchangé et vert). Hors de 1c ; à porter dans la consigne de l'étape 2. *(EQUIPE-DROITS, étape 1c.)*
- **1c-D3 (intégration avec G1a)** — fusion à blanc avec G1a **non essayée** : `claude/equipe-droits-g1a` n'était pas sur le dépôt
  distant à la livraison (`git ls-remote` vide). Lignes de `sharing.ts` touchées par 1c (numéros de la tête `a851eeaa8`) : 7 (import
  gardé, deux lignes ajoutées après), 81-83 (commentaire), 97-98 (`MANAGER_READ_PERMISSIONS`), 123-124 et 127 (`derivedReads`) ; rien
  entre 9 et 78, donc rien autour de `isSharingRole` (l. 49-51). *(EQUIPE-DROITS, étape 1c.)*
- **1c-D4 (pour G1b)** — `derivedReads` juge **les permissions enregistrées du rôle** (`roles` de l'état). Le rôle
  `systeme-personnalise` n'en a aucune (conception § 3.5 C5) : un accès personnalisé n'ouvre donc aucune lecture au N+1 (C8), même avec
  tout sur Voir. Si G1b compile la grille dans `grantsFor` ou `heldPermissions` (et non dans `roles`), C8 reste vrai sans rien changer ;
  si G1b la met dans les permissions du rôle de l'état, il doit garder C8 explicitement (l'essai unitaire 1c « accès personnalisé » est
  à recaler alors avec une grille réelle). *(EQUIPE-DROITS, étape 1c.)*

- **G1a-D1 — procédure des places (à inscrire au registre et à `docs/CONTRACTS.md` par la coordination, à l'intégration de G1a)** : une
  session qui ajoute une méthode au catalogue lui donne sa place dans `GRID_CAPABILITY_PLACES` (`src/core/access/domains.ts`, une ligne ;
  « hors-grille » si elle ne sait pas), par un passage nommé comme pour `catalog.ts`, et la recopie dans l'instantané de
  `tests/unit/equipe-droits-g1a-compilation.test.ts` ; ou bien la coordination le fait au moment C. Sinon l'essai échoue en nommant la
  méthode et cette procédure. Une méthode d'administration, toujours permise ou à cible espace sans `anyScope` n'a rien à faire (hors grille
  par règle). EQUIPE-DROITS relit ces places avant G1b. *(EQUIPE-DROITS, tranche G1a.)*
- **G1a-D2 — à relire par G1b (constats de G1a, rien de changé ici)** :
  1. **`projects.get` pris pour « lit le projet »** : un accès personnalisé lit toujours la fiche du projet (G-Q4), donc ces gardes
     le croiront lecteur de tout le projet : `src/backend/modules/recordings/shares.ts` l. 230-235 (`readsProject` : masque des partages et
     titre de réunion), `src/backend/modules/sync/service.ts` l. 2449, `src/backend/modules/resources/service.ts` l. 236. Les autres appels
     relevés (`documents/service.ts` l. 2515, `*/reads.ts`, `backup/audit.ts` l. 1129, `core/projects.ts` l. 183) ne regardent que la
     fiche ; à confirmer un par un.
  2. **19 capacités nommées d'une ligne d'éléments à cible mêlée**, compilées sur les seuls types de leur ligne : elles ne sont accordées
     que si la cible se résout en un élément de cette ligne, donc **jamais** pour une entité résolue au seul projet par l'historique —
     points d'ordre du jour, participants, pièces jointes, propositions de réunion (`meetings.moveAgendaPoint`, `removeAgendaPoint`,
     `updateAgendaPoint`, `removeAttachment`, `restoreAttachmentFile`, `removeParticipant`, `updateParticipant`, `slideDeck`,
     `acceptProposal`, `rejectProposal`), circuit de visa (`docReview.changeVisa`, `close`, `giveVisa`, `inscribeVisa`, `withdraw`),
     `documents.generate` et `documents.syncExternal` sans `documentId`, `documents.reusePlan` sans `documentId`, `documents.inspectFile`
     (chemin d'un modèle). Moins de droits, jamais plus ; à rouvrir par une cible de module (`moduleEntity`, comme RJ le prévoit pour
     `meetings.rejectProposal`) au titulaire de `catalog.ts`, ou par une décision.
  3. **30 capacités de la famille E sans type** (tableau, étiquettes, boutons, règles, compteurs, exports d'une vue, du tableau, de la
     frise et du tableau de bord) : seulement par le resserrement (les dix lignes d'éléments au moins au niveau voulu).
  4. **Hors grille par prudence, à revoir avec l'écran (G2) et T2b** : `people.list` (choix d'une personne dans un champ), `sync.status`,
     `sync.profiles`, `sync.test`, `hosting.localStatus` (bandeau de la synchronisation), `connectors.m365Connect`, `m365Create`,
     `m365Test`, `m365Disconnect`, `m365Archive` (compte Microsoft 365 du poste), `survey.readForm`, `survey.writeResponseFile`,
     `methods.archivedDrafts`, `report.latestByProject`, `resources.person` (nommée par la relecture), `search.run` (accordée à tout compte
     actif par `anyAccount`, pas par la grille). *(EQUIPE-DROITS, tranche G1a.)*
  5. **Ligne `ia` sous garde (relance 1, R2)** : rien de la ligne n'est compilé tant que les dix lignes d'éléments ne sont pas au moins
     sur Voir (lectures) ou au moins sur Modifier (écritures, décision de la coordination) ; les trois capacités qui partent d'une
     transcription (`GRID_AI_RECORDING_CAPABILITIES`) demandent en plus `enregistrements` au moins sur Voir. Les lectures de l'espace de la
     ligne (`providers.catalog`, `list`, `get`, `assistantSettings.dataClasses`) sont sous la même garde. À rejouer en G1b **sur le
     service** : la garde n'est prouvée que par `decide` sur un état pur ; le refus par `readsWholeProject` n'existe pas pour
     `providers.*` (constat de la relecture du moment C, que je n'ai pas relu dans le service). *(EQUIPE-DROITS, G1a relance 1.)*
  6. **`import` sur Modifier, seule** : la seule ligne qui écrit sans que le compte lise ce qu'il écrit (un import ou une connexion crée
     des éléments sur des lignes restées sur Aucun). Constat de la relecture du moment C, non changé ici, à rejouer en G1b (faut-il la
     même garde que `ia` ? ce serait une règle nouvelle : question à poser alors, pas tranchée ici). *(EQUIPE-DROITS, G1a relance 1.)*
  7. **Ses propres heures au socle (réponse 15)** : `timesheets.set` et `timesheets.setRemaining` sont compilées sur le projet pour toute
     grille. Cas rare inscrit par la coordination, à montrer avec la maquette G2 : Paul, « Actions : Voir » et en charge d'une action, en
     réestime le reste à faire par le socle (règle actuelle du Valideur, D-261). À rejouer en G1b sur le service : ses contrôles (personne
     liée au compte, élément lu, personne en charge) ne sont pas exercés par les essais de G1a. *(EQUIPE-DROITS, G1a relance 1.)*

- **1b-D1 — point « valeur acquise » (attendu 6, premier tiret) laissé, et risque à connaître avant d'intégrer 1b** : la tête de
  `claude/orch-sauvegarde` (`591c07cdb`, fusionnée dans ma branche) contient la relance 2 de BAO-24 mais renvoie ce point après la
  **relance 3**, non intégrée. Je n'ai donc pas touché `src/core/finance/earned-value.ts` ni écrit l'essai
  `equipe-droits-1b-valeur-acquise`. **Effet de 1b seule** [lu dans le code, non rejoué] : `wholeProjectReadable` (l. 558-562 après
  fusion) ne lit que la décision d'`items.list` ; Wil (liste tout, ne lit que les actions) passe la garde, et comme `items.list` ne lui
  rend plus que les actions, sa valeur acquise serait calculée sur les seules actions **sans être dite partielle** (avant 1b : calculée
  sur tout, donc avec des éléments qu'il ne lit pas). C'est le cas que la décision 2 interdit. Proposition, au plus prudent : n'intégrer
  1b qu'avec ce point (une ligne : exiger aussi une décision entière `always` ou `granted` sur `items.get` ; mutation w1 ; essai Wil :
  « lecture partielle »), ou me rendre la main dès la relance 3 intégrée. *(EQUIPE-DROITS, étape 1b.)*
- **1b-D2 — deux fichiers d'essais du chantier actif SEC rouges exprès, non modifiés** (effet de la décision 3 : la constante
  `REPLACEMENT_END_LABEL` est aussi lue par la dernière activité du portefeuille, `src/backend/modules/portfolio/service.ts` l. 532) :
  - `tests/integration/sec-portfolio-activite.test.ts` l. 158, 251 et 291 (4 essais rouges) ;
  - `tests/integration/sec-lectures-copie-illisible.test.ts` l. 95 (1 essai rouge).
  Ancienne attente : le résumé finit par « (hors de la copie détenue) ». Nouvelle attente : « (non consultable ici) ». Vérifié : avec ce
  seul remplacement dans les quatre lignes, les deux fichiers passent (17 sur 17) ; remplacement retiré ensuite (`git checkout`).
  *(EQUIPE-DROITS, étape 1b.)*
- **1b-D3 — la décision 3 touche cinq affichages, pas trois** (écart à la consigne, constat de début) : la constante est lue par
  `shared.tsx` l. 66, `dependencies.ts` l. 72 (texte d'un conflit), `dependency-graph.ts` l. 28 (export `.vsdx`), **et aussi** par
  `src/renderer/features/projects/history-text.ts` l. 138 et 153 (historique d'un projet : lien dont la cible est absente de la copie) et
  par `portfolio/service.ts` l. 532 (dernière activité du portefeuille). Ces deux affichages disent donc maintenant « non consultable
  ici » (vrai aussi sur une copie). Mais `history-text.ts` l. 241 garde le texte en dur « hors de la copie détenue » : **deux mentions
  pour la même chose dans l'historique**. Je n'ai touché ni `history-text.ts` ni `portfolio/service.ts`. Proposition : aligner la l. 241
  sur la constante (une ligne, plus son essai s'il existe) ; sinon, dire que les deux mentions sont voulues. *(EQUIPE-DROITS, étape 1b.)*
- **1b-D4 — une règle affichée dit encore l'ancien texte** : `DEPENDENCY_RULES`, dernière ligne (`src/core/portfolio/dependencies.ts`
  l. 146, hors de mon passage qui ne couvre que la constante et son commentaire) : « Un élément amont hors de la copie détenue est
  montré par la charge servie par le lien — référence, titre, état — jamais son projet ; il n'est pas ouvrable et les conflits sont
  calculés sur cette charge seule. » Elle ne dit rien de l'élément non lu d'un autre projet, ni de l'aval. Texte proposé : « Un élément
  non consultable ici (absent de la copie détenue, ou élément d'un autre projet que votre compte ne lit pas) est montré par sa
  référence, son titre et son état — jamais son projet ; il n'est pas ouvrable et les conflits sont calculés sur ces seules données. »
  *(EQUIPE-DROITS, étape 1b.)*
- **1b-D5 — tableau de bord exporté (BAO-16) : nombres des éléments lus présentés sous le titre du projet** (attendu 6, troisième
  tiret ; fichier non changé). Constat [V, essai `equipe-droits-1b-consommateurs`] : pour Wil, le fichier ne contient aucun élément
  non lu (ni « DEC-SECRETE » ni « CHG-SECRET »), mais il écrit « Décisions attendues (0) » et un tableau « Avancement » fait des seules
  actions, sous « Tableau de bord — Travaux », sans mention. Avant 1b, il y écrivait les éléments non lus eux-mêmes (fuite). Texte
  proposé, quand le compte ne lit pas chaque élément vivant du projet : « Tableau de bord établi sur les éléments que votre compte lit
  (lecture partielle du projet). » sous le titre ; ou refus de l'export comme pour la valeur acquise. À confier à BAO-16.
  *(EQUIPE-DROITS, étape 1b.)*
- **1b-D6 — écrans qui disent un nombre ou copient sur une liste devenue partielle (aucune correction d'écran faite)** [lu dans le
  code, non rejoué à l'écran ; ne concerne qu'un compte qui a la liste entière sans lire chaque élément, comme Wil] :
  1. `ProjectPage.tsx` l. 300 : « N éléments » en en-tête du projet, et `ProjectTrashPanel.tsx` l. 127 (« Rien n'est effacé : N
     éléments ») : nombre des éléments lus, sans mention ;
  2. `analyses/data.ts` l. 37-40 (`readsAllItems`) : tient `items.list` accordé pour « lit tous les éléments » ; le Pareto ne marque
     donc plus son comptage comme partiel pour Wil ;
  3. `board-copy-run.ts` l. 249 (copie d'un tableau, enregistrement comme modèle) : aucune garde sur `items.get` (garde de l'écran
     `KanbanView.tsx` l. 335 sur les droits du tableau seulement) ; Wil copierait les seules cartes qu'il lit sous un message « tableau
     lu en entier » (avant 1b : il recopiait des cartes qu'il ne lit pas) ;
  4. `ItemEditor.tsx` l. 292 : avertissement « N éléments en dépendent » — limite n5 écrite ci-dessous (dépendants non lus du même
     projet non comptés) ;
  5. `use-sort-state.ts` l. 89 (tri d'une colonne) et `automation-run.ts` l. 166 (bouton « colonne », règles) : agissent sur les
     seules cartes lues ; effet sur le rang des cartes non lues non déterminé.
  La copie d'un projet (`project-copy-run.ts` l. 300-302) est protégée : `readsAll` (l. 279) exige `items.get` entier. Proposition :
  une même garde « lit chaque élément » (l'aperçu des droits : `items.list` **et** `items.get` entiers) pour 1 à 3, à confier aux
  titulaires des écrans. *(EQUIPE-DROITS, étape 1b.)*
- **1b-Q1 — question à la coordination : que vaut encore la clause (b) « projet lu » ?** Avec la décision 1, (b) demande la lecture de
  chaque élément **vivant** ; or chaque élément vivant lu est déjà en clair par la clause (a). (b) ne change donc plus rien pour un
  élément vivant ; son seul effet restant : une extrémité **supprimée** du projet, que le compte ne lirait pas (règle « @moi » qui ne
  le nomme pas), est rendue en clair à qui lit tous les éléments vivants. Exemple : Pia lit toutes les actions vivantes de « Travaux »
  (toutes la nomment) ; une action supprimée de Bruno, dont dépend encore un élément, lui apparaît en clair avec son type et ses dates.
  Construit comme écrit (décision 1, `readsWholeProject`). Proposition au plus prudent : retirer (b) (les clauses (a) et (c) suffisent),
  ou y compter les éléments supprimés. *(EQUIPE-DROITS, étape 1b.)*
- **1b-R1-D1 — un essai de BAO-24 rougit exprès, non modifié** (point 3 de la relance 1 ; la consigne dit à la fois « exige aussi une
  décision entière sur `items.get` » et « essais `bao24-*` : relancés, jamais modifiés ») : `tests/unit/bao24-contrat.test.ts` l. 16-25
  (1 essai rouge, « mode individuel : oui ; en équipe : seulement une décision entière »). Son aperçu d'essai ne porte que `items.list`
  (`mine('always')`, `mine('granted')`, l. 20-21) et attend « oui » ; la règle nouvelle répond « non » sans décision entière sur
  `items.get`. Ancienne attente : `items.list` entier suffit. Nouvelle attente proposée : l'aide `mine` de la l. 16 porte aussi
  `{ method: 'items.get', decision }` (même décision), les six attentes restent telles quelles. Vérifié [V] : avec ce seul changement
  de la l. 16, le fichier passe (9 sur 9) ; changement retiré ensuite (`git checkout`). Les trois autres fichiers `bao24-*`
  (intégration, écran, unité) passent sans changement. À confier à BAO-24 ou à faire à l'intégration (annonce P-6).
  *(EQUIPE-DROITS, étape 1b, relance 1.)*
- **1b-R1-D2 — l'aide commune des écrans est rangée dans `views/use-sort-state.ts`, faute d'un fichier attribué** (point 5, décision
  (f)). `readsEachItem` et `useReadsEachItem` (aperçu des droits sans trace, prédicat `wholeProjectReadable`) devaient être atteignables
  par `features/projects` **et** par `features/analyses` : la règle des frontières n'autorise que l'import de `projects` par un autre
  module d'écran, et aucun fichier nouveau ne m'est attribué. Proposition : un fichier propre, `src/renderer/features/projects/
  reads-each-item.ts` (ou `components/permissions.ts`), à attribuer ; le déplacement est mécanique (six imports).
  *(EQUIPE-DROITS, étape 1b, relance 1.)*
- **1b-R1-D3 — boutons de colonne : `views/use-automations.ts` touché (5 lignes), et bouton non grisé** (point 5). La consigne nomme
  « `views/automation-run.ts` (l. 166) et les boutons qui les appellent » ; la ligne CH-283 du registre ne nomme que
  `automation-run.ts`. Écart dit : j'ai touché `use-automations.ts` (`readRights` rend `partial`, lu dans l'aperçu **déjà** lu, sans
  appel de plus ; `useAutomations` le passe à `readButtonContext`), parce qu'un appel ajouté dans `automation-run.ts` faisait rougir
  deux essais de T11 (`t11-execution`, `t11-balayage` : « la suite n'appelle que les méthodes du menu fermé ») — retiré. À inscrire au
  registre, ou à me faire retirer. **Non fait** : griser le bouton avant l'appui (`blockedOf`, même fichier, non modifié ici au-delà
  des 5 lignes) ; aujourd'hui le bouton de colonne d'un lecteur partiel se presse, l'aperçu et l'appui répondent la phrase
  « Votre compte ne lit pas chaque élément de ce projet : ce bouton de colonne ne s'applique pas… » et rien n'est écrit. Proposition :
  une ligne dans `blockedOf` (rendre la même phrase quand `partial` et cible « colonne »). *(EQUIPE-DROITS, étape 1b, relance 1.)*
- **1b-R1-D4 — deux essais d'autres chantiers rougissent exprès, non modifiés** (point 5, annonce P-6) :
  - `tests/integration/bao-16-tableau-de-bord.test.ts` l. 194 (1 essai, BAO-16) : ancienne attente — l'export sans section n'appelle que
    `projects.get`, `ui.getPreferences`, `items.list` ; nouvelle attente — plus `access.myPermissions` (aperçu des droits, toujours
    permis, sans trace : c'est lui qui décide la mention « lecture partielle »). Vérifié [V] : avec ce seul ajout à la liste, le
    fichier passe ; retiré ensuite. Dans cet essai, le faux serveur refuse `access.myPermissions` : la mention est alors écrite (aperçu
    illisible : partiel, au plus prudent), ce qui est juste pour le cas essayé (copie partielle).
  - `tests/unit-web/bao22-pareto-ecran.test.ts` l. 151 (1 essai, BAO-22) : ancienne attente — `items.list` accordé suffit à
    `readsAllItems` ; nouvelle attente — `items.list` **et** `items.get` accordés (`server.caps = { 'items.list': 'granted',
    'items.get': 'granted' }`). Vérifié [V] : avec ce seul changement, le fichier passe ; retiré ensuite.
  *(EQUIPE-DROITS, étape 1b, relance 1.)*
- **1b-R1-D5 — autres écrans trouvés, hors de la liste limitative de (f) (rien de changé)** [lu dans le code, non rejoué à l'écran] :
  1. `views/ListView.tsx` l. 93 : « N éléments » au-dessus de la liste (nombre des lignes rendues, sans mention) ;
  2. `ProjectMarks.tsx` l. 85 et la page « Projets » : `counts.total` du résumé d'un projet (compté par le serveur ; à relire avec
     le résumé réduit de `projects.list`) ;
  3. « Copier une colonne » (`board.copyColumn`, `KanbanCopyColumnDialog.tsx`) et « Déplacer / archiver toutes les cartes » d'une
     colonne (`board.moveAllCards`, `board.archiveColumnCards`) : gestes sur « toutes » les cartes d'une colonne, faits par le
     serveur ; non regardés ici (la décision (f) ne nomme que le tri et les boutons de colonne) ;
  4. les compteurs de colonne du Kanban (« 2 sur 5 », limites) : comptés sur les cartes lues ;
  5. `docs/guide/07-portefeuille.md` l. 10 dit encore « un élément n'est en clair que si le compte peut lire cet élément **ou son
     projet** » : faux depuis la décision 1, et plus encore depuis (e) ; guide hors de mes fichiers.
  Proposition : la même aide (`useReadsEachItem`) pour 1 ; une relecture de 2 à 4 par les titulaires ; une phrase du guide 07 à
  corriger par la coordination. *(EQUIPE-DROITS, étape 1b, relance 1.)*

- **3b-D1 — quatre lignes rouges hors de la liste de CH-292 (non changées, à accorder avant changement)** : trouvées au rejeu, rouges
  seulement par le texte (aucune décision ne change). Ancienne → nouvelle attente proposée :
  - `tests/integration/coord-d268-refus-element.test.ts` l. 163 : `expect.stringContaining('(checklist.add) sur le projet « Alpha » (type « action »)')`
    → `expect.stringContaining('« Ajouter une case à la liste d’une action » sur le projet « Alpha » (type « action »)')`.
  - même fichier l. 252 : ``toContain(`(${write}) sur le projet « Alpha »`)`` → ``toContain(`« ${ACCESS_RULES.get(write)!.label} » sur le projet « Alpha »`)``
    (ou `not.toContain(`(${write})`)` en plus, si la coordination veut garder une garde négative).
  - `tests/integration/access-recordings.test.ts` l. 181 : `toContain('providers.preview')` → `toContain('« Préparer une demande à un assistant »')`
    (texte reçu : « … n’a pas la permission « Préparer une demande à un assistant » sur le projet « Alpha » — accordée seulement sur l’objet … »).
  - `tests/integration/access-review-m2.test.ts` l. 115 (fichier non listé) : `toMatch(/^FORBIDDEN Opération refusée : le fichier source \(sourcePath\)/)`
    → `toMatch(/^FORBIDDEN Opération refusée : le fichier source dépend d’un élément/)`.
  *(EQUIPE-DROITS, étape 3b.)*
- **3b-D2 — guide 13 (point 6)** : la relance 1 de 1b n'est pas intégrée sur la tête de départ (`e146bcbbd` n'est pas ancêtre de la
  branche) ; je n'ai pas touché au guide. Phrase à écrire par la coordination à l'intégration, dans `docs/guide/13-comptes-equipe.md`,
  section « Refus et aperçu des permissions », après « Le refus est expliqué et tracé au journal : » : « Le refus dit l'opération par
  son nom en français ; le nom technique reste au Journal, pour l'administrateur. » ; et une ligne dans `docs/guide/CAPTURES_A_RELIRE.md`
  pour `images/access-02-refus.webp` (montre l'ancien texte « (items.create) »). *(EQUIPE-DROITS, étape 3b.)*
- **3b-D3 — une ligne hors des lignes accordées** : `PermissionsTable.tsx` reçoit l'import de `plural` (l. 7), nécessaire à l. 58-60 ;
  aucune autre session ne tient ce fichier. À ratifier. *(EQUIPE-DROITS, étape 3b.)*

- **C-5-1 (essai de BAO-4, hors de mes lignes — rouge sur la branche, en attente de décision)** — `tests/integration/bao4-fusion.test.ts`,
  essai 7 (l. 316-343) compare la réponse de `people.merge` dans deux espaces, après avoir masqué identifiants et dates par `shape`
  (l. 313 : clés `id`, `…Id`, `…At`). Le champ `at` de `accountLinks` (nom fixé par la consigne) n'est pas masqué : les deux dates
  diffèrent, l'essai est **rouge** (« 1 failed | 15 passed (16) »). C'est une égalité stricte sur un rendu de `people.*` que la recherche du
  début n'avait pas trouvée (elle compare deux réponses entre elles) : je ne l'ai pas changée (consigne : demander d'abord).
  **Proposition, au plus prudent** : masquer aussi la clé `at` dans `shape` (l. 313 : `/^id$|Id$|At$|^at$/`) — une ligne, l'essai garde
  tout son sens (la date d'un lien diffère d'un espace à l'autre, comme les autres dates). Éprouvée puis retirée : « 16 passed (16) ».
  Autre voie, que je ne recommande pas : renommer le champ du contrat (`changedAt`), ce qui change le nom donné par la consigne.
  *(EQUIPE-DROITS, étape 5.)*
- **C-5-2 (journal des contrats, § 8 de `docs/CONTRACTS.md` — lignes proposées, à écrire par la coordination)** *(EQUIPE-DROITS, étape 5.)*
  - `| 2026-12-01 | src/core/contracts/api/people.ts (EQUIPE-DROITS étape 5 ; UC-36 ; D-274, réponse 27 ; CH-291) | PeopleState.accountLinks?: PersonAccountLinkRecord[] (personId, accountId, byAccountId, at, linked) : historique du lien personne-compte, plus récent d'abord, 20 lignes par personne ; présent (même vide) seulement pour un compte qui tient people.setAccount, absent pour tout autre lecteur. Migration people.0003_account_links (table people_account_links, propre au poste). | Additif (champ facultatif) ; aucun schéma d'appel changé ; un lecteur qui compare strictement PeopleState reçoit un champ de plus s'il tient la liste. |`
  - `| 2026-12-01 | src/core/contracts/api/timesheets.ts (EQUIPE-DROITS étape 5 ; UC-18 ; D-274 ; CH-291) | TimesheetReviewSettings.ownPersonMissing?: true (en équipe, au viseur, en mode visa : compte lié à aucune personne) ; TimesheetReviewPeriodRow.namedLikeCaller?: true (avec ownPersonMissing : personne sans compte qui porte le nom du compte de l'appel). Avertissement seul, aucun refus. | Additif (deux champs facultatifs) ; aucun schéma d'appel changé. |`
- **C-5-3 (empreinte de la migration)** — `people.0003_account_links` : `f960e37255a70024c64ec6683a5a36eae32c71134741a33bfa781f2dd475376f`
  (relevée par `MIGRATIONS_FINGERPRINTS_OUT`, inscrite dans `tests/unit/migrations-frozen.test.ts`, une ligne) : à vérifier à l'intégration.
  *(EQUIPE-DROITS, étape 5.)*
- **C-5-4 (annonces P-6)** — à BAO-4 : lignes touchées de `timesheets/service.ts` (`counts`, `reviewSettings`, une aide `namedLike`), du
  contrat `timesheets.ts` (deux champs), de `review.ts` (deux phrases), de `ReviewView.tsx`, et la demande C-5-1 sur son essai ; à
  SAV-ANON-COURRIELS : une entrée dans `TABLES_FIGEES` et un bloc dans `INVENTAIRE` de `sav-anon-inventaire.test.ts`. *(EQUIPE-DROITS, étape 5.)*
- **C-5-5 (libellés de reprise, au titulaire de `sync/**`)** — `src/backend/modules/sync/recovery-fields.ts` l. 575-580 (`people.add`,
  `rename`, `setAccount`, `remove`, `merge`, `unmerge`) citent `people` et `people_aliases` seulement, l. 582-583 citent aussi
  `people_distinct` : aucun ne cite `people_account_links`, écrite depuis cette étape par `add`, `setAccount`, `remove` et `merge`.
  Proposition : ajouter « `people_account_links` » à ces libellés (texte seul). Non touché. *(EQUIPE-DROITS, étape 5.)*
- **C-5-6 (lignes de `PeopleList.tsx` hors de la liste de CH-291 (a), à ratifier)** — dans `PersonRow` : deux constantes (`linkText`,
  `posed`) après la ligne de `free` (l. 107 de la tête de départ), et le bloc « Historique du lien » juste **après** le bloc l. 175-183
  (avant le choix du compte), pour qu'il soit montré aussi sous « sans compte » et « compte lié qui n'est plus actif ». Aucun autre
  endroit de la fonction ne permettait de le faire sans dupliquer le calcul. De même, le type `PersonAccountLinkRecord` est ajouté au
  contrat `people.ts` juste avant `PeopleState` (le champ nommé par la consigne en a besoin). *(EQUIPE-DROITS, étape 5.)*
- **C-5-7 (essai instable d'un autre chantier, non touché)** — `tests/integration/cal-personnes-api.test.ts` l. 204 cherche une date par
  `/20[3-9]\d-\d\d|…/` dans une ligne du Journal qui porte un identifiant tiré au hasard : au rejeu, l'identifiant
  « …-2055-704f-… » a suffi à le rougir (« 1 failed ») ; relancé seul : « 10 passed (10) ». Sans lien avec cette étape. Proposition au
  titulaire (CAL) : retirer `entity_id` de la ligne avant la recherche. *(EQUIPE-DROITS, étape 5.)*
- **C-5-8 (contrôle automatique)** — `node scripts/controle/check-overlaps.mjs --chantier EQUIPE-DROITS` s'est arrêté faute de mémoire
  (« JavaScript heap out of memory », environ 8 Go, après 4 min 30) sur ce poste ; `--statique` : « Verdict : aucun chevauchement
  trouvé ». Le contrôle ciblé reste à refaire par la coordination au moment C. *(EQUIPE-DROITS, étape 5.)*

- **1b-S-D1 — trois essais d'un autre chantier déjà rouges sur la tête de départ, non modifiés** (annonce P-6) :
  `tests/unit-web/ux-lecture-limitee.test.ts` (3 rouges sur 21 : « aperçu "partie" », « aperçu "non" », « projet lu, liste des
  éléments abstenue »). Rejoué sur `6cfcf8dac`, avant tout changement de cette étape : mêmes 3 rouges. Cause lue [L] : l'essai donne
  les états de `useQuery` de `ProjectPage` dans l'ordre des appels, et la relance 1 de 1b y a ajouté une lecture (`useReadsEachItem`).
  Ancienne attente : cinq états puis l'aperçu ; nouvelle attente proposée : un état de plus pour l'aide commune, à sa place dans
  l'ordre. À corriger par son titulaire ou par un passage. *(EQUIPE-DROITS, étape 1b-suite.)*
- **1b-S-D6 — un essai d'un autre chantier rougit exprès par la décision (i), non modifié** (annonce P-6) :
  `tests/integration/acces-rattachement-reunion.test.ts` l. 313 (1 essai sur 21, « chaîne rev12 »). Lia lit le seul type « reunion »
  et tient les liens en écriture ; elle ne lit pas l'action SECRETE-S. Ancienne attente (garde de l'essai) : elle relie SECRETE-S à
  Copil par `relates_to`, lien posé. Nouvelle attente proposée : `links.create` de source SECRETE-S répond `NOT_FOUND`,
  « Élément introuvable. », aucun lien (c'est l'effet voulu de (i)) ; la garde « un autre genre reste permis » se fait depuis un
  élément que Lia lit (la réunion Copil comme source, par exemple). La première moitié de l'essai (`produced_by` : `VALIDATION`,
  genre réservé, jugé avant toute lecture) reste verte. *(EQUIPE-DROITS, étape 1b-suite.)*
- **1b-S-D7 — cinq autres essais déjà rouges sur la tête de départ, non modifiés** : rejoués sur `6cfcf8dac` avant tout changement,
  mêmes rouges [V] : `a5b-fiche-supprimee-droits` (1), `connectors-compte-partiel` (1), `coord-d268-relance5-budget` (2),
  `ui-sombre-clair-identique` (1, « historique git présent » : le dépôt de cette session est cloné sans tout l'historique). Causes
  non cherchées (hors consigne). *(EQUIPE-DROITS, étape 1b-suite.)*
- **1b-S-D2 — la phrase du tableau ne nomme pas les trois gestes de colonne** (point 7, décision (k)). La consigne garde la phrase
  du tri (`BOARD_PARTIAL_READ`, `views/use-sort-state.ts`, hors de mes lignes) : elle nomme le tri, les boutons de colonne, la copie
  du tableau et le modèle, pas « Copier la colonne », « Déplacer toutes les cartes », « Archiver toutes les cartes ». Wil voit donc
  ces trois entrées absentes sans que la phrase les cite. Proposition : ajouter « la copie d'une colonne, le déplacement et
  l'archivage de toutes ses cartes » à la phrase (un essai de la relance 1 vérifie des mots par `toContain` : il resterait vert).
  *(EQUIPE-DROITS, étape 1b-suite.)*
- **1b-S-D3 — compteurs d'un invité de réunion** (point 5, décision (j)). Le recompte emploie `readableItemsOf`, qui ne lit que les
  permissions du compte : l'élément qu'un compte lit comme **invité** (permission dérivée) est dans sa liste d'éléments mais pas dans
  ses nombres (essai : Gus, 1 élément listé, `counts` à zéro). Moins que sa liste, jamais plus : aucune fuite. Proposition, au plus
  prudent : laisser ainsi ; sinon compter par `itemReader` (hors de mes lignes de `service.ts`). *(EQUIPE-DROITS, étape 1b-suite.)*
- **1b-S-D4 — fichiers de la carte relevés au début (m6) et lignes de `KanbanView.tsx` (point 7), à inscrire à CH-293** :
  `src/renderer/features/projects/ProjectsPage.tsx` (import ; lecture de l'aide après les lectures existantes ; trois lignes de la
  carte) — titulaires lus au registre : T9-PROJETS-FAVORIS-COPIE, A5-CORBEILLE-SUITE, W4-6, W5-1, TL1 (motifs de fiches) ;
  `src/renderer/features/projects/ProjectMarks.tsx` (import, propriété facultative `readsEachOf`, trois lignes de la carte) — aucun
  titulaire trouvé par nom de fichier au registre (fichier né de T9) ; `views/KanbanView.tsx` : outre l. 89, une ligne après la
  lecture de l'aide (`columnAll`), les trois lignes du menu de colonne et trois gardes de confirmation — COORD (`UC16.multi-vues`) et
  motifs de D1A, TL3, T4, T5, T6, T7. `views/use-automations.ts` l. 20 : import de `COLUMN_BUTTON_PARTIAL` (demandé par le point 2,
  ligne non citée au passage). Guide 13 : la rubrique passe de 6 à 8 lignes (l. 243-250) ; les lignes de CH-292 (l. 353-357)
  glissent de deux, sans être touchées. *(EQUIPE-DROITS, étape 1b-suite.)*
- **1b-S-D5 — la carte d'un projet ne dit pas son total** (constat, rien de changé). La carte montre « N en cours ou à faire ·
  M terminés » : sur un tableau libre (cartes sans état), Wil et le propriétaire lisent tous deux « 0 en cours ou à faire ·
  0 terminé » ; seule la mention « (éléments que vous lisez) » les distingue. Le nombre « en retard » de la carte est lu ailleurs
  (rappels) et n'est pas touché ici. *(EQUIPE-DROITS, étape 1b-suite.)*

- **2-D1 — deux essais de BAO-8 rouges sur la branche `claude/equipe-droits-2`, hors de mes lignes (point 5)** :
  `tests/integration/bao8-espace-depassements-droits.test.ts` attend les refus inscrits que le point 5 retire de l'export. Je ne l'ai
  pas modifié (fichier de BAO-8, non nommé par CH-294). Recalage proposé, **essayé à blanc puis rendu** (15 essais verts avec ces
  quatre lignes changées, fichier remis à l'identique) :
  - essai « (iv, vi) export sans `overrunHistory` … forcé avec `overrunHistory: true` : refus tracés » (l. 300) : l. 311 et l. 318,
    ancienne attente `denials(w)` égal à `before + 2`, nouvelle `before` (compte sans historique, export forcé : aucun appel, aucun
    refus) ; titre et en-tête du fichier (l. 8-9) à redire ;
  - essai « (m1, 82) export d'abord … inscrit exactement un refus » (l. 458) : l. 465 et l. 472, ancienne attente `before + 1`,
    nouvelle `before` ; titre à redire.
  Les autres attentes de ce fichier tiennent (l'écran inscrit toujours son refus : l. 441, 451, 453). Si la coordination préfère
  garder ces refus, le commit `3778b6f68` (point 5 seul) se retire sans toucher aux autres points. *(EQUIPE-DROITS, étape 2.)*
- **2-D2 — écarts de la matrice de parité, à décider (Q-2-5)** : l'aide est unique mais garde quatre options, parce que les copies
  ne répondaient pas pareil (tableau du journal). Rien n'est aligné. Décisions demandées, chacune dans le sens « oui → non »
  seulement :
  1. lecture dérivée « invité » (Uma) : comptée par PIL et par les points d'avancement, pas par les neuf appels du filtre ;
  2. fiche illisible : lue par la règle de PIL pour un lecteur par type (Tom : oui), **erreur levée** pour un lecteur sous règle
     (Tor) ; proposition : `strict` pour tous (une fiche illisible n'est jamais lue), ce qui retire aussi l'erreur ;
  3. projet vide : les neuf appels répondent « oui » à tout compte, même nul ou désactivé (rien à révéler, mais réponse surprenante) ;
  4. ligne du portefeuille (`filterPortfolioOverview`) : son raccourci ne connaît que la portée « projet », pas la portée
     « espace » ; un lecteur de tout l'espace d'un projet qui a une fiche illisible y est traité en lecteur partiel.
  Avec 1 et 2 décidés, `derived` et `strict` disparaissent et l'aide n'a plus qu'une lecture des éléments. *(EQUIPE-DROITS, étape 2.)*
- **2-D3 — un commentaire hors de mes lignes cite une fonction retirée** : `src/backend/modules/access/service.ts`, commentaire de
  `readableItemsOf` (l. 3474 de la branche) : « (`readsAllItems` : une donnée d'historique … ) ». À redire
  « (`readsWholeProject`, `withDeleted`) » par le titulaire de ces lignes. Sans effet sur le produit. *(EQUIPE-DROITS, étape 2.)*
- **2-D4 — consigne, point « Fichiers », `equipe-droits-1b-charge` l. 127** : l'attente n'avait pas à changer. Sur la branche,
  `portfolio.dependencies` n'appelle pas l'aide pour ce parcours (0 appel, comme avant) ; l'essai est vert sans modification. À
  retirer de la liste des attentes changées de CH-294. *(EQUIPE-DROITS, étape 2.)*
- **2-D5 — le contrôle automatique des chevauchements ne finit pas dans cet environnement** :
  `node scripts/controle/check-overlaps.mjs --chantier EQUIPE-DROITS` s'arrête sur « JavaScript heap out of memory » (environ 8 Go)
  après 5 minutes, avec 510 branches distantes non intégrées. Je n'ai donc pas de verdict automatique ; contrôle ciblé à la main
  seulement (journal). Le moment C doit le refaire, ou CTRL borner la mémoire du script. *(EQUIPE-DROITS, étape 2.)*
- **2-D6 — lignes proposées pour le journal des contrats (`docs/CONTRACTS.md` § 8, écrit par la coordination)** :
  - « 2026-12-01 — `PortfolioBudget.partialRead?: true` (`src/core/contracts/api/portfolio.ts`), champ additif : montants,
    « Dépassement » et `paidOverrunKind` calculés sur les seules lignes que le compte lit ; absent pour un lecteur de tout le projet
    et pour une réponse d'avant ce champ. `paidOverrunKind` n'est plus remis à `null` pour un lecteur partiel (CH-171 levé par
    Q-2-3, D-274) ; `alerts` reste vidé. EQUIPE-DROITS étape 2, CH-294. » ;
  - contrat interne des modules (pas l'API) : « `ServiceWriteTarget.everyItem?: 'live' | 'withDeleted'`
    (`src/backend/modules/types.ts`) : décision à blanc `items.get` “le compte lit chaque élément du projet”, sans trace ; refusée
    pour toute autre méthode ou sans projet. EQUIPE-DROITS étape 2, CH-294 (Q-2-1). » *(EQUIPE-DROITS, étape 2.)*
- **2-D8 — un essai de SEC-2a rouge sur la branche, hors de mes lignes (point 6)** :
  `tests/integration/sec2a-portefeuille-totaux.test.ts` l. 198 (`expect(module).toEqual(api)`, « couche du module seule ») compare
  la réponse du module, sans le filtre d'accès, à celle de l'API. Seul écart relevé : le filtre pose maintenant
  `"partialRead": true` sur le budget de la ligne lue en partie (c'est la consigne du point 6 : le champ est posé par
  `filterPortfolioOverview`). Fichier non modifié. Nouvelle attente proposée : l'API égale le module, plus `partialRead: true` sur
  le budget des lignes lues en partie. Autre voie, à décider : que le module pose lui-même le champ (`portfolio/service.ts`, hors
  de mes fichiers). *(EQUIPE-DROITS, étape 2.)*
- **2-D9 — constat : deux essais déjà rouges sur la tête de départ `6cfcf8dac`, sans lien avec l'étape 2** :
  `tests/integration/coord-d268-relance5-budget.test.ts`, « Bq2 — lecteur partiel par objet / par règle avec `items.list` », l. 171 :
  attend que `items.list` rende « Licences » et « Matériel » à un lecteur partiel ; reçoit « Licences » seule. Rejoué dans un arbre
  de travail à `6cfcf8dac` (avant tout commit de l'étape 2) : mêmes deux échecs. Cause probable [H] : la décision de 1b (la liste ne
  rend que les éléments lus). La consigne demandait que les essais des totaux gardés restent verts « sans modification » : ces
  deux-là ne l'étaient déjà pas ; les neuf autres essais du fichier sont verts. À recaler par le titulaire. *(EQUIPE-DROITS, étape 2.)*
- **2-D7 — annonces P-6 à porter aux journaux de BAO-7 et de BAO-8** (prévues par CH-294 (c) et (d), écrites par la coordination) :
  BAO-7, corps de `readsEachItem` (`reports/service.ts`) remplacé par un appel `checkServiceWrite` avec `everyItem`, réponses
  inchangées (matrice) ; BAO-8, `finance/budget-export.ts` : décision à blanc avant `history.list`, plus aucun refus inscrit par
  l'export. *(EQUIPE-DROITS, étape 2.)*

## Questions au propriétaire

- **2-D2.1 (relecture du moment C de l'étape 2 : une invitation à une réunion compte-t-elle pour « lire tout le projet » ?) — close par D-275 (1)** : une invitation ne donne aucun droit sur le projet ; « lire tout le projet » se juge par la Lecture du projet. *(Orchestrateur, D-275.)*

Aucune ouverte : questions 1 et 2 répondues le 2026-11-27 ; 3 et 5 retirées (choix prudents appliqués) ; 4 non posée (règle stricte
gardée). *(Orchestrateur, moment A, D-274.)*

**Proposées par l'étape G-0, à poser par la coordination en une fois** (texte complet, exemples et recommandations :
`docs/conception/grille-droits-2026-11-27.md` § 5.1 ; cas tranchés au plus prudent : § 5.2). *(Session G-0.)*
- G-Q1 : « Valider » comprend-il « Modifier » ? Recommandé : oui.
- G-Q2 : faut-il « seulement ce qui le concerne » ? Recommandé : non dans cette version.
- G-Q3 : faut-il des profils tout faits (anciens « neuf modèles ») ? Recommandé : non, deux raccourcis et « copier les droits de ».
- G-Q4 : la fiche du projet est-elle toujours visible d'un accès personnalisé ? Recommandé : oui.

- **Q-5a-1 (tranchée par la coordination, D-274, par analogie avec la réponse 10 ; réversible) — fusionner un nom dans sa propre personne.** Décision : en équipe, une fusion dont la personne gardée est (ou devient) celle du compte qui fusionne est refusée (`FORBIDDEN`) ; un autre chef de projet ou l'administrateur la confirme. Passage à venir (étape 5b) sur `people/**` et les essais 8 a et 8 b de `bao4-fusion.test.ts`, avec l'accord du titulaire BAO-4. Constat d'origine : Constat vérifié (sonde jetable, retirée après usage) : Marc, Contributeur de
  Beta, dont la personne « Marc » est liée à son compte, fusionne « Claire » dans « Marc ». Ses temps et ses notes ne suivent pas (garde
  `ownPerson` de BAO-4 D4, essayée ici). Mais l'alias « Claire » fait de Marc la personne **en charge** des éléments dont le champ de ressource
  dit « Claire » : dans Beta, il reçoit « réestimer » (`canReestimate` passe de faux à vrai) et « son prévu » (`minePlanned` : 10) sur un élément
  de Claire. BAO-4 D4 (essais 8 a et 8 b de `bao4-fusion.test.ts`) a permis cette fusion sans viser ce cas. **Proposition** : appliquer la même
  règle que la réponse 10 — en équipe, une fusion dont la personne gardée est (ou devient) celle du compte qui fusionne est refusée ; un autre
  chef de projet ou l'administrateur la confirme. Rien n'est changé en attendant (cela changerait deux essais de BAO-4 hors de cette étape).
  *(EQUIPE-DROITS, étape 5a.)*

- **[Close : D-274, réponses 15 et 16, 2026-11-30 ; faite par la relance 1 de G1a]** **G1a-Q1 — saisir ses propres heures avec un accès personnalisé** (cas rare tranché au plus prudent en attendant ; la conception se
  contredit : § 3.3 table B met `timesheets.set` sur « Temps : Modifier », § 5.2 point 5 dit « toujours saisis par chacun »).
  Exemple : Marc donne à Paul, sur Alpha, « Actions : Modifier » et « Temps : Aucun ». Aujourd'hui (G1a) Paul **ne saisit pas** ses
  propres heures ; pour qu'il le fasse, Marc doit mettre « Temps » sur Modifier, ce qui donne aussi à Paul la saisie des heures des
  autres (`timesheets.setFor`), les capacités et les affectations. Choix possibles : (A, appliqué) « Temps : Modifier » ; (B) dès
  « Temps : Voir », ses propres heures et son reste à faire seulement (`timesheets.set`, `timesheets.setRemaining`). **Recommandation :
  B** — Voir montre déjà les heures de l'équipe ; saisir les siennes n'ouvre rien de plus, alors que A oblige à donner trop. Le visa
  reste interdit sur ses propres heures (D-274 (2)). *(EQUIPE-DROITS, tranche G1a.)*

## Journal

- 2026-11-27 — fiche créée par la coordination (moment A, D-274), depuis le brouillon relu au niveau 3 ; étape 0 faite. *(Orchestrateur, moment A, D-274.)*
- 2026-11-27 — **étape 1a, restitution de la session** (branche `claude/equipe-droits-1a`, depuis `15fd9b9be`). *(Session EQUIPE-DROITS 1a.)*
  - **Machine** [V] : `node_modules` (320 entrées), Electron (`node_modules/electron/dist`), `build/one`, `build/access`,
    `/usr/bin/bwrap` présents. Clone superficiel : `git fetch --deepen=2000 origin claude/orch-sauvegarde` fait, `990da057` lisible.
    `check-overlaps --statique --chantier EQUIPE-DROITS` au début : « aucun chevauchement trouvé » (sortie 0).
  - **UC** : UC-08, UC-36 (aucun dit « vérifié » : voir limites).
  - **N° 13, fait** [V] :
    - `src/core/access/history-module-rule.ts` (CH-262) : `ACCESS_LINE_ACTIONS`, `isAccessLine` (reconnu par l'action seule),
      `accessLineReaderFor` ajouté au port existant (facultatif dans le type : une règle inscrite sans lui tombe sur le repli),
      `CLOSED_ACCESS_LINE_READER` et `accessLineReaderOf` (repli fermé : aucune ligne d'accès rendue).
    - `src/backend/modules/access/service.ts` (CH-262) : `managesAccessList` (propriétaire actif du projet, ou `access.assign` sur
      l'espace ; sans trace) factorisé avec `assertSharingCaller`, dont le comportement ne change pas ; `accessLineReader`, seule
      implémentation ; garde dans `filterHistoryEvents` à côté de celle des refus neutres, avant toutes les voies ; port inscrit
      au constructeur. `history.list`, `lastKeptEvents` et `filterHistoryForAccount` en héritent.
    - `src/backend/modules/backup/audit.ts` (CH-263) : `AccountJournal.shown` relit la règle par le port avant le `switch`.
    - « Parle de lui » : `data.accountId` (attribution, retrait, refus) ; `data.from` ou `data.to` (changement de propriétaire).
      La garde ne fait que retirer : la ligne gardée passe ensuite par les règles d'avant (motif neutre d'un refus compris).
  - **N° 11, fait** [V] : `ProjectService.getForWrite` (`core/projects.ts`, fonction interne du noyau, pas une méthode d'API),
    appelée par `items.create` (`items.ts`, `context(…, true)`), `links.create` (`links.ts`) et `proposals.create`
    (`proposals.ts`) (CH-264). Projet introuvable pendant une opération de service : si le compte de l'opération ne lit pas tous
    les projets (`projects.get` décidée à blanc sur l'espace), la décision de service de l'écriture est demandée sur la cible
    « projet » — elle rend le refus du projet fantôme, déjà écrit par `authorizeServiceWrite` (non modifié) ; sinon « Projet
    introuvable. ». Projet présent, mode individuel, appel hors opération de service : rien ne change.
  - **Point 3** [V] : aucun rôle, aucun droit, aucune ligne du catalogue, aucune méthode d'API, aucune table, aucune dépendance.
  - **Essais** (`tests/integration/equipe-droits-1a-historique.test.ts`, 4 ; `equipe-droits-1a-projet-fantome.test.ts`, 3) :
    - **Rouge d'abord** (avant correction, `npx vitest run` des deux fichiers) : « 5 failed | 2 passed (7) » — Tom recevait
      `access.assigned:Marc` et `access.assigned:Lib` ; Marc, après le transfert, recevait les 11 lignes ; Lib les 11 ; port
      sans lecteur des lignes d'accès ; projet fantôme : `NOT_FOUND` « Projet introuvable. » au lieu du `FORBIDDEN` du projet non lu.
      Les deux verts d'alors sont les témoins (mode individuel, compte qui liste tout).
    - **Vert** : « Test Files 2 passed (2) ; Tests 7 passed (7) ».
    - Couvert : Tom (Lecture) ne reçoit que `access.assigned:Tom` et `access.denied:Tom` (motif neutre), par `history.list`, par
      `backup.auditQuery` et par le port de la dernière activité, et sa réponse est **exactement égale** avant et après l'accès
      donné puis retiré à Ana, le refus d'Ana et le transfert « arrêt maladie » ; Marc reçoit les 7 lignes avant le transfert ;
      après, Paul et l'administrateur les 11, Marc les 4 siennes (dont le changement de propriétaire, motif compris) ; le rôle
      libre avec `access.projectShares` ne reçoit que la sienne ; le lecteur de tout l'espace aucune ; port retiré de la case :
      plus aucune ligne d'accès au Journal, même au propriétaire.
  - **Mutations**, une à la fois sur le commit `c87844f40`, remises par `git checkout`, **toutes tuées** [V] : a1 (garde retirée) 3
    échecs ; a2 (sa propre ligne retirée) 3 ; a3 (`access.owner_changed` hors des actions visées : le motif reste) 3 ; a4 (Journal
    non filtré) 3 ; a5 (décision de service non demandée) 1 ; a6 (raccourci « lit tout » non filtré) 1 ; a7 (prédicat réduit à
    `access.projectShares`) 1 ; a8 (repli du port rendu ouvert) 1. [H] a3 est lue comme « le changement de propriétaire échappe à
    la garde » : la ligne étant retirée entière à un lecteur, le motif ne peut rester qu'ainsi.
  - **Rejeu de tous les essais vitest qui citent `access.denied`, `access.assigned`, `access.unassigned`, `access.owner_changed`**
    (ou leurs genres `access_denial`, `access_assignment` ; 96 fichiers hors e2e, sans les deux miens) : « Test Files 2 failed | 94 passed
    (96) ; Tests 2 failed | 1086 passed | 1 expected fail (1089) ». Les deux rouges sont ceux annoncés par la fiche, laissés
    rouges (demande 1a-D1) :
    1. `acces-historique-lecture.test.ts` (N-H1, l. 231) : Vp ne reçoit plus le refus de Xs (`xs` indéfini) — raison : refus
       d'un autre compte retiré à qui ne lit pas la liste des accès ;
    2. `coord-d268-relance5-historique.test.ts` (l. 135-137) : dernière activité de Bêta pour « Sans connecteurs » :
       `project:created` au lieu de `access_assignment:access.assigned` — raison : l'attribution d'un autre compte n'est plus gardée.
  - **Commandes** [V] : `npm run typecheck` sortie 0 ; `npm run lint:boundaries` « Frontières d'architecture : conformes. » ;
    `node scripts/build.mjs` sortie 0, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les 41 fichiers
    `tests/e2e/*.spec.ts` qui citent ces actions ou leurs genres (`--trace off`) : « 98 passed (8.8m) », sortie 0 ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` à la fin : « aucun chevauchement trouvé »
    (sortie 0). Non lancés : `npm run verify` entier, `ui-sombre-clair-identique` (aucun fichier d'écran touché).
  - **Limites** :
    - **Un lecteur ne voit plus par aucun écran qui est propriétaire du projet** (à dire au propriétaire). L'auteur des
      événements de création (« Marc » a créé Alpha) reste lisible : c'est le créateur, pas le propriétaire du moment.
    - L'ancien propriétaire, en Lecture après le transfert, garde la ligne du changement de propriétaire **avec son motif** (elle
      parle de lui) ; s'il n'a plus aucun accès, la règle d'avant ne la lui rendait pas.
    - Un compte qui a `access.assign` sur l'espace sans `access.projectShares` au catalogue reçoit les lignes : c'est le contrôle
      d'`assertSharingCaller`, repris tel quel.
    - Voie « copie détenue » (`copyProjectHeld`, `copyItemHeld`) : la garde est placée avant elle, mais aucun essai ne monte un
      poste en copie partielle — **non vérifié par un essai**.
    - Le rôle libre refusé par `projectShares()` : son refus n'apparaît pas dans l'historique du projet (constaté, non changé).
    - N° 11 : `phases.ts`, `baselines.ts`, `project-migration.ts` et les autres écritures de service par projet ne sont pas
      corrigés (hors passage) ; un projet présent mais non lu peut encore se distinguer par une validation (demande 1a-D4) ; un
      compte qui écrit sur tout l'espace sans lire les projets reçoit « Projet introuvable. » (n° 12, grille).
    - Pour un lien, « le même refus » est celui de la décision de service sur la cible « projet » de Bêta (`checkServiceWrite`),
      car `links.create` sur un projet non lu avec des éléments inconnus répond « Élément introuvable. » (1a-D4).
    - Aucun essai sur le produit assemblé ni sur deux vrais postes : rien n'est « terminé » ; intégration et moment C à la coordination.
  - **Décisions ouvertes** : aucune nouvelle règle métier ; demandes 1a-D1 à 1a-D4.

- 2026-11-27 — **étape 3a faite** (branche `claude/equipe-droits-3a`, depuis `15fd9b9be`). *(Session EQUIPE-DROITS 3a.)*
  - **Machine** [V] : `node_modules`, Electron (`node_modules/electron/dist`), `build/one`, `build/access` présents ; `bwrap`
    (`/usr/bin/bwrap`) présent. Clone superficiel : `git fetch --deepen=2000 origin claude/orch-sauvegarde`, puis `990da057` lisible.
  - **Contrôle des chevauchements** [V] : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à
    la fin : « aucun chevauchement trouvé » (0 bloquant ; 4 avertissements `UC_PARTAGE` déjà connus, UC-08/18/36/42).
  - **Point 1, cartes des sauvegardes (CH-265, n° 16, SAV-8)** [V] : `common.tsx` : `useBackupAccess` (même lecture sans trace que
    `useScheduleAccess`, qui l'appelle désormais ; méthodes `backup.create`, `backup.restore`, `backup.exportData` ajoutées au type) et
    `missingBackupActionsText`. `BackupPage.tsx` : « Sauvegarder », « Restaurer » et « Exporter » montrées seulement à « oui » ;
    « Restaurer cette sauvegarde… » (résultat de la vérification, extrait dans `BackupResult`) et « Restaurer… » des sauvegardes
    automatiques suivent `backup.restore` ; « Vérifier » (carte et bouton des sauvegardes automatiques) reste ; une phrase
    (`data-testid="backup-actions-reserved"`) nomme les gestes manquants, sans nom de méthode. Droit pas encore lu : ni carte ni phrase.
  - **Point 2, course des onglets de « Membres » (CH-266, n° 28)** [V] : `MembersPage.tsx` : les onglets « Comptes » (et ses projets
    sans propriétaire), « Rôles », « Attributions », « Aperçu des permissions » reçoivent le compte lu par le parent
    (`accountOfStatus`), épinglent leurs lectures (`callFor`, D-116 ; la garde du noyau refuse alors sans inscription) et ne relisent
    pas sur la notification d'un changement de compte (`adminTabRefresh` ; les autres écritures relancent toujours). Lectures
    seulement : les gestes (créer, attribuer…) ne changent pas. `MineTab` (lectures toujours permises) non touché.
  - **Point 3, bouton de création (CH-267, n° 27, première moitié)** [V] : `ProjectPage.tsx` : le bloc des l. 288-296 devient
    `<CreateItemGroup …/>`, composant ajouté en fin de fichier qui lit `decisionFor('items.create', projectId)` (pas d'aide nouvelle ;
    voir 3a-D1). « Non » : ni bouton ni menu, note « Votre compte ne peut pas créer d’élément dans ce projet. » ; « selon l'élément » :
    bouton et menu, note « Vos droits de création dépendent du type d’élément : l’enregistrement peut être refusé. » ; droit pas
    encore lu : rien. **Choix prudent écrit comme proposition** [P] : hors des l. 288-296, seuls l'import de `decisionFor` et le
    composant en fin de fichier sont ajoutés ; un composant séparé garde l'ordre des `useQuery` de la page (essai
    `ux-lecture-limitee.test.ts`, qui suit cet ordre) ; les deux notes sont un ajout de la session (signal lisible et vérifiable
    que le droit est lu, comme les notes de PIL-B).
  - **Point 4** [V] : mots des droits non touchés (aucune modification de `src/backend/**`, `src/core/**`, des contrats).
  - **Essais rouges d'abord** [V] : `tests/unit-web/equipe-droits-3a-sauvegardes.test.ts` : 4 échecs sur 5 avant le code (cartes
    montrées sans droit ; `BackupResult` absent) ; `tests/unit-web/equipe-droits-3a-course-membres.test.ts` : 4 échecs sur 4 après le
    seul export des onglets (dont « expected [ …(12) ] to deeply equal [] » : **12 refus inscrits** pendant la course simulée) ;
    `tests/e2e/equipe-droits-3a-droits-ecran.spec.ts` : échec sur le produit assemblé avant le code de la page projet (instantané :
    `button "+ Action"` et `button "Créer un autre type d’élément"` montrés à Olga, Observatrice). Puis verts.
  - **Mutations** [V] (chacune appliquée, essai relancé, fichier restauré) : b1 (carte « Sauvegarder », « Restaurer », « Exporter »,
    l. 427 « Restaurer cette sauvegarde… », l. 624 « Restaurer… », « selon l'élément » compté « oui ») : 6 tuées ; b2 (carte
    « Vérifier » cachée par `hidden`, titre retiré, bouton « Vérifier » d'une sauvegarde automatique retiré) : 3 tuées (la première a
    d'abord survécu : essai renforcé sur la balise de la carte) ; b3 (note « non » ignorée, garde `projectWritable` retirée) : 2 tuées
    en unitaire, et la première aussi par l'e2e sur un produit reconstruit ; b4 (relecture sur changement de compte, lecture non
    épinglée de « Comptes », des projets sans propriétaire, de l'aperçu, compte non passé par le parent, onglet sans compte) : 6
    tuées (« compte non passé par le parent » a d'abord survécu : garde de source ajoutée).
  - **Commandes et résultats** [V] : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture :
    conformes. » ; `npx vitest run tests/unit-web` : 413 fichiers, 4 223 essais passés ; 20 fichiers touchés (dont
    `tests/integration/d235-course-droits-chargements.test.ts`, `sec2b-ecran-import-parcours`, `ui-sombre-clair-identique`,
    `tests/unit/onglets-projet-garde`, `sav-anon-ecran-sauvegarde`, `ui-plural-unique`) : 294 passés ; après `node scripts/build.mjs`,
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : l'e2e de 3a (aucun refus inscrit au Journal pendant le parcours) ;
    sauvegardes (`a1-menu-simple`, `export-au-choix`, `opening-progress`, `resilience`, `sauvegarde-programmee`, `sav4-bandeau`,
    `team-setup`, `w3-1-parcours-sans-ia`, `w3-4-a`, `w3-4-a2`, `w3-4-c`) : 23 passés ; « Membres » (`access-code`,
    `access-consequences-reach`, `access-consequences`, `access`, `code-defaut-rattrapage`, `code-invitation`, `coord-d268-onglets`,
    `copie-partielle`, `fin-b2-comptes`, `partage-projet`, `pil-boutons-droits`) : 13 passés ; page projet (`a4-corbeille`,
    `fin-b1-archivage`, `pil-champ-personne`, `w3-5-equipe-deux-postes`, `project-form`, `meetings-invite`, `stu-bibliotheque`,
    `d2a-kanban-etiquettes-filtres`, `a5b-fiche-supprimee`, `cal-planning-comptes`) : 36 passés, 1 ignoré (`test.fixme` W3-5-A,
    préexistant, voir 3a-D3). Ni tolérance ni retentative.
  - **Limites** [H] : la course des onglets est rejouée contre un pont simulé (garde du compte attendu imitée), pas contre le noyau
    réel ni en e2e (la garde réelle est couverte par `tests/integration/d235-course-droits.test.ts`) ; les deux gestes « Restaurer »
    de la vérification et des sauvegardes automatiques ne sont prouvés qu'en unitaire (aucune sauvegarde automatique ni fenêtre de
    choix de fichier dans l'e2e) ; « Vérifier » reste montrée sans le droit : un refus éventuel est dit par le bandeau d'erreur et
    inscrit au Journal (limite voulue par la fiche) ; un écran n'est pas une protection, le noyau contrôle chaque appel ; deux vrais
    postes non essayés (REV-EQ-5). Aucun UC dit « vérifié ».

- 2026-11-27 — **étape G-0, session de conception** (branche `claude/equipe-droits-g0`, tête de départ `15fd9b9be`). *(Session G-0.)*
  - **Fait** : `docs/conception/grille-droits-2026-11-27.md` (nouveau) : recalage de la v19.3 sur la tête (§ 1) ; choix motivé
    « D-274 (1) fait foi » et texte exact du contrat G0 (§ 2) ; seize sujets et classement des 666 capacités (§ 3) ; découpage,
    files et chiffrage refait (§ 4) ; quatre questions au propriétaire et dix cas tranchés au plus prudent (§ 5). Aucun fichier
    de `src/` ni de `tests/` touché dans le dépôt.
  - **Proposition centrale** : la grille est un troisième choix du partage d'un projet (« Personnalisé »), réglé par
    `access.shareProject` étendue (`level: 'custom'`, `grid`), sous le contrôle existant « propriétaire ou administrateur » ;
    quatre niveaux dans une seule valeur par sujet ; aucune méthode nouvelle, aucune entrée au catalogue, aucun port.
  - **Commandes et résultats réels** (copie jetable hors dépôt, `git archive HEAD | tar -x`) : `npx tsc -p tsconfig.node.json` :
    exit 0 (témoin sans contrat : exit 0) ; `npx tsc -p tsconfig.web.json` : exit 0 ; `node scripts/check-boundaries.mjs` :
    conformes ; `npx vitest run` de 13 fichiers dont `tests/unit/access.test.ts` (non modifié) et les deux essais nouveaux :
    13 fichiers, 168 essais, tous verts ; huit mutations (m1 à m8), huit tuées ; `git apply --check` du patch sur la tête : exit 0 ;
    aller-retour du texte du document vers les fichiers : mêmes empreintes SHA-256.
  - **Suite complète sur la copie** (`npx vitest run`, 28 min 48 s) : 1 997 fichiers verts, **9 rouges** (21 essais), 5 sautés ;
    les mêmes 9 fichiers et 21 essais sont rouges sur une copie témoin **sans** le contrat. Rejoués dans le dépôt réel : 7 verts
    (leur échec tenait à la copie : `build/one` ignoré par git, copie sans historique) ; 2 rouges à la tête elle-même
    (demande 4). La suite complète n'a donc pas été vue verte en entier ; aucun fichier rouge ne touche aux droits.
  - **Limites** : conception et contrat non intégrés ; classement des capacités calculé par une sonde, non relu une à une (G1a) ;
    chiffrage estimé ; réception sur les postes lue dans le code, sans essai sur deux vrais postes ; e2e non lancés (aucun écran
    changé) ; branches non intégrées cherchées par leur nom seulement (seule `claude/chantier-uc08-visibilite` porte un travail
    de grille : patch G0 d'octobre, relu).
  - **Suite attendue** : relecture indépendante de niveau 3 ; commit du contrat par la coordination ; questions G-Q1 à G-Q4 ;
    puis G1a.

- 2026-11-27 — **étape 5a** (UC-36, UC-18 ; D-274, réponse 10) faite sur `claude/equipe-droits-5a`, partie de `a2e3841fa`.
  *(EQUIPE-DROITS, étape 5a.)*
  - **Machine** : `node_modules` (34 commandes dans `.bin`), Electron (`node_modules/electron/dist/electron`, « déjà prêt » au lancement
    des e2e), `build/one`, `build/access`, Bubblewrap (`/usr/bin/bwrap`) présents. Clone superficiel : `git fetch --deepen=2000 origin
    claude/orch-sauvegarde`, puis `990da057` lisible (`git cat-file -t` : `commit`).
  - **Contrôle des chevauchements** (`node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`), au début et à la fin :
    « aucun chevauchement trouvé », 0 bloquant ; à la fin, 15 points « à examiner » déjà au registre (UC partagés, fichiers hors
    attribution, dont `src/backend/modules/people/**` : C-5a-3) et l'information CH-126 sur `src/backend/modules/people/**`.
  - **Point 1 — fait** : `people.setAccount` refuse, en équipe, de relier une personne au compte courant (`this.s.actor.id`), quel que soit
    le droit (Administrateur compris). Code retenu : **`FORBIDDEN`** (c'est une règle de droit ; un seul texte, celui de la consigne, quelle
    que soit la personne — neuve, chargée, déjà liée à un autre compte — et que le compte courant soit déjà lié ou non : il ne dit rien de
    la personne ni des autres comptes). Garde après `UNKNOWN_ACCOUNT` et avant « déjà lié », la règle des noms et la confirmation ;
    `NOT_TEAM` et `restoreName` restent avant (hors équipe : rien ne change). Rien n'est écrit (transaction), aucun refus de droit inscrit
    au Journal (essayé). Délier (`accountId: null`, avec ou sans `restoreName`) reste permis. Relier à nouveau sa propre personne déjà liée
    est refusé aussi (rien n'est écrit) — cas non écrit, choix prudent, **proposition**.
  - **Point 2 — constats, chemin par chemin** (code relu, essais dans `equipe-droits-5a-pas-soi.test.ts`) :
    - `add` : le lien automatique par le nom d'un compte ne vise qu'une personne **neuve** (identifiant neuf : aucun temps, aucune note,
      aucun alias) — permis, essai ;
    - `rename` : ne lie jamais (le nom d'un compte est refusé à une personne qui ne lui est pas liée) — essai : Hugo, chargé des temps de
      Claire, ne prend pas le nom de Marc et reste sans compte ;
    - `merge` vers la personne de l'acteur (déjà liée, ou créée liée sous le nom de son compte) : l'alias est posé, mais les temps **ne
      suivent pas** (`ownPerson`) ; **les notes** sont sur les temps (`timesheets_entries.note`) : elles restent sous l'identifiant de la
      personne absorbée (comptées sans nom, comme une personne retirée), ne sont **pas jointes** à celles de l'acteur (même élément, même
      jour : sa note reste seule) et ne sont pas lues par lui — deux essais ; reste « en charge » par l'alias : Q-5a-1 ;
    - le détour (se délier, fusionner Claire dans sa personne déliée — les temps la suivent —, se relier) : fermé par le point 1, essai ;
    - `unmerge`, `remove`, `markDistinct` et la reprise d'un ancien nom au délier ne touchent pas `account_id` d'une autre personne — essai.
  - **Point 3 — fait** : aucun rôle, aucune ligne du catalogue, aucun préréglage, aucun contrat touché ; hors équipe, refus d'avant
    inchangé (essai « poste seul », même vers l'identifiant de l'acteur du poste).
  - **Point 4 — fait** : `PeopleList.tsx` (le choix « Compte lié à … » est dans ce fichier, pas dans une fenêtre à part) — la ligne reçoit
    `currentAccount` (`access.status`, déjà lu) ; le compte courant n'est pas proposé pour une autre personne ; la personne déjà liée au
    compte courant garde son option (délier reste possible) ; une phrase (le texte du refus, `SELF_LINK_NOTE` dans `people-messages.ts`,
    égal mot pour mot à celui du serveur, essayé) sous le titre « Personnes », en équipe, avec le droit d'écrire et un compte courant.
    Guide 06 (liste des personnes, avant « Temps passés ») : une phrase — on ne se relie pas soi-même, se délier reste permis.
  - **Fichiers** : `src/backend/modules/people/service.ts`, `src/renderer/features/people/PeopleList.tsx`,
    `src/renderer/features/people/people-messages.ts`, `docs/guide/06-risques-budget.md`, `tests/integration/equipe-droits-5a-pas-soi.test.ts`
    (12 essais), `tests/unit-web/equipe-droits-5a-ecran.test.ts` (5 essais, rendu réel), cette fiche ; attentes changées ci-dessous.
  - **Attentes changées volontairement** (ancienne → nouvelle ; chaque ancienne version rejouée contre la garde échoue : res-pers-personnes
    1 échec, res-pers-relance1 2, res-pers2-suite 1, bao4-visa 5) :
    - `res-pers2-suite.test.ts` l. 105 : Zoé relie sa propre personne, permis → refusé (`FORBIDDEN`) ; l'Administrateur la relie ;
    - `bao4-visa.test.ts` l. 342 et 437 (`probe`) : Paul se relie lui-même → refusé ; Marc (Administrateur) relie, main rendue à Paul
      (aide `relinkByMarc`) ; le reste des attentes (visa sans effet, aucun événement, aucun refus) inchangé et vert ;
    - `res-pers-personnes.test.ts` l. 234 et 239 : Marc Petit (Administrateur) se relie à « M. Petit » → refusé ; une autre responsable,
      Paule, fait le lien (puis « déjà lié » et compte inconnu, inchangés) ;
    - `res-pers-relance1.test.ts` l. 105 et 111 : même changement (le lien est signé « Paule Adjointe » au lieu de « Marc Petit ») ; **en
      plus, l. 151** (« deux comptes ne se fusionnent pas », essayé par l'Administrateur vers son propre compte) : le refus est d'abord
      celui du lien à soi, la règle des deux comptes est essayée par Paule ;
    - `tests/e2e/bao4-visa-equipe.spec.ts` l. 108 : Paul se relie → l'administrateur relie, main rendue à Paul (C-5a-2).
    Les autres `setAccount` des essais (e2e `bao4-note-visa`, `bao4-semaine-tous`, `bao4-temps`, `bao4-visa-equipe` l. 57 ;
    `res-pers-relance1` l. 127 et 129 ; `res-pers-personnes` l. 110 et 240-241) relient le compte d'un autre, délient, ou sont refusés
    avant la garde : inchangés.
  - **Essais rouges d'abord** (sorties gardées dans le brouillon de la session) : intégration 5 échecs sur 12 (« Un refus était attendu »
    ou `VALIDATION` au lieu de `FORBIDDEN`) ; écran 4 sur 5 (compte courant proposé, `SELF_LINK_NOTE` absent). Puis verts : 12/12 et 5/5.
  - **Mutations**, chacune tuée : (s1) comparaison au compte courant retirée → 5 échecs ; (s2) refus aussi au délier → 4 ; (s3)
    administrateur exempté (exemption du compte « Admin ») → 1 ; (s4) chemin `merge` laissé ouvert (garde `ownPerson` retirée : les temps
    et notes de Claire suivent la personne de l'acteur) → 2 ; en plus, à l'écran, filtre du compte courant retiré → 3 échecs. Fichier rendu
    intact après chaque mutation (`diff`).
  - **Rejoués** (un vitest à la fois) : tous les `res-pers*`, `bao4-*`, `cal-personnes*`, `equipe-droits-5a-*` et ceux qui citent
    `people.setAccount` — 43 fichiers, **455 essais verts** ; guide (`bao8-mots-outil`, `cal-mots-depart`, `bao26-nivellement`) 46 verts ;
    `ui-sombre-clair-identique` 90 verts. `npm run typecheck` et `npm run lint:boundaries` : sortie 0 (« Frontières d'architecture :
    conformes »). `node scripts/build.mjs` : sortie 0. `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `res-pers-personnes`,
    `res-pers2-suite`, `bao4-visa-equipe`, `bao4-note-visa`, `bao4-semaine-tous`, `bao4-temps` : **13 passés**, sortie 0.
  - **Limites** : aucun e2e ne parcourt le choix « Compte lié à … » à l'écran (le rendu est prouvé par `react-dom/server`, la règle par le
    serveur) ; reste de la fusion vers sa propre personne (Q-5a-1) ; le commentaire du contrat ne dit pas encore le refus (C-5a-1) ; rien
    n'est intégré au produit assemblé. *(EQUIPE-DROITS, étape 5a.)*
- 2026-11-27 — **étape 5a, relecture et intégration** (moment C, niveau 3 tenu par Opus 5.5) : « conforme avec réserves », aucune fuite,
  mutations tuées. C-5a-1 fait (commentaire de `people.setAccount` dans le contrat) ; C-5a-2 connu du titulaire BAO-4 par la fiche ; C-5a-3 :
  `FICHIER_HORS_ATTRIBUTION` reste un point « à examiner », comme les autres passages nommés de cette fiche (CH-269). Commentaire orphelin
  de `people-messages.ts` remis à sa place. Q-5a-1 tranchée (voir plus haut). Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*
- 2026-11-27 — **étape 5b** (UC-36, UC-18 ; D-274, Q-5a-1 tranchée par la coordination) faite sur `claude/equipe-droits-5b`, partie de
  `a851eea` (tête de `claude/orch-sauvegarde`). Consigne suivie dans l'ordre demandé : décisions de la coordination, puis les treize corrections
  de la relecture, puis le texte. *(EQUIPE-DROITS, étape 5b.)*
  - **Machine** : `node_modules`, Electron (« déjà prêt »), Bubblewrap présents. Clone superficiel (215 commits) : `git fetch --deepen=2000
    origin claude/orch-sauvegarde` fait en cours de route (7 260 commits ensuite), pour l'essai du thème (voir « Rejoués »).
  - **Contrôle des chevauchements** (`node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`), au début et à la fin :
    sortie 0, « aucun chevauchement trouvé », 0 bloquant, 31 « à examiner » déjà au registre et 2 informations CH-126 (`people/**`, côté
    serveur et écran) ; liste des constats **identique** au début et à la fin (`diff` vide).
  - **Recherche au début** (`people.merge` dans `tests/`) : seuls `bao4-fusion.test.ts` 8 (a) et 8 (b), et `equipe-droits-5a-pas-soi.test.ts`
    l. 227 et 253, fusionnent vers la personne du compte courant. Les autres (`bao4-deux-postes`, `bao4-realise-valorise`, `bao5-relance1`,
    `bao5-ressources`, `ia-anon-etape1`, `sav-anon-commun`, `res-pers-personnes`, `res-pers-relance1`, `res-pers2-suite`, et les e2e
    `bao4-fusion`, `res-pers-personnes`, `res-pers2-suite`) gardent une personne d'un autre compte, sans compte, ou sont en poste seul :
    rejoués, verts, inchangés.
  - **Point 1 — fait** : `people.merge` (`src/backend/modules/people/service.ts`) refuse en équipe, `FORBIDDEN`, texte « Vous ne pouvez pas
    fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur. », quand la personne gardée est
    liée au compte de l'acteur ou le serait (créée sous le nom de son compte et liée à lui). **Prédicat unique (CH-12)** : `keptAfterMerge`
    (`src/core/people/index.ts`, à côté de `planMerge`), fonction pure qui rend `{ link, own }` : le lien réel (celui de la personne inscrite ;
    pour une personne créée, le compte actif de ce nom s'il est seul de ce nom et lié à aucune personne — jamais `keptAccountId`) et « c'est
    ce compte, en équipe ». Le serveur l'appelle **une fois**, juste après le refus des deux comptes (donc après `planMerge`) et avant tout
    `INSERT`/`DELETE` ; le bloc de création réemploie `link` (ancienne variable `linked` retirée). Administrateur compris. Hors équipe
    (`accounts` nul) : `own` toujours faux, rien ne change. Le refus ne dit rien de plus : même code, même texte, même objet d'erreur pour
    sept cas (personne liée ou à créer, Claire avec ou sans temps, écriture hors liste, Administrateur) — essai ; aucun `access.denied` de
    plus — essai. Ordre vérifié aussi par la lecture du code (transaction `this.s.tx` : un refus après une écriture annulerait tout, d'où la
    mutation f4 réécrite, correction 11).
  - **Point 2 — tous les chemins vers une fusion** (constats, code relu) :
    - écran : **une seule fenêtre** appelle `people.merge` (`merge-dialog.tsx`, `call('people.merge'`) ; ouverte depuis les propositions de la
      liste (`PeopleList.tsx`), la fusion libre (même fichier) et les propositions au-dessus de la charge (`merge.tsx`, `MergeProposalsBlock`)
      — essai : balayage de `src/renderer/**` (un seul appelant), et e2e par deux des trois entrées ;
    - aucune acceptation de proposition côté serveur : les propositions sont calculées à l'écran (`mergeProposals`, `src/core/people`) ;
    - aucun rejeu : `people.merge` est propre au poste (`src/backend/modules/people/index.ts`, `uncapturedMethods: ['people.*']` ; essai
      existant `bao4-deux-postes.test.ts` l. 148-176, rejoué vert) ; aucune fusion n'est « reçue d'un autre poste » ;
    - **limite** : quand la liste sera partagée entre postes, la garde sera à revoir à la réception.
  - **Point 3 — fait** : la garde `ownPerson` reste (défense si la règle 5b, réversible, était levée), lue sur `after.own` ; son commentaire dit
    qu'en équipe elle n'est plus atteinte et qu'elle ne change rien aux fusions faites avant 5b (alias déjà posé ; « Défaire la fusion » reste
    possible). **La mutation s4 de 5a devient équivalente en équipe** : garde `ownPerson` remplacée par `false`, 5b 10/10, `bao4-fusion` 16/16,
    5a 12/12 — aucun essai ne la tue (poste seul : la garde ne joue pas, `accounts` nul).
  - **Point 4 — fait, dans `MergeDialog` seulement** : prop `self` (`MergeSelf` : liste, comptes actifs, compte courant ; `mergeSelfOf`) ; en
    équipe, si l'une des deux écritures, gardée, est ou deviendrait la personne du compte courant (`planMerge` puis `keptAfterMerge`, sens par
    sens, sans recopier la règle), « Fusionner » est désactivé et la phrase `SELF_MERGE_NOTE` (`people-messages.ts`, égale mot pour mot au texte
    du serveur, essai) est dite ; « Ce sont deux personnes différentes » et « Ne rien fusionner » restent. `PeopleList` passe
    `self={mergeSelfOf(access.data, list.data)}` (lectures déjà faites, aucun `useQuery` de plus : 2, essai) et lit ses comptes par la même aide
    `teamAccountsOf` ; `MergeProposalsBlock` lit `access.status` une fois et passe `self={self}` après `onDone={done}`. Guide
    `docs/guide/06-risques-budget.md`, section « Personnes : liste, choix et fusion confirmée » : puce des temps réécrite (le cas « votre propre
    compte » n'est plus une exception mais un refus ; fusions faites avant : temps comptés sans nom, fusion défaisable) et une phrase après celle
    de 5a (bouton désactivé, un autre fait la fusion, l'administrateur seul donne d'abord le droit à un autre compte, « deux personnes
    différentes » reste permis).
  - **Point 5 — fait** : aucun rôle, aucune ligne du catalogue, aucun préréglage, aucun contrat touché ; commentaire du contrat : C-5b-1.
  - **Cas rares, tranchés par la coordination et essayés** : l'administrateur seul ne fusionne pas dans sa propre personne ; fusions faites
    avant 5b non défaites d'office ; « deux personnes différentes » permis ; le détour (personne déliée au nom de son compte) permis ; 8 (c)
    (personne créée sous le nom d'un compte déjà lié à une autre personne) permis. **Choix prudent de la session** : la fenêtre ne connaît que les
    comptes à nom non vide (comme la liste) alors que le serveur lit tous les comptes sélectionnables ; un nom vide ne désigne jamais une
    écriture non vide (`sameName`), le résultat est le même ; le serveur décide de toute façon.
  - **Fichiers** : `src/core/people/index.ts` (`keptAfterMerge`, `KeptAfterMerge` seulement), `src/backend/modules/people/service.ts`,
    `src/renderer/features/people/merge-dialog.tsx`, `merge.tsx`, `PeopleList.tsx`, `people-messages.ts`, `docs/guide/06-risques-budget.md`
    (section citée), `tests/integration/equipe-droits-5b-fusion-pas-soi.test.ts` (10 essais), `tests/unit-web/equipe-droits-5b-ecran.test.ts`
    (7 essais, rendu réel de `MergeDialog`), `tests/e2e/equipe-droits-5b-fusion.spec.ts` (1 parcours), cette fiche ; attentes changées
    ci-dessous. Gardes RES-PERS2 et RES-PERS laissées intactes et vertes (`res-pers2-ecran` l. 140-145, faux de `useQuery`, `res-pers-relance1`).
  - **Attentes changées volontairement** (ancienne → nouvelle ; chaque ancienne version, rejouée contre la garde, échoue : `bao4-fusion` « 2 failed
    | 14 passed (16) » sur 8 (a) et 8 (b) ; `equipe-droits-5a-pas-soi` « 2 failed | 10 passed (12) » sur l. 227 et 253) :
    - `bao4-fusion.test.ts` 8 (a) : Rémi absorbe Claire dans sa personne liée — fusion faite, alias « Claire » lu dans sa semaine, temps qui ne
      suivent pas → **refusé** (`FORBIDDEN`, texte de 5b), liste inchangée, aucun alias, temps qui restent, semaine et synthèse de Beta
      identiques avant et après, aucun refus de droit de plus ;
    - `bao4-fusion.test.ts` 8 (b) : personne « Rémi » créée liée à Rémi, temps qui ne suivent pas → **refusé**, aucune personne créée, temps
      qui restent ;
    - `equipe-droits-5a-pas-soi.test.ts` l. 227 : fusion vers la personne de Marc (liée), alias posé, notes non jointes → **refusé**, rien
      d'écrit, Claire toujours inscrite, temps et notes inchangés (mêmes trois lignes, « Note de Marc » lue, « Zéphyrin » non) ;
    - `equipe-droits-5a-pas-soi.test.ts` l. 253 : personne « Marc » créée liée → **refusé**, aucune personne « Marc », temps sous Claire.
    « Le détour » (l. 266) et les autres essais de ce fichier sont inchangés et verts.
  - **Essais rouges d'abord** (sorties réelles) : intégration `equipe-droits-5b-fusion-pas-soi` « Tests 3 failed | 7 passed (10) », trois fois
    « Error: Un refus était attendu. » (personne liée, personne à créer, même texte partout) ; écran `equipe-droits-5b-ecran` « Tests 5 failed
    | 2 passed (7) » (« expected false to be true » sur le bouton désactivé deux fois, `SELF_MERGE_NOTE` « undefined », `keptAfterMerge`
    « 'undefined' to be 'function' », prop `self` absent de `merge.tsx`). **Sonde jetable** (fichier retiré après usage) sur le code d'avant :
    Marc, Responsable d'Alpha et Contributeur de Beta, fusionne Claire dans sa personne liée → sur l'élément de Claire dans Beta,
    `canReestimate` faux → **vrai**, `minePlanned` absent → **10** : l'essai principal est bien rouge sans 5b. Puis verts : 10/10 et 7/7.
  - **Mutations** (une à la fois, fichier rendu identique après chacune, `diff`) — toutes tuées :
    - (f1) garde retirée du service → 5b « 3 failed », `bao4-fusion` « 2 failed » (8 (a), 8 (b)), 5a « 2 failed » (l. 227, 253) ;
    - (f1b, en plus) comparaison au compte courant retirée du prédicat (toute personne liée refusée) → 5b « 2 failed » (administrateur et Paul
      fusionnent dans « Marc »), écran « 1 failed » (ce qui reste permis) ;
    - (f2) administrateur exempté (`actor.name !== 'Admin'`) → 5b « 1 failed » (même texte partout, cas de l'Administrateur) ;
    - (f3) cas « le devient » laissé ouvert (`own` faux pour une personne créée) → 5b « 2 failed », `bao4-fusion` « 1 failed » (8 (b)), écran
      « 1 failed » ;
    - (f4) garde placée avant le refus des deux comptes → 5b « 1 failed » (« Paul » dans « Marc » : `VALIDATION` attendu) ;
    - (f5) filtre de l'écran retiré → écran « 2 failed » ; **et l'e2e** (produit reconstruit avec la mutation) « 1 failed » : « expect(locator).
      toBeVisible() failed » sur la phrase de la fenêtre ; produit reconstruit ensuite sans mutation ;
    - (f6) `keptAccountId` à la place du lien réel → 5b « 2 failed » (8 (c) et le détour), `bao4-fusion` « 1 failed » (8 (c)).
  - **Rejoués** (un vitest à la fois) : 77 fichiers — tous les `res-pers*` (intégration, `unit`, `unit-web`), `bao4-*`, `bao5-*`,
    `cal-personnes*`, `equipe-droits-5a-*` (dont `equipe-droits-5a-ecran`), `equipe-droits-5b-*`, `ia-anon-etape1`, `sav-anon-*`, `bao8-ressources`,
    les essais du guide `bao8-mots-outil`, `cal-mots-depart`, `bao26-nivellement`, et `ui-sombre-clair-identique` : « Test Files 1 failed | 76
    passed (77) ; Tests 1 failed | 900 passed | 1 expected fail (902) » — le seul échec, « la base est lisible (historique git présent) », vient du
    clone superficiel (déjà vu par G-0, demande 4) ; après `git fetch --deepen=2000`, `ui-sombre-clair-identique` « 90 passed (90) ».
    `npm run typecheck` : sortie 0. `npm run lint:boundaries` : sortie 0, « Frontières d’architecture : conformes. ». `node scripts/build.mjs` :
    sortie 0. `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `equipe-droits-5b-fusion`, `bao4-fusion`, `res-pers-personnes`,
    `res-pers2-suite`, `cal-jours-personne`, `pil-champ-personne`, `bao4-visa-equipe` : « 9 passed », sortie 0.
  - **Limites** : partage futur de la liste entre postes (garde à revoir à la réception) ; fusions faites avant 5b gardées telles quelles
    (alias posé, temps comptés sans nom ; « Défaire la fusion » reste) ; la phrase fixe des temps de la fenêtre garde sa clause « votre propre
    compte » (C-5b-2) ; le commentaire du contrat ne dit pas encore le refus (C-5b-1) ; l'e2e passe par deux des trois entrées (propositions de
    la charge, fusion libre de la liste) ; la troisième (propositions de la liste) ouvre la même fenêtre avec le même `self`, prouvée par la
    source et le rendu, pas par l'e2e ; aucun essai sur deux vrais postes ; rien n'est intégré au produit assemblé. *(EQUIPE-DROITS, étape 5b.)*

- 2026-11-27 — **étape 1c, restitution de la session** (branche `claude/equipe-droits-1c`, depuis `a851eeaa8`, tête de
  `claude/orch-sauvegarde`). Livré sur la branche, **non intégré** : l'intégration et la vérification sur le produit assemblé restent à
  l'orchestrateur. *(Session EQUIPE-DROITS 1c.)*
  - **UC** : UC-08, UC-36 (aucun dit « vérifié » : deux vrais postes jamais essayés, REV-EQ-5).
  - **Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au début et à la fin :
    « **Verdict : aucun chevauchement trouvé** », 0 bloquant nouveau, 0 connu, 31 « à examiner » (dont `FICHIER_HORS_ATTRIBUTION` pour
    `sharing.ts` et `service.ts`, passages CH-273) ; sortie identique au début et à la fin.
  - **Règle appliquée** (décisions de la coordination, qui priment sur les corrections 3 et 7) [V] :
    - `MANAGER_READ_PERMISSIONS` = lecture de chaque groupe de `ACCESS_GROUPS` sauf `providers` (sélecteurs `group`, nature `read`,
      portée espace). `ACCESS_GROUPS` est **importée** de `catalog.ts` : aucun cycle (`catalog.ts` n'importe que `targets.ts`), donc pas
      de paramètre. Cas rare tranché et dit : le groupe « sans précision » (`default`) est aussi écarté — `{ group: 'default', nature:
      'read' }` ne couvre aucune méthode (la règle par défaut est une écriture ; essai : aucune règle `default` de nature lecture), et
      `canDelegate` l'exige « tel quel » : le garder ferait qu'aucun rôle de lecture ne couvrirait jamais (Lecture comprise).
    - `derivedReads(accounts, assignments, roles, rules)` : une attribution limitée au projet ne compte que si **son** rôle couvre chaque
      permission de `MANAGER_READ_PERMISSIONS` sur ce projet : `asGranted` sur la portée de l'attribution, puis `canDelegate` avec les
      seules permissions de ce rôle passées par `asGranted` (aide `roleCoversManagerRead`, CH-12 : aucune boucle « capacité par
      capacité » réécrite). Le catalogue est un paramètre (`ACCESS_RULES` fourni par `load()`), jamais importé. Rôle introuvable, accès
      personnalisé (rôle sans permission) : aucune. Rôles jamais reconnus par identifiant. Un cache par appel juge une fois un rôle dont
      toutes les permissions sont d'espace (verdict identique sur tout projet) ; sinon par (rôle, projet).
    - Cycle `sharing.ts` → `delegation.ts` → `decision.ts` → `sharing.ts` : toléré (rien lu au chargement), dit dans le commentaire ;
      le premier import de `tests/unit/equipe-droits-1c-n1.test.ts` est `sharing.ts` seul ; le paquet de `node scripts/build.mjs` et un
      paquet `esbuild` jetable (mesure ci-dessous) se chargent sans erreur.
  - **Fichiers modifiés** :
    - `src/core/access/sharing.ts` (CH-273) — lignes de la tête : après l. 7, **deux lignes d'import ajoutées** (nouvelles l. 8-9 :
      `ACCESS_GROUPS`, `DEFAULT_GROUP`, `CapabilityRule` de `catalog.ts` ; `asGranted`, `canDelegate`, `GrantedPermission` de
      `delegation.ts`) ; l. 81-83 (commentaire de la lecture dérivée, nouvelles l. 81-87) ; l. 97-98 (`MANAGER_READ_PERMISSIONS` et son
      commentaire, nouvelles l. 100-109) ; l. 123-124 et 127 (`derivedReads`, son commentaire, l'aide `roleCoversManagerRead` et `NO_ITEM`,
      nouvelles l. 134-191). Rien entre les l. 9 et 78 de la tête (zone de G1a, `isSharingRole` l. 49-51, intacte).
    - `src/backend/modules/access/service.ts` (CH-273, `load()` seul) : rôles lus dans une constante, puis
      `derivedReads(accounts, assignments, roles, ACCESS_RULES)` (l. 826-833 ; 3 lignes changées, 1 ajoutée).
    - `docs/guide/13-comptes-equipe.md` : la puce « un **projet de l'équipe** … » (l. 215) réécrite (5 lignes) : le subordonné le lit en
      entier ; un rôle limité n'en fait pas un projet de l'équipe ; pas l'historique des demandes à l'assistant.
    - `tests/unit/partage-projet.test.ts` : appels de `derivedReads` l. 167, 187, 191 (`roles, RULES` ajoutés, attentes inchangées) ;
      attentes changées l. 217 et l. 246 (ci-dessous, et demande 1c-D1).
    - Nouveaux : `tests/unit/equipe-droits-1c-n1.test.ts` (10 essais), `tests/integration/equipe-droits-1c-n1.test.ts` (4 essais sur un
      poste, 1 sur deux postes et un point) ; cette fiche.
  - **Attentes changées** (volontairement) :
    - `partage-projet.test.ts` l. 217. Ancienne : « même étendue que le rôle Lecture : aucune méthode de plus, aucune de moins »,
      `expect(effective(viaManager)).toEqual(effective(viaRole))`. Nouvelle : « étendue du rôle Lecture sans le groupe `providers` »,
      `expect(effective(viaManager)).toEqual(effective(viaRole).filter((m) => !assistant(m)))` (`assistant` : groupe `providers`, hors
      « toujours permis ») et les quatre `providers.preview`, `providers.runs`, `providers.askPreview`, `providers.askRuns` sont bien parmi
      les retirées.
    - `partage-projet.test.ts` l. 246 (hors des lignes listées, 1c-D1). Ancienne : `heldPermissions(s, 'dir').every((h) => … h.grant.kind
      === 'nature' && h.grant.nature === 'read' …)`. Nouvelle : `h.grant.kind === 'group' && h.grant.group !== 'providers' &&
      h.grant.nature === 'read'`, et liste non vide. Même sens (« des lectures de projet seulement »).
  - **Essais rouges d'abord** (sorties réelles gardées dans le brouillon de la session) :
    - avant le code : unitaire `equipe-droits-1c-n1` « **8 failed | 1 passed (9)** » (le vert : cas positif Lecture/Modification/…, déjà
      vrai) ; intégration « **5 failed (5)** », chacun pour la raison attendue : l. 108 Sophie liste Alpha (`expected [ { …(16) } ] to deeply
      equal []`), l. 142 `providers.runs` permis à Sophie, l. 168 « Lire un projet » seul ouvre Alpha à Sophie, l. 198 `updateRole` ne
      retire rien, l. 261 réception `expected 'entire' to be 'none'` au point ;
    - preuve finale, essais dans leur version définitive contre le code de la tête (`sharing.ts` et `service.ts` remis par `git show
      HEAD:…`, puis restaurés, `cmp` identique) : « **16 failed | 15 passed (31)** » sur les trois fichiers (les 15 verts : cas positifs et
      anciens essais de `partage-projet`).
    - Une attente de mon propre essai deux postes était fausse et a été retirée avant le vert : `run.realigned` vaut vrai quand Max reçoit
      Alpha, projet qui existait avant son accès (réalignement normal de la copie sur la portée, R-48), pas une divergence.
  - **Verts** : `npx vitest run tests/unit/equipe-droits-1c-n1.test.ts tests/unit/partage-projet.test.ts` → « Tests 26 passed (26) » ;
    `tests/integration/equipe-droits-1c-n1.test.ts` → « Tests 5 passed (5) ».
  - **Cas couverts** [V] : Carla (N+1 Sophie, N+2 Dir) avec « Actions d'Alpha » : ni Sophie ni Dir ne lisent la fiche, les éléments,
    l'historique ; `projects.list` vide ; refus identique à celui d'un compte hors équipe (nom remplacé), sans « Carla », « N+1 »,
    « Responsable » ni le nom du rôle ; `managerReaders` vide ; `accountReach` = `none` (Sophie et Dir) ; `access.effective` sans raison
    « Responsable (N+1) » et `projects.get` refusé. Lecture puis Modification données à Carla : Sophie lit Alpha, n'écrit pas, ne lit pas
    `providers.runs` (Carla, elle, le lit) ; `managerReaders` = Dir et Sophie via Carla ; retrait : lecture retirée. Préréglages copiés :
    Contributeur → lit sans `providers.runs` ; Responsable de projet → lit ; « Lire un projet » seul → ne lit pas. Unitaire en plus :
    Valideur, Observateur, Administrateur, Propriétaire, rôle « lecture et objets » → lit ; « @moi », portée Beta attribuée sur Alpha,
    deux moitiés de la lecture → rien ; même rôle « portée Beta » sur Beta et sur Alpha (deux ordres) → Beta seul ; un seul témoin par
    projet ; `systeme-personnalise` avec grille et rôle introuvable → rien ; rôle réduit → lecture retirée. `updateRole` sur le poste :
    retirée aussitôt, rendue aussitôt. **Deux postes et un point** : Nina (N+1 Max) avec « Actions d'Alpha » → `accountReach` au point
    `none`, rien sur le poste de Max ; rôle qui lit tout et plus → `entire`, Max lit Alpha sur son poste, ni `providers.runs` ni
    écriture ; `updateRole` sur le poste A → `none` au point, Max le perd sur son poste après synchronisation, aucune opération reçue en
    échec ; `access_roles` identiques sur A, M et le point.
  - **Mutations** (une à la fois, essais unitaires puis intégration si survivante ; `sharing.ts` remis et vérifié par `cmp` après chacune) :
    (n1) filtre retiré → tuée (6 échecs) ; (n2) `some` au lieu de `every` → tuée (6) ; (n3) règle effacée des permissions du rôle → tuée
    (1) ; (n4) portée du rôle remplacée par le projet → tuée (2) ; (n5) « Lire un projet » seul suffit → tuée (3) ; (n6) rôles reconnus par
    identifiant (`isSharingRole` et `levelOfRole`) → tuée (4) ; (n7a) permission voulue non intersectée avec la portée de l'attribution →
    tuée (12) ; (n7b) cache par rôle sans le projet → tuée (1) ; (n8) union des attributions du compte sur le projet → tuée (1) ; (n9)
    `providers` gardé → tuée (5). **(n7c) survivante, mutant équivalent** : permissions du rôle non intersectées avec l'attribution
    (`asGranted(p, WS)`) ; pour une portée voulue « projet entier », `scopeContains(s, P)` est vrai exactement quand l'intersection de
    `s` avec P rend P : aucun essai ne peut la distinguer (26 et 5 verts). `asGranted` est gardé, comme la correction 2 le demande.
  - **Rejoués** (un vitest à la fois) : `partage-projet*` (unitaire et intégration, deux postes compris), `tests/unit/access.test.ts`,
    `bao27-*` (unitaires et intégration), `acces-fuites-*`, `coord-d268-*`, `equipe-droits-g0-*`, `equipe-droits-1c-*` : **41 fichiers,
    371 essais verts** (sortie 0). Essais qui citent le guide 13 (`guide-cal-cadence`, `cal-mots-depart`, `bao27-ecran`,
    `cal-personnes-ecrans`, `cal-jours-equipe-ecran`) : 11 fichiers, 117 verts. `npm run typecheck` : sortie 0 ; `npm run
    lint:boundaries` : « Frontières d'architecture : conformes ». `node scripts/build.mjs` : sortie 0. `PROJECT_OS_REQUIRE_ACCESS=1 node
    scripts/run-e2e.mjs tests/e2e/partage-projet.spec.ts tests/e2e/bao27-conges.spec.ts` : **3 passés** (dont « N+1 en lecture seule,
    retrait du lien … (P1b) »), sortie 0. `equipe-droits-g1a-*` : absents (G1a non intégrée).
  - **Réception sur les postes (point 3), constat** [V] : `projectReach` (`reach.ts`) calcule depuis `heldPermissions(state, …)`, l'état
    étant celui de `load()` (`reachFor`, `service.ts` l. 3664-3675) ; au point, `authority.ts` l. 1921 et 2119 appellent
    `access.accountReach`, donc le même `load()`. `derivedReads` n'est appelé que par `load()` (l. 833) : ni `reach.ts`, ni `sync`, ni le
    point n'en gardent de copie. `updateRole` (l. 5072) et `deleteRole` (l. 5127) écrivent par `write()` (l. 764), dont le `finally`
    appelle `invalidate()` (l. 755) ; le rejeu passe par les mêmes méthodes (prouvé par l'essai deux postes). **Aucun changement fait.**
  - **Mesure** [V] (paquet jetable hors dépôt) : 60 comptes, 45 rôles (dont 40 limités à un projet), 400 attributions, 675 règles :
    `derivedReads` en 25 à 32 ms par calcul. Le calcul n'est refait qu'à la relecture de l'état après une écriture d'accès.
  - **Versions mélangées** (noté, rien à construire) : un poste resté sur une version d'avant 1c garde l'ancienne règle chez lui. Avec un
    point à jour, le projet n'est pas remis au poste du N+1 (`none`) : il n'a rien à y lire. Dans un espace ouvert par plusieurs postes
    dans un même dossier, le poste ancien décide seul (contrôle local, `api/access.ts` l. 14-15).
  - **Limites** : rien n'est intégré au produit assemblé ; aucun essai sur deux vrais PC ; fusion à blanc avec G1a non essayée (1c-D3) ;
    l'écran n'a pas été regardé (aucun écran changé ; le parcours e2e P1b passe) ; le coût du calcul croît avec le nombre d'attributions
    dont le rôle a une portée autre que l'espace (mesure ci-dessus). **Aucune question nouvelle au propriétaire** ; cas rare tranché au
    plus prudent : groupe `default` écarté (sans effet sur aucune méthode). *(Session EQUIPE-DROITS 1c.)*

- 2026-11-27 — **tranche G1a, restitution de la session** (branche `claude/equipe-droits-g1a`, partie de `a851eeaa8` ; niveau 3, droits).
  *(EQUIPE-DROITS, tranche G1a.)*
  - **UC** : UC-08, UC-36 (aucun dit « vérifié » : noyau pur, rien de branché).
  - **Contrôle des chevauchements** [V] : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la
    fin : « aucun chevauchement trouvé » (sortie 0) ; 0 bloquant ; les 31 mêmes points « à examiner » (dont `FICHIER_HORS_ATTRIBUTION`
    pour UC08.grille-g1a, registre l. 711, attendu : passages CH-273 et CH-274) et 2 informations, identiques au début et à la fin.
  - **Fichiers modifiés** : `src/core/access/domains.ts` (ajouts sous le texte G0, inchangé), `src/core/access/grid.ts` (nouveau),
    `src/core/access/sharing.ts` (deux constantes après `isSharingRole`, rien d'autre), `src/core/access/index.ts` (deux exports),
    `tests/unit/equipe-droits-g1a-compilation.test.ts` (24 essais), `tests/integration/equipe-droits-g1a-sens-inchange.test.ts` (témoin),
    `docs/conception/grille-droits-2026-11-27.md` (§ 3.3, recalage G1a), cette fiche. Aucun fichier du serveur, ni `catalog.ts`, ni
    migration, ni écran, ni contrat.
  - **Sonde sur la tête** [V] (`buildRules(API_MODULE_PARAMS)`) : **675 capacités** (666 au moment de G-0) : 580 précisées, 95 toujours
    permises, 0 par défaut ; 257 lectures, 302 écritures, 116 d'administration ; 59 à `anyScope`, 12 à `anyAccount`, 9 à `equivalentTo`.
  - **Classement** [V pour les comptes, P pour le classement] : 279 hors grille **par règle** (95 toujours permises, 116 d'administration,
    68 à cible espace sans `anyScope`) ; **396 classées une à une** dans `GRID_CAPABILITY_PLACES` : `projet` 18 / 54 ; `phases` 4 / 2 / 5 ;
    `risques` 2 ; `budget` 5 ; `temps` 4 / 6 / 4 ; `reunions` 9 / 18 / 3 ; `enregistrements` 17 / 16 ; `documents` 25 / 10 / 6 ;
    `historique` 3 ; `import` 17 / 17 ; `ia` 11 / 6 ; famille E 22 / 47 / 2 ; L 3 ; K 3 ; socle 15 ; hors grille nommées 42 (Voir /
    Modifier / Valider). 0 orpheline, 0 double, 0 périmée (essai).
  - **Choix relus, au plus prudent** :
    - Socle (critère de la correction 4) : seulement projets, méthodes, modèles, packs, convertisseurs (`projects.list`, `methods.list`,
      `methods.get`, `boardmodel.list`, `documents.getTemplate`, `library`, `listTemplates`, `converterStatus`, `oneStatus`,
      `imports.accessStatus`, `odbStatus`, `packs.*`). Les quatre lectures nommées : `resources.person` hors grille ;
      `recordingShares.grants` sur `enregistrements` Voir (le service ne rend que les demandes du compte, titre masqué s'il ne lit pas le
      projet, `recordings/shares.ts` l. 977-984) ; `methods.archivedDrafts` hors grille (atelier des méthodes, aucun besoin d'un
      accès à un projet) ; `connectors.m365Accounts` sur `import` Voir (le service ne rend que les comptes reliés par le compte,
      `connectors/microsoft/service.ts` l. 309-317). Les autres lectures à `anyScope` vont sur leur ligne (catalogues des fournisseurs et
      des connecteurs, réglages de partage des enregistrements, dossier des documents, exemples de réunions) ou hors grille.
    - Lecture de `projet` qui rend d'autres sujets : `projects.columnValues` reste (filtré objet par objet, `service.ts` l. 1833-1840) ;
      les vues de module à cible projet (`phases.overview`, `projects.closureOverview`, `finance.budget`, `procurement.summary`…) sont dans
      `MODULE_VIEWS` (`filterModuleView`) ; les exports d'une vue, du tableau, de la frise et du tableau de bord passent en famille E.
    - Visa d'un document : `docReview.list` sur `documents` Voir, les six écritures sur `documents` Valider (décision de la coordination).
    - Rejeu : les 9 méthodes à `equivalentTo` ont la place de leur source (essai).
    - **Resserrement niveau par niveau** (proposition écrite dans `grid.ts` et la conception) : E d'un niveau compilée sur le projet dès
      que les dix lignes d'éléments sont au moins à ce niveau ; sinon type par type. Toutes au même niveau : la règle 6. Nécessaire pour
      que « chaque niveau compile le précédent » tienne (monter une ligne retirait sinon `board.get`) ; jamais plus que type par type
      sur des lignes toutes ouvertes.
    - Capacité nommée d'une ligne d'éléments à cible d'élément ou mêlée : sur les types de sa ligne seulement (G1a-D2 n° 2) ; d'une
      ligne de module à cible d'élément seule (`assistantFill.*`, `recordings.captures`…) : sur les types que la grille ouvre (lire : Voir ;
      écrire : Modifier) ; ligne d'éléments sans type dans la méthode : rien.
    - `timesheets.set` et `timesheets.setRemaining` sur `temps` Modifier (table B de la conception) : question G1a-Q1.
  - **Essais rouges d'abord** [V] : `npx vitest run tests/unit/equipe-droits-g1a-compilation.test.ts` avant tout code de `src/` :
    « Tests 23 failed (23) » (`GRID_ELEMENT_LINES is not iterable`, `compileGrid is not a function`…). Après le code : « Tests 23 passed
    (23) », 16,5 s. Essai m7 renforcé ensuite (24 essais, verts). Le témoin `sens-inchange` est vert dès le départ (par construction :
    13 motifs pour les 675 méthodes, écrits en clair) ; sa force est prouvée par m9.
  - **Mutations**, une à la fois, fichier remis par `git checkout` après chacune (vérifié par `git diff --quiet`) [V] :
    m1 (une ligne n'accorde que son niveau exact : `!==` au lieu de « au moins ») 4 échecs ; m1b (même chose pour les types) 4 ;
    m2 (liens sans condition) 3 ; m3 (« hors grille » compilées) 3 ; m4 (`items.get` aussi sur `risques:view`) 4, dont « 0 double » ;
    m5 (resserrement qui ignore la ligne `risques`) 1 ; m6 (sélecteur `group` + nature au lieu de `capability`) 11, dont la méthode
    fictive non classée accordée ; m7 (type sans `projectId`) d'abord tuée par l'essai de forme seulement, puis, après renfort (mêmes
    permissions attribuées sur tout l'espace, grilles non resserrées), 2 échecs dont la décision accordée sur Bêta ; m7b (portée espace)
    2 ; m8 (grille refusée par le schéma compilée quand même) 1 ; m9 (`intersectScope` ignore le projet d'un type, `decision.ts`)
    1 échec de `sens-inchange` (`items.delete` change de motif : la permission d'un type de Bêta de Carla ouvre Alpha). Toutes tuées.
  - **Commandes et résultats** [V] : `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture :
    conformes. » ; `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits-g0-contrat.test.ts
    tests/integration/equipe-droits-g0-indisponible.test.ts tests/unit/partage-projet.test.ts tests/integration/partage-projet.test.ts
    tests/integration/partage-projet-deux-postes.test.ts` et les deux essais G1a : « Test Files 8 passed (8) ; Tests 103 passed (103) »,
    G0 sans retouche. Aucun e2e (rien n'est branché) ; `npm run verify` entier non lancé.
  - **Limites** : rien n'est branché ni intégré ; le classement des 396 places a été relu méthode par méthode sur le catalogue et, pour
    les cas douteux, dans le code des modules cités, mais pas chaque service en entier : la relecture indépendante de niveau 3 (moment C)
    reste nécessaire ; `compileGrid` n'est appelée par aucun code ; « jamais plus que le partage simple » est prouvé sur un état pur
    (`decide`), pas sur les contrôles du service (LIRE, HIST, LST, « voir tout ») ni sur la réception par les postes (G1b) ; le témoin
    ne fige que des décisions (pas les résultats filtrés, qui changeront avec 1b) et ne compare pas une méthode ajoutée après G1a.
  - **Demandes** : G1a-D1 (procédure des places), G1a-D2 (points pour G1b). **Question** : G1a-Q1 (ses propres heures).

- 2026-11-30 — **5b, 1c et G1a : relectures et intégration** (moment C, niveau 3, Fable 5.2) : 5b « conforme avec réserves » (C-5b-1 :
  commentaire du contrat de `people.merge` fait ; C-5b-3 : liste « Appliqué sans question » et D-274 complétées ; à reprendre :
  `accountNamed` partagé, phrase fixe de BAO-4) ; 1c « conforme avec réserves » (R1 : appel de `derivedReads` de l'essai témoin aligné à
  l'intégration ; 1c-D1 acté ; 1c-D2 : comportement inchangé ; à reprendre : `presets.ts` qui réemploie `MANAGER_READ_PERMISSIONS`) ;
  G1a « conforme avec réserves » (R1, R2, Q1 : relance 1 ; réponses 15 et 16 du propriétaire). Balayages t4, t5, d3 : `domains.ts` et
  `grid.ts` ajoutés aux fichiers de simple mention. Intégrées dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

- 2026-11-30 — **tranche G1a, relance 1, restitution de la session** (UC-08, UC-36 ; D-274, réponses 15 et 16 ; niveau 3, droits).
  Rien de branché, rien d'intégré : l'intégration et la vérification sur le produit assemblé reviennent à l'orchestrateur.
  *(EQUIPE-DROITS, G1a relance 1.)*
  - **Mise en place** [V] : branche `claude/equipe-droits-g1a-r1` créée sur la tête de `claude/orch-sauvegarde`, `f4f8608ad` (aucune
    fusion à faire : la branche part de cette tête, qui contient déjà G1a et 1c intégrées, l'essai témoin aligné sur 1c, et
    `domains.ts`/`grid.ts` dans les fichiers de simple mention des balayages t4, t5, d3). Écart avec le texte de la section (« branche
    `claude/equipe-droits-g1a`, la même ») : l'ordre de lancement nomme `claude/equipe-droits-g1a-r1`, suivi. Aucune poussée ailleurs.
  - **Contrôle des chevauchements** [V] : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et
    à la fin : sortie 0, « Bloquants nouveaux (0) », « Bloquants déjà connus (registre) (0) », « À examiner par la revue (31) »,
    « Verdict : aucun chevauchement trouvé » ; les deux sorties sont identiques (`diff` vide).
  - **Fichiers modifiés** (ceux de la correction 8, aucun autre) : `src/core/access/domains.ts`, `src/core/access/grid.ts`,
    `tests/unit/equipe-droits-g1a-compilation.test.ts`, `docs/conception/grille-droits-2026-11-27.md`, cette fiche (journal, G1a-D2).
    Non touchés : `tests/integration/equipe-droits-g1a-sens-inchange.test.ts`, `sharing.ts`, `index.ts`, `catalog.ts`, `presets.ts`, le
    module `timesheets`, tout le serveur, les écrans, les contrats, les migrations, `.github/`.
  - **Ce qui change dans le code** :
    1. **Réponse 15** — `domains.ts` : constante `GRID_OWN_TIME_WRITES = ['timesheets.set', 'timesheets.setRemaining']`, nommée une
       seule fois ; les deux méthodes quittent `temps:edit` et entrent au `socle` (par la constante). `grid.ts` : le socle compile les
       lectures et **seulement** ces deux écritures (toute autre écriture qui y serait rangée n'accorde rien), sur le projet, jamais sur
       l'espace. « Temps : Modifier » = `timesheets.setFor`, `timesheets.erasePerson`, `finance.setCapacity`, `resources.assign`.
       Rien ne change pour Lecture ni pour l'Observateur (réponse 16) : aucun fichier du partage n'est touché.
    2. **R2** — `grid.ts` : la ligne `ia` ne compile rien tant que les dix lignes d'éléments ne sont pas au moins sur Voir (ses
       lectures) ou au moins sur Modifier (ses écritures, décision de la coordination) ; `domains.ts` : constante
       `GRID_AI_RECORDING_CAPABILITIES` (`recordings.previewExtraction`, `recordings.extractActions`,
       `recordingShares.publishProposals`), compilées seulement si `enregistrements` est aussi au moins sur Voir.
    3. **R1** — l'essai seulement (voir « attentes changées ») : `checkPlaces`, fonction pure du fichier d'essai sur une liste de
       règles (aucune aide nouvelle dans `src/`, CH-12).
  - **Lectures faites, à dire** :
    - La décision de la coordination (« IA : Modifier » demande les dix lignes au moins sur Modifier) prime sur la parenthèse de la
      correction 4 (« `assistantFill.fill` seulement sur les types au moins sur Modifier ») et sur le (c) de la correction 5 : avec dix
      lignes sur Voir et `actions` sur Modifier, `assistantFill.fill` n'est **pas** compilé, même sur les actions ; avec dix lignes sur
      Voir et `enregistrements` sur Voir, `recordings.previewExtraction` est accordée mais `recordings.extractActions` et
      `recordingShares.publishProposals` restent refusées. Elles ne s'ouvrent qu'avec les dix lignes sur Modifier (essai (d)).
    - Les quatre lectures de l'espace rangées sur `ia:view` (`providers.catalog`, `providers.list`, `providers.get`,
      `assistantSettings.dataClasses`) sont sous la même garde (le texte dit « les capacités de la ligne `ia` ») : moins de droits.
    - Avec la garde, une grille tout sur Voir n'a plus de quoi porter « IA : Modifier » : la case montée n'ajoute rien (elle ne retire
      rien). À dire à l'écran en G2 (inscrit à G1a-D2 n° 5).
  - **Essais rouges d'abord** [V] : `npx vitest run tests/unit/equipe-droits-g1a-compilation.test.ts`, essais écrits avant tout code
    de `src/` : « Tests 15 failed | 21 passed (36) », 27,2 s. Rouges : l'instantané (`timesheets.set` encore en `temps:edit`) ; la
    cohérence des places (`GRID_OWN_TIME_WRITES is not iterable`) ; les trois comparaisons à Lecture (`Cannot read properties of
    undefined (reading 'flatMap')`) ; « chaque niveau compile le précédent » depuis la grille vide et depuis tout sur Voir (`ia : view
    n’ajoute rien sous la garde: expected 3443 to be 3219`, `ia : edit … expected 5570 to be 5482`) ; `assistantFill.*` (`expected
    [ 'assistantFill.fill @ action', …(4) ] to deeply equal []`) ; ses propres heures (`timesheets.set {"actions":"edit"}: expected
    false to be true`) ; les cinq essais R2 (`{"ia":"view"} Alpha: expected true to be false`, `phases: expected
    [ 'assistantFill.fill', …(16) ] to deeply equal []`…). Verts dès le départ, donc sans valeur de preuve à eux seuls : l'essai R1
    (fonction pure de l'essai), l'essai qui lie `GRID_ELEMENT_LINES` à `gridLineOfTraits` (témoin, prouvé par r1-m8), « Temps :
    Modifier » (déjà vrai avant ; prouvé par r1-m1 et r1-m2 avec l'essai voisin), la base nouvelle « dix lignes sur Modifier ».
    Premier lancement : le fichier entier tombait à la collecte (constante lue au chargement) ; je l'ai rendue paresseuse pour avoir
    un rouge essai par essai.
  - **Verts** [V] : après le code, même commande : « Test Files 1 passed (1) ; Tests 36 passed (36) ».
  - **Mutations**, une à la fois, fichier remis après chacune (empreinte sha-256 identique vérifiée par le script) [V] :
    - r1-m1, les deux capacités remises en `temps:edit` (`domains.ts`) : 6 échecs (instantané, cohérence, les trois comparaisons à
      Lecture, « Temps sur Aucun »).
    - r1-m2, `timesheets.setFor` ajoutée au socle (`domains.ts`) : 3 échecs (instantané, cohérence, « Temps sur Aucun »).
    - r1-m3, garde des dix lignes retirée (`grid.ts`) : 8 échecs (dont (a), (b), (c), (d)).
    - r1-m4, garde `enregistrements` retirée (`grid.ts`) : 2 échecs ((b) et (d)).
    - r1-m5, « IA : Modifier » à « au moins Voir » seulement (`grid.ts`) : 5 échecs (dont (b), (c), (d)).
    - r1-m6, `recordingShares.publishProposals` sortie de la garde `enregistrements` (`domains.ts`) : d'abord tuée par le seul essai de
      nommage (1 échec) ; essais (b) et (d) récrits avec les trois noms en clair, puis 2 échecs dont (d).
    - r1-m7, ses heures accordées seulement si « Temps » est au moins sur Voir (`grid.ts`) : 2 échecs.
    - r1-m8, « autres » retirée de `GRID_ELEMENT_LINES` (`domains.ts`) : 2 échecs (dont l'essai de liaison).
    - r1-m9, garde sur une seule ligne (`some` au lieu de `every`, `grid.ts`) : 7 échecs.
    - **Non tuable, dit** : la défense de `grid.ts` « aucune autre écriture ne passe par le socle » ne peut pas être exercée
      (`compileGrid` lit la table, et la table n'a pas d'autre écriture au socle ; l'essai de cohérence garde la table).
  - **Attentes changées** (ancienne → nouvelle), toutes dans `tests/unit/equipe-droits-g1a-compilation.test.ts` :
    - Instantané : `'temps:edit'` à six méthodes → quatre (`finance.setCapacity`, `resources.assign`, `timesheets.erasePerson`,
      `timesheets.setFor`) ; `socle` à 15 lectures → les mêmes plus `timesheets.set`, `timesheets.setRemaining`.
    - « compte sur la tête : 675 capacités, 279 hors grille par règle, 396 classées » (cinq totaux figés) → « hors grille par règle +
      classées = catalogue », sans total. **Totaux relevés sur la tête** [V] : 675 au catalogue, 279 par règle (95 toujours permises,
      116 d'administration, 68 à cible espace sans `anyScope`), 396 classées (inchangés) ; `temps:edit` 6 → 4, socle 15 → 17.
    - Liste figée des neuf méthodes à `equivalentTo` → « au moins une », la règle « la place de sa source » gardée (les neuf d'aujourd'hui :
      `baselines.apply`, `documents.recordCreation`, `recordTemplate`, `recordTemplateVersion`, `recordVersion`, `imports.apply`,
      `packs.record`, `report.record`, `survey.recordClosing`).
    - Cohérence : « socle = lectures de l'espace à `anyScope` » → « et exactement les deux écritures de `GRID_OWN_TIME_WRITES` ».
    - Trois comparaisons « ⊆ Lecture » (tout sur Voir ; attribué sur l'espace ; ligne par ligne) : `missing(got, READ)` vide →
      l'écart avec Lecture est **exactement** `timesheets.set` et `timesheets.setRemaining` sur les cibles d'Alpha, absentes de
      Lecture (réponse 16) et présentes dans Modification.
    - « Chaque niveau compile le précédent » : la partie « ne retire rien » est inchangée ; « chaque niveau ajoute quelque chose »
      devient, pour la seule ligne `ia` sous la garde, « n'ajoute rien » ; une troisième base (dix lignes sur Modifier) prouve que `ia`
      ajoute bien à chaque niveau quand la garde est remplie. La correction 5 annonçait « vert sans retouche » : ce n'était vrai que
      pour « ne retire rien ».
    - `assistantFill.*` pour `{ ia: 'edit', actions: 'edit', risques: 'view' }` : cinq permissions type par type → `[]` ; cas positifs
      rejoués avec dix lignes sur Voir (`marks`, `preview` sur le projet) et sur Modifier (`fill`, `marks`, `preview`, `undo`).
  - **Rejeu** [V], un seul vitest à la fois : `tests/unit/access.test.ts` 26/26 ; `equipe-droits-g0-contrat` 15/15 ;
    `equipe-droits-g0-indisponible` 1/1 ; `equipe-droits-g1a-compilation` 36/36 ; `equipe-droits-g1a-sens-inchange` 1/1 (sans
    retouche) ; `equipe-droits-1c-n1` unitaire 10/10 et intégration 5/5 ; `tests/unit/partage-projet` 16/16 ;
    `tests/integration/partage-projet` 18/18 ; `partage-projet-deux-postes` 2/2 ; balayages `t4-sans-effet` 10/10, `t5-sans-effet`
    9/9, `d3-terminee-sans-effet` 5/5, `t5-modeles-creation` 9/9. `npm run typecheck` : sortie 0. `npm run lint:boundaries` :
    « Frontières d’architecture : conformes. ». Aucun e2e, aucune exécution GitHub, aucune recette Windows ; `npm run verify` entier
    non lancé.
  - **Conception recalée** : § 3.3 (table B : ses propres heures au socle ; ligne `temps` 6 → 4 sur Modifier ; paragraphes « relance
    1 », « ligne `ia` sous garde », resserrement « au moins à ce niveau » gardé), § 3.4 (le refus par `readsWholeProject` n'existe
    pas pour `providers.*` : remplacé par la règle R2 de la compilation), § 5.2 points 4 et 5.
  - **Limites** : rien n'est branché ; `compileGrid` n'est appelée par aucun code. Tout est prouvé par `decide` sur un état pur, pas
    sur le service : ni les contrôles de `timesheets` (personne liée au compte, élément lu, personne en charge), ni l'absence de refus
    par `readsWholeProject` pour `providers.*`, que je reprends de la relecture du moment C sans l'avoir relue dans le service. Le
    constat « `import` sur Modifier écrit sans lire » est repris de même, non vérifié ici. Les tableaux du § 3.3 de la conception
    gardent leurs comptes de G-0 (666) hors la ligne `temps` ; les comptes de la tête sont dans les paragraphes de recalage.
  - **Demandes** : G1a-D2 complété (n° 5 garde `ia`, n° 6 `import` sur Modifier, n° 7 ses propres heures et le cas rare du reste à
    faire). À la coordination : marquer G1a-Q1 close (réponse 15) dans « Questions au propriétaire » si ce n'est pas fait ailleurs ;
    je n'y ai pas touché.
  - **Questions** : aucune règle de droits nouvelle n'a été tranchée ici. Une question possible est seulement signalée pour G1b
    (G1a-D2 n° 6 : la ligne `import` doit-elle suivre la même garde que `ia` ? exemple : Marc donne à Paul « Importer : Modifier »
    sur Alpha et rien d'autre ; Paul importe un fichier qui crée des risques qu'il ne lit pas. Recommandation : oui, même garde,
    au plus prudent ; à poser au propriétaire avant de le construire).

- 2026-11-30 — **G1a, relance 1 : relecture et intégration** (moment C, niveau 3, Fable 5.2) : « conforme ». Ses propres heures au socle
  (réponse 15), Lecture et Observateur inchangés (réponse 16) ; garde de la ligne `ia` ; essai des places sans totaux figés. **Question
  « Importer » posée au propriétaire et répondue (réponse 17)** : « Importer : Modifier » seulement si les dix lignes d'éléments sont au moins
  sur Modifier ; construit en tête de G1b. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — **étape 1b (LST), restitution de la session** (branche `claude/equipe-droits-1b`, partie de `196f18099` ; `591c07cdb`
  de `claude/orch-sauvegarde` fusionnée en cours de route, sans conflit). *(Session EQUIPE-DROITS 1b.)*
  - **Constats de début** [V] :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` : « aucun chevauchement trouvé » (sortie 0) ;
      refait à la fin après la fusion (`npm run lint:overlaps`) : même verdict.
    - **Numéros de ligne de la consigne** relevés sur `196f18099` : tous exacts (`filterResult` l. 1484, `access/index.ts` l. 185,
      `meetings.list` l. 1603-1609, `readsWholeProject` l. 2356, `maskDependencies` l. 3265, `readsProjectDependencies` l. 3302,
      `ACCESS_NOTICES` l. 171, `maskEnd` l. 19, `REPLACEMENT_END_LABEL` l. 18, `replacementEnd` l. 47, `dependencyConflicts` l. 71,
      `portfolio/service.ts` l. 642, `baselines.ts` l. 46, `entities.ts` l. 584, `reports/service.ts` l. 214-221, 477 et 499,
      `wholeProjectReadable` l. 545-548, les dix appels imbriqués). Deux écarts de fond, pas de ligne : (1) **la constante est lue par
      cinq affichages, pas trois** (demande 1b-D3) ; (2) la clause (b) était bien dans `readsProjectDependencies`, par la seule
      décision `projects.get` (première ligne de la fonction).
    - **Source d'octobre** (`abc36fbdd`, rapport `d705ade1c`) lue comme source d'idées. Repris après relecture : le monde d'essai
      (Tia, Pia, Carla, Léa, Wil) et les adaptations de quatre fichiers d'essais (appliquées par `git apply --3way`, relues ligne à
      ligne, corrigées pour les décisions 1 et 3). Non repris : `filterLinks` d'octobre (projet « candidat » déduit de la réponse,
      limite (a)) — réécrit avec `params.projectId`.
    - **Relevé des essais touchés** (`grep` de `MASKED_ITEM_LABEL`, `isMaskedEnd`, `maskDependenc`, `hors de la copie détenue`,
      `REPLACEMENT_END_LABEL`, « non accessible ») : 14 fichiers ; 394 fichiers d'essais appellent `items.list` ou `links.list`, 15
      `baselines.list`. Rejeu des familles avant toute adaptation (241 fichiers, 2 859 essais) : **9 fichiers rouges, 32 essais** —
      les sept de la consigne ou du relevé (`access-portfolio-export` 15, `portfolio-extremite-masquee` 4, `link-ends-portfolio` 3,
      `portfolio-export-vsdx-droits` 2, `access-link-ends-mask` 1, `access-masking` 1, `portfolio-dependency-graph` 1) et deux du
      chantier actif SEC (`sec-portfolio-activite` 4, `sec-lectures-copie-illisible` 1 ; demande 1b-D2). `acces-fuites-balayage-complet`
      restait vert (la dépendance vers un autre projet garde un identifiant : la limite écrite existe encore, son texte a changé).
      `portfolio-extremite-remplacement` reste vert sans changement (il lit la constante). Aucun essai `bao24-*`, `bao8-*`, `bao-7-*`,
      `bao-16-*` ne rougit.
    - **Annonce P-6** : fichiers d'essais d'autres chantiers changés, tous nommés par la consigne sauf un trouvé par le relevé,
      `tests/unit/portfolio-dependency-graph.test.ts` (chantiers K et L clos ; deux libellés de l'export `.vsdx`).
  - **Point 1, `items.list`** (`filterResult`, l. 1587). Rouge d'abord : Wil recevait « SECRET-DEC », Carla quatre éléments au lieu
    d'un. Vert : élément gardé si `itemReader(...).item` ; raccourci `readsEveryItem(account, params.projectId)` ; `ids` (élément non
    lu et identifiant inconnu : même réponse) ; corbeille `includeDeleted` : même règle. Mutations M1a (filtre retiré : 6 rouges),
    M6 (raccourci à une permission à règle : 7), M7b (raccourci décidé par `projects.get` : 4).
  - **Point 2, `links.list`** (`filterLinks`, l. 2763 ; `itemProjects`, l. 2772 ; `requestedProject`, l. 466). Rouge d'abord : Tia
    recevait le lien vers la décision, Pia huit liens au lieu d'un. Vert : règles (1) à (4) avec `params.projectId`, `includeIncoming`
    et `itemId` ; raccourci du lecteur sans condition du projet demandé, compteur de décisions à zéro (Léa, 500 dépendances hors
    projet). La limite (a) d'octobre **tombe** (essai Carla : liste faite seulement de dépendances vers un seul autre projet).
    Mutations M1b (5 rouges), M2 (une seule extrémité : 3), M3 (dépendance vers un autre projet retirée : 5), M7 (1), **p1**
    (`params.projectId` ignoré, projet du premier lien : 1, Carla sur « Secret »).
  - **Point 3, vue des dépendances** (`src/core/access/masking.ts` : `reduceEnd` l. 42 à côté de `maskEnd`, `maskDependencyOverview`
    l. 61 ; `maskDependencies` l. 3339, code inchangé, commentaire complété ; `readsProjectDependencies` l. 3377). `lint:boundaries`
    accepte l'import de `replacementEnd` et `dependencyConflicts` dans `masking.ts` (« conformes ») : la réduction est donc **dans
    `masking.ts`**, pas dans le service (import croisé avec `dependencies.ts`, qui importe déjà `MASKED_PROJECT_LABEL` : aucune valeur
    lue au chargement, typage et essais verts). Rouge d'abord : pour Léa les extrémités de « Secret » étaient masquées ; pour Pia
    l'action de Bruno était en clair dans l'onglet de « Fermé » (type, dates, projet). Vert : points (1) à (3) ; **clause (b)** :
    `readsWholeProject` au lieu de `projects.get` (décision 1 ; mémo par projet gardé : 20 projets, 20 décisions) ; conflits
    recalculés, **arêtes retriées et `conflictCount` recompté** dès qu'une arête change (Léa : 3 au lieu de 5 pour le poste seul ;
    les deux retards de « Secret » ne sont ni dits ni comptés). Mutations M4 (extrémité réduite avec ses dates : 8 rouges), M5
    (masquée au lieu de réduite : 9), **c1** (clause (b) rendue au lecteur « @moi » : 2), **k1** (`conflictCount` non recompté : 4),
    k2 (arêtes non retriées : 2), k3 (conflits non recalculés : 5), m1 (mémo retiré : 1).
  - **Point 4, décision 3** : `REPLACEMENT_END_LABEL` = « non consultable ici » (`dependencies.ts` l. 22) ; commentaires de
    `dependencies.ts`, `shared.tsx` (l. 53-56) et `dependency-graph.ts` (l. 7-9) mis à jour. Cinq affichages changent (1b-D3).
  - **Point 5, `baselines.list`** (l. 1602) : `changeId: null` si la demande de changement n'est pas lue. **Écart à « rouges
    d'abord »** : j'ai écrit ce cas avant son essai ; le rouge a été constaté ensuite par la mutation M1c (filtre retiré : 1 rouge,
    Wil reçoit l'identifiant de « CHG-SECRET »). Le rapport qui lit les références garde `baselineId` (essai). `itemCount` reste
    le nombre d'éléments de la référence (donnée de la référence, lue par « Lister les références »).
  - **Point 6, consommateurs** :
    - `earned-value.ts` : **non fait** (1b-D1).
    - `reports/service.ts`, `readableItems` (l. 218 ; annonce P-6 à BAO-7) : `scope: null` seulement si `readsEachItem(project.id,
      false)` ; sinon les types des éléments rendus. Rouge d'abord : Wil recevait `scope: null`. Mutation **r1** : 1 rouge. Effet
      visible : Liv (liste tout, ne lit rien) ne reçoit plus « Aucun changement depuis le point du … » mais rien de comparable.
    - `bao16-dashboard.ts` : constat et demande 1b-D5, fichier non changé.
    - **Les 42 appels réels** d'`items.list` et `links.list` (11 au serveur, 31 à l'écran ; la consigne en attendait environ 50) —
      relevé par lecture du code (agent en lecture seule), non rejoué à l'écran. Rappel : `callIfAllowed` et `readProjectRights`
      n'appellent que si la décision de l'aperçu des droits est entière ; le changement touche donc surtout un compte comme Wil.
      « Change » = pour un lecteur partiel ; « voulu » = conforme à la règle (moins rendu, rien de non lu).

      | Appel | Usage | Change ? | Voulu, ou à voir |
      |---|---|---|---|
      | `extensions/broker.ts` l. 421 | éléments servis à une extension | oui, moins | voulu ; liste servie sans mention |
      | `providers/anonymize.ts` l. 96 | noms et montants à masquer avant envoi | oui | **à voir** : un nom présent seulement dans un élément non lu n'est plus dans la liste de masquage |
      | `providers/contexts/project.ts` l. 91 | contexte de l'assistant | non (garde `entireReader`) | voulu |
      | `providers/fill.ts` l. 156 | candidats d'un champ référence | non (refusé en équipe) | — |
      | `finance/earned-value.ts` l. 85 | valeur acquise | oui pour Wil | **non voulu** : 1b-D1 |
      | `reports/service.ts` l. 220 et 227 | éléments lus du rapport | oui, moins | voulu ; portée corrigée (point 6) |
      | `documents/bao16-dashboard.ts` l. 34 | tableau de bord exporté | oui, nombres plus petits | **à voir** : 1b-D5 |
      | `documents/export-view.ts` l. 69, `export-board.ts` l. 49, `timeline-pdf.ts` l. 33 | lignes, cartes, frise exportées | oui, moins | voulu ; aucun total du projet écrit |
      | `ProjectPage.tsx` l. 113 | éléments de toutes les vues ; « N éléments » | oui pour Wil | **à voir** : 1b-D6 (1, 2) |
      | `project-copy-run.ts` l. 300 et 302 | copie d'un projet | non (garde `readsAll`, `items.get` entier) | voulu |
      | `board-copy-run.ts` l. 249 | copie d'un tableau, modèle | oui pour Wil | **à voir** : 1b-D6 (3) |
      | `automation-run.ts` l. 166, `use-sort-state.ts` l. 89 | boutons, règles, tri d'une colonne | oui | **à voir** : 1b-D6 (5) |
      | `ItemEditor.tsx` l. 292 | « N éléments en dépendent » | oui, nombre plus petit | limite n5 écrite |
      | `deleted-items.ts` l. 50, `TrashPanel.tsx` l. 154 | corbeille | oui, moins | voulu (même règle que la liste) |
      | `GanttView.tsx` l. 56, `use-calendar-move.tsx` l. 95, `LevelingTab.tsx` l. 73, `changes/load.ts` l. 32 | dépendances du planning | oui : lien interne vers un élément non lu absent | voulu ; un calcul de dates ignore ce lien (limite) |
      | `gantt-write.ts` l. 191 et 210 | annulation d'un lien | peu probable | voulu |
      | `changes/load.ts` l. 16 et 27, `raid-data.ts` l. 82, `RecetteTab.tsx` l. 397 | liens d'une demande, d'une décision, de la recette | oui, moins | voulu |
      | `DependenciesTab.tsx` l. 107 | mention type et décalage d'un lien | oui, mention absente | voulu |
      | `RaciMatrix.tsx` l. 139 et 153, `raci-write.ts` l. 55 | matrice RACI | oui : cases vides pour un lien non rendu | voulu |
      | `ReuseDialog.tsx` l. 45, `timesheets/replan.ts` l. 64, `providers/reads.ts` l. 13, `FormulaByAssistant.tsx` l. 39, `RecordingsPage.tsx` l. 575 | candidats à choisir | oui, moins | voulu |
      | `my-work/data.ts` l. 301, `reminders/data.ts` l. 98 | « Mon travail », rappels | oui, moins | voulu ; le projet n'est pas dit « sauté » (listes personnelles) |

      Aucun appel imbriqué de `links.list` au serveur (confirmé) ; `baselines.list` : `reports/service.ts` l. 506 seulement.
  - **Point 7** : limites n4 et n5 écrites ci-dessous ; guide 13, rubrique « Limites » : une phrase (« Listes ») ; `ACCESS_NOTICES`
    (l. 173) disait le contraire (« Limites écrites : liens et graphe des dépendances », « nommé que si le compte peut lire […] son
    projet ») : texte mis à jour (listes d'éléments, de liens, références ; extrémité réduite ; « tout son projet »).
  - **Point 8** : ni contrat, ni migration, ni `catalog.ts`, ni `domains.ts`, ni code d'écran (deux commentaires seulement).
  - **Essais changés, ancienne et nouvelle attente** (annonce P-6) :
    - `acces-fuites-balayage-complet` (`KNOWN_LIMITS`, l. 332-339) : ancienne — « liens rendus sans filtre (identifiants des deux
      bouts) » et « extrémité en clair pour le lecteur du projet » ; nouvelle — seule reste la dépendance vers un autre projet
      (identifiant seul ; Tia `[]`, Dora l'action de Beta, Rea `[]`) et l'extrémité réduite.
    - `access-link-ends-mask` : en-tête corrigé ; témoin Gamma : ancienne — masqué ; nouvelle — réduit, sans conflit de retard,
      `conflictCount` 0 ; une arête sans extrémité en clair ajoutée (masquée).
    - `access-portfolio-export` (15 essais) : ancienne — tout objet non lu de Beta ou de Gamma masqué ; nouvelle — réduit s'il est
      relié à un objet en clair d'un autre projet, masqué sinon. **Essai de la clause (b)** : ancienne — Max, qui lit la fiche de Beta
      sans lire ses objets, voit Beta en clair ; nouvelle (décision 1) — comme un compte qui ne lit pas Beta.
    - `portfolio-export-vsdx-droits` (2) : ancienne — « élément d'un projet non accessible » dans le fichier ; nouvelle — « A-1 —
      Livrable secret (non consultable ici) », « [supprimé] » gardé, jamais « Beta ».
    - `link-ends-portfolio` (3 ; l. 134, 165, 225) : « (hors de la copie détenue) » → « (non consultable ici) ».
    - `tests/unit/access-masking.test.ts` et `tests/unit-web/portfolio-extremite-masquee.test.ts` : le cas essayé devient l'extrémité
      non lue **du même projet** (toujours masquée) ; le cas « autre projet » est couvert par `equipe-droits-1b-reduction` et
      `equipe-droits-1b-extremite-reduite`.
    - `tests/unit/portfolio-dependency-graph.test.ts` (l. 83 et 89) : même changement de mention.
    - `portfolio-extremite-remplacement` : non modifié (lit la constante ; la valeur attendue change avec elle).
  - **Essais nouveaux** : `tests/integration/equipe-droits-1b-listes.test.ts` (12), `-consommateurs` (4), `-charge` (3 : 1 500
    éléments pour un lecteur « @moi » sous 1 s ; 500 dépendances hors projet sans décision ; 20 projets, une décision par projet),
    `tests/unit/equipe-droits-1b-reduction.test.ts` (5), `tests/unit-web/equipe-droits-1b-extremite-reduite.test.ts` (2).
  - **Mutations** : 17 appliquées une à une, toutes rouges, toutes retirées (arbre vérifié propre par `git status`) : M1a, M1b, M1c,
    M2, M3, M4, M5, M6, M7, M7b, c1, p1, k1, k2, k3, r1, m1. **w1 non appliquée** (point non fait).
  - **Commandes et résultats** : `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` :
    aucun chevauchement. Rejeu des familles de la consigne plus `sec-*` (un seul vitest, 241 fichiers) : **238 verts, 1 ignoré, 2
    rouges attendus** (les deux fichiers SEC de 1b-D2 ; 2 848 essais passés, 5 rouges, 6 ignorés). Après la fusion de `591c07cdb` :
    `equipe-droits-*`, `bao24-*`, `bao-16-*`, `bao-7-*`, masquage, portefeuille : 78 fichiers, 937 passés, 6 ignorés, 0 rouge.
    `node scripts/build.mjs` : 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les neuf parcours demandés : **13 sur
    13** (lancés avant la fusion ; non relancés après). La suite complète n'a pas été lancée.
  - **Limites écrites** :
    - **n4** : une dépendance vers un élément d'un autre projet que le compte ne lit pas est montrée par sa référence, son titre et
      son état : gardée dans `links.list` (identifiants seuls sur le poste qui détient la cible, charge D8 sur une copie), réduite
      dans la vue des dépendances ; jamais retirée ni masquée (R-48). Reste masquée une arête dont aucune extrémité n'est vue.
    - **n5** : l'avertissement avant suppression (« N éléments en dépendent ») compte les dépendants d'autres projets ; il ne compte
      pas les dépendants non lus du même projet (le nombre serait un oracle).
    - Une arête masquée garde ses identifiants opaques (MC24-K-1) ; le même élément peut être réduit sur une autre arête (Pia :
      masqué sous sa propre action, réduit sous l'action de « Fermé ») : elle peut rapprocher les deux par l'identifiant. Avant 1b,
      cet élément lui était rendu en clair.
    - Clause (b) et élément supprimé : question 1b-Q1.
    - La liste d'un lien interne non rendu fait qu'un calcul de dates à l'écran (Gantt, lissage, report) l'ignore.
    - UC-08, UC-16, UC-21, UC-36 : essais sur l'API réelle et parcours e2e d'un poste ; rien n'est dit « vérifié » sur deux vrais
      postes.
  - **Demandes** : 1b-D1 à 1b-D6 ; **question** : 1b-Q1.

- 2026-12-01 — **étape 1b, relance 1, restitution de la session** (branche `claude/equipe-droits-1b-r1`, partie de `e146bcbbd`, tête de
  `claude/equipe-droits-1b` ; `61cb211ec` de `claude/orch-sauvegarde` fusionnée au départ, **sans conflit** : elle contient la relance 3
  de BAO-24 intégrée et cette consigne). Un commit par point, dans l'ordre de la consigne. *(Session EQUIPE-DROITS 1b, relance 1.)*
  - **Constats de début** [V] : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` : « aucun chevauchement
    trouvé » (sortie 0). Écart de nom : la consigne dit « branche `claude/equipe-droits-1b` (la même) » ; la session a reçu la branche
    `claude/equipe-droits-1b-r1` (créée depuis `e146bcbbd`) : aucun commit n'est poussé ailleurs.
  - **Point 1, décision (d)** (`src/backend/modules/core/links.ts`, `create` : option `targetRead`, contrôle juste après
    `items.get(params.toId)`, l. 177-181 ; `handlers.ts` l. 296-297 : l'option est passée par la seule méthode d'API). Aides
    réemployées : `attachmentCheckedHere`, `designatedObject`, `decidedForCaller` de `proposals.ts` (import seul, CH-12 ; décision à
    blanc de `items.get`, sans trace de refus). Refus : `notFound('Élément', params.toId)`.
    - Essai nouveau `tests/integration/equipe-droits-1b-r1-liens.test.ts` (5). **Rouge d'abord** (3 rouges, 2 gardes vertes) : Eve
      posait le lien vers « SECRET-AMONT » (« aucun refus ») ; avec le genre `relates` elle recevait « Les deux éléments doivent
      appartenir au même projet pour ce genre de lien. » (oracle d'existence) ; le rejeu au point était accepté. **Vert** : 5 sur 5 —
      même réponse (`NOT_FOUND`, « Élément introuvable. ») pour un identifiant inconnu, un élément non lu et un élément supprimé non
      lu ; genre invalide : `VALIDATION` dans les deux cas ; aucun `access.denied` de plus ; Léa et l'administrateur permis ; poste seul
      inchangé ; rejeu reçu (`source: 'received'`) appliqué ; rejeu au point et rejeu sans source refusés ; acceptation d'une
      proposition dont la source n'est pas lue (Ida, actions seulement) : inchangée, lien `produced_by` posé.
    - **Mutations** (appliquées une à une, rouges, retirées) : (d1) contrôle retiré : 3 rouges ; (d2) réponse `FORBIDDEN` pour un
      élément non lu : 3 ; (d3) contrôle déplacé après le refus « même projet » : 1 ; en plus, (d4) contrôle refait au rejeu reçu : 1 ;
      (d5) contrôle fait aussi aux appels internes : 1 (acceptation refusée).
    - Rejeu : `links*`, `link-*`, `access-link*`, `acces-rattachement*`, `acces-fuites*`, `gantt*`, `equipe-droits-*` (32 fichiers,
      240 essais) : verts ; `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes.
    - **Limite** : seule la cible (`toId`) est contrôlée, comme écrit ; la source (`fromId`) reste décidée par le dispatcher
      (`links.create` sur l'élément source). Un lien d'un genre interne vers un élément non lu **du même projet** est refusé de la même
      façon (la règle écrite ne distingue pas le genre).
  - **Point 2, décision (e)** (`src/backend/modules/access/service.ts`, `readsProjectDependencies` : première ligne
    `readsWholeProject(...)` retirée ; commentaires de `maskDependencies` et de la fonction mis à jour ; `ACCESS_NOTICES` : « ou tout
    son projet (sa fiche et chaque élément) » retiré, remplacé par « lire le projet ne suffit pas : un élément supprimé non lu reste
    réduit ou masqué »).
    - Essai nouveau `tests/integration/equipe-droits-1b-r1-clause-b.test.ts` (2). **Rouge d'abord** : pour Pia (toutes les actions
      vivantes de « Travaux » la nomment), l'action supprimée de Bruno sortait en clair dans l'onglet de « Fermé » (`typeLabel`
      « Action », `start` 2026-05-01, `due` 2026-05-20, `projectName` « Travaux », `nature` « real »). **Vert** : réduite (référence,
      titre, `deleted: true`, ni type, ni dates, ni projet) ; sous sa propre action (même projet) : masquée. Garde : Léa (lit tout sans
      condition) et le poste seul la voient en clair comme avant (clause (a)).
    - **Essai changé** `tests/integration/equipe-droits-1b-charge.test.ts` (portefeuille de 20 projets) : ancienne attente — 20 appels
      de `readsWholeProject` (un par projet, mémo) ; nouvelle attente — **0** (la vue ne décide plus « lit chaque élément ») ; les 20
      appels de `readsProjectDependencies` (mémo par projet, clause (c)) sont gardés.
    - **Mutation (e1)** clause (b) remise (`readsWholeProject`) : 2 rouges (Pia, charge), retirée. **La mutation c1 de 1b est sans
      objet** : il n'y a plus de clause (b) à rendre au lecteur « @moi » ; rejouée pour mémoire sous sa forme d'origine (clause (b) par
      `projects.get` seul) : 4 rouges (Pia de (e), Pia de la décision 1, Max de `access-portfolio-export`, charge), retirée.
    - Rejeu : `equipe-droits-1b*`, `access*`, `portfolio*`, `link-ends*`, `acces-fuites*`, masquage (unit, unit-web) : 41 fichiers
      verts, 1 ignoré (205 essais, 6 ignorés) ; `npm run typecheck` : 0 erreur.
  - **Point 3, demande 1b-D1** (`src/core/finance/earned-value.ts`, `wholeProjectReadable`, l. 563-580 : une décision entière
    (`always`, `granted`) sur `items.list` **et** sur `items.get`). Fait après la fusion de `61cb211ec`, qui contient la relance 3 de
    BAO-24 intégrée.
    - Essais nouveaux : `tests/integration/equipe-droits-1b-valeur-acquise.test.ts` (2) et
      `tests/unit/equipe-droits-1b-valeur-acquise.test.ts` (13). **Rouge d'abord** : Wil (liste tout « Travaux », ne lit que les
      actions) recevait `status: 'shown'`, `peopleReason: 'counted'`, des chiffres faits des seules actions ; 4 cas du prédicat rouges.
      **Vert** : « Valeur acquise non calculée : lecture partielle du projet. », aucun chiffre, aucun appel après
      `access.myPermissions`, aucun `access.denied` ; garde : le compte qui liste et lit tout reçoit les chiffres (budget à
      l'achèvement 6 000, ligne du budget comprise).
    - **Mutation w1** (`items.get` retiré du prédicat) : 5 rouges, retirée ; en plus (w2) `items.list` retiré : 3 rouges, retirée.
    - **Essais `bao24-*` relancés, non modifiés** (4 fichiers) : **1 rouge attendu**, `tests/unit/bao24-contrat.test.ts` (son aperçu
      d'essai ne porte que `items.list`) — **demande 1b-R1-D1** ; les trois autres fichiers verts (125 essais).
    - `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes.
  - **Point 4, demandes 1b-D2, 1b-D3, 1b-D4 (accordées)**.
    - **1b-D2, essais changés** (annonce P-6 au chantier SEC), ancienne attente « … (hors de la copie détenue) », nouvelle attente
      « … (non consultable ici) » : `tests/integration/sec-portfolio-activite.test.ts` l. 158, 251 et 291 (4 essais) ;
      `tests/integration/sec-lectures-copie-illisible.test.ts` l. 95 (1 essai). Rouges depuis 1b (constatés de nouveau avant le
      changement : 5 rouges), verts après ; rien d'autre n'est changé dans ces deux fichiers.
    - **1b-D3** `src/renderer/features/projects/history-text.ts` l. 241 (`describeProjectEvent`) : la constante
      `REPLACEMENT_END_LABEL` au lieu du texte en dur ; une seule mention dans l'historique.
    - **1b-D4** `src/core/portfolio/dependencies.ts` l. 146 (`DEPENDENCY_RULES`, dernière ligne) : le texte proposé par 1b-D4, mot pour
      mot (« Un élément non consultable ici (absent de la copie détenue, ou élément d'un autre projet que votre compte ne lit pas) est
      montré par sa référence, son titre et son état — jamais son projet ; il n'est pas ouvrable et les conflits sont calculés sur ces
      seules données. »).
    - Essai nouveau `tests/unit-web/equipe-droits-1b-r1-mentions.test.ts` (3). **Rouge d'abord** : 2 rouges (l'historique disait
      « (hors de la copie détenue) » ; la règle affichée disait l'ancien texte). **Vert** : 3 sur 3. Mutation (texte en dur remis
      l. 241) : 1 rouge, retirée.
    - Rejeu : `sec-*`, `portfolio*`, `history*`, `gantt-liens*`, `ux-copie-partielle` (35 fichiers verts, 1 ignoré ; 250 essais) ;
      `npm run typecheck` : 0 erreur.
  - **Point 5, décision (f)** — une liste devenue partielle ne se présente jamais comme complète à l'écran.
    - **Aide commune** : `readsEachItem` et `useReadsEachItem` (`src/renderer/features/projects/views/use-sort-state.ts` ; demande
      1b-R1-D2 sur son rangement) : aperçu des droits sans trace (`access.status`, `capabilitiesFor`), jugé par le prédicat unique du
      point 3, `wholeProjectReadable` ; hors équipe : oui ; copie : non ; non lu encore : `null`. `readsAllItems`
      (`analyses/data.ts`) la réemploie : le Pareto marque « partiel » le comptage de Wil (avant : `items.list` seul).
    - **Écrans** (liste de la consigne) : `ProjectPage.tsx` (en-tête : « N éléments que vous lisez », rien tant que l'aide n'est pas
      lue) ; `ProjectTrashPanel.tsx` et `project-trash-model.ts` (`readItemCountLabel`, `deleteDialogLines` : « Rien n'est effacé :
      N éléments que vous lisez… ») ; `BaselinesTab.tsx` (colonne « Éléments » : « N (que vous lisez) ») ; `ParetoContent.tsx`
      (inchangé : il lit `readsAllItems`) ; `KanbanView.tsx` (copie et modèle offerts seulement si l'aide dit oui ; phrase du tableau
      `BOARD_PARTIAL_READ`) ; `use-sort-state.ts` (`useSortRights` : tri non offert à un lecteur partiel) ; `board-copy-run.ts`
      (`readBoardSource` refuse avant toute lecture, phrase de la copie d'un projet `SOURCE_UNREAD`) ; `automation-run.ts`
      (`ButtonContext.partial`, `previewOf` : bouton de colonne bloqué, phrase `COLUMN_BUTTON_PARTIAL`) et `use-automations.ts`
      (`readRights.partial`, demande 1b-R1-D3) ; `CockpitView.tsx` (phrase sous le titre, imprimée) ;
      `src/backend/modules/documents/bao16-dashboard.ts` (sous-titre : « … — Tableau de bord établi sur les éléments que votre compte
      lit (lecture partielle du projet). » ; constante `PARTIAL_READ_DASHBOARD_NOTE` à côté du prédicat, `core/finance/
      earned-value.ts` ; aperçu illisible : mention écrite, au plus prudent).
    - **Écart à « rouges d'abord », dit** : le code a été écrit avant les essais ; le rouge a été constaté ensuite en retirant tout le
      code (`git stash` de `src/`) : 11 rouges sur 13 (les 2 verts : gardes « Léa » et « bouton de carte »), puis code remis : verts.
    - **Essais nouveaux** : `tests/integration/equipe-droits-1b-r1-ecrans.test.ts` (8 : aide commune pour Wil, Léa, administrateur,
      poste seul, copie ; copie d'un tableau refusée avant toute lecture ; bouton de colonne bloqué, rien de déplacé, aucun appel ;
      bouton de carte offert ; Léa : 4 cartes déplacées ; droits des boutons lus par l'écran ; export : mention pour Wil, aucune pour
      Léa ; aperçu illisible : mention), `tests/unit-web/equipe-droits-1b-r1-ecrans.test.ts` (6 : libellés, fenêtre de suppression
      rendue, aperçu d'un bouton), `tests/e2e/equipe-droits-1b-r1-lecteur-partiel.spec.ts` (1 : Wil a tous les droits du tableau sauf
      « Lire un objet », qu'il n'a que sur 2 cartes sur 3 — en-tête « 2 éléments que vous lisez », phrase du tableau de bord, phrase
      du tableau, ni « Copier le tableau… » ni « Garder comme modèle… », pas de « Trier… » ; le propriétaire : « 3 éléments », les
      entrées offertes). Aucun `access.denied` de plus dans les essais d'intégration.
    - **Mutations (f1), une par écran, toutes rouges, toutes retirées** : aide (`items.list` seul) 1 ; Pareto (ancienne règle) 1 ;
      copie (garde retirée) 1 ; bouton (garde de l'aperçu retirée) 2 ; contexte (`partial` non transmis) 1 ; droits des boutons
      (`partial` toujours faux) 2 ; export (mention retirée) 2 ; export, prudence (aperçu illisible tenu pour entier) 1 ; corbeille
      1 ; en-tête (libellé) 3 ; et, par le parcours e2e après reconstruction : en-tête à l'écran 1, phrase du Kanban 1, phrase du
      tableau de bord 1, copie du tableau offerte 1, tri offert 1. Une première forme du parcours (Wil sans les droits du tableau) ne
      tuait pas la mutation « copie offerte » : parcours refait avec un Wil qui a tous les droits du tableau.
    - **Essais d'autres chantiers** : `t11-execution` et `t11-balayage` ont rougi avec une première forme (appel
      `access.myPermissions` dans `automation-run.ts`) : forme retirée, ils sont verts sans changement. **Rouges exprès, non
      modifiés** : `bao-16-tableau-de-bord` (1) et `bao22-pareto-ecran` (1) — demande 1b-R1-D4.
    - Rejeu (un seul vitest) : `t5-*`, `t6*`, `t7-*`, `t9*`, `t11*`, `analyses*`, `bao-16*`, `bao22*`, `bao24*`, `a5-*`, références,
      tableau de bord, Kanban, copie, `equipe-droits-*` : 298 fichiers, 3 194 essais passés, 3 ignorés, **3 rouges attendus**
      (`bao-16-tableau-de-bord`, `bao22-pareto-ecran`, `bao24-contrat`). `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` :
      conformes. `node scripts/build.mjs` : 0 ; e2e du lecteur partiel : 1 sur 1.
    - **Limites** : (1) tant que l'aide n'est pas lue, l'en-tête n'affiche aucun nombre et la colonne « Éléments » des références
      est vide (un instant à l'ouverture) ; la fenêtre de suppression dit alors « que vous lisez » ; (2) les entrées « Copier le
      tableau… », « Garder comme modèle… » et « Trier… » sont **absentes** du menu pour un lecteur partiel (comme pour tout compte
      sans le droit), la raison est dite par la phrase du tableau, pas par une entrée grisée ; (3) le bouton de colonne n'est pas
      grisé (1b-R1-D3) ; (4) la colonne « Éléments » des références dit « N (que vous lisez) » : libellé choisi ici, la consigne ne
      le fixait pas ; (5) l'écran n'a été regardé que par le parcours e2e (une capture), pas par une personne.
  - **Point 6, décision (g)** (`src/backend/modules/providers/anonymize.ts`, `knownData`, l. 96-99 : les éléments du projet sont lus
    par le service, `session.items.list`, hors du dispatcher donc hors du filtre des droits ; la liste ne sert qu'au masquage, elle
    n'est jamais rendue au compte ; en-tête du fichier mis à jour).
    - Essai nouveau `tests/integration/equipe-droits-1b-r1-masquage.test.ts` (2). **Rouge d'abord** : pour Wil, « Pour la dalle, voir
      avec Durand puis Martin et Carla. » partait « … voir avec **Durand** puis Personne 1 et Personne 2. » (Durand, nommé dans la
      seule décision qu'il ne lit pas, n'était plus dans la liste). **Vert** : aucun des trois noms ne part ; le texte se retraduit
      sur le poste ; aucun refus de lecture d'élément inscrit ; garde : le compte qui lit tout et l'administrateur masquent de même.
    - **Mutation (g1)** lecture remise par `items.list` filtré : 1 rouge, retirée.
    - Rejeu : `providers*`, `ia-anon*`, assistants (73 fichiers, 814 essais) : verts ; `npm run typecheck` : 0 erreur ;
      `npm run lint:boundaries` : conformes.
    - Guide 13, rubrique « Limites » : une phrase (« Masquage avant un assistant en ligne »).
    - **Limites** : (1) écrite, déjà vraie avant 1b — l'aperçu de l'envoi peut laisser deviner qu'un nom figure dans le projet ;
      (2) la fiche du projet reste lue par le dispatcher (`projects.get`) : un compte qui ne lit pas la fiche n'a, comme avant, aucun
      nom du projet dans sa liste (la consigne ne nomme que la l. 96) ; (3) un compte sans « Lister les objets » recevait avant un
      refus inscrit et une liste vide : il reçoit maintenant la liste entière, sans refus (plus de masquage, jamais moins).
  - **Point 7, décision (h)** (`src/backend/modules/access/service.ts` : aide privée `readBaselines` ; `filterResult`, cas
    `baselines.list` ; `filterModuleView`, cas `baselines.compare` (`cmp.baseline`) et `baselines.capture`, ajoutée à `MODULE_VIEWS`).
    `itemCount` = nombre des éléments du cliché (`project_baselines.snapshot`, lu par le service d'accès) que le compte lit, même
    décision qu'`items.get` ; `changeId` nul si la demande d'origine n'est pas lue ; lecteur sans condition du projet : réponse
    inchangée, sans décision ni lecture du cliché. **Aucun contrat touché** (`itemCount: number`).
    - Essai nouveau `tests/integration/equipe-droits-1b-r1-references.test.ts` (5). **Rouge d'abord** : pour Pia, la liste rendait
      `itemCount` 4 et 3 (clichés entiers) au lieu de 1 et 1 ; `baselines.compare` rendait `cmp.baseline` avec `itemCount` 4 **et
      l'identifiant de la demande de changement qu'elle ne lit pas** (`changeId`). **Vert** : 1 et 1, `changeId` nul, le reste de la
      ligne inchangé ; Léa et l'administrateur : nombres et demande des clichés entiers.
    - **Essais changés (les miens, étape 1b)** `tests/integration/equipe-droits-1b-consommateurs.test.ts` : (1) Wil — ancienne
      attente : `itemCount` du cliché entier (4 et 3) ; nouvelle : 2 et 2 (ses deux actions) ; (2) Cha, qui ne lit que les demandes
      de changement — ancienne : liste du poste seul ; nouvelle : `itemCount` 1 (second cliché) et 0 (premier), `changeId` rendu.
    - **Mutations** (rouges, retirées) : (h1) nombre du cliché entier : 4 rouges ; en plus (h2) `cmp.baseline` non filtrée : 1 ;
      (h3) `changeId` toujours rendu : 3 ; (h4) raccourci du lecteur sans condition retiré (décisions comptées) : 1.
    - Rejeu : `acces-*`, `access*`, références, `bao-7-*`, `changements-*`, rapports, `equipe-droits-*` (142 fichiers, 1 190
      essais) : verts ; `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes.
    - **Limites** : (1) `baselines.capture` : le cas est écrit mais sans effet aujourd'hui — prendre une référence est déjà refusé à
      qui ne lit pas tous les éléments (essai : Pia refusée, comme avant) ; aucune mutation ne peut donc le faire rougir ; (2) un
      compte qui ne lit aucun élément d'un cliché reçoit `itemCount: 0` : la référence reste listée (numéro, libellé, date, auteur) ;
      (3) un élément du cliché supprimé depuis est compté s'il est lu (même décision qu'`items.get`).
  - **Point 8, guide 13** (`docs/guide/13-comptes-equipe.md`, rubrique « Limites ») : une phrase pour (d) (« Poser un lien »), une
    pour (f) (« Lecture partielle d'un projet »), en plus de celle de (g) écrite au point 6. Essais qui lisent le guide (aide,
    `guide-*`, `cal-*`, `bao27-ecran`) : verts.

- 2026-12-01 — **Étape 1b et sa relance 1, moment C et intégration** : relecture indépendante de la relance 1 (niveau 3, Fable 5.2) « conforme avec réserves », aucun bloquant ; B1, B2, B3 de la relecture de 1b fermés (sondes Eve, Pia, Wil, `baselines.*` rejouées ; mutations d1, d2, d5, e1, g1, h1, h2, w1, f1 tuées). Intégrées dans `integ-d274c` (fusion de `1c0d3a4c8`, sans conflit). À l'intégration : 1b-R1-D1 et 1b-R1-D4 appliquées par la coordination (`bao24-contrat` l. 16 : aperçu avec `items.get` ; `bao-16-tableau-de-bord` l. 194 : `access.myPermissions` dans les lectures ; `bao22-pareto-ecran` l. 151 : `items.get` accordé ; 3 fichiers, 57 essais verts) ; guide 13, phrase de (g) : « un nom ou un montant » (m3). Demandes gardées pour une suite courte « 1b-suite » (inscrite aux étapes suivantes) : 1b-R1-D2 (fichier propre de l'aide « lit chaque élément »), 1b-R1-D3 (bouton de colonne grisé), 1b-R1-D5 (« N éléments » de la vue liste, total du résumé d'un projet), m1 (une source de lien non lue : même réponse « introuvable »). Limites écrites : m2 (envoi à un assistant refusé si une ligne d'élément est illisible, côté prudent), m5 (tri et boutons de colonne encore permis par l'API à un lecteur partiel : aucune donnée n'en sort), m6 (pas de mention sur le tableau de bord d'une copie à l'écran). Vérification complète à venir (g83). *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — **étape 3b, restitution de la session** (branche `claude/equipe-droits-3b`, depuis `49b297d88`). *(Session EQUIPE-DROITS 3b.)*
  - **UC** : UC-36, UC-08 (non « vérifiés » : relecture de niveau 3 au moment C attendue pour les deux refus neutres, D-267).
  - **Mots changés** [V] (aucune règle, aucun `allowed`, `outcome`, code, `details` changés) :
    - `src/core/access/decision.ts` (refus de `decide`) : « n’a pas la permission ${what} » → « n’a pas la permission « ${rule.label} » » ;
      `what` (l. 235) inchangé, donc « accordée » et « toujours permise » gardent le nom de méthode.
    - `src/backend/modules/access/service.ts` : `neutralReadMessage` sans « (méthode) » ; `neutralSourceMessage` et le message du
      fichier source non lu sans « (paramètre) » (paramètre de `neutralSourceMessage` renommé `_param`, appel inchangé).
    - `src/core/access/catalog.ts` : « (dérogation tracée) » → « (exception justifiée, tracée) » ; rien d'autre.
    - `src/renderer/features/access/PermissionsTable.tsx` : les quatre nombres écrits avec `plural` (import l. 7, voir 3b-D3).
    - Par conséquence, sans y toucher : « Écriture refusée pendant l’import : … » (`service-writes.ts`) et `phantomProjectMessage`
      suivent `decide` ; prouvé par l'essai d'import de Paul et par les attentes de `coord-d268-refus-projet` et `equipe-droits-1a-projet-fantome`.
  - **Essais nouveaux, rouges d'abord** [V] : `tests/integration/equipe-droits-3b-refus.test.ts` (4 ; rouges avant : « (items.create) »,
    « (items.get) », « (path) », « (items.create) » à l'import) ; `tests/unit/equipe-droits-3b-mots.test.ts` (3 ; 2 rouges avant, le
    troisième garde « accordée »/« toujours permise » inchangés) ; `tests/unit-web/equipe-droits-3b-apercu.test.ts` (2, rouges avant :
    « accordée(s) ») ; `tests/e2e/equipe-droits-3b-refus-ecran.spec.ts` (1, rouge avant : alerte avec « (items.create) »). Après : tous verts.
  - **Essais existants changés** (ancienne → nouvelle attente ; seulement le nom retiré) :
    - `access-recordings.test.ts` l. 217 : « « Préparer l’envoi d’un enregistrement » (recordings.previewSend) — élément introuvable… » → sans « (recordings.previewSend) ».
    - `integration/access.test.ts` l. 101 : `toContain('« Supprimer un objet » (items.delete)')` → `toContain('« Supprimer un objet »')` ;
      l. 106 : texte exact sans « (items.create) ».
    - `sec2c-journal.test.ts` l. 372 : sans « (items.get) » ; l. 396 (résumé du Journal) inchangée et verte.
    - `coord-d268-relance1-refus.test.ts` l. 146 (sans « (finance.setCapacity) »), l. 181 (sans « (${method}) »), l. 199 (sans « (shell.openPath) »).
    - `coord-d268-refus-element.test.ts` l. 45 (aide `neutralRead`, sans « (${method}) »), 158 (« (checklist.list) »), 183 (« (items.update) »),
      227 (« (history.list) »), 312 (« (connectors.get) »), 387 (« (items.delete) ») retirés ; l. 326 (résumé) inchangée.
    - `coord-d268-refus-projet.test.ts` l. 81, 87 (« (${method}) »), 102 (« (finance.budget) »), 110, 179, 197, 209 (« (items.create) ») retirés.
    - `coord-d268-relance2-fichier-source.test.ts` l. 68 : « le fichier source (${m.param}) dépend » → « le fichier source dépend ».
    - `equipe-droits-1a-projet-fantome.test.ts` l. 65 : sans « (${method}) ».
    - `acces-resume-projet-partiel.test.ts` l. 174, 278, 307 : sans « (items.get) ».
    - `tests/unit/access.test.ts` l. 284 : `toContain('« Créer un objet » (items.create)')` → `toContain('« Créer un objet »')`.
    - `tests/qualite/droits-interface.spec.ts` l. 48 : idem ; **non joué** (`playwright.config.ts` : `testDir: 'tests/e2e'`).
    - `tests/e2e/access.spec.ts` l. 143 : sans « (items.delete) » ; l. 74, 78, 182, 186 inchangées.
    - `tests/unit/aud-5-pluriels-plateforme.test.ts` l. 3 (commentaire) et l. 31 : l'exception `PermissionsTable.tsx` tombe.
    - `tests/e2e/w3-5-equipe-deux-postes.spec.ts` : `motsDeLaPersonne` relit tout l'écran (exception `.access-effective` et son
      commentaire retirés) ; aucun autre mot trouvé. `test.fixme` « Demande W3-5-A » retiré ; son attente
      (`not.toContainText(/\b[a-z]+\.[a-zA-Z]+\b/)`) est reprise telle quelle dans `equipe-droits-3b-refus-ecran.spec.ts` par Paul.
  - **Mutations** [V] (appliquées, essai relancé, fichier rendu ; `git status` propre après) : m1 à m8 toutes tuées
    (m1 : 3 rouges unit + intégration ; m2, m3, m4, m5 : 1 rouge chacune dans `equipe-droits-3b-refus` ; m6 : « accordée » ; m7 :
    `equipe-droits-3b-apercu` 2 rouges et `aud-5` « acces » ; m8 : `setStationPolicy`). m6 appliquée en changeant `what` (l. 235).
  - **Rejeu** [V], un seul vitest à la fois : 125 fichiers (`access*`, `acces-*`, `coord-d268-*`, `equipe-droits-*`, `sec2*`,
    `partage-projet*`, `aud-5-*`, `d235-*`, `bao4-droits`, `conn-m365-droits`, `d233-disque-sans-lettre`, `sync-conflicts`, unitaires,
    intégration et unit-web) : 1 233 réussis, 5 sautés, **4 rouges** : les quatre lignes de 3b-D1, non changées. `npm run typecheck` :
    sortie 0. `npm run lint:boundaries` : « conformes ». `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`
    sur les sept fichiers de la consigne : 17 réussis, 1 rouge au premier passage (mon essai 3b : la fenêtre de création restait ouverte
    après le refus, garde « Quitter sans enregistrer ? » ; corrigé dans l'essai, rejoué seul : vert). `access.spec.ts`, `w3-5` (10),
    `3a`, `sec2c-journal`, `team-setup`, `sec2b-import-dossier` : verts.
  - **Limites** : les messages « accordée » et « toujours permise » de l'aperçu gardent le nom de méthode (repère voulu, colonne
    « Capacité ») ; un refus peut encore nommer un type par sa clé (« type « risque » ») ou un objet par son identifiant
    (« accordée seulement sur l’objet … ») : des noms demanderaient une lecture de plus ; les refus de délégation, du point de
    synchronisation et d'une méthode absente du catalogue gardent le nom ; `ACCESS_NOTICES` non relus (étape 3c) ; guide non écrit
    (3b-D2) ; `tests/qualite` non joué ; `npm run verify` entier non lancé ; aucune recette Windows.
  - **Demandes** : 3b-D1 (quatre lignes rouges), 3b-D2 (guide), 3b-D3 (import de `plural`).

- 2026-12-01 — **étape 5** (UC-36, UC-18 ; D-274, réponse 27 ; passage CH-291) faite sur `claude/equipe-droits-5`, partie de `bfee00eef`.
  Lu : `CLAUDE.md`, la procédure de contrôle, la consigne et ses décisions (Q-5-1 à Q-5-4), CH-291. *(EQUIPE-DROITS, étape 5.)*
  - **Résultat vérifié — historique du lien (n° 1)** : migration `people.0003_account_links` (table `people_account_links` : `id`,
    `person_id`, `account_id`, `by_account_id`, `changed_at`, `linked` ; index `(person_id, id)`), ajoutée à `stationTables`. Une seule aide
    privée (`logLink`) écrit une ligne dans la transaction de `add` (lien automatique), `setAccount` (posé ; retiré ; changement de compte :
    retiré puis posé ; rien si même compte ou si déjà sans compte) et `merge` (personne gardée créée liée). `remove` efface les lignes ;
    `merge` les rattache à la personne gardée ; borne de 20 (`PERSON_ACCOUNT_LINKS_MAX`, `trimLinks`) à chaque écriture et après la fusion.
    `list()` ajoute `accountLinks` (lecture `readAccountLinks`, plus récent d'abord) seulement si le compte tient `people.setAccount`
    (décision à blanc `holdsList`, sans trace ; une erreur vaut « non » ; poste seul : oui). Aucun événement, aucune opération de
    synchronisation. `anonymize.ts`, `export.ts`, `access/**`, `sync/**`, `src/core/people/**` non touchés.
  - **Résultat vérifié — écran de la liste** : sous « compte de l'équipe », « liée par Paul, le … » (dernière ligne « posé » du compte lié)
    ou « lien posé avant cette version » ; « Historique du lien (N) » replié, aussi pour une personne aujourd'hui sans compte ; compte
    inconnu : « un compte qui n'est plus actif » ; un seul texte (`accountLinkText`) ; aucun `useQuery` nouveau ; champ absent : rien.
    **Lecture de la consigne, au plus prudent** : « liée par » n'est montré que sous « compte de l'équipe » (compte lié actif) ; pour un
    compte lié qui n'est plus actif, seul l'historique est montré.
  - **Résultat vérifié — avertissement au viseur (n° 6)** : `ownPersonMissing` (équipe, viseur, mode visa, `selfOf` sans personne) et
    `namedLikeCaller` (personne sans compte dont le nom ou une autre écriture est celui du compte) ; une seule comparaison (`namedLike`,
    employée aussi par `counts`) ; deux phrases mot pour mot dans `review.ts` ; écran : phrase une fois au-dessus du tableau
    (`validation-sans-personne`, `role="note"`), phrase de ligne (`validation-nom-du-compte`), gestes inchangés. Aucun refus nouveau.
  - **Guide 06** : quatre ajouts (qui lit l'historique ; ce qu'il garde, borne, effacement, lien ancien, poste plus ancien ; export
    anonymisé ; avertissement au viseur). Statut écrit : « livrée sur branche, vérifiée sur Linux ; non intégrée ».
  - **Limite vérifiée (poste plus ancien)** : `pendingMigrations` sans `people.0003_account_links` sur une base migrée lève
    `WORKSPACE_TOO_NEW` (essai) ; écrit au guide.
  - **Attentes changées volontairement** (ancienne → nouvelle) : `{ people: [], distinct: [] }` → `{ people: [], distinct: [],
    accountLinks: [] }` (`res-pers-personnes.test.ts` l. 44 et 59 ; `res-pers2-suite.test.ts` l. 230, et l. 233 avec le refus ;
    `tests/e2e/res-pers2-suite.spec.ts` l. 102 et 147 ; `tests/e2e/res-pers-personnes.spec.ts` l. 94) ; `stationTables` à trois tables →
    quatre (`res-pers-personnes.test.ts` l. 254, `res-pers2-suite.test.ts` l. 485) ; liste des migrations à deux → trois (l. 487).
    Recherche refaite au début (`toEqual`, `toStrictEqual` sur un rendu de `people.*`) : aucune autre égalité littérale ; une égalité
    entre deux réponses, trouvée au rejeu, n'est pas changée (C-5-1).
  - **Essais rouges d'abord** (sorties réelles) : `equipe-droits-5-historique` « Tests 13 failed (13) » ; `equipe-droits-5-viseur`
    « 4 failed | 3 passed (7) » (les trois verts d'avance sont des témoins : mode sans visa, poste seul, et la règle C1 déjà en place) ;
    `equipe-droits-5-visa-ecran` « 2 failed | 1 passed (3) » ; `equipe-droits-5-liste-ecran` « 4 failed | 2 passed (6) » ;
    `migrations-frozen` « 1 failed | 174 passed » (migration absente des listes) ; `sav-anon-inventaire` « 1 failed | 6 passed »
    (« Table nouvelle « people_account_links » »). L'e2e a été écrit après le code : sa capacité à rougir est montrée par deux mutations
    reconstruites (ci-dessous). Puis verts : 14/14 (un essai ajouté : poste plus ancien), 7/7, 3/3, 6/6, 175 passés, 7/7.
  - **Mutations** (chacune appliquée, constatée rouge, retirée) : (t1) `setAccount` sans ligne « posé » → « 7 failed » ; (t2) `add` →
    « 5 failed » ; (t3) fusion qui crée → « 1 failed » ; (t4) délier simple → « 4 failed », délier avec ancien nom → « 1 failed » ;
    (t5) ligne au même compte → « 1 failed » ; (t6) nom à la place de l'identifiant → « 6 failed » ; (t7) historique à tout lecteur →
    « 1 failed » ; (t8) changement sans « retiré » → « 1 failed » ; (t9) lignes gardées au retrait → « 1 failed » ; (t10) borne à
    l'écriture → « 1 failed », borne après fusion → « 1 failed » ; (t11) lignes de l'absorbée effacées → « 2 failed », laissées
    orphelines → « 2 failed » ; (t12) « retiré » sans lien → « 1 failed » ; (v1) → « 3 failed » ; (v2) → « 2 failed » ; (v3) →
    « 1 failed » ; (v4) toute personne sans compte → « 3 failed », personne liée du même nom → « 1 failed », autre écriture ignorée →
    « 1 failed » ; (v5) gestes retirés → « 1 failed » ; (v6) phrase du haut sans drapeau → « 1 failed », phrase de ligne sans drapeau →
    « 2 failed » ; écran de la liste : « liée par » sans le champ → « 1 failed », ligne « retiré » prise pour « posé » → « 1 failed »,
    historique vide montré → « 2 failed », historique déplié → « 1 failed ». E2E, produit reconstruit : `ownPersonMissing` jamais posé →
    « 1 failed » (avertissement absent) ; `accountLinks` jamais rendu → « 1 failed » (« liée par » absent). Sources rendues, produit reconstruit.
  - **Rejeu** (une seule exécution de vitest) : `res-pers*`, `bao4-*`, `cal-personnes*`, `equipe-droits-5*` (5, 5a, 5b), `sav-anon-*`,
    `migrations-frozen`, `ia-anon-etape1`, `bao8-ressources`, `bao8-mots-outil`, `cal-mots-depart`, `bao26-nivellement` : « Test Files
    2 failed | 69 passed (71) ; Tests 2 failed | 940 passed | 1 skipped (943) ». Les deux rouges : `bao4-fusion` essai 7 (C-5-1, dû à
    cette étape, non corrigé : fichier d'un autre) et `cal-personnes-api` (C-5-7, aléatoire, sans lien ; seul : 10/10). `npm run
    typecheck` : sortie 0. `npm run lint:boundaries` : « conformes ». `node scripts/build.mjs` : « Build terminé ».
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `equipe-droits-5-parcours`, `bao4-visa-equipe`, `bao4-note-visa`,
    `bao4-temps`, `equipe-droits-5b-fusion`, `res-pers-personnes`, `res-pers2-suite` : « 13 passed (1.1m) ». Deux captures relues
    (`equipe-droits-5-01-viseur-sans-personne`, `equipe-droits-5-02-historique-du-lien`).
  - **Limites** : un lien vers un **autre** compte que le sien n'est pas détecté (Marc relié par erreur à la personne d'un autre) ;
    historique borné à 20 lignes par personne et effacé avec elle ; le nom d'un compte est relu à l'affichage (un compte renommé change les
    lignes anciennes à l'écran ; un compte désactivé devient « un compte qui n'est plus actif ») ; liste et historique propres au poste ;
    dans l'export anonymisé, la date du lien et l'identifiant du compte qui exporte restent ; un lien posé avant cette version n'a pas de
    ligne ; `bao4-fusion` essai 7 rouge tant que C-5-1 n'est pas tranchée ; contrôle automatique ciblé non abouti (C-5-8) ; Windows non
    vérifié ; aucun essai sur deux vrais postes ; **rien n'est intégré** : pas de moment C.
  - **Demandes** : C-5-1 à C-5-8 (« Demandes au coordinateur »). Registre : fonctions `UC36.lien-personne-historique` et
    `UC18.viseur-sans-personne` livrées sur branche, à inscrire par la coordination. *(EQUIPE-DROITS, étape 5.)*

- 2026-12-01 — **Étapes 3b et 5, moment C et intégration** : 3b relue (niveau 1, Opus 5.5) « conforme avec réserves » ; étape 5 relue (niveau 3, Fable 5.2) « conforme avec réserves », aucune fuite (historique lu seulement par qui tient `people.setAccount`, aucun nom rangé, borne de 20, suit la fusion, effacé avec la personne ; Journal et synchronisation : rien ; export anonymisé : comptes remplacés). Intégrées dans `integ-d274c` (deux conflits de fiche résolus en gardant les deux côtés). À l'intégration, par la coordination : 3b-D1 (quatre attentes de refus recalées : `coord-d268-refus-element` l. 163 et 252 avec garde négative, `access-recordings` l. 181, `access-review-m2` l. 115, qui garde le refus du fichier source) ; 3b-D2 (phrase du guide 13 et ligne de `CAPTURES_A_RELIRE`) ; 3b-D3 et C-5-6 ratifiés au registre ; C-5-1 (`bao4-fusion` l. 313 : clé `at` masquée) ; C-5-2 (deux lignes au journal des contrats) ; C-5-3 (empreinte de `people.0003_account_links` vérifiée par `migrations-frozen`) ; C-5-7 (`cal-personnes-api` l. 204 : identifiants retirés avant la recherche d'une date). Sept fichiers d'essais rejoués : 229 réussis, 0 échec. Restent : C-5-5 (libellés de reprise de `sync/recovery-fields.ts`, au titulaire de `sync/**`, non urgent) ; limite de l'étape 5 (la borne peut retirer la ligne « posé » du lien en cours après une fusion chargée : l'écran dit alors « lien posé avant cette version » ; correction prudente à une suite courte : la borne ne retire jamais la dernière ligne « posé » du compte lié). *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — **Vérification g83 sur `2fe530fcc` : 11 essais rouges, tous des attentes d'essais, aucune régression du produit** (diagnostic par quatre agents, chacun rejoué seul sous le verrou, commit en cause retrouvé). Attentes changées volontairement par la coordination (annonce P-6 aux titulaires ; ancienne → nouvelle) : (1) 3b, refus sans nom de méthode : `extensions-schedule` (« extensions.run » → « Exécuter une extension », garde négative), `connectors-references-uniques` (« items.transition » → libellé, garde négative), `changements-report-budget` (« items.create » → libellé) ; (2) 1b, fuite D23 fermée : `coord-d268-relance5-budget` (2 essais : [Licences, Matériel] → [Licences]), `connectors-compte-partiel` (l'élément caché pris sous le compte de la propriétaire ; la liste de Coline est [Visible] ; toutes les assertions du connecteur inchangées et vertes) ; (3) relance 1 de 1b, une lecture de plus dans la page d'un projet (`useReadsEachItem`) : `ux-lecture-limitee` (3 essais : ordre des états simulés recalé ; essai de garde ajouté : « jamais « Chargement… » » quand la lecture de chaque élément échoue ou répond). `c1-resume-ia` et `documents-export-vues` : délais dépassés sous charge, verts seuls 3 fois sur 3 (5 à 7 s). Huit fichiers rejoués : 92 essais verts. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — **Étape 1b-suite, exécution** (branche `claude/equipe-droits-1b-suite`, partie de `6cfcf8dac` ; passage CH-293 ; UC-08,
  UC-16, UC-21, UC-36). Décisions de la coordination appliquées, **à signaler au propriétaire** : (i) poser un lien exige de lire la
  source ; (j) les compteurs d'un projet lu en partie ne comptent que les éléments lus ; (k) gestes de colonne réservés à qui lit
  chaque élément ; (m6) mention sur la carte du projet. Aucune règle de droits ajoutée hors de ces décisions. Légende : [V] vérifié
  par une commande exécutée, [L] lu dans le code. *(EQUIPE-DROITS, étape 1b-suite.)*
  - **Début** : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` : « aucun chevauchement trouvé » [V].
    Numéros de ligne de la consigne relevés sur `6cfcf8dac` : tous exacts [V], sauf deux précisions : `CardAutomations.tsx` est dans
    `features/projects/` (pas dans `views/`) ; la phrase du guide 07 l. 10 porte « ou son projet » **deux fois** (les deux corrigées).
  - **Attentes relevées avant d'écrire** [V, `grep`] : « L’élément source doit appartenir » : un seul essai, `tests/integration/
    links.test.ts` l. 59 (poste seul, source lue : inchangée, vert) ; `counts` sur un rendu de `projects.list` : 59 fichiers d'essai
    citent les deux mots, rejoués (voir « Rejeu ») ; « éléments » de la vue Liste : aucun essai n'attendait le texte du nombre ; listes d'appels
    exactes d'un écran qui rend `ListView` ou `AutomationsDialog` : aucune touchée. `tests/integration/acces-resume-projet-partiel.test.ts`
    : aucune attente à changer (vert, non modifié).
  - **Lecteurs de `counts` d'un résumé de `projects.list`** [L, `grep`] : `ProjectsPage.tsx` (cartes) et `ProjectMarks.tsx` (favoris,
    récents) — leur sortie change pour un lecteur partiel, c'est voulu (j), et la carte le dit (m6). Les autres appelants de
    `projects.list` de l'interface (rappels, « Mon travail », réunions, feuilles de temps, imports, connecteurs, extensions, membres,
    corbeille, journal, partage, navigation) ne lisent que l'identifiant, le nom, le statut ou la marque de copie : sortie inchangée.
    Côté serveur, aucun module n'appelle la méthode `projects.list` : le portefeuille, les ressources et l'export de sauvegarde lisent
    le noyau (`session.projects.list()`), sans passer par le filtre — inchangés. Aucun appel imbriqué dont la sortie change : rien à
    essayer de plus.
  - **Point 1 (1b-R1-D2)** — `src/renderer/features/projects/reads-each-item.ts` (nouveau) : `readsEachItem`, `useReadsEachItem`,
    `readItemCountLabel` déplacés tels quels (la phrase « rangée ici faute… » retirée) ; neuf imports changés ; aucune réexportation.
    Essai `tests/integration/equipe-droits-1b-suite-aide.test.ts` (5, lecture des sources). **Rouge d'abord** : 4 rouges. **Vert** :
    5 sur 5 ; `equipe-droits-1b-r1-ecrans` (intégration et écran) verts, chemins seuls changés. Mutation (a1) réexportation par
    `use-sort-state.ts` : 1 rouge, retirée. Le commentaire de `analyses/data.ts` reste vrai : non touché.
  - **Point 2 (1b-R1-D3)** — `blockedOf(spec, rights, writable, partial = false)` : même condition et même phrase que l'aperçu ;
    `AutomationsUi.partial` ; `AutomationsDialog.tsx` l. 131 le passe. Essai `tests/unit-web/equipe-droits-1b-suite-ecrans.test.ts`
    (6 pour ce point, dont le rendu de la vraie fenêtre). **Rouge d'abord** : 2 rouges. **Vert** : 6 sur 6. Mutations : (b1) ligne
    retirée, 2 rouges ; (b2) grisé sans `partial`, 3 rouges ; (b3) `ui.partial` non passé, 1 rouge ; retirées. « Aucun appel
    `automation.beginRun` » : le bouton est désactivé (rendu et e2e) ; l'appui lui-même reste refusé par la garde de la relance 1.
  - **Point 3 (1b-R1-D5 (1))** — `views/ListView.tsx` : `useReadsEachItem(ctx.project)` ; le nombre est celui de la copie, sinon rien
    tant que l'aide n'est pas lue, puis `readItemCountLabel` (repère `list-item-count` ajouté). Essai `tests/unit-web/
    equipe-droits-1b-suite-liste.test.ts` (5, rendu de la vraie vue, aide et lectures données). **Rouge d'abord** : 5 rouges.
    **Vert** : 5 sur 5. Mutations : (l1) sans l'aide, 3 rouges ; (l2) `null` tenu pour « oui », 1 rouge ; retirées.
  - **Point 4, décision (i)** — `core/links.ts`, `create` : après la lecture de la source et **avant** celle de la cible, la garde de
    (d) appliquée à la source (`opts.targetRead`, `attachmentCheckedHere`, `decidedForCaller`, `designatedObject`), refus
    `notFound('Élément', fromId)`. Essai `tests/integration/equipe-droits-1b-suite-liens.test.ts` (9). **Rouge d'abord** : 5 rouges
    (source de « Secret » : `VALIDATION` « doit appartenir au projet du lien » ; action de Bruno : lien posé ; source non lue et cible
    inconnue : identifiant de la cible ; rejeu au point : appliqué ; appel imbriqué : lien posé). **Vert** : 9 sur 9 ; `links.test.ts`
    et `equipe-droits-1b-r1-liens` verts. Mutations : (s1) contrôle retiré, 5 rouges ; (s2) réponse `VALIDATION`, 5 rouges, et
    `FORBIDDEN`, 5 rouges ; (s3) contrôle après la lecture de la cible, 1 rouge ; (s4) contrôle sans `opts.targetRead`, 1 rouge ;
    retirées.
    - **Écart dit** : l'essai « Ida accepte une proposition dont elle ne lit pas l'élément créé » ne peut pas exister — l'acceptation
      exige déjà de lire l'élément tel qu'il sera écrit (refus `FORBIDDEN`, témoin dans l'essai) ; de même, inscrire un point à
      l'ordre du jour exige de lire la réunion (témoin Zoé). Aujourd'hui, aucun appel interne ne pose donc un lien dont le compte ne
      lit pas la source [V]. (s4) est tuée autrement : pendant un appel d'Eve, le noyau pose lui-même le lien **sans l'option**
      (appel interne monté dans l'essai) — posé, comme avant. Les deux chemins réels (acceptation par Ida, ordre du jour par Ada)
      restent essayés : liens posés, inchangés.
    - « Appel par une extension » : aucun module (extension, assistant) n'appelle `links.create` aujourd'hui [L] ; l'essai passe par
      l'appel imbriqué d'un contexte de module (`ctx.app.call`), qui est leur seul chemin : refusé de même.
  - **Point 5, décision (j)** — `access/service.ts` : aide privée unique `readCounts` (tirée de la boucle de `partialSummary`, qui
    l'emploie) ; cas `projects.list` : pour un projet lu par « Lire un projet » (supprimé compris), si le compte ne lit pas tout
    sans condition (`readsEveryItem`), `counts` recompté sur `readableItemsOf`, le reste inchangé ; notice « Listes filtrées » :
    « lisibles : nombres des seuls éléments lus ». Essai `tests/integration/equipe-droits-1b-suite-resume.test.ts` (8). **Rouge
    d'abord** : 6 rouges (Pia recevait les nombres des 10). **Vert** : 8 sur 8. Mutations : (c1) recompte retiré, 6 rouges ; (c2)
    sans le raccourci, 1 rouge (compteur des lectures) ; (c3) projet sans élément lu retiré, 3 rouges ; (c4) fiche réduite, 2 rouges ;
    retirées. **Charge** [V] : 20 projets de 500 éléments, lecteur « @moi » : `projects.list` en 70 ms (borne : 1 s) ; lecteur sans
    condition : 0 décision par élément, 0 lecture d'éléments.
    - Copie partielle : cas non touché (`copies`, branche distincte du filtre) ; prouvé par le rejeu de `copies-*` et `partage-*`,
      sans essai nouveau. Invité : écart dit en 1b-S-D3 (compté en moins, jamais en plus).
  - **Point 6** — guide 13, rubrique « Limites » : « Poser un lien » (source et cible) et « Lecture partielle d'un projet » (vue
    Liste, boutons grisés, gestes de colonne, liste des projets et sa carte) ; guide 07 l. 10 : « ou son projet » retiré (deux fois),
    « lire seulement son projet ne suffit plus » ajouté.
  - **Point 7, décision (k)** — `wholeColumnGestures` (`reads-each-item.ts`) ; `views/KanbanView.tsx` : le menu de colonne et les
    trois confirmations passent par elle. Essai (5, même fichier d'écran). **Rouge d'abord** : 5 rouges. **Vert** : 5 sur 5.
    Mutations : (k1) un geste laissé ouvert, dans l'aide (3 rouges) et dans l'écran (1 rouge) ; (k2) refusé aussi à Léa, 1 rouge ;
    retirées. Phrase : celle du tri, inchangée (demande 1b-S-D2).
  - **(m6)** — `CARD_PARTIAL_READ` (`reads-each-item.ts`) ; `ProjectsPage.tsx` lit l'aide pour chaque projet montré, après les
    lectures existantes, sans trace ; `ProjectMarks.tsx` : propriété facultative `readsEachOf`. Carte : « … (éléments que vous
    lisez) » ; aucun nombre avant la réponse de l'aide ; copie inchangée. Essai (5, même fichier d'écran). **Rouge d'abord** :
    3 rouges. **Vert** : 5 sur 5. Mutation (k3) mention retirée, dans les blocs (1 rouge) et dans la page (1 rouge) ; retirée.
    Coût dit : une lecture de l'aperçu des droits par projet montré (hors équipe : une lecture de l'état de l'espace par projet).
  - **E2E** — `tests/e2e/equipe-droits-1b-suite-lecteur-partiel.spec.ts` (1 parcours : propriétaire inchangé, puis Wil : vue Liste,
    menu de colonne, bouton grisé avec sa phrase, carte du projet). Écrit après le code (écart dit) ; **vert** sur le produit
    construit ; rejoué **rouge** sous cinq mutations, une à la fois, application reconstruite : (l1), (b1), (k1), (k3), (c1) ;
    retirées, application reconstruite.
  - **Rejeu vitest** [V] : toute la suite en un seul passage (`npx vitest run`, 49 min), ce qui couvre les motifs de la consigne :
    2 126 fichiers, 2 115 verts, 5 ignorés, **6 rouges** ; 24 583 essais, 24 443 verts, **9 rouges**. Les 9 rouges, tous dans des
    fichiers d'autres chantiers, non modifiés : **1 dû à cette étape**, voulu par (i) (`acces-rattachement-reunion` l. 313, demande
    1b-S-D6) ; **8 déjà rouges sur `6cfcf8dac`**, rejoués avant tout changement (`ux-lecture-limitee` 3, 1b-S-D1 ; quatre autres
    fichiers, 5 essais, 1b-S-D7). `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes.
  - **Rejeu e2e** [V] : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur onze fichiers
    (`equipe-droits-1b-suite-lecteur-partiel`, `equipe-droits-1b-r1-lecteur-partiel`, `tranche1`, `view-columns`,
    `uc08-lecture-limitee`, `portfolio`, `portfolio-export-vsdx`, `t11-boutons`, `t11-echeance`, `t11-repetition`,
    `t9-favoris-recents` — ce dernier ajouté parce qu'il lit les nombres de la carte d'un projet) : **21 verts sur 21** (2,6 min),
    aucun rejoué, sur l'application construite sans mutation. Linux seulement.
  - **Limites** : (1) gestes de colonne, tri et boutons : gardes d'écran seulement, l'API les permet encore (m5) ; (2)
    `PARTIAL_READ_DASHBOARD_NOTE` reste dans `core/finance/earned-value.ts` (m4, BAO-24) ; (3) la carte ne dit pas son total, et son
    nombre « en retard » est lu ailleurs (1b-S-D5) ; (4) invité : compteurs en moins (1b-S-D3) ; (5) la phrase du tableau ne nomme
    pas les trois gestes (1b-S-D2) ; (6) Windows non essayé ; (7) rien n'est « intégré » sans le moment C.

- 2026-12-01 — **Étape 2 (n° 14, n° 15, n° 24), session de l'étape, branche `claude/equipe-droits-2`** (partie de `6cfcf8dac`). UC-08,
  UC-18, UC-21 ; UC-20 en raccord. Aucun UC clos ; rien n'est « intégré » sans le moment C. *(EQUIPE-DROITS, étape 2.)*
  - **Début, procédure** : `git fetch --all --prune` fait. Contrôle automatique `node scripts/controle/check-overlaps.mjs --chantier
    EQUIPE-DROITS` : **non abouti** (arrêt « JavaScript heap out of memory » après 5 minutes, 510 branches non intégrées) —
    vérification automatique incomplète, voir 2-D5. Contrôle ciblé à la main (`git diff HEAD...<branche>` sur mes neuf fichiers,
    branches `claude/equipe-droits-*`) : `equipe-droits-3b` change 4 lignes d'`access/service.ts` (les siennes), `equipe-droits-5`
    le guide 06 (ses lignes) ; aucune autre branche de la famille ne touche mes fichiers.
  - **Commits** (un par point) : `bba4f48d4` point 1 ; `afd5a50c9` point 2 ; `ed5b92483` point 3 ; `3778b6f68` point 5 ;
    `b5a73b646` point 6 ; puis guides et journal (points 4, 7, 8).
  - **Point 1, matrice de parité** (`tests/integration/equipe-droits-2-parite.test.ts`, 17 essais) : réponse de chaque copie relevée
    sur la tête, **avant tout changement de code**, figée en littéraux. Comptes de la consigne, plus quatre ajoutés pour les cas
    limites : Liv (chaque élément vivant, un par un ; pas l'action supprimée), Tom et Tor (projet « Abîmé », qui a une fiche
    illisible), Rex (règle remplie par une cible sans valeurs) ; plus « aucun compte » et « mode individuel ». Colonnes : Travaux
    vivants, Travaux supprimés compris, Alpha vivants, Alpha supprimés compris, Vide, Abîmé. Les attentes n'ont pas changé depuis ;
    seules les sondes des copies 2 et 3 ont suivi le code au point 2 (elles appellent l'aide avec les options des neuf appels).
    **Aucune réponse n'est passée de « non » à « oui », aucune de « oui » à « non »** : matrice verte à chaque commit.
    Écarts entre les copies, tels que relevés sur la tête (aucun n'est aligné ; rendus à la coordination, 2-D2) :

    | Écart | Copie 1 (`readsWholeProject`, PIL) | Copies 2 et 3 (`readsAllItems`, `readsAllLiveItems`) | Copie 4 (`readsEachItem`, points d'avancement) |
    |---|---|---|---|
    | Fiche du projet (`projects.get`) : Zoé sur Travaux ; Léa, Pia, Tia, Uma, Ugo sur « Vide » | exigée : non | non exigée : oui | non exigée : oui |
    | Lecture dérivée « invité » : Uma sur Travaux | comptée : oui | non comptée : non | comptée : oui |
    | Fiche illisible, lecteur par type (Tom sur « Abîmé ») | lue : oui | jamais lue : non | jamais lue : non |
    | Fiche illisible, lecteur sous règle (Tor sur « Abîmé ») | **lève une erreur** (la fiche est relue pour la règle) | non | non |
    | Fiche illisible, lecteur sans condition (Marc, Nadia sur « Abîmé ») | oui (raccourci) | non (les appelants ont leur raccourci avant, sauf la ligne du portefeuille, qui ne connaît que la portée « projet ») | oui (raccourci) |
    | Projet vide | oui si la fiche est lue | oui pour tout compte, même nul ou désactivé | oui pour tout compte choisi |
    | Mode individuel | oui | réponse du compte nul (non, sauf projet vide) ; jamais atteintes hors équipe par le filtre des réponses | oui |
    | Éléments supprimés (Liv) | ne connaît que les vivants | sur demande : non | sur demande : non |

    Ugo (invité de la seule réunion) : non pour chaque copie (il ne lit pas les actions). Paul (désactivé) : non, sauf le « oui » des
    copies 2 et 3 sur le projet vide ; la copie 4 ne se pose pas (un compte désactivé n'est jamais choisi sur un poste).
  - **Point 2, une seule aide** (`access/service.ts`) : `readsWholeProject(account, projectId, options)` avec `withDeleted`, `card`
    (consigne), et deux options de plus, nécessaires pour que chaque appel garde sa réponse d'avant (Q-2-5, forme du bloquant B1) :
    `derived: false` (permissions ordinaires seules, comptées par `readableItemsOf` ; ni lecture dérivée, ni raccourci) et `strict`
    (avec les lectures dérivées, une fiche illisible n'est jamais lue). `readsAllItems` et `readsAllLiveItems` retirées ; leurs neuf
    appels appellent l'aide avec `{ card: false, derived: false }` (et `withDeleted: true` pour six). Les deux appels de PIL
    (`FULL_VIEW_WRITES`, aperçu) sont inchangés. Une seule fonction, mais **deux lectures des éléments selon l'option** (celle de la
    consigne : « les neuf appels gardent `readableItemsOf`, `readsWholeProject` garde `itemReader` ») : la fusion en une seule
    lecture demande une décision (2-D2). Tableau des copies :

    | Copie | Avant | Après |
    |---|---|---|
    | 1 `readsWholeProject` (2 appels) | fonction propre | l'aide, sans option |
    | 2 `readsAllItems` (6 appels) | fonction propre | retirée ; l'aide, `{ card: false, derived: false, withDeleted: true }` |
    | 3 `readsAllLiveItems` (3 appels) | alias de 2 | retirée ; l'aide, `{ card: false, derived: false }` |
    | 4 `readsEachItem` des points d'avancement (3 appels) | corps propre, décisions à blanc élément par élément | un appel `checkServiceWrite` avec `everyItem` : l'aide, `{ card: false, strict: true }` |
    | 5 recette par type de REGEN (`documents/service.ts`) | — | non touchée (tranche REGEN-P) |

    Preuve que les neuf appels gardent la lecture ordinaire : essai sur l'API réelle (`equipe-droits-2-chaque-element`, historique) —
    l'attribution d'un rôle sur le projet n'est rendue qu'au lecteur de tout le projet : Tia la reçoit, Uma non, alors que l'aide
    répond « oui » à Uma avec les lectures dérivées.
    `tests/integration/equipe-droits-1b-charge.test.ts` l. 127 : **attente non changée**. La consigne prévoyait de la recaler
    (« `portfolio.dependencies` appelait `readsAllItems` ») ; relevé sur la branche : l'espion de `readsWholeProject` compte toujours
    0 appel pour ce parcours, l'essai est vert sans modification.
  - **Point 3, l'aide atteinte par les modules** : champ `ServiceWriteTarget.everyItem?: 'live' | 'withDeleted'`
    (`src/backend/modules/types.ts`) ; branche d'`authorizeServiceWrite` avant la branche de lecture — mode individuel : oui ;
    autre méthode qu'`items.get` ou cible sans projet : refus ; rejeu reçu qui couvre le projet : oui, décidé d'abord ; sinon la
    réponse de l'aide, sans trace. Corps de `readsEachItem` (`reports/service.ts`) remplacé par ce seul appel ; ses trois appels
    inchangés. Essai `equipe-droits-2-chaque-element` (7 essais) : Léa, Tia, Nadia, Uma oui ; Wil, Pia, Eve non ; Liv oui sur les
    vivants, non supprimés compris ; aucune ligne `access.denied` de plus ; point d'avancement de Tia : portée « tout le projet »,
    de Wil : ses types. Cas sans réponse d'avant, choisi au plus prudent : un compte nul ou désactivé reçoit « non », même sur un
    projet vide (avant, la copie 4 ne décidait que pour le compte choisi sur le poste, toujours actif).
  - **Point 4, ce qui reste hors de l'étape** :

    | Fichier | Lignes (tête de la branche) | Recette | Suite |
    |---|---|---|---|
    | `src/backend/modules/documents/service.ts` | `readsType`, `readsEach`, `assertReadsEveryUsedItem`, `readsItem` (constat de la consigne) | par type, pour REGEN | tranche REGEN-P (tableau « Étapes suivantes », déjà inscrite) |
    | `portfolio/reads.ts`, `imports/reads.ts`, `extensions/reads.ts`, `timesheets/reads.ts`, `backup/audit.ts`, `imports/service.ts`, `connectors/service.ts`, `providers/contexts/project.ts`, `project-copy/project-copy-run.ts` | constat de la consigne | critère « sans condition », plus étroit | inchangés : les remplacer par « chaque élément » élargirait des lectures (règle, jamais ici) |
    | `src/core/finance/earned-value.ts` (`wholeProjectReadable`) | constat de la consigne | prédicat unique des écrans | inchangé ; son fichier propre : étape 1b-suite |
    | `src/backend/modules/access/service.ts`, commentaire de `readableItemsOf` (l. 3474) | une ligne | cite encore `readsAllItems`, retirée | hors de mes lignes : 2-D3 |

  - **Point 5, export du budget** (`finance/budget-export.ts`) : avant chaque `history.list`, décision à blanc de `history.list` sur
    la ligne lue (`session.checkServiceWrite`, sans trace ; cible lue en base, comme les points d'avancement) ; refusée : aucun appel,
    la ligne vaut `null` (phrase de la ligne) ; accordée : appel comme avant (`readOverrunLine`). `src/core/finance/**` et
    `call-context.ts` non touchés. Essai `equipe-droits-2-export-historique` (3 essais). Rouge d'abord sur l'ancien code : Wil
    « expected 1 to be +0 » (un refus inscrit), compte sans historique « expected 2 to be +0 » (deux appels) ; vert ensuite.
    Parité vérifiée sur l'ancien code comme sur le nouveau, pour Wil, Léa, un compte sans historique et un lecteur de « Frais »
    seule : décision à blanc accordée si et seulement si l'appel réel rend une liste — aucun écart.
    **Conséquence hors de mes lignes (2-D1)** : deux essais de `tests/integration/bao8-espace-depassements-droits.test.ts` (BAO-8)
    sont **rouges sur la branche**, parce qu'ils attendent les refus inscrits que ce point retire. Fichier non modifié.
  - **Point 6, marque du portefeuille** (Q-2-3) : `filterPortfolioOverview` garde `paidOverrunKind` (calculé par le module sur les
    seules lignes lues), vide toujours `alerts`, pose `partialRead: true` ; contrat `PortfolioBudget.partialRead?: true` et
    commentaire de `paidOverrunKind` recalé ; écran : « Lignes que vous lisez » sous les montants et « (lignes que vous lisez) »
    dans le libellé lu ; export : « <marque> (lignes lues) » ou « — (lignes lues) ». Essais `equipe-droits-2-portefeuille-marque`
    (5 essais) et `equipe-droits-2-marque-ecran` (3 essais, unit-web) ; `tests/unit-web/bao8-portefeuille-marque.test.ts` vert sans
    modification. Attentes changées volontairement (lignes nommées par CH-294 (e)) :

    | Essai | Ancienne attente | Nouvelle attente |
    |---|---|---|
    | `bao8-portefeuille-marque` (intégration), « ligne lue en dépassement » | `paidOverrunKind` nul | `paid_overrun_optional`, `partialRead` vrai |
    | même fichier, « ligne non lue » | budget sans `partialRead` | même budget, `partialRead: true` (`paidOverrunKind` reste nul) |
    | même fichier, « lecteur partiel d'une ligne à cause obligatoire » | `paidOverrunKind` nul ; ni « paid_overrun » ni « à expliquer » dans la ligne | `paid_overrun`, `partialRead: true` ; pas de « à expliquer » (aucun texte d'alerte) |
    | même fichier, export du lecteur partiel | cellule « — » ; aucun mot de la marque dans le classeur | « Dépassement du commandé (lignes lues) » pour sa ligne lue ; aucun mot de la marque de la ligne non lue |
    | `coord-d268-relance3-portefeuille` l. 195 | budget sans `partialRead` | même budget, `partialRead: true` |

    **Limite écrite (Q-2-3)** : `partialRead` dit qu'au moins un élément vivant du projet n'est pas lu (présence seule). Le champ
    n'est posé que si le budget s'applique au projet.
  - **Point 7 (1c-D2)** : rien de construit ; `tests/unit/partage-projet.test.ts` rejoué, inchangé et vert (rejeu ci-dessous).
  - **Point 8, guides** : guide 06 (phrase de l'écran gardée, l'export n'inscrit aucun refus) ; guide 07 (marque d'un lecteur
    partiel avec « Lignes que vous lisez » ; export « (lignes lues) »). Chaque phrase dit « branche `claude/equipe-droits-2`, pas
    encore intégré ».
  - **Mutations** (chacune appliquée, essai relancé et constaté rouge, fichier rendu) : u1 (`withDeleted` ignoré) : tuée par Liv ;
    u2 (fiche non exigée par défaut) : tuée par Zoé et cinq autres lignes de la matrice ; u3 (`everyItem` ignoré) : 6 essais
    rouges, dont Tia ; u4 (`everyItem` accepté pour une autre méthode) : 1 ; u5 (un des neuf appels passé à la lecture dérivée) :
    tuée par Uma (historique) ; u6 (décision à blanc retirée de l'export) : 2 ; u7 (toujours refusée) : 2 ; u8 (`paidOverrunKind`
    remis à nul) : 4 ; u9 (`partialRead` posé pour un lecteur de tout le projet) : 1 (Léa) ; u10 (mention absente de l'écran) : 2 ;
    u11 (module : lignes non lues comptées) : 4.
  - **Rejeu** (un seul vitest : `npx vitest run equipe-droits- acces- access coord-d268- /sec pil- bao-7- report bao8- bao24- bao-16-
    portfolio history links partage-projet migrations-frozen phases close baselines guide`) : 265 fichiers, 3 141 essais —
    **3 128 verts, 5 rouges, 8 sautés**. Les 5 rouges, dans 3 fichiers hors de mes lignes, non modifiés :
    2 de `bao8-espace-depassements-droits` (effet voulu du point 5, 2-D1) ; 1 de `sec2a-portefeuille-totaux` (effet du point 6,
    2-D8) ; 2 de `coord-d268-relance5-budget`, **déjà rouges sur la tête de départ** (2-D9). `npm run typecheck` : 0 erreur ;
    `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
    `node scripts/build.mjs` : terminé (code 0) ; puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --trace off` sur les
    dix fichiers `bao8-*`, `portfolio*` et les deux `bao-7-portefeuille`, `bao-16-portefeuille` : **13 verts sur 13** (1,1 min).
    Ces e2e passent par l'écran du portefeuille et les exports, mais **aucun ne joue un lecteur partiel** : la mention « Lignes que
    vous lisez » n'est prouvée que par l'essai d'écran (rendu statique) et par l'API réelle, pas sur le produit assemblé.
  - **Limites** : (1) l'écran du budget inscrit encore au plus un refus par ligne et par minute (Q-2-2, suite à T2a) ; (2) REGEN et
    les critères « sans condition » non touchés ; (3) l'aide a quatre options et deux lectures des éléments : les écarts de la
    matrice sont gardés, pas alignés ; (4) `partialRead` révèle la présence d'un élément non lu ; (5) contrôle automatique des
    chevauchements non abouti (2-D5) ; (6) trois essais hors de mes lignes rouges sur la branche par l'effet des points 5 et 6 (2-D1, 2-D8), deux autres déjà rouges avant (2-D9) ; (7) le journal des contrats
    (`docs/CONTRACTS.md` § 8) n'est pas écrit : lignes proposées en 2-D6 ; (8) non vérifié sous Windows ; (9) la mention d'écran du lecteur partiel n'a pas d'e2e.

## Étape S0, relance 1 (relecture du moment C, moment A, ORCH)

- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « prête avec corrections », aucun bloquant de fond ;
  onze corrections reprises ci-dessous (exemple de B2 rectifié, phrases à cheval sur deux lignes, points d'insertion de B4 et B5,
  restes de m6, m1, m8 et m10 précisés, trois oublis du point 1). *(Orchestrateur, moment A, D-276.)*

- Relecture indépendante du moment C de S0 (niveau 3, Fable 5.2, tête `9808cb90e`) : « **à corriger** », corrections de texte
  seulement, le modèle est fidèle à D-275. Cinq bloquants (B1 poste ancien, B2 proposition calculée, B3 `null` à deux sens, B4 règle
  automatique qui archive, B5 profils que le propriétaire d'un projet peut donner) et dix mineurs, repris ci-dessous mot pour mot.
  Rapport : `momentC-s0.md` (coordination). *(Orchestrateur, moment A, D-276.)*
- **Réponses du propriétaire (D-276, 2026-12-01)** aux trois questions du § 7.1 : (1) « Oui, quelques exemples » ; (2) « Il perd la
  suppression (Recommandé) » ; (3) « Suppression (Recommandé) ». Lecture de la coordination (réversible, signalée) : les profils
  d'exemple sont des profils ordinaires, ni système ni verrouillés, créés à l'installation et à la conversion d'un espace existant,
  changés ou supprimés par l'administrateur comme les autres, jamais recréés seuls une fois supprimés ; « Contributeur » =
  Modification sur Tâches et Risques ; « Contrôleur de budget » = Modification sur Budget ; aucun n'a la Suppression. *(Orchestrateur, moment A, D-276.)*

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : modèle des droits et conversion des comptes d'aujourd'hui. Branche
  `claude/equipe-droits-s0` (la même), partie de sa tête `9808cb90e` ; fusionner d'abord `claude/orch-sauvegarde` (tête du lancement) et
  le dire au journal. **UC** : UC-36, UC-08 (conception seule). Passage CH-295 (inchangé). **Documents seulement** : aucun fichier
  de `src/`, `tests/` ni `.github/`. *(Orchestrateur, moment A, D-276.)*

**Attendu**, un commit par groupe, dans cet ordre (les phrases citées sont exactes aux retours à la ligne près : B1 l. 266-267,
B2 l. 349-350, B4 l. 140-141, m2 l. 214-215, m4 l. 299-300) *(Orchestrateur, moment A, D-276.)*
1. **Réponses D-276** : § 0 et § 7.1 (questions marquées répondues, réponse mot pour mot, D-276) ; § 3 et § 2.2 appliqués tels
   quels (réponse 2 : « Modification » d'aujourd'hui converti sans Suppression ; réponse 3 : archiver = Suppression) ; profils
   d'exemple au § 2.4 (contenu ci-dessus, création, suppression, jamais recréés), à la tranche qui les crée (§ 6, S3 : migration ;
   un essai : supprimé, il ne revient pas après redémarrage ni après réception d'un autre poste) et au § 0 (exemple de Marc et Paul
   gardé) ; § 7.2 cas 6 : dire qu'il est plus étroit que la lecture de D-275. Au § 2.4, marquer le contenu des deux exemples
   « lecture de la coordination, réversible » (D-276). Dire ce qui se passe si un rôle nommé « Contributeur » existe déjà (copie du
   préréglage de `presets.ts` ; les noms de rôle ne sont pas uniques, `migrations.ts` l. 17) : il n'est ni changé ni remplacé.
   Dire le cas d'un poste mis à jour après la suppression d'un exemple ailleurs (sa migration ne doit pas le faire revenir). Plus
   aucune mention en attente : § 6 (préalables de S1 et S2 « question 3 »), § 2.2 et l. 169 (« selon la question 3 »), § 9 (« les
   trois questions… attendent le propriétaire ») ; contrôle : `grep -n "question [123]"`.
2. **B1** (§ 2.5) — Remplacer « **Poste plus ancien** (version sans les profils) : il lit un rôle aux permissions vides, donc il
   n'accorde rien ; il n'écrit rien à la place du compte. » Par : « **Poste plus ancien** : il ne lit pas un rôle vide, il **refuse
   au rejeu** les appels qui portent `profile` ou `level: 'profile'` (schéma strict, `dispatcher.ts` l. 287) ; l'opération est
   notée « ratée » et n'est **jamais rejouée**, même après mise à jour (`sync/service.ts` l. 1385-1387 et 3120-3147). Conséquences : le profil et son
   attribution manquent sur ce poste (il refuse : sûr) ; mais si le profil **remplaçait** une Modification, le poste garde
   l'ancienne Modification, plus large, tant qu'il n'est pas réaligné. Préalable de S3 : après mise à jour, le poste se réaligne
   sur le point (ou refuse de synchroniser tant qu'il est plus ancien que le point) ; essai : poste ancien, puis mis à jour, mêmes
   droits que le point. » Et m6 : remplacer « la règle de fusion des rôles existante s'applique **[H]** » par « il n'y a pas de
   fusion : l'appel est rejoué entier, le second est refusé sur `rev` **[V]** » ; retirer la parenthèse « (à confirmer par SD : … ) » qui suit et « la fusion d'un
   rôle changé sur deux postes » de la liste « À relire par SD » (l. 274).
3. **B2** (§ 3) — Remplacer « pour chaque rubrique, le droit le plus haut (Suppression, sinon Modification, sinon Lecture) dont
   **toutes** les capacités sont couvertes par le rôle d'origine sur la même portée. » Par : « le profil le plus haut, rubrique par
   rubrique, tel que **tout ce que le profil donne une fois calculé** (Lecture entière, cases, ses propres heures, liste des noms,
   gestes ouverts par « toutes les rubriques ») est couvert par le rôle d'origine sur la même portée ; sinon la case redescend.
   « Lit tout le projet » veut dire : couvre toutes les lectures de la Lecture (même test que `roleCoversManagerRead`,
   `sharing.ts`), pas seulement `items.list` et `items.get`. » Avec l'exemple : un rôle libre qui lit tout le projet et n'a que des capacités isolées (par exemple
   `items.update`, sans `timesheets.set`) ; toute case en Modification lui donnerait ses heures, donc la case redescend. Vérifier
   l'exemple dans `presets.ts` et `catalog.ts` avant de l'écrire.
4. **B3** (§ 5.1) — Remplacer « Absent ou `null` : rôle d'avant les profils. » Par : « Absent : rôle d'avant les profils. `null` :
   profil **enregistré mais illisible** ; le rôle n'accorde **rien** et ses `permissions` enregistrées sont **ignorées**. Dès que la
   colonne `profile` est remplie, `permissions` ne compte jamais. » Et à `access.updateRole` : « `permissions` est refusé sur un
   rôle qui porte un profil ; `profile` est refusé sur un rôle d'avant. »
5. **B4** (§ 2.1, règle 3) — À la phrase « exécuter une règle automatique : méthodes à cible « projet » de la place
   `elements:edit`) : Modification sur **toutes** les rubriques d'éléments », ajouter à la fin de la règle 3, après « (D-267). » : « ; une règle, un bouton ou une répétition
   dont une action **archive** demande, pour la créer, la changer et l'exécuter, le même droit que `board.archiveCards`
   (Suppression sur toutes les rubriques d'éléments, réponse 3 de D-276) ; essai et mutation en S2. »
6. **B5** (§ 5.1) — Après la ligne `profileShares?: ProjectProfileShareEntry[] | undefined;` (l. 480), ajouter, avec son
   commentaire, le champ « `profiles?: { profileId: string; profileName:
   string; profile: AccessProfile }[] | undefined` : profils que ce compte peut donner sur ce projet (les trois de base et les
   exemples compris), servis par `access.projectShares` ». Et m7 : dire que « Suppression » se donne par `level: 'profile'` avec
   le rôle système et figure dans `profileShares` ; que `write` veut dire « Modification sans Suppression » (réponse 2).
7. **Mineurs** m1 à m5 et m8 à m10, mot pour mot :
   - m1 § 2.3 (l. 213, « L'aperçu… », liste des quatre `providers.*`), § 3 (l. 334) et § 7.2 cas 1 : ajouter `assistantFill.preview`,
     `assistantFill.marks`, `assistantSettings.dataClasses` (`catalog.ts` l. 726-734) : sept lectures perdues, pas quatre.
   - m2 § 2.3 : « exactement ce que lisent aujourd'hui l'Observateur et le N+1 » → « l'Observateur » (le N+1 n'a pas les quatre
     lectures des fournisseurs, `sharing.ts` l. 117).
   - m3 § 6, S3, préalables : « S2 ; relecture SD » → « S2 ; relecture SD (B1 et le point ouvert du réalignement) » (les réponses
     de D-276 sont acquises ; après la coupe de m9, ce préalable va sur S3a et S3b) ; retirer « les rôles système » du temps 1 de S6 (déjà convertis en S3).
   - m4 § 2.6 (ii) : après « la règle provisoire est celle de G1a : Modification sur toutes les rubriques d'éléments », ajouter
     « et Suppression sur toutes pour `links.delete` ».
   - m5 § 2.6 (v) : ajouter « les règles « toutes les rubriques » se jugent sur ce maximum, toutes attributions confondues ».
   - m8 § 2.2 : placer `methods.archiveDraft`, `boardmodel.archive`, `portfolio.archiveCriterion`,
     `documents.discardTemplateDraft`, `people.remove` (hors projet) : Suppression sur toutes les rubriques sur tout l'espace, ou l'administrateur (réponse 3 :
     archiver = Suppression) ; choix de la coordination, ajouté aux cas du § 7.2 avec ce que chacun retire aux comptes
     d'aujourd'hui (`boardmodel.archive` est aujourd'hui ouvert à tout compte, `catalog.ts` l. 1137).
   - m9 § 6 : couper S3 en **S3a** (migration, calcul, service) et **S3b** (`reach.ts`, `sync-server/authority.ts`, deux postes) ;
     passages à nommer dans la colonne « Préalables » : synchronisation (SD), liens (GANTT-LIENS), temps (BAO-4).
   - m10 § 7.2, et demande S0-D4 reprise dans le journal de cette relance (ne pas réécrire l'entrée passée, l. 2177) : les cas qui retirent quelque chose aux comptes d'aujourd'hui sont **1, 2, 3, 4, 10, 12, 15, 16, 17**
     (3, 4, 10 : perdus par Paul avec la réponse 2 ; 15 et 17 : un rôle d'avant non revu perd tout en S7) ; une phrase simple
     chacun, à lire par le propriétaire.
8. **Point ouvert** au § 7.3 : réalignement d'un poste à jour sur un point plus ancien (colonnes absentes du point perdues,
   `sync/realign.ts` l. 923-925, **[H]**) ; un rôle système reviendrait avec ses anciennes permissions ; à trancher par SD avant
   S3 ; parade proposée : droits des rôles système lus dans le code, jamais dans la ligne. Ordre de mise à jour point puis postes :
   aucune version minimale trouvée.
9. **Contrat de S1 (§ 5) revérifié** sur une copie jetable hors dépôt après B3, B5 et m7, comme au § 5.3 (un vitest à la fois,
   sous `flock /tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/verrou-vitest.lock` si
   ce fichier existe, sinon seul) : `tsc` nœud et web, `access.test.ts`, `equipe-droits-g0-contrat`, `equipe-droits-g1a-compilation`,
   `equipe-droits-1c-n1`, `integration/equipe-droits-g0-indisponible`, `integration/access`, essai jetable du contrat, contre-épreuve.
   Sorties réelles au § 5.3 et au journal.

**Fichiers** : `docs/conception/droits-simples-2026-12-01.md`, `docs/chantiers/EQUIPE-DROITS.md` (journal de S0, à la suite). Jamais `src/`, `tests/`, `.github/`, le
registre, `DECISIONS.md`, `STATUS.md`. *(Orchestrateur, moment A, D-276.)*

**Contrôle** : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au début et à la fin. *(Orchestrateur, moment A, D-276.)*

**Rapport final** (journal de la fiche, puis réponse courte) : les réponses D-276 rappelées en tête, puis chaque bloquant et
mineur « fait » avec sa section, les sorties réelles du point 9, les points encore ouverts, les demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

### 2026-12-01 — S0 et sa relance 1 intégrées ; S1 (contrat) écrite par la coordination

- **Moment C de la relance 1 de S0** (niveau 3, Fable 5.2, tête `344aac934`) : « à corriger », trois corrections de texte
  (R1 `parseStoredAccessProfile` : `null` gardait deux sens ; R2 § 0, hors projets ; R3 cas 16) et dix mineurs, aucune sur le
  modèle ; les neuf points de la consigne sont appliqués fidèlement, aucun ajout n'ouvre un droit. **Appliquées par la
  coordination à l'intégration**, mot pour mot (fusion `9ea675a21`, puis commit de correction). *(Orchestrateur, D-276.)*
- **Demandes de S0** : S0-D4 (cas qui retirent quelque chose) **dit au propriétaire** le 2026-12-01 ; S0-D5 **accordée au plus
  prudent** (un exemple homonyme d'un rôle existant n'est pas créé ; même question pour le rôle système « Suppression », à
  trancher au moment A de S3a) ; S0-D6 : **préalable de S3a et S3b**, à faire trancher par SD (réalignement d'un poste à jour sur un
  point plus ancien, réaligner ou refuser de synchroniser, exemple supprimé ailleurs) ; S0-D7 : passages nommés au moment A de
  chaque tranche (SD sur S3b, GANTT-LIENS sur S5, BAO-4 sur S3a). *(Orchestrateur, D-276.)*
- **S1, contrat** (coordination, titulaire du contrat ; § 5 de la conception, corrections R1 et m2 comprises) :
  `src/core/contracts/api/access.ts` et `src/backend/modules/access/index.ts` (refus `UNSUPPORTED` de tout profil, rien
  d'écrit) ; essais `tests/unit/equipe-droits-s1-contrat.test.ts` (10) et `tests/integration/equipe-droits-s1-indisponible.test.ts`
  (1). Sorties réelles : `npm run typecheck` code 0 ; `npm run lint:boundaries` « conformes » ; les deux essais « Tests 11 passed
  (11) » ; `access.test.ts`, `equipe-droits-*` (unité, `unit-web`, intégration), `integration/access.test.ts`, `sharing*` :
  « Test Files 50 passed (50) · Tests 361 passed (361) » ; contre-épreuves : refus `UNSUPPORTED` de `access.createRole` retiré →
  « Refus UNSUPPORTED attendu », 1 échec ; règle « `profile` exige `profileId` » retirée → « Tests 1 failed | 9 passed (10) ».
  Journal des contrats : `docs/CONTRACTS.md` § 8. Relecture indépendante du moment C de S1 : à suivre. *(Orchestrateur, D-276.)*
- **Moment C de S1** (niveau 3, Fable 5.2, commit `9bd8d1616`) : « **conforme avec réserves** », aucun bloquant. Code identique
  octet pour octet au § 5 de la conception ; aucun chemin n'accorde un droit (rejeu, file d'un poste et point `sync-server`
  passent par le même routage ; aucune colonne `profile` n'existe) ; 19 mutations du contrat et 6 du gestionnaire jouées sur
  copie jetable : toutes tuées sauf deux, qui se doublent (`superRefine` des rubriques). Mineurs corrigés par la coordination :
  essai qui attend la phrase « Rubrique inconnue du profil : « actions ». » au chemin `cells.actions` (mutation du
  `superRefine` désormais tuée : « Tests 1 failed | 10 passed (11) ») ; `profile: null` refusé en entrée de `createRole` et
  `updateRole` ; `grid` refusé avec `level: 'profile'` ; en-tête du dernier bloc du § 5.1 (23 lignes) ; registre et journal des
  contrats complétés. **Pour S3a** (m1) : `service.ts` l. 5503 traite tout niveau autre que `none` et `read` comme Modification ;
  le refus du routage est aujourd'hui la seule barrière : refuser aussi un niveau inconnu dans le service, avec son essai.
  *(Orchestrateur, D-276.)*

## Étape S2a — noyau pur des droits simples (D-275, D-276), lancement (moment A, ORCH)

- Préalables remplis : conception S0 et sa relance 1 intégrées (`docs/conception/droits-simples-2026-12-01.md`, moments C de
  niveau 3, corrections appliquées) ; contrat S1 écrit par la coordination (`src/core/contracts/api/access.ts` : `ACCESS_RIGHTS`,
  `ACCESS_RUBRICS`, `AccessProfile`, `accessProfileSchema`, `parseStoredAccessProfile`) ; réponses du propriétaire D-276 acquises
  (archiver = Suppression ; la Modification d'aujourd'hui perd la suppression ; profils d'exemple). *(Orchestrateur, moment A, D-276.)*
- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « prête avec corrections » ; trois bloquants de
  rédaction (`boardmodel.archive` accordée à tout compte par `decide` ; une règle portée dans les paramètres de `rule.create`, que
  `decide` ne voit pas ; refus de `decide` qui disent le type), forme de `compileProfile` figée, essais d'élévation ajoutés ; charge
  trop lourde pour une session : **coupée en S2a** (ci-dessous : points 1, 2, 3, 6) **et S2b** (points 4 et 5 : dix-neuf méthodes et
  mots des refus, préalable de S4, lancée après S2a). *(Orchestrateur, moment A, D-276.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : calcul des droits (ce qu'un profil permet ou refuse). Branche `claude/equipe-droits-s2a`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-08, UC-36. Passage **CH-296**. **Noyau
  pur** : rien n'est branché au service, à l'écran ni à la synchronisation (S3a et suivantes). *(Orchestrateur, moment A, D-276.)*

**Attendu** (la conception fait foi : § 2.1 rubriques et règles 1 à 3, § 2.2 Suppression, § 2.3 hors rubriques, § 2.6 ce qui
touche plusieurs rubriques, § 6 ligne S2 ; une contradiction entre la conception et le code : demande, jamais un choix silencieux)
1. **Rubriques** dans un fichier nouveau `src/core/access/profiles.ts` : libellés des neuf rubriques (§ 0 et § 2.1), et le
   classement de chaque capacité du catalogue dans une rubrique, à partir du classement de G1a (`GRID_CAPABILITY_PLACES`,
   `gridLineOfTraits` de `domains.ts`, **lu, jamais modifié**) et des lignes regroupées du § 2.1. Chaque capacité du catalogue est
   classée ou dite « hors rubriques » (§ 2.3) ; aucune n'est oubliée (essai exhaustif sur `catalog.ts`).
2. **Liste des méthodes de Suppression** (§ 2.2, archiver compris, réponse 3 de D-276) ; les cinq méthodes hors projets du cas 20 dans une liste à part. `boardmodel.archive` est `anyAccount` (`catalog.ts` l. 1137) : `decide` l'accorde à tout compte, S2a ne peut pas la refuser ; l'essai fige cet état et le journal porte une **demande** pour S3a (garde au service ou passage sur le catalogue) : une liste du noyau,
   **pas** une quatrième nature ; `catalog.ts` n'est pas touché.
3. **`compileProfile`** : signatures figées (S3a les appelle sans rouvrir S2a ; sortie = `AccessPermission[]` lues par `grantsFor`, `decision.ts` l. 161-168) : `mergeProfiles(profiles: readonly (AccessProfile | null)[]): AccessProfile | null` (le plus large par rubrique ; un `null` n'apporte rien) ; `compileProfile(profile: AccessProfile | null, projectId: string, types: readonly GridTypeDef[]): AccessPermission[]` (un projet ; `null`, refusé par `accessProfileSchema` ou projet vide : `[]` ; aucune `rule` ; portée `project` ou `type` **toujours avec `projectId`**, jamais `workspace`) ; `compileProfileWorkspace(profile: AccessProfile | null): AccessPermission[]` (hors des projets, pour un profil donné sur tout l'espace : § 2.3 « Sur tout l'espace ») ; constantes `BASE_PROFILES` (`read` : aucune case ; `write` : neuf cases `edit` ; `delete` : neuf cases `delete`). Le Propriétaire n'est pas un profil : ses permissions enregistrées ne changent pas. Lecture entière ;
   cases `edit` et `delete` par rubrique ; gestes qui touchent toutes les rubriques (§ 2.1 règle 3, § 2.6) ; ses propres heures
   dès une Modification quelque part sur le projet (§ 2.3) ; jamais un geste sur le projet entier, l'accès ou les profils
   (§ 2.3 : propriétaire et administrateur seulement). Plusieurs profils : le plus large par rubrique (§ 2.6 v).
4. et 5. **Reportés à S2b** (dix-neuf méthodes à cible « entité », mots des refus) : rien à faire ici ; dans S2a, ces méthodes
   restent refusées à tout profil (sûr), et l'essai le fige.
6. **Règle, bouton ou répétition qui archive** (§ 2.1 règle 3, B4) : un compte en Modification partout, sans Suppression, ne la
   crée pas, ne la change pas, ne l'exécute pas : exécuter passe par `board.archiveCards` (`rules-run.ts` l. 121), refusé par `decide` ; créer et changer : `decide` ne voit pas les paramètres, donc une fonction pure `ruleActionsNeedDelete(then: readonly RuleAction[]): boolean` (`automation-rules.ts` l. 81 et 93-99), que S3a appellera sur `rule.create`, `rule.update`, `automation.saveButton`, `automation.saveRepeat` ; réactiver une règle enregistrée qui archive : dit en limite pour S3a.

**Essais** (`tests/unit/equipe-droits-s2a-*.test.ts`, rouges d'abord quand c'est possible), par `decide` sur un monde Alpha (ses
types), Bêta, l'espace : tout profil ⊆ « Partage : Modification » d'aujourd'hui, capacité par capacité ; profil « Lecture » =
Observateur **exactement** (sept lectures de l'assistant retirées, cas 1) ; **Modification sans Suppression ne supprime rien**
(chaque méthode du § 2.2, une par une) ; « Contributeur » (Tâches, Risques) : change une tâche, pas le budget ; rubrique non
donnée : refus sans nom d'élément ; ses heures seulement avec une Modification ; garde de l'assistant et de l'import (toutes les
rubriques) ; profil `null` (illisible) : rien, pas même la Lecture ; exhaustivité du classement. Élévation : les neuf méthodes du projet entier du § 2.2 refusées à tout profil, « Suppression » partout comprise ; aucune capacité d'administration ni des trois méthodes de la liste des accès ; Bêta porte **les mêmes clés de type** qu'Alpha, et rien n'y passe ; profil partiel sur tout l'espace : aucune écriture à cible espace ; « Suppression » partout sur un seul projet : aucune des cinq méthodes du cas 20 (sauf la limite `boardmodel.archive`) ; deux profils partiels qui couvrent ensemble les huit rubriques : gestes « toutes les rubriques » ouverts par `mergeProfiles`, fermés s'il manque une rubrique ; toute écriture du catalogue dont le libellé dit supprimer, retirer, archiver, effacer, abandonner, mettre de côté ou annuler est dans la liste de Suppression ou dans une liste fermée « reste Modification ». `people.list` : comme le § 2.3 et la réponse 28 de D-274 (gardée par D-275) ; si la Lecture en diffère de l'Observateur, au plus prudent (non donnée en Lecture seule) et **demande** au journal. **Mutations**, chacune tuée,
sortie réelle au journal : retirer une méthode de la liste de Suppression ; donner `projects.delete` ; passer « toutes les
rubriques » à « une » ; ranger une méthode « archiver » en Modification ; juger une règle sans regarder ses actions ; profil `null` qui donne la Lecture ; retirer le `projectId` d'une portée `type` ; donner une écriture d'espace à un profil partiel ; compiler deux profils séparément au lieu de leur maximum.

**Fichiers** : `src/core/access/profiles.ts` (nouveau), `src/core/access/index.ts` (une ligne d'export), essais
`tests/unit/equipe-droits-s2a-*`, `docs/chantiers/EQUIPE-DROITS.md` (journal, à la suite de cette consigne). **Lecture seule** : `domains.ts`, `grid.ts`, `decision.ts`, `catalog.ts`, `sharing.ts`, `presets.ts`, `automation-rules.ts`, le contrat, `src/backend/modules/**` et `src/renderer/**` (relecture de chaque méthode du § 2.2 dans son service). **Jamais** :
`catalog.ts`, `src/backend/**`, `src/renderer/**`, un contrat (demande à la coordination), le registre, `.github/`. *(Orchestrateur, moment A, D-276.)*

**Rejeu** : `tests/unit/access.test.ts`, `tests/unit/equipe-droits-*`, `tests/integration/equipe-droits-*`,
`tests/integration/access.test.ts`, `sharing*`, un vitest à la fois ; `npm run typecheck` ; `npm run lint:boundaries` ;
`node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au début et à la fin. *(Orchestrateur, moment A, D-276.)*

**Rapport final** : UC, fichiers, classement (nombre de capacités par rubrique et hors rubriques), signatures livrées,
commandes et sorties réelles, mutations, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

### Journal de S2a (noyau pur, branche `claude/equipe-droits-s2a`, partie de `3af54301d`)

Marques : **[V]** vérifié par une commande ou lu dans le code ; **[H]** hypothèse ; **[P]** proposition ; **[O]** ouvert.
UC : UC-08, UC-36. Passage CH-296. Rien n'est branché : aucun fichier de `src/backend/**`, de `src/renderer/**`, aucun contrat,
ni `catalog.ts`, ni `domains.ts`, ni `grid.ts` n'est modifié **[V]** (`git diff --stat 3af54301d`). *(EQUIPE-DROITS, S2a.)*

**Fichiers** : `src/core/access/profiles.ts` (nouveau), `src/core/access/index.ts` (une ligne d'export),
`tests/unit/equipe-droits-s2a-classement.test.ts`, `-suppression.test.ts`, `-profils.test.ts`, `-regles.test.ts` (nouveaux),
cette fiche. Un commit par point : `f8cb620` (point 1), `0e5edd3` (point 2), `31197a9` (point 3), `5a3d369` (point 6), puis le
journal. *(EQUIPE-DROITS, S2a.)*

**Signatures livrées** (`src/core/access/profiles.ts`) **[V]** :

- `mergeProfiles(profiles: readonly (AccessProfile | null)[]): AccessProfile | null` ;
- `compileProfile(profile: AccessProfile | null, projectId: string, types: readonly GridTypeDef[]): AccessPermission[]` ;
- `compileProfileWorkspace(profile: AccessProfile | null): AccessPermission[]` ;
- `BASE_PROFILES: Readonly<Record<'read' | 'write' | 'delete', AccessProfile>>` ;
- `ruleActionsNeedDelete(then: readonly { readonly kind: string }[]): boolean` — le paramètre est **plus large** que
  `readonly RuleAction[]` (qu'il accepte tel quel) pour juger aussi les étapes d'un bouton (`spec.steps`, même mot `archive`,
  `automation-steps.ts` l. 32) : *choix à confirmer par la coordination* ;
- `profilePlaceOf(method, precision): ProfilePlace`, `profileRightOf(method): 'edit' | 'delete'`, `profileRubricOfTraits(traits)` ;
- constantes : `PROFILE_RUBRIC_LABELS`, `PROFILE_RIGHT_LABELS`, `PROFILE_RUBRIC_OF_GRID_LINE`, `PROFILE_ELEMENT_RUBRICS`,
  `PROFILE_DELETE_METHODS` (31), `PROFILE_OUTSIDE_PROJECT_DELETE_METHODS` (les cinq du cas 20),
  `PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS` (3), `PROFILE_KEPT_EDIT_METHODS` (16), `PROFILE_WHOLE_PROJECT_METHODS` (9),
  `PROFILE_WORKSPACE_EDIT_METHODS` (19), `PROFILE_PEOPLE_LIST_WRITES` (7), `PROFILE_ASSISTANT_HISTORY_READS` (4).
*(EQUIPE-DROITS, S2a.)*

**Classement à la tête** **[V]** (sortie réelle de l'essai « totaux à la tête », non figée) :

```
S2a classement — 676 capacités
all-elements : 41
element : 37
hors rubriques (a-confirmer) : 17
hors rubriques (administration) : 116
hors rubriques (projet-entier) : 9
hors rubriques (toujours-permise) : 95
hors rubriques (tout-compte) : 3
own-time : 2
people-list : 7
people-names : 1
read : 201
rubrique documents : 16
rubrique pilotage : 59
rubrique reunions : 37
rubrique temps : 8
workspace : 27
```

Lecture : 201 capacités sont dans la Lecture ; 120 écritures de module sont dans quatre rubriques (Projet et étapes 59, Réunions
37, Documents 16, Temps 8) ; Tâches, Risques, Décisions, Budget et « Autres éléments » n'ont aucune méthode de module **[V]** :
tout y passe par les 37 gestes sur un élément (rubrique du type) ; 41 gestes demandent toutes les rubriques d'éléments ; 37
capacités sont hors des projets ou hors cases (ses heures 2, liste des personnes 1 + 7, hors des projets 27) ; 240 sont hors
rubriques (administration 116, toujours permises 95, projet entier 9, tout compte 3, à confirmer 17). *(EQUIPE-DROITS, S2a.)*

**Ce que calcule `compileProfile`** **[V]** (essais par `decide`, Alpha et ses dix types, Bêta avec les mêmes clés, l'espace) :

- sortie : seulement `{ kind: 'capability' }`, aucune `rule`, portée `project` ou `type` toujours avec le projet ; `null`,
  profil refusé par le schéma ou projet vide : `[]` ;
- la Lecture entière = l'Observateur d'aujourd'hui, **sauf `people.list`** (demande 2) ;
- ses heures dès une case ; méthodes de module par rubrique ; gestes sur un élément par type, sur le projet quand les huit
  rubriques d'éléments ont le droit ; gestes sans type, liens, import, assistant sur le projet : les huit rubriques ;
- jamais : les neuf gestes du projet entier, l'administration, la liste des accès, les profils, rien hors des projets.

**Choix à confirmer par la coordination** (cas que la conception ne tranche pas ; au plus prudent, D-267) **[P]** :

1. *Méthodes de module d'une ligne d'éléments* (réunions, documents, étapes) à cible d'élément : ouvertes sur les seuls types de
   la rubrique ; une cible « entité » résolue au seul projet reste refusée (c'est l'état voulu jusqu'à S2b).
2. *Enregistrements* : cible élément → types de la rubrique Réunions ; cible entité du module → le projet.
3. *Élément dont le type est inconnu de la méthode du projet* : ouvert seulement si les huit rubriques d'éléments ont le droit.
4. *Aperçus de l'assistant* : `providers.preview` et `providers.askPreview` avec les huit rubriques en Modification ;
   `assistantFill.preview` avec la Modification de la rubrique de l'élément (§ 2.6 i, « et leurs aperçus »).
5. *Hors des projets, en Modification* : liste fermée de dix-neuf méthodes (brouillons de méthode, modèles de documents,
   `boardmodel.save`, critères et capacités du portefeuille, packs) ; `portfolio.setCapacity` y est rangée avec le portefeuille.
6. *`compileProfileWorkspace`* rend la Lecture sur tout l'espace (un profil d'espace lit chaque projet : c'est l'Observateur
   d'espace d'aujourd'hui, vérifié égal sauf `people.list`) ; une écriture n'y est émise que si sa cible au catalogue est l'espace.
7. *`ruleActionsNeedDelete`* : une action sans mot, d'un mot inconnu, ou une valeur qui n'est pas une liste répond « vrai ».

**Vérifié au passage** **[V]** : `items.update` n'a aucun paramètre de type (`contracts/api/core.ts` l. 497-504) : l'hypothèse du
§ 2.6 (iii) est levée, on ne change pas le type d'un élément par cette méthode. `automation.saveRepeat` ne porte aucune action
(`contracts/api/automations.ts` l. 191-206) : rien à juger pour une répétition. Les 39 méthodes des trois listes de Suppression
ont toutes une entrée au catalogue et un service (recherche par nom dans `src/backend/**`). *(EQUIPE-DROITS, S2a.)*

**Commandes et sorties réelles** *(EQUIPE-DROITS, S2a.)*

Rouge d'abord, point par point (avant le code) :

```
point 1 — npx vitest run tests/unit/equipe-droits-s2a-classement.test.ts
  TypeError: profilePlaceOf is not a function — Tests  12 failed (12)
point 2 — npx vitest run tests/unit/equipe-droits-s2a-suppression.test.ts
  TypeError: PROFILE_DELETE_METHODS is not iterable / profileRightOf is not a function — 8 échecs sur 10
point 3 — npx vitest run tests/unit/equipe-droits-s2a-profils.test.ts
  TypeError: Cannot read properties of undefined (reading 'read') — Test Files  1 failed (1), Tests  no tests
point 6 — npx vitest run tests/unit/equipe-droits-s2a-regles.test.ts
  TypeError: ruleActionsNeedDelete is not a function — 4 échecs sur 5
```

Au point 3, deux essais sont restés rouges après le code pour une faute **de l'essai** (une méthode d'espace jugée sur une
cible de projet, qu'aucun appel réel ne produit) : les deux comparaisons ont été bornées aux cibles possibles (`reachable`) ;
la comparaison « sur toute cible, même impossible » est gardée à côté. Aucune attente n'a été affaiblie.

Vert, un fichier à la fois (40 fichiers ; `tests/unit/sharing*` et `tests/integration/sharing*` n'existent pas à la tête **[V]**) :

```
tests/integration/access.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/integration/equipe-droits-1a-historique.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/integration/equipe-droits-1a-projet-fantome.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/integration/equipe-droits-1b-charge.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/integration/equipe-droits-1b-consommateurs.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/integration/equipe-droits-1b-listes.test.ts :  Test Files 1 passed (1)| Tests 12 passed (12)|
tests/integration/equipe-droits-1b-r1-clause-b.test.ts :  Test Files 1 passed (1)| Tests 2 passed (2)|
tests/integration/equipe-droits-1b-r1-ecrans.test.ts :  Test Files 1 passed (1)| Tests 8 passed (8)|
tests/integration/equipe-droits-1b-r1-liens.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-1b-r1-masquage.test.ts :  Test Files 1 passed (1)| Tests 2 passed (2)|
tests/integration/equipe-droits-1b-r1-references.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-1b-suite-aide.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-1b-suite-liens.test.ts :  Test Files 1 passed (1)| Tests 9 passed (9)|
tests/integration/equipe-droits-1b-suite-resume.test.ts :  Test Files 1 passed (1)| Tests 8 passed (8)|
tests/integration/equipe-droits-1b-valeur-acquise.test.ts :  Test Files 1 passed (1)| Tests 2 passed (2)|
tests/integration/equipe-droits-1c-n1.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-2-chaque-element.test.ts :  Test Files 1 passed (1)| Tests 7 passed (7)|
tests/integration/equipe-droits-2-export-historique.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/integration/equipe-droits-2-parite.test.ts :  Test Files 1 passed (1)| Tests 17 passed (17)|
tests/integration/equipe-droits-2-portefeuille-marque.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-3b-refus.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/integration/equipe-droits-5-historique.test.ts :  Test Files 1 passed (1)| Tests 14 passed (14)|
tests/integration/equipe-droits-5-viseur.test.ts :  Test Files 1 passed (1)| Tests 7 passed (7)|
tests/integration/equipe-droits-5a-pas-soi.test.ts :  Test Files 1 passed (1)| Tests 12 passed (12)|
tests/integration/equipe-droits-5b-fusion-pas-soi.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/integration/equipe-droits-g0-indisponible.test.ts :  Test Files 1 passed (1)| Tests 1 passed (1)|
tests/integration/equipe-droits-g1a-sens-inchange.test.ts :  Test Files 1 passed (1)| Tests 1 passed (1)|
tests/integration/equipe-droits-s1-indisponible.test.ts :  Test Files 1 passed (1)| Tests 1 passed (1)|
tests/unit/access.test.ts :  Test Files 1 passed (1)| Tests 26 passed (26)|
tests/unit/equipe-droits-1b-reduction.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/unit/equipe-droits-1b-valeur-acquise.test.ts :  Test Files 1 passed (1)| Tests 13 passed (13)|
tests/unit/equipe-droits-1c-n1.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/unit/equipe-droits-3b-mots.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/unit/equipe-droits-g0-contrat.test.ts :  Test Files 1 passed (1)| Tests 15 passed (15)|
tests/unit/equipe-droits-g1a-compilation.test.ts :  Test Files 1 passed (1)| Tests 36 passed (36)|
tests/unit/equipe-droits-s1-contrat.test.ts :  Test Files 1 passed (1)| Tests 11 passed (11)|
tests/unit/equipe-droits-s2a-classement.test.ts :  Test Files 1 passed (1)| Tests 12 passed (12)|
tests/unit/equipe-droits-s2a-profils.test.ts :  Test Files 1 passed (1)| Tests 38 passed (38)|
tests/unit/equipe-droits-s2a-regles.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/unit/equipe-droits-s2a-suppression.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
```

`npm run typecheck` (`tsc -p tsconfig.node.json && tsc -p tsconfig.web.json`) : code de sortie 0, aucune ligne d'erreur.
`npm run lint:boundaries` : premier passage « 1 écart(s) — src/core/access/profiles.ts : le noyau pur ne doit pas utiliser
/\bdocument\./ » (les mots « d'un document. » d'un libellé) ; libellé récrit (« Les documents et leur visa, les livrables. ») ;
second passage : « Frontières d'architecture : conformes. »
`node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « **Verdict : aucun
chevauchement trouvé** ». L'essai du classement a été rejoué après la correction du libellé : 12 sur 12.

**Mutations** (chacune appliquée seule à `profiles.ts`, les quatre fichiers d'essais S2a lancés un par un, puis le fichier
restauré ; `git status` vide après) — sorties réelles, résumées à la première ligne en échec :

| Mutation | Tuée par | Sortie |
|---|---|---|
| M1 retirer `items.delete` de la liste de Suppression | suppression, profils | `Tests 4 failed \| 6 passed (10)` ; `Tests 6 failed \| 32 passed (38)` — « la liste du noyau est exactement celle du § 2.2 » |
| M2 donner `projects.delete` à qui a la Suppression partout | profils | `Tests 2 failed \| 36 passed (38)` — « les neuf gestes sur le projet entier : refusés à tout profil » |
| M3 « toutes les rubriques » devient « une » | profils, règles | `Tests 10 failed \| 28 passed (38)` ; `Tests 1 failed \| 4 passed (5)` |
| M4 ranger `board.archiveCards` en Modification | suppression, profils, règles | `Tests 4 failed \| 6 passed (10)` ; `Tests 4 failed \| 34 passed (38)` ; `Tests 2 failed \| 3 passed (5)` |
| M5 juger une règle sans regarder ses actions | règles | `Tests 4 failed \| 1 passed (5)` |
| M6 profil `null` qui donne la Lecture | profils | `Tests 2 failed \| 36 passed (38)` — « profil `null` […] : rien, pas même la Lecture » |
| M7 retirer le `projectId` d'une portée `type` | profils | `Tests 3 failed \| 35 passed (38)` — « rien sur Bêta, qui porte les mêmes clés de type qu'Alpha » |
| M8 donner une écriture d'espace à un profil partiel | profils | `Tests 2 failed \| 36 passed (38)` — « profil partiel sur tout l'espace : aucune écriture à cible espace » |
| M9 `mergeProfiles` garde le premier profil au lieu du maximum | profils | `Tests 3 failed \| 35 passed (38)` — « ouverts par leur maximum, pas par leur addition » |

Neuf sur neuf tuées. *(EQUIPE-DROITS, S2a.)*

**Écart exact entre le profil « Modification » et « Partage : Modification » d'aujourd'hui sur Alpha** **[V]** (essai « chaque
perte est nommée ») — 52 capacités perdues sur toute cible : les 31 de la Suppression (réponses 2 et 3 de D-276), les 9 du projet
entier (cas 2), `people.remove` (cas 20), et **11 que le § 3 ne nomme pas** : quatre lectures de l'assistant (demande 3), cinq
réglages de son compte Microsoft 365, `portfolio.setScore`, `extensions.panelAction` (demande 4) ; plus 14 méthodes perdues
seulement sur une cible résolue au seul projet (S2b). *(EQUIPE-DROITS, S2a.)*

**Demandes** *(EQUIPE-DROITS, S2a.)*

1. **S3a — `boardmodel.archive` et `boardmodel.restore`** sont `anyAccount` au catalogue (`catalog.ts` l. 1137) : `decide` les
   accorde à tout compte actif, profil ou non ; l'essai fige cet état. Il faut une garde au service ou un passage sur le
   catalogue pour que le cas 20 tienne. `boardmodel.restore` n'est pas dans les cinq du cas 20 : voir la demande 5.
2. **`people.list` et la Lecture.** Le § 2.3 la donne « dès qu'une rubrique d'éléments est en Modification » ; l'Observateur
   d'aujourd'hui la lit. Au plus prudent, la Lecture seule ne l'a pas (ni Temps seul) : c'est **un écart avec l'Observateur**, et
   avec le § 3 (« Copie intacte d'Observateur → Lecture : rien de perdu »). À trancher. La réduction « noms seulement »
   (réponse 28) est une règle du service : elle n'est pas dans ce noyau, à reprendre en S3a (modèle `2752327` de G1b-1).
3. **Quatre lectures de l'assistant** (`providers.runs`, `providers.askRuns`, `assistantFill.marks`,
   `assistantSettings.dataClasses`) : retirées de la Lecture (cas 1), et la conception ne dit pas qu'une Modification les rend.
   Aucun profil ne les donne : Paul, en Modification, les perd alors que le § 0 ne le dit que pour Tom. À trancher.
4. **Treize écritures non tranchées**, refusées à tout profil : `connectors.m365Archive`, `m365Connect`, `m365Create`,
   `m365Disconnect`, `m365Test` (son compte Microsoft 365 ; à noter : l'envoi `connectors.m365MailSend` reste ouvert avec les huit
   rubriques, par l'import), `portfolio.setScore`, `extensions.create`, `extensions.run`, `extensions.stop`,
   `extensions.panelAction`, `providers.test`, `resources.setRate`, `documents.setFolder`. Un Responsable de projet d'espace les
   a aujourd'hui. À ranger (rubrique, espace complet, ou administrateur seul).
5. **Sœurs du cas 20** trouvées au catalogue : `methods.deleteDraft` (« Archiver un brouillon de méthode (ancien appel) »),
   `methods.restoreDraft`, `boardmodel.restore`. Rangées avec les cinq (Suppression sur toutes les rubriques sur tout l'espace),
   dans une liste à part. À confirmer avec le cas 20.
6. **S3b — rejeu d'un archivage de document.** `documents.recordVersion` suit le droit de `documents.generate`,
   `importVersion`, `syncExternal` **et** `setArchived` (`equivalentTo`) : au point, un rejeu qui archive passerait avec la seule
   Modification de Documents. L'essai fige le constat ; la garde est à poser au point (S3b) **[O]**.
7. **S2b avant toute ouverture.** Tant que les méthodes à cible « entité » restent refusées, le profil « Modification » ne
   change ni un point d'ordre du jour, ni un participant, ni un visa (14 méthodes), et ne génère pas un document sans
   `documentId`. S3a peut se construire, mais rien ne doit s'ouvrir aux comptes avant S2b.
8. **S3a — règles qui archivent.** Appeler `ruleActionsNeedDelete` sur `rule.create`, `rule.update` (`spec.then`) et
   `automation.saveButton` (`spec.steps`) ; si vrai, exiger en plus `board.archiveCards`. **Limite** : réactiver une règle déjà
   enregistrée qui archive (`rule.update` avec `enabled` seul, `rule.restore`) ne porte pas les actions dans l'appel : le
   service doit relire la règle enregistrée. `rule.restore` demande déjà la Suppression de « Projet et étapes », pas celle de
   toutes les rubriques d'éléments.
9. **S3a — appels.** `mergeProfiles` d'abord (toutes attributions du compte sur le projet, niveaux de partage compris par
   `BASE_PROFILES`), puis `compileProfile` par projet ; `compileProfileWorkspace` **seulement** pour une attribution d'espace
   (elle rend la Lecture sur tout l'espace). Les permissions rendues portent leur projet : elles peuvent être lues telles
   quelles par `grantsFor`.

**Limites** *(EQUIPE-DROITS, S2a.)*

- Noyau pur : rien n'est prouvé sur le produit assemblé ; aucun compte n'a ces droits tant que S3a n'est pas livrée.
- **[O]** La relecture « dans son service » de chaque méthode du § 2.2 n'est pas faite corps par corps : présence au catalogue
  et dans un service vérifiée, libellés relus, et deux essais par mots (supprimer, retirer, archiver, effacer, abandonner,
  mettre de côté, annuler ; restaurer, remettre, rétablir, sortir des archives, défaire). Une écriture qui supprime sans le dire
  dans son libellé serait manquée.
- Une écriture à cible « projet ou espace » (`imports.execute` sans projet) reste refusée hors des projets, même à un profil
  complet sur tout l'espace.
- Les mots des refus sont ceux de `decide` d'aujourd'hui (ils disent le type) : S2b.
- Les totaux du classement sont ceux de la tête `3af54301d` ; ils ne sont pas figés par un essai.
- **[H]** Les types inconnus d'un projet et les éléments sans type sont rangés dans « Autres éléments » par `gridLineOfTraits` ;
  non vérifié sur une méthode réelle de l'espace.

### 2026-12-01 — S2a : moment C et intégration (coordination)

- **Relecture indépendante du moment C** (niveau 3, Fable 5.2, `3af54301d..2f89c4626`) : « **conforme avec réserves** », aucun
  bloquant (noyau pur, rien d'ouvert aux comptes). Sonde indépendante par `decide` réel : 339 profils × 676 méthodes × 28 cibles,
  **aucune élévation** au-delà de « Partage : Modification » ; profil `null`, invalide ou projet vide : rien ; les 31 méthodes de
  Suppression ouvertes par la Suppression seule ; projet entier et administration jamais ouverts ; `mergeProfiles` = maximum sur
  2 000 paires ; 676 capacités classées. Mutations : 10 sur 10 tuées, puis 6 sur 7 (le survivant est équivalent). Intégrée
  (fusion `7789794ba`, sans conflit). *(Orchestrateur, moment C, D-276.)*
- **Décisions de la coordination** (au plus prudent, réversibles, signalées au propriétaire) :
  - **Liste des personnes en Lecture** : non donnée, conformément à la **réponse 28 de D-274** du propriétaire (« liste des
    personnes en lecture dès Modifier », gardée par D-275) ; pas de nouvelle question. Conception corrigée (§ 0, § 3, § 7.2 cas 1 :
    huit lectures perdues par la Lecture, pas sept).
  - **`people.merge`** (mineur 1 : fusionner deux personnes en efface une, `people/service.ts` l. 300) : **même droit que
    `people.remove`** (Suppression sur tout l'espace, ou l'administrateur), à faire en **S2b**.
  - **Treize écritures refusées à tout profil** (`connectors.m365*` ×5, `portfolio.setScore`, `extensions.*` ×4, `providers.test`,
    `resources.setRate`, `documents.setFolder`) : **refus gardé** jusqu'à une décision ; proposition de la relecture notée pour S2b
    (`m365*` avec les huit rubriques ; les autres : profil complet sur tout l'espace, ou administrateur pour les extensions).
  - Demandes de S2a accordées : garde au service de `boardmodel.archive` et `restore` en S3a (catalogue inchangé) ; quatre lectures
    de l'assistant refusées en attendant ; sœurs du cas 20 (faire revenir = même main) ; `documents.recordVersion` gardé **[O]**
    pour S3b ; **S2b avant toute ouverture** (préalable de S3a) ; règles qui archivent : S3a relit la règle enregistrée sur
    `rule.update` et `rule.restore` ; ordre des appels (`compileProfileWorkspace` jamais pour une attribution de projet) ; paramètre
    élargi de `ruleActionsNeedDelete` accepté.
  - Mineurs gardés pour S2b : relecture « corps par corps » des 173 écritures de la Modification (§ 2.2, **[O]**) ; totaux du
    classement à figer par un essai ; `board.removeColumn` et `label.remove` (Suppression de « Projet et étapes ») touchent des
    cartes de toutes les rubriques : conforme au § 2.2, dit au propriétaire. *(Orchestrateur, D-276.)*

## Étape S2b — noyau pur des droits simples, suite (D-275, D-276), lancement (moment A, ORCH)

- Préalables remplis : S2a intégrée (`src/core/access/profiles.ts`, moment C de niveau 3 : « conforme avec réserves », aucune
  élévation) ; décisions de la coordination de l'intégration de S2a (journal ci-dessus, 2026-12-01). S2b est **préalable de S3a** :
  rien n'est ouvert aux comptes avant elle. *(Orchestrateur, moment A, D-276.)*
- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « prête avec corrections » ; neuf corrections reprises
  (liste des dix-neuf retrouvée, dont trois lectures ; liste fermée de ce qui reste une Modification ; `people.merge` rangée avec
  le cas 20 ; phrase du refus avec rubrique et droit ; type à deux traits ; CH-296 étendu). Charge trop lourde : **coupée en S2b**
  (points 2 à 6 ci-dessous) **et S2c** (relecture « corps par corps », lancée après S2b). *(Orchestrateur, moment A, D-276.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : calcul des droits (une écriture mal classée ouvrirait une suppression).
  Branche `claude/equipe-droits-s2b`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-08, UC-36. Passage **CH-296** (étendu à S2b et S2c par la coordination, essais `tests/unit/equipe-droits-s2b-*` compris). **Noyau pur** : rien n'est branché au service, à l'écran ni à la synchronisation. *(Orchestrateur, moment A, D-276.)*

**Attendu**, un commit par point, dans cet ordre (la conception `docs/conception/droits-simples-2026-12-01.md` fait foi ; une
contradiction avec le code : demande, jamais un choix silencieux)
1. **Reporté à S2c** (relecture « corps par corps » des écritures ouvertes par la Modification) : rien à faire ici.
2. **`people.merge`** (décision de la coordination, intégration de S2a) : même droit que `people.remove` (cas 20 : Suppression sur
   les neuf rubriques sur tout l'espace, ou l'administrateur) ; retirée de `PROFILE_PEOPLE_LIST_WRITES` **et ajoutée à `PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS`** (`profilePlaceOf` teste la liste des personnes avant les méthodes d'espace : les deux sont nécessaires ; les cinq du cas 20 restent ceux du § 2.2) ; `people.unmerge` reste en Modification (il n'efface rien) ; attentes de S2a touchées : `-classement` l. 147, `-suppression` l. 43 et 76-77 ; essai aussi sur tout l'espace : Modification partout refuse, Suppression partout accorde ; essai : Paul, en
   Modification sur un projet, ne fusionne pas deux personnes ; mutation : la remettre en Modification.
3. **Dix-neuf méthodes à cible « entité »** (§ 2.1, **[H]** ; liste : demande G1a-D2 n° 2 de cette fiche, cherche « 19 capacités nommées » ; trois sont des lectures déjà comprises dans la Lecture (`meetings.slideDeck`, `documents.reusePlan`, `documents.inspectFile`) : à dire, rien à ouvrir ; seize écritures à prouver) : prouvées une à une (fichier et ligne du service) ; pour chacune, la rubrique de l'élément dont
   elle dépend et le droit (Modification ou Suppression). Une que tu ne peux pas classer sans doute : refusée à tout profil (comme
   dans S2a), dite au journal. Essais : accordée avec la rubrique en entier, refusée sans elle. La preuve couvre un type à deux traits (ordre de `GRID_ELEMENT_LINE_ORDER`, `domains.ts` l. 49 : un type « réunion » et « document » est en Réunions) : une méthode de `docReview.*` ou `documents.*` ouverte au projet ne doit pas agir sur lui avec Documents seule ; sinon refusée, dite au journal.
4. **Mots des refus** : une fonction pure `profileRefusalText({ accountName, label, rubric, right })` aux mots du § 2.2 (l. 227-229), complétés ainsi (**choix de la coordination, réversible**) : « le compte « Paul » ne peut pas : Supprimer un objet. Il faut la Suppression sur « Tâches ». Demandez ce droit à une personne qui gère les accès du projet. » ; `rubric` vaut une clé de rubrique, `'toutes'` (« sur toutes les rubriques ») ou `null` (phrase du milieu omise) ; sans nom d'élément, sans clé de type ni identifiant ; `decision.ts` n'est pas
   changé (le branchement est pour S3a). Essais : phrase entière attendue pour chaque droit.
5. **Changer le type d'un élément** (§ 2.6 iii, **[H]**) : lire `items.update` (`src/core/contracts/api/core.ts`, vers l. 497) et
   son service ; dire au journal si le type se change, et par quelle méthode ; rien à coder si aucune méthode ne le fait.
6. **Totaux du classement figés** par un essai (nombre de capacités par rubrique, hors rubriques, « à confirmer ») ; les treize
   écritures refusées à tout profil restent refusées (décision de la coordination), l'essai les nomme.

**Essais** (`tests/unit/equipe-droits-s2b-*.test.ts`, rouges d'abord quand c'est possible). Les attentes de S2a qui changent par le point 2 : ancienne et nouvelle au journal ; aucune autre ne change. **Mutations**, chacune tuée, sortie réelle au
journal :  `people.merge` en Modification ; une des dix-neuf accordée sans
sa rubrique ; un identifiant ou une clé de type dans la phrase du refus.

**Fichiers** : `src/core/access/profiles.ts`, essais `tests/unit/equipe-droits-s2a-*` (attentes du point 2 seulement) et
`tests/unit/equipe-droits-s2b-*` (nouveaux), `docs/chantiers/EQUIPE-DROITS.md` (journal, à la suite de cette consigne). **Lecture
seule** : le contrat, `src/core/access/**` hors `profiles.ts`, `src/backend/modules/**`, `src/renderer/**`, la conception.
**Jamais** : `catalog.ts`, `decision.ts`, un contrat (demande), le registre, `.github/`. *(Orchestrateur, moment A, D-276.)*

**Rejeu** : `tests/unit/access.test.ts`, `tests/unit/equipe-droits-*`, `tests/integration/equipe-droits-*`,
`tests/integration/access.test.ts`, `sharing*`, un vitest à la fois ; `npm run typecheck` ; `npm run lint:boundaries` ;
`node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au début et à la fin. *(Orchestrateur, moment A, D-276.)*

**Rapport final** : UC, fichiers, seize écritures prouvées (et trois lectures), commandes et sorties
réelles, mutations, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

### Journal de S2b (noyau pur, branche `claude/equipe-droits-s2b`, partie de `b657b2932`)

Marques : **[V]** vérifié par une commande ou lu dans le code ; **[H]** hypothèse ; **[P]** proposition ; **[O]** ouvert.
UC : UC-08, UC-36. Passage CH-296. Rien n'est branché : aucun fichier de `src/backend/**`, de `src/renderer/**`, aucun contrat,
ni `catalog.ts`, ni `decision.ts`, ni `domains.ts`, ni `grid.ts`, ni le registre n'est modifié **[V]** (`git diff --stat b657b2932`,
ci-dessous). *(EQUIPE-DROITS, S2b.)*

**Fichiers** : `src/core/access/profiles.ts` ; `tests/unit/equipe-droits-s2b-monde.ts` (monde commun aux essais),
`-s2b-fusion.test.ts`, `-s2b-entites.test.ts`, `-s2b-refus.test.ts`, `-s2b-totaux.test.ts` (nouveaux) ;
`tests/unit/equipe-droits-s2a-classement.test.ts`, `-s2a-suppression.test.ts`, `-s2a-profils.test.ts` (attentes changées, liste
ci-dessous) ; cette fiche. Un commit par point : `d32feed` (point 2), `daabf86` (point 3), `7dbc402` (point 4), `0c5239c` (point 6),
puis le journal (le point 5 n'a pas de code). *(EQUIPE-DROITS, S2b.)*

**Livré** (`src/core/access/profiles.ts`) **[V]** :

- `PROFILE_PEOPLE_LIST_WRITES` (6, sans `people.merge`) ; `PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS` (4, avec `people.merge`) ;
- `PROFILE_ENTITY_METHODS: Readonly<Record<string, ProfileEntityProof>>` (16) et le type `ProfileEntityProof`
  (`'module-rubric' | 'trait-rubrics' | 'all-elements'`) ; `compileProfile` les lit, sa signature ne change pas ;
- `profileRefusalText(input: ProfileRefusalInput): string`, avec `ProfileRefusalInput = { accountName: string; label: string;
  rubric: AccessRubricKey | 'toutes' | null; right: AccessRight }` — non branchée.

#### Point 2 — `people.merge`

**[V]** `people/service.ts` l. 300 : `DELETE FROM people WHERE id = ?` dans la fusion. `people.merge` est retirée de
`PROFILE_PEOPLE_LIST_WRITES` et ajoutée à `PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS` : même place (`workspace`) et même droit
(Suppression) que `people.remove`. `people.unmerge` reste une Modification de la liste des personnes. Les cinq du cas 20 sont
inchangés. Essais (`-s2b-fusion`, 4) : Paul, en Modification sur Alpha, ne fusionne pas ; « Suppression » partout sur un seul
projet non plus ; sur tout l'espace, Modification partout refuse, Suppression partout accorde, une rubrique en moins (ou laissée
en Modification) refuse.

Attentes de S2a changées par le point 2 (ancienne → nouvelle) **[V]** :

| Essai | Avant | Après |
|---|---|---|
| `-s2a-classement` l. 147 | `['people.merge', { kind: 'people-list' }]` | `['people.merge', { kind: 'workspace' }]` |
| `-s2a-suppression` l. 44 (`CASE_20_SIBLINGS`, lu l. 77) | trois sœurs | quatre : `people.merge` ajoutée (titre de l'essai complété) |
| `-s2a-profils`, « chaque perte est nommée » | 52 pertes sur toute cible | 53 : `people.merge` ajoutée après `people.remove` — **non citée par la consigne**, conséquence directe du point 2 |

`-s2a-suppression` l. 43 (`CASE_20`) n'a pas eu à changer : les cinq restent ceux du § 2.2.

#### Point 3 — dix-neuf méthodes à cible « entité » : trois lectures, seize écritures

Ce que voit `decide` **[V]** (`targets.ts`, règle `entity`) : l'identifiant d'un point d'ordre du jour, d'un participant, d'une
pièce jointe, d'une proposition, d'un relecteur ou d'un circuit se résout **au seul projet** par l'historique, sans type. Une
permission de portée « projet » pour la méthode l'ouvre donc quel que soit l'élément : ce que la méthode touche vraiment ne peut
être prouvé que dans le service. À noter : cette même permission couvre aussi l'appel de la méthode sur **n'importe quel élément**
du projet (portée projet ⊇ portée type) ; la preuve doit donc tenir pour tout élément que le service accepte.

**Trois lectures** **[V]** : `meetings.slideDeck` (`catalog.ts` l. 349), `documents.reusePlan` (l. 456), `documents.inspectFile`
(l. 372) sont de nature « lecture », placées `read` : comprises dans la Lecture du projet entier depuis S2a. Rien à ouvrir.

**Seize écritures**, une à une (lignes de la tête `b657b2932`) :

| Méthode | Preuve dans le service | Rubrique de l'élément | Droit | Ouverte sur le projet si |
|---|---|---|---|---|
| `meetings.updateAgendaPoint` | `meetings/service.ts` l. 633-636 : `agendaRow` → `context(row.meeting_id)` | Réunions | Modification | Réunions en Modification |
| `meetings.moveAgendaPoint` | l. 675-678 : idem | Réunions | Modification | idem |
| `meetings.removeAgendaPoint` | l. 694-697 : idem (retire aussi le lien « ordre du jour » posé par `addAgendaPoint`, l. 701-704) | Réunions | Modification (§ 2.2, « détail ») | idem |
| `meetings.updateParticipant` | l. 790-793 : `participantRow` → `context` | Réunions | Modification | idem |
| `meetings.removeParticipant` | l. 837-840 : idem | Réunions | Modification (§ 2.2, « détail ») | idem |
| `meetings.removeAttachment` | l. 936-947 : ligne de `meeting_attachments` → `context` (l. 947) | Réunions | **Suppression** (§ 2.2) | Réunions en Suppression |
| `meetings.acceptProposal` | l. 1091-1095 : `meetingOfProposal` (l. 1062-1066) → `context` ; l'écriture portée est **redécidée** par `assertAcceptance` (`core/proposals.ts` l. 264-281 : `items.create`, `items.update` ou `items.transition` sur le type de l'élément visé, ou « Valider ») | Réunions (la proposition) ; rubrique de l'élément créé ou changé, redécidée | Modification | Réunions en Modification |
| `meetings.rejectProposal` | l. 1113-1115 : `meetingOfProposal` → `context` ; n'écrit aucun élément | Réunions | Modification | idem |
| `meetings.restoreAttachmentFile` | l. 971-973 : lit la ligne, **ne passe pas par `context()`** ; aucune écriture en base | Réunions, **non prouvé** | Modification | **les huit rubriques d'éléments** en Modification |
| `documents.generate` (sans `documentId`) | `documents/service.ts` l. 3124 ; type du modèle exigé « document » dans la méthode du projet (`documentType`, l. 1138-1143) ; création l. 3190 ; avec `documentId` : même type que le modèle exigé | rubrique du type créé : Documents, **ou Réunions pour un type à deux traits** | Modification | la rubrique de **chaque** type de la méthode qui porte le trait « document » |
| `documents.syncExternal` (sur un projet) | `documents/index.ts` l. 300-321 : n'écrit rien, rappelle `documents.syncExternal { documentId }` document par document, chacun redécidé, un refus étant passé ; mais `externalSyncIds` (`service.ts` l. 4098-4103) et l'appel direct acceptent tout document géré, quel que soit son type | Documents, **non prouvé pour l'appel direct** | Modification | **les huit rubriques d'éléments** |
| `docReview.giveVisa` | `docreviews/service.ts` l. 301-304 : `reviewer` → `writable(circuit.document_id)` (l. 161-167 : non supprimé, projet modifiable, **aucune lecture du type**) | élément du circuit, **type non relu** | Modification | **les huit rubriques d'éléments** |
| `docReview.inscribeVisa` | l. 315-318 : idem | idem | Modification | idem |
| `docReview.changeVisa` | l. 335-338 : idem | idem | Modification | idem |
| `docReview.close` | l. 375-377 → `end` l. 364-367 : `circuit` → `writable` | idem | Modification | idem |
| `docReview.withdraw` | l. 379-381 → `end` : idem | idem | **Suppression** (§ 2.2) | les huit rubriques d'éléments en Suppression |

Preuve commune aux huit premières **[V]** : `context()` (`meetings/service.ts` l. 225-232) lit l'élément, cherche son type dans la
méthode du projet et refuse « Cet élément n’est pas une réunion » si le type ne porte pas le trait `meeting` (l. 230). Un type qui
porte ce trait est toujours rangé en Réunions (`GRID_ELEMENT_LINE_ORDER`, `domains.ts` l. 49 : `reunions` est le premier), quels
que soient ses autres traits. La rubrique Réunions suffit donc, sans doute possible.

**Classées au plus prudent, faute de preuve — choix à confirmer par la coordination** **[P]** :

1. *`docReview.*` (cinq)* : le service ne relit pas le type du document du circuit. Un circuit s'ouvre sur ce que `documents.get`
   tient pour un document : un type « document », **ou** un élément déjà géré dont le type a perdu ce trait (`docContext`,
   `documents/service.ts` l. 2662 : « reste accessible […] même si la méthode a évolué ») ; et un type à deux traits est en
   Réunions. Avec Documents seule, la méthode agirait donc sur un élément d'une autre rubrique. Elles ne s'ouvrent sur le projet
   qu'avec **toutes les rubriques d'éléments** (aucun doute alors : le compte a le droit sur la rubrique de l'élément, quelle
   qu'elle soit). **Conséquence dite** : un profil « Documents » seul **ne vise pas** un document, alors que « viser est compris
   dans la Modification de sa rubrique » (§ 2.1, 5) ; le profil « Modification » (neuf rubriques) vise de nouveau. Voir la demande 1.
2. *`documents.syncExternal` sur un projet* : même raison pour l'appel direct sur un document. Un profil « Documents » seul garde
   le relevé **document par document** (cible d'élément, S2a) ; le relevé d'un projet entier lui est refusé. Voir la demande 2.
3. *`meetings.restoreAttachmentFile`* : pas de passage par `context()`. Elle ne fait que reposer un fichier manquant, sans
   écriture en base ; classée quand même au plus prudent. Sur une réunion (cible d'élément), Réunions suffit (S2a).
4. *`documents.generate` sans type « document » dans la méthode* : rien n'est ouvert sur le projet (rien à générer).

**Type à deux traits** (« réunion » et « document », rangé en Réunions) **[V]** (essais `-s2b-entites`, monde `TYPES_TWO_TRAITS`) :
avec Documents seule, **aucune** des sept méthodes `docReview.*` et `documents.*` de la liste n'est ouverte sur le projet ni sur
l'élément à deux traits ; aucune méthode de la rubrique Documents à cible d'élément ne passe sur lui ; `documents.generate` sur le
projet demande alors Documents **et** Réunions. Avec Réunions seule, les huit méthodes de réunion passent (c'est une réunion).

**Hypothèse dont dépend `documents.generate`** **[H]** : les `types` passés à `compileProfile` sont ceux de la méthode que lit le
service (`projects.methodOf(project)`). À tenir par S3a (demande 3).

Attentes de S2a changées par le point 3 **[V]** — **la consigne dit « aucune autre ne change », mais deux essais de S2a figeaient
le refus que le point 3 lève** ; elles sont récrites, pas affaiblies ailleurs :

| Essai (`-s2a-profils`) | Avant | Après |
|---|---|---|
| « S2b : les méthodes […] restent refusées à tout profil quand la cible se résout au seul projet » | refus pour les 22 profils de la famille | refus pour tout profil **sans le droit voulu sur la rubrique de la méthode** (plus de 200 cas comptés) ; l'ouverture est prouvée par `-s2b-entites` ; les deux dernières attentes (élément de la rubrique, trois lectures) inchangées |
| « chaque perte est nommée », `lostOnEntityOnly` | quatorze méthodes | `[]` : le profil « Modification » n'en perd plus aucune sur une entité |

#### Point 4 — phrase du refus

`profileRefusalText` **[V]** (essais `-s2b-refus`, 5) :

- rubrique : « le compte « Paul » ne peut pas : Supprimer un objet. Il faut la Suppression sur « Tâches ». Demandez ce droit à une
  personne qui gère les accès du projet. » ;
- `'toutes'` : « […] Il faut la Suppression sur toutes les rubriques. […] » ;
- `null` : « le compte « Paul » ne peut pas : Supprimer le projet. Demandez ce droit à une personne qui gère les accès du projet. » ;
- la rubrique est dite par son **libellé** (« Projet et étapes »), jamais par sa clé ; une rubrique ou un droit qui n'est pas une
  valeur connue (clé de type, identifiant, valeur d'un autre poste) n'est **jamais recopié** : la phrase du milieu est omise ;
- sur les 676 libellés du catalogue × 11 rubriques × 3 droits : la phrase ne contient que le nom du compte, le libellé et des
  mots fixes.

*Choix à confirmer par la coordination* **[P]** : pour le droit « Lecture », qui porte sur le projet entier, la rubrique reçue
n'est pas dite : « Il faut la Lecture du projet. » (la consigne ne donne pas ces mots). `decision.ts` n'est pas changé.
**Limite** : la fonction ne choisit pas la rubrique ni le droit à dire ; S3a les tirera de `profilePlaceOf` et `profileRightOf`
(et de `PROFILE_ENTITY_METHODS` pour dire « toutes les rubriques » quand la preuve est `all-elements`). Le nom du compte et le
libellé sont recopiés tels quels : S3a ne doit y passer qu'un libellé du catalogue.

#### Point 5 — changer le type d'un élément

**[V]** `items.update` ne change pas le type : son contrat (`src/core/contracts/api/core.ts` l. 497-504) est un objet strict
`{ id, rev, title?, fields?, phase? }` ; son service (`src/backend/modules/core/items.ts` l. 312-349) lit le type en place
(`context(current.projectId, current.typeKey)`, l. 316) et n'écrit que `title`, `phase`, `fields` (l. 343). **[V]** Aucune méthode
du catalogue ne change le type d'un élément : dans `src/backend/**` (hors essais), la seule écriture de `items.type_key` est la
création (`items.ts` l. 266) ; la recherche de `SET … type_key` ne trouve que `document_templates` (`documents/service.ts`
l. 1918, 1934 : le type associé à un **modèle**, méthode d'espace). Rien à coder. L'hypothèse du § 2.6 (iii) sur le type est
sans objet tant qu'aucune méthode ne le fait. **Limite** : recherche par mots, ligne par ligne ; une requête écrite sur plusieurs
lignes serait manquée (la synchronisation recopie des lignes entières : ce n'est pas une méthode d'un compte).

#### Point 6 — totaux figés

**[V]** `-s2b-totaux` fige les 676 capacités : Lecture 201 ; liste des personnes lue 1, tenue **6** (7 en S2a) ; Projet et étapes
59, Réunions 37, Documents 16, Temps 8 ; geste sur un élément 37 ; toutes les rubriques d'éléments 41 ; ses heures 2 ; hors des
projets **28** (27 en S2a) ; hors rubriques : administration 116, toujours permises 95, projet entier 9, tout compte 3, à
confirmer 17. Les 17 « à confirmer » sont nommées : les **treize écritures** (`connectors.m365Archive`, `m365Connect`,
`m365Create`, `m365Disconnect`, `m365Test`, `portfolio.setScore`, `extensions.create`, `run`, `stop`, `panelAction`,
`providers.test`, `resources.setRate`, `documents.setFolder`) et les quatre lectures de l'assistant. Les treize restent refusées
à tout profil, sur un projet comme sur tout l'espace, « Suppression » partout comprise. Un total qui bouge fait tomber l'essai
pour que le classement de la méthode nouvelle soit relu (procédure G1a-D1). L'essai « totaux à la tête (écrits, non figés) » de
S2a est laissé tel quel.

#### Commandes et sorties réelles

Rouge d'abord, point par point (avant le code) :

```
point 2 — npx vitest run tests/unit/equipe-droits-s2b-fusion.test.ts
  AssertionError: expected { kind: 'people-list' } to deeply equal { kind: 'workspace' } — Tests  3 failed | 1 passed (4)
point 3 — npx vitest run tests/unit/equipe-droits-s2b-entites.test.ts
  TypeError: Cannot read properties of undefined (reading 'meetings.slideDeck') ; expected [ false, false ] to deeply equal [ true, true ]
  — Tests  21 failed | 5 passed (26)
point 4 — npx vitest run tests/unit/equipe-droits-s2b-refus.test.ts
  TypeError: profileRefusalText is not a function — 5 échecs sur 5
point 6 — npx vitest run tests/unit/equipe-droits-s2b-totaux.test.ts
  Tests  1 failed | 2 passed (3) — totaux pas encore écrits (attente vide) ; reçu :
  {"all-elements":41,"element":37,"hors rubriques (a-confirmer)":17,"hors rubriques (administration)":116,"hors rubriques (projet-entier)":9,
  "hors rubriques (toujours-permise)":95,"hors rubriques (tout-compte)":3,"own-time":2,"people-list":6,"people-names":1,"read":201,
  "rubrique documents":16,"rubrique pilotage":59,"rubrique reunions":37,"rubrique temps":8,"workspace":28} total 676
```

Après le code du point 2, `-s2a-profils` : « Tests  1 failed | 37 passed (38) — expected [ 'analysis.archive', …(52) ] to deeply
equal [ 'analysis.archive', …(51) ] » (la perte de `people.merge`, nommée depuis). Les deux essais de S2a récrits au point 3 l'ont
été avec le code, avant de les relancer.

Vert, un fichier à la fois (44 fichiers, aucun échec) :

```
tests/integration/access.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/integration/equipe-droits-1a-historique.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/integration/equipe-droits-1a-projet-fantome.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/integration/equipe-droits-1b-charge.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/integration/equipe-droits-1b-consommateurs.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/integration/equipe-droits-1b-listes.test.ts :  Test Files 1 passed (1)| Tests 12 passed (12)|
tests/integration/equipe-droits-1b-r1-clause-b.test.ts :  Test Files 1 passed (1)| Tests 2 passed (2)|
tests/integration/equipe-droits-1b-r1-ecrans.test.ts :  Test Files 1 passed (1)| Tests 8 passed (8)|
tests/integration/equipe-droits-1b-r1-liens.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-1b-r1-masquage.test.ts :  Test Files 1 passed (1)| Tests 2 passed (2)|
tests/integration/equipe-droits-1b-r1-references.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-1b-suite-aide.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-1b-suite-liens.test.ts :  Test Files 1 passed (1)| Tests 9 passed (9)|
tests/integration/equipe-droits-1b-suite-resume.test.ts :  Test Files 1 passed (1)| Tests 8 passed (8)|
tests/integration/equipe-droits-1b-valeur-acquise.test.ts :  Test Files 1 passed (1)| Tests 2 passed (2)|
tests/integration/equipe-droits-1c-n1.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-2-chaque-element.test.ts :  Test Files 1 passed (1)| Tests 7 passed (7)|
tests/integration/equipe-droits-2-export-historique.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/integration/equipe-droits-2-parite.test.ts :  Test Files 1 passed (1)| Tests 17 passed (17)|
tests/integration/equipe-droits-2-portefeuille-marque.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/integration/equipe-droits-3b-refus.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/integration/equipe-droits-5-historique.test.ts :  Test Files 1 passed (1)| Tests 14 passed (14)|
tests/integration/equipe-droits-5-viseur.test.ts :  Test Files 1 passed (1)| Tests 7 passed (7)|
tests/integration/equipe-droits-5a-pas-soi.test.ts :  Test Files 1 passed (1)| Tests 12 passed (12)|
tests/integration/equipe-droits-5b-fusion-pas-soi.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/integration/equipe-droits-g0-indisponible.test.ts :  Test Files 1 passed (1)| Tests 1 passed (1)|
tests/integration/equipe-droits-g1a-sens-inchange.test.ts :  Test Files 1 passed (1)| Tests 1 passed (1)|
tests/integration/equipe-droits-s1-indisponible.test.ts :  Test Files 1 passed (1)| Tests 1 passed (1)|
tests/unit/access.test.ts :  Test Files 1 passed (1)| Tests 26 passed (26)|
tests/unit/equipe-droits-1b-reduction.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/unit/equipe-droits-1b-valeur-acquise.test.ts :  Test Files 1 passed (1)| Tests 13 passed (13)|
tests/unit/equipe-droits-1c-n1.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/unit/equipe-droits-3b-mots.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
tests/unit/equipe-droits-g0-contrat.test.ts :  Test Files 1 passed (1)| Tests 15 passed (15)|
tests/unit/equipe-droits-g1a-compilation.test.ts :  Test Files 1 passed (1)| Tests 36 passed (36)|
tests/unit/equipe-droits-s1-contrat.test.ts :  Test Files 1 passed (1)| Tests 11 passed (11)|
tests/unit/equipe-droits-s2a-classement.test.ts :  Test Files 1 passed (1)| Tests 12 passed (12)|
tests/unit/equipe-droits-s2a-profils.test.ts :  Test Files 1 passed (1)| Tests 38 passed (38)|
tests/unit/equipe-droits-s2a-regles.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/unit/equipe-droits-s2a-suppression.test.ts :  Test Files 1 passed (1)| Tests 10 passed (10)|
tests/unit/equipe-droits-s2b-entites.test.ts :  Test Files 1 passed (1)| Tests 26 passed (26)|
tests/unit/equipe-droits-s2b-fusion.test.ts :  Test Files 1 passed (1)| Tests 4 passed (4)|
tests/unit/equipe-droits-s2b-refus.test.ts :  Test Files 1 passed (1)| Tests 5 passed (5)|
tests/unit/equipe-droits-s2b-totaux.test.ts :  Test Files 1 passed (1)| Tests 3 passed (3)|
```

`npm run typecheck` (`tsc -p tsconfig.node.json && tsc -p tsconfig.web.json`) : code de sortie 0, aucune ligne d'erreur.
`npm run lint:boundaries` : « Frontières d’architecture : conformes. »
`node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « **Verdict : aucun
chevauchement trouvé** ».
`git diff --stat b657b2932` (avant le journal) :

```
 src/core/access/profiles.ts                      | 133 +++++++++++++++-
 tests/unit/equipe-droits-s2a-classement.test.ts  |   3 +-
 tests/unit/equipe-droits-s2a-profils.test.ts     |  26 ++-
 tests/unit/equipe-droits-s2a-suppression.test.ts |   5 +-
 tests/unit/equipe-droits-s2b-entites.test.ts     | 191 +++++++++++++++++++++++
 tests/unit/equipe-droits-s2b-fusion.test.ts      |  53 +++++++
 tests/unit/equipe-droits-s2b-monde.ts            |  71 +++++++++
 tests/unit/equipe-droits-s2b-refus.test.ts       |  83 ++++++++++
 tests/unit/equipe-droits-s2b-totaux.test.ts      |  71 +++++++++
 9 files changed, 617 insertions(+), 19 deletions(-)
```

**Mutations** (chacune appliquée seule à `profiles.ts`, les huit fichiers d'essais S2a et S2b lancés un par un, puis le fichier
restauré ; `git status` vide après) — sortie réelle du script, un fichier d'essai en échec par ligne, avec son premier essai tombé :

```
TUÉE   M1 people.merge remise en Modification (liste des personnes)
    s2b-fusion: 3 failed | 1 passed (4) — « classement : hors des projets, Suppression ; sortie de la liste « tenir la liste des personnes », rangée avec  »
    s2b-totaux: 1 failed | 2 passed (3) — « nombre de capacités par place (tête de S2b) »
    s2a-classement: 1 failed | 11 passed (12) — « écritures : la place suit celle de G1a et les lignes regroupées du § 2.1 »
    s2a-suppression: 2 failed | 8 passed (10) — « cas 20 : les cinq méthodes hors des projets, dans une liste à part ; leurs sœurs trouvées à la relecture, et ` »
    s2a-profils: 1 failed | 37 passed (38) — « écart exact entre « Modification » (profil) et « Partage : Modification » d’aujourd’hui sur Alpha : chaque per »
TUÉE   M2 docReview.giveVisa accordée avec Documents seule (preuve « module-rubric »)
    s2b-entites: 4 failed | 22 passed (26) — « seize écritures, chacune avec sa preuve, sa rubrique et son droit ; rien d’autre dans la liste »
TUÉE   M3 méthode « entité » ouverte sur le projet sans sa rubrique
    s2b-entites: 20 failed | 6 passed (26) — « meetings.updateAgendaPoint : la rubrique seule suffit (module-rubric) »
    s2a-profils: 9 failed | 29 passed (38) — « profil « Lecture » = Observateur d’aujourd’hui, exactement, sauf la liste des personnes (choix à confirmer) »
TUÉE   M4 documents.generate : un seul type « document » suffit (some au lieu de every)
    s2b-entites: 3 failed | 23 passed (26) — « `documents.generate` sans document (création) : la rubrique de chaque type « document » de la méthode »
TUÉE   M5 « toutes les rubriques d’éléments » devient « la rubrique » pour les entités
    s2b-entites: 9 failed | 17 passed (26) — « meetings.restoreAttachmentFile : le service ne vérifie pas le type de l’élément — toutes les rubriques d’éléme »
TUÉE   M6 clé de rubrique dans la phrase du refus
    s2b-refus: 3 failed | 2 passed (5) — « phrase entière, pour chaque droit, sur une rubrique »
TUÉE   M7 rubrique inconnue (clé de type, identifiant) recopiée dans la phrase
    s2b-refus: 1 failed | 4 passed (5) — « une rubrique ou un droit inconnu (clé de type, identifiant, valeur d’un autre poste) n’est jamais recopié : la »
TUÉE   M8 permission « entité » sans projet (portée espace)
    s2b-entites: 2 failed | 24 passed (26) — « rien sur Bêta (mêmes clés de type), rien sur l’espace, rien sur une cible non résolue »
    s2a-profils: 4 failed | 34 passed (38) — « forme : une capacité nommée, aucune règle, portée projet ou type toujours avec le projet, jamais l’espace ; or »
TUÉE   M9 une des treize écritures ouverte (documents.setFolder en Modification d’espace)
    s2b-totaux: 3 failed (3) — « nombre de capacités par place (tête de S2b) »
    s2a-classement: 1 failed | 11 passed (12) — « écritures : la place suit celle de G1a et les lignes regroupées du § 2.1 »
    s2a-profils: 1 failed | 37 passed (38) — « Modification sur toutes les rubriques sur tout l’espace : méthodes, modèles, portefeuille, packs, liste des pe »
```

Neuf sur neuf tuées. Les trois demandées : M1 (`people.merge` en Modification), M2, M3 et M5 (une des dix-neuf accordée sans sa
rubrique, trois façons), M6 et M7 (une clé ou un identifiant dans la phrase du refus) ; en plus : M4, M8, M9.

#### Demandes *(EQUIPE-DROITS, S2b.)*

1. **Viser un document avec « Documents » seule** (titulaire de `catalog.ts`, ou décision). Tant que `docReview.*` se résout au
   seul projet, le noyau ne peut pas l'ouvrir sans doute à un profil partiel. Deux voies **[P]** : (a) une cible de module
   (`moduleEntity`, crochet `resolveAccessTarget` qui rend le document du circuit) : la permission par type de S2a couvre alors
   la méthode sans rien changer au noyau, type à deux traits compris ; (b) accepter la preuve `trait-rubrics` (la rubrique de
   chaque type « document »), en laissant de côté le document géré dont le type a perdu son trait après un changement de méthode.
   La voie (a) vaut aussi pour les points d'ordre du jour, participants et pièces jointes, et lèverait le classement prudent de
   `meetings.restoreAttachmentFile`.
2. **Relevé d'un projet entier (`documents.syncExternal { projectId }`)** refusé à un profil « Documents » seul : si l'écran le
   lance tout seul (`automatic: true`), S4 doit le taire ou le lancer document par document. À trancher avec (1).
3. **S3a** : passer à `compileProfile` les types de la méthode que lit le service (`projects.methodOf`) ; sinon la preuve de
   `documents.generate` ne tient pas.
4. **S3a** : brancher `profileRefusalText` ; confirmer les mots de la Lecture.
5. **Consigne** : deux essais de S2a figeaient le refus des seize méthodes ; ils ont dû changer avec le point 3 (tableau
   ci-dessus), malgré « aucune autre ne change ». À valider au moment C.
6. **Constat, rien de changé** : `meetings.removeAgendaPoint` retire le lien « ordre du jour » vers l'élément inscrit (une tâche,
   un risque) sans la Suppression sur toutes les rubriques que demande `links.delete` (§ 2.6 ii) ; c'est le pendant de
   `meetings.addAgendaPoint`, ouvert depuis S2a, et le § 2.2 range « un point d'ordre du jour » en Modification. `meetings.updateParticipant`
   peut relier un compte à la réunion (invitation), comme `addParticipant`. À dire au propriétaire si la coordination le juge utile.

#### Limites *(EQUIPE-DROITS, S2b.)*

- Noyau pur : rien n'est prouvé sur le produit assemblé ; aucun compte n'a ces droits tant que S3a n'est pas livrée.
- Les preuves sont des **lectures du code** des services à la tête `b657b2932` (fichier et ligne), pas des essais d'intégration :
  un service qui change (un `context()` retiré) ne ferait tomber aucun essai de S2b. **[O]** Un essai d'intégration par méthode
  (élément sans le trait → refus du service) serait à poser en S3a ou en S2c.
- La relecture « corps par corps » des écritures ouvertes par la Modification reste à faire (S2c).
- `tests/unit/sharing*` et `tests/integration/sharing*` n'existent pas à la tête **[V]** (comme en S2a).

### 2026-12-01 — S2b : moment C et intégration (coordination)

- **Relecture indépendante du moment C** (niveau 3, Fable 5.2, `b657b2932..3bbca0d25`) : « **conforme avec réserves** », aucune
  élévation, aucune garantie de S2a affaiblie, classement et droits justes. Rejoué : essais `-s2a-*` et `-s2b-*` (8 fichiers,
  103 essais), `acces-canaux-reunion` (Rémi, 12), typecheck ; neuf mutations rejouées sur `profiles.ts`, toutes tuées. Les attentes
  de S2a changées par les points 2 et 3 sont des conséquences nécessaires (demande 5 **validée**). Intégrée (fusion sans conflit de
  code ; journal et consigne S0-D6 rangés l'un après l'autre). *(Orchestrateur, moment C, D-276.)*
- **Réserve B1 (journal seulement, code inchangé)** : la phrase « se résout au seul projet par l'historique, sans type » du
  paragraphe « Ce que voit `decide` » est **fausse pour douze des seize méthodes** : quand la règle `entity` ne résout pas
  l'identifiant, le crochet du module rend l'élément porteur avec son type (`src/core/access/targets.ts` l. 222-249 ;
  `src/backend/modules/meetings/access.ts` l. 16-41 : point d'ordre du jour, participant, pièce jointe → la réunion ;
  `src/backend/modules/docreviews/access.ts` l. 10-25 : relecteur ou circuit → le document). Seules quatre se résolvent vraiment au
  projet : `meetings.acceptProposal`, `meetings.rejectProposal`, `documents.generate` sans `documentId`, `documents.syncExternal
  { projectId }`. Conséquences du journal **retirées** : « un profil « Documents » seul ne vise pas un document » (en produit, la
  permission par type de S2a devrait le couvrir pour un type rangé en Documents, pas pour un type à deux traits : **à prouver par
  S2c-3**) ; `meetings.restoreAttachmentFile` (Réunions seule suffit en pratique). Le classement prudent (`all-elements`) reste
  juste : les permissions « projet » ajoutées ne sont ouvertes qu'avec toutes les rubriques d'éléments. **Rien n'est dit au
  propriétaire sur une perte du visa.** *(Orchestrateur, D-276.)*
- **Demandes de S2b** (au plus prudent, réversibles) : **1** sans objet telle que posée (B1) ; voie (b) refusée ; la preuve en
  produit est demandée à **S2c-3** (rôle d'avant portant les permissions rendues par `compileProfile`). **2** refus prudent gardé
  (cible vraiment « projet ») ; **S4** lance le relevé document par document ou tait le relevé automatique. **3 accordée** :
  obligation de S3a, avec un essai (types de `projects.methodOf` passés à `compileProfile`). **4 accordée** : branchement en S3a ;
  mots de la Lecture « Il faut la Lecture du projet. » (choix de la coordination, réversible). **5 validée**. **6** : le lien
  « ordre du jour » retiré avec le point est conforme au § 2.2 (« détail ») ; inviter un compte (`meetings.addParticipant`,
  `updateParticipant`) avec la Modification de Réunions est gardé **tel qu'aujourd'hui** (aucun droit nouveau : « Partage :
  Modification » le permet déjà), dit au propriétaire. *(Orchestrateur, D-276.)*
- **Mineurs** : (1) conception l. 258 et l. 921 alignées sur le point 2 (fusionner = droit de retirer), corrigées par la
  coordination ; (2) `meetings.rejectProposal` : Réunions seule rejette une proposition dont l'élément visé est d'une autre rubrique,
  sans redécision (comportement d'aujourd'hui, aucun élément écrit) : à lire par **S2c-2** ; (3) `meetings.acceptProposal` pose
  aussi un lien `decided_in` (`meetings/service.ts` l. 1099-1101) sans le droit des liens du § 2.6 (ii) : même nature que la
  demande 6, à lire par S2c-2 ; (4) le chemin juste est `src/backend/modules/core/proposals.ts` (l. 264-281) ; (5) la cible
  `entity()` sans type des essais n'arrive en produit que pour les quatre méthodes ci-dessus : gardée comme borne prudente ;
  (6) S3a ne passe à `profileRefusalText` qu'un libellé du catalogue ; (7) `documents.generate` avec `documentId` appelle
  `prepareReleve` (`documents/service.ts` l. 3148) avant le contrôle du type (l. 3165, 3174) : ce qu'il pose sur le disque en cas de
  refus, à lire par S2c-2. *(Orchestrateur, D-276.)*

## Étude S0-D6 — un poste à jour réaligné sur un point plus ancien : que deviennent les colonnes nouvelles d'un rôle ? (D-276, préalable de S3a et S3b ; moment A, ORCH)

- Origine : demande **S0-D6**. La conception (`docs/conception/droits-simples-2026-12-01.md`, § 7.3, **[H]**) suppose qu'une
  colonne absente du point est perdue au réalignement. À vérifier : `access_roles` est une table répliquée
  (`src/backend/modules/access/index.ts` l. 129). Ses lignes viennent de la copie servie par le point, pas du poste ; `common`
  (`src/backend/modules/sync/realign.ts` l. 921-925) ne sert qu'aux tables propres au poste et au journal. La colonne est créée
  dans la copie préparée par `alignPreparedSchema` (l. 804-818), qui rejoue les migrations du poste sur les lignes du point. La
  question devient : que valent `profile` et `permissions` d'un rôle servi par un point d'avant, une fois la migration de S3a
  rejouée dessus ? Accordée par la coordination comme **préalable de S3a et S3b**, dans la zone SD (synchronisation), aujourd'hui
  sans session : **passage accordé par la coordination** (CH-296 étendu : essais nouveaux et fiche seulement, lecture seule de
  `sync/**`). *(Orchestrateur, moment A, D-276.)*
- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « à reprendre » (mécanisme supposé et montage
  désigné faux pour les rôles) ; six corrections reprises mot pour mot (origine, montage témoin, propositions (e) à (g), cas à
  dire, rejeu, aides copiées), puis seconde lecture de la reprise : « prête avec corrections » (trois mineures reprises : mesure (iii) par lecture du code ou écriture façonnée, portée espace du témoin, titre de journal). *(Orchestrateur, moment A, D-276.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : droits et synchronisation (un droit perdu ou rejoué à la synchronisation
  peut en rendre un plus large). Branche `claude/equipe-droits-s0d6`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** :
  UC-08, UC-42. **Étude** : aucun code produit n'est changé. Écrire **seulement sous le titre « Journal de S0-D6 »** de cette
  fiche ; aucune autre ligne de la fiche n'est touchée. *(Orchestrateur, moment A, D-276.)*

**Attendu**, un commit par point *(Orchestrateur, moment A, D-276.)*

1. **Mesure par un essai d'intégration** (`tests/integration/equipe-droits-s0d6-realignement.test.ts`). Le montage
   `chain({ olderPoint: true })` ne convient pas : son point a toutes les migrations ; ne pas l'utiliser pour le schéma. Montage
   à écrire **dans le nouvel essai** :
   - **(i) module témoin** (modèle : `temoin()` de `tests/integration/sync-realign.test.ts` l. 69-112) : une table répliquée de portée espace, déclarée comme les rôles (`tableScopes: { <table>: { kind: 'workspace' } }`, `access/index.ts` l. 159) : sans cette déclaration, le contrôle des portées peut refuser le réalignement (`realign.ts` l. 916-919) ; deux migrations, `0001` (table) et `0002` (`ADD COLUMN reglage TEXT` avec un remplissage
     `UPDATE` des lignes d'identifiant fixe, comme le fera S3a pour les rôles système). Le poste A d'origine et le point reçoivent
     le module **sans** `0002` (précédent : `migrations.filter`, `tests/integration/sm14-donner-reprendre.test.ts` l. 106) ;
     l'archive du point est faite par ce logiciel-là. Les postes à jour ont `0002`.
   - **(ii) mesures** sur le poste à jour, après un réalignement réel (retrait d'un accès, comme l'essai d'origine) : une ligne
     d'identifiant fixe (rôle système) ; une ligne créée par le poste à jour avec `reglage` rempli (profil créé par
     l'administrateur) ; une ligne d'avant. Pour chacune : `reglage` avant et après, et si la ligne existe encore.
   - **(iii) le chemin des écritures** : ce que fait le point d'avant d'une écriture qui porte un champ qu'il ne connaît pas (acceptée en perdant le champ, refusée, ou poste arrêté), et ce que le poste garde dans `sync_ops`. Le témoin n'a pas de méthode d'API et `access.createRole` avec `profile` est refusé `UNSUPPORTED` à cette tête ; cette mesure se fait donc par **lecture du code** du point (où les paramètres d'une écriture reçue sont validés, fichier et ligne ; ce que devient une clé inconnue : retirée, refusée, ou écriture arrêtée) et, si c'est possible sans toucher `src/`, par une écriture façonnée (modèle : `craftOp`, `tests/integration/sync-realign.test.ts` l. 198). Ce qui n'est pas mesuré est marqué **[H]**.
   - **(iv) la jonction** d'un poste neuf à jour sur ce point (même mécanisme : copie servie, puis migrations à l'ouverture).
   - **(v) le cas inverse** (le point a `0002`, le poste non) : refus attendu « version plus récente »
     (`src/backend/db/migrations.ts` l. 42) ; le figer.
   Une table réelle (`access_roles`) ne se prête pas à la mesure directe : elle n'a aucune colonne récente, et un point monté avec
   le code d'aujourd'hui sur un schéma tronqué casse dès qu'un service nomme la colonne. Si le montage témoin ne tient pas : le
   dire avec la raison, lire le code (fichier et ligne) et marquer **[H]**. Dire au journal : `access_roles` est répliquée
   (`access/index.ts` l. 129) ; par quelle voie ses lignes arrivent (rejeu des écritures `access.*` au tirage ; copie servie à la
   jonction et au réalignement).
2. **Conséquence pour S3a et S3b**, au journal, sans code. Cas à dire : rôle système ; profil créé par l'administrateur **avant**
   et **après** la mise à jour du point ; rôle d'avant ; attribution (`access_assignments`) d'un profil que le point n'a pas
   (ligne orpheline ou attribution perdue). Pour chaque cas : « droits plus étroits », « inchangés » ou « plus larges ». Puis
   **une proposition** (**[P]**) pour S3a, parmi : (a) les droits des rôles système lus dans le code, jamais dans la ligne
   enregistrée (proposition de la conception) ; (b) un profil enregistré avec des permissions vides, de sorte qu'une colonne
   `profile` perdue donne moins, jamais plus ; (c) refuser de réaligner ou de synchroniser face à un point plus ancien que le
   poste (préalable B1) ; (d) autre, dite ; (e) la migration de S3a remplit elle-même `profile` des rôles système **et vide leurs
   `permissions`** : elle est rejouée par `alignPreparedSchema` à chaque réalignement et à chaque jonction sur un point d'avant ;
   dire ce qu'elle laisse aux profils créés par l'administrateur, que le point d'avant n'a jamais tenus ; (f) un plancher de
   version : le point refuse l'inscription ou le tirage d'un poste plus récent que lui, ou le poste refuse d'envoyer
   `access.createRole` et `access.updateRole` avec `profile` à un point qui ne connaît pas la migration ; (g) lecture prudente :
   un rôle dont `profile` est absent mais marqué « était un profil » (marque portée ailleurs que dans la colonne) n'accorde rien.
   Dire ce que chacune coûte, ce qu'elle laisse ouvert, et **ce que la personne verrait** (par exemple une synchronisation
   bloquée tant que le point n'est pas à jour). La décision revient à la coordination au moment A de S3a (choix technique, au
   plus prudent, dit au propriétaire s'il se voit).
3. **Exemple de profil supprimé ailleurs** (§ 2.4) : un exemple livré (D-276, « quelques exemples ») supprimé sur un poste ;
   un autre poste mis à jour après coup le recréerait-il ? Lire le code de la création des données de départ (les rôles système
   sont créés par `INSERT OR IGNORE` dans `access.0003`, `src/backend/modules/access/migrations.ts` l. 98) et de la réplication
   des suppressions ; dire ce qui se passerait et proposer une marque (sans la coder).

**Essais** : chaque mesure est une attente **qui passe** et décrit l'état réel (pas `it.fails`), avec un commentaire qui dit si
l'état est voulu. Les aides de montage sont **copiées** dans le nouvel essai (ou dans
`tests/integration/equipe-droits-s0d6-monde.ts`, nouveau), jamais importées d'un essai existant modifié. **Fichiers** :
`tests/integration/equipe-droits-s0d6-*` (nouveaux), `docs/chantiers/EQUIPE-DROITS.md` (sous le titre « Journal de S0-D6 »
seulement). **Lecture seule** : tout le reste, dont `src/backend/modules/sync/**`, `src/backend/modules/access/**`, la
conception. **Jamais** : un fichier de `src/`, une migration, un contrat, un essai existant, le registre, `.github/`.
*(Orchestrateur, moment A, D-276.)*

**Rejeu** : le nouvel essai, `tests/integration/sync-realign.test.ts` (`sync-realign-sauvegardes-magasin.test.ts` seulement si le
montage en reprend une aide), un vitest à la fois (d'autres sessions peuvent tourner : verrou si la machine est partagée) ;
`npm run typecheck` ; `npm run lint:boundaries` ; `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au
début et à la fin. *(Orchestrateur, moment A, D-276.)*

**Rapport final** : UC, fichiers, mesures (montage, migration témoin, avant, après, pour chaque cas de (ii) à (v)), conséquence
par cas, propositions et coût, commandes et sorties réelles, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

### Journal de S0-D6

- **Point 1, mesure** (tête `01916cfb4`, aucun fichier de `src/` changé). Essai nouveau
  `tests/integration/equipe-droits-s0d6-realignement.test.ts` (5 essais, tous passent), montage
  `tests/integration/equipe-droits-s0d6-monde.ts` (aides **copiées** de `sync-realign.test.ts`, aucun essai existant importé ni
  modifié). Contrôle des chevauchements au début (`--statique --chantier EQUIPE-DROITS`) : « aucun chevauchement trouvé ».
  *(S0-D6, D-276.)*
- **Montage [V]** : module témoin `s0d6`, table `s0d6_roles (id, name, permissions)` **répliquée**, de portée **espace**
  (comme `access_roles` : `access/index.ts` l. 129 et l. 159). Migration `s0d6.0001_roles` : la table et une ligne d'identifiant
  fixe `systeme-temoin` (`INSERT OR IGNORE`, permissions larges). Migration `s0d6.0002_reglage` : `ADD COLUMN reglage TEXT` ;
  `UPDATE` de `systeme-temoin` (`reglage` rempli, `permissions` vidées) ; `INSERT OR IGNORE` d'une ligne d'identifiant fixe
  nouvelle, `exemple-temoin`. « Logiciel d'avant » : sans `0002` (`migrations.filter`) ; « à jour » : avec. Le poste d'origine
  et le point sont d'avant, l'archive du point est faite par ce logiciel ; deux lignes d'avant (`avant-etroit`, `avant-large`)
  y sont posées avant l'archive. Le montage tient : rien n'est marqué [H] faute de montage. *(S0-D6, D-276.)*
- **Par quelle voie arrivent les lignes d'un rôle [V, lu]** : `access_roles` est répliquée (`access/index.ts` l. 129) ;
  `access.createRole`, `updateRole`, `deleteRole`, `assign`, `unassign` ne sont pas dans `uncapturedMethods` (l. 131-148) : elles
  sont captées et **rejouées** au point puis au tirage sur chaque poste. À la **jonction** et au **réalignement**, les lignes
  viennent de la **copie servie** par le point (archive faite par le logiciel du point, `sync-server/authority.ts` l. 708-726),
  jamais de l'ancienne copie du poste : `common` (`realign.ts` l. 921-926) ne sert qu'aux tables propres au poste et au journal.
  Une **migration** qui écrit dans la table n'est **pas** une écriture répliquée : chaque logiciel la passe pour lui-même.
  *(S0-D6, D-276.)*
- **(iv) Jonction d'un poste neuf à jour sur le point d'avant [V]** : **acceptée** (aucun refus, aucun avertissement). La copie
  servie n'a pas la colonne ; à l'ouverture, la migration du poste passe sur les lignes du point : `systeme-temoin` a `reglage`
  rempli et `permissions` = `[]` ; `exemple-temoin` est créée ; les deux lignes d'avant gardent leurs permissions, `reglage` NULL.
  Le poste **diffère alors du point** sur la table répliquée (`differingTables` = `['s0d6_roles']`) sans aucune ligne dans
  `sync_ops`. Le point garde les permissions d'avant. *(S0-D6, D-276.)*
- **(ii) Réalignement réel du poste à jour sur le point d'avant [V]** (retrait d'un accès, `realigned: true`, « réalignement
  effectué »). La colonne n'est **pas perdue** : `alignPreparedSchema` (`realign.ts` l. 804-818, appelé l. 871) rejoue la
  migration du poste sur la copie servie. L'hypothèse **[H]** du § 7.3 de la conception (« colonnes communes », l. 923-925) est
  **fausse pour une table répliquée** : ce passage ne recopie pas les rôles. Ligne par ligne, avant → après sur le poste :
  1. `systeme-temoin` (rôle système) : `reglage` rempli, `permissions` `[]` → **identique** (la migration rejouée la remplit) ;
  2. `profil-admin` (créée sur le poste à jour, `reglage` rempli, jamais tenue par le point) → **la ligne n'existe plus** ;
  3. `avant-etroit` (ligne d'avant, intacte) → **identique**, `reglage` NULL ;
  4. `avant-large` convertie sur le poste (`reglage` rempli, `permissions` `[]`) → revient avec ses **permissions d'avant,
     larges**, `reglage` NULL : c'est l'état du point, qui n'a jamais changé ;
  5. `exemple-temoin` supprimée sur le poste → **recréée** par le rejeu (`INSERT OR IGNORE`).
  Le bilan montré à la personne ne dit rien de ces lignes. Le point n'a pas bougé. *(S0-D6, D-276.)*
- **(iii) Chemin des écritures [V] par écriture façonnée** (poste à jour de l'administratrice, trois lignes `pending` posées dans
  `sync_ops`, modèle `craftOp`) : (a) `access.createRole` avec `profile` → le point d'**aujourd'hui** refuse `UNSUPPORTED`
  (`access/index.ts` l. 85-87) ; (b) `access.createRole` avec une clé inconnue du contrat → refus `VALIDATION`, « Paramètres
  invalides. » : le schéma est strict (`z.strictObject`, `core/contracts/api/access.ts` l. 740-741) et le contrôle se fait avant
  le gestionnaire (`src/backend/api/dispatcher.ts` l. 287-296, atteint par `port.replay`, `authority.ts` l. 813) ; la clé n'est
  **ni retirée ni ignorée**, rien n'est écrit ; c'est ce que ferait un point **d'avant S1** d'un `profile` ; (c) `access.assign`
  du rôle que le point n'a pas → refus `NOT_FOUND`, « l'opération « access.createRole » de ce poste dont elle dépend a été refusée
  au point » (`authority.ts` l. 1198-1211). Le poste **n'est pas arrêté** : `ok: true`, « 3 refusées par le point » ; il garde
  chaque écriture dans `sync_ops`, `state = 'refused'`, avec le code et le message du point (`sync/service.ts` l. 2959). Au
  point : aucun rôle, **aucune attribution orpheline**, trois lignes `refused` dans `sync_authority_log`. **[H]** non mesuré : ce
  que devient, sur le poste, l'effet local d'une vraie écriture refusée (ici façonnée, sans effet local) ; par (ii), la ligne
  locale reste jusqu'au prochain réalignement, puis disparaît. *(S0-D6, D-276.)*
- **(v) Cas inverse [V]**, deux mesures. Jonction d'un poste d'avant sur un point à jour : **refusée**, `WORKSPACE_TOO_NEW`,
  « Cette sauvegarde provient d'une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la
  restaurer. », détail `unknownMigrations: ['s0d6.0002_reglage']`. Le refus vient de la restauration de la copie servie
  (`src/backend/modules/backup/archive.ts` l. 791-797), avant toute ouverture ; `db/migrations.ts` l. 42 est le même refus pour
  l'ouverture d'un espace. Point **mis à jour après** la jonction d'un poste d'avant (point arrêté puis rouvert avec `0002`, même
  port) : le tirage **continue** (`ok: true`) ; le poste garde ses lignes d'avant (il décide localement avec les permissions
  d'avant, le point avec le réglage) ; au retrait d'un accès, « réalignement refusé : Cette sauvegarde provient d'une version
  plus récente… L'espace précédent a été rouvert. », `needs_realign` gardé, et la copie gardée tient encore les lignes du projet
  retiré (état réel, zone SD, hors de cette étude). *(S0-D6, D-276.)*
- **Limites du point 1 [O]** : le témoin n'a pas de méthode d'API, ses lignes « locales » sont écrites dans la base ; les deux
  logiciels ne diffèrent que par une migration (aucun autre écart de code entre versions n'est monté) ; `access_roles` elle-même
  n'est pas mesurée (aucune colonne récente à cette tête), ce qui est dit d'elle vient du témoin et de la lecture du code.
  *(S0-D6, D-276.)*
- **Point 2, mesures d'appui** (`tests/integration/equipe-droits-s0d6-consequences.test.ts`, 3 essais, tous passent) **[V]** :
  (1) point **à jour** et poste à jour : une ligne tenue par le point avec son `reglage` revient **telle quelle** au réalignement
  (aucune migration à rejouer) ; (2) poste d'origine d'avant, point à jour : l'**inscription du poste d'origine est refusée**
  (`VALIDATION`, « inscription refusée », détail `differingTables: ['s0d6_roles']`) : la migration du point a changé la ligne
  d'identifiant fixe sans écriture, et la concordance compare les tables répliquées (`sync/service.ts` l. 2008, l. 2052-2070) ;
  (3) poste d'origine à jour, point d'avant : le point ne démarre pas sur l'archive (`WORKSPACE_TOO_NEW`). *(S0-D6, D-276.)*
- **Point 2, conséquence par cas** (poste **à jour**, point **d'avant** ; « au point » = ce que le point accepte d'un envoi,
  « sur le poste » = le contrôle local et l'écran). Comparaison avec les droits **d'aujourd'hui**. *(S0-D6, D-276.)*

  | Cas | Sur le poste à jour, après jonction ou réalignement | Au point d'avant | Verdict |
  |---|---|---|---|
  | Rôle système « Lecture », « Modification », si la **migration** de S3a remplit `profile` (e) | profil rempli à chaque fois (mesure (ii) 1, (iv)) | permissions d'avant | **inchangés** au point ; **plus étroits** sur le poste ; jamais plus larges qu'aujourd'hui |
  | Rôle système, si `profile` est rempli **autrement** que par la migration (à l'ouverture, par une écriture) | la ligne revient du point : `profile` NULL, permissions d'avant (mesure (ii) 4) | permissions d'avant | **plus larges que ce que le poste montrait** (la Modification retrouve la suppression) ; égaux à aujourd'hui |
  | Rôle système nouveau « Suppression », créé par la migration | recréé à chaque fois (mesure (ii) 5) | n'existe pas | ligne **inchangée** ; ses attributions : voir la dernière ligne |
  | Profil créé par l'administrateur **avant** la mise à jour du point | création refusée par le point (mesure (iii) a, b) ; la ligne n'existe que sur ce poste, puis **disparaît** au réalignement (mesure (ii) 2) | jamais tenu | **plus étroits** ; rien sur les autres postes |
  | Profil créé par l'administrateur **après** la mise à jour du point | tenu par le point, revient tel quel (mesure d'appui 1) | tenu | **inchangés** |
  | Rôle d'avant, jamais touché | identique (mesure (ii) 3) | identique | **inchangés** |
  | Rôle d'avant converti en profil sur le poste, par une écriture | écriture refusée ; revient en rôle d'avant au réalignement (mesure (ii) 4) | permissions d'avant | **plus larges que ce que le poste montrait** ; égaux à aujourd'hui |
  | Attribution d'un profil que le point n'a pas | refusée `NOT_FOUND` (mesure (iii) c) ; locale, puis **perdue** au réalignement (la copie servie ne l'a pas) | aucune ligne orpheline | **plus étroits** : attribution perdue, jamais orpheline au point |

- **Ce qui borne tout le tableau [V]** : le point d'avant **refuse** toute écriture qui porte `profile` (rien d'accepté « en
  perdant le champ »), donc aucun profil, aucune attribution de profil et aucune conversion n'existe ailleurs que sur le poste qui
  l'a faite. Aucun cas mesuré ne donne **plus qu'aujourd'hui**. Les deux lignes « plus larges que ce que le poste montrait » sont
  un retour **silencieux** à l'état du point : c'est le défaut à traiter (écran et bilan), pas une élévation. *(S0-D6, D-276.)*
- **Sens inverse (point à jour, poste d'avant) [V] pour le refus, [H] pour le tirage** : le poste d'avant ne peut ni rejoindre
  ni se réaligner (mesure (v)) ; il tire encore. **[H, lu, non mesuré]** : une `access.createRole` avec `profile` acceptée par le
  point à jour et tirée par un poste d'avant y échoue au contrôle des paramètres (`dispatcher.ts` l. 287) ou sur `UNSUPPORTED`,
  est notée « échec » dans `sync_received` (`sync/service.ts` l. 3110-3125) et n'est pas rejouée après la mise à jour du poste ;
  les attributions de ce profil échouent de même : droits **plus étroits** sur ce poste jusqu'à un réalignement ou une
  jonction. Non mesurable à cette tête (`profile` y est `UNSUPPORTED` partout) : **à mesurer par S3b**. *(S0-D6, D-276.)*
- **Propositions (a) à (g), coût, reste ouvert, ce que la personne verrait.** *(S0-D6, D-276.)*

  | | Coût | Ce qu'elle couvre | Ce qu'elle laisse ouvert | Ce que la personne voit |
  |---|---|---|---|---|
  | (a) droits des rôles système lus dans le code | faible (S3a) | un rôle système revenu sans `profile` ou avec ses permissions d'avant, par n'importe quelle voie | profils de l'administrateur, attributions | rien |
  | (b) profil enregistré avec des permissions vides | nul (déjà la forme du § 2.4) | une colonne perdue sur une ligne **gardée** donne moins | au réalignement c'est la **ligne** qui disparaît, pas la colonne : (b) n'y joue pas | rien |
  | (c) refuser de réaligner ou de synchroniser face à un point plus ancien | fort : le poste ne connaît la version du point qu'au réalignement et à la jonction (migrations manquantes de la copie servie) ; pour le tirage et l'envoi il faut l'ajouter au protocole (zone SD, contrat) | tout le tableau | un poste mis à jour en premier ne travaille plus ; avec (v), toute mise à jour devient un arrêt de l'équipe | « Synchronisation bloquée tant que le point n'est pas à jour » |
  | (d) autre | — | — | — | — |
  | (e) la migration de S3a remplit `profile` des rôles système et vide leurs `permissions` | faible ; la migration doit être **déterministe**, par identifiant fixe, et rejouable sur des lignes d'avant | rôles système à chaque jonction et réalignement (**mesuré**) | profils de l'administrateur que le point n'a jamais tenus : rien (la ligne n'est pas servie) ; l'inscription d'un poste d'origine d'avant sur un point à jour est refusée (mesure d'appui 2) | rien au réalignement ; un refus d'inscription dans le cas d'appui 2 |
  | (f) plancher de version | moitié « poste » : **déjà l'état réel**, plus tard et en mots techniques (le point refuse, le poste garde « refusée ») ; moitié « point refuse un poste plus récent » : protocole (zone SD) | création, changement et attribution de profils face à un point d'avant | le retour silencieux au réalignement | aujourd'hui « Paramètres invalides. » ou « … pas encore disponibles dans cette version. » |
  | (g) lecture prudente d'un rôle « marqué profil » sans `profile` | moyen | rien de plus que (a) : la marque voyage avec la ligne, et le point d'avant ne tient **aucune** ligne de profil ; pour un rôle système la marque est l'identifiant, c'est (a) | tout le reste | rien |

- **Proposition [P] pour S3a : (e) + (a) + (b), ensemble ; ni (c), ni un blocage (f).** Raisons : (e) est mesurée et règle le
  cas craint par le § 7.3 ; (a) tient même si une ligne système arrive par une voie non prévue (c'est la mutation déjà demandée à
  S3b : « au point, lire les permissions enregistrées d'un rôle système ») ; (b) ne coûte rien. Trois compléments, pour S3b et S4,
  sans blocage : **(1)** dire en mots le refus du point d'avant (« Le point n'est pas encore à jour : ce profil n'existe que sur
  ce poste et n'est pas appliqué à l'équipe. ») ; **(2)** dire au bilan du réalignement les profils et attributions de ce poste
  retirés (la copie servie fait foi) ; **(3)** écrire dans le guide l'ordre « le point, puis les postes », sachant qu'un poste
  d'avant ne rejoint ni ne se réaligne sur un point à jour (mesure (v)) et qu'un poste d'origine d'avant ne s'y inscrit pas
  (mesure d'appui 2). La décision revient à la coordination au moment A de S3a. *(S0-D6, D-276.)*
- **Contraintes que la mesure pose à la migration de S3a [P]** : tout ce qu'elle écrit dans `access_roles` doit dépendre du seul
  identifiant fixe et de la ligne servie (elle est rejouée sur les lignes d'un point d'avant à chaque réalignement) ; elle ne
  doit **rien** écrire qui dépende d'un choix de l'administrateur (ce choix serait refait à l'identique ou perdu) ; les exemples
  livrés n'y ont pas leur place (point 3). *(S0-D6, D-276.)*
- **Point 3, exemple de profil supprimé ailleurs : code lu [V, lu]**. Les rôles système sont créés par `INSERT OR IGNORE` dans
  `access.0003` (`access/migrations.ts` l. 98-107) : une migration passe **une fois par base**, à l'ouverture
  (`workspace/manager.ts` l. 325), et une fois de plus sur chaque **copie servie par un point d'avant** (`alignPreparedSchema`).
  Une suppression est une écriture répliquée : `access.deleteRole` (`access/service.ts` l. 5259-5281) rend `NOT_FOUND` si la ligne
  n'est pas là, refuse un rôle système (`isSharingRole`) et un rôle encore attribué, puis fait `DELETE FROM access_roles` ;
  l'écriture est captée et rejouée au point et au tirage. Rien, nulle part, ne retient qu'un identifiant fixe a été supprimé.
  *(S0-D6, D-276.)*
- **Point 3, ce qui se passerait si les exemples étaient créés par la migration** (mesuré sur le témoin,
  `tests/integration/equipe-droits-s0d6-exemple.test.ts`, 2 essais, et mesure (ii) 5 ; la suppression « répliquée » y est posée
  dans la base, le témoin n'ayant pas de méthode) : **(A)** poste d'avant au moment de la suppression, mis à jour après : sa
  migration **recrée** l'exemple, que le point n'a plus **[V]** ; **[H, lu]** la suppression qu'il avait tirée avait échoué
  `NOT_FOUND` (ligne absente) et n'est pas rejouée ; **(B)** point d'avant au moment de la suppression (faite sur un poste à
  jour ; **[H, lu]** le point la refuse `NOT_FOUND`), mis à jour après : sa migration **recrée** l'exemple, qu'il sert ensuite
  à toute jonction et tout réalignement, y compris au poste qui l'avait supprimé **[V]** ; **(C)** poste à jour face à un point
  d'avant : l'exemple supprimé **revient à chaque réalignement** **[V]** ; **(D)** tout le monde à jour au moment de la
  suppression : il ne revient pas (aucune migration ne repasse) **[H, lu]**. Un exemple revenu en (A) n'existe que sur ce poste :
  le point refuse son attribution (`NOT_FOUND`, mesure (iii) c), il ne donne donc aucun droit à l'équipe ; en (B) il revient
  pour tous. *(S0-D6, D-276.)*
- **Point 3, marque proposée [P] (non codée)**. **Premier choix : aucune marque, parce que les exemples ne sont pas créés par
  une migration.** Ils sont créés par des écritures répliquées ordinaires (`access.createRole` avec `profile`), une fois, sur
  le geste d'un administrateur (« Ajouter les profils d'exemple », dans « Membres et rôles »). Ils se suppriment comme tout
  profil et rien ne les recrée ; face à un point d'avant, la création est refusée et dite (mesure (iii)). Coût : un bouton ; et
  la réponse 1 de D-276 dit que l'outil « livre » les exemples : un geste pour les obtenir **se voit**, c'est à dire au
  propriétaire. **Second choix, si les exemples doivent exister sans geste** : la migration les crée, et `access.deleteRole`
  d'un identifiant d'exemple pose, dans la même transaction, une ligne `example_removed.<id>` dans `access_settings` (table
  répliquée, aucune méthode nouvelle) ; la création lit cette ligne. Cette marque **ne suffit pas seule** : un logiciel d'avant
  ne la pose pas ((A) et (B)). Il faut avec elle : l'ordre « le point, puis les postes » tenu (plus de (B)), et un réalignement
  du poste après sa mise à jour (la copie d'un point à jour est servie sans rejeu de migration : plus de (A)) ; (C) reste
  tant que le point est d'avant. Le premier choix est le plus simple et le seul sans cas restant. *(S0-D6, D-276.)*
- **Rejeu final [V]** : `npx vitest run` des trois essais nouveaux et de `tests/integration/sync-realign.test.ts`, un seul
  vitest à la fois : « Test Files 4 passed (4), Tests 27 passed (27) » (5 + 3 + 2 + 17) ; `npm run typecheck` : sans erreur ;
  `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au début et à la fin : « aucun chevauchement
  trouvé ». `git diff 01916cfb4 -- src` : vide. `sync-realign-sauvegardes-magasin.test.ts` non rejoué (aucune aide reprise).
  *(S0-D6, D-276.)*
- **Limites [O]** : (1) tout est mesuré sur une table témoin, pas sur `access_roles` ; (2) les deux logiciels ne diffèrent que
  par une migration : un écart de code entre versions (schéma strict d'avant S1, services qui nomment la colonne) est **lu**,
  pas monté ; (3) la mesure (iii) est une écriture façonnée sans effet local ; (4) le tirage d'un profil par un poste d'avant et
  la reprise après sa mise à jour ne sont pas mesurables à cette tête ; (5) les suppressions du point 3 sont posées dans la base ;
  (6) aucun essai du produit assemblé (e2e) : étude, rien n'est livré aux comptes. *(S0-D6, D-276.)*
- **Demandes au coordinateur** : **1.** trancher la proposition du point 2 au moment A de S3a ((e) + (a) + (b) proposée).
  **2.** corriger le § 7.3 de la conception (l'hypothèse « colonnes communes » ne vaut pas pour une table répliquée ; la colonne
  est recalculée par le rejeu de la migration, les lignes viennent du point). **3.** donner à **S3b** : la mesure du tirage d'un
  profil par un poste d'avant puis mis à jour (limite 4), les mots du refus du point d'avant et la ligne du bilan du
  réalignement (compléments 1 et 2 du point 2). **4.** faire trancher par le propriétaire le premier choix du point 3 (un geste
  pour obtenir les exemples) : il se voit. **5.** transmettre à **SD** (P-9) trois états réels relevés, hors de cette étude :
  rien ne refuse un poste plus récent que le point (jonction, tirage, envoi, réalignement) ; un poste d'origine d'avant ne
  s'inscrit pas sur un point à jour dès qu'une migration écrit dans une table répliquée (le message parle d'« écritures faites
  sur ce poste », ce qui n'est pas la cause) ; après un réalignement refusé « version plus récente », la copie gardée tient
  encore les lignes du projet retiré. *(S0-D6, D-276.)*

### 2026-12-02 — S0-D6 : moment C et intégration (coordination)

- **Relecture indépendante du moment C** (niveau 3, Fable 5.2, `01916cfb4..3c2b3b7a4`) : « **conforme avec réserves** », aucun
  bloquant sur les mesures. Montage vérifié (le point n'a réellement pas la migration `0002` ; `WORKSPACE_TOO_NEW` obtenu là où
  attendu ; table déclarée répliquée et de portée espace comme `access_roles`) ; chaque mesure (ii) à (v) est une attente qui
  passe ; « aucun cas mesuré ne donne plus qu'aujourd'hui » tient pour les cas mesurés. Rejoué : 4 fichiers, 27 essais.
  Intégrée (fusion sans conflit). *(Orchestrateur, moment C, D-276.)*
- **Demandes** : **1 accordée** : S3a = (e) la migration remplit `profile` des rôles système et vide leurs `permissions`, (a) les
  droits des rôles système sont lus dans le code, (b) un profil est enregistré avec des permissions vides ; ni (c) ni (f). Avec
  les compléments de la relecture, **obligations de S3a** : la migration n'écrit **aucune valeur qui varie d'une base à l'autre**
  (date fixe, `rev` fixe, comme `access.0003` ; la concordance de l'inscription compare les tables répliquées,
  `sync/service.ts` l. 2053) ; la délégation de `access.assign` (`access/service.ts` l. 5333-5334) est calculée sur le profil, pas
  sur `role.permissions` vides ; une ligne qui porte à la fois `profile` et des `permissions` : le profil fait foi, les
  permissions sont ignorées. **2 accordée** : conception § 7.3 corrigée. **3 accordée, élargie** : S3b mesure le tirage d'un
  profil par un poste d'avant puis mis à jour, les mots du refus du point d'avant et la ligne du bilan du réalignement ; **et**
  (R1) la conversion d'un rôle d'avant en profil (`access.updateRole`) tirée par un poste d'avant, qui garde localement le rôle
  large ; (R2) l'effet local d'une écriture de droits refusée par le point (l'administrateur croit avoir retiré des droits) :
  mesurer, et dire à l'administrateur. **4 tranchée par le propriétaire** : D-277 (« Un bouton les ajoute »). **5 transmise à SD**
  (zone sans session) : trois états réels relevés, inscrits à la coordination comme travail à ouvrir ; le troisième (après un
  réalignement refusé « version plus récente », la copie gardée tient encore les lignes du projet retiré) est **une fuite
  possible** : priorité de la coordination. *(Orchestrateur, D-276, D-277.)*
- **Mineurs gardés** (aucune reprise de l'étude) : l'attribution du rôle « Suppression » né d'une migration et le rejeu de
  `alignPreparedSchema` sont lus, pas mesurés ; (iv) « aucun avertissement » non relu par une attente ; lignes 2 et 7 du tableau
  par analogie. *(Orchestrateur, D-276.)*

## Étape S2c — noyau pur des droits simples : relecture « corps par corps » des écritures ouvertes par la Modification (D-275, D-276), lancement (moment A, ORCH)

- Préalables remplis : S2a et S2b intégrées (`src/core/access/profiles.ts`) ; moment C de S2b « conforme avec réserves » (réserve B1 : douze des seize méthodes « entité » se résolvent en produit à l'élément porteur, avec son type, par le crochet du module ; voir la note d'intégration de S2b). S2c est **préalable de
  S3a** : rien n'est ouvert aux comptes avant elle. *(Orchestrateur, moment A, D-276.)*
- Origine : limite **[O]** de S2a, gardée à l'intégration de S2a et de S2b : la liste de Suppression (§ 2.2) a été dressée par
  les libellés et par mots ; une écriture qui supprime, archive ou efface **sans le dire dans son libellé** resterait ouverte par
  la seule Modification. Réponse 2 de D-276 : « la Modification d'aujourd'hui perd la suppression » ; réponse 3 : « archiver =
  Suppression ». Limite **[O]** de S2b : les seize preuves « entité » sont des lectures du code, aucun essai ne tombe si un
  service change. *(Orchestrateur, moment A, D-276.)*
- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « prête avec corrections », puis seconde lecture de la reprise : « prête avec corrections » (quatre mineures reprises : mutations sans déplacement, `timesheets.setFor` à lire, titres de journal, nombre de « non relu » figé) ; neuf corrections
  reprises (règle de classement alignée sur le § 2.2 sans ajout ; cas « selon le paramètre », « rejeu », « remplace sans
  retour » rendus en demandes ; mécanisme de « à confirmer » ; mots du code ; 191 écritures, pas 173 ; point 4 selon la preuve
  inscrite ; mutation d'intégration ; passage étendu ; rejeu ciblé). Charge trop lourde pour une session : **coupée en S2c-1,
  S2c-2 et S2c-3** (ci-dessous). *(Orchestrateur, moment A, D-276.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen**, pour chacune. Raison : calcul des droits (une écriture mal classée laisserait la
  Modification supprimer). **UC** : UC-08, UC-36. Passage **CH-296** (S2a, S2b, S2c-1 à S2c-3, essais d'unité et d'intégration
  `equipe-droits-s2c-*` compris). **Noyau pur** : rien n'est branché au service, à l'écran ni à la synchronisation. Chaque
  session écrit **seulement sous son titre de journal** dans cette fiche ; aucune autre ligne de la fiche n'est touchée.
  *(Orchestrateur, moment A, D-276.)*

### Règle commune de S2c-1 et S2c-2 *(Orchestrateur, moment A, D-276.)*

1. **Liste exacte, tirée du code** : toutes les capacités du catalogue de nature écriture qu'**un profil** peut obtenir et dont
   `profileRightOf` vaut `edit` (places `rubric`, `element`, `all-elements`, `own-time`, `people-list`, `workspace`) ; le script
   qui la tire est écrit dans un essai, pas à la main. **191 attendues** à la tête `3bbca0d25` : 43 Projet et étapes,
   36 Réunions, 33 `all-elements`, 31 `element`, 19 `workspace`, 14 Documents, 7 Temps, 6 `people-list`, 2 `own-time` (le
   « 173 » de S2a ne comptait pas `workspace`). Un autre nombre : le dire avant de continuer.
2. **Relecture corps par corps**, dans le service (fichier et ligne à la tête de départ), **jusqu'aux aides privées qu'il
   appelle** : ce qu'elle écrit, et si elle **efface, archive, met de côté, retire ou fait revenir** quelque chose. La règle est
   celle du § 2.2, sans ajout :
   - **Suppression** : faire disparaître **une chose entière**, ou la faire revenir (« même main »). Une chose entière est ce
     qui a sa propre ligne dans une liste ou une vue, ou son propre fichier : élément, carte, document, fichier joint, réponse à
     un sondage, point d'avancement, colonne, étiquette du projet, série, règle, bouton, modèle, connexion, circuit de visa,
     heures d'une autre personne. S'y ajoute archiver (réponse 3), même si rien n'est effacé. La méthode rejoint
     `PROFILE_DELETE_METHODS`, rubrique inchangée.
   - **Modification** : changer une valeur, la vider (« vider une valeur dans un champ : c'est changer »), remplacer un fichier
     quand l'ancienne version reste, retirer un détail à l'intérieur d'une chose (case, liste à cocher, point d'ordre du jour,
     participant, étiquette posée sur une carte, visa, part d'affectation, limite, capacité).
   - **Selon le paramètre** : la méthode ne supprime ou n'archive que pour certaines valeurs (exemple : `automation.setDueRepeat`
     avec `rule: null` archive la série, `automations/service.ts` l. 371-384). Elle n'est pas déplacée. Écrire la condition
     exacte et **proposer** une fonction pure sur le modèle de `ruleActionsNeedDelete`, que le service appellera en S3a. La
     décision est une demande.
   - **Rejeu** (libellé « reçu d'un autre poste (rejeu de la synchronisation) » : `*.record*`, `*.apply`, `survey.recordClosing`,
     `baselines.apply`, `imports.apply`) : dire ce que le rejeu peut porter (effacement, archivage), sans déplacer. Le droit du
     rejeu se tranche en S3b ; `documents.recordVersion` y est déjà gardé **[O]**.
   - **Remplace sans retour** : un contenu écrasé sans version gardée, ou une ligne d'une chose entière remplacée (exemple :
     `onDuplicate: 'replace'`, `surveys/service.ts` l. 809). Verdict « à confirmer », demande.
   - **À confirmer** : tout autre doute. Aucun critère nouveau n'est inventé.
   Cas déjà tranchés, à ne pas rouvrir : `PROFILE_KEPT_EDIT_METHODS` (relire seulement que la raison écrite tient dans le
   corps) ; `meetings.removeAgendaPoint` et `meetings.removeParticipant` en Modification (§ 2.2, « détail » ; demande 6 de S2b
   déjà dite) ; `board.removeColumn` et `label.remove` en Suppression de « Projet et étapes ». La rubrique de chaque méthode est
   relue en même temps : une écriture qui touche un élément d'une autre rubrique que la sienne est dite (demande, jamais un
   reclassement silencieux).
   **Mots à relire en personne** (jamais seulement par un sous-agent) : `DELETE FROM`, `deleted_at`, `archived_at`,
   `removed_at`, `withdrawn`, `discard`, `purge`, `unlink`, `rmSync`, `rm(`, `DROP TRIGGER`, `= NULL` ou `: null` posé sur une
   date ou un état, `INSERT OR REPLACE`, `ON CONFLICT … DO UPDATE`, `'replace'`, ou l'appel d'une autre méthode de
   `PROFILE_DELETE_METHODS` ou d'une aide interne qui en porte un (`softDelete` n'existe pas dans ce code). Des sous-agents en
   lecture seule peuvent lire les autres corps.
3. **« À confirmer »** se pose par une constante nouvelle, `PROFILE_PENDING_EDIT_METHODS` (méthode et raison), lue par
   `profilePlaceOf` juste après `WHOLE_PROJECT` : elle rend `{ kind: 'outside', reason: 'a-confirmer' }`. Les attentes de
   `-s2b-totaux` qui en découlent (« les treize… rien d'autre », `a-confirmer: 17`) sont corrigées, une ligne par méthode au
   journal. Plus de dix méthodes « à confirmer » dans une session : arrêt et demande avant de coder.
4. **Liste fermée de ce qui reste une Modification** : une constante qui nomme **toutes** les écritures ouvertes par la
   Modification, avec une colonne « relu / non relu » et la raison de chaque « relu » ; une méthode ajoutée au catalogue et
   ouverte par la Modification fait tomber l'essai (procédure G1a-D1 : relire, puis l'ajouter avec sa raison). Totaux de `-s2b-totaux` corrigés si une méthode change de place, la méthode nommée au journal. Un essai de S2c-1 fige le nombre de « non relu » (84 attendues à sa fin) ; S2c-2 le ramène à zéro. S3a ne part pas tant qu'il n'est pas à zéro.

### S2c-1 *(Orchestrateur, moment A, D-276.)*

- Branche `claude/equipe-droits-s2c-1`, partie de `claude/orch-sauvegarde` (tête du lancement). **Lancée avec S2c-3**, en parallèle.
- **Attendu**, un commit par point : points 1 et 4 de la règle commune (liste tirée du code ; liste fermée, avec les 191 en
  « non relu » au départ) ; puis points 2 et 3 pour les places **`element`, `all-elements` et Projet et étapes** (107 attendues).
  Le reste reste « non relu », pour S2c-2.

### S2c-2 *(Orchestrateur, moment A, D-276.)*

- Branche `claude/equipe-droits-s2c-2`, partie de `claude/orch-sauvegarde` **après l'intégration de S2c-1** (un seul titulaire de
  `profiles.ts` à la fois). Points 2 et 3 pour **Réunions, Documents, Temps, `workspace`, `people-list`, `own-time`** (84
  attendues) ; à la fin, aucune ligne « non relu » dans la liste fermée. Point ouvert à **lire** dans le corps : `timesheets.setFor` à zéro efface-t-il les heures d'une autre personne (`timesheets/service.ts` l. 581) ? Si oui : verdict « selon le paramètre », condition écrite, demande (`timesheets.erasePerson` est en Suppression) ; la session ne déplace pas la méthode. À lire aussi (mineurs du moment C de S2b) : `meetings.rejectProposal` (Réunions seule rejette une proposition dont l'élément visé est d'une autre rubrique, sans redécision) ; `meetings.acceptProposal` (pose un lien `decided_in`, `meetings/service.ts` l. 1099-1101, sans le droit des liens du § 2.6 (ii)) ; `documents.generate` avec `documentId` (`prepareReleve`, `documents/service.ts` l. 3148, appelé avant le contrôle du type, l. 3165 et 3174 : ce qu'il pose sur le disque en cas de refus). Verdict et demande, sans déplacement.

### S2c-3 *(Orchestrateur, moment A, D-276.)*

- Branche `claude/equipe-droits-s2c-3`, partie de `claude/orch-sauvegarde` (tête du lancement). **Lancée avec S2c-1**, en parallèle.
  Essais d'intégration seulement : ne touche pas `profiles.ts` (une méthode à reclasser : demande).
- **Seize écritures « entité » de S2b, preuve par essai d'intégration**
  (`tests/integration/equipe-droits-s2c-entites.test.ts`, API réelles, montage comme
  `tests/integration/equipe-droits-s1-indisponible.test.ts`), selon la preuve inscrite dans `PROFILE_ENTITY_METHODS` :
  - **`module-rubric`** (huit méthodes de réunion) : la cible rattachée à un élément dont le type ne porte pas le trait
    « réunion » est refusée par le service avec « Cet élément n’est pas une réunion. » ; la cible juste passe. L'API ne permet
    pas de créer ce cas : l'essai l'écrit en base (ligne de `meeting_agenda`, `meeting_participants`, `meeting_attachments` ou
    proposition rattachée à une tâche, par `requireSession().db`), ou fait évoluer la méthode du projet. Dire au journal laquelle
    des deux voies.
  - **`trait-rubrics`** (`documents.generate` sans `documentId`) : l'élément créé est toujours d'un type qui porte le trait
    « document » ; un modèle d'un type sans ce trait est refusé.
  - **`all-elements`** (sept méthodes) : il n'y a **pas** de refus à prouver. L'essai fige l'état réel qui justifie le
    classement (le service agit sur un élément d'un autre type sans relire le type ; ou, pour `restoreAttachmentFile`, n'écrit
    rien en base). Attente qui passe, avec un commentaire. Si un service se met à refuser, l'essai tombe et le classement est
    relu.
  - **Preuve en produit par les permissions compilées** (ajout de la coordination à l'intégration de S2b, réserve B1 du moment
    C) : un rôle d'avant (`access.createRole` avec `permissions`, API d'aujourd'hui) porte les permissions rendues par
    `compileProfile` (types de la méthode d'Alpha) pour un profil donné, attribué à Paul sur Alpha. Documents seule :
    `docReview.giveVisa` accordé sur un document d'un type rangé en Documents, refusé sur un élément d'un type à deux traits
    (« réunion » et « document ») ; Réunions seule : `meetings.restoreAttachmentFile` accordé, `meetings.removeAttachment` refusé
    sans la Suppression de Réunions et accordé avec. Si `access.createRole` refuse une permission rendue par `compileProfile`, ou
    si un résultat diffère : le dire (demande), sans toucher un service ni `profiles.ts`.
  - Aucun code produit n'est changé. Un service `module-rubric` ou `trait-rubrics` qui ne refuse pas : **demande** ; la méthode
    doit alors passer à `all-elements` (au plus prudent, par la coordination ou S2c-2), jamais « refusée à tout profil » sans
    décision.

**Essais** (`tests/unit/equipe-droits-s2c-*.test.ts`, `tests/integration/equipe-droits-s2c-*.test.ts`, rouges d'abord quand c'est
possible). Attentes de S2a et S2b qui changent par un déplacement : ancienne et nouvelle au journal, une ligne par méthode ;
aucune autre ne change (sinon : demande). **Mutations**, chacune tuée, sortie réelle au journal : S2c-1 et S2c-2 : une méthode passée en Suppression remise en Modification, et une méthode « à confirmer » rendue à la Modification (**si la session en a** ; sinon, à leur place : une méthode de `PROFILE_DELETE_METHODS` retirée de la liste, tuée par l'essai de la liste fermée) ; une méthode ajoutée à la liste fermée sans passer par le catalogue. S2c-3 : le contrôle du trait retiré de `context()` **dans la copie de travail, le temps
de la mutation, puis remis** (`git diff` vide sur `src/backend/**` au journal) : au moins un essai d'intégration tombe.
*(Orchestrateur, moment A, D-276.)*

**Fichiers** : S2c-1 et S2c-2 : `src/core/access/profiles.ts` (déplacements, `PROFILE_PENDING_EDIT_METHODS` et liste fermée
seulement), essais `tests/unit/equipe-droits-s2c-*` (nouveaux), essais `tests/unit/equipe-droits-s2a-*` et `-s2b-*` (attentes
changées par un déplacement seulement) ; S2c-3 : `tests/integration/equipe-droits-s2c-*` (nouveaux) ; toutes :
`docs/chantiers/EQUIPE-DROITS.md` (sous leur titre de journal seulement). **Lecture seule** : le contrat, `src/core/access/**`
hors `profiles.ts`, `src/backend/**`, `src/renderer/**`, la conception. **Jamais** : `catalog.ts`, `decision.ts`, un service, un
contrat (demande), le registre, `.github/`. *(Orchestrateur, moment A, D-276.)*

**Rejeu** : `tests/unit/access.test.ts`, `tests/unit/equipe-droits-*`, `tests/integration/equipe-droits-s1-indisponible.test.ts`,
`tests/integration/equipe-droits-s2c-*`, `tests/integration/access.test.ts` (aucun code du backend ne change), un vitest à la
fois ; `npm run typecheck` ; `npm run lint:boundaries` ; `node scripts/controle/check-overlaps.mjs --statique --chantier
EQUIPE-DROITS` au début et à la fin. *(Orchestrateur, moment A, D-276.)*

**Rapport final** : UC, fichiers, nombre d'écritures relues et verdicts (Modification, Suppression, selon le paramètre, rejeu,
à confirmer, non relues), méthodes déplacées (avec fichier et ligne), preuves d'intégration (S2c-3), commandes et sorties
réelles, mutations, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

### Journal de S2c-1

*(S2c-1, 2026-12-01, D-276. Branche `claude/equipe-droits-s2c-1`, partie de `01916cfb4`. UC-08, UC-36. Noyau pur : rien n'est branché.)*

**Résultat vérifié — point 1 (commit `3feda94`).** Liste tirée du code par `tests/unit/equipe-droits-s2c-tirage.ts` (catalogue `buildRules`, `profilePlaceOf`, `profileRightOf` ; aucune liste à la main) : **191** écritures ouvertes par la Modification à la tête de départ, comme attendu : 43 Projet et étapes, 36 Réunions, 33 `all-elements`, 31 `element`, 19 `workspace`, 14 Documents, 7 Temps, 6 `people-list`, 2 `own-time`. 107 dans les trois places de S2c-1, 84 pour S2c-2. Essai `equipe-droits-s2c-liste`.

**Résultat vérifié — point 4 (commit `fe48559`).** Constante `PROFILE_EDIT_METHODS` (`src/core/access/profiles.ts`) : chaque écriture ouverte par la Modification, avec sa raison (« relu ») ou `null` (« non relu »). Essai `equipe-droits-s2c-liste-fermee`, rouge avant la constante (`TypeError: Cannot convert undefined or null to object`), puis vert avec 191 « non relu ». L'essai compare la constante à la liste tirée du code : une écriture ajoutée au catalogue et ouverte par la Modification le fait tomber.

**Résultat vérifié — points 2 et 3 (commit `616bbc4` ; les deux points sont dans un seul commit, les raisons et la constante « à confirmer » touchant les mêmes lignes).** 107 écritures relues corps par corps. Méthode : les mots à relire en personne (`DELETE FROM`, `deleted_at`, `archived_at`, `removed_at`, `withdrawn`, `discard`, `purge`, `unlink`, `rmSync`, `rm(`, `DROP TRIGGER`, `INSERT OR REPLACE`, `ON CONFLICT`, `'replace'`, appels d'une méthode de `PROFILE_DELETE_METHODS`) ont été cherchés par moi dans tous les services des 107 méthodes, et chaque occurrence lue dans son corps ; six lectures en parallèle (sous-agents, lecture seule) ont lu les autres corps et leurs aides. Chaque fichier et ligne de début et de fin inscrit dans une raison a été recontrôlé contre le code (deux numéros rendus faux par une lecture déléguée, `surveys/files.ts` et `surveys/export.ts`, corrigés avant le commit). La raison de chaque méthode, avec fichier et ligne, est dans `PROFILE_EDIT_METHODS`.

Verdicts (107) :
- **Modification : 98.** Dont huit de `PROFILE_KEPT_EDIT_METHODS`, dont la raison écrite tient dans le corps : `checklist.remove`, `checklist.removeList`, `comment.remove` (réservé à l'auteur, `comments/service.ts` l. 192), `label.detach`, `automation.markUndone`, `assistantFill.undo`, `assistantFill.fill`, `imports.mappings.delete`.
- **Suppression : 0.** Aucune méthode déplacée ; `PROFILE_DELETE_METHODS` garde ses 31 méthodes.
- **Selon le paramètre : 3**, non déplacées (demandes 1 à 3) : `automation.setDueRepeat`, `connectors.apply`, `survey.open`.
- **Rejeu : 4**, non déplacées : `baselines.apply`, `imports.apply`, `report.record` (créations seulement, rien d'effacé) ; `survey.recordClosing` (porte l'effacement des bulletins bruts du poste, `surveys/service.ts` l. 742-743).
- **À confirmer : 2** : `survey.answer`, `survey.importResponse` (remplace sans retour ; exemple nommé par la consigne). Posées dans `PROFILE_PENDING_EDIT_METHODS`, lue par `profilePlaceOf` juste après `WHOLE_PROJECT`.
- **Non relues : 84** (S2c-2), figé par l'essai `equipe-droits-s2c-liste-fermee` (`UNREAD = 84`, zéro dans les trois places de S2c-1).

Constats de corps, sans changement de verdict (au rejeu seulement, jamais par un geste direct) : `links.create` remplace le lien de la même paire posé sur un autre poste (`core/links.ts` l. 202-228, l'autre gardé en réserve) ; `survey.update` et `survey.open` reçues du point ramènent au brouillon ou rouvrent le sondage clos ici (`surveys/service.ts` l. 508-522, 588-594) ; `board.resetDisplay` efface des réglages d'affichage sans effet (`boards/service.ts` l. 372) ; `board.moveCards` et `board.sortColumn` posent le rang d'une carte supprimée sans la ramener (`boards/archive.ts` l. 487, `boards/sort-copy.ts` l. 141). `automation.finishRun` vide le bilan des exécutions anciennes (`automations/service.ts` l. 614-617), la ligne reste. `connectors.update` efface le secret du coffre quand le serveur ou l'identifiant change (`connectors/service.ts` l. 1107). `connectors.run` ne peut ni supprimer, ni retirer, ni délier (`core/connectors/policy.ts` l. 55, revérifié `connectors/service.ts` l. 1617-1618).

**Attentes changées par les deux « à confirmer »**, une ligne par méthode ; aucune autre attente de S2a ou de S2b n'a changé :
- `survey.answer` — `equipe-droits-s2a-classement` : avant `{ rubric: pilotage, line: projet }`, après `{ outside, a-confirmer }` (la ligne « Projet et étapes » est tenue par `survey.create`) ; `equipe-droits-s2a-profils`, « modules » : avant accordée à la Modification de « Projet et étapes », après refusée en Modification comme en Suppression (`survey.create` la remplace dans la liste des accordées) ; « écart exact » : ajoutée aux pertes nommées.
- `survey.importResponse` — `equipe-droits-s2a-profils`, « écart exact » : ajoutée aux pertes nommées.
- Les deux — `equipe-droits-s2b-totaux` : `rubrique pilotage` 59 → 57, `a-confirmer` 17 → 19 ; « les treize… rien d'autre » devient les treize, les quatre lectures de l'assistant et les deux écritures de `PROFILE_PENDING_EDIT_METHODS`, nommées en clair. `equipe-droits-s2c-liste` : 191 → 189, Projet et étapes 43 → 41, part de S2c-1 107 → 105.

**Mutations** (dans la copie de travail, puis `git checkout` ; `git status` vide après), essais `tests/unit/equipe-droits-s2c-*` :
- M1, à la place de « une méthode passée en Suppression remise en Modification » (la session n'en a pas) : `survey.removeResponse` retirée de `PROFILE_DELETE_METHODS` → **9 échecs sur 17**, dont « la liste fermée est exactement la liste tirée du code » (`expected [ 'analysis.create', …(188) ] to deeply equal [ 'analysis.create', …(189) ]`) et `survey.removeResponse: expected true to be false`.
- M2, une « à confirmer » rendue à la Modification : `survey.answer` retirée de `PROFILE_PENDING_EDIT_METHODS` → **9 échecs sur 17**, dont `survey.answer: expected { kind: 'rubric', …(2) } to deeply equal { kind: 'outside', …(1) }` et `survey.answer: expected true to be false`.
- M3, une méthode ajoutée à la liste fermée sans le catalogue (`fantome.methode`) → **2 échecs sur 17** : `expected [ 'analysis.create', …(189) ] to deeply equal [ 'analysis.create', …(188) ]` ; `fantome.methode au catalogue: expected undefined to be 'write'`.

**Rejeu, sorties réelles** (un vitest à la fois) : `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits-` : 19 fichiers, **239 réussis**, 0 échec (230 à la tête de départ, plus 9 essais nouveaux). `npx vitest run tests/integration/equipe-droits-s1-indisponible.test.ts tests/integration/access.test.ts` : 2 fichiers, **11 réussis**. `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d'architecture : conformes. » `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « aucun chevauchement trouvé ». Aucun essai `tests/integration/equipe-droits-s2c-*` sur cette branche (S2c-3).

**Fichiers** : `src/core/access/profiles.ts` (`PROFILE_EDIT_METHODS`, `PROFILE_PENDING_EDIT_METHODS`, une ligne dans `profilePlaceOf`) ; nouveaux : `tests/unit/equipe-droits-s2c-tirage.ts`, `-s2c-liste.test.ts`, `-s2c-liste-fermee.test.ts`, `-s2c-relecture.test.ts` ; attentes changées : `tests/unit/equipe-droits-s2a-classement.test.ts`, `-s2a-profils.test.ts`, `-s2b-totaux.test.ts` ; cette fiche, sous ce titre. Aucun service, contrat, `catalog.ts` ni `decision.ts` touché.

**Demandes** (décisions de la coordination ; rien n'est déplacé d'ici là) :
1. `automation.setDueRepeat` (**[P]**) : condition exacte — `rule === null` et une série en service existe pour la carte (`automations/service.ts` l. 381-386 : mise de côté) ; ou `rule` donnée et la série retenue de la carte est mise de côté (l. 377-380, 413-417 : elle revient). Proposition : une fonction pure `dueRepeatNeedsDelete({ rule, existing })` (`existing` : `'none' | 'active' | 'aside'`), vraie pour (`null`, `active`) et (règle, `aside`), vraie au plus prudent pour une valeur inconnue ; le service l'appellera en S3a et exigera alors `automation.archiveRepeat` ou `automation.restoreRepeat` sur le projet. Point ouvert : la série d'une carte n'a pas de méthode d'archive à elle ; le droit à exiger (Suppression de « Projet et étapes », comme les répétitions, ou de la rubrique de la carte) est à trancher.
2. `connectors.apply` (**[P]**) : condition exacte — `choices.rows['item:<id>'] === 'delete_item'` sur une ligne disparue d'un tableur non entrant (`core/connectors/spreadsheet.ts` l. 550, 565 ; écriture `connectors/service.ts` l. 1859). L'écriture passe par `items.delete` **redécidé pour le compte** (`runServiceOperation`, l. 1633 ; `core/items.ts` l. 567) : une fois les profils branchés à la décision, un compte sans la Suppression sur la rubrique de l'élément y sera refusé sans rien ajouter. Proposition : s'en tenir à cette redécision, et le prouver par un essai d'intégration en S3a (profil « Modification » : la ligne `delete_item` est refusée, les autres passent). La décision `remove_row` retire une ligne du fichier d'échange (copie de l'ancienne version gardée) : fichier hors du produit, Modification.
3. `survey.open` (**[P]**) : condition exacte — sondage anonyme, appel non rejoué, bulletins tenus d'une ouverture précédente (`held > 0`) et `discardBallots === true` (`surveys/service.ts` l. 606-608) : ces bulletins, jamais comptés, sont effacés sans retour. Proposition : `surveyOpenNeedsDelete({ discardBallots })`, vraie si `discardBallots === true` ; le service exigera alors `survey.removeResponse` (Suppression de « Projet et étapes »).
4. `survey.close` (**point ouvert**), gardée en Modification : les bulletins bruts ne sont jamais listés un à un et sont fondus dans la synthèse. Deux cas où rien n'en reste : clôture sous le seuil (« pas assez de réponses pour une synthèse », l. 744-745) ; clôture d'un sondage nominatif sur un poste qui tient des bulletins d'une ancienne ouverture anonyme (`dropUncounted`, l. 706, le nombre reste au compteur). Si la coordination y voit une Suppression : la passer « à confirmer » ou « selon l'état », par S2c-2 ou la coordination.
5. `survey.answer` et `survey.importResponse` (« à confirmer », refusées à tout profil) : saisir une réponse sans remplacer reste une Modification par nature. Proposition : les rendre à la Modification de « Projet et étapes » avec une fonction pure `surveyAnswerNeedsDelete({ onDuplicate })`, vraie pour `'replace'`, que le service appellera en S3a pour exiger `survey.removeResponse`. Tant que ce n'est pas tranché, **un profil ne peut plus saisir ni importer une réponse nominative** : à dire au propriétaire si le refus dure jusqu'à S3a.
6. `proposals.accept` pose un lien `produced_by` vers la source (`core/proposals.ts` l. 604) sans le droit des liens du § 2.6 (ii) : même nature que le mineur (3) du moment C de S2b (`meetings.acceptProposal`). À trancher avec lui.
7. Rubriques (aucun reclassement fait) : `label.create` est en `all-elements` alors que `label.update` et `label.remove` sont en « Projet et étapes » ; `connectors.m365Agenda` crée une connexion (`connectors/microsoft/service.ts` l. 783) ; `imports.execute` et `imports.apply` peuvent créer un projet entier (`imports/service.ts` l. 882, `projects.create` redécidé, `core/projects.ts` l. 335) ; `items.transition` d'une réunion close écrit un brouillon de compte rendu du module Réunions (l'élément est alors de la rubrique Réunions) ; `automation.setPaused` sur le projet met aussi les règles en pause (`rules/service.ts` l. 131-133) ; `board.setIntakeColumn` (Projet et étapes) range des cartes, redécidé carte par carte (`boards/archive.ts` l. 331).

**Limites.** **[O]** Les corps sans mot sensible ont été lus par des lectures déléguées ; j'ai recontrôlé leurs lignes de début et de fin et relu moi-même les services des tableaux, automatisations, règles, liens, sondages, étiquettes, cases, commentaires, la suppression d'élément et l'application d'un connecteur, mais pas chaque ligne des 107 corps. **[O]** Les fonctions pures du domaine appelées par les services (`validate*`, `judgeModeChange`, `planSheetSync`, `surveyTransition`…) n'ont pas été relues : elles n'écrivent pas. **[O]** Le crochet de capture de la synchronisation et le répartiteur ne sont pas dans le périmètre. **[O]** Aucun essai ne tombe si un service relu change : la liste fermée protège le catalogue, pas les corps (même limite que S2b ; S2c-3 la traite pour les seize écritures « entité »). **[H]** Demande 2 : la redécision de `items.delete` suffira une fois les profils branchés ; non essayé (S3a).

### Journal de S2c-2

*(S2c-2 coupée en S2c-2a et S2c-2b par la coordination le 2026-12-02 : leurs journaux sont plus bas, sous leurs titres.)*

### Journal de S2c-3

*(Session S2c-3, 2026-12-01, niveau 3. Tête de départ `01916cfb4` ; branche `claude/equipe-droits-s2c-3`. Marques : **[V]** vérifié
par une commande exécutée, **[L]** lu dans le code, **[O]** limite ou point ouvert, **[D]** demande.)*

**UC** : UC-08, UC-36. **Fichier créé** : `tests/integration/equipe-droits-s2c-entites.test.ts` (8 essais, 4 groupes). **Aucun
fichier de `src/` changé** ; `profiles.ts` non touché ; aucune méthode à reclasser.

**Montage** **[V]** : API réelles (`testEnv`, `BackendApp`), comme `equipe-droits-s1-indisponible`. Méthode d'essai `test.droits` :
la méthode documentaire d'essai (`action`, `decision`, `reunion`, `note`) plus un type `seance` à deux traits (« réunion » et
« document », rangé en Réunions par `profileRubricOfTraits`). Projet Alpha, une réunion, une action.

**Point 1 — `module-rubric`, huit méthodes de réunion** **[V]**. **Voie choisie : écriture en base**, pas l'évolution de la
méthode : les lignes sont créées par l'API sur la réunion (`meetings.addAgendaPoint` × 2, `addParticipant`, `addAttachment`,
`createProposal` × 2), puis rattachées à l'action par `requireSession().db` (`UPDATE … SET meeting_id` sur `meeting_agenda`,
`meeting_participants`, `meeting_attachments`, `meeting_proposals` ; pour la pièce jointe, `relative_path` suit, sinon
`removeAttachment` refuse avant `context()` par la garde du dossier, `meetings/service.ts` l. 941-945).
- Cible juste : les huit passent et écrivent chacune au moins un événement ; état final relu par `meetings.get`.
- Cible rattachée à une action : les huit répondent `VALIDATION` « Cet élément n’est pas une réunion. » ; rien n'est écrit
  (nombre d'événements, de points, de participants, de pièces, états des propositions, action relue : inchangés).
- Garde ajoutée : rattachées à une `seance` (deux traits), les huit passent : un type à deux traits est bien une réunion pour le
  service, et il est rangé en Réunions.
- Essai mené en poste seul (sans équipe) : c'est le refus **du service** qui est prouvé, pas celui de `decide`.

**Point 2 — `trait-rubrics`, `documents.generate` sans `documentId`** **[V]**. Modèle de type `note` : l'élément créé est une
`note` ; modèle de type `seance` : l'élément créé est une `seance` (porte le trait « document », rangée en Réunions : d'où « la
rubrique de chaque type qui porte le trait »). Type sans le trait : `documents.importTemplate` avec `typeKey: 'action'` refusé
(`VALIDATION`, « Le type « Action » n’est pas un type de document (usage « document »). ») ; puis, en base, le type du modèle
publié passé à `action` (`UPDATE document_templates SET type_key`) : `documents.generate` refusé par les mêmes mots, aucun
élément créé.

**Point 3 — `all-elements`, sept méthodes : état réel figé, aucun refus** **[V]**.
- `meetings.restoreAttachmentFile` : sur une réunion, le fichier retiré du disque est reposé, sans événement, sans ligne changée
  (ligne de `meeting_attachments` identique, révision de la réunion identique). Pièce rattachée en base à une action : le
  service **rétablit quand même** (fichier posé sous `files/meetings/<action>/…`), sans rien écrire en base. Il ne passe donc pas
  par `context()` : le classement prudent tient.
- `docReview.giveVisa`, `inscribeVisa`, `changeVisa`, `close`, `withdraw` : toutes acceptées sur un document de type `seance`
  (rangé en Réunions), ouvert par `documents.importFile` et `docReview.open` (API seules). Le service ne relit pas le type.
- `documents.syncExternal { documentId }` sur ce même document : accepté, une version « hors application » enregistrée
  (2 versions). Si l'un de ces services se met à refuser, l'essai tombe et le classement est relu.

**Point 4 — preuve en produit par les permissions compilées (réserve B1)** **[V]**. Équipe activée ; un rôle d'avant
(`access.createRole` avec `permissions`) porte la sortie de `compileProfile(profil, Alpha, types de la méthode d'Alpha)`,
attribué à Paul sur Alpha (`access.assign`, portée projet). **`access.createRole` n'a refusé aucune permission** : le rôle
rendu porte exactement la liste de `compileProfile` (comparaison entière, trois profils).
- **Documents seule** (`documents: 'edit'`) : `docReview.giveVisa` est rendue pour `type:note` seulement, jamais sur le projet.
  Paul vise le document de type `note` (**accordé**, visa « favorable », posé par Paul) ; sur le document de type `seance` :
  **`FORBIDDEN`**, le visa reste vide. La conséquence retirée par la coordination (B1) est donc confirmée : un profil
  « Documents » seul **vise** un document d'un type rangé en Documents, par la permission par type de S2a ; il ne vise pas un
  type à deux traits (rangé en Réunions). **Rien n'est perdu du visa pour un type « document » simple.**
- **Réunions seule** : en Modification, `meetings.restoreAttachmentFile` rendue pour `type:reunion` et `type:seance` (pas sur le
  projet) : **accordée** à Paul (fichier rétabli) ; `meetings.removeAttachment` n'est pas rendue : **`FORBIDDEN`**, le fichier
  reste. En Suppression, `removeAttachment` rendue sur le projet et les deux types : **accordée**, pièce retirée.
- Aucun résultat ne diffère de l'attendu de la consigne.

**Commandes et sorties réelles** **[V]** :
- `npx vitest run tests/integration/equipe-droits-s2c-entites.test.ts` : `Test Files 1 passed (1)`, `Tests 8 passed (8)`.
- Rejeu : `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits- tests/integration/equipe-droits-s1-indisponible.test.ts
  tests/integration/equipe-droits-s2c- tests/integration/access.test.ts` : `Test Files 19 passed (19)`, `Tests 241 passed (241)`.
- `npm run typecheck` : aucune erreur (état final). `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « Verdict : aucun
  chevauchement trouvé ».
- `git diff 01916cfb4 -- src` : vide (0 ligne).

**Mutation** **[V]** — contrôle du trait retiré de `context()` dans la copie de travail (`meetings/service.ts` l. 230 :
`if (!type?.traits.includes('meeting')) throw` → `if (!type) throw`), puis remis aussitôt :

```
 ❯ tests/integration/equipe-droits-s2c-entites.test.ts (8 tests | 1 failed)
     × cible juste : les huit passent ; même cible rattachée à une action : « Cet élément n’est pas une réunion. », rien n’est écrit
-   "meetings.updateAgendaPoint : VALIDATION Cet élément n’est pas une réunion.",
…   (les huit méthodes, même ligne)
+   "meetings.updateAgendaPoint : ACCEPTÉ",
+   "meetings.moveAgendaPoint : ACCEPTÉ",
+   "meetings.removeAgendaPoint : ACCEPTÉ",
+   "meetings.updateParticipant : ACCEPTÉ",
+   "meetings.removeParticipant : ACCEPTÉ",
+   "meetings.removeAttachment : ACCEPTÉ",
+   "meetings.acceptProposal : ACCEPTÉ",
+   "meetings.rejectProposal : ACCEPTÉ",
 Test Files  1 failed (1)      Tests  1 failed | 7 passed (8)
```

TUÉE. Après remise : `git diff --stat -- src/backend` vide, `git status --short` sans fichier de `src/`.

**Limites** **[O]** :
1. Les essais sont des essais d'état (verts dès l'écriture) : le rouge d'abord n'était pas possible sans changer un service ;
   seule la mutation ci-dessus les a fait tomber. Une seule mutation jouée (celle demandée).
2. `documents.syncExternal { projectId }` (relevé d'un projet entier) n'est pas exercé : seul l'appel direct sur un document,
   qui justifie le classement, l'est.
3. `docReview.*` est figé sur un type à deux traits ; le cas « type qui a perdu le trait « document » après une évolution de la
   méthode » (`docContext`) n'est pas monté.
4. Point 4 : `restoreAttachmentFile` est accordée à Réunions seule par la permission **par type** (le crochet du module rend la
   réunion) ; la permission de portée « projet » de cette méthode (toutes les rubriques d'éléments) n'est pas exercée ici.
5. Le refus `FORBIDDEN` est relevé par son code, pas par ses mots (les mots des refus sont pour S3a).
6. Les commits des points 1 à 3 portent le fichier d'essai tronqué à leur groupe (imports des groupes suivants déjà présents) ;
   le typecheck a été joué sur l'état final seulement.

**Demandes** **[D]** : aucune bloquante. Aucun service `module-rubric` ou `trait-rubrics` ne manque de refuser ; aucune permission
refusée par `access.createRole`. À noter pour la coordination, sans demande de changement : `meetings.restoreAttachmentFile` pose
un fichier sous le dossier de l'élément porteur quel que soit son type (constat du point 3, cas impossible par l'API) ; la
demande 1 de S2b (B1) peut être close sur la preuve du point 4.

### 2026-12-02 — S2c-1 et S2c-3 : moments C et intégration (coordination)

- **S2c-1, relecture indépendante du moment C** (niveau 3, Fable 5.2, `01916cfb4..418d7178b`) : « **conforme avec réserves** »,
  aucun bloquant. **Aucune écriture des 107 classée « Modification » ne supprime, n'archive, ne met de côté ni ne fait revenir
  une chose entière par un geste direct** (corps relus en personne pour tous les mots sensibles ; contrôle croisé de tous les
  appels d'une aide de suppression ou d'archivage dans `src/backend` : hors méthodes de Suppression, seuls
  `connectors/service.ts` l. 1859 et `imports.revert`). Mutations rejouées (liste fermée, M2), tuées. Intégrée. *(Orchestrateur,
  moment C, D-276.)*
- **S2c-3, relecture indépendante du moment C** (niveau 3, Fable 5.2, `01916cfb4..4bdb9f8ac`) : « **conforme** ». Refus du
  service prouvé pour les huit méthodes de réunion (mutation de `context()` rejouée : tuée) ; preuve en produit par permissions
  compilées : Documents seule vise une note, pas une séance (deux traits) ; Réunions seule restaure une pièce jointe, la retire
  seulement avec la Suppression. **Demande 1 de S2b close** sur cette preuve. Intégrée. Mineurs gardés (non bloquants) : une
  formulation de l'essai sur `docReview.*` (« sans relire le type ») à resserrer ; pas de témoin « Paul sans rôle » ; fichier sur
  le disque non relu après un refus de `removeAttachment` ; `restoreAttachmentFile` pose un fichier sous le dossier de l'élément
  porteur quel que soit son type (impossible par l'API ; noté). *(Orchestrateur, moment C, D-276.)*
- **Demandes de S2c-1** (choix de la coordination, au plus prudent, réversibles ; conception § 7.3 « Cas tranchés par la
  coordination après S2c-1 ») : **1** `automation.setDueRepeat` : accordée, fonction pure `dueRepeatNeedsDelete`, droit exigé = **la Suppression sur la rubrique de la carte** : droit de `items.delete` sur cette carte (place `element`, réponse 3 de D-276) ; `automation.archiveRepeat`, méthode de projet (`catalog.ts` l. 1107), n'est pas la bonne référence (correction C1 de la relecture du complément, choix de la coordination). **2** `connectors.apply` :
  s'en tenir à la redécision de `items.delete` ; **S3a** pose l'essai d'intégration qui le prouve. **3** `survey.open` : accordée,
  `surveyOpenNeedsDelete({ discardBallots })` exige le droit de `survey.removeResponse`. **4** `survey.close` : **reste une
  Modification**, même sous le seuil (fin normale ; effacement des bulletins bruts = garantie d'anonymat) ; dit au propriétaire.
  **5** `survey.answer` et `survey.importResponse` : rendues à la Modification de « Projet et étapes » avec
  `surveyAnswerNeedsDelete({ onDuplicate })`, vraie pour `'replace'`, qui exige le droit de `survey.removeResponse`. **6** liens de
  provenance posés par l'acceptation d'une proposition (`produced_by`, `decided_in`) : sans le droit des liens du § 2.6 (ii)
  (ils ne sont pas choisis par la personne). **7** rubriques : `label.create` reste en `all-elements` (plus strict que
  `label.update`, prudent) ; autres constats notés, aucun reclassement. Le code des points 1, 3 et 5 est confié à **S2c-2**
  (complément ci-dessous). *(Orchestrateur, D-276.)*
- **Réserves de S2c-1 reprises dans S2c-2** : R1 le verdict « remplace sans retour » est **borné** à « une ligne d'une chose
  entière remplacée » (une réponse, une version) ; le contenu d'une chose changé sans historique complet (`analysis.update`,
  `imports.mappings.save`) reste une Modification ; R2 la raison de `survey.open` dit aussi la réouverture, à l'origine, d'un
  sondage nominatif clos (`src/core/surveys/model.ts` l. 219-225 : changement d'état, Modification) ; R3 `board.setDisplay` et
  `board.resetDisplay` (rejeu seulement) relus avec les rejeux en S3b ; R4 l'attente « écart exact » de `-s2a-profils` nomme les
  méthodes de `PROFILE_PENDING_EDIT_METHODS` en clair au lieu de `Object.keys`. *(Orchestrateur, D-276.)*

#### Complément de la coordination pour S2c-2, coupée en S2c-2a et S2c-2b *(Orchestrateur, moment A, D-276.)*

- Relecture indépendante de ce complément (moment A, niveau 3, Fable 5.2) : « prête avec corrections » ; sept corrections
  reprises (C1 droit de la série d'une carte tranché par la coordination : Suppression sur la rubrique de la carte, méthode
  `items.delete` ; C2 quatre états de la série ; C3 conditions exactes des deux fonctions de sondage ; C4 constante et essai qui
  lient chaque « selon le paramètre » à sa fonction ; C5 attentes à remettre nommées ; C6 fichiers ; C7 critère « remplace sans
  retour » défini) ; coupe proposée retenue. **Un seul titulaire de `profiles.ts` à la fois** : S2c-2b part après l'intégration
  de S2c-2a. Chacune écrit seulement sous son titre de journal. *(Orchestrateur, moment A, D-276.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen**, pour chacune. Raison : calcul des droits. **UC** : UC-08, UC-36. Passage CH-296.
  Branches `claude/equipe-droits-s2c-2a` puis `claude/equipe-droits-s2c-2b`, parties de `claude/orch-sauvegarde` (tête du
  lancement de chacune). *(Orchestrateur, moment A, D-276.)*

**S2c-2a**, un commit par point *(Orchestrateur, moment A, D-276.)*
- **A. Trois fonctions pures** dans `src/core/access/profiles.ts`, sur le modèle de `ruleActionsNeedDelete`, que S3a appellera
  (non branchées ici) :
  - `dueRepeatNeedsDelete({ rule, existing })` (`existing` : `'none'` aucune série pour la carte ; `'active'` série **non mise
    de côté, en marche ou en pause** (`archived_at` nul, `automations/service.ts` l. 382) ; `'aside'` série mise de côté.
    `rule` : `null` ou toute autre valeur, non validée ici. Vraie pour (`null`, `'active'`) et pour (non `null`, `'aside'`) ;
    fausse pour (`null`, `'none'`), (`null`, `'aside'`), (non `null`, `'none'`), (non `null`, `'active'`) ; vraie pour tout
    autre `existing`, `'paused'` et `'unreadable'` compris : S3a traduira l'état lu l. 377-380 vers ces trois mots, sans passer
    `stored.state`) ;
  - `surveyOpenNeedsDelete({ discardBallots })` : vraie si et seulement si `discardBallots === true` (le service ne jette rien
    pour une autre valeur, `surveys/service.ts` l. 607 ; pas de « valeur inconnue » ici) ;
  - `surveyAnswerNeedsDelete({ onDuplicate })` : fausse pour `undefined` et `'keep'`, vraie pour `'replace'` et pour toute autre
    valeur (prudence assumée : vraie pour `'replace'` même sans réponse du même nom, l. 805-809 ; le commentaire le dit).
  Une constante `PROFILE_PARAMETER_DELETE_METHODS` dit, pour chacune des **quatre méthodes** (`automation.setDueRepeat`,
  `survey.open`, `survey.answer`, `survey.importResponse`), la méthode dont le droit est alors exigé : **`items.delete` sur la
  carte** pour `automation.setDueRepeat` (la session ne choisit pas : la constante porte la méthode écrite ici) ;
  `survey.removeResponse` pour les trois autres. La raison de chacune dans `PROFILE_EDIT_METHODS` commence par « SELON LE
  PARAMÈTRE » et nomme sa fonction (comme `rule.create` nomme `ruleActionsNeedDelete`). Un essai exige que toute raison « SELON
  LE PARAMÈTRE » soit ou bien une clé de cette constante, ou bien `connectors.apply` (redécision de `items.delete`, demande 2),
  nommée en clair ; et que chaque méthode exigée soit dans `PROFILE_DELETE_METHODS` ou soit `items.delete`. Essais : chaque cas
  des trois fonctions, valeurs inconnues comprises.
- **B. `survey.answer` et `survey.importResponse`** retirées de `PROFILE_PENDING_EDIT_METHODS` et rendues à la Modification de
  « Projet et étapes » (raison « SELON LE PARAMÈTRE », fonction nommée). Attentes de `-s2a-classement` (l. 111-112),
  `-s2a-profils` (l. 325-326, 519-520) et `-s2b-totaux` (l. 28, 43, 61-63) rendues à leur état de `01916cfb4` (`git diff
  01916cfb4 616bbc4d7 -- tests/unit` les donne), ancienne et nouvelle au journal. `-s2c-liste` : 189 → 191, 41 → 43, 105 → 107.
  `-s2c-relecture` (né en S2c-1, pas d'état d'avant) est **récrit** : `PENDING` vide ; les essais « aucun profil ne les
  donne » retirés ; `BY_PARAMETER` à cinq méthodes ; 105 → 107. `-s2c-liste-fermee` : `UNREAD` reste 84. **R4** : la ligne
  `...Object.keys(PROFILE_PENDING_EDIT_METHODS)` de `-s2a-profils` (l. 520) est retirée.
- **C.** R2 : la raison de `survey.open` dit aussi la réouverture, à l'origine, d'un sondage nominatif clos
  (`src/core/surveys/model.ts` l. 219-225 : changement d'état, Modification).
- **Mutations**, chacune tuée, sortie réelle au journal : `dueRepeatNeedsDelete` ou `surveyAnswerNeedsDelete` qui rend `false`
  pour une valeur inconnue ; `survey.answer` rendue sans sa fonction (raison « Modification » simple, clé retirée de
  `PROFILE_PARAMETER_DELETE_METHODS`) ; `automation.setDueRepeat` liée à `automation.archiveRepeat` au lieu de `items.delete`.
- **Fichiers**, en plus de la clause de la section S2c : `src/core/access/profiles.ts` reçoit aussi les trois fonctions,
  `PROFILE_PARAMETER_DELETE_METHODS` et les raisons changées de B et C ; les essais `-s2c-liste`, `-s2c-liste-fermee` et
  `-s2c-relecture` de S2c-1 sont modifiés (B), un essai `-s2c-*` nouveau porte A ; R4 est une attente changée sans
  déplacement, permise ici. Toujours jamais : un service, `catalog.ts`, `decision.ts`, `index.ts`, un contrat. Journal sous
  « ### Journal de S2c-2a ». Rejeu et rapport : ceux de la section S2c.

**S2c-2b**, après l'intégration de S2c-2a *(Orchestrateur, moment A, D-276.)*
- La relecture des 84 (sous-section « S2c-2 » ci-dessus, mineurs du moment C de S2b compris), avec le **critère borné de R1**,
  qui **remplace** la première branche de « Remplace sans retour » de la règle commune (« un contenu écrasé sans version
  gardée » est retirée) : le verdict « à confirmer » ne vaut que si une **chose entière de la liste du point 2** (réponse,
  version, fichier joint, document, modèle…) est **effacée ou écrasée sur le disque et qu'une autre prend sa place**, sans que
  l'ancienne reste lisible ou restaurable (`DELETE` puis `INSERT`, `INSERT OR REPLACE` sur sa ligne, fichier réécrit au même
  chemin sans copie). Changer les champs d'une ligne qui garde son identifiant (`UPDATE`), ou remplacer en bloc des détails
  (participants, points, cases), reste une Modification. Le doute hors de ce test : « à confirmer » ordinaire, avec la limite de
  dix. Une méthode « selon le paramètre » trouvée : fonction proposée (demande), pas codée.
- Pousser la branche après chaque place entière relue ; si la relecture ne tient pas, s'arrêter à une place entière (Réunions,
  puis Documents, Temps, `workspace`, `people-list`, `own-time`) et le dire, `UNREAD` figé au nombre restant. Journal sous
  « ### Journal de S2c-2b ».

**Points ouverts pour S3a, S3b et l'écran** *(Orchestrateur, D-276.)* : (1) les trois fonctions ne valent qu'à l'origine : S3a ne
les appelle pas sous `replayed` ; S3b tranche le rejeu ; (2) conséquences à dire au propriétaire : un profil en Modification
seule ne décoche plus « répéter » sur une carte, n'ouvre plus un sondage anonyme en jetant des bulletins non comptés, et ne
remplace plus une réponse en double (il garde les deux) ; (3) S4 : l'écran ne propose pas « remplacer » à qui serait refusé
(`src/renderer/features/surveys/duplicate.tsx`) ; (4) S3a peut affiner `surveyAnswerNeedsDelete` au service (`same.length > 0`,
`surveys/service.ts` l. 805).

**2026-12-02 — S2c-2a : moment C et intégration (coordination).** Relecture indépendante du moment C (niveau 3, Fable 5.2) :
« conforme avec réserves », aucun bloquant ; fichiers dans le périmètre ; attentes de S2a et S2b rendues à `01916cfb4` (différentiel
vide) ; `PROFILE_DELETE_METHODS` à 31 ; trois conditions des services relues contre le code ; rejeu vert (251 essais d'unité,
18 d'intégration, typecheck, frontières, chevauchements) ; trois mutations de la relecture tuées. Intégrée dans `claude/orch-sauvegarde`.
*(Orchestrateur, moment C, D-276.)*
- **Choix tranchés par la coordination** (au plus prudent, réversibles) : (a) une entrée qui n'est pas un objet répond **vrai**
  pour les **trois** fonctions ; `surveyOpenNeedsDelete` est donc aligné (aujourd'hui « faux », sans risque réel puisque le
  contrat est strict, mais non épinglé par un essai) ; (b) `rule: undefined` vaut « règle donnée » : gardé ; (c) chemins courts
  des raisons gardés. *(Orchestrateur, moment C, D-276.)*
- **À faire par S2c-2b** (titulaire suivant de `profiles.ts`), un commit à part, avant la relecture des 84 : (1) `surveyOpenNeedsDelete`
  rend `true` pour une entrée qui n'est pas un objet (`if (input === null || typeof input !== 'object') return true;` puis
  `return input.discardBallots === true;`), commentaire « Pour un objet, vrai si et seulement si `discardBallots === true` ; une
  entrée qui n'est pas un objet répond vrai, comme les deux autres fonctions (au plus prudent). », et dans
  `tests/unit/equipe-droits-s2c-parametre.test.ts` trois attentes `toBe(true)` pour `null`, `undefined` et `'true'` ; (2) une
  phrase dans l'en-tête de `PROFILE_EDIT_METHODS` : « Chemins des raisons : relatifs à `src/backend/modules/`, sauf ceux qui
  commencent par `core/`, relatifs à `src/`. » ; (3) les raisons ne contiennent jamais le mot « phase » ou « phases » (garde SM-27
  de `tests/unit-web/e-methode-mots.test.ts`, qui balaie toutes les chaînes du code) : écrire « noyau des jalons », comme les
  trois raisons recalées par la coordination (`df26dbdc1`), et rejouer cet essai. *(Orchestrateur, moment C, D-276.)*
- **Points ouverts pour S3a** (ajoutés à ceux ci-dessus) : (5) **[O]** le droit exigé se décide sur la **cible** de l'appel, pas
  avec ses paramètres tels quels : `items.delete` avec `{ id: p.itemId }` pour `automation.setDueRepeat` ; `survey.removeResponse`
  sur le projet du sondage (son `id` y désigne une réponse, pas un sondage : `src/core/access/catalog.ts` l. 979-988) ; (6) **[O]**
  `surveyOpenNeedsDelete` répond vrai pour `discardBallots: true` même sans bulletin tenu (l'écran ne l'envoie que s'il en tient :
  `SurveysTab.tsx` l. 436-440) ; S3a peut affiner au service (`held > 0`, `surveys/service.ts` l. 606) ; (7) **[O]**
  `survey.importResponse` appelle `answer` et se journalise sous `survey.answer` (l. 861) : le droit est exigé une seule fois, et
  S3b ne verra au rejeu que `survey.answer` ; (8) **[O]** un sondage anonyme revenu au brouillon après une clôture défaite efface
  son témoin de compteur sans `discardBallots` (l. 750-753) : pas une chose entière de la liste, la fonction répond faux, voulu.
  *(Orchestrateur, moment C, D-276.)*

### Journal de S2c-2a

*(S2c-2a, 2026-12-02, D-276. Branche `claude/equipe-droits-s2c-2a`, partie de `f420e3705`. UC-08, UC-36. Noyau pur : rien n'est branché au service, à l'écran ni à la synchronisation. La relecture des 84 écritures n'est pas faite ici : S2c-2b.)*

**Résultat vérifié — point A (commit `5bf0b20`).** Dans `src/core/access/profiles.ts`, après `ruleActionsNeedDelete` : `dueRepeatNeedsDelete({ rule, existing })`, `surveyOpenNeedsDelete({ discardBallots })`, `surveyAnswerNeedsDelete({ onDuplicate })` et la constante `PROFILE_PARAMETER_DELETE_METHODS` (`automation.setDueRepeat` → `items.delete` ; `survey.open`, `survey.answer`, `survey.importResponse` → `survey.removeResponse`). Essai nouveau `tests/unit/equipe-droits-s2c-parametre.test.ts` (12 essais), rouge avant le code (12 échecs sur 12, les fonctions n'existaient pas), vert après. Il couvre chaque cas des trois fonctions, valeurs inconnues comprises, et exige : la constante égale, en clair, aux quatre liens ; chaque méthode exigée dans `PROFILE_DELETE_METHODS` ou égale à `items.delete` ; toute raison « SELON LE PARAMÈTRE » de la liste fermée clé de la constante, ou `connectors.apply` nommée en clair ; chaque clé de la constante dans la liste fermée, sa raison commençant par « SELON LE PARAMÈTRE » et nommant sa fonction et la méthode exigée. Les raisons de `automation.setDueRepeat` et de `survey.open` nomment leur fonction. Corps relus par moi avant d'écrire les commentaires : `src/backend/modules/automations/service.ts` l. 371-417 (mise de côté l. 381-386, retour `archived_at = NULL` l. 413-417), `src/backend/modules/surveys/service.ts` l. 606-608 (`discardBallots`), l. 791-822 (`answer`, `DELETE` l. 809), l. 853-863 (`importResponse`).

Choix d'écriture, **propositions** à relire au moment C (aucun n'est dicté par le complément) : une entrée qui n'est pas un objet (`null`, `undefined`, une chaîne) répond **vrai** pour `dueRepeatNeedsDelete` et `surveyAnswerNeedsDelete` (au plus prudent) et **faux** pour `surveyOpenNeedsDelete` (« si et seulement si `discardBallots === true` ») ; `rule: undefined` vaut « règle donnée » (le service ne teste que `p.rule === null`, l. 381).

**Résultat vérifié — point B (commit `a6c7eed`).** `PROFILE_PENDING_EDIT_METHODS` est vide (la constante et sa lecture par `profilePlaceOf` restent) ; `survey.answer` et `survey.importResponse` sont dans `PROFILE_EDIT_METHODS`, raison « SELON LE PARAMÈTRE », fonction `surveyAnswerNeedsDelete` nommée. Attentes rendues à leur état de `01916cfb4` (`git diff 01916cfb4 -- ` sur les trois fichiers : vide), ancienne (fin de S2c-1) et nouvelle :
- `survey.answer` — `equipe-droits-s2a-classement` : avant `{ outside, a-confirmer }` (et `survey.create` tenant la ligne « Projet et étapes »), après `{ rubric: pilotage, line: projet }`, la ligne `survey.create` retirée ; `equipe-droits-s2a-profils`, « modules » : avant refusée en Modification comme en Suppression, après accordée à la Modification de « Projet et étapes » (elle reprend la place de `survey.create` dans la liste des accordées) ; « écart exact » : retirée des pertes nommées.
- `survey.importResponse` — `equipe-droits-s2a-profils`, « écart exact » : retirée des pertes nommées.
- **R4** — `equipe-droits-s2a-profils` : la ligne `...Object.keys(PROFILE_PENDING_EDIT_METHODS)` et son import sont retirés.
- Les deux — `equipe-droits-s2b-totaux` : `rubrique pilotage` 57 → 59, `a-confirmer` 19 → 17 ; l'essai redevient « les treize écritures, et les quatre lectures de l'assistant ; rien d'autre ». `equipe-droits-s2c-liste` : 189 → 191, Projet et étapes 41 → 43, part de S2c-1 105 → 107.
- `equipe-droits-s2c-relecture`, récrit : `PENDING` vide ; l'essai « aucun profil ne les donne » et l'essai « hors rubriques, à confirmer » retirés, remplacés par « rendues à la Modification de Projet et étapes : place, droit, liste fermée » ; `BY_PARAMETER` à cinq méthodes ; 105 → 107 ; l'essai des sondages accorde aussi `survey.answer` et `survey.importResponse` à la Modification de « Projet et étapes » et les refuse à un profil sans cette rubrique.
- `equipe-droits-s2c-liste-fermee` : inchangé, `UNREAD` reste 84. `equipe-droits-s2c-parametre` : le passage « encore à confirmer » du point A est remplacé par l'exigence que les quatre clés soient dans la liste fermée.
Aucune autre attente de S2a ou de S2b n'a changé. Aucune méthode n'est déplacée vers la Suppression : `PROFILE_DELETE_METHODS` garde ses 31 méthodes.

**Résultat vérifié — point C (commit `0640aa7`).** R2 : la raison de `survey.open` dit aussi « ouvre un brouillon ou, à l'origine, rouvre un sondage nominatif clos (core/surveys/model.ts l. 219-225 : changement d'état, Modification ; un sondage anonyme clos ne se rouvre pas) » ; lignes relues dans `surveyTransition`. Un essai de `-s2c-relecture` l'exige, rouge avant la raison (`expected 'SELON LE PARAMÈTRE (`surveyOpenNeedsD…' to contain 'rouvre un sondage nominatif clos (cor…'`).

**Verdicts à la fin de S2c-2a** (191 écritures ouvertes par la Modification) : relues 107 — Modification 98, selon le paramètre 5 (`automation.setDueRepeat`, `connectors.apply`, `survey.answer`, `survey.importResponse`, `survey.open`), rejeu 4, à confirmer 0, Suppression 0 ; **non relues 84** (S2c-2b).

**Mutations** (dans la copie de travail, puis `git checkout -- src/core/access/profiles.ts` ; `git status` vide après chacune), `npx vitest run tests/unit/equipe-droits-s2c` (29 essais) :
- M1a, `dueRepeatNeedsDelete` rend `false` pour un état inconnu → **1 échec sur 29** : « au plus prudent : tout autre état de la série répond vrai », `paused: expected false to be true`.
- M1b, `surveyAnswerNeedsDelete` rend `false` pour une valeur inconnue (`return onDuplicate === 'replace'`) → **1 échec sur 29** : « au plus prudent : toute autre valeur répond vrai », `Replace: expected false to be true`.
- M2, `survey.answer` rendue sans sa fonction (raison sans « SELON LE PARAMÈTRE », clé retirée de la constante) → **2 échecs sur 29** : `-s2c-parametre`, « quatre méthodes, chacune liée en clair » (`expected { …(3) } to deeply equal { …(4) }`) ; `-s2c-relecture`, « selon le paramètre : cinq méthodes » (`expected [ 'automation.setDueRepeat', …(3) ] to deeply equal [ 'automation.setDueRepeat', …(4) ]`).
- M3, `automation.setDueRepeat` liée à `automation.archiveRepeat` → **2 échecs sur 29** : « quatre méthodes, chacune liée en clair » (`expected { …(4) } to deeply equal { …(4) }`) ; « sa raison… nomme sa fonction et la méthode exigée » (`expected 'SELON LE PARAMÈTRE (`dueRepeatNeedsDe…' to contain '`automation.archiveRepeat`'`). `automation.archiveRepeat` étant dans `PROFILE_DELETE_METHODS`, seul le lien écrit en clair dans l'essai tue cette mutation.

**Rejeu, sorties réelles** (un vitest à la fois) : `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits-` : 20 fichiers, **251 réussis**, 0 échec. `npx vitest run tests/integration/equipe-droits-s1-indisponible.test.ts tests/integration/equipe-droits-s2c- tests/integration/access.test.ts` : 3 fichiers, **19 réussis**. `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. » `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « aucun chevauchement trouvé ».

**Fichiers** : `src/core/access/profiles.ts` (trois fonctions, `PROFILE_PARAMETER_DELETE_METHODS`, `PROFILE_PENDING_EDIT_METHODS` vidée, cinq raisons de `PROFILE_EDIT_METHODS` : deux ajoutées, trois changées) ; nouveau : `tests/unit/equipe-droits-s2c-parametre.test.ts` ; modifiés : `tests/unit/equipe-droits-s2c-liste.test.ts`, `-s2c-relecture.test.ts` ; rendus à `01916cfb4` : `tests/unit/equipe-droits-s2a-classement.test.ts`, `-s2a-profils.test.ts`, `-s2b-totaux.test.ts` ; cette fiche, sous ce titre. Aucun service, contrat, `catalog.ts`, `decision.ts` ni `index.ts` touché (les exports passent par `export * from './profiles'`, déjà en place).

**Demandes** *(EQUIPE-DROITS, S2c-2a.)* :
1. Chemins : les raisons de `PROFILE_EDIT_METHODS` (S2c-1 et ici) et le complément écrivent `automations/service.ts`, `surveys/service.ts` ; les fichiers sont sous `src/backend/modules/`. J'ai gardé la forme courte de S2c-1 pour rester homogène. À dire si la forme complète est voulue (S2c-2b tient `profiles.ts` ensuite).
2. Les deux choix « entrée qui n'est pas un objet » et `rule: undefined` ci-dessus : à confirmer.

**Limites.** **[O]** Les trois fonctions ne sont appelées par aucun service : tant que S3a ne les branche pas, un profil en Modification de « Projet et étapes » **peut de nouveau** remplacer une réponse en double (`onDuplicate: 'replace'`), comme avant S2c-1 ; rien n'est ouvert aux comptes avant S3a, mais le branchement de ces quatre méthodes est une condition de S3a à ne pas perdre. **[O]** Elles ne valent qu'à l'origine ; le rejeu est pour S3b. **[O]** `surveyAnswerNeedsDelete` répond vrai pour `'replace'` même sans réponse du même nom (prudence assumée par le complément). **[O]** Aucun essai ne tombe si le corps d'un des trois services change (même limite que S2c-1) : les conditions des fonctions sont des lectures du code à `f420e3705`. **[O]** `UNREAD` reste 84 : S3a ne part pas.

### Journal de S2c-2b

*(S2c-2b, 2026-12-02, D-276. Branche `claude/equipe-droits-s2c-2b`, partie de `8a433ce87`. UC-08, UC-36. Noyau pur : rien n'est branché au service, à l'écran ni à la synchronisation. Passage CH-296 ; seul titulaire de `src/core/access/profiles.ts` ; rien touché sous `src/backend/**` ni dans `sharing.ts`, `decision.ts`, `delegation.ts`.)*

**Résultat vérifié — préalable de la coordination (commit `9da6ba3`, à part, avant la relecture).** (1) `surveyOpenNeedsDelete` rend `true` pour une entrée qui n'est pas un objet, lignes et commentaire dictés ; trois attentes `toBe(true)` (`null`, `undefined`, `'true'`) dans `tests/unit/equipe-droits-s2c-parametre.test.ts`, rouges avant le code (`expected false to be true`), vertes après (13 réussis). (2) Phrase des chemins dans l'en-tête de `PROFILE_EDIT_METHODS`. (3) Aucune raison ne contient « phase » : `npx vitest run tests/unit-web/e-methode-mots.test.ts` : 92 réussis, rejoué à la fin (92 réussis) ; un essai de `-s2c-relecture-2b` le garde aussi pour toutes les raisons.

**Écart signalé sur le point (2).** La phrase dictée (« sauf ceux qui commencent par `core/`, relatifs à `src/` ») est fausse pour 13 des 15 chemins `core/…` posés par S2c-1 : `core/items.ts`, `core/links.ts`, `core/projects.ts`, `core/proposals.ts`, `core/baselines.ts` sont sous `src/backend/modules/core/` (aucun fichier de ce nom sous `src/core/`) ; seuls `core/surveys/…` et `core/connectors/…` sont sous `src/`. Je l'ai posée telle quelle dans le commit du préalable, puis **corrigée** dans le commit de Réunions pour qu'elle dise vrai (liste nommée des deux cas). Mes raisons écrivent `core/proposals.ts` pour le noyau du backend et le chemin entier depuis `src/` ailleurs. Demande 7.

**Résultat vérifié — relecture des 84 (points 2 et 3 de la règle commune, critère borné de R1).** Liste tirée du code inchangée : 191 écritures, 84 dans les six places de S2c-2 (36 Réunions, 14 Documents, 7 Temps, 19 hors des projets, 6 personnes, 2 ses heures). Méthode : j'ai lu moi-même, ligne à ligne, les vingt corps `meetings.*` et leurs aides (`meetings/service.ts`), `proposals.reject`, `links.delete`, `authorizeServiceWrite`, et **chaque occurrence des mots à relire en personne** dans les services des 64 autres méthodes (abandon, reprise et accord d'enregistrement ; `changeState`, `stop`, `purge` des partages ; `recordVersion` et la fin de `displaceLocalVersions` ; `updateTemplate`, `setDeliverableTemplate`, `associateTemplate`, `dissociateTemplate` ; `set`, `decide`, `setRemaining`, `erasePerson` des temps ; capacités ; parts d'affectation ; personnes). Six lectures déléguées (sous-agents, lecture seule) ont lu les autres corps ; j'ai recalculé par script le début et la fin de chaque corps cité et recontrôlé contre le code les lignes inscrites dans les raisons. La raison de chaque méthode, avec fichier et lignes à `8a433ce87`, est dans `PROFILE_EDIT_METHODS`. Un commit et une poussée par place.

Verdicts par place (84) :

| Place | Relues | Modification | Selon le paramètre | Rejeu | À confirmer | Suppression | Non relues | Commit |
|---|---|---|---|---|---|---|---|---|
| Réunions | 36 | 34 | 2 | 0 | 0 | 0 | 0 | `4886d2a` |
| Documents | 14 | 12 | 0 | 2 | 0 | 0 | 0 | `07aacc2` |
| Temps | 7 | 6 | 1 | 0 | 0 | 0 | 0 | `83b53d5` |
| Hors des projets | 19 | 15 | 1 | 3 | 0 | 0 | 0 | `c85a459` |
| Liste des personnes | 6 | 6 | 0 | 0 | 0 | 0 | 0 | `8241b72` |
| Ses propres heures | 2 | 2 | 0 | 0 | 0 | 0 | 0 | `6cb20c5` |
| **Total** | **84** | **75** | **4** | **5** | **0** | **0** | **0** | |

- **Suppression : 0.** Aucune méthode déplacée ; `PROFILE_DELETE_METHODS` garde ses 31 méthodes. **À confirmer : 0** : `PROFILE_PENDING_EDIT_METHODS` reste vide ; aucun cas ne remplit le critère borné de R1 (une chose entière effacée ou écrasée et remplacée sans retour) à l'origine. Le seul endroit lu où une version entière est remplacée par une autre de même numéro est le rejeu reçu de `documents.recordVersion` (ci-dessous).
- **Selon le paramètre : 4**, non déplacées, fonction **proposée, pas codée** (demandes 1 et 2) : `documents.updateTemplate` (`archived: true` archive un modèle, `archived: false` le fait revenir, `documents/service.ts` l. 1993-1994) ; `timesheets.setFor` (réponse au point ouvert de la consigne : **oui**, une case à `null` ou à zéro efface la ligne d'heures de l'autre personne, `timesheets/service.ts` l. 553, 557, 580-581) ; `recordings.recordConsent` (`decision` autre que `granted` retire les fichiers partiels des captures ouvertes de la réunion, `recordings/service.ts` l. 1117, 1067-1076) ; `recordings.recoverCapture` (`keep: false` retire le fichier partiel d'une capture interrompue, l. 985-992).
- **Rejeu : 5**, non déplacées : `documents.recordCreation`, `documents.recordTemplate`, `documents.recordTemplateVersion`, `packs.record` (créations seulement, identifiant divergent ou autre contenu refusé, rien d'effacé) ; **`documents.recordVersion`** porte l'archivage et le retour d'un document (`archived`, l. 4352-4355 : rejeu de `documents.setArchived`) et, reçu d'un autre poste, le retrait des versions locales non retenues (`displaceLocalVersions`, `DROP TRIGGER` puis `DELETE`, l. 4440-4441 ; fichier gardé sous `recovered/`, perdu si illisible ou si c'est un lien). `recordings.recordConsent` n'est pas un rejeu malgré son nom (méthode non captée, aucune branche `replayed`).
- **Modification : 75**, dont huit de `PROFILE_KEPT_EDIT_METHODS`, relues seulement pour leur raison : elle tient dans le corps pour `meetings.removeAgendaPoint`, `meetings.removeParticipant`, `meetings.restoreAttachmentFile` (repose le fichier manquant d'une pièce dont la ligne existe ; chemin occupé refusé), `recordingShares.stop` et `recordingShares.purge` (réservés à l'auteur du partage, `recordings/shares.ts` l. 764), `timesheets.unapprove` (un visa, détail), `people.unmerge` (retire une autre écriture, aucune personne ne revient) ; elle tient **avec réserve** pour `recordings.abortCapture` (demande 3) ; `meetings.removeAgendaPoint` retire aussi un lien (demande 5).

**Mineurs du moment C de S2b, lus dans le corps (verdict : Modification pour les trois, sans déplacement).**
- `meetings.rejectProposal` : `UPDATE` de la proposition à « rejetée », la ligne reste. **Confirmé** : hors opération de service, `authorizeServiceWrite` ne décide rien (`src/backend/workspace/session.ts` l. 436-438), donc `proposals.reject` (`core/proposals.ts` l. 666) n'est pas redécidé : Réunions seule rejette une proposition dont l'élément visé est d'une autre rubrique. Demande 4.
- `meetings.acceptProposal` : lien `decided_in` posé l. 1098-1100 par `links.create` non redécidé ; déjà tranché (demande 6 de S2c-1 : lien de provenance, sans le droit des liens). L'acceptation elle-même est décidée avant toute écriture par `assertAcceptance` (`core/proposals.ts` l. 264).
- `documents.generate` avec `documentId` : `prepareReleve` (l. 3916-3981) est bien appelé l. 3148, avant le contrôle du type (l. 3176, dans la transaction ouverte l. 3152). En cas de refus : **rien en base** ; sur le disque, un seul fichier temporaire `versions/.releve-…` (copie de la copie de travail modifiée, seulement si elle diffère de sa base), retiré par le `finally` l. 3295 ; le dossier `versions/` peut rester créé vide. Lecture déléguée pour le détail de `prepareReleve` ; j'ai relu moi-même les lignes 3146-3187, 3293-3296 et 3949-3957.

**Constats de corps, sans changement de verdict.** `meetings.generateMinutes` refait le texte du brouillon par `UPDATE` (le texte d'avant n'est gardé qu'en mémoire de session) : contenu d'une chose qui garde son identifiant, Modification (R1). `recordings.appendCapture`, `resumeCapture` et `stopCapture` retirent le partiel si l'accord de départ n'est plus en vigueur : état, pas paramètre, suite du retrait d'accord. `timesheets.set` et `setFor` retirent sans trace les refus couvrant un jour changé (l. 603-607) ; `timesheets.unapprove` retire un visa ou un refus, motif compris, sans ligne à l'historique (l. 963). `timesheets.setFor` avec sa propre personne écrit ses propres heures (l. 542). `finance.setCapacity`, `portfolio.setCapacity` et `timesheets.setRemaining` retirent leur ligne pour `null` (une capacité, une réestimation : détails nommés au § 2.2), avant et après à l'historique. `documents.setDeliverableTemplate` avec `templateId: null` retire un lien modèle ↔ document attendu, propre au poste (détail). `people.setAccount`, `people.unmerge`, `people.unmarkDistinct` retirent une autre écriture ou une marque, jamais une personne. `documents.importTemplateVersion` : un fichier orphelin déjà présent au chemin de la version suivante serait remplacé (`writeFileAtomic`, l. 1422) ; pas une chose listée (aucune ligne), noté.

**Essais.** Nouveau : `tests/unit/equipe-droits-s2c-relecture-2b.test.ts` (verdicts recopiés en clair, place par place : nombre d'écritures, toutes relues, aucune en Suppression, « selon le paramètre », « rejeu », méthodes gardées ; aucune « à confirmer » ; 31 méthodes de Suppression ; les deux « selon le paramètre » de Réunions restent ouvertes par la Modification de Réunions seule). Modifiés : `-s2c-liste-fermee` (`UNREAD` 84 → 48 → 34 → 27 → 8 → 2 → **0**) ; `-s2c-parametre` (préalable ; et l'essai « toute raison SELON LE PARAMÈTRE… » admet une troisième voie, **nommée en clair** : les quatre méthodes de S2c-2b dont la fonction est proposée, raison commençant par « SELON LE PARAMÈTRE (fonction proposée, non codée : demande S2c-2b n° », sans clé dans `PROFILE_PARAMETER_DELETE_METHODS`). Aucune attente de S2a ni de S2b n'a changé ; `-s2c-liste` et `-s2c-relecture` inchangés.

**Mutations** (dans la copie de travail, puis `git checkout -- src/core/access/profiles.ts` ; `git status` vide après chacune), `npx vitest run tests/unit/equipe-droits-s2c` (51 essais). La session n'a ni méthode passée en Suppression ni « à confirmer » : la mutation de remplacement prévue par la consigne est M1.
- M1, `timesheets.erasePerson` retirée de `PROFILE_DELETE_METHODS` → **7 échecs sur 51**, dont « la liste fermée est exactement la liste tirée du code » (`expected [ 'analysis.create', …(190) ] to deeply equal [ 'analysis.create', …(191) ]`), `expected 39 to be 40`, « rubrique temps : 7 écritures » (`to have a length of 7 but got 8`), `to have a length of 31 but got 30`.
- M2, une méthode ajoutée à la liste fermée sans le catalogue (`fantome.methode`) → **2 échecs sur 51** : `expected [ 'analysis.create', …(191) ] to deeply equal [ 'analysis.create', …(190) ]` ; `fantome.methode au catalogue: expected undefined to be 'write'`.
- M3, en plus : `timesheets.setFor` rendue à une Modification simple (préfixe retiré de sa raison) → **2 échecs sur 51** : `-s2c-relecture-2b` (`expected [] to deeply equal [ 'timesheets.setFor' ]`) et `-s2c-parametre` (`expected [ 'documents.updateTemplate', …(2) ] to deeply equal [ 'documents.updateTemplate', …(3) ]`).
- M4, en plus : `documents.updateTemplate` remise à « non relue » (`null`) → **4 échecs sur 51**, dont « nombre de « non relu » figé » (`to have a length of +0 but got 1`) et `documents.updateTemplate: expected 'object' to be 'string'`.

**Rejeu, sorties réelles** (un vitest à la fois, à la fin) : `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits-` : 25 fichiers, **306 réussis**, 0 échec. `npx vitest run tests/integration/equipe-droits-s1-indisponible.test.ts tests/integration/equipe-droits-s2c- tests/integration/access.test.ts` : 3 fichiers, **19 réussis**. `npx vitest run tests/unit-web/e-methode-mots.test.ts` : **92 réussis**. `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. » `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « aucun chevauchement trouvé ». Aucune exécution GitHub ; rien sous `.github/`.

**Écart de ma part, corrigé.** `npm run lint:boundaries` n'a été rejoué qu'à la fin : il a alors signalé une raison posée dans le commit « hors des projets » (`c85a459`), dont la dernière phrase finissait par le mot « document » suivi d'un point, que la garde du noyau pur prend pour un accès au navigateur (`/\bdocument\./`). Les commits `c85a459`, `8241b72` et `6cb20c5` ne passent donc pas cette garde pris seuls ; la tête (`1bbe644`, raison reformulée « modèle de documents ») la passe. Les essais d'unité et le typage étaient verts à chaque place.

**Contrôle des lignes citées.** Un script a vérifié, pour les 84 raisons, que la première ligne citée porte bien le nom de la fonction et que la dernière ferme son corps : 84 contrôlées, 0 écart. Une ligne intérieure fausse trouvée à ma relecture (`links.create` de `meetings.addAgendaPoint`, écrite l. 589, en réalité l. 608) est corrigée dans le dernier commit ; les autres lignes intérieures viennent de lectures à numéros réels, mais ne sont pas toutes recontrôlées une à une (limite).

**Fichiers** : `src/core/access/profiles.ts` (`surveyOpenNeedsDelete` ; en-tête et 84 raisons de `PROFILE_EDIT_METHODS` ; aucune liste de droits changée, aucune méthode déplacée) ; nouveau : `tests/unit/equipe-droits-s2c-relecture-2b.test.ts` ; modifiés : `tests/unit/equipe-droits-s2c-liste-fermee.test.ts`, `tests/unit/equipe-droits-s2c-parametre.test.ts` ; cette fiche, sous ce titre. `git diff --name-only 8a433ce87` ne rend rien d'autre. Aucun service, contrat, `catalog.ts`, `decision.ts`, `index.ts` ni registre touché.

**Verdicts à la fin de S2c-2b** (191 écritures ouvertes par la Modification) : relues **191** — Modification 173, selon le paramètre 9 (cinq codées ou redécidées : `automation.setDueRepeat`, `connectors.apply`, `survey.answer`, `survey.importResponse`, `survey.open` ; quatre proposées ici), rejeu 9, à confirmer 0, Suppression 0 ; **non relues 0**.

**Demandes** *(EQUIPE-DROITS, S2c-2b ; décisions de la coordination ; rien n'est déplacé ni codé d'ici là.)* :
1. **Deux « selon le paramètre » nets (**[P]**).** (a) `documents.updateTemplate` : condition exacte — `archived` fourni et différent de l'état du modèle (`documents/service.ts` l. 1993) : `true` pose `archived_at`, `false` le remet à `NULL`. Aucune autre méthode n'archive un modèle de documents : **aujourd'hui la Modification « hors des projets » archive et fait revenir un modèle.** Proposition : `templateUpdateNeedsDelete({ archived })`, vraie dès que `archived` n'est pas `undefined` (et pour une entrée qui n'est pas un objet), le service pouvant affiner (état courant) ; droit exigé : la Suppression hors des projets, par exemple celui de `documents.discardTemplateDraft` (`PROFILE_OUTSIDE_PROJECT_DELETE_METHODS`) — la constante de S2c-2a exige aujourd'hui une méthode de `PROFILE_DELETE_METHODS` ou `items.delete` : son essai devra admettre les listes hors des projets. (b) `timesheets.setFor` : condition exacte — une case envoyée avec `quantity` `null` ou arrondie à zéro ou moins, quand une ligne existe pour cette personne, cet élément et ce jour (`timesheets/service.ts` l. 553, 557, 580-581). Proposition : `timesheetEntriesNeedDelete({ entries })`, vraie si une case porte `null`, zéro ou moins après arrondi, ou une valeur qui n'est pas un nombre (au plus prudent), le service pouvant affiner (ligne existante, personne autre que soi) ; droit exigé : celui de `timesheets.erasePerson` (Suppression de Temps). Conséquence à dire au propriétaire : un profil en Modification de Temps seule ne vide plus une case des heures d'une autre personne. Point ouvert : `timesheets.set` (ses propres heures) reste une Modification pour zéro (la liste du point 2 ne nomme que les « heures d'une autre personne ») ; à confirmer.
2. **Captures et accord d'enregistrement (point ouvert).** `recordings.recoverCapture` (`keep: false`) et `recordings.recordConsent` (`decision` autre que `granted`) retirent sans retour le fichier partiel de captures qui ont leur ligne dans une vue (« à reprendre ou supprimer ») et leur propre fichier : classées « selon le paramètre » par la règle. Mais `recordings.abortCapture` fait la même chose et le § 2.2 l'a gardée en Modification (« jamais bloqué : protection des personnes »), et le retrait d'accord doit toujours aboutir (R-31). **Ma recommandation (proposition, [H])** : les garder toutes deux en Modification, inscrites dans `PROFILE_KEPT_EDIT_METHODS` avec cette raison, sans fonction. L'autre voie : `captureRecoverNeedsDelete({ keep })` (vraie pour `keep === false`) et `consentNeedsDelete({ decision })` (vraie hors `granted`), avec un droit à désigner — Réunions n'a en Suppression que `meetings.removeAttachment` ; un retrait d'accord refusé à un profil sans Suppression serait une régression de protection.
3. `recordings.abortCapture` (**constat**) : la raison de S2a dit « sa propre capture » ; le corps ne compare pas l'auteur de la capture au compte (`recordings/service.ts` l. 968-975), pas plus que `recoverCapture`. Elle tient parce que les captures sont propres au poste (`recordings.*` non captées, `recordings/index.ts` l. 107) et qu'une capture « en cours » a son écrivain dans la session ; sur un poste partagé par plusieurs comptes, un compte abandonnerait la capture d'un autre. À dire si un contrôle d'auteur est voulu (S3a ou chantier des enregistrements).
4. `meetings.rejectProposal` (**[O]**, confirmé ci-dessus) : à trancher — redécision de `proposals.reject` sur le type visé (comme `assertAcceptance` pour l'acceptation), ou état accepté.
5. **Liens de l'ordre du jour.** `meetings.addAgendaPoint` pose un lien `meetings.agenda_item` (`meetings/service.ts` l. 608) après avoir exigé la lecture de l'élément, sans le droit des liens ; `meetings.removeAgendaPoint` le retire par `links.delete` **non redécidé** (l. 701-704), alors que `links.delete` est dans `PROFILE_DELETE_METHODS`. Même nature que les liens de provenance tranchés à la demande 6 de S2c-1 (le lien suit le point, il n'est pas choisi) : je l'ai laissé en Modification (cas « détail » déjà tranché) ; à confirmer.
6. **Rubriques (aucun reclassement fait).** `resources.assign` (Temps) : `reconcile` (`resources/service.ts` l. 321-347) reporte sur **tous les projets modifiables** les parts d'une personne absorbée par une fusion de noms ; `documents.applyDivergence` (Documents) écrit la fiche du projet ou un autre élément, sous redécision pour le compte (l. 5298) ; `meetings.acceptProposal` (Réunions) crée un élément d'une autre rubrique, décidé par `assertAcceptance` ; `timesheets.setRemaining` (ses propres heures) pose une réestimation attachée à un élément d'une autre rubrique (ligne du module des temps, l'élément n'est pas écrit) ; `recordings.transcribe` (Réunions) récrit un réglage de l'espace (`transcription_measures`, mode de mesure) et passe par le module des fournisseurs (redécidé) ; `recordings.recordConsent` met en file le signalement des partages actifs ; `documents.setDeliverableTemplate`, `documents.associateTemplate` et `boardmodel.save` n'écrivent que des tables propres au poste.
7. Phrase des chemins de l'en-tête : la version corrigée (ci-dessus) est à confirmer, ou les 13 chemins `core/…` de S2c-1 à récrire en entier par le titulaire suivant.
8. `PROFILE_PARAMETER_DELETE_METHODS` et son essai : si la demande 1 est accordée, la tranche qui code les fonctions retire ces méthodes de `PROPOSED` (`-s2c-parametre`), leur donne une clé dans la constante et récrit leur raison (fonction nommée) ; `byParameter` de `-s2c-relecture-2b` ne change pas ; à confier (S3a ou une S2c-2c courte, un seul titulaire de `profiles.ts`).

**Limites.** **[O]** Les corps sans mot sensible des 64 méthodes hors `meetings.*` ont été lus par des lectures déléguées ; j'ai relu moi-même toutes les lignes sensibles qu'elles ont relevées et celles que ma propre recherche a trouvées dans `meetings/`, `recordings/service.ts` et `purge.ts`, mais pas chaque ligne des 64 corps ; pour `documents/service.ts` (5 333 lignes), `docreviews`, `packs`, `core/methods.ts`, `finance`, `resources` et `portfolio`, ma recherche de mots en personne s'est limitée aux lignes citées dans les raisons. **[O]** Non relus : les adaptateurs de formats de documents, les fonctions pures du domaine (`guard*`, `validate*`, `checkReviewers`, `mergeMinutesSections`), le retrait d'un contenu partagé au magasin du point (`sync-server`), `providers.transcribe`. **[O]** Le balayage lancé à la création du service des partages (`sweepRefusedPublished`, `recordings/shares.ts` l. 1442) efface la copie publiée d'un partage refusé par le point au premier appel `recordingShares.*`, quelle que soit la méthode : hors des corps relus. **[O]** Aucun essai ne tombe si un service relu change (même limite que S2c-1 et S2c-2a) : les lignes des raisons valent à `8a433ce87`. **[O]** Les quatre méthodes « selon le paramètre » proposées restent **ouvertes par la seule Modification** tant que la demande 1 ou 2 n'est pas tranchée et codée ; rien n'est ouvert aux comptes avant S3a, mais c'est une condition de S3a à ne pas perdre. **[O]** Les rejeux (`documents.recordVersion` surtout) se tranchent en S3b. **[H]** Demande 2 : ma recommandation suppose que la protection des personnes prime ; non décidée.

### 2026-12-02 — S2c-2b : moment C et intégration (coordination)

Relecture indépendante du moment C (niveau 3, Fable 5.2) : **« conforme avec réserves »**, aucun bloquant. Vérifié : 37 corps
relus ligne à ligne et balayage par mots (toutes occurrences) dans les dix modules ; aucune écriture classée « Modification » ne
supprime, n'archive, ne met de côté, ne fait revenir ni ne remplace sans retour une chose entière par un geste direct ; seul appel
d'une aide de suppression atteint : `links.delete` de `meetings.removeAgendaPoint` (demande 5) ; les quatre « selon le paramètre »
et les cinq « rejeu » exacts contre le code ; `PROFILE_DELETE_METHODS` à 31 ; rejeu vert (398 essais d'unité, 18 d'intégration,
typecheck, frontières, chevauchements) ; mutation de la relecture tuée. Intégrée dans `claude/orch-sauvegarde`. *(Orchestrateur, moment C, D-276.)*

**Décisions de la coordination sur les demandes de S2c-2b** (au plus prudent, réversibles) :
1. **Accordée** : `documents.updateTemplate` et `timesheets.setFor` deviennent « selon le paramètre », codées par **S2c-2c**
   ci-dessous. `timesheets.set` (ses propres heures) mise à zéro reste une **Modification**.
2. **Accordée (recommandation de la session)** : `recordings.recordConsent` et `recordings.recoverCapture` restent des
   **Modifications**, inscrites dans `PROFILE_KEPT_EDIT_METHODS`, de même nature que `recordings.abortCapture`, que le § 2.2
   range dans les détails (aucun enregistrement n'existe encore, la ligne de capture reste). Pour `recordConsent`, le retrait du
   partiel est la conséquence d'un refus ou d'un retrait d'accord : le refuser à qui n'a pas la Suppression laisserait une voix
   captée sans accord. Pour `recoverCapture` (`keep: false`), c'est l'abandon d'une capture interrompue, par analogie avec
   `abortCapture`. Choix de la coordination, **le moins strict côté droits, le plus protecteur des personnes**, réversible ; le
   § 2.2 (ligne Réunions, colonne « détail ») est complété par la coordination à l'intégration de S2c-2c. Raison à écrire : « suite de R-31 (M3-M-1) : un refus ou un retrait d'accord termine
   les captures ouvertes et retire leur partiel » ; R-31 elle-même (`docs/DECISIONS.md`, D-27) ne dit pas que le retrait aboutit
   toujours. **À dire au propriétaire avant la publication de S3a** (D-276 : choix de la coordination signalés).
3. Prise d'acte : aucun contrôle d'auteur ajouté à `recordings.abortCapture` et `recoverCapture` maintenant ; point ouvert pour
   le chantier des enregistrements (poste partagé par plusieurs comptes : un compte abandonnerait la capture d'un autre).
4. `meetings.rejectProposal` : **état accepté**, sans redécision (le rejet met à jour la proposition, née dans la réunion, et
   n'écrit rien dans la rubrique visée ; l'acceptation, qui crée l'élément, est décidée par `assertAcceptance`).
5. Lien de l'ordre du jour retiré par `meetings.removeAgendaPoint` : **Modification** confirmée (le lien suit le point ; même
   nature que les liens de provenance, demande 6 de S2c-1).
6. Prise d'acte, aucun reclassement ; à garder en vue : `resources.assign` → `reconcile` écrit sur tous les projets modifiables
   (suite d'une fusion de noms, pas un choix de l'appelant).
7. La phrase des chemins corrigée par la session est gardée ; les 13 chemins `core/…` ne sont pas récrits.
8. Accordée : **S2c-2c**, courte, noyau pur, seul titulaire de `profiles.ts`. *(Orchestrateur, moment C, D-276.)*

**Condition de publication de S3a** (constat C1 de la relecture) : `documents.updateTemplate` et `timesheets.setFor` restent
ouvertes par la seule Modification tant que S2c-2c ne les a pas codées et que S3a-2b ne les a pas branchées au service ;
`PROPOSED` de `tests/unit/equipe-droits-s2c-parametre.test.ts` doit être **vide** (S2c-2c) **et** S3a-2b doit garder au service, à
l'origine seulement, `documents.updateTemplate` par `templateUpdateNeedsDelete` (droit de `documents.discardTemplateDraft`) et
`timesheets.setFor` par `timesheetEntriesNeedDelete` (droit de `timesheets.erasePerson`), avec un essai d'intégration par clé de
`PROFILE_PARAMETER_DELETE_METHODS` (refus sans la Suppression, accord avec), avant que S3a parte sur la branche officielle (avec
S3b). S2c-2c devient un préalable de S3a-2b ; le point 2 de S3a-2b est complété ci-dessous. *(Orchestrateur, moment C, D-276.)*

**Remarques gardées** : `documents.recordVersion` porte un archivage par un autre chemin que `documents.setArchived` (rejeu, garde
du dispatcher non relue : point de S3b) ; `meetings.generateMinutes` écrase tout le brouillon, corrections à la main comprises
(Modification selon R1 ; à connaître pour l'écran) ; trois commits intermédiaires de S2c-2b ne passent pas `lint:boundaries` pris
seuls (la tête oui ; sans conséquence pour une intégration par fusion). *(Orchestrateur, moment C, D-276.)*

### S2c-2c — deux fonctions « selon le paramètre » et deux méthodes gardées *(Orchestrateur, moment A, D-276.)*

- **Niveau 3 : Fable 5.2, effort moyen.** Raison : droits (une fonction qui répond faux à tort ouvrirait une suppression).
  Branche `claude/equipe-droits-s2c-2c`, partie de `claude/orch-sauvegarde` (tête du lancement, qui contient S2c-2b intégrée).
  **UC** : UC-08, UC-36. Noyau pur : rien n'est branché au service (S3a-2b). Passage **CH-296** (étendu à S2c-2c). Seul
  titulaire de `src/core/access/profiles.ts` pendant la tranche. *(Orchestrateur, moment A, D-276.)*
- **Point A, un commit** : dans `profiles.ts`, à côté des trois fonctions de S2c-2a, mêmes formes et commentaires :
  (1) `templateUpdateNeedsDelete({ archived })` : vraie si `archived` n'est pas `undefined` (`true` archive, `false` fait revenir :
  `documents/service.ts` l. 1993-1994), et vraie pour une entrée qui n'est pas un objet ; méthode exigée :
  `documents.discardTemplateDraft` (Suppression hors des projets, `PROFILE_OUTSIDE_PROJECT_DELETE_METHODS`) ;
  (2) `timesheetEntriesNeedDelete({ entries })` : vraie si une case porte `quantity` `null`, une valeur qui n'est pas un nombre
  fini, ou une valeur nulle ou négative **après l'arrondi du service** (`roundAmount`, `src/core/finance/format.ts`, appliqué
  `timesheets/service.ts` l. 553 : l'importer de `'../finance/format'` (le fichier, jamais l'index `'../finance'`), jamais le
  recopier, CH-12), vraie aussi si `entries` n'est pas un tableau, si
  l'entrée n'est pas un objet, ou si une case n'est pas un objet (`null`, texte, case absente d'un tableau à trous : parcourir
  par indice, pas par `some`) ; fausse pour un tableau vide et quand toutes les cases portent un nombre fini strictement positif
  après l'arrondi ; cas à écrire dans l'essai : `0.004` et `0.0049` vraies, `0.005` et `0.01` fausses, `-0`, `0`, `null`,
  `undefined`, `NaN`, `Infinity`, `'0'`, `false` vraies ; méthode exigée : `timesheets.erasePerson`. Le service pourra affiner (ligne existante, personne
  autre que soi) : pas ici. `PROFILE_PARAMETER_DELETE_METHODS` reçoit les deux clés ; `REQUIRED` et `FUNCTION_OF` de
  `-s2c-parametre` reçoivent les deux clés, recopiées en clair ; le titre « quatre méthodes » devient « six méthodes » ; l'essai
  de la constante admet, en plus de `PROFILE_DELETE_METHODS` et de `items.delete`, la seule `documents.discardTemplateDraft` et
  pour la seule clé `documents.updateTemplate` (les deux à la place « workspace »), et vérifie que `timesheets.setFor` et
  `timesheets.erasePerson` sont à la même rubrique (Temps) ; le commentaire de `PROFILE_PARAMETER_DELETE_METHODS` (liste et
  « Les trois fonctions ») est mis à jour. Les raisons de ces deux
  méthodes nomment leur fonction et la méthode exigée, préfixe « SELON LE PARAMÈTRE » comme les autres. Essais rouges d'abord,
  chaque cas couvert (valeurs inconnues comprises). Si l'import de `roundAmount` dans `src/core/access/` est refusé par
  `lint:boundaries`, s'arrêter et le dire (demande). *(Orchestrateur, moment A, D-276.)*
- **Point B, un commit** : `recordings.recordConsent` et `recordings.recoverCapture` dans `PROFILE_KEPT_EDIT_METHODS` ; leur
  raison garde sa description du corps (fichier et lignes), perd la parenthèse « SELON LE PARAMÈTRE (fonction proposée, non
  codée : demande S2c-2b n° 2), » et finit par « Reste une Modification : suite de R-31 (M3-M-1), un refus ou un retrait d’accord
  termine les captures ouvertes et retire leur partiel. » (pour `recordConsent`) ou « Reste une Modification : abandon d’une
  capture interrompue, de même nature que `recordings.abortCapture` (§ 2.2, détail). » (pour `recoverCapture`) ; apostrophe
  typographique comme les autres raisons. `PROPOSED` de `-s2c-parametre` devient **vide** ; `kept` et `byParameter` de
  `-s2c-relecture-2b` suivent (Réunions : `byParameter` devient `[]`, `kept` reçoit `recordings.recordConsent` et
  `recordings.recoverCapture` après `recordings.abortCapture` ; Temps et « workspace » ne changent pas) ; `EXPECTED_KEPT_EDIT` de
  `-s2a-suppression` reçoit les deux méthodes ; le titre de l'essai l. 109 de `-s2c-relecture-2b` devient `'les deux méthodes
  d’accord et de reprise de capture, gardées en Modification, restent ouvertes par la Modification de Réunions seule'` (attentes
  inchangées) ; le titre de l'essai l. 101 de
  `-s2c-relecture-2b` devient `'les raisons ne portent pas le mot réservé de la garde SM-27'`. *(Orchestrateur, moment A, D-276.)*
- **Garde des raisons** : aucune raison ne contient « phase » (garde SM-27, `tests/unit-web/e-methode-mots.test.ts`) ni le mot
  « document » suivi d'un point (garde du noyau pur, `npm run lint:boundaries`) : rejouer les deux **à chaque commit**. *(Orchestrateur, moment A, D-276.)*
- **Mutations** (dans la copie de travail, source remise) : chaque fonction qui répond faux pour une valeur inconnue ; l'arrondi
  retiré de `timesheetEntriesNeedDelete` (`0.004` répondrait faux) ; `templateUpdateNeedsDelete` vraie pour `true` seulement
  (`archived: false` répondrait faux) ; une clé de
  la constante liée à une autre méthode ; une des deux méthodes gardées rendue à « selon le paramètre » sans fonction. *(Orchestrateur, moment A, D-276.)*
- **Fichiers** : `src/core/access/profiles.ts` ; essais `tests/unit/equipe-droits-s2c-*` ;
  `tests/unit/equipe-droits-s2a-suppression.test.ts` (`EXPECTED_KEPT_EDIT` seulement : les deux méthodes du point B ajoutées,
  attente changée dite au journal) ; cette fiche, sous « ### Journal de S2c-2c » seulement. **Jamais** : `src/backend/**`, `catalog.ts`, `decision.ts`, `sharing.ts`, `delegation.ts`, un contrat, le
  registre, `.github/`. **Rejeu** : `tests/unit/access.test.ts`, `tests/unit/equipe-droits-`, `tests/unit-web/e-methode-mots.test.ts`,
  `tests/integration/equipe-droits-s2c-` ; `npm run typecheck` ; `npm run lint:boundaries` ; contrôle des chevauchements au début
  et à la fin ; un vitest à la fois. **Rapport** : UC, fichiers, conditions exactes et lignes lues, essais, mutations, commandes et
  sorties réelles, limites, demandes. *(Orchestrateur, moment A, D-276.)*

### Journal de S2c-2c

*(S2c-2c, 2026-12-02, D-276. Branche `claude/equipe-droits-s2c-2c`, partie de `9b1d8634d`. UC-08, UC-36. Noyau pur : rien n'est branché au service, à l'écran ni à la synchronisation (S3a-2b). Passage CH-296 ; seul titulaire de `src/core/access/profiles.ts` ; rien touché sous `src/backend/**` ni dans `catalog.ts`, `decision.ts`, `sharing.ts`, `delegation.ts`, un contrat, le registre ou `.github/`.)*

**Résultat vérifié — point A (commit `b23b57d69`).** Dans `src/core/access/profiles.ts`, après `surveyAnswerNeedsDelete`, mêmes formes et commentaires que les trois fonctions de S2c-2a :
- `templateUpdateNeedsDelete({ archived })` — condition exacte : **fausse** si l'entrée est un objet et `archived === undefined` (absent compris) ; **vraie** pour toute autre valeur de `archived` (`true`, `false`, et au plus prudent `null`, nombre, texte, objet) et pour une entrée qui n'est pas un objet. Corps relu par moi : `src/backend/modules/documents/service.ts` l. 1981-2002 (`updateTemplate`), condition l. 1993 (`p.archived !== undefined && p.archived !== (t.archived_at !== null)`), `UPDATE … archived_at` l. 1994. Méthode exigée : `documents.discardTemplateDraft`.
- `timesheetEntriesNeedDelete({ entries })` — condition exacte : **vraie** si l'entrée n'est pas un objet, si `entries` n'est pas un tableau (`Array.isArray`), ou si, en parcourant par indice de `0` à `length - 1`, une case n'est pas un objet (`null`, texte, nombre, booléen, case absente d'un tableau à trous), ou si sa `quantity` n'est pas un nombre fini (`typeof … !== 'number'` ou `!Number.isFinite` : `null`, `undefined`, `NaN`, `±Infinity`, texte, booléen), ou si `roundAmount(quantity) > 0` est faux ; **fausse** sinon (tableau vide compris). `roundAmount` est **importée** de `'../finance/format'` (le fichier, pas l'index), jamais recopiée ; `npm run lint:boundaries` l'accepte (« conformes »). Corps relu par moi : `src/backend/modules/timesheets/service.ts` l. 507-560 et 575-583 (`set`) : arrondi l. 553 (`c.quantity === null ? 0 : roundAmount(c.quantity)`), choix `remove` l. 557 (`quantity <= 0` et ligne existante), `DELETE FROM timesheets_entries` l. 580-581 ; `src/core/finance/format.ts` l. 4-6 (`Math.round(n * 100) / 100`). Méthode exigée : `timesheets.erasePerson`.
- `PROFILE_PARAMETER_DELETE_METHODS` : six clés (`documents.updateTemplate` → `documents.discardTemplateDraft`, `timesheets.setFor` → `timesheets.erasePerson` ajoutées) ; commentaire mis à jour (liste, « Les cinq fonctions », `timesheets.set` nommée comme restant une Modification). Raisons de `documents.updateTemplate` et de `timesheets.setFor` : la parenthèse devient « SELON LE PARAMÈTRE (`fonction`, droit exigé : `méthode` ; demande S2c-2b n° 1) », le reste de la raison inchangé.

Essais (`tests/unit/equipe-droits-s2c-parametre.test.ts`, 13 → 24) : écrits d'abord, **rouges avant le code (12 échecs sur 24** : les deux fonctions n'existaient pas, `expected { …(4) } to deeply equal { …(6) }`, `timesheets.setFor: expected false to be true`), verts après (24 réussis). Cas de la consigne tous écrits : `0.004` et `0.0049` vraies, `0.005` et `0.01` fausses, `-0`, `0`, `null`, `undefined`, `NaN`, `Infinity`, `'0'`, `false` vraies ; en plus : `-Infinity`, `Number.MIN_VALUE`, `-0.004`, `true`, `1n`, `[1]`, quantité absente, case vide `{}`, trou au milieu, trou en fin (`length` allongée), `new Array(1)`, faux tableaux (`{ length: 0 }`, objet à indices, `Set`), entrée qui est elle-même un tableau. `REQUIRED` et `FUNCTION_OF` reçoivent les deux clés en clair ; « quatre méthodes » devient « six méthodes » ; l'essai de la constante admet `documents.discardTemplateDraft` **pour la seule clé `documents.updateTemplate`** (constante `OUTSIDE_PROJECT`) et vérifie qu'elle n'est pas dans `PROFILE_DELETE_METHODS` ; essai nouveau des places : les deux méthodes de modèles à `{ kind: 'workspace' }`, `timesheets.setFor` et `timesheets.erasePerson` à la même place (rubrique Temps). `PROPOSED` passe de quatre à deux au point A.

**Résultat vérifié — point B (commit `b7a032844`).** `recordings.recordConsent` et `recordings.recoverCapture` sont dans `PROFILE_KEPT_EDIT_METHODS`, juste après `recordings.abortCapture` (16 → 18 méthodes) ; le commentaire de la constante dit la décision 2 de la coordination. Leurs raisons gardent leur description du corps, perdent la parenthèse « SELON LE PARAMÈTRE (fonction proposée, non codée : demande S2c-2b n° 2), » et finissent par les deux phrases dictées, apostrophe typographique. Corps relus par moi avant de garder les lignes citées : `src/backend/modules/recordings/service.ts` l. 978-992 (`recoverCapture`, `rmSync` du partiel l. 986, ligne passée à `discarded` l. 987-990), l. 1067-1076 (`endCapturesOf`), l. 1078-1119 (`recordConsent`, `enqueueConsentWithdrawn` l. 1114, `endCapturesOf` l. 1117). Essais rouges avant le code (**6 échecs sur 74**), verts après :
- `-s2c-parametre` : `PROPOSED` **vide** (type `string[]`).
- `-s2c-relecture-2b` : Réunions, `byParameter` `[]`, `kept` reçoit les deux méthodes après `recordings.abortCapture` ; les deux titres dictés (l. 101 et l. 109) ; un `describe` nouveau « S2c-2c, point B » (deux essais : position dans la constante et droit `edit` ; raison sans « SELON LE PARAMÈTRE », qui commence par `recordings/service.ts l. ` et finit par la phrase décidée, recopiée en clair).
- **Attente changée de S2a** — `tests/unit/equipe-droits-s2a-suppression.test.ts`, `EXPECTED_KEPT_EDIT` seulement : avant seize méthodes, après dix-huit (`recordings.recordConsent`, `recordings.recoverCapture` ajoutées, avec un commentaire qui nomme la décision). Aucune autre attente de S2a ni de S2b n'a changé ; `-s2c-liste`, `-s2c-liste-fermee`, `-s2c-relecture` inchangés.

**Verdicts à la fin de S2c-2c** (191 écritures ouvertes par la Modification, toutes relues) : Modification 175, selon le paramètre 7 (six avec fonction et clé : `automation.setDueRepeat`, `documents.updateTemplate`, `survey.answer`, `survey.importResponse`, `survey.open`, `timesheets.setFor` ; une redécidée : `connectors.apply`), rejeu 9, à confirmer 0, Suppression 0, non relue 0, fonction proposée non codée **0**. `PROFILE_DELETE_METHODS` garde ses 31 méthodes ; aucune méthode déplacée.

**Mutations** (dans la copie de travail, source remise depuis une copie gardée hors du dépôt ; `git status` sans autre écart après chacune), `npx vitest run tests/unit/equipe-droits-s2c tests/unit/equipe-droits-s2a-suppression.test.ts` (72 essais au point A, 74 au point B) :
- M1a, `templateUpdateNeedsDelete` rend `false` pour une entrée qui n'est pas un objet → **1 échec sur 72** (`expected false to be true`).
- M1b, `templateUpdateNeedsDelete` vraie pour les seuls booléens (`typeof archived === 'boolean'`) → **1 échec** (`null: expected false to be true`).
- M3, `templateUpdateNeedsDelete` vraie pour `true` seulement → **1 échec** : « vraie dès que `archived` est donné : `true` archive le modèle, `false` le fait revenir ».
- M1c, `timesheetEntriesNeedDelete` saute une quantité qui n'est pas un nombre fini → **2 échecs** (`undefined: expected false to be true`).
- M1d, saute une case qui n'est pas un objet → **1 échec** (`null: expected false to be true`).
- M1e, `entries` qui n'est pas un tableau rend `false` → **1 échec** (`undefined: expected false to be true`).
- M1f, parcours par `some` au lieu de l'indice → **1 échec** : l'essai des tableaux à trous.
- M2, arrondi retiré (`quantity > 0`) → **2 échecs** : « vraie pour une valeur nulle après l'arrondi… 0,004 et 0,0049 » et « une seule case qui efface suffit ».
- M4a, `timesheets.setFor` liée à `timesheets.unapprove` → **3 échecs** (`expected { …(6) } to deeply equal { …(6) }` ; `timesheets.setFor → timesheets.unapprove: expected false to be true` ; raison qui ne nomme pas la méthode).
- M4b, `documents.updateTemplate` liée à `people.remove` (autre Suppression hors des projets) → **3 échecs** (`documents.updateTemplate → people.remove: expected false to be true`) : seule `documents.discardTemplateDraft` est admise.
- M5a, `recordings.recoverCapture` rendue à « SELON LE PARAMÈTRE (fonction proposée… » sans fonction → **3 échecs sur 74** (`expected [ 'recordings.recoverCapture' ] to deeply equal []`, `-s2c-parametre` et `-s2c-relecture-2b`).
- M5b, `recordings.recordConsent` retirée de `PROFILE_KEPT_EDIT_METHODS` → **3 échecs** (dont `-s2a-suppression`, `…(16) to deeply equal …(17)`).
- M5c, `recordings.recordConsent` ajoutée à `PROFILE_DELETE_METHODS` → **14 échecs** (`to have a length of 31 but got 32`, et l'essai « restent ouvertes par la Modification de Réunions seule »).

**Rejeu, sorties réelles** (un vitest à la fois), à la tête `b7a032844` : `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits-` : 25 fichiers, **319 réussis**, 0 échec (306 au départ, 317 après le point A). `npx vitest run tests/unit-web/e-methode-mots.test.ts` : **92 réussis** (rejoué au point A et au point B). `npx vitest run tests/integration/equipe-droits-s2c-` : 1 fichier, **8 réussis**. `npm run typecheck` : sans erreur (aux deux points). `npm run lint:boundaries` : « Frontières d’architecture : conformes. » (aux deux commits, avant chacun). `git fetch --all --prune` puis `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « Verdict : aucun chevauchement trouvé ». Recherche des deux noms de fonction dans `src/` de toutes les branches distantes : aucune autre implémentation ; aucune branche `s3a` ni `orch-sauvegarde` n'a de commit sur `profiles.ts` depuis `9b1d8634d`. Aucune exécution GitHub ; rien sous `.github/`.

**Fichiers** (`git diff --name-only 9b1d8634d`) : `src/core/access/profiles.ts` ; `tests/unit/equipe-droits-s2c-parametre.test.ts` ; `tests/unit/equipe-droits-s2c-relecture-2b.test.ts` ; `tests/unit/equipe-droits-s2a-suppression.test.ts` ; cette fiche, sous ce titre. `index.ts` non touché (`export * from './profiles'`).

**Constats** (résultats vérifiés, sans changement de code).
- L'écran n'envoie `archived` à `documents.updateTemplate` que par le bouton d'archivage ou de retour (`src/renderer/features/documents/TemplateView.tsx` l. 497) ; le renommage ne l'envoie pas (`TemplateFileActions.tsx` l. 66) : une fois la garde branchée, un profil en Modification seule garde le renommage.
- L'écran appelle `timesheets.set` pour sa propre personne et `timesheets.setFor` seulement pour une autre (`src/renderer/features/timesheets/TimesheetTab.tsx` l. 149).
- `roundAmount(Number.MAX_VALUE)` vaut `Infinity` : la fonction répond faux (rien n'est effacé, ce qui est exact : le service écrirait) ; la validation de la quantité reste au contrat.

**Demandes** *(EQUIPE-DROITS, S2c-2c.)* :
1. `templateUpdateNeedsDelete` répond vrai pour `archived` égal à l'état courant du modèle (aucun changement en base, l. 1993) : prudence dictée par la consigne ; S3a-2b peut affiner au service (état lu) ou garder la prudence — à dire dans sa consigne.
2. `timesheetEntriesNeedDelete` répond vrai sans regarder si une ligne existe (une case à zéro sur un jour vide ne supprime rien, l. 557 `none`) ni si la personne est le compte lui-même (`timesheets.setFor` avec sa propre personne écrit ses propres heures, l. 542) : un chef de projet en Modification de Temps seule qui envoie une grille entière avec des cases vides à `null` serait refusé si l'écran envoie toutes les cases. **Non vérifié** : ce que l'écran envoie exactement (cases changées seulement ou grille entière) ; à lire par S3a-2b avant de brancher, sinon affinage au service (ligne existante) nécessaire.
3. § 2.2 de la conception (ligne Réunions, colonne « détail ») : à compléter par la coordination à l'intégration, comme annoncé (je n'y ai pas touché).
4. Le titre du `describe` de la constante reste « S2c-2a, point A : `PROFILE_PARAMETER_DELETE_METHODS` » et l'essai de la troisième voie garde sa structure avec `PROPOSED` vide (boucle sans tour) : laissé tel quel pour ne changer que ce que la consigne nomme ; à simplifier si voulu.

**Limites.** **[O]** Les cinq fonctions ne sont appelées par aucun service : tant que S3a-2b ne les branche pas, la Modification « hors des projets » archive et fait revenir un modèle, et la Modification de Temps vide une case des heures d'une autre personne ; `PROPOSED` vide ne remplit que la première moitié de la condition de publication de S3a. **[O]** Elles ne valent qu'à l'origine ; le rejeu est pour S3b. **[O]** Aucun essai ne tombe si le corps de `updateTemplate`, de `set` (temps) ou de `roundAmount` change de sens : les conditions sont des lectures du code à `9b1d8634d` ; seul l'import de `roundAmount` suit un changement de l'arrondi lui-même. **[O]** Les lignes intérieures des raisons de `recordings.*` autres que celles nommées ci-dessus (l. 1005-1006, 1012-1022) n'ont pas été recontrôlées ici. **[H]** Point B : choix de la coordination, le moins strict côté droits ; à dire au propriétaire avant la publication de S3a (je ne l'ai pas tranché).

### 2026-12-03 — S2c-2c : moment C et intégration (coordination)

Relecture indépendante du moment C (niveau 3, Fable 5.2) : **« conforme »**, aucun bloquant. Vérifié : `templateUpdateNeedsDelete`
et `timesheetEntriesNeedDelete` exactes contre `documents/service.ts` l. 1981-2002 et `timesheets/service.ts` l. 507-622 (aucun
cas qui archive ou efface laissé à faux ; seul autre effacement de `set` : les refus de visa d'un jour changé, détail du § 2.2) ;
`roundAmount` importée de `'../finance/format'`, jamais recopiée ; tous les cas dictés dans l'essai ; six clés dans
`PROFILE_PARAMETER_DELETE_METHODS` ; deux méthodes d'enregistrement dans `PROFILE_KEPT_EDIT_METHODS`, raisons conformes ;
`PROPOSED` vide ; `PROFILE_DELETE_METHODS` à 31 ; rejeu vert (419 essais), typecheck, frontières, chevauchements ; trois
mutations de la relecture tuées. Intégrée dans `claude/orch-sauvegarde`. Le § 2.2 de la conception (ligne Réunions, colonne
« détail ») est complété par la coordination. *(Orchestrateur, moment C, D-276.)*
- **Pour S3a-2b** (complément de la coordination) : (1) `templateUpdateNeedsDelete` **sans affinage** (l'écran n'envoie `archived`
  que pour archiver ou faire revenir) ; (2) `timesheetEntriesNeedDelete` sans affinage pour l'écran de la semaine (seules les
  cases changées partent : `src/renderer/features/timesheets/model.ts` l. 80-110) ; (3) **appel interne** : `extensions/service.ts`
  l. 1139 et 1184 appellent `documents.updateTemplate` avec `archived: true|false` (mise hors service et retour d'une
  extension) : S3a-2b lit par où passe cet appel et dit au journal s'il est soumis à la garde ; s'il l'est, un essai montre que
  la mise hors service d'une extension par un compte autorisé à gérer les extensions n'est pas bloquée à tort, sinon la raison.
  *(Orchestrateur, moment C, D-276.)*
- Mineurs gardés : titre périmé d'un essai de `-s2c-parametre` (boucle sans tour, garde utile) ; ordre d'écriture dans
  `-s2a-suppression` (sans effet). La condition de publication de S3a reste : gardes branchées par S3a-2b. *(Orchestrateur, moment C, D-276.)*

## Étape S3a — droits simples branchés sur un poste : calcul, bascule, méthodes, gardes (D-275, D-276, D-277), lancement (moment A, ORCH)

- Préalables : S1 (contrat), S2a, S2b, S2c-1, S2c-3 et l'étude S0-D6 intégrés ; **S2c-2a, S2c-2b et S2c-2c préalables de S3a-2b
  seulement** (vérifiés au lancement de S3a-2b) ; D-277 (profils d'exemple ajoutés par un geste) ; décisions de la coordination
  aux intégrations (notes de S2a, S2b, S0-D6, S2c-1, S2c-3 dans cette fiche). **Aucun compte n'a ces droits avant S3a-1b.**
  *(Orchestrateur, moment A, D-276, D-277.)*
- **S3a ne se livre pas sans S3b** (conception § 6). Le point passe par le même service (`sync-server/authority.ts` n'appelle que
  `accessService`) : au même code et après la migration, il calcule comme le poste dès S3a-1b. Ce qui manque avant S3b est la
  preuve (deux postes, poste ancien, réalignement, R1 et R2 de S0-D6). `sync-server/**` et `access/reach.ts` ne sont pas
  modifiés. Les tranches de S3a sont intégrées sur `claude/orch-sauvegarde` seulement ; la poussée officielle attend S3b.
  *(Orchestrateur, moment A, D-276.)*
- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « prête avec corrections » ; deux bloquants repris
  (délégation calculée sur des permissions vidées : dans le même commit que la migration ; quatre lecteurs des permissions, pas
  un) ; seize corrections reprises ; coupe en quatre retenue ; points ouverts tranchés par la coordination (ci-dessous). Seconde lecture de
  la reprise : « prête avec corrections » ; neuf reprises (interrupteur de S3a-1a ; ordre strict des quatre tranches ; Propriétaire
  et rôles d'avant lus dans leur ligne ; verrou de « Partage : Suppression » hors de `SHARING_ROLE_IDS` ; N+1 : union, mise en
  œuvre, écart dit ; conception alignée ; sept lectures de l'assistant pour Tom ; `profileShares` hors des candidats ; rejeu de
  S3a-1a allégé). Aucune décision de la coordination n'ouvre d'élévation.
  *(Orchestrateur, moment A, D-276.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen**, pour chacune. Raison : droits des comptes, migration d'une table répliquée.
  **UC** : UC-08, UC-36. Passage **CH-297** (registre). **Une tranche à la fois** : S3a-1a, puis S3a-1b, puis S3a-2a, puis S3a-2b (après S2c-2a et S2c-2b aussi) ; jamais deux à la fois. *(Orchestrateur, moment A, D-276.)*

### Décisions de la coordination pour S3a (au plus prudent, réversibles) *(Orchestrateur, moment A, D-276, D-277.)*

- **Noms enregistrés** : « Partage : Lecture » et « Partage : Modification » inchangés ; nouveau rôle « Partage : Suppression »
  (`systeme-suppression`). Les mots « Lecture », « Modification », « Suppression » sont ceux de l'écran (S4). Raison : le préfixe
  évite de heurter un rôle libre déjà nommé « Lecture » (`src/core/access/sharing.ts` l. 44-49 ; le service refuse deux rôles du
  même nom, `access/service.ts` l. 5180, 5210).
- **Geste D-277 sans méthode nouvelle** (conforme à la conception § 2.4 et § 6 : aucune méthode nouvelle, `catalog.ts` jamais
  touché) : une constante des deux exemples dans `src/core/access/profiles.ts` (S3a-2a, passage CH-296) ; l'écran (S4) fait un
  `access.createRole` par exemple ; le `CONFLICT` du nom déjà pris est le « non ajouté, dit ».
- **Modèles de tableau** (`boardmodel.archive`, `boardmodel.restore`) : **aucune garde**. Ils sont propres au compte et au
  poste (`boardmodels/service.ts` l. 56, 79 ; non répliqués, `sync/recovery-fields.ts` l. 505-506) : archiver son propre modèle
  ne touche personne (comme le cas 5, « son propre partage n'est jamais bloqué »). Le cas 20 ne les vise plus ; l'état « tout
  compte » figé par S2a reste juste.
- **N+1 né d'un profil** : une attribution limitée à un projet dont le rôle porte un profil **lisible** (rôles système compris)
  fait naître la lecture dérivée ; un profil illisible, non. Le N+1 ne lit **jamais plus que son subordonné** (D-267, D-274) : ce
  qu'il lit = `MANAGER_READ_PERMISSIONS` **∩** les lectures que le profil du subordonné donne sur ce projet (la Lecture ne donne
  pas la liste des personnes : le N+1 né d'elle ne la lit pas). Les rôles d'avant et le Propriétaire restent jugés par `roleCoversManagerRead`.
  Mise en œuvre : une lecture dérivée née d'un profil porte ses permissions (les permissions calculées du subordonné sur ce
  projet, tous ses profils fusionnés, réduites aux lectures que couvre `MANAGER_READ_PERMISSIONS`) ; `grantsFor` et
  `heldPermissions` les lisent. Une lecture dérivée née d'un rôle d'avant ou du Propriétaire ne les porte pas et donne
  `MANAGER_READ_PERMISSIONS` entier, **comme aujourd'hui, octet pour octet**. Plusieurs subordonnés sur un même projet : le N+1
  lit l'**union** de ce que chacun fait naître, jamais le premier trouvé (`sharing.ts` l. 193-196 ne garde qu'un témoin) ; si l'un
  d'eux tient un rôle d'avant couvrant ou est propriétaire : tout `MANAGER_READ_PERMISSIONS`. Le journal donne l'écart exact de
  ce que Sophie ne lit plus quand son seul subordonné est en Lecture, puis en Modification (méthodes nommées) : c'est une perte
  par rapport à aujourd'hui, dite au propriétaire.
- **Pas d'élévation à la création et au changement d'un profil** : l'appelant doit détenir, sur tout l'espace, les lectures et,
  dès qu'une case n'est pas en Lecture, les écritures (borne : tout profil ⊆ « Partage : Modification » d'avant).
- **`access.transferProjectOwner`** : `formerAccess` reste `'read' | 'write' | 'none'` (l'ancien propriétaire ne garde pas la
  Suppression dans le même geste ; le nouveau la lui donne ensuite). `ProjectAccessLevel` reste `'read' | 'write' | 'owner'` :
  la Suppression est un profil.
- **Rôle d'avant et profil sur le même projet** : les droits s'ajoutent (§ 2.6 v) ; `shareProject` ne touche pas un rôle d'avant.
- **Conception alignée par la coordination avant S3a-1a** (§ 0, § 2.2, § 2.5, § 2.6 v, § 3, § 6 ligne S3a, § 7.2 cas 20).
  `boardmodel.archive` et `boardmodel.restore` restent dans les listes de `profiles.ts` (sans effet : `decide` les accorde à tout
  compte) ; aucune session n'y touche.
- **Reporté, à ne pas traiter ici** : `documents.recordVersion` au rejeu, `board.setDisplay` et `board.resetDisplay` au rejeu, les
  cinq fonctions « selon le paramètre » sous rejeu (S3b) ; la liste des personnes « noms seulement » pour un compte en
  Modification (réponse 28, demande 2 de S2a : tranche à nommer ; sans elle, aucune élévation) ; les écrans (rôles système
  affichés sans permissions dans « Membres et rôles » jusqu'à S4 et S5 : limite connue) ; les essais e2e.

### Obligations communes *(Orchestrateur, moment A, D-276.)*

1. **Rôles système** (S0-D6, (e) + (a) + (b)) : pour `systeme-lecture`, `systeme-modification` et `systeme-suppression`, **ni
   `profile` ni `permissions` de la ligne ne sont lus** : leurs droits viennent de `BASE_PROFILES` (`src/core/access/profiles.ts`),
   même si la colonne est vide ou illisible (copie d'un point d'avant). « Partage : Propriétaire » (`systeme-proprietaire`) **ne
   change pas**. Un profil est enregistré avec `permissions` vides ; une ligne qui porte à la fois `profile` et des `permissions` :
   le profil fait foi, les permissions sont ignorées.
2. **Migration déterministe et rejouable** : aucune valeur qui varie d'une base à l'autre (date fixe, `rev` fixe, identifiants
   fixes, comme `access.0003`, `src/backend/modules/access/migrations.ts` l. 76-107 ; la concordance de l'inscription compare les
   tables répliquées, `sync/service.ts` l. 2053) ; rejouée sur chaque copie servie par un point d'avant : `UPDATE` par identifiant
   fixe, `INSERT OR IGNORE` pour « Partage : Suppression », rien qui dépende d'un choix de l'administrateur. **Aucun profil
   d'exemple créé par une migration** (D-277).
3. **Profil illisible** (`parseStoredAccessProfile` rend `null`), pour tout rôle autre que les trois rôles système : n'accorde
   **rien**, pas même la Lecture ; les permissions enregistrées de la ligne sont ignorées.
4. **Calcul, une seule implémentation dans le noyau** (CH-12). Les permissions d'un compte qui tient un profil sont calculées
   par `mergeProfiles` puis `compileProfile(profile, projectId, types)`, avec les types de la méthode que lit le service
   (`projects.methodOf`, demande 3 de S2b). Elles sont lues par **tous** les lecteurs des permissions d'un rôle : `grantsFor`
   (`src/core/access/decision.ts` l. 161-168), `heldPermissions` (`src/core/access/delegation.ts` l. 25-40, donc la réception
   `access/reach.ts`, `accountWritesInProject` (`access/service.ts` l. 1091-1100), `readsProjectDependencies`, `readsWithin`, le
   bilan de réception, `holdsAllCapabilities`), `derivedReads` et `roleCoversManagerRead` (`src/core/access/sharing.ts`
   l. 153-197, règle du N+1 ci-dessus), et la délégation de `access.assign` (l. 5333), `access.unassign` (l. 5347) et de la
   réactivation d'un compte (l. 5054). Aucun de ces lecteurs ne lit `role.permissions` d'un rôle qui porte un profil, ni de `systeme-lecture`, `systeme-modification`,
   `systeme-suppression`. « Partage : Propriétaire » et les rôles d'avant restent lus dans leur ligne, comme aujourd'hui. Un essai dresse la liste des lectures de `.permissions` dans `src/core/access` et `src/backend/modules/access` et la
   fige. **Attribution d'espace** : `compileProfileWorkspace` **et** `compileProfile` sur chaque projet de l'espace, présent et à
   venir, fusionné (`mergeProfiles`) avec les profils du compte sur ce projet. **Jamais périmé** : le calcul d'un projet est
   refait quand ses types changent (`projects.migrate`, méthode changée, projet créé) ; ou bien il n'est pas gardé d'un appel à
   l'autre, ou bien il est invalidé à ces écritures ; la session dit laquelle au journal.
5. **Jamais plus qu'aujourd'hui** : pour tout compte et toute capacité, ce que S3a accorde ⊆ ce qu'accordait « Partage :
   Modification » ou le rôle d'avant de ce compte (conception § 3).

### S3a-1a — calcul pur (aucun compte ne change) *(Orchestrateur, moment A, D-276.)*

Branche `claude/equipe-droits-s3a-1a`, partie de `claude/orch-sauvegarde` (tête du lancement). Un commit par point.
- Le calcul est une fonction pure du noyau qui reçoit les comptes, les rôles, les attributions et, par projet, les types de sa
  méthode. Elle rend un **champ nouveau de l'état de décision** (comme `derivedReads`). **Champ absent** (tout état que le service
  construit avant S3a-1b) : chaque lecteur se comporte exactement comme aujourd'hui, rôles système compris ; c'est pour cela
  qu'aucun compte ne change et que tous les essais existants restent verts. **Champ présent** : aucun lecteur ne lit
  `role.permissions` d'un rôle qui porte un profil ni des trois rôles système à profil (obligation 4). Les essais d'unité de
  S3a-1a construisent des états avec le champ ; en S3a-1a, le service ne le remplit pas. `grantsFor`, `heldPermissions`,
  `derivedReads` et `roleCoversManagerRead` le lisent ; règle du N+1 (décision ci-dessus).
- Constante `systeme-suppression` à part, **hors** de `SHARING_ROLE_IDS`, `SHARING_ROLE_PERMISSIONS`, `SHARING_ROLE_NAMES`,
  `levelOfRole`, `HeldLevel` et `ProjectAccessLevel` (comme `CUSTOM_SHARING_ROLE_ID`, `sharing.ts` l. 55-62). Le verrou est un
  prédicat nouveau du noyau (rôle système verrouillé = `isSharingRole` ou cet identifiant), que S3a-1b appelle l. 5208 et 5263.
  `isSharingRole` et son type ne changent pas (l'écran `MembersPage.tsx` l. 789 le lit ; il suivra en S5). Ni migration ni
  service : `access/service.ts` n'est pas touché.
- **Essais d'unité** sur des états en mémoire : rôles système lus dans le code (ligne vide, illisible, ou porteuse de
  permissions larges : même résultat) ; profil illisible : rien ; attribution d'espace sur un projet créé après ; types qui
  changent ; N+1 d'un subordonné en Lecture (pas la liste des personnes), en Modification, profil illisible (rien) ; deux subordonnés (Lecture
  et Modification) dans les deux ordres, même résultat ; un subordonné à rôle d'avant couvrant donne tout ; non-régression des dix
  attentes de `equipe-droits-1c-n1` sans retouche ; état sans le champ : comportement d'aujourd'hui ; liste figée des lectures de
  `.permissions`. Attente ajoutée à `tests/unit/equipe-droits-1c-n1.test.ts` (conception § 4.6). **Mutations** :
  lire les permissions enregistrées d'un rôle système ; ignorer `profile` ; profil illisible qui donne la Lecture ; `compileProfile`
  avec les types d'un autre projet ; N+1 jugé sur les `permissions` enregistrées d'un profil ; N+1 qui lit la liste des personnes d'un subordonné en Lecture ; premier témoin seul (au lieu de l'union).
- **Fichiers** : `src/core/access/decision.ts`, `delegation.ts`, `sharing.ts` (une seule implémentation du calcul, à l'endroit
  dit au journal), `tests/unit/equipe-droits-1c-n1.test.ts` (une attente), essais `tests/unit/equipe-droits-s3a-*` (nouveaux),
  cette fiche (sous « ### Journal de S3a-1a »). **Jamais** : `access/service.ts` et tout `src/backend/**`, `catalog.ts`,
  `profiles.ts` (demande), un contrat, le registre, `.github/`.

### S3a-1b — bascule (seule tranche qui change les droits) *(Orchestrateur, moment A, D-276.)*

Branche `claude/equipe-droits-s3a-1b`, partie de `claude/orch-sauvegarde` **après l'intégration de S3a-1a**. Un commit par point.
1. **Migration `access.0005_profiles`**, **dans le même commit que la délégation** (point 2) : colonne `profile TEXT` (nulle) sur
   `access_roles` ; `systeme-lecture` et `systeme-modification` reçoivent leur profil de base et des `permissions` vides ; rôle
   « Partage : Suppression » (`systeme-suppression`, description d'une phrase, date et `rev` fixes) créé avec son profil de base ;
   si un rôle libre s'appelle déjà « Partage : Suppression », la ligne système est créée quand même, et l'essai le couvre.
   `tests/unit/migrations-frozen.test.ts` : les deux empreintes de `access.0005` seulement. Essais : installation neuve et espace
   existant (rôles d'avant intacts, attributions intactes) ; la rejouer deux fois, et sur une ligne système qui porte encore ses
   permissions d'avant, donne les mêmes octets.
2. **Délégation et verrou** : la délégation de `access.assign`, `access.unassign` et de la réactivation d'un compte est calculée
   sur le profil (profil de base pour un rôle système), sur la portée de l'attribution, jamais sur des `permissions` vides ;
   `updateRole` et `deleteRole` de « Partage : Suppression » refusés (l. 5208, 5263). Essai : un compte qui tient seulement
   `access.assign` sur Alpha par un rôle d'avant ne donne ni « Modification » ni « Suppression », à lui-même compris ; il ne retire
   pas celle de Paul. Mutation : délégation calculée sur `role.permissions`.
3. **Lecture et câblage** : `toRole` (`access/service.ts` l. 604-612) rend `profile` (trois états du contrat S1 ; profil de base
   pour les rôles système) ; `access.roles` le sert ; le service remplit le champ de S3a-1a à chaque état qu'il construit, jamais périmé (obligation 4). Le champ devient
   **obligatoire** dans le type de l'état (les essais d'unité qui construisent un état à la main sont ajustés et nommés au journal).
   Mutation : un état construit sans le champ.
4. **Niveau inconnu** refusé dans `shareProject` (la conversion du niveau, `access/service.ts` l. 5504, traite tout niveau autre
   que `none` et `read` comme Modification).
- **Essais d'intégration** (un poste, mode équipe ; montage comme `tests/integration/equipe-droits-s1-indisponible.test.ts`) :
  Paul en « Partage : Modification » sur Alpha **change une tâche et ne supprime plus rien** (appel direct `items.delete`,
  `board.archiveCards`… refusés) ; Paul en « Partage : Suppression » (posée par `access.assign`) supprime ; Tom en « Partage :
  Lecture » lit, ne lit plus la liste des personnes (réponse 28) ni les sept lectures de l'assistant (cas 1) ; Paul en Modification ne lit plus les
  quatre d'historique (demande 3 de S2a) ; un profil
  illisible posé en base n'accorde rien ; une ligne système portant en base des permissions larges n'accorde que son profil de
  base ; N+1 selon la décision ci-dessus ; Propriétaire inchangé ; réception (`access/reach.ts`) : Paul et Tom reçoivent toujours
  Alpha ; un type qui change de rubrique entre deux appels sans écriture d'accès.
- **Attentes existantes** : au premier commit qui change les droits, dresser par `grep` la liste des essais qui citent
  `level: 'write'`, `level: 'read'`, `systeme-`, `shareProject`, et les rejouer tous, un vitest à la fois. Une attente n'est
  changée que si elle fige une perte décidée (supprimer, archiver, restaurer, geste sur le projet entier par une « Modification » ;
  liste des personnes ou lectures de l'assistant par une « Lecture »). Forme imposée : le même geste par un compte en
  « Suppression » ou par le propriétaire passe ; par Paul en « Modification », refus. Chaque attente changée est nommée au journal
  (fichier, ligne, avant, après). Tout autre rouge : arrêt et demande. Au-delà de quinze fichiers à reprendre : arrêt, liste au
  journal, la suite à une tranche suivante. Les `.spec.ts` e2e ne sont pas rejoués ici : listés comme limite.
- **Fichiers** : `src/backend/modules/access/migrations.ts`, `access/service.ts` (passages de CH-297), `src/core/access/decision.ts`
  et `delegation.ts` (type de l'état seulement), `src/core/access/sharing.ts` (si une ligne du calcul de S3a-1a doit suivre), `tests/unit/migrations-frozen.test.ts`, essais `equipe-droits-s3a-*` (nouveaux),
  les essais existants nommés au journal (attentes seules), cette fiche (sous « ### Journal de S3a-1b »). **Jamais** :
  `catalog.ts`, `profiles.ts` (demande), un contrat, `sync-server/**`, `access/reach.ts`, `src/renderer/**`, le registre, `.github/`.

### S3a-2a — méthodes *(Orchestrateur, moment A, D-276, D-277.)*

Branche `claude/equipe-droits-s3a-2a`, partie de `claude/equipe-droits-s3a-1b` (relue, acceptée), **fusionnée avec
`claude/orch-sauvegarde`** en première étape (ligne des droits, 2026-12-04). Un commit par point. *(Base mise à jour, D-281.)*
0. **R-A (moment C de S3a-1b)** : dans `access.shareProject`, contrôle du niveau (`custom`, `profile`, inconnu) **après**
   `assertSharingCaller` : un compte qui ne peut pas partager reçoit `FORBIDDEN` avec un refus inscrit au Journal, quel que soit le
   niveau demandé. Essai rouge d'abord (Paul, en Modification, non propriétaire, demande `custom` puis `profile`). *(Orchestrateur, D-281.)*
1. **`access.createRole`, `access.updateRole`, `access.shareProject` avec un profil** : le refus `UNSUPPORTED` de S1
   (`access/index.ts` l. 84-92 et 105-110) est levé ; refus croisés du contrat ; un rôle système reste verrouillé ; supprimer un
   profil donné : `CONFLICT` ; pas d'élévation à la création et au changement (décision ci-dessus ; essai : un compte qui tient
   seulement `access.updateRole` ne passe pas « Contributeur » en Suppression) ; copie (`fromRole` d'un profil copie son réglage ;
   copier un profil de base donne un profil ordinaire) ; trace au Journal (qui a créé, changé, supprimé, donné, retiré un profil,
   avant et après, en mots de rubriques et de droits, jamais en clés).
2. **Remplacement** : `access.shareProject` (tout niveau, `none` compris) retire toutes les attributions de partage du compte sur
   ce projet — Lecture, Modification, « Partage : Suppression » et tout profil — avant de poser la nouvelle (`setProjectLevel`,
   l. 5437-5442, ne retire aujourd'hui que celles dont `levelOfRole` n'est pas nul) ; les attributions d'un rôle d'avant ne sont
   pas touchées. Essai : Paul passe de « Suppression » à « Lecture », puis ne supprime plus. `access.transferProjectOwner` retire de
   même le profil du nouveau propriétaire ; le propriétaire ne figure jamais dans `profileShares`.
3. **`access.projectShares`** sert `profileShares` et `profiles` (seulement les profils que l'appelant peut donner sur ce projet, même comparaison qu'au point 1). Un compte qui figure dans
   `profileShares` ne figure ni dans `shares` ni dans `candidates` (`sharesView`, `access/sharing.ts` l. 44-47, ne retire des
   candidats que les niveaux Lecture, Modification, Propriétaire).
4. **Exemples (D-277)** : constante des deux exemples dans `src/core/access/profiles.ts` (« Contributeur » : Modification sur
   Tâches et Risques ; « Contrôleur de budget » : Modification sur Budget ; aucun nom ni règle Exempleville) ; essai de la suite
   d'appels `access.createRole` (un nom déjà pris : `CONFLICT`, l'autre ajouté ; refaire n'ajoute que ce qui manque ; supprimé,
   un exemple ne revient pas après redémarrage).
- **Essais d'intégration** : Marc donne « Contributeur » à Paul sur Alpha : Paul change une tâche et un risque, pas le budget, ne
  supprime rien ; Marc change le profil, Paul change au calcul suivant ; supprimer « Contributeur » donné : `CONFLICT`.
  **Mutations** : remplacement qui laisse l'ancienne attribution ; création d'un profil plus large que l'appelant ; `profiles`
  qui sert un profil que l'appelant ne peut pas donner.
- **Fichiers** : `access/service.ts`, `access/index.ts`, `src/backend/modules/access/sharing.ts`, `src/core/access/profiles.ts`
  (constante des exemples seulement, passage CH-296), essais `equipe-droits-s3a-*`, cette fiche (sous « ### Journal de S3a-2a »).
  Commentaires du contrat (`src/core/contracts/api/access.ts` l. ~738 et ~789-792 : « `profile` répond `UNSUPPORTED` » ; commentaire
  de `ProjectAccessLevel` l. ~206) : mis à jour **par la session, commentaires seulement**, dans son premier commit (aucune forme
  changée ; la coordination l'accorde ici, D-281, au lieu de le faire avant le lancement).
  **Jamais** : `catalog.ts`, un contrat (demande), `sync-server/**`, `src/renderer/**`, le registre, `.github/`.

### S3a-2b — refus et gardes *(Orchestrateur, moment A, D-276.)*

Branche `claude/equipe-droits-s3a-2b`, partie de `claude/orch-sauvegarde` **après l'intégration de S3a-2a, S2c-2a, S2c-2b et S2c-2c** (ses
essais donnent des profils par les méthodes de S3a-2a ; elle touche `decision.ts` et `access/service.ts`). Un commit par point.
1. **Phrase du refus** : `profileRefusalText` branchée là où `decide` refuse un compte qui tient un profil (rubrique et droit tirés
   de `profilePlaceOf` et `profileRightOf`, « toutes les rubriques » quand la preuve est `all-elements`) ; libellé du catalogue
   seulement (mineur 6 de S2b) ; mots de la Lecture : « Il faut la Lecture du projet. » (décision 4 de l'intégration de S2b). Les
   attentes de S3a-1b qui figent la phrase de `decide` sont changées ici et nommées au journal.
2. **Gardes au service**, par le mécanisme existant des écritures de service (`authorizeServiceWrite`, `access/service.ts`
   l. 884), sans port nouveau, en mode équipe seulement, **à l'origine seulement** (jamais sous `replayed`) :
   `ruleActionsNeedDelete` sur `rule.create`, `rule.update` (`spec.then`) et `automation.saveButton` (`spec.steps`), et la règle
   **enregistrée** relue sur `rule.update` et `rule.restore` ; `automation.saveRepeat` n'est pas gardée (aucune action ; la série
   d'une carte passe par `dueRepeatNeedsDelete`, mettre une répétition de côté par `automation.archiveRepeat`) ;
   `dueRepeatNeedsDelete` → `items.delete` sur la carte ; `surveyOpenNeedsDelete` et `surveyAnswerNeedsDelete` →
   `survey.removeResponse` ; `templateUpdateNeedsDelete` → `documents.discardTemplateDraft` ; `timesheetEntriesNeedDelete` →
   `timesheets.erasePerson` (S2c-2c, complément de la coordination du 2026-12-02 ; un essai d'intégration par clé de
   `PROFILE_PARAMETER_DELETE_METHODS` : refus sans la Suppression, accord avec). Chaque garde : refus avec la phrase du point 1.
   **D-279 (décision du propriétaire, 2026-12-03)** : faire avancer une échéance qui se répète est une **Modification** ;
   l'archivage de l'occurrence terminée fait partie de l'avance (`src/renderer/features/projects/views/automation-due.ts`
   l. 116-206 : `automation.beginRun`, création de la carte suivante, `board.archiveCards` de la précédente,
   `automation.finishRun`), et l'annulation d'une avance suit la même règle. S3a-2b propose au moment A la forme (par exemple :
   `board.archiveCards` accordé à la Modification **seulement** pour l'occurrence terminée d'une exécution d'échéance ouverte par
   `automation.beginRun` du même compte, ou l'archivage porté par `automation.finishRun`), sans jamais ouvrir `board.archiveCards`
   à la Modification hors de l'avance ; `readDueRights` (`use-due-repeat.ts` l. 37-56) suit ; essais d'intégration (avance et
   annulation par un compte en Modification seule : complètes ; archivage direct d'une carte : refusé) et un e2e de l'avance.
   *(Orchestrateur, moment A, D-279.)*
3. **Essais sans code** : `connectors.apply` (`items.delete` redécidé pour le compte, demande 2 de S2c-1) ; « ses propres heures »
   (Paul « Contributeur » saisit ses heures, pas celles d'un autre ; Tom non ; `timesheets.set` et `timesheets.setFor` sont deux
   méthodes, aucun passage sur le service des temps).
- **Essais d'intégration** : Paul « Contributeur » ne décoche pas « répéter » sur une carte, ne crée pas une règle qui archive,
  n'ouvre pas un sondage anonyme en jetant des bulletins, ne remplace pas une réponse en double ; avec la Suppression de la
  rubrique, il le fait ; rejeu : aucune garde. **Mutations** : une garde retirée ; une garde appelée sous rejeu ; la phrase du refus
  qui dit une clé.
- **Fichiers** : `src/core/access/decision.ts` (si la phrase y est composée), `access/service.ts` (si nécessaire), passages CH-297
  sur `rules/service.ts`, `automations/service.ts`, `surveys/service.ts` (appel de la garde seul), essais `equipe-droits-s3a-*`,
  cette fiche (sous « ### Journal de S3a-2b »). **Jamais** : `catalog.ts`, `profiles.ts` (demande), un contrat, `boardmodels/**`,
  `timesheets/**`, `connectors/**`, `sync-server/**`, `src/renderer/**`, le registre, `.github/`.

**Rejeu** (chacune) : `tests/unit/access.test.ts`, `tests/unit/equipe-droits-*`, `tests/integration/equipe-droits-*`,
`tests/integration/access*.test.ts`, `tests/integration/acces-*.test.ts`, `tests/integration/sync-*.test.ts` et la liste du `grep` (à partir de S3a-1b ; S3a-1a rejoue les essais d'unité et
`tests/integration/access*`, `acces-*`, `equipe-droits-*`) ; un vitest à la fois ; `npm run typecheck` ;
`npm run lint:boundaries` ; `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` au début et à la fin.
*(Orchestrateur, moment A, D-276.)*

**Rapport final** (chacune) : UC, fichiers, commandes et sorties réelles, mutations, ce qui change pour Paul, Tom, Marc et Sophie
(N+1), en mots simples pour le propriétaire (dont : Paul en Modification perd aussi les quatre lectures d'historique de
l'assistant ; un compte en « Suppression » posé par `access.assign` n'apparaît pas dans la liste des accès avant S3a-2a), limites,
demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

### Journal de S3a-1a

*(Session S3a-1a, 2026-12-02 ; branche `claude/equipe-droits-s3a-1a`, partie de `4658c2a71` ; UC-08, UC-36 ; passage CH-297.)*

**Résultat vérifié — ce qui est livré (noyau pur ; aucun compte ne change).**

- Point 2, commit `a3e174b` : `DELETE_SHARING_ROLE_ID` (`systeme-suppression`), `DELETE_SHARING_ROLE_NAME` (« Partage :
  Suppression ») et le prédicat `isLockedSystemRole` (`isSharingRole` ou cet identifiant), dans `src/core/access/sharing.ts`,
  **hors** de `SHARING_ROLE_IDS`, `SHARING_ROLE_PERMISSIONS`, `SHARING_ROLE_NAMES`, `levelOfRole`, `HeldLevel`. `isSharingRole`
  et son type sont inchangés. Essai : `tests/unit/equipe-droits-s3a-verrou.test.ts` (3).
- Point 1, commit `900296a` : **le calcul, à un seul endroit : `profileGrants`, `src/core/access/sharing.ts`** (à côté de
  `derivedReads`, sa sœur). Il reçoit les comptes, les rôles, les attributions et la liste des projets avec les types de leur
  méthode (`ProfileProject`), et rend le champ nouveau **`AccessState.profileGrants`** (`decision.ts`), une entrée par
  (attribution à profil lisible, projet) et, pour une attribution d'espace, une entrée hors des projets (`projectId: null`).
  `profileOfRole` dit quel profil le calcul lit : profil de base **du code** pour `systeme-lecture`, `systeme-modification`,
  `systeme-suppression`, quoi que porte la ligne ; `undefined` pour « Partage : Propriétaire » (toujours) et pour un rôle
  d'avant ; sinon la colonne (`null` : illisible, rien).
- Lecteurs (mêmes commits) : `grantsFor` (`decision.ts`), `heldPermissions` (`delegation.ts`), `derivedReads` et, par lui,
  `roleCoversManagerRead` (`sharing.ts`). **Champ absent : code d'avant, à l'identique** (les 15 154 essais d'unité et les 555
  essais d'intégration rejoués passent sans retouche). **Champ présent** : la ligne d'un rôle à profil ou d'un des trois
  rôles système à profil n'est lue par aucun lecteur ; ses droits viennent du champ.
- Fusion : par compte et par projet, `mergeProfiles` de tous ses profils (projet et espace), puis `compileProfile(profil,
  projet, types de ce projet)`. Attribution d'espace : `compileProfileWorkspace` **et** chaque projet de la liste. Chaque
  permission est rangée sous l'attribution dont le profil la donne à lui seul ; une permission qui ne naît que de la fusion
  (« toutes les rubriques ») est rangée sous chacune des attributions fusionnées (les raisons d'une décision restent vraies).
- **Jamais périmé : rien n'est gardé d'un appel à l'autre** (la mémoire de `profileGrants` vit le temps d'un appel, clé :
  projet + réglage). S3a-1b appelle le calcul à chaque état construit, avec les types du moment ; aucune invalidation à écrire.
- N+1 (décision de la coordination) : `derivedReads(…, grants)` — cinquième paramètre facultatif. Absent : règle 1c, à
  l'identique. Présent : un rôle à profil n'est jamais jugé sur ses `permissions` ; son attribution limitée à un projet fait
  naître la lecture si le profil est lisible ; la lecture dérivée porte alors `permissions` = lectures calculées du
  subordonné sur ce projet ∩ `MANAGER_READ_PERMISSIONS` ; union entre subordonnés (triée, sans doublon) ; un rôle d'avant
  couvrant ou le Propriétaire : entrée **sans** `permissions`, les trois clés d'aujourd'hui, tout `MANAGER_READ_PERMISSIONS`.
- Point 3, commit `0c92124` : essais `tests/unit/equipe-droits-s3a-calcul.test.ts` (19), `-s3a-n1.test.ts` (8),
  `-s3a-lectures.test.ts` (2 ; liste figée des lectures de `.permissions`, 9 lignes au noyau, 22 dans `access/service.ts`),
  monde commun `-s3a-monde.ts` ; **une** attente ajoutée à `tests/unit/equipe-droits-1c-n1.test.ts` (profil lisible : lecture
  du N+1 ; illisible : non) ; ses dix attentes d'avant passent sans retouche.

**Résultat vérifié — écart exact pour Sophie (N+1), mesuré sur le catalogue (198 lectures du N+1 d'aujourd'hui).**

- Seul subordonné en **Lecture** : Sophie ne lit plus **`people.list`** (« Lire la liste des personnes ») ; les 197 autres
  restent. C'est une perte par rapport à aujourd'hui, à dire au propriétaire.
- Seul subordonné en **Modification** (ou Suppression, ou « Contributeur ») : **aucun écart** (198 sur 198).
- Elle ne reçoit jamais une écriture ni l'historique de l'assistant par ce chemin (inchangé).

**Résultat vérifié — commandes et sorties.**

- `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin : « aucun chevauchement trouvé ».
- `npm run typecheck` : aucune erreur. `npm run lint:boundaries` : « Frontières d'architecture : conformes. »
- `npx vitest run tests/unit` (un seul vitest ; le filtre prend aussi `tests/unit-web`) : 1170 fichiers verts, 2 rouges ;
  15 154 essais verts, 2 rouges, 49 sautés. **Les deux rouges ne viennent pas de cette tranche** (voir Demandes).
- `npx vitest run tests/integration/access tests/integration/acces- tests/integration/equipe-droits-` : 72 fichiers, 555 essais, tous verts.
- **Mutations** (une à la fois, sur les quatre essais `s3a-*` et 1c ; toutes tuées, source remise) : lire la ligne d'un rôle
  système (11 rouges) ; ignorer `profile` dans `grantsFor` (7) et dans `heldPermissions` (2) ; profil illisible qui donne la
  Lecture (4) ; `compileProfile` avec les types d'un autre projet (1) ; N+1 jugé sur les `permissions` enregistrées d'un
  profil (8) ; N+1 qui lit la liste des personnes d'un subordonné en Lecture (5) ; premier témoin seul au lieu de l'union (1) ;
  en plus : `grantsFor` (2) puis `heldPermissions` (1) qui ignorent les lectures portées ; mémoire du calcul sans le projet (3) ;
  attribution d'espace non portée sur les projets (4) ; fusion remplacée par le premier profil (2) ; Propriétaire lu comme un
  profil (2) ; verrou sans « Partage : Suppression » (1).

**Choix de la session (propositions, réversibles), à relire au moment C.**

1. Une attribution dont le compte n'est pas dans la liste des comptes n'entre pas au calcul (ce qui n'est pas compris
   n'accorde rien). Aujourd'hui `grantsFor` ne regarde pas la liste des comptes ; le service passe toujours tous les comptes.
2. Projet absent de la liste (types inconnus) pour une attribution limitée à ce projet : calculé sans aucun type (la Lecture
   et les gestes ouverts sur le projet entier ; aucun geste sur un type). Pour une attribution d'espace : seuls les projets
   de la liste sont calculés. Jamais plus dans les deux cas.
3. Le témoin (`viaAccountId`) d'une lecture dérivée née de plusieurs subordonnés reste le premier trouvé (ordre des comptes) ;
   seules les `permissions` portent l'union.
4. « Partage : Personnalisé » (`systeme-personnalise`) suit la règle générale (sa colonne `profile`, absente aujourd'hui).

**À savoir pour S3a-1b.**

- `access/service.ts` l. 842 : remplir `profileGrants` par `profileGrants(accounts, roles, assignments, projets)` **avant**
  `derivedReads`, et passer le résultat en cinquième argument de `derivedReads`. Rendre le champ obligatoire dans `AccessState`.
- `src/backend/modules/access/sharing.ts` l. 50 (`managerReaders`) lit `state.derivedReads` : une entrée née d'un profil
  porte désormais une clé `permissions` de plus (à ne pas servir telle quelle à l'écran si la réponse est figée par un essai).
- La délégation de `access.assign`, `access.unassign` et de la réactivation (l. 5333, 5347, 5054) lit encore `role.permissions`
  par `asGranted` : non touchée ici (consigne), à reprendre en S3a-1b dans le commit de la migration.
- La liste figée (`equipe-droits-s3a-lectures.test.ts`) rougira à chaque ligne de `access/service.ts` qui lit `.permissions`
  et change : c'est voulu ; la reprendre ligne par ligne en disant laquelle passe par le calcul.

**Limites.**

- Aucun compte n'a ces droits : le service ne remplit pas le champ. Rien n'est prouvé sur le produit assemblé (S3a-1b), ni sur
  deux postes (S3b). Les essais sont des états en mémoire.
- La liste figée compare des lignes de texte : un simple reformatage d'une ligne la fait rougir.
- `tests/unit-web` n'est pas dans le rejeu demandé ; il a été rejoué par le filtre et a donné les deux rouges ci-dessous.

**Demandes au coordinateur.**

1. `tests/unit-web/e-methode-mots.test.ts`, « critère 2 : plus de "Phase" à l'écran » : **rouge à la tête `4658c2a71`, sans
   cette tranche** — trois commentaires de `src/core/access/profiles.ts` citent `core/phases.ts` (l. 396-443, 488-522,
   570-656). Fichier tenu par S2c-2a, non touché ici (`git diff 4658c2a71 -- src/core/access/profiles.ts` : vide). À traiter
   par la session qui tient `profiles.ts`, ou à trancher (exception du balayage pour un nom de fichier).
2. `tests/unit-web/ui-sombre-clair-identique.test.ts`, « la base est lisible (historique git présent) » : rouge dans ce
   conteneur parce que le dépôt est cloné sans tout son historique (`git rev-parse --is-shallow-repository` : `true`).
   Limite d'environnement, pas un défaut du code.
3. Aucune demande sur `profiles.ts` : le calcul n'en lit que `BASE_PROFILES`, `mergeProfiles`, `compileProfile` et
   `compileProfileWorkspace`, tels quels.

### 2026-12-02 — S3a-1a : moment C et intégration (coordination)

Relecture indépendante du moment C (niveau 3, Fable 5.2) : **« conforme »**, trois remarques, aucun bloquant. Vérifié : aucun
appelant du produit ne remplit `profileGrants` ni ne passe le cinquième argument de `derivedReads` (seul appel :
`access/service.ts` l. 842, à quatre arguments) ; contrôle différentiel du noyau de `4658c2a71` et de la tête, champ absent, sur
400 mondes aléatoires : 96 000 comparaisons de `derivedReads`, `heldPermissions`, `grantsFor` et `decide`, **0 écart** ;
`profileGrants` égal à `compileProfile(mergeProfiles(…), projet, types du projet)` sur 5 400 couples, 0 écart ; « sans aucun
type » jamais plus que les vrais types (383 921 permissions, 0 écart) ; écart de Sophie exact (perd `people.list` seulement si
son subordonné est en Lecture ; 198 sur 198 en Modification ou Suppression) ; trois mutations de la relecture tuées ; rejeu vert
(272 essais d'unité, 555 d'intégration, typecheck, frontières, chevauchements). Les quatre choix de la session sont acceptés.
Intégrée dans `claude/orch-sauvegarde` ; **pas sur la branche officielle avant S3b** (décision de la coordination).
*(Orchestrateur, moment C, D-276.)*

**Complément pour S3a-1b** *(Orchestrateur, moment C, D-276.)* — s'ajoute à la consigne « S3a-1b » ci-dessus :
1. **Mutation de plus au point 3**, mot pour mot : « Mutation : `derivedReads` appelé sans les droits calculés (quatre arguments)
   alors que l'état porte le champ — un essai doit rougir (Sophie lit `people.list` par une ligne système d'avant). » (Rien
   n'oblige l'appelant à passer à `derivedReads` les mêmes droits que ceux du champ : `sharing.ts` l. 343-349, `decision.ts`
   l. 160 ; une ligne système qui porte encore ses permissions d'avant, cas S0-D6, ferait naître une lecture dérivée complète.)
2. **Lignes exactes** (le journal de S3a-1a cite celles de la consigne, trois lignes plus haut) : la délégation de `access.assign`
   (l. 5336) et de `access.unassign` (l. 5350) lit encore `role.permissions` par `asGranted` : à reprendre dans le commit de la
   migration. La réactivation (l. 5057) passe par `heldPermissions` : elle suit le champ dès que `load()` le remplit ; à couvrir
   par un essai. `managerReaders` (`access/sharing.ts` l. 50) ne sert pas la clé `permissions` à l'écran : sans objet aujourd'hui.
3. **Un champ vide n'est pas un champ absent** : `profileGrants: []` retire les droits des rôles système (`decision.ts`
   l. 172-178, sens prudent). Un essai ajusté en S3a-1b appelle `profileGrants(…)`, jamais ne pose `[]`.
4. **Limite à dire** : la liste figée `equipe-droits-s3a-lectures.test.ts` (l. 20, `[^.]\.permissions\b`) ne voit ni une
   déstructuration (`const { permissions } = role`) ni une lecture hors de `src/core/access` et `access/service.ts` ; en
   chercher aussi par `grep -n "permissions }" src/backend/modules/access` et le dire au journal.
5. Pour l'écran (S4, S5) : le témoin d'une lecture dérivée née de plusieurs subordonnés est le premier trouvé ; il peut être un
   subordonné tenant d'un profil quand un rôle d'avant couvrant donne tout.

### 2026-12-02 — S3a-1b : moment C (coordination) et relance 1

Relecture indépendante du moment C (niveau 3, Fable 5.2) du code livré par S3a-1b (`ba5f49055`) : **« conforme avec réserves »**.
Vérifié : contrôle différentiel du logiciel d'avant (`8a433ce87`) et de la tête sur 30 mondes aléatoires construits par les mêmes
appels d'API, 4 587 576 comparaisons, **0 gain**, 47 668 pertes ; tableau du journal exact pour la portée projet (Paul 53 perdues,
Tom 8, Sophie 1, administratrice 0) ; migration `access.0005_profiles` conforme à S0-D6 (e) + (b), rejouable, aucun exemple ;
délégation sur le profil ; « jamais périmé » sans cas qui donne plus ; trois mutations de la relecture tuées ; rejeu vert (259
essais), typecheck, frontières, chevauchements. **La branche ne s'intègre pas encore** : 24 fichiers d'essais existants rouges,
arrêt voulu au seuil de quinze. *(Orchestrateur, moment C, D-276.)*

**Décisions de la coordination** (au plus prudent, réversibles) :
- **R1 (à corriger d'abord)** : un compte tenu en « Partage : Suppression » par `access.assign` n'apparaît pas dans le partage du
  projet et ne s'y retire pas (`setProjectLevel` l. 5550-5555, `shareProject` l. 5620, `access/sharing.ts` l. 11-13) : niveau
  « aucun » ou « Lecture » laisse la Suppression en place. Corrigé par la relance 1, point 1.
- **R4** : retirer un rôle à profil **illisible** demande « toutes les capacités », comme l'attribuer (choix 2 confirmé).
- **R5** : copier un rôle qui porte un profil (les trois rôles système compris) est **refusé** avec un motif, au lieu de créer en
  silence un rôle vide.
- Demande 2 (profil illisible → « toutes les capacités » pour attribuer) : **confirmée**. Demande 3 (deux attentes changées hors
  de la forme imposée ; trois essais « quatrième rôle système ») : **confirmée**, liste attendue complétée. Demande 4 (retirer la
  branche « champ absent » de `grantsFor` et `heldPermissions`, et les essais « sans le champ » de S3a-1a) : **au début de
  S3a-2a**. Demande 5 et R3 : **à dire au propriétaire** (avec la Modification attribuée sur tout l'espace : 64 pertes, les 53 plus
  `documents.discardTemplateDraft`, `documents.setFolder`, `extensions.create`, `extensions.run`, `extensions.stop`,
  `methods.archiveDraft`, `methods.deleteDraft`, `methods.restoreDraft`, `portfolio.archiveCriterion`, `providers.test`,
  `resources.setRate`).
- **R6, obligation de S3a-2a** : avec des profils partiels, la délégation se calcule comme (droits fusionnés du compte après) −
  (droits avant), sur la portée, jamais sur le rôle seul. *(Orchestrateur, moment C, D-276.)*
- **Limite pour S3b** (relecture, lue et non mesurée) : avec `access.0005`, la concordance refuse l'inscription d'un poste
  d'origine d'avant face à un point à jour (`differingTables: ['access_roles']`, message qui parle à tort d'« écritures faites sur
  ce poste ») ; poste d'origine à jour et point d'avant : `WORKSPACE_TOO_NEW` (mesures S0-D6 sur la table témoin, devenues réelles).
  Ordre « le point, puis les postes » et mots du refus : S3b, avec SD. *(Orchestrateur, moment C, D-276.)*

#### S3a-1b, relance 1 — corrections R1, R2, R4, R5 et reprise des 24 fichiers rouges *(Orchestrateur, moment A, D-276.)*

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; dix corrections reprises (liste du
  partage sans toucher `levelOf`, `write` qui retire la Suppression, transfert de propriétaire, `a5b`, `a5-projet-corbeille`
  par un transfert à Nina, essai (b) à part, `tests/integration/access.test.ts`, passe complète de l'intégration avant le
  point 1, seuil, S2c-2c en parallèle). *(Orchestrateur, moment A, D-276.)*

- **Niveau 3 : Fable 5.2, effort moyen.** Raison : droits (le retrait d'un accès doit retirer la Suppression ; les essais repris
  prouvent la réplication des gestes de Suppression sur deux postes). **Même branche** `claude/equipe-droits-s3a-1b` : partir de sa
  tête `ba5f49055`, puis **fusionner d'abord** `claude/orch-sauvegarde` (tête du lancement, qui contient S2c-2b et cette consigne)
  et le dire au journal. **UC** : UC-08, UC-36. Passage **CH-297** (étendu à cette relance, liste des fichiers ci-dessous). Une
  autre session (S2c-2c) tient `src/core/access/profiles.ts` et les essais `tests/unit/equipe-droits-s2c-*` : n'y touche pas.
  S2c-2c change `profiles.ts`, que le service appelle depuis S3a-1b : ne pas refusionner `claude/orch-sauvegarde` en cours de
  route ; à l'intégration de la seconde des deux branches, la coordination rejoue `tests/unit/equipe-droits-s3a-ecart.test.ts` et
  `tests/integration/equipe-droits-g1a-sens-inchange.test.ts` et corrige le tableau (53, 64) s'il bouge. *(Orchestrateur, moment A, D-276.)*
- **Point 1, un commit (code)** — `src/backend/modules/access/service.ts` :
  (a) **R1** : `setProjectLevel` retire aussi l'attribution de ce compte sur ce projet dont le rôle est `DELETE_SHARING_ROLE_ID`
  (filtre : `a.accountId === account.id && a.scope.kind === 'project' && a.scope.projectId === projectId && (levelOfRole(a.roleId)
  !== null || a.roleId === DELETE_SHARING_ROLE_ID)`, en gardant l'exclusion du Propriétaire) ; `shareProject` ne sort plus tôt
  (l. 5620) quand le compte tient encore « Partage : Suppression » sur ce projet. Conséquence voulue : `write` demandé pour un
  compte en Modification + Suppression retire la Suppression (le partage simple pose exactement le niveau demandé). La liste du
  partage : `projectSystemAssignments`, `ownerAssignments` et `levelOf` (`access/sharing.ts`) **ne changent pas** (`levelOf`
  suppose un rôle de niveau) ; seule `sharesView` change. Niveau montré : `owner` pour le propriétaire ; sinon `write` dès que le
  compte tient `DELETE_SHARING_ROLE_ID` sur ce projet (seul, avec la Lecture ou avec la Modification) ; sinon `levelOf`. Ce compte
  figure dans `shares`, jamais dans `candidates`. Aucun contrat touché (`profileShares` reste à S3a-2a). Limite à écrire au
  journal, pour le propriétaire : la liste dit « Modification » pour un compte qui supprime aussi, jusqu'à S3a-2a.
  `transferProjectOwner` : l'ancien propriétaire perd aussi sa « Partage : Suppression » sur ce projet, quel que soit
  `formerAccess`. Essais : Suppression, puis `none` → `items.delete` refusé et le compte absent des attributions ; Suppression,
  puis `read` → `items.delete` refusé, la Lecture tenue ; Modification + Suppression, puis `write` → `items.delete` refusé, une
  seule attribution (Modification) ; le compte en Suppression seule paraît dans `shares` avec `level: 'write'`, et absent de
  `candidates` ; propriétaire qui tient aussi la Suppression, transfert avec `formerAccess: 'none'` → plus aucune attribution
  sur le projet, `items.delete` refusé.
  (b) **R4** : `access.unassign` d'un rôle à profil illisible exige `[{ grant: { kind: 'all' }, scope: { kind: 'workspace' }, rule:
  null }]` (l. 5460). Essai.
  (c) **R5** : `access.createRole` avec `fromRole` d'un rôle qui porte un profil (`profileOfRole(source) !== undefined`) →
  `VALIDATION`, « Ce rôle porte un profil : il ne se copie pas ici. », avant toute écriture. Essai. *(Orchestrateur, moment A, D-276.)*
- **Point 2, un commit (essais et journal)** : **R2** — `tests/integration/equipe-droits-g1a-sens-inchange.test.ts` l. 237-238 :
  `profileGrants(accounts, roles, assignments, [{ id: alpha.id, types }, { id: beta.id, types }])`, `types` = types d'objet de
  `builtin.simple` lus par `methods.get`, commentaire « S3a-1b : Paul, Tom et Nadia tiennent un rôle système à profil ; calcul
  avec les types des deux projets. » ; même correction l. 216 de `tests/integration/sync-depot-ecrivain-limite.test.ts` si le
  monde a des projets. **R3** : la ligne « Modification attribuée sur tout l'espace : 64 perdues » au tableau du journal. *(Orchestrateur, moment A, D-276.)*
- **Point 3, reprise des rouges, un commit par groupe**. Forme **(a)** : après le partage en écriture du second compte, une ligne
  `await <poste>.call('access.assign', { accountId: <second>.id, roleId: 'systeme-suppression', scope: { kind: 'project',
  projectId } })`, pour que l'essai garde son objet (la réplication du geste) ; et, dans chaque fichier en (a) où le geste est une
  perte décidée, **un** essai de plus, à part, en fin de fichier (son propre montage, partage en Modification sans
  `access.assign`) : le même geste par le second compte → `FORBIDDEN`, rien d'écrit. Jamais dans un essai existant : un refus
  laisse une trace `access.denied` sur le poste et fausserait les comparaisons entre postes. Forme **(b)** :
  l'attente devient le refus (`FORBIDDEN`), et le geste réussi est fait par un compte qui a le droit (Suppression ou
  propriétaire), titre de l'essai ajusté. Forme **(c)** : liste attendue complétée ou instantané refait, dit ci-dessous.
  - (a) + une (b) : `a5-projet-corbeille-deux-postes` (les gestes de Nina sur le projet entier, `projects.close`,
    `projects.reopen`, `projects.delete`, `projects.restore` (l. 183, 203, 211, 218, 246, 247), gardent leur objet, la
    concurrence entre deux postes : dans `projects()`, Nina devient **propriétaire** d'Alpha par `await
    w.a.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: w.nina.id, formerAccess: 'none', motif:
    'Montage de l’essai' })`, à la place du partage en écriture ; Camille reste administratrice et garde ces gestes sur A. Si une
    autre attente du fichier change, arrêt et demande. Un essai (b) nouveau en fin de fichier : Nina en Modification +
    Suppression sur un projet → `projects.delete` et `projects.close` refusés `FORBIDDEN`, rien d'écrit), `a5b-fiche-supprimee-deux-postes` (Suppression posée dans `projects()` quand
    `level === 'write'` ; l'essai l. 187-197 appelle `projects(w, 'read')` puis partage en écriture l. 191 : y ajouter la même
    ligne `access.assign` juste après la l. 191 ; le retour en Lecture l. 197 doit retirer la Suppression par R1, le vérifier par
    l'attente existante « refused »), `bao12-raci-deux-postes`, `bao2-replication`, `bao22-deux-postes`, `d1b-colonnes-deux-postes`,
    `d260-rejeu-juge-realignement`, `d2a-etiquettes-deux-postes`, `gantt-liens-rejeu`, `klibre-deux-postes`,
    `sondages-deux-postes`, `t4-colonnes-deux-postes`, `t4-deux-postes`, `t4-toutes-deux-postes`, `t5-modeles-deux-postes`.
  - (a) seul : `sondages-reunion` (`items.delete`, geste d'appui) ; `bao21-visa-deux-postes` (Suppression donnée à Lucie juste
    avant le bloc « Circuit clos », suivie d'un `w.settle()` avant le `forge`, pour que la garde `IMMUTABLE` réponde ; une (b)
    facultative).
  - (b) : `sondages-droits` (l'essai porte sur le droit : `survey.removeResponse` et `survey.remove` refusés à l'Éditrice,
    accordés à un compte en Suppression ou au propriétaire ; titre « crée, ouvre, saisit, lit, clôt ; ne retire ni une réponse ni
    un sondage ») ; `a5-projet-corbeille-api` (`projects.delete` : geste sur le projet entier, fait par le propriétaire) ;
    `equipe-droits-1c-n1` (intégration) l. 145.
  - (c) : `equipe-droits-g1a-sens-inchange` l. 280 (après R2) : instantané inchangé pour Marc, Sophie, Carla et Lina ; nouveau
    pour Paul, Tom et Nadia, avec une attente que chaque case est au plus l'ancienne (jamais un droit là où il n'y en avait pas) et
    que les méthodes changées sont exactement celles du tableau du journal ; `tests/integration/access.test.ts` l. 79 (« systeme-suppression »
    ajouté) et l. 80 (`toHaveLength(5)`), `partage-projet.test.ts` (intégration) l. 207, `partage-projet-deux-postes.test.ts` l. 136 : « Partage : Suppression » ajouté à la liste attendue.
  - **e2e**, après `node scripts/build.mjs`, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` :
    `tests/e2e/fin-b1-archivage.spec.ts` tombera (l. 141-146, `projects.unarchive` perdu par la Modification) : forme (b), la
    Modification est refusée avec le motif lu à l'écran (« Vous n’avez pas le droit de sortir le projet des archives. »,
    `ClosurePanel.tsx` l. 157-162 : note lue, bouton absent), puis `access.selectAccount` vers le propriétaire
    (`owner.currentAccount.id`), `retrouver()`, clic « Sortir des archives » ; titre de l'essai ajusté ; rejouer aussi
    `fin-b1-roles.spec.ts`, `fin-b2-comptes.spec.ts`, `bao21-mentions.spec.ts`, `bao21-visa.spec.ts` (devraient tenir ; s'ils
    tombent, forme (a) ou (b) selon leur objet, dite au journal).
  - Chaque fichier repris : ancienne et nouvelle attente au journal (fichier, ligne), annonce P-6 au chantier qui le tient
    (une ligne au journal par chantier : corbeille A5, tableau T4/T5/D1b/D2a/KLIBRE, liens BAO-12 et GANTT-LIENS, sondages
    BAO-25, visa BAO-21, analyses BAO-22, sous-tâches BAO-2, FIN-B1, partage). Lire **toutes** les erreurs de chaque essai, pas
    seulement la première. **Tout autre rouge** que ces 24 fichiers et ces 5 e2e : il n'est pas repris ; le travail fait est
    poussé, le rouge est nommé au journal (fichier, ligne, cause lue), et la session s'arrête sur une demande. Chercher aussi,
    dans les 24 fichiers, les gestes de suppression du second compte avalés par `.catch(() => undefined)` (exemple :
    `a5-projet-corbeille-deux-postes` l. 218) : verts pour une mauvaise raison, à nommer au journal. Groupes de commits : (a) +
    (b), (a) seul, (b), (c), e2e ; R1 avant la reprise d'`a5b`. *(Orchestrateur, moment A, D-276.)*
- **Fichiers** : `src/backend/modules/access/service.ts` ; `src/backend/modules/access/sharing.ts` (R1, liste du partage) ; les
  24 fichiers et les 5 e2e nommés (attentes et montage seulement, aucun autre changement) ; essais nouveaux
  `tests/integration/equipe-droits-s3a-*` ; cette fiche, sous « #### Journal de S3a-1b, relance 1 » seulement. **Jamais** :
  `profiles.ts`, `catalog.ts`, `sharing.ts` du noyau, `delegation.ts`, une migration (sauf correction de `access.0005` dite et
  empreintes refaites), un contrat, le registre, `src/renderer/**`, `.github/`. *(Orchestrateur, moment A, D-276.)*
- **Rejeu** : les 24 fichiers ; `tests/integration/equipe-droits-` ; `tests/unit/access.test.ts`, `tests/unit/equipe-droits-` ;
  `tests/unit/migrations-frozen.test.ts` ; un vitest à la fois. `npx vitest run tests/integration` en entier **une première fois
  juste après la fusion, avant le point 1** (S3a-1b ne l'a jamais rejoué en entier) : tout rouge hors des 24 fichiers est rejoué
  seul, puis comparé à `claude/orch-sauvegarde` ; s'il vient de la bascule : arrêt et demande, avant toute reprise. À la fin :
  `npx vitest run tests/unit` puis `npx vitest run tests/integration`, une fois chacun, l'un après l'autre, avec le nombre réel
  de rouges ; les 5 e2e ; `npm run typecheck` ;
  `npm run lint:boundaries` ; contrôle des chevauchements au début et à la fin. **Rapport** : UC, fichiers, chaque correction et
  son essai, chaque fichier repris (forme, avant, après), commandes et sorties réelles, mutations (R1 retiré : un essai rougit ;
  R4 et R5 retirés : un essai rougit chacun), limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-276.)*

#### S3a-1b, relance 2 — réponses de la coordination à la relance 1 (moment B) et suite *(Orchestrateur, moment B, D-276.)*

- Relecture indépendante du moment B (niveau 3, Fable 5.2) : « prête avec corrections » ; cinq reprises (mesure de l'avance par
  les droits lus comme l'écran, paires de gestes, quatorze fichiers du montage, chiffres de l'espace, fusion). *(Orchestrateur, moment B, D-276.)*

La relance 1 (`e20a08c77`) a fait R1, R4, R5 et R2, puis s'est arrêtée comme demandé : la passe complète de l'intégration montre
**quatre fichiers rouges hors de la liste**, venus de la bascule (`t11-boutons-forge`, `t11-repetition-forge`, `t12-regles-forge` :
le second compte, en Modification, ne met plus de côté un bouton, une carte qui se répète, une règle ; `t11-echeance-forge` :
l'avance d'une échéance répétée faite par ce compte ne finit plus `done`). Le partage en Modification de Nina est dans le montage
commun `tests/integration/t11-montage.ts` l. 130, importé par quatorze fichiers. Réponses : *(Orchestrateur, moment B, D-276.)*
1. **Demande 1, accordée** : forme (a) dans le montage commun `tests/integration/t11-montage.ts`, juste après la l. 130 (même ligne
   `access.assign` de `systeme-suppression` sur le projet que dans la consigne de la relance 1), avec une option du montage pour
   ne **pas** la poser ; pour chaque paire de gestes perdus (`automation.archiveButton` et `automation.restoreButton` ;
   `automation.archiveRepeat` et `automation.restoreRepeat` ; `rule.archive` et `rule.restore`), **un** essai (b) à part, en fin du
   fichier « forge » qui la porte, monté sans la Suppression (`boards(w, { suppression: false })`) : Nina se voit refuser la mise
   de côté (`FORBIDDEN`, rien d'écrit), puis, l'objet mis de côté par Camille et reçu, le retour (`FORBIDDEN`, rien d'écrit). Les
   dix autres fichiers qui importent le montage ne sont pas modifiés ; ils sont rejoués (relecture de la coordination : les
   quatorze verts avec la ligne, 111 essais). `bao18-repetition-deux-postes` n'appelle pas `boards()` : la ligne ne l'atteint pas.
   À nommer au journal comme vert pour une mauvaise raison avant la ligne : `t11-echeance-deux-postes` l. 82, où l'avance de Nina
   se voyait refuser `board.archiveCards`, refus avalé par `runDueRepeat` ; la ligne du montage lui rend son objet, à vérifier par
   le rejeu. Mettre à jour l'en-tête du montage (l. 2 : « Nina, écriture et suppression sur le projet, sauf option »). Annonce P-6
   aux chantiers T11, T12, CAL (`cal-cadence-serveur`, `cal-l-integration`) et BAO-16 (`bao-16-nettoyage-b`).
2. **`t11-echeance-forge`, mesurer d'abord** : un essai à part, en fin de fichier, monté sans la Suppression (option du montage),
   avec **deux mesures**, attentes **qui passent**, décrivant l'état réel. (i) **Comme l'écran** : les droits de Nina sont lus par
   `w.n.call('access.myPermissions', { projectId })` et calculés comme `readDueRights`
   (`src/renderer/features/projects/views/use-due-repeat.ts` l. 37-56 : `archive` = décision `always` ou `granted` de
   `board.archiveCards`, `create` = `items.create` et `board.placeCard`, `press` = `automation.beginRun`, `automation.finishRun` et
   `automation.markUndone`), puis passés à `runDueRepeat(callOf(w.n), …)`. Relecture de la coordination : `board.archiveCards` est
   `denied`, l'avance est refusée **avant toute écriture** (`automation-due.ts` l. 120, phrase `DUE_NO_RIGHT`), `started: false`,
   aucune ligne dans `automation_runs` ni `automation_due_occurrences`, aucune carte créée, la série reste sur la carte cochée.
   (ii) **Droits forcés à vrai** (ce que font les essais existants, et ce qui arriverait si le droit changeait entre la lecture et
   l'appel) : relecture de la coordination : `started: true`, `status: 'partial'`, carte suivante créée, deux cartes de même titre
   visibles, série passée sur la nouvelle carte, un échec d'étape `archive`. Si une mesure diffère de cette relecture, le dire.
   Inscrire les deux résultats en tête du journal sous « Effet sur le produit », avec fichier et ligne, en ces termes pour le
   propriétaire : un compte en Modification seule ne fait plus avancer une échéance qui se répète (la carte reste cochée
   « Terminé », l'écran dit pourquoi) et n'annule plus une avance. L'essai existant prend la forme (a). **Ne rien corriger** dans
   `src/` pour ce cas : la coordination tranchera (question posée au propriétaire). *(Orchestrateur, moment B, D-276.)*
3. **Demande 2** : la consigne de la relance 1 (point 3, 24 fichiers et 5 e2e) tient telle quelle, avec les quatre fichiers et le
   montage ci-dessus en plus. **Demande 3** : lecture juste (points 1 et 2 faits avant l'arrêt). **Demande 4** : notée, à dire au
   propriétaire après la mesure du point 2 ci-dessus. **Demande 5, accordée** : remesurer dans
   `tests/unit/equipe-droits-s3a-ecart.test.ts` l'écart de « Partage : Modification » et de « Partage : Lecture » **attribuées sur
   tout l'espace** (liste exacte des méthodes perdues, attendue : les 53 plus onze, et les 8), et inscrire la mesure au journal de
   la relance 2 (le tableau de S3a-1b n'est pas à la session : la ligne qui le complète ou le corrige s'écrit sous « #### Journal
   de S3a-1b, relance 2 »). Relecture de la coordination, à confirmer par l'essai : 64 pour la Modification (les 53 plus les onze
   nommés par la relance 1), 8 pour la Lecture (les mêmes que sur un projet), aucun gain. *(Orchestrateur, moment B, D-276.)*
4. **Fusion** : au début, `git fetch origin claude/orch-sauvegarde` puis fusionner `FETCH_HEAD` (qui contient cette réponse et
   S2c-2c, intégrée par `f66c1bfdf` ; tête au moins `356f4ad36`, à dire au journal ; relecture de la coordination : fusion sans
   conflit, `equipe-droits-s3a-ecart` vert, `equipe-droits-g1a-sens-inchange` rouge à la même l. 281, chiffres 8, 53 et 64
   inchangés) ; rejouer aussitôt `tests/unit/equipe-droits-s3a-ecart.test.ts` et
   `tests/integration/equipe-droits-g1a-sens-inchange.test.ts` et dire au journal si un chiffre du tableau bouge ; ne plus
   refusionner ensuite. Un rouge hors des fichiers nommés est d'abord rejoué seul, puis comparé à `claude/orch-sauvegarde` à la
   tête fusionnée, comme à la relance 1, pour dire s'il vient de la fusion ou de la bascule. Journal sous « #### Journal de S3a-1b, relance 2 ». Le seuil reste celui de la relance 1 : un rouge hors
   des fichiers nommés (24, plus les quatre et le montage, plus les 5 e2e) n'est pas repris, il est nommé, et la session s'arrête
   sur une demande. Passage CH-297, étendu (registre). *(Orchestrateur, moment B, D-276.)*

### 2026-12-04 — S3a-1b, relance 2 : moment C (coordination) et ligne des droits

Relecture indépendante du moment C (niveau 3, Fable 5.2) : **« conforme avec réserves »**, aucun bloquant. Vérifié : montage T11/T12
et trois essais de refus « forge » ; mesure de l'avance d'une échéance (refus entier `DUE_NO_RIGHT`, rien d'écrit) ; reprise des
fichiers rouges sans attente affaiblie hors du journal ; aucun droit élargi en silence (`equipe-droits-s3a-ecart` « jamais plus »,
vert aussi sur la tête fusionnée avec `main`) ; fusion à blanc avec `origin/main` (`c08da9a7e`) sans conflit ; sur la tête fusionnée,
typecheck 0, frontières conformes, 36 fichiers d'unité (579 verts) et 112 d'intégration (935 verts) ; sur la tête, 113 fichiers,
1 160 verts, 0 rouge ; trois mutations de `access/service.ts` tuées. *(Orchestrateur, moment C, D-281.)*

- **Réponses aux six demandes de la session** (au plus prudent, D-267) : (1) avance d'une échéance répétée par un compte en
  Modification seule : refus entier gardé (état mesuré), **question au propriétaire** ; rien dans `src/` avant sa réponse ;
  (2) droit changé entre lecture et appel (deux cartes de même titre, ligne `partial`) : point ouvert de T11, sans correction ici,
  aucun droit gagné ; (3) `equipe-droits-g1a-sens-inchange` : lecture « perdue = cible qu'un appel réel produit » confirmée ; les 56
  autres motifs de `access.effective` à regarder à l'écran en S4/S5 (limite, pas acquis) ; (4) `a5-projet-corbeille-deux-postes`
  l. 220 : non touché, annonce P-6 au chantier A5 (le `.catch` avale un `CONFLICT` voulu et, depuis que Nina est propriétaire, un
  `FORBIDDEN`) ; (5) `partage-projet-deux-postes` l. 136 : confirmé ; (6) `equipe-droits-2-portefeuille-marque` l. 125 : **même cause
  que `bao8-ressources`** (un identifiant contient « 9000 ») ; corrigé par la coordination sur la ligne publiable (identifiants
  retirés avant la recherche, montants cherchés tels quels). *(Orchestrateur, moment C, D-281.)*
- **R-A, confiée à S3a-2a** (qui tient `shareProject`) : le refus d'un niveau inconnu (`custom`, `profile`) passe avant
  `assertSharingCaller` (`access/service.ts` vers l. 5631) : un compte qui ne peut pas partager reçoit `VALIDATION` sans refus inscrit
  au Journal (aucun droit élargi). Correction : contrôle du niveau après `assertSharingCaller`, avec un essai.
- **Ligne des droits (décision de la coordination, organisation)** : S3a-1b change des droits (migration `access.0005`, R1). Pour que
  la ligne publiable (`claude/orch-sauvegarde`, puis la branche officielle) reste libre de publier d'autres travaux (correctif de
  sécurité SD-CONTENUS-EMPREINTE, étude D-278), les tranches qui changent des droits **ne sont pas fusionnées dans
  `claude/orch-sauvegarde` avant S3b** : elles s'enchaînent sur leurs propres branches (S3a-2a part de `claude/equipe-droits-s3a-1b`
  fusionnée avec `claude/orch-sauvegarde`, et ainsi de suite) ; la chaîne entière entre dans `claude/orch-sauvegarde` avec S3b, après
  une vérification complète. S3a-1b est relue et acceptée ; elle n'est pas encore « intégrée ». *(Orchestrateur, moment C, D-281.)*
- **Précision sur S3a-1a** : publiée sur la branche officielle avec la onzième série (`c08da9a7e`) : calcul pur, aucun appelant du
  produit ne remplit `profileGrants` (vérifié au moment C du 2026-12-02 : 0 écart sur 96 000 comparaisons) ; la règle « pas sur la
  branche officielle avant S3b » vaut pour les tranches qui changent des droits. *(Orchestrateur, D-281.)*

#### Journal de S3a-1b, relance 2

*(Session S3a-1b, relance 2, 2026-12-03 ; branche `claude/equipe-droits-s3a-1b` ; UC-08, UC-36 ; passage CH-297 étendu.)*

**État : reprise faite ; ARRÊT SUR UNE DEMANDE pour un rouge hors des fichiers nommés, dû au hasard d'un essai (demande 6).**
Les quatre fichiers « forge » de T11 et T12, les 24 fichiers de la liste et les 5 e2e sont verts. Aucun changement dans `src/`. La branche attend le moment C ; rien n'est intégré.

**Effet sur le produit (pour le propriétaire) — résultat vérifié.** Depuis la bascule, **un compte en Modification seule ne
fait plus avancer une échéance qui se répète** : quand il coche « Terminé », la carte reste cochée, aucune carte suivante n'est
créée, et l'écran dit pourquoi (« Votre compte ne peut pas ranger l’occurrence terminée et créer la carte suivante : l’échéance
n’avance pas, la carte reste cochée « Terminé ». »). **Il n'annule plus une avance non plus** (il ne peut ni ranger ni faire
revenir une carte). Mesuré par `tests/integration/t11-echeance-forge.test.ts` l. 111 (essai à part, Nina sans la Suppression) :

- **(i) Droits lus comme l'écran** (`access.myPermissions`, même calcul que `readDueRights`,
  `src/renderer/features/projects/views/use-due-repeat.ts` l. 37-56) : `board.archiveCards` et `board.restoreCards` sont
  `denied` ; tous les autres droits de l'avance sont tenus. L'avance est refusée **avant toute écriture**
  (`automation-due.ts` l. 120, phrase `DUE_NO_RIGHT`) : `started: false`, aucune opération écrite sur le poste, aucune ligne
  dans `automation_runs` ni `automation_due_occurrences` sur les trois postes, aucune carte créée, la série reste sur la carte
  cochée. **Conforme à la relecture de la coordination.**
- **(ii) Droits forcés à vrai** (ce que font les essais existants ; ce qui arriverait si le droit changeait entre la lecture
  et l'appel) : `started: true`, `status: 'partial'`, carte suivante créée, **deux cartes de même titre visibles** sur les trois
  postes, série passée sur la nouvelle carte, un seul échec, à l'étape `archive`. **Conforme à la relecture.**
- Rien n'est corrigé dans `src/` : **décision ouverte**, à la coordination et au propriétaire (demande 1).
- Autres pertes de la Modification vues par cette relance, déjà décidées : elle ne met plus de côté ni ne fait revenir un
  bouton, une carte qui se répète, une règle automatique ; elle ne sort plus un projet des archives (l'écran le dit :
  « Vous n’avez pas le droit de sortir le projet des archives. », bouton absent — e2e `fin-b1-archivage`).

**Résultat vérifié — fusion.** Partie de `e20a08c77` (la copie locale était à `ba5f49055`, avancée d'abord à la tête
distante) ; `git fetch origin claude/orch-sauvegarde` puis `git merge --no-edit FETCH_HEAD` (**`b4e79afa7`**, tête attendue,
qui contient `356f4ad36` et `f66c1bfdf`) : fusion sans conflit, commit `6dcab528d`. **Aucune autre fusion ensuite.** Rejeu
aussitôt de `tests/unit/equipe-droits-s3a-ecart.test.ts` (5 verts) et de
`tests/integration/equipe-droits-g1a-sens-inchange.test.ts` (rouge à la même l. 281) : **aucun chiffre du tableau ne bouge**
(8, 53, 64).

**Résultat vérifié — contrôle des chevauchements, au début** (après `git fetch --all --prune`) : `node
scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` → « aucun chevauchement trouvé ».

**Résultat vérifié — point 2 (mesure), commit `b58b46843`.** Fait **avant** la ligne du montage : l'option du montage existait
sans effet, l'essai de mesure a passé au premier lancement, puis la ligne a été posée. Résultats ci-dessus.

**Résultat vérifié — point 1 (montage T11/T12), commit `f8cdb7086`.**

- `tests/integration/t11-montage.ts` : en-tête l. 2 (« Nina, écriture et suppression sur le projet, sauf option ») ;
  `boards(w, options)` l. 131 ; l. 135, après le partage en écriture : `access.assign` de `systeme-suppression` sur le projet,
  sauf `{ suppression: false }`.
- Trois essais de refus à part, montés sans la Suppression, en fin de fichier : `t11-boutons-forge` l. 96
  (`automation.archiveButton`, `automation.restoreButton`), `t11-repetition-forge` l. 102 (`automation.archiveRepeat`,
  `automation.restoreRepeat`), `t12-regles-forge` l. 134 (`rule.archive`, `rule.restore`). Chacun : la mise de côté par Nina est
  refusée `FORBIDDEN`, aucune opération écrite sur son poste, table identique sur les trois postes ; l'objet mis de côté par
  Camille et reçu, le retour est refusé de même ; Nina enregistre toujours (un autre bouton, la cadence, une autre règle).
- Les quatre essais existants des fichiers « forge » : forme (a) par le montage, aucune attente changée ; verts.
- Rejeu des **quatorze** fichiers qui importent le montage : 14 fichiers, **115 essais verts** (les 111 de la relecture de la
  coordination, plus les quatre nouveaux). Les dix autres fichiers ne sont pas modifiés.
- `t11-echeance-deux-postes` l. 82 (vert pour une mauvaise raison avant la ligne : l'avance de Nina se voyait refuser
  `board.archiveCards`, refus avalé par `runDueRepeat`) : vert après la ligne. **[H]** Je n'ai pas ajouté d'attente qui
  prouve que l'occurrence y est maintenant archivée ; je m'appuie sur le rejeu, comme demandé.

**Résultat vérifié — demande 5, commit `81319f9e7`.** `tests/unit/equipe-droits-s3a-ecart.test.ts` l. 96 (essai nouveau,
6 verts dans le fichier), rôles attribués **sur tout l'espace** :

| Rôle système | Perdu (mesuré) | Gagné |
|---|---|---|
| « Partage : Modification » sur tout l'espace | **64** : les 53 de la portée projet, plus `documents.discardTemplateDraft`, `documents.setFolder`, `extensions.create`, `extensions.run`, `extensions.stop`, `methods.archiveDraft`, `methods.deleteDraft`, `methods.restoreDraft`, `portfolio.archiveCriterion`, `providers.test`, `resources.setRate` | rien |
| « Partage : Lecture » sur tout l'espace | **8** : les mêmes que sur un projet | rien |

La ligne du journal de la relance 1 (« non remesurés ») est donc confirmée par un essai.

**Résultat vérifié — point 3 de la relance 1 : les 24 fichiers et les 5 e2e.** Avant : 57 essais rouges dans 24 fichiers.
Après : les 24 fichiers verts. Lignes d'aujourd'hui.

*Forme (a), plus un essai de refus à part (commit `6f6fcea2d`).* Avant : le second compte, en Modification, faisait le geste.
Après : il reçoit aussi « Partage : Suppression » (`access.assign` après chaque partage en écriture), aucune attente
existante changée ; et un essai nouveau, en fin de fichier, monté sans la Suppression (option du montage, ou montage propre) :
le même geste → `FORBIDDEN`, aucune opération écrite, lignes identiques sur les trois postes.

| Fichier (`tests/integration/`) | Ligne(s) de la Suppression | Essai de refus (ligne, geste) | Rouges avant |
|---|---|---|---|
| `a5-projet-corbeille-deux-postes` | l. 121 : Nina devient **propriétaire** d'Alpha (`access.transferProjectOwner`, `formerAccess: 'none'`), à la place du partage en écriture | l. 379 : Nina en Modification + Suppression sur un projet → `projects.delete` et `projects.close` refusés ; elle y supprime toujours une carte | 4 |
| `a5b-fiche-supprimee-deux-postes` | l. 121 (montage, quand `level === 'write'`), l. 194 (après le partage en écriture de l'essai « Observateur ») | l. 282 : `items.delete`, `items.restore` | 10 |
| `bao12-raci-deux-postes` | l. 82, 132, 150 | l. 200 : `links.delete` (retirer une lettre) | 3 |
| `bao2-replication` | l. 140, 170, 193 | l. 235 : `items.delete` | 1 |
| `bao22-deux-postes` | l. 93 | l. 219 : `analysis.archive` | 2 |
| `d1b-colonnes-deux-postes` | l. 141, 297, 409 | l. 429 : `board.removeColumn` (rejeu d'un poste ancien) | 1 |
| `d260-rejeu-juge-realignement` | l. 49, 52 | l. 366 : `analysis.archive`, `survey.remove` | 2 |
| `d2a-etiquettes-deux-postes` | l. 123 | l. 393 : `label.remove` | 2 |
| `gantt-liens-rejeu` | l. 96 | l. 217 : `links.delete` | 5 |
| `klibre-deux-postes` | l. 185, 331, 409, 464, 557, 616, 639 | l. 661 : `board.removeColumn` | 2 |
| `sondages-deux-postes` | l. 39 | l. 1019 : `survey.remove` | 3 |
| `t4-colonnes-deux-postes` | l. 135 | l. 283 : `board.archiveColumn`, `board.restoreColumn`, `board.removeColumn` | 4 |
| `t4-deux-postes` | l. 123 | l. 339 : `board.archiveCards`, `board.restoreCards` | 4 |
| `t4-toutes-deux-postes` | l. 139 | l. 262 : `board.archiveColumnCards` (« tout déplacer » passe toujours) | 2 |
| `t5-modeles-deux-postes` | l. 22 | l. 177 : `board.archiveTemplate`, `board.restoreTemplate` | 3 |

- `a5-projet-corbeille-deux-postes` : **aucune autre attente du fichier n'a changé** (17 essais verts avec le seul transfert).
  L'essai de refus est placé à la fin du premier `describe` (l. 379), pas en toute fin de fichier : les aides du montage
  (`world`, `settle`, `same`) sont locales à ce bloc.
- `a5b`, l. 194-200 : le retour en Lecture retire bien la Suppression (R1), prouvé par l'attente existante « refused » — avec
  R1 retiré du service (mutation, source remise), cet essai rougit.
- Dans chaque fichier, la Suppression est posée après **chaque** partage en écriture du second compte (pas seulement dans les
  essais rouges), pour une forme unique. Aucun essai vert n'a rougi.

*Forme (a) seule.* `sondages-reunion` (commit `6f6fcea2d`) : l. 209, 211, 253 ; 1 rouge avant. `bao21-visa-deux-postes`
(commit `9a0424700`) : l. 239, la Suppression donnée à Lucie juste avant le bloc « Circuit clos », suivie de `w.settle()` ;
l'attente `IMMUTABLE` (l. 248-249) tient ; 1 rouge avant. L'essai (b) facultatif n'est **pas** écrit.

*Forme (b) (commit `afc91e3a8`).*

| Fichier | Avant | Après |
|---|---|---|
| `sondages-droits` l. 89 | l'Éditrice (Modification) retire une réponse et un sondage (`ok`) | titre « crée, ouvre, saisit, lit, clôt ; ne retire ni une réponse ni un sondage (S3a-1b) ; avec « Partage : Suppression », les retire » : `survey.removeResponse` et `survey.remove` → `FORBIDDEN`, tables des sondages inchangées ; le même compte, la Suppression reçue, les retire |
| `a5-projet-corbeille-api` l. 424 | « partage « Modification » sur ce projet : peut supprimer ; « Lecture » : non » | « supprimer le projet est un geste sur le projet entier » : Lecture, Modification, Modification + Suppression → `FORBIDDEN`, projet inchangé ; un compte **propriétaire** (reçu par `access.transferProjectOwner`) le supprime et le restaure |
| `equipe-droits-1c-n1` (intégration) l. 143 | Carla (Lecture puis Modification) lit `providers.runs` | Carla est refusée aux deux niveaux ; le propriétaire (Marc) le lit ; titre complété |

*Forme (c) (commit `cdcd8827f`).*

- `equipe-droits-g1a-sens-inchange` : `SNAPSHOT` (l'instantané d'avant) est gardé tel quel ; `CHANGED` (l. 202) fige
  l'instantané **nouveau** de Paul, Tom et Nadia (motif d'avant, motif d'aujourd'hui, méthodes). L'essai prouve : (1) l'état
  réel = l'instantané d'avant où seuls ces segments sont remplacés ; (2) Marc, Sophie, Carla et Lina : identiques, méthode par
  méthode ; (3) pour Paul, Tom et Nadia, **chaque case est au plus celle d'avant** ; (4) les méthodes **perdues** sont
  exactement celles du tableau : 53 pour Paul, 8 pour Tom, 8 pour Nadia.
  **Écart à lire au moment C** : pour Paul, **109** méthodes ont un motif changé, pas 53. Les 56 autres ne sont pas des
  pertes qu'un appel réel peut voir : 29 méthodes d'espace (modèles de documents, brouillons de méthode, paquets,
  portefeuille, extensions…) que le témoin jugeait « accordées » sur Alpha alors qu'une méthode d'espace ne vise jamais un
  projet ; 6 méthodes permises à tout compte (`boardmodel.*`, `projects.create`, `workspace.allowMount`,
  `workspace.forgetMount`), gardées sur l'espace ; 21 méthodes resserrées sur le type de leur objet (6 sur « document », 15
  sur « réunion »), que le témoin jugeait aussi sur les autres types. « Perdue » suit donc la règle de l'« écart exact » de
  `equipe-droits-s3a-ecart` (cibles qu'un appel réel produit). `access.effective` change aussi pour ces 56 méthodes (aperçu
  des droits : « accordée » sur Alpha avant, refusée ou partielle après) — **[H]** je n'ai pas regardé ce que l'écran en montre.
- `access.test.ts` l. 80-81 (les anciennes l. 79-80) : `'systeme-suppression'` ajouté, `toHaveLength(5)` (avant : trois rôles système, 4 rôles).
- `partage-projet.test.ts` l. 207 : « Partage : Suppression » ajouté à la liste des noms.
- `partage-projet-deux-postes.test.ts` l. 136 : l'attente porte sur les révisions des rôles système, `[1, 1, 1]` devient
  `[1, 1, 1, 1]` (pas une liste de noms, contrairement à la consigne).

*e2e (commit `7b41080cd`), après `node scripts/build.mjs`, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`.*
Avant reprise : 6 verts, 1 rouge (`fin-b1-archivage.spec.ts` l. 102, le bouton « Sortir des archives » absent pour Zoé).
Forme (b), l. 141-157 : Zoé (Modification) lit la note « Vous n’avez pas le droit de sortir le projet des archives. », le
bouton est absent, l'appel `projects.unarchive` est refusé ; puis `access.selectAccount` vers `owner.currentAccount.id`,
`retrouver()`, clic « Sortir des archives », état « Clôturé ». Titre ajusté. Après : **7 verts** (`fin-b1-archivage` 2,
`fin-b1-roles` 2, `fin-b2-comptes` 1, `bao21-mentions` 1, `bao21-visa` 1) ; les quatre autres fichiers tiennent sans reprise.
Précision : dans cet e2e, le compte qui sort le projet des archives est l'administrateur qui a activé l'équipe (le projet a
été créé avant) ; le titre dit « l'administrateur ».

**Gestes de suppression du second compte avalés, dans les fichiers repris** (`grep "\.catch("` sur les 28 fichiers) :
`a5-projet-corbeille-deux-postes` l. 220, `projects.restore` par Nina suivi de `.catch(() => undefined)`. Nina étant
maintenant propriétaire, ce n'est plus un `FORBIDDEN` qui peut y être avalé ; **non mesuré** : je n'ai pas regardé si l'appel
échoue encore, ni pourquoi. Les autres `.catch(` sont des gestes de l'administrateur ou un déplacement (`moveAll`), hors sujet.

**Annonces P-6** (fichiers d'autres chantiers repris : attentes et montage seulement, aucun code).

- **T11** (boutons, échéance, répétition) et **T12** (règles) : montage commun `t11-montage.ts` (Nina reçoit aussi la
  Suppression, sauf option) ; essais ajoutés dans `t11-boutons-forge`, `t11-echeance-forge` (mesure), `t11-repetition-forge`,
  `t12-regles-forge`. Les fichiers `t11-*-deux-postes`, `t12-*-deux-postes` passent par le montage, non modifiés.
- **CAL** (`cal-cadence-serveur`, `cal-l-integration`) et **BAO-16** (`bao-16-nettoyage-b`) : non modifiés ; leur montage
  donne maintenant la Suppression à Nina ; verts.
- **Corbeille A5** : `a5-projet-corbeille-deux-postes`, `a5b-fiche-supprimee-deux-postes`, `a5-projet-corbeille-api`.
- **Tableau T4, T5, D1b, D2a, K-LIBRE** : `t4-deux-postes`, `t4-colonnes-deux-postes`, `t4-toutes-deux-postes`,
  `t5-modeles-deux-postes`, `d1b-colonnes-deux-postes`, `d2a-etiquettes-deux-postes`, `klibre-deux-postes`.
- **Liens BAO-12 et GANTT-LIENS** : `bao12-raci-deux-postes`, `gantt-liens-rejeu`.
- **Sondages BAO-25** : `sondages-deux-postes`, `sondages-droits`, `sondages-reunion` ; et `d260-rejeu-juge-realignement`
  (D-260, analyses et sondages).
- **Visa BAO-21** : `bao21-visa-deux-postes`. **Analyses BAO-22** : `bao22-deux-postes`. **Sous-tâches BAO-2** :
  `bao2-replication`.
- **FIN-B1** : `tests/e2e/fin-b1-archivage.spec.ts`.
- **Partage** : `access.test.ts`, `partage-projet.test.ts`, `partage-projet-deux-postes.test.ts` (intégration).
- Je n'ai touché ni `cardfiles/service.ts`, ni `meetings/service.ts`, ni `sync/**`, ni `tests/integration/sd-*`
  (session SD-CONTENUS-EMPREINTE).

**Mutations** (une à la fois, remise en état après chacune).

| Mutation | Rouges |
|---|---|
| Montage T11 : l'option `suppression: false` ignorée | 4 (la mesure et les trois refus) |
| Onze montages des fichiers « deux postes » : la même option ignorée | 11 (un essai de refus par fichier) |
| R1 retiré de `setProjectLevel` (source, remise aussitôt) | 1 (`a5b`, « Observateur ») |

Non mutés : les essais de refus à montage propre (`bao12`, `bao2`, `a5`, `a5b`), les trois reprises en forme (b), `CHANGED`.

**Résultat vérifié — commandes et sorties.**

- `npm run typecheck` : aucune erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `node scripts/build.mjs` : « Build terminé ». Les 5 e2e, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` :
  « 7 passed (42.2s) » (avant reprise : « 1 failed, 6 passed »).
- `npx vitest run tests/unit` (une fois, à la fin) : 1 177 fichiers (1 175 verts, 2 sautés), 15 261 essais : 15 212 verts,
  49 sautés, **0 rouge**.
- `npx vitest run tests/integration` (une fois, à la fin, 2 002 s) : 1 004 fichiers (1 000 verts, 3 sautés, **1 rouge**),
  9 827 essais : 9 744 verts, 80 sautés, 2 échecs attendus, **1 rouge**. Les 28 fichiers rouges de la relance 1 sont verts.
- **Le rouge, hors des fichiers nommés : non repris.** `tests/integration/equipe-droits-2-portefeuille-marque.test.ts`
  l. 125 (« Licences », non lue, dans quatre états). Cause lue dans la sortie : l'essai interdit, dans la réponse entière,
  le motif `/…|6[\s]?500|9[\s]?000/` (deux montants) ; à ce lancement l'identifiant **tiré au hasard** du projet était
  `01a23b50-e386-7c22-ae1d-492576f90001`, qui contient « 9000 ». Aucun montant ni « Licences » dans la réponse. Rejoué seul
  quatre fois : 5 essais verts à chaque fois. Ni ce fichier ni le code qu'il essaie ne sont touchés par cette relance.
  **Hasard de l'essai, pas un effet de la bascule ni de la fusion** ; je ne l'ai pas comparé à `claude/orch-sauvegarde`
  (la cause est dans la sortie, et un rejeu là-bas serait vert presque à coup sûr). Demande 6.
- Contrôle des chevauchements à la fin (après `git fetch --all --prune`) : `node scripts/controle/check-overlaps.mjs
  --statique --chantier EQUIPE-DROITS` → « aucun chevauchement trouvé ». Le contrôle sans `--statique` n'est pas fait
  (il ne rendait rien en cinq minutes à la relance 1) : il reste au moment C.

**Limites.**

- Les essais repris en forme (a) ne prouvent plus rien d'un compte en Modification seule sur deux postes, hors du refus à
  l'origine : chaque essai de refus dit `FORBIDDEN` et « rien d'écrit » sur le poste qui appelle ; **aucun** n'essaie une
  opération de suppression **forgée** par un compte en Modification et reçue par le point (ce cas reste à S3b).
- `bao21-visa-deux-postes` : pas d'essai de refus à part (facultatif, non écrit).
- La mesure de l'avance d'une échéance est faite par le calcul de l'écran rejoué dans un essai, **pas à l'écran** : aucun e2e
  ne montre la phrase à une personne en Modification.
- Un seul lancement des e2e après reprise ; pas de rejeu répété.
- Les limites de la relance 1 tiennent (liste des accès qui dit « Modification » pour un compte qui supprime aussi, jusqu'à S3a-2a).

**Demandes au coordinateur.**

1. **Avance d'une échéance répétée par un compte en Modification seule** : refusée en entier aujourd'hui (mesure (i)).
   Est-ce le comportement voulu, ou faut-il que l'avance reste possible (par exemple sans ranger l'occurrence) ? Question
   pour le propriétaire ; rien n'est changé dans `src/`.
2. **Mesure (ii)** : si le droit change entre la lecture et l'appel, l'avance laisse deux cartes de même titre et une ligne
   `partial`. À traiter ou à accepter ?
3. **`equipe-droits-g1a-sens-inchange`** : confirmer la lecture « méthodes perdues = cibles qu'un appel réel produit » (53),
   alors que 109 motifs changent pour Paul ; et dire si l'aperçu des droits (`access.effective`) doit être regardé à l'écran
   pour les 56 autres.
4. `a5-projet-corbeille-deux-postes` l. 220 : le `.catch(() => undefined)` est-il à retirer par le chantier A5 ?
5. `partage-projet-deux-postes` l. 136 : l'attente changée est celle des révisions, pas une liste de noms ; à confirmer.
6. **Arrêt sur ce point (seuil de la consigne)** : `equipe-droits-2-portefeuille-marque` l. 125 rougit par hasard quand un
   identifiant tiré contient « 9000 » ou « 6500 » (une fois sur la passe complète, vert quatre fois seul). Qui le reprend
   (étape 2 d'EQUIPE-DROITS) ? **Proposition** : chercher les montants dans les champs de la réponse, pas dans tout le texte.
   Je ne l'ai pas touché.

#### Journal de S3a-1b, relance 1

*(Session S3a-1b, relance 1, 2026-12-02 ; branche `claude/equipe-droits-s3a-1b` ; UC-08, UC-36 ; passage CH-297 étendu.)*

**État : ARRÊT SUR UNE DEMANDE, avant la reprise des 24 fichiers (point 3 non commencé).** La passe complète de l'intégration,
faite juste après la fusion et avant le point 1, montre **quatre fichiers rouges hors de la liste des 24**, et ils viennent de
la bascule. La consigne dit alors « arrêt et demande, avant toute reprise ». Les corrections R1, R4, R5 (point 1) et R2 (point 2)
sont faites, prouvées et poussées ; **aucun des 24 fichiers ni des 5 e2e n'est repris. La branche ne s'intègre toujours pas.**

**Résultat vérifié — fusion.** Partie de `ba5f49055` ; `git fetch origin claude/orch-sauvegarde` puis `git merge --no-edit
FETCH_HEAD` (`9f0fb7a78`, tête attendue) : fusion sans conflit, commit `f4c684e18`. Aucune autre fusion ensuite.

**Résultat vérifié — contrôle des chevauchements, au début** (après `git fetch --all --prune`) : `node
scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` → « aucun chevauchement trouvé ».

**Résultat vérifié — passe complète de l'intégration, avant le point 1** (`npx vitest run tests/integration`, sur `f4c684e18`) :
1 001 fichiers, 9 777 essais : 9 636 verts, 80 sautés, **61 rouges dans 28 fichiers**. Les 24 de la liste de S3a-1b (57 essais,
les mêmes) et **quatre de plus (4 essais)** :

| Fichier (hors liste) | Ligne | Cause lue dans la sortie |
|---|---|---|
| `tests/integration/t11-boutons-forge.test.ts` | 27 | Nina (Modification) : `automation.archiveButton` refusé, « Mettre un bouton de côté » |
| `tests/integration/t11-repetition-forge.test.ts` | 34 | Nina : `automation.archiveRepeat` refusé, « Mettre une carte qui se répète de côté » |
| `tests/integration/t12-regles-forge.test.ts` | 73 | Nina : `rule.archive` refusé, « Mettre une règle automatique de côté » |
| `tests/integration/t11-echeance-forge.test.ts` | 40 | l'avance d'une échéance répétée faite par Nina ne finit pas `done` |

- Rejoués seuls sur cette branche (un seul vitest, les quatre fichiers) : 4 fichiers rouges, 4 essais rouges, 1 vert, aux mêmes
  lignes. Rejoués sur `claude/orch-sauvegarde` (`9f0fb7a78`, arbre temporaire retiré ensuite) : **4 fichiers verts, 5 essais
  verts**. Ils viennent donc de la bascule (perte décidée : une Modification n'archive ni ne restaure plus).
- Pourquoi ils manquaient à la liste de S3a-1b : ces fichiers ne citent ni `shareProject` ni `level: 'write'` ; le partage en
  Modification de Nina est dans le montage commun `tests/integration/t11-montage.ts` l. 130, que 14 fichiers importent (les dix
  autres sont verts). Le `grep` de S3a-1b ne voyait que les fichiers d'essais.
- **[H]** `t11-echeance-forge` l. 40 : cause supposée, non isolée — l'avance archive la carte précédente par
  `board.archiveCards` (`src/renderer/features/projects/views/automation-due.ts` l. 179), que la Modification n'a plus.
- Ces quatre fichiers et le montage ne sont pas au registre de cette relance (CH-297) : **non repris, non touchés** (demande 1).

**Résultat vérifié — point 1, commit `1c66b798e`** (`src/backend/modules/access/service.ts`, `src/backend/modules/access/sharing.ts`).

- **R1 (a)** `setProjectLevel` retire aussi l'attribution « Partage : Suppression » du compte sur le projet (filtre de la
  consigne, Propriétaire exclu). `shareProject` ne sort plus tôt quand le niveau demandé est déjà tenu **et** qu'il reste une
  Suppression à retirer. `transferProjectOwner` : l'ancien propriétaire perd sa Suppression sur ce projet, quel que soit
  `formerAccess` ; le nouveau propriétaire qui la tenait ne garde que « Propriétaire » (suite de `setProjectLevel`).
- **R1, liste du partage** : `sharesView` seule change (`shownLevel`, local au fichier) : `owner` pour le propriétaire ; sinon
  `write` dès que le compte tient la Suppression sur ce projet ; sinon `levelOf`. `projectSystemAssignments`, `ownerAssignments`
  et `levelOf` ne changent pas. Un compte en Suppression figure dans `shares`, jamais dans `candidates`. Aucun contrat touché.
- **R4** : `access.unassign` d'un rôle à profil illisible demande « toutes les capacités ».
- **R5** : `access.createRole` avec `fromRole` d'un rôle qui porte un profil → `VALIDATION`, « Ce rôle porte un profil : il ne
  se copie pas ici. », avant toute écriture (des permissions fournies à la main ne contournent pas le refus).
- **Choix de la session (propositions, réversibles), à relire au moment C.** (1) Le niveau demandé **déjà tenu** reste la même
  ligne : pour « Modification + Suppression, puis `write` », seule la Suppression est retirée (une trace au Journal, pas trois) ;
  le résultat est celui de la consigne, une seule attribution. (2) Au transfert, seule la Suppression de l'ancien propriétaire
  est retirée ; une Lecture ou une Modification qu'il tiendrait en plus par `access.assign` reste traitée comme avant.
  (3) L'import `projectSystemAssignments` du service, devenu sans usage, est retiré (la fonction reste dans `sharing.ts`).
- **Essais** : `tests/integration/equipe-droits-s3a-relance1.test.ts` (nouveau, 9 essais) — Suppression seule puis `none`
  (`items.delete` refusé, `items.list` refusé, aucune attribution sur le projet) ; Modification + Suppression puis `none` ;
  Suppression puis `read` (`items.delete` et `items.update` refusés, la Lecture tenue) ; Lecture + Suppression puis `read` (même
  ligne de Lecture) ; Modification + Suppression puis `write` (`items.delete` refusé, une seule attribution, la même ligne,
  `items.update` passe ; redemander `write` n'écrit rien) ; liste du partage (Suppression seule, avec la Lecture, avec la
  Modification : `write` ; propriétaire : `owner` ; jamais dans `candidates` ; la Suppression d'un autre projet ne compte pas) ;
  transfert avec `formerAccess: 'none'` (plus aucune attribution, `items.delete` et `items.list` refusés) puis retour avec
  `'write'` (Modification seule) ; nouveau propriétaire qui tenait la Suppression ; R5 (les trois rôles système à profil, un
  profil ordinaire et un profil illisible posés en base : refus, table des rôles identique octet pour octet ; un rôle d'avant et
  « Partage : Propriétaire » se copient comme avant). **R4** : `tests/integration/equipe-droits-s3a-delegation.test.ts`, essai
  « profil illisible » — avant : « le retirer ne demande rien de plus que le droit de retirer » (Zoé le retire) ; après : Zoé,
  qui lit et écrit tout l'espace et tient « Retirer un rôle », est refusée (`delegation`, « toutes les capacités », attributions
  identiques) ; l'administratrice le retire.

**Mutations** (une à la fois, les deux fichiers d'essais ci-dessus, 16 essais, source remise après chacune) :

| Mutation | Rouges |
|---|---|
| R1 : `setProjectLevel` sans la Suppression | 6 |
| R1 : `shareProject` sort tôt comme avant | 3 |
| R1 : `sharesView` lit `levelOf` | 1 (liste du partage) |
| R1 : transfert sans le retrait chez l'ancien propriétaire | 1 |
| R4 retiré | 1 (profil illisible) |
| R5 retiré | 1 (copie d'un rôle à profil) |
| niveau déjà tenu retiré puis reposé | 2 (même ligne) |

**Résultat vérifié — point 2, commit `ec7d971f0`** (essais). **R2** : `tests/integration/equipe-droits-g1a-sens-inchange.test.ts`
(l. 237-239) et `tests/integration/sync-depot-ecrivain-limite.test.ts` (l. 211-214, 219) calculent `profileGrants(…)` avec les
types de `builtin.simple` lus par `methods.get`, pour Alpha et Bêta (le monde du dépôt a deux projets). Après : `sync-depot` vert
(inchangé) ; `g1a-sens-inchange` **toujours rouge (l. 281, l’ancienne l. 280)**, comme prévu tant que l'instantané n'est pas refait (forme (c), point 3).
**R3** : le tableau de S3a-1b est dans un journal que je n'écris pas ; la ligne qui le complète est ici —

| Rôle système | Avant | Après | Perdu |
|---|---|---|---|
| « Partage : Modification » attribuée **sur tout l'espace** | lectures et écritures | profil Modification | **64** : les 53 de la portée projet, plus `documents.discardTemplateDraft`, `documents.setFolder`, `extensions.create`, `extensions.run`, `extensions.stop`, `methods.archiveDraft`, `methods.deleteDraft`, `methods.restoreDraft`, `portfolio.archiveCriterion`, `providers.test`, `resources.setRate` |

*(Chiffre et liste repris de la relecture du moment C ; **non remesurés par cette session**.)*

**Annonces P-6** (fichiers d'un autre chantier touchés par cette relance, attentes et montage seulement) :
- Chantier SD (synchronisation des documents, T3a) : `tests/integration/sync-depot-ecrivain-limite.test.ts`, le calcul des
  profils de l'état construit à la main reçoit les types des deux projets (R2) ; aucune attente changée.
- Aucun autre fichier d'un autre chantier n'est touché : le point 3 n'a pas commencé.

**Résultat vérifié — commandes et sorties (après les points 1 et 2).**

- `npm run typecheck` : aucune erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `npx vitest run tests/integration/equipe-droits-s3a-` : 4 fichiers, 26 essais, verts.
- `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits- tests/unit/migrations-frozen.test.ts
  tests/unit/partage-projet.test.ts` : 28 fichiers, 505 verts, 1 sauté.
- `npx vitest run tests/integration/equipe-droits- tests/integration/partage-projet tests/integration/access.test.ts` : 38
  fichiers, 228 verts, **5 rouges, tous de la liste, aux lignes dites** (`access.test.ts` l. 79, `equipe-droits-1c-n1` l. 145,
  `equipe-droits-g1a-sens-inchange` l. 280, `partage-projet-deux-postes` l. 136, `partage-projet` l. 207).
- `npx vitest run tests/unit` (une fois, à la fin) : 1 177 fichiers, 15 247 essais : 15 198 verts, 49 sautés, **0 rouge**.
- `npx vitest run tests/integration` (une fois, à la fin) : 1 002 fichiers, 9 786 essais : 9 645 verts, 80 sautés, **61 rouges
  dans 28 fichiers — les mêmes 28 fichiers et les mêmes 61 essais qu'avant le point 1** (comparaison des deux sorties, essai par
  essai : aucun rouge nouveau, aucun disparu) ; les 9 essais de plus sont ceux du fichier nouveau, verts.
- Les 5 e2e : **non rejoués** (ils appartiennent au point 3, non commencé).
- Contrôle des chevauchements à la fin : après `git fetch --all --prune`, `node scripts/controle/check-overlaps.mjs --statique
  --chantier EQUIPE-DROITS` → « aucun chevauchement trouvé ». Le contrôle **sans** `--statique` (branches non intégrées
  comprises) a été lancé deux fois et arrêté après cinq minutes sans aucune sortie : **non fait** (S3a-1b n'avait fait que le
  statique aussi) ; il reste au moment C.

**Gestes du second compte avalés, vus en lisant les 24 fichiers (recherche partielle : `.catch(` et `rejects.toBeTruthy()`
sur les appels du poste N seulement).** `a5-projet-corbeille-deux-postes` l. 218 : `projects.restore` par Nina suivi de
`.catch(() => undefined)` — aujourd'hui refusé `FORBIDDEN` et avalé : l'essai l. 208-222 reste rouge pour sa l. 211, mais cette
ligne-là serait verte pour une mauvaise raison. `t4-colonnes-deux-postes` l. 272-273 et `t4-deux-postes` l. 327 :
`rejects.toBeTruthy()` sur un compte à rôle libre (refus voulu par l'essai, non concerné). Rien d'autre vu sous ces deux formes.

**Limites.**

- **Un poste seulement**, comme S3a-1b : R1 n'est prouvé ni sur deux postes ni au point (S3b). `partage-projet-deux-postes`
  (rouge l. 136, de la liste) ne dit rien de R1.
- **Pour le propriétaire** : la liste des accès d'un projet dit « Modification » pour un compte qui supprime aussi, jusqu'à
  S3a-2a. Dans cette liste, choisir « Modification » pour un tel compte lui retire la Suppression.
- Le point 3 entier reste à faire : 24 fichiers, 5 e2e, plus les quatre fichiers ci-dessus si la coordination les attribue.
- Rien n'est essayé à l'écran (aucun e2e rejoué).

**Demandes au coordinateur.**

1. **Les quatre fichiers rouges hors liste** (`t11-boutons-forge`, `t11-echeance-forge`, `t11-repetition-forge`,
   `t12-regles-forge`) : qui les reprend, et sous quelle forme ? **Proposition** : forme (a) par une ligne dans le montage commun
   `tests/integration/t11-montage.ts` (après la l. 130, la Suppression donnée à Nina), plus un essai (b) à part ; cela touche
   14 fichiers d'essais par leur montage et demande une extension du registre (moment B) et une annonce P-6 aux chantiers T11 et
   T12. Je n'ai rien touché.
2. **La reprise des 24 fichiers et des 5 e2e (point 3)** : la consigne tient-elle telle quelle une fois la demande 1 tranchée ?
   Je ne l'ai pas commencée (« arrêt et demande, avant toute reprise »).
3. J'ai lu « avant toute reprise » comme « avant le point 3 » et fait les points 1 et 2 (corrections sur mes fichiers, sans
   rapport avec les quatre rouges). Si l'arrêt devait précéder le point 1, les commits `1c66b798e` et `ec7d971f0` sont séparés.
4. **À dire au propriétaire, en plus de la demande 5 de S3a-1b** : un compte en Modification ne met plus de côté ni ne fait
   revenir un bouton, une carte qui se répète, une règle automatique ; **[H]** l'avance d'une échéance répétée lancée par un tel
   compte ne se termine plus entièrement (la carte précédente n'est plus archivée) — supposé à la lecture, non mesuré à l'écran.
5. R3 : faut-il remesurer les 64 pertes sur tout l'espace par un essai (`tests/unit/equipe-droits-s3a-ecart.test.ts`) ? Le
   chiffre vient de la relecture du moment C.

### Journal de S3a-1b

*(Session S3a-1b, 2026-12-02 ; branche `claude/equipe-droits-s3a-1b`, partie de `8a433ce87` ; UC-08, UC-36 ; passage CH-297.)*

**État : code livré et prouvé sur un poste ; tranche NON close.** 24 fichiers d'essais existants sont rouges parce qu'ils
figent ce que la bascule retire (surtout « une Modification supprime, archive, restaure »). La consigne fixe l'arrêt au-delà de
quinze : je ne les ai pas repris, ils sont listés plus bas. **Cette branche ne s'intègre pas en l'état.**

**Résultat vérifié — ce qui est livré.**

- **Point 3, commit `613bb8b`** (premier commit qui change les droits). `access/service.ts` : `toRole` sert `profile` (profil de
  base **du code** pour `systeme-lecture`, `systeme-modification`, `systeme-suppression` ; absent pour le Propriétaire et un rôle
  d'avant ; le réglage ou `null` pour une colonne remplie) ; `load()` remplit `profileGrants` par `profileGrants(…)` du noyau et
  passe **les mêmes droits** en cinquième argument de `derivedReads`. `AccessState.profileGrants` est **obligatoire**
  (`decision.ts`, type et commentaire seulement ; `delegation.ts` non touché).
- **Points 1 et 2, commit `28566c4`**. Migration `access.0005_profiles` : colonne `profile TEXT` (ajout gardé par une lecture du
  schéma, pour pouvoir la rejouer) ; `UPDATE` par identifiant fixe de Lecture et Modification (profil de base, `permissions`
  `'[]'`, date et révision de la ligne inchangées) ; `INSERT OR IGNORE` de `systeme-suppression` (date `2026-12-02T00:00:00.000Z`,
  `rev` 1, auteur « système ») puis `UPDATE` au même contenu. Aucun exemple créé. Délégation : `delegatedBy` — pour un rôle à
  profil, ce qu'`access.assign` donne et ce qu'`access.unassign` retire est **le calcul** (`profileGrants` pour ce rôle seul, sur
  la portée, avec les types du moment) ; rôle d'avant et Propriétaire : ligne, comme avant. Verrou : `isLockedSystemRole` dans
  `updateRole` et `deleteRole`. `tests/unit/migrations-frozen.test.ts` : deux empreintes de `access.0005` (SQL, texte).
- **Point 4, commit `8da0b7a`** : `shareProject` refuse tout niveau autre que `read`, `write`, `none` (`VALIDATION`, « Niveau de
  partage inconnu… »), avant toute écriture.
- **Ordre des commits** : le point 3 avant les points 1 et 2 (l'inverse laisserait un commit où les rôles système, vidés, ne
  donnent plus rien). La migration et la délégation sont bien dans le même commit. Les essais d'intégration nouveaux sont dans
  le commit `28566c4` (ils ont besoin de la colonne) ; l'essai du point 4 aussi.

**Jamais périmé : laquelle des deux voies.** L'état reste gardé d'un appel à l'autre, et il est **invalidé** : à toute écriture
d'accès (comme avant), et dès que la marque de la base a bougé (`total_changes()` et `PRAGMA data_version`, même mesure que le
portefeuille) **et** que la signature des projets a changé (identifiant, clé et version de méthode, empreinte de la définition).
Marque identique : rien n'a été écrit. Coût : deux lectures très courtes par appel de `load()`.

**Choix de la session (propositions, réversibles), à relire au moment C.**

1. Dès qu'un rôle porte un profil, `toRole` **ne sert pas** les permissions de sa ligne (liste vide). Raison : d'autres lectures
   de `role.permissions` restent dans le service (passage en équipe, copie, textes du Journal) ; elles lisent ainsi `[]`.
   Conséquence : `access.roles` montre les trois rôles système sans permissions (limite déjà dite par la consigne).
2. Attribuer un rôle dont le profil est **illisible** demande « toutes les capacités » (ce poste ne sait pas ce qu'il donnera
   une fois compris) ; le retirer ne demande que le droit de retirer. Cas non prévu par la consigne : **demande 2**.
3. Méthode introuvable pour un projet : calcul sans aucun type (jamais plus).
4. Les types sont lus par `methods.definition(clé, version)`, ce que fait `projects.methodOf`, sans relire chaque projet.

**Résultat vérifié — ce qui change, pour qui (mesuré : `tests/unit/equipe-droits-s3a-ecart.test.ts`, cibles qu'un appel réel
peut produire ; et sur le produit : `tests/integration/equipe-droits-s3a-bascule.test.ts`). Personne ne gagne rien (0 droit en
plus, pour chaque rôle).**

| Rôle système | Avant | Après | Perdu |
|---|---|---|---|
| « Partage : Lecture » (Tom) | lectures de la ligne | profil Lecture | 8 : les sept lectures de l'assistant (`providers.preview`, `providers.runs`, `providers.askPreview`, `providers.askRuns`, `assistantFill.preview`, `assistantFill.marks`, `assistantSettings.dataClasses`) et `people.list` |
| « Partage : Modification » (Paul) | lectures et écritures | profil Modification | 53 : les 31 de `PROFILE_DELETE_METHODS` (supprimer, restaurer, archiver, faire revenir) ; les 9 gestes sur le projet entier (`PROFILE_WHOLE_PROJECT_METHODS`) ; `people.remove`, `people.merge` ; les quatre lectures d'historique de l'assistant (`providers.runs`, `providers.askRuns`, `assistantFill.marks`, `assistantSettings.dataClasses`) ; `connectors.m365Archive`, `m365Connect`, `m365Create`, `m365Disconnect`, `m365Test` ; `portfolio.setScore` ; `extensions.panelAction`. Il garde `people.list` |
| « Partage : Suppression » (nouveau) | n'existait pas | profil Suppression | par rapport à la Modification d'avant : les 22 autres (tout sauf les 31) ; jamais plus qu'elle |
| « Partage : Propriétaire » (Marc) | ligne | ligne | rien (liste identique) |
| N+1 (Sophie) | 198 lectures | celles de son subordonné | subordonné en Lecture : `people.list` seulement ; en Modification ou Suppression : rien |
| Rôle d'avant, Administrateur | ligne | ligne | rien |
| Profil illisible | — | rien, pas même la Lecture | — |

En mots simples : **Paul** (Modification) change toujours une tâche, ne supprime, n'archive ni ne restaure plus rien, ne fait
plus les gestes sur le projet entier, et ne lit plus l'historique des demandes à l'assistant. **Tom** (Lecture) lit le projet,
plus la liste des personnes ni l'assistant. **Marc** (propriétaire) : rien ne change. **Sophie** (N+1) : elle ne lit plus la liste
des personnes quand son seul subordonné est en Lecture. Un compte en « Suppression » posé par `access.assign` **n'apparaît pas
comme tel** dans la liste des accès avant S3a-2a (elle montre son niveau Modification s'il l'a aussi, sinon rien).

**Résultat vérifié — essais nouveaux (tous verts).**

- `tests/unit/equipe-droits-s3a-ecart.test.ts` (5) : l'écart du tableau, « jamais plus » pour chaque rôle.
- `tests/integration/equipe-droits-s3a-migration.test.ts` (3) : installation neuve ; espace existant fait par le logiciel
  d'avant (rôles d'avant et attributions identiques octet pour octet ; ligne système créée malgré un rôle libre homonyme) ;
  rejouée deux fois, puis sur des lignes système revenues avec leurs permissions d'avant : mêmes octets.
- `tests/integration/equipe-droits-s3a-bascule.test.ts` (7) : Paul, Tom, Marc, Suppression par `access.assign`, réception
  (Paul et Tom : `entire`), profil illisible posé en base, ligne système à permissions larges (trois formes, N+1 compris), N+1,
  type qui change de rubrique sans écriture d'accès, projet créé après une attribution d'espace.
- `tests/integration/equipe-droits-s3a-delegation.test.ts` (7) : l'essai demandé (« Attribuer un rôle » seul sur Alpha : ni
  Lecture, ni Modification, ni Suppression, à soi compris ; ne retire pas celle de Paul) ; on ne donne que ce qu'on tient ;
  profil illisible ; réactivation ; verrou ; niveau inconnu. Montage commun : `tests/integration/equipe-droits-s3a-monde.ts`.
- **Limite des essais** : aucun profil ordinaire n'est créable avant S3a-2a ; le profil « Tâches » et les profils illisibles
  sont **posés en base** puis l'espace est rouvert. Le changement de méthode du projet y est aussi écrit en base (ce qu'écrit
  `projects.migrate` sur le projet), pas par l'appel.

**Mutations** (une à la fois sur `access/service.ts`, les trois essais d'intégration `s3a-*`, source remise après chacune) :
délégation calculée sur `role.permissions` (2 rouges) ; état construit sans le champ (7) ; **`derivedReads` appelé sans les
droits calculés, quatre arguments** (2 : le N+1 ; la ligne système d'avant) ; `toRole` qui sert les permissions de la ligne (2) ;
verrou sans « Partage : Suppression » (1) ; niveau inconnu non refusé (1) ; état gardé sans relire la signature des projets (1) ;
profil illisible attribué sans « toutes les capacités » (1) ; `toRole` qui sert le réglage de la ligne d'un rôle système (0 au
premier passage : mutation survivante ; attente ajoutée, puis 1 rouge). Écart avec le complément, point 1 : avec la mutation à
quatre arguments, l'essai rougit parce que Sophie **ne lit plus rien** (la ligne n'est plus servie, choix 1), pas parce qu'elle
lit `people.list`.

**Essais d'unité ajustés au champ obligatoire** (chacun appelle `profileGrants(…)`, aucun ne pose `[]`) :
`tests/unit/access.test.ts`, `access-reach.test.ts`, `access-recording-shares.test.ts`, `contrat-k14.test.ts`,
`equipe-droits-1c-n1.test.ts`, `equipe-droits-3b-mots.test.ts`, `equipe-droits-g1a-compilation.test.ts`,
`equipe-droits-s2a-profils.test.ts`, `equipe-droits-s2a-regles.test.ts`, `equipe-droits-s2b-monde.ts`, `partage-projet.test.ts` ;
`tests/integration/equipe-droits-g1a-sens-inchange.test.ts`, `sync-depot-ecrivain-limite.test.ts`.
`tests/unit/equipe-droits-s3a-monde.ts` : `withoutField` garde un état sans le champ par conversion forcée (voir demande 4).

**Attentes existantes changées (5 fichiers, annonce P-6 aux chantiers qui les tiennent).**

| Fichier | Avant | Après | Nature |
|---|---|---|---|
| `tests/unit/equipe-droits-1c-n1.test.ts`, « Lecture sur Alpha… » | Carla en Lecture lit `providers.runs` | refus ; le propriétaire passe ; ni Carla ni Sophie ne lisent `people.list` | perte décidée |
| même fichier, « un seul témoin par projet… » | lecture dérivée de trois clés | elle porte `permissions`, sans `people.list` ; née du Propriétaire : trois clés | décision N+1 de la coordination |
| `tests/unit/partage-projet.test.ts`, « étendue du rôle Lecture… » | N+1 = Lecture sans l'assistant ; la Lecture lit quatre méthodes de l'assistant | N+1 = Lecture + `people.list` ; la Lecture ne lit plus les quatre ; le propriétaire passe | perte décidée |
| même fichier, « migration access.0004 » | dernière migration du module | avant-dernière ; `access.0005` la suit | **hors forme imposée** : suite directe du point 1 |
| `tests/integration/equipe-droits-s1-indisponible.test.ts` | aucun rôle ne porte `profile` | seuls les trois rôles système en portent un | **hors forme imposée** : suite directe du point 3 |
| `tests/unit/equipe-droits-s3a-lectures.test.ts` | 22 lignes pour le service | 22 lignes : `toRole` changée, deux lignes `asGranted` remplacées par les deux de `delegatedBy` ; essai ajouté : aucune déstructuration | liste figée reprise ligne par ligne |

Les deux « hors forme imposée » ne figent pas une perte : je les ai changées parce que la consigne elle-même les contredit ;
**à confirmer (demande 3)**.

**ARRÊT — 24 fichiers d'essais existants rouges, non repris (seuil de quinze dépassé).** Rejeu : la liste du `grep`
(`level: 'write'`, `level: 'read'`, `systeme-`, `shareProject` : 79 fichiers, dont 5 `.spec.ts`) et le rejeu demandé, 212
fichiers en un seul vitest : 188 verts, **24 rouges, 57 essais** ; rejoués seuls avec le code final : les mêmes 57.

- **Une « Modification » supprime, archive, restaure, retire, ou fait un geste sur le projet entier (perte décidée ; 18 fichiers,
  50 essais)** — presque tous sur deux postes, où le second compte (« Nina ») est en Modification :
  `a5-projet-corbeille-api` (1 : `projects.delete`), `a5-projet-corbeille-deux-postes` (4 : `projects.close`, `projects.delete`,
  `items.delete`), `a5b-fiche-supprimee-deux-postes` (10 : `items.restore`, `items.delete`), `bao12-raci-deux-postes` (3 :
  `links.delete`), `bao2-replication` (1 : `items.delete`), `bao22-deux-postes` (2 : `analysis.archive`),
  `d1b-colonnes-deux-postes` (1 : `board.removeColumn`), `d260-rejeu-juge-realignement` (2 : `analysis.archive`,
  `survey.remove`), `d2a-etiquettes-deux-postes` (2 : `label.remove`), `gantt-liens-rejeu` (5 : `links.delete`),
  `klibre-deux-postes` (2 : `board.removeColumn`), `sondages-deux-postes` (3 : `survey.remove`), `sondages-droits` (1 :
  `survey.removeResponse`), `sondages-reunion` (1 : `items.delete`), `t4-colonnes-deux-postes` (4 : `board.archiveColumn`,
  `restoreColumn`, `removeColumn`), `t4-deux-postes` (4 : `board.archiveCards`, `restoreCards`), `t4-toutes-deux-postes` (2 :
  `board.archiveColumnCards`), `t5-modeles-deux-postes` (3 : `board.archiveTemplate`).
- **Une « Lecture » lit l'assistant (perte décidée ; 1 fichier, 1 essai)** : `equipe-droits-1c-n1` (intégration), l. 145.
- **La liste des rôles système compte un quatrième rôle (pas une perte ; 3 fichiers, 3 essais)** : `access.test.ts` l. 79,
  `partage-projet.test.ts` (intégration) l. 207, `partage-projet-deux-postes.test.ts` l. 136.
- **Autres (2 fichiers, 2 essais), cause lue dans la sortie, pas reprise** : `bao21-visa-deux-postes` l. 245 (une opération
  forgée est refusée `FORBIDDEN` au lieu de `IMMUTABLE` : le compte n'a plus le droit avant que l'état soit jugé) ;
  `equipe-droits-g1a-sens-inchange` l. 280 (le témoin « sens inchangé » voit les décisions de Paul et Tom changer).
- **[H]** Sur deux postes, je n'ai lu que la première erreur de chaque essai : d'autres attentes du même essai peuvent tomber
  ensuite, y compris sur le rejeu au point (S3b).

**Résultat vérifié — commandes et sorties.**

- `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS`, au début et à la fin (après `git fetch --all
  --prune`) : « aucun chevauchement trouvé ».
- `npm run typecheck` : aucune erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `npx vitest run tests/integration/equipe-droits-s3a- tests/integration/equipe-droits-s1-indisponible.test.ts
  tests/unit/equipe-droits-s3a-` : 9 fichiers, 56 essais, verts.
- Rejeu de 212 fichiers : ci-dessus. `npx vitest run tests/unit` (le filtre prend aussi `tests/unit-web`) : 1174 fichiers
  verts, 2 sautés ; 15 176 essais verts, 49 sautés, aucun rouge.
- Code touché (`git diff 8a433ce --name-only`, hors essais et fiche) : `access/migrations.ts`, `access/service.ts`,
  `core/access/decision.ts`. Rien sous `profiles.ts`, `catalog.ts`, `sharing.ts`, `delegation.ts`, `reach.ts`, `sync-server/**`,
  `src/renderer/**`, un contrat, le registre, `.github/`.
- Lectures de `.permissions` hors de la liste figée : `grep -n "permissions }" src/backend/modules/access` : une ligne
  (`updateRole`, un objet construit, pas une déstructuration) ; hors des deux dossiers, `.permissions` ne désigne jamais un rôle
  (extensions : permissions d'un manifeste ; connecteur Microsoft ; contrat). Aucun autre module ne lit `access_roles`.

**Limites.**

- **Un poste seulement.** Rien n'est prouvé sur deux postes ni au point (S3b) ; les 18 fichiers « deux postes » rouges disent
  que cette preuve reste à refaire avec un second compte en Suppression.
- Les cinq e2e de la liste ne sont pas rejoués (consigne) : `tests/e2e/bao21-mentions.spec.ts`, `bao21-visa.spec.ts`,
  `fin-b1-archivage.spec.ts`, `fin-b1-roles.spec.ts`, `fin-b2-comptes.spec.ts`. Aucun essai du produit assemblé à l'écran.
- L'écran montre les rôles système sans permissions et ne connaît pas « Partage : Suppression » (S4, S5).
- Les gardes « selon le paramètre » (répétition d'une carte, sondages, règles) ne sont pas branchées (S3a-2b) : d'ici là une
  Modification remplace encore une réponse en double ou décoche « répéter ».
- Le coût de la marque de la base n'est pas mesuré sur un grand espace.

**Demandes au coordinateur.**

1. **Les 24 fichiers rouges** : qui les reprend, et sous quelle forme (le second compte passe en « Suppression » par
   `access.assign`, ou l'essai fige le refus) ? Ils appartiennent à d'autres chantiers (corbeille, tableau, liens, sondages,
   visa, analyses, partage). Tant qu'ils sont rouges, la branche ne s'intègre pas.
2. Profil illisible : confirmer « l'attribuer demande toutes les capacités » (choix 2), ou trancher autrement.
3. Confirmer les deux attentes changées hors de la forme imposée, et le sort des trois essais « quatrième rôle système ».
4. `grantsFor` et `heldPermissions` gardent leur branche « champ absent » (type seul touché ici, selon la consigne) : elle ne
   sert plus au produit. La retirer, et les essais « sans le champ » de S3a-1a avec elle, revient à qui tient ces fichiers.
5. Dire au propriétaire, en plus des pertes du tableau : un compte en Modification ne fait plus, sur deux postes, ce que les
   essais de synchronisation lui faisaient faire (supprimer, archiver, restaurer) ; et la Modification perd aussi son compte
   Microsoft 365 du connecteur, la note d'un projet au portefeuille et l'action d'un panneau d'extension (déjà nommés par S2a
   comme « à confirmer »).

### Journal de S3a-2a

- 2026-12-04 — **Lancement** à 23:05Z (`session_01FeHsbmThVEyMLApHG16wEy`, depuis `claude/equipe-droits-s3a-1b` fusionnée avec `claude/orch-sauvegarde` `98cc01b5b`, niveau 3, Fable 5.2 ; ligne des droits). *(Orchestrateur, D-281.)*

#### Note de livraison de S3a-2a

*(Session S3a-2a, 2026-12-04 ; branche `claude/equipe-droits-s3a-2a` ; UC-08, UC-36 ; passages CH-297 (S3a-2a) et CH-296 (constante des exemples).)*

**État : livrée sur sa branche, poussée ; rien n'est intégré (ligne des droits : la chaîne entre dans `claude/orch-sauvegarde` avec S3b).** Points 0 à 4 faits, un commit par point (plus deux commits d'essais : un correctif de type, un essai renforcé). Aucun écran touché ; pas d'e2e.

**Effet sur le produit, en mots simples (pour le propriétaire) — résultats vérifiés par les essais nommés plus bas.**

- **Nadia (administratrice)** crée un profil (un nom, et pour chaque rubrique Lecture, Modification ou Suppression), le change, le copie, le supprime. Changer un profil change les droits de tous ceux qui l'ont, au calcul suivant. Supprimer un profil que quelqu'un a encore est refusé, et le message le dit.
- **Marc (propriétaire d'Alpha)** donne un profil à Paul sur Alpha. Il ne crée pas de profil et n'en change pas. La liste des accès lui sert les profils qu'il peut donner (les trois de base et les autres) et montre qui a quel profil.
- **Paul**, avec « Contributeur » sur Alpha : il lit tout le projet, change une tâche et un risque, ne change pas le budget, ne supprime rien. Donner un autre accès à Paul **remplace** le précédent : de « Suppression » à « Lecture », il ne supprime plus.
- **Tom (Lecture)** : rien ne change.
- **Sophie (N+1 de Paul)** : rien de nouveau dans cette tranche ; la règle de S3a-1a et S3a-1b tient. Essayé ici avec un profil donné par l'onglet Partage (`equipe-droits-s3a-profils`, essai du N+1, vert au premier lancement : c'est une non-régression, pas un essai rouge d'abord) : elle lit Alpha dès que Paul y a « Contributeur », n'y écrit rien, ne tient aucune capacité que Paul n'a pas, et ne lit plus Alpha quand le profil est retiré.
- **Profils d'exemple** : « Contributeur » et « Contrôleur de budget » existent comme constante ; le bouton qui les ajoute est pour l'écran (S4). Sans le geste, aucun exemple n'existe.
- **Limite visible à l'écran, à lire avant de publier la chaîne** : l'onglet « Partage » d'aujourd'hui ne lit que `shares` et `candidates` (`src/renderer/features/access/SharingTab.tsx` l. 69-70, 103, 140-147). Un compte qui tient un profil ou « Partage : Suppression » sur un projet **n'y apparaît plus du tout** (ni dans la liste, ni parmi les comptes à inviter, ni parmi les comptes à qui passer la propriété) jusqu'à S4. Avant cette tranche, un compte en Suppression y figurait en « Modification ». Aucun droit n'est élargi ; c'est une perte de vue (demande 1).

**Résultat vérifié — fusion et contrôle du début.** `git fetch origin claude/orch-sauvegarde` puis `git merge --no-edit FETCH_HEAD` : sans conflit, commit `45bfc8672` (la branche partait de `6398f88`, tête de `claude/equipe-droits-s3a-1b`). `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` : « aucun chevauchement trouvé ».

**Point 0 (R-A), commit `6afe635`.** `access.shareProject` : `assertSharingCaller` passe **avant** tout contrôle du niveau (`access/service.ts`, `shareProject`). Le refus `UNSUPPORTED` de `custom` est descendu du gestionnaire (`access/index.ts`) dans le service, après l'appelant, pour que la règle vaille aussi par l'API. Essai rouge d'abord (2 rouges sur 3), puis vert : `tests/integration/equipe-droits-s3a-niveau-apres-appelant.test.ts` — Paul, en Modification, non propriétaire, appelle le service avec `custom`, `profile` (nommé ou non), un niveau inconnu : `FORBIDDEN` (`owner-or-admin`), refus inscrit au Journal à son nom, rien d'écrit ; par l'API, Zoé, qui tient « Partager un projet » par un rôle d'avant sans gérer la liste : `FORBIDDEN` et refus inscrit (avant : `UNSUPPORTED`, sans trace) ; Marc, propriétaire : `custom` reste `UNSUPPORTED`, un niveau inconnu `VALIDATION`, aucun refus d'accès inscrit. Commentaires du contrat mis à jour dans ce commit (`src/core/contracts/api/access.ts` : `ProjectAccessLevel`, `profileShares`, `profiles`, `access.createRole`, `access.updateRole`, `access.shareProject`) ; **aucune forme changée** (vérifié : le diff du fichier ne contient que des lignes de commentaire).

**Point 1, commit `a5038dd`.** Refus `UNSUPPORTED` de S1 levé (`access/index.ts`). Dans `access/service.ts` :

- **Créer** (`createRole`, `createProfile`, `insertRole`) : réglage relu par le schéma du contrat ; permissions enregistrées **vides** ; réglage enregistré dans l'ordre des rubriques (mêmes octets quel que soit l'ordre reçu). Un rôle d'avant est écrit par la même requête qu'avant, à l'identique.
- **Changer** (`updateRole`, `updateProfile`) : `profile` refusé sur un rôle d'avant, `permissions` refusées sur un profil (`VALIDATION`) ; un rôle système reste verrouillé (`FORBIDDEN`, contrôlé en premier) ; nom ou description seuls : la colonne `profile` n'est pas réécrite ; réglage identique : rien n'est écrit.
- **Copier** : `fromRole` d'un profil copie son réglage ; copier un profil de base donne un profil ordinaire (qui se change et se supprime) ; avec des `permissions` : `VALIDATION`. **Le refus R5 de la relance 1 de S3a-1b est remplacé** par cette copie.
- **Supprimer** (`deleteRole`) : profil donné → `CONFLICT`, « Le profil « … » est donné n fois : retirez-le d'abord aux comptes qui l'ont, ou donnez-leur un autre profil. »
- **Donner** (`shareProject`, `level: 'profile'`) : `profileId` doit nommer un rôle à profil lisible (les trois de base compris) ; rôle d'avant, « Partage : Propriétaire », profil illisible, identifiant inconnu : même refus `VALIDATION`, rien d'écrit.
- **Pas d'élévation** (`profileDelegation`, par `assertDelegation` : même refus, même trace) : créer ou changer un profil demande de détenir **sur tout l'espace** les lectures et, dès qu'une case n'est pas en Lecture, les écritures ; donner un profil demande la même chose **sur le projet**. Au changement, le réglage d'avant et celui d'après comptent tous les deux.
- **Journal** (`profileWords`, `assignmentSummary`) : « Profil « Contributeur » créé : Lecture du projet entier ; Modification sur « Tâches », « Risques » » ; « … modifié ; avant : … ; après : … » ; « … donné à « Paul » sur le projet « Alpha » : … » ; « … retiré à « Paul » … ; il donnait : … » ; « … supprimé ; il donnait : … ». Libellés des rubriques et des droits de `profiles.ts`, jamais une clé (essai : aucune clé dans le résumé ni dans les changements). Les phrases des rôles d'avant et des rôles système ne changent pas.
- **Essais** : `tests/integration/equipe-droits-s3a-profils.test.ts` (8 essais ; les 7 premiers rouges d'abord, le huitième — N+1 — ajouté en fin de tranche, commit `77f6016`) — le parcours Marc, Paul, Nadia de la consigne ; refus croisés ; rôles système verrouillés ; `profileId` refusé ; « Zoé ne tient que « Modifier un rôle » : elle ne passe pas « Contributeur » en Suppression » ; Zoé lit l'espace sans y écrire : profil en Lecture créé, profil à case refusé ; lecture et écriture limitées à un projet : refusé ; copie.

**Point 2, commit `ccfddba`.** `projectShareAssignments` (`access/sharing.ts`) : les accès de partage d'un compte sur un projet = ses attributions limitées à ce projet dont le rôle est Lecture, Modification, « Partage : Suppression » ou tout profil (colonne remplie, lisible ou non), Propriétaire exclu. `setProjectLevel` les retire toutes avant de poser le nouvel accès ; l'accès demandé déjà tenu garde sa ligne ; déjà tenu **seul** : rien n'est écrit (`projectLevelIs`). Un rôle d'avant, un profil donné sur un autre projet ou sur tout l'espace : non touchés. `transferProjectOwner` : le nouveau propriétaire ne garde que « Propriétaire ». Essais : `tests/integration/equipe-droits-s3a-remplacement.test.ts` (5 essais ; 3 rouges d'abord, les deux autres étaient déjà tenus par R1) — dont « Paul passe de « Suppression » à « Lecture », puis ne supprime plus ».

**Point 3, commit `95d9a48` (essai renforcé : `d03f865`).** `sharesView` (`access/sharing.ts`) sert `profileShares` ; le service ajoute `profiles` (`sharesFor`, `givableProfiles`), aussi dans la vue rendue par `access.shareProject` et `access.transferProjectOwner`. `profiles` applique **la même comparaison** que le don (`profileDelegation`) : ce qui est servi se donne, ce qui n'y est pas est refusé ; liste vide pour un compte qui ne gère pas (ou plus) la liste. Ordre : Lecture, Modification, Suppression, puis les autres par nom. Jamais un rôle d'avant, le Propriétaire ni un profil illisible. Essais : `tests/integration/equipe-droits-s3a-liste.test.ts` (5 essais ; 5 rouges d'abord).

**Point 4, commit `9db3123` (correctif de type d'un essai : `68ff3c2`).** `EXAMPLE_PROFILES` dans `src/core/access/profiles.ts` (seul ajout à ce fichier) : « Contributeur » (Modification sur Tâches et Risques), « Contrôleur de budget » (Modification sur Budget), chacun avec une description d'une phrase ; aucune Suppression. Essais : `tests/unit/equipe-droits-s3a-exemples.test.ts` (2) et `tests/integration/equipe-droits-s3a-exemples.test.ts` (4 ; rouges d'abord) — sans le geste, aucun exemple ; le geste (un `access.createRole` par exemple) ajoute les deux ; le refaire n'ajoute rien, table des rôles identique ; un rôle d'avant nommé « Contributeur » : `CONFLICT`, sa ligne identique octet pour octet, l'autre exemple ajouté ; supprimé, un exemple est absent après deux redémarrages ; le geste refait n'ajoute que lui ; Marc donne l'exemple à Paul (tâche et risque changés, budget refusé, rien de supprimé).

**Choix de la session, à confirmer** (au plus prudent, réversibles ; aucun n'élargit un droit).

1. **Liste des accès, plusieurs accès de partage sur un même projet** (possible seulement par `access.assign`, puisque `access.shareProject` remplace) : dès qu'un compte tient un profil lisible autre que la Lecture et la Modification de base, il figure dans `profileShares`, **une ligne par profil tenu**, la Modification de base comprise s'il la tient aussi (rien n'est caché) ; la Lecture n'est pas répétée (tout profil la comprend). Le contrat dit « un compte y figure au lieu de figurer dans `shares` » sans dire le cas de plusieurs profils ; commentaire du contrat complété.
2. **Profil illisible tenu sur un projet** : il n'accorde rien ; le compte ne figure ni dans `shares` ni dans `profileShares` (l'entrée du contrat exige un réglage lisible) ; s'il est actif, il figure parmi les comptes à inviter. Lui donner un accès retire l'attribution illisible (« tout profil »).
3. **Changement de propriétaire, ancien propriétaire** : il garde **exactement** l'accès choisi (Lecture, Modification ou rien) ; tout autre accès de partage qu'il tenait sur ce projet (Suppression, profil, et aussi une Lecture ou une Modification posée en plus) est retiré. La relance 1 de S3a-1b ne retirait que la Suppression (son choix (2)) : ce point-là change, vers moins de droits.
4. **Donner un profil de base par `level: 'profile'`** (identifiant de « Partage : Lecture » ou « Partage : Modification ») : accepté, et soumis à « pas d'élévation » comme tout profil. `level: 'read'` et `level: 'write'` restent sans cette comparaison, comme avant (demande 3).
5. **Changer le réglage d'un profil illisible** : refusé (`VALIDATION`) ; son nom et sa description se changent, sa colonne n'est pas réécrite ; il se supprime s'il n'est plus donné. Le copier : refusé.
6. **Mots du Journal** : phrases ci-dessus ; « Lecture du projet entier » est toujours dite en premier ; neuf cases égales : « sur toutes les rubriques ».
7. **Réglage enregistré dans l'ordre des rubriques**, pour des octets identiques d'un poste à l'autre.

**Attentes existantes changées** (toutes dans des essais d'EQUIPE-DROITS ; aucune dans un autre chantier ; chacune fige une chose que la consigne de S3a-2a change).

| Fichier (`tests/`) | Avant | Après |
|---|---|---|
| `integration/equipe-droits-s1-indisponible.test.ts` (essai entier) | créer un profil, poser un réglage, donner un profil : `UNSUPPORTED`, rien d'écrit | le profil est créé (permissions vides) et donné ; un réglage sur un rôle d'avant et un `profileId` de rôle d'avant : `VALIDATION` ; refus du schéma et refus de Tom inchangés ; en-tête et titre réécrits |
| `integration/equipe-droits-s0d6-realignement.test.ts`, (iii) | le point refuse la création d'un profil (`UNSUPPORTED`) et l'attribution qui en dépend : 3 refus, 0 envoi | le point crée le profil et l'attribution : 2 envois, 1 refus (le champ inconnu, `VALIDATION`, inchangé) ; lignes du point vérifiées |
| `integration/equipe-droits-s3a-relance1.test.ts`, R5 | copier un rôle à profil : `VALIDATION`, « Ce rôle porte un profil : il ne se copie pas ici. » | copie du réglage pour un profil lisible ; `VALIDATION` avec des permissions ou pour un profil illisible ; titre réécrit |
| `integration/equipe-droits-s3a-relance1.test.ts`, liste du partage | un compte en Suppression figure dans `shares` en `write` | il figure dans `profileShares` (Suppression ; Modification et Suppression pour qui tient les deux), plus dans `shares` |
| `integration/equipe-droits-s3a-bascule.test.ts` (fin du premier essai) | Paul (Modification + Suppression) : `shares` en `write`, `profileShares` absent | Paul absent de `shares`, deux lignes dans `profileShares` |
| `integration/equipe-droits-s3a-delegation.test.ts`, niveau inconnu | par l'API `level: 'profile'` → `UNSUPPORTED` ; au service `custom` et `profile` → « Niveau de partage inconnu » | par l'API, profil non nommé → `VALIDATION` ; `custom` et `profile` sortis de la boucle (essais du point 0 et du point 1) |
| `unit/equipe-droits-s3a-lectures.test.ts` | liste figée des lectures de `.permissions` | liste refaite après relecture ligne par ligne : les lignes nouvelles lisent le paramètre de l'appel ou un rôle qui n'est pas un profil ; commentaire de tête complété |

`tests/integration/equipe-droits-s3a-monde.ts` : aide `rubricsOf` ajoutée (méthode d'essai à trois rubriques : Tâches, Risques, Budget).

**Mutations** (une à la fois, source remise par `git checkout` après chacune ; rejeu des six fichiers `equipe-droits-s3a-{niveau-apres-appelant,profils,remplacement,liste,exemples,relance1}`, 33 essais).

| Mutation | Rouges |
|---|---|
| **Demandée** — remplacement qui laisse l'ancienne attribution (les profils ordinaires ne sont plus retirés) | 8 |
| Remplacement qui ne retire rien | 14 |
| **Demandée** — création d'un profil plus large que l'appelant (création sans « pas d'élévation ») | 2 |
| Les écritures ne sont plus exigées pour un profil qui porte une case | 2 |
| Changement d'un profil sans « pas d'élévation » | 2 |
| **Demandée** — `profiles` sert tout profil lisible, sans la comparaison | 1 |
| `profiles` servi à un compte qui ne gère plus la liste | 0 d'abord (**survivante**), 1 après l'essai renforcé (`d03f865`) |
| Don d'un profil sans « pas d'élévation » | 1 |
| R-A : niveau contrôlé avant l'appelant | 2 |
| Un profil illisible ou un rôle d'avant se donne | 1 |
| Liste : un compte à profil reste aussi dans `shares` | 2 |
| Liste : le propriétaire figure dans `profileShares` | 2 |
| `permissions` acceptées sur un profil | 1 |
| Un profil illisible se copie | 2 |
| Transfert : le nouveau propriétaire garde son profil | 2 |
| Journal : le réglage écrit en clés | 2 |

**Résultat vérifié — commandes et sorties.**

- `npm run typecheck` : aucune erreur (après le correctif `68ff3c2` ; le commit `9db3123` du point 4 est parti avec une erreur de type dans un essai d'unité, vue aussitôt et corrigée au commit suivant — écart de procédure de la session). `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Vitest, un seul à la fois, après le point 3 : `tests/unit/equipe-droits-`, `tests/unit/access`, `tests/unit/partage-projet` : 33 fichiers, 373 verts ; `tests/integration/equipe-droits-`, `access`, `acces-`, `partage-projet` : 82 fichiers, 621 verts.
- `npx vitest run tests/unit` (une fois, à la fin, 417 s) : 1 190 fichiers (1 187 verts, 2 sautés, **1 rouge**), 15 316 essais : 15 266 verts, 49 sautés, **1 rouge**. Le rouge : `tests/unit-web/ui-sombre-clair-identique.test.ts` l. 112, « la base est lisible (historique git présent) ». Cause lue dans la sortie, rejouée seule : `fatal: invalid object name '990da057'` — la copie de travail de cette session est un clone **peu profond** (`git rev-parse --is-shallow-repository` : `true`) qui n'a pas ce commit. Fichier d'un autre chantier, hors du code touché ici (aucun fichier de `src/renderer/**` modifié) ; **non repris, non comparé à une copie complète du dépôt** : à rejouer au moment C sur un clone entier.
- `npx vitest run tests/integration` (une fois, à la fin, 2 257 s) : 1 014 fichiers (1 011 verts, 3 sautés, **0 rouge**), 9 869 essais : 9 787 verts, 80 sautés, 2 échecs attendus, **0 rouge**. (L'essai du N+1 a été ajouté pendant la passe d'unité, avant le début de celle-ci ; rejoué seul : 8 verts dans son fichier.)
- e2e : non rejoués (aucun écran touché, consigne).
- Contrôle des chevauchements à la fin (après `git fetch --all --prune`) : `node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS` → « aucun chevauchement trouvé ». Le contrôle sans `--statique` n'est pas fait (consigne : statique seulement).
- Aucune exécution GitHub Actions lancée ; aucun push forcé ; aucune pull request.

**Fichiers modifiés** (hors fusion). `src/backend/modules/access/service.ts`, `src/backend/modules/access/index.ts`, `src/backend/modules/access/sharing.ts`, `src/core/access/profiles.ts` (constante seule), `src/core/contracts/api/access.ts` (commentaires seuls) ; essais nouveaux : `tests/integration/equipe-droits-s3a-{niveau-apres-appelant,profils,remplacement,liste,exemples}.test.ts`, `tests/unit/equipe-droits-s3a-exemples.test.ts` ; essais repris : le tableau ci-dessus ; cette fiche. Jamais touchés : `catalog.ts`, `sync-server/**`, `access/reach.ts`, `src/renderer/**`, le registre, `.github/`.

**Écart à la liste des passages du registre, à relire au moment C.** Dans `access/service.ts`, hors des méthodes nommées par CH-297 pour S3a-2a : trois phrases du Journal passent par `assignmentSummary` (`insertAssignment`, `unassign`, `deleteAssignment` — une ligne chacune, texte inchangé pour tout rôle qui n'est pas un profil ordinaire) ; fonctions nouvelles du fichier (`canonicalProfile`, `profileWords`, `isOrdinaryProfile`, `assignmentSummary`, `profileDelegation`, `createProfile`, `updateProfile`, `projectLevelIs`, `sharesFor`, `givableProfiles`) ; `holdsProjectDelete` retirée (remplacée par `projectLevelIs`) ; deux imports devenus sans usage retirés. Dans `access/sharing.ts` : `projectShareAssignments`, `readableProfileRoles`, `shownProfiles` ajoutées ; `shownLevel` (R1) retirée. Sans ces trois lignes du Journal, « donné, retiré un profil … en mots » n'était pas possible sans recopier l'écriture d'une attribution.

**Limites.**

- **Un poste seulement.** Rien n'est prouvé sur deux postes ni au point (S3b) : rejeu d'un profil créé, changé ou donné ; poste ancien ; réalignement. L'essai S0-D6 (iii) montre seulement qu'un point à ce code crée le profil et son attribution.
- **Aucun écran.** L'onglet « Partage » ne montre pas les profils (limite ci-dessus) ; « Membres et rôles » montre un profil comme un rôle sans permission (limite connue depuis le lancement de S3a) ; le bouton des exemples n'existe pas.
- Le libellé du catalogue de `access.shareProject` reste « Partager un projet (Lecture ou Modification) » (`catalog.ts`, jamais touché) : le texte d'un refus de cette méthode ne dit pas « profil ».
- **Changer un profil donné sur tout l'espace** : essayé seulement pour un profil donné sur un projet.
- La phrase du refus quand un profil ne suffit pas reste celle de `decide` (S3a-2b).
- La comparaison « pas d'élévation » d'un profil est faite sur les natures (lectures, écritures), pas rubrique par rubrique : un compte qui tient les écritures seulement par un profil partiel ne peut ni créer ni donner un profil à case, même plus étroit que le sien. Plus strict que nécessaire, jamais plus large. **[H]** Je n'ai pas mesuré le cas d'un compte en « Partage : Modification » sur tout l'espace qui tiendrait aussi « Créer un rôle » (les lectures de l'assistant que la Modification ne donne plus lui manqueraient sans doute : refus).

**Demandes au coordinateur.**

1. **Onglet « Partage » avant S4** : un compte à profil ou en Suppression n'y apparaît plus. Faut-il que S4 (écran) entre dans la chaîne avant sa publication, ou une tranche d'écran minimale avant ? Je n'ai rien touché dans `src/renderer/**`.
2. Les **sept choix de la session** ci-dessus, dont le (3) (ancien propriétaire : exactement l'accès choisi) qui change un choix accepté de la relance 1.
3. **`level: 'read'` et `level: 'write'` ne passent par aucune comparaison « pas d'élévation »** (état d'avant, non changé) : un compte qui gère les droits de l'espace sans lire les projets donne la Lecture ou la Modification d'un projet par l'onglet Partage, alors que `profiles` ne lui sert rien et que le même profil de base donné par `level: 'profile'` lui est refusé. À aligner (et dans quel sens) ?
4. **Écart au registre** ci-dessus (trois lignes du Journal hors des méthodes nommées) : à accepter ou à reprendre autrement.
5. Les six attentes d'essais changées (tableau) : à confirmer, en particulier S0-D6 (iii), qui était une mesure de l'étude.

### Journal de S3a-2b
