# Livraison suites-libelles — messages et liens justes, réserves suivies (mandat D-288, vague 8, CH-366)

- Branche `claude/mandat-suites-libelles`, base `5e40bbc290206923873307c606a75af15d54bc79` (consigne
  `docs/chantiers/mandat-autonomie/consignes/suites-libelles.md`, cadrage `v8-inventaire-lots2.md` V8-pv-libelles et § 6,
  `v8-inventaire-reste.md` A8 et A15).
- Décisions appliquées : D-288 ; D-294 et D-295 (réserves, sans règle changée) ; D-289 (poste seul) ; D-291 Q25 (accès limité essayé
  seulement en espace d'équipe simulé) et Q26 (éditions diffusées).
- Historique complet récupéré (`git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` réussit). Aucune feuille `.css`
  touchée.
- Données fictives dans tous les essais (Claire Martin, Marie Martin, « Messagerie fictive », « Paie fictive »).
- **Statut : partiel, livré sur la branche, non intégré.** Les sept points sont traités ; deux d'entre eux ont une partie qui attend
  un passage de la coordination (point 3 : action, responsable et échéance dans le PV ; point 4 : lien cliquable vers l'historique
  des décisions ; point 5 : annexe illisible). « Terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

- Sur la fiche d'une action née d'une réserve, il voit la section **« Éléments reliés »** : la réserve (lien vers sa fiche, avec son
  statut) et la décision « Validé avec réserves » dont elle vient ; la fiche de la réserve montre l'action en retour.
- Il crée le **procès-verbal de mise en production** par « Créer ce livrable » : la liste des réserves suivies est déjà remplie
  (référence, intitulé, statut), au lieu d'un tableau vide. Il lit aussi des messages et des libellés justes.

## Points, lignes couvertes et preuves

| Point | Ce qui change | Preuves |
|---|---|---|
| 1 « closez-le » | Refus d'un second circuit ouvert : « Un circuit de visa est déjà ouvert sur ce document : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre. » (mots exacts des boutons, `visa-model.ts` l. 39-40). Règle inchangée, rien n'est écrit. | intég. `mandat-suites-libelles-visa` ; unit-web `mandat-suites-libelles-ecrans` (mots des boutons) ; e2e (c), panne par version concurrente ; voisin `mandat-s24a-avis-specialises` (début de phrase) vert |
| 2 libellés du catalogue | `documents.exportNative` : « Exporter un document sans programme tiers (copie à l’identique de tout format, ou PDF) » (la méthode exporte aussi la copie d'origine XLSX, PPTX… : `NATIVE_EXPORT_FORMATS = docx, pdf, original`) ; `meetings.slideDeck` : « Afficher les diapositives d’une pièce jointe (présentation, PDF ou image) » (la méthode ne dérive un PDF que d'une présentation ; un PDF ou une image est lu tel quel). Deux lignes seulement ; groupe, nature et cible inchangés. | unit `mandat-suites-libelles-catalogue` ; voisins `equipe-droits-*` verts (compteurs inchangés) |
| 3 réserves suivies du PV (L2.3-c, A8) | « Créer ce livrable » relie `reserves_suivies` au type réserve suivie de la méthode (`modules.quality.reserves.typeKey`, `resolveQualityConfig`), colonnes par le nom (Réf., Intitulé, Statut), filtre « tous ». Sans type réserve : tableau à remplir, comme avant. Correspondance déjà posée : jamais remplacée. | unit `mandat-suites-libelles-pv` (Services 2.3.0, Cycle en V 2.3.0, Méthode par phases 1.4.0 ; Services 2.2.0 ; correspondance gardée ; rendu RS-1 « Bloquante », RS-2 « Levée ») ; intég. `mandat-suites-libelles-pv` (API réelle, rouge sur la base) ; e2e (b) ; voisin unit `mandat-doc-b3-livrables` « chaque méthode fournie… sans reste » vert |
| 4 éléments reliés (CH-RD, A8) | Section « Éléments reliés » de la fiche (`ItemEditor.tsx`) : liens `relates` dans les deux sens, chacun avec un lien vers la fiche ; décision d'origine d'une réserve suivie par la règle unique `followedFrom`. Section absente sans élément relié ; panne de lecture : « Les éléments reliés n’ont pas pu être lus. Rouvrez la fiche pour réessayer. » | unit-web `mandat-suites-libelles-ecrans` (rouge sur la base) ; e2e (a) ; voisins unit-web qui rendent la fiche (10 fichiers, 154 essais) verts |
| 5 phrase du portefeuille (suite l3-5c, A15) | Sous « Synthèses du portefeuille » : « Les éditions diffusées des points ne sont pas lues pour X : si un point y a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement de ce projet. » pour les projets retenus dont le compte ne lit certainement pas les points (`report.list` à « non », droits lus sans trace ; une lecture des droits en panne compte comme non lue). Hors équipe : aucune phrase. | unit-web `mandat-suites-libelles-portefeuille` (rouge sur la base) ; voisins portefeuille unit-web (11 fichiers, 113 essais) verts ; e2e `mandat-l3-5c-portefeuille` vert |
| 6 guide 04 | Trois exemples en code (`![…](…)` deux fois, `[texte](adresse)`) reformulés en mots, même sens. | `node docs/guide/verifier-guide.mjs` : aucun « lien introuvable » (rc 0) ; 9 essais qui lisent le guide 04 verts |
| 7 Journal de la génération (doc-b3) | Le résumé `documents.generated` ne compte plus les sections « à rédiger » parmi les valeurs absentes : « … — 3 valeurs absentes signalées, 13 sections à rédiger » au lieu de « 16 valeurs absentes signalées ». Détail `missing` inchangé. | intég. `mandat-suites-libelles-journal` (rouge sur la base : « 14 valeurs absentes signalées ») ; e2e (b) ; voisins `documents`, `bao14-proces-verbal`, `mandat-doc-b*` verts |

UC : UC-14 (réserves suivies et actions), UC-16 (fiche d'un élément), UC-22 (documents générés), UC-21 (portefeuille, point 5).

### Pannes et accès limité

- Panne par version concurrente (e2e c) : un autre circuit ouvert pendant la saisie ; refus avec les mots des boutons ; `docReview.list`
  identique avant et après.
- Lecture des liens en échec (unit-web) : la phrase, aucune liste.
- Accès limité : la section « Éléments reliés » ne nomme que les éléments déjà lus par la fiche (un élément relié hors de la vue n'est
  jamais nommé, unit-web) ; le portefeuille ne dit la phrase que sur les droits lus sans trace (unit-web, décision simulée « non »,
  « partielle », panne). L'espace d'équipe simulé n'a pas été joué en e2e pour les points 4 et 5 (voir Limites).

## Changements visibles

| Avant | Après | Raison |
|---|---|---|
| « … : closez-le ou retirez-le avant d’en ouvrir un autre. » | « … : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre. » | « closez » n'est pas une forme correcte ; les mots des boutons guident le geste. |
| Droits : « Exporter un document sans programme tiers (DOCX, PDF) » ; « Dériver le PDF d’une présentation jointe » | voir point 2 | Libellés faux sur ce que fait la méthode. |
| PV de mise en production créé par « Créer ce livrable » sur une méthode à type réserve : « Réserves suivies » vide (« Aucun élément », à remplir) | une ligne par réserve du projet, avec son statut | L2.3-c. Les PV déjà créés gardent leurs correspondances (aucun changement silencieux). |
| Fiche : aucun élément relié montré | section « Éléments reliés » quand il y en a | A8, suite de ch-rd. |
| Portefeuille : rien sur les éditions non lues | phrase sous les synthèses (espace d'équipe seulement) | suite de l3-5c (choix 4 de cette note). |
| Journal : « 14 valeurs absentes signalées » | « 1 valeur absente signalée, 13 sections à rédiger » (selon le cas) | doc-b3, limite « Notification et Journal de la génération ». |

## Contrat et migration

Aucun contrat (`src/core/contracts/**` intouché), aucune migration, aucun droit, aucun compteur changé. Rien à ajouter au § 8 de
`docs/CONTRACTS.md`.

## Fichiers modifiés

- `src/backend/modules/docreviews/service.ts` (l. 314, message seul) — point 1.
- `src/core/access/catalog.ts` (l. 357 et 466, libellés seuls) — point 2.
- `src/core/documents/library-deliverables.ts` (en-tête, `LIST_ALIASES`, boucle des listes de `proposeDeliverableBindings`) — point 3.
- `src/renderer/features/projects/ItemEditor.tsx` (section « Éléments reliés » : `relatedOf`, `RelatedItemsView`, `RelatedItemsSection`,
  propriété facultative `onShowDecisions`) — point 4.
- `src/renderer/features/portfolio/IndicatorsPanel.tsx` (`unreadReportProjects`, `editionsUnreadText`, phrase sous les synthèses) — point 5.
- `docs/guide/04-projets-vues.md` (trois phrases, liens) — point 6.
- `src/backend/modules/documents/service.ts` (appel `this.record(..., 'generated', ...)` et, pour lui, l'ajout de `isRedactionMissing` à
  l'import existant de `core/documents/sources`) — point 7.
- Essais neufs : `tests/unit/mandat-suites-libelles-catalogue.test.ts`, `tests/unit/mandat-suites-libelles-pv.test.ts`,
  `tests/integration/mandat-suites-libelles-visa.test.ts`, `tests/integration/mandat-suites-libelles-pv.test.ts`,
  `tests/integration/mandat-suites-libelles-journal.test.ts`, `tests/unit-web/mandat-suites-libelles-ecrans.test.ts`,
  `tests/unit-web/mandat-suites-libelles-portefeuille.test.ts`, `tests/e2e/mandat-suites-libelles.spec.ts`.
- Cette note.

Aucun essai existant modifié : aucun ne citait les textes changés (recherche `grep` dans `src`, `tests`, `docs/guide`).

## Commandes exécutées et résultats

| Commande | Résultat |
|---|---|
| Rouge sur la base (arbre jetable `git worktree add` à `5e40bbc29`, essais neufs copiés) | catalogue : 2 échecs sur 2 ; visa : 1 sur 1 ; PV unit : 4 échecs sur 6 (les deux verts : méthode sans réserve, correspondance gardée) ; PV intég. : 1 échec sur 2 ; Journal : 2 sur 2 ; écrans : 3 échecs sur 4 (`relatedOf` absent ; le 4e : mots des boutons, déjà justes) ; portefeuille : 3 sur 3 |
| `npx vitest run` voisins § 5 (`mandat-ch-rd*`, `mandat-doc-b*`, `mandat-l3-5c*`, `bao21-*`, `equipe-droits-*`, `documents*`, essais de la tranche ; unit, intégration, unit-web) | 135 fichiers, 1 307 essais verts, 0 échec |
| `npx vitest run tests/unit/` | 790 fichiers verts, 2 sautés ; 11 639 essais verts, 53 sautés, 0 échec |
| `npx vitest run tests/unit-web/` | 522 fichiers, 5 282 essais verts, 0 échec (garde UI-SOMBRE comprise) |
| `npm run typecheck` | rc 0, 0 erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | rc 0, aucun « lien introuvable » (base : trois, affichés deux fois) |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-suites-libelles.spec.ts tests/e2e/mandat-ch-rd-reserves.spec.ts tests/e2e/mandat-doc-b3-livrables.spec.ts tests/e2e/mandat-l3-5c-portefeuille.spec.ts tests/e2e/bao21-visa.spec.ts tests/e2e/mandat-s24a-avis-specialises.spec.ts --trace off` | 13 réussis sur 13 |

Environnement : `build/access` absent (seuls `build/one` et, après `node scripts/build.mjs`, `build/sheetjs`) ; aucun parcours de la tranche
n'emploie Access.

Un premier typecheck a relevé 90 erreurs dans `tests/e2e` : l'essai d'intégration du point 1 importait `visa-model.ts`, qui tire les types
React dans la configuration Node. Corrigé (mots écrits en clair, égalité vérifiée en unit-web) au commit `0ed6573d0…`.

## Mutations (une à la fois, puis restauration)

| Mutation | Essais rouges |
|---|---|
| M1 alias retiré (`reserves_suivies: () => undefined`) | 5 sur 8 (PV unit et intég.) |
| M2 lien entrant ignoré dans `relatedOf` | 1 sur 4 (écrans) |
| M3 décision d'origine sans `followedFrom` (toute décision « avec réserves ») | 1 sur 4 (écrans) |
| M4 portefeuille : « partielle » comptée comme non lue | 1 sur 3 |
| M5 Journal : sections à rédiger comptées 0 | 2 sur 2 |
| M6 message « closez-le » remis | 1 sur 1 |
| M7 libellé `meetings.slideDeck` remis | 1 sur 2 |

## Commits

- `6703383a36464c57cbe7b195b3b118bb68c699cc` point 1 (message)
- `dab4e1ed89faa76463ab723e8a07f1097b8f117a` point 2 (libellés)
- `fae7fbb019aec504a80b2b29b73d23faf3ec2230` point 3 (réserves suivies du PV)
- `0ed6573d0e31305d813879503a3f8be1c11fa4f3` point 1 (essai d'intégration sans import de l'écran)
- `ad51a1d87bb7fe189e73dcecea20aef38fd026a2` point 4 (éléments reliés)
- `1939cbd8d360b686ab210be97317e42dad530fc5` point 5 (phrase du portefeuille)
- `c9db829673d12548bced882b5b61dfa14f155bfe` point 6 (guide 04)
- `de47f12b627ff30da99214b3809b2125e5da5a75` point 7 (Journal de la génération)
- `f21e001f3a9799660bb78c7716a18848f860ad07` parcours d'écran
- `39f6dda8e78b96b40919cfdaf8dc61af600e128c` reprise après relecture
- commit de cette note : voir la tête de la branche

## Reprise après relecture indépendante

Relecture par un agent en lecture seule (code et consigne, sans mes conclusions). Retenu et corrigé (`39f6dda8e…`) :
- aide de la décision : l'onglet s'appelle « Étapes et jalons » ; une décision de clôture renvoie à la « Fiche projet » (essai ajouté) ;
- phrase du portefeuille : cinq noms au plus, puis « et N autres projets » (essai ajouté).
Après reprise : unit-web de la tranche et voisins de la fiche et du portefeuille (12 fichiers, 178 essais) verts ; e2e de la tranche
3 sur 3 ; typecheck web 0 erreur.

Non retenu, avec la raison :
- lien cliquable vers la décision : `ProjectPage.tsx` n'est pas attribué → passage P-2 ;
- action, responsable et échéance dans le PV : demandent les liens dans le contexte de génération (`service.ts`, hors de la partie
  attribuée) → passage P-1 ; statut partiel ;
- droit « partiel » compté comme non lu : la phrase affirmerait alors une lecture impossible que le service peut faire ; choix 4 gardé,
  à confirmer ; la règle exacte n'est connue que du service (P-3) ;
- format de date recopié de `originKey` (`reserve-follow.ts`, non attribué) : un formateur exporté par ce fichier serait mieux ; à faire
  par son responsable ;
- droits du portefeuille relus seulement quand la liste des projets change, et lus projet par projet : coût borné au nombre de projets
  retenus ; un changement de rôle reçu pendant l'affichage n'est vu qu'au rechargement (limite) ;
- panne de `phases.overview` sur la fiche : la décision n'est alors pas montrée, sans phrase (les éléments reliés restent montrés) ;
  limite ; une méthode sans étape ne lit pas `phases.overview`, donc une réserve née d'une clôture n'y montre pas sa décision ;
- commentaire de `catalog.ts` l. 356 : la consigne limite le fichier à deux lignes ;
- essais du catalogue et des mots des boutons qui recopient les textes : voulu (texte exact figé) ; le lien avec le service est
  prouvé par l'essai d'intégration et l'e2e (c).

## Choix de la session, à confirmer

1. **Point 1** : la phrase cite les deux boutons (« utilisez « Clore le circuit » ou « Retirer le circuit » ») plutôt que « Clôturez ou
   retirez le circuit ouvert » proposé par la consigne : le bouton s'appelle « Clore le circuit », non « Clôturer » ; le début de la
   phrase est gardé (essai s24a).
2. **Point 3** : alias de la liste existante (`LIST_ALIASES`), modèle `generique.pv_mep` inchangé en version 1, plutôt qu'une version 2.
   Réversible en retirant une ligne. Filtre « tous » (réserves ouvertes, bloquantes et levées), comme les autres listes du geste ; le statut
   dit l'état de chaque réserve. Q-L2.3-c (contenu minimal) reste ouverte.
3. **Point 4** : la section n'apparaît que s'il y a un élément relié ou une décision (aucune phrase « aucun élément relié » sur toutes les
   fiches) ; décision d'origine lue dans `phases.overview` (décisions des étapes et des points ; une clôture « avec réserves » n'y est pas
   si le noyau ne la rend pas là). Liens `relates` seulement (les dépendances ont déjà leur place).
4. **Point 5** : seule la réponse « non » certaine déclenche la phrase ; « partielle » ne la déclenche pas (le service peut alors retirer
   les éditions) ; une lecture des droits en panne la déclenche (rien n'a pu être établi).

## Passages demandés à la coordination

- **P-1 (point 3, action, responsable et échéance dans le PV)** — `src/backend/modules/documents/service.ts`, `dataContext` (l. 2551 et
  suivantes, hors de mes parties) et `src/core/documents/sources.ts` : la liste `reserves_suivies` est remplie, mais l'action qui lève
  chaque réserve, son responsable et son échéance ne le sont pas : le contexte de génération ne porte aucun lien. Proposition : version 2
  du modèle `generique.pv_mep` avec trois colonnes (`action`, `responsable`, `echeance`) ; contexte de génération enrichi des liens
  `relates` du projet (`this.s.links.list({ projectId, kind: 'relates' })`), lus sous les droits du compte comme les autres éléments
  (`assertReadsEveryUsedItem` doit couvrir l'action reliée) ; colonnes de l'action reliée jamais écrites vers le projet (écarts). Tranche à
  inscrire (taille S à M) ; aucun contrat si la source de colonne reste une chaîne.
- **P-2 (point 4, lien vers la décision)** — `src/renderer/features/projects/ProjectPage.tsx`, rendu de `<ItemEditor …>` (l. 399-409) :
  ajouter `onShowDecisions={() => afterLeaveGuards(() => { closeEditor(); goTab('phases'); })}` (pour une décision de clôture : l'onglet
  « Fiche projet »). Sans ce passage, la décision est nommée avec « (onglet « Étapes et jalons », historique des décisions) » ou, pour une
  clôture, « (onglet « Fiche projet », clôture du projet) », sans lien ; avec lui, le texte de la décision devient un bouton. Essai à ajouter à
  l'intégration : e2e (a), clic sur la décision → onglet « Étapes et jalons », `.decision-history` visible.
- **P-4 (notification de « Générer »)** — `src/renderer/features/documents/GenerateDialog.tsx` l. 185
  (`MOTS.valeursAbsentes(g.report.missing.length)`, non attribué) compte encore les sections à rédiger parmi les valeurs absentes, comme
  le faisait le Journal : même découpage que le point 7 (`isRedactionMissing`). Le détail `missing` de l'événement du Journal garde le
  total (sections comprises), aucun écran ne le lit aujourd'hui.
- **P-3 (point 5, annexe illisible et port absent)** — `src/backend/modules/portfolio/service.ts` (l. 604-621) : le service ne signale
  pas qu'il n'a pas pu lire les éditions (port absent, décision qui échoue, annexe illisible : `editionDocumentIdsOf` rend alors une liste
  vide). Proposition sans contrat : ajouter à `rules` une phrase par lecture impossible, ou un champ additif de la ligne (contrat, donc
  coordination). L'écran ne dit aujourd'hui que le cas des droits.

## Phrases du guide pour la coordination

- **Guide 05** (`docs/guide/05-phases-jalons.md`, l. 179-180), remplacer « La liste « réserves suivies » du PV de mise en production n’est
  pas reliée d’office à ce type : elle reste « à remplir ». » par : « Le PV de mise en production créé par « Créer ce livrable » reprend
  ces réserves dans sa liste « réserves suivies » (référence, intitulé, statut) ; un PV créé avant garde son tableau à remplir. »
- **Guide 05** (même fichier, section « Suivre les réserves une à une »), ajouter : « La fiche d'une action née d'une réserve montre la
  section **Éléments reliés** : la réserve, avec un lien vers sa fiche, et la décision « Validé avec réserves » dont elle vient. »
- **Guide 08** (`docs/guide/08-documents-modeles.md`, tenu par doc-i), l. 537 : « closez le circuit » → « cliquez « Clore le circuit » ».
  Et, au paragraphe Doc-B3 : « Le Journal dit à part les sections à rédiger (« 13 sections à rédiger ») et les valeurs absentes. »
- **Guide 07** : rien (le portefeuille, s'il y est décrit, peut recevoir : « Dans un espace d'équipe, une phrase dit les projets dont vos
  droits ne lisent pas les points : leurs éditions diffusées restent comptées. »).

## Questions pour le propriétaire

Aucune nouvelle. Q-L2.3-c (contenu minimal du PV de mise en production) reste ouverte ; le choix prudent est écrit ci-dessus (choix 2).

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- Point 3 : action, responsable et échéance absents du PV (passage P-1).
- Point 4 : lien vers l'historique des décisions attendu du passage P-2 ; la décision est nommée sans lien. Panne de `phases.overview`
  silencieuse ; méthode sans étape : décision de clôture non montrée.
- Les PV de mise en production déjà créés gardent leur tableau à remplir (aucune reprise : leurs correspondances ne sont jamais
  remplacées).
- Notification de « Générer » : compte encore les sections à rédiger (passage P-4).
- Point 5 : annexe illisible et port absent non dits (passage P-3) ; hors équipe (V1, D-289), la phrase ne s'affiche jamais.
- Accès limité des points 4 et 5 prouvé en unit-web seulement, pas par un e2e d'espace d'équipe simulé.
- Guide 05 et guide 08 non modifiés (autres responsables) : phrases ci-dessus.
