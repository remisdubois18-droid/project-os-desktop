# Livraison x-e — dossier d'exploitation remis au support (EXT-E3) et enseignements des projets clos (EXT-E4) (mandat D-288, vague 9, CH-374)

- Branche `claude/project-thread-qc1eyj` (branche que la session désigne, COMMUN § 6), base `6a8f3df1860e73a21479901aa3460b4e06a32912`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/x-e.md` ; cadrage `cadrage/v8-inventaire-reste.md`
  (A11, A11b).
- Décisions respectées : D-288, D-289 (poste seul), D-291 Q25 (accès limité essayé en espace d'équipe simulé), D-294 (type « Réserve »
  inchangé), D-301 (accusé = visa reçu daté, jamais dans le futur), D-307 (aucune signature). Choix de la coordination appliqué : EXT-E3
  et EXT-E4 ne dépendent pas de Q11. **Expression_Besoin n'est pas réintroduit** ; aucun nom d'organisation ; méthodes fournies inchangées.
- Historique complet récupéré (`git fetch --unshallow origin`, `git cat-file -e 990da057^{commit}` réussit). Préparation de COMMUN § 6
  jouée, plus le complément de la coordination (ONE en wasm, `bubblewrap`) ; `prepare-access.mjs` a d'abord reçu un HTTP 429, réussi au
  nouvel essai. Aucune feuille `.css` touchée.
- **Statut : livré sur la branche**, vérifié sous Linux sur l'application construite ; pas encore intégré au produit assemblé ; Windows
  et Word réel non joués (Q12). Le critère « responsable et échéance de l'action de chaque réserve » est couvert par un tableau des actions
  en cours **à côté** de celui des réserves, pas sur la même ligne (voir « Choix 1 » et « Passages »).

## Ce que le chef de projet peut faire

- Dans l'onglet **Documents**, **Créer un livrable… → Créer ce livrable : Dossier d'exploitation** : le dossier est généré avec le service,
  la date de mise en service, le responsable du service, les **réserves suivies** (référence, intitulé, statut) et les **actions en cours,
  dont la levée des réserves** (référence, intitulé, **responsable**, **échéance**, statut) ; contacts, exploitation courante,
  supervision, sauvegardes, reprise, remise : « à rédiger » ; pièces à remettre : tableau à remplir. Claire complète, enregistre la
  version remise, puis inscrit l'**accusé du support** comme **visa reçu daté** (« Fiche et statut », encart « Visas »), que la phrase
  sous le document lui rappelle.
- En créant un projet (**Nouveau projet**), il voit les **bilans et REX des projets clos de la même méthode** qu'il peut lire et les
  ouvre d'un clic ; rien n'est recopié.

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| EXT-E3, liaisons | modèle `generique.dossier_exploitation` v1 ajouté à la fin ; Services 2.3.0 : réserves → type réserve (alias existant), actions en cours → type d'action de « Suivre ces réserves » (`followTypes`), filtre « ouverts », colonnes responsable et échéance ; données du projet par le nom ; reste « à rédiger » ; Services 2.2.0 : tableaux à remplir ; **chaque méthode fournie** sans reste ni erreur ; correspondance de la personne jamais remplacée | U `tests/unit/mandat-x-e-dossier.test.ts` (6) |
| EXT-E3, génération | réserve avec statut ; action ouverte avec « Marie Martin », « 18/12/2026 » ; action terminée écartée ; sections « à rédiger » signalées | U (même fichier) ; I `tests/integration/mandat-x-e.test.ts` (texte du DOCX généré, API réelle) |
| EXT-E3, accusé | visa reçu daté sur la version remise (source, date déclarée, `inscribed`) ; date future refusée, rien d'écrit (lignes `doc_review_reviewers` identiques) | I (horloge fixée) ; E `tests/e2e/mandat-x-e.spec.ts` (a), panne de date à l'écran |
| EXT-E3, phrase de remise | seulement pour le dossier ; mots des boutons de l'encart « Visas » (`VISAS_TITLE`, `VISAS_OPEN`, `visaFormTitle`) | unit-web `tests/unit-web/mandat-x-e-remise.test.ts` (2) ; E (a) |
| EXT-E4, règle | projets clos ou archivés de la même méthode, plus récents d'abord, 10 au plus ; supprimés, actifs, autre méthode écartés ; documents sans version ou archivés écartés ; mots « bilan », « REX », « retour d'expérience », « enseignement » (titre ou modèle) | unit-web `tests/unit-web/mandat-x-e-enseignements.test.ts` (5) |
| EXT-E4, droits | poste seul : bilans et REX seulement ; équipe : Lou (rôle sur un seul projet clos) ne voit pas l'autre ; Noé (voit les projets clos, ne liste pas leurs documents) : aucun enseignement ; **aucun refus inscrit** (compté en base) | I (3 essais) |
| EXT-E4, geste | encart à l'étape 1, autre méthode sans projet clos : phrase ; « Ouvrir » mène à l'onglet Documents du projet clos, document choisi ; aucun projet créé | E (b) |

UC : UC-22, UC-25 (document prérempli, sections signalées), UC-20 et UC-27 (visa sur une version), UC-04 (création guidée).

**Non couvert** : écran d'équipe à lecture partielle pour l'encart (essayé en intégration seulement, D-291 Q25) ; garde de sortie
après saisie commencée puis « Ouvrir » (garde existante `useDirtyGuard`, non rejouée ici) ; Windows, Word réel (Q12) ; suite e2e complète.

## Changements visibles

| Avant | Après | Raison |
|---|---|---|
| « Créer un livrable » : trois livrables | quatrième : « Dossier d'exploitation » ; la bibliothèque « Modèles de documents » montre **dix** modèles | EXT-E3 |
| — | phrase « Une fois le dossier complété, remettez-le au support… » sous le dossier généré | EXT-E3 |
| Assistant « Nouveau projet » : rien sur les projets clos | encart « Enseignements des projets clos de cette méthode » aux étapes 1 et 2 | EXT-E4 |

Les projets et livrables existants ne changent pas (proposition des trois premiers livrables inchangée : filtre « tous », mêmes alias).

## Contrat et migration

Aucun contrat (`src/core/contracts/**` intouché), aucune migration, aucun droit, aucune bibliothèque. Rien à ajouter au § 8 de
`docs/CONTRACTS.md`. Lecture filtrée par droits : `projects.list` (filtre du noyau) et `documents.list` seulement avec le droit
(`callIfAllowed`) ; aucune méthode neuve.

## Fichiers

- `src/core/documents/library-deliverables.ts` : modèle, entrée de `PROJECT_DELIVERABLES`, `HANDOVER_DELIVERABLE`, alias
  `actions_en_cours`, `LIST_FILTERS`.
- `src/renderer/features/documents/DocumentsTab.tsx` : `HANDOVER_HINT`, `isHandoverTitle`, phrase sous le dossier généré.
- `src/renderer/features/projects/NewProjectWizard.tsx` (insertions) : `ClosedLessonsView`, `ClosedLessons`, deux points d'insertion.
- **Nouveau, hors liste attribuée** : `src/renderer/features/projects/closed-lessons.ts` — règle pure (`readClosedLessons`,
  `isLessonDocument`). Raison : l'essai d'intégration (projet `tsconfig.node.json`, sans DOM) ne peut pas importer
  `NewProjectWizard.tsx` sans faire échouer `npm run typecheck` (164 erreurs) ; aucune autre tranche n'a de fichier à ce nom.
- `docs/guide/04-projets-vues.md` : section « Enseignements des projets clos, à la création d'un projet ».
- Essais nouveaux : `tests/unit/mandat-x-e-dossier.test.ts` (6), `tests/unit-web/mandat-x-e-remise.test.ts` (2),
  `tests/unit-web/mandat-x-e-enseignements.test.ts` (5), `tests/integration/mandat-x-e.test.ts` (4), `tests/e2e/mandat-x-e.spec.ts` (2).
- **Essais recalés** (attentes de décompte rendues fausses par l'ajout du modèle à la fin ; rien d'autre changé, commentaire posé) :
  `tests/unit/bao13-gardes.test.ts` (9 → 10 modèles), `tests/unit/bao13-liaison.test.ts` (entrée du dossier, valeurs calculées sur
  hybride 1.0.0), `tests/unit/documents.test.ts` (`slice(-3, -1)`), `tests/unit/mandat-doc-b2-livrables.test.ts` et
  `tests/unit/mandat-doc-b3-livrables.test.ts` (quatre livrables), `tests/integration/bao13-bibliotheque.test.ts` et
  `tests/integration/documents.test.ts` (clé ajoutée), `tests/e2e/bao13-modeles-livrables.spec.ts` et `tests/e2e/documents.spec.ts`
  (10 cartes). À valider par la coordination (COMMUN § 2 ne les attribue pas ; aucune n'est à une tranche de la vague 9).

## Commandes et résultats (Linux, 2026-12-10)

| Preuve | Commande | Résultat |
|---|---|---|
| Rouges sur la base | worktree de `6a8f3df18` + les seuls essais nouveaux ; `npx vitest run` des quatre fichiers | 13 échecs sur 13 essais chargés ; l'intégration ne se charge pas (module `closed-lessons` absent) : tout rouge |
| Verts | même commande sur la branche | 17 réussites (4 fichiers) |
| `tests/unit/` | `npx vitest run tests/unit/` | 11 754 essais : 11 700 réussis, 49 sautés, 5 échecs (gardes de décompte) → recalées, les 7 fichiers touchés rejoués : 119 réussites |
| Voisins intégration et unit-web | `npx vitest run` sur 81 fichiers (`mandat-doc-b*`, `mandat-ch-rd*`, `mandat-suites-libelles*`, `mandat-l1-*`, `bao13*`, `bao14*`, `doc-b1*`, `documents*`, `t10-recherche*`, `a2-modele*`, `ux-premier-projet`, `w4-4`, `equipe-droits-3a`…) | 721 réussites, 1 sauté, 2 échecs (gardes de décompte, recalées puis vertes) |
| Guide 04 | essais qui lisent le guide 04 (9 fichiers) ; `node docs/guide/verifier-guide.mjs` | 84 réussites ; seuls messages « image n'est plus produite » (captures d'autres e2e absentes de cet arbre) |
| E2e | `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` mandat-x-e, mandat-doc-b3-livrables, mandat-suites-libelles, mandat-l1-b2, mandat-l1-reunion-unique, mandat-l1-dependances, doc-b1-modeles, bao13-modeles-livrables, documents, mandat-j4-delegation `--trace off` | 19 réussites, 2 échecs (décompte 9 → 10), recalés : 5 réussites ; après la relecture : mandat-x-e, suites-libelles, doc-b3 : 9 réussites |
| Types, gardes | `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |

### Mutations (une à la fois, restaurée)

| Mutation | Règle | Résultat |
|---|---|---|
| M1 filtre « tous » pour les actions | actions ouvertes seulement | 2 échecs |
| M2 alias des actions retiré | actions reliées au type de « Suivre ces réserves » | 3 échecs |
| M3 projets actifs gardés | projets clos seulement | 1 échec |
| M4 méthode ignorée | même méthode | 2 échecs |
| M5 projet sans droit gardé | compte qui ne lit pas : absent | 1 échec |
| M6 tout document gardé | bilan, REX seulement | 3 échecs |
| M7 phrase pour tout livrable | phrase du dossier seulement | 1 échec |
| M8 « Ouvrir » sans navigation | ouvert d'un clic | E (b) rouge |

## Commits

- `11429ed0b0874c7654fd1edd77eb8beda932ded2` x-e-run (EXT-E3)
- `52f62955ee6757e3520cd9bdfdb05b85923d8c7f` x-e-rex (EXT-E4)
- `29bca8e6ed9cfd60491c840f8d8485c666139fa4` parcours e2e et gardes recalées
- `cd58e6ccb345d1ba11d10e1bf0ab862fbe1217e5` gardes e2e recalées
- `a8d85705d0ce383dff3d37208d330156401519be` guide 04
- `a81ed5233c7118cc3cedb7c7f18af5fd965d547f` reprise après relecture
- la note (commit qui porte ce fichier)

## Relecture indépendante

Agent en lecture seule, diff et consigne, sans mes conclusions : aucun bloquant, sept points à corriger.

| Constat | Suite |
|---|---|
| Garde « aucun refus » sans effet (`history.list` refusé à Lou, `.catch` → 0) | corrigé : comptage en base |
| Branche « documents non listables » jamais atteinte par l'API réelle | corrigé : essai Noé ; l'essai garde sa propre lecture des droits (`access.myPermissions`, même règle que `decisionFor`) car `LESSON_READS` passe par le client de l'interface |
| Pliage de texte dupliqué (CH-12) | corrigé : `foldText` du noyau |
| Seconde façon d'ouvrir un document | gardé : `requestOpening` de la recherche n'est pas importable depuis `projects` (frontière, `lint:boundaries` refuse) ; même demande `requestDocument`. Reste : si la personne refuse de quitter le formulaire, la demande reste en attente et l'onglet Documents de ce projet s'ouvrira plus tard sur ce document |
| Réemploi de `search.run` demandé par la consigne | non retenu : `search.run` exige des mots, ne filtre pas par méthode et ne propose jamais la famille « document » en espace d'équipe ; la lecture retenue réemploie le filtre de droits du noyau (`projects.list`, `documents.list`) |
| Premier type d'action seulement | gardé, choix 2 |
| Lien réserve → action par le titre seulement | gardé, choix 1 et passage P-1 |
| Remarques : commentaire de `EMPTY_TEXT` déplacé, mots des visas recopiés, `documents.get` sans droit | corrigés (commentaire remis ; mots comparés à `visa-model` par l'essai, l'import étant refusé par la frontière ; `callIfAllowed`) |
| Remarques non retenues | panne d'un projet = encart entier en panne (phrase dite, réversible) ; lecture refaite entre étapes 1 et 2 ; mots larges (« bilan financier ») — choix 3 ; libellé du livrable comparé au lieu de la clé (`onReady` ne transmet que le libellé, `CreateDeliverableDialog.tsx` non attribué) |

## Choix de la session, à confirmer

1. **Responsable et échéance de l'action** : un tableau « Actions en cours, dont la levée des réserves » à côté des réserves, le lien
   se lisant par le titre « Lever la réserve : … » ; le lien `relates` réserve → action n'est pas lu par la génération (la source des
   documents n'a aucune colonne d'élément relié).
2. Actions : **premier** type d'action de `followTypes` (celui proposé d'abord par « Suivre ces réserves ») ; filtre **« ouverts »**.
3. Enseignements : documents dont le titre ou le modèle dit « bilan », « REX », « retour d'expérience » ou « enseignement » ; projets
   **clos et archivés** ; **toutes versions** de la méthode ; 10 au plus ; pas les éléments d'un type « Enseignement ».
4. Encart aux étapes 1 **et** 2 ; « Ouvrir » passe par la garde de sortie existante.
5. Accusé : aucun champ du dossier ; la phrase renvoie à l'encart « Visas » (D-301, D-307).

## Passages demandés à la coordination

- **P-1** (`src/core/documents/sources.ts`, `src/backend/modules/documents/service.ts`, non attribués) : colonnes d'**élément relié**
  pour une liste (par exemple `lien.<type>.fields.responsable`, `lien.<type>.fields.echeance`), lues sur les liens `relates` sous les
  droits du compte, pour montrer sur la ligne de chaque réserve le responsable et l'échéance de son action (remplacerait le choix 1).
- **P-2** (`CreateDeliverableDialog.tsx`) : `onReady(templateId, title, key)` pour reconnaître le dossier par sa clé.
- Validation des **essais recalés** listés plus haut.

## Phrases du guide pour la coordination

- Guide 08 (`docs/guide/08-documents-modeles.md`), après le paragraphe de Doc-B3 (« Créer ce livrable ») : « *Dossier
  d'exploitation (tranche x-e, livré sur la branche, non intégré).* « Créer ce livrable » propose aussi le **dossier d'exploitation**,
  à remettre au support : service remis, contacts, exploitation courante, réserves suivies, actions en cours avec leur responsable et
  leur échéance (dont celles qui lèvent une réserve), pièces à remettre. Ce qui n'a pas de donnée dans le projet est « à rédiger ».
  Une fois le dossier complété et enregistré, remettez-le au support, puis inscrivez son accusé comme **visa reçu daté** sur la version
  remise : « Fiche et statut », encart « Visas », « Ouvrir un circuit de visa » avec la personne du support comme relecteur, puis
  « Inscrire le visa reçu de … », avec la date du visa reçu (jamais dans le futur) et sa source. »
- Guide 08, liste des modèles de la bibliothèque : « dix modèles » au lieu de neuf, si le guide les compte.

## Questions pour le propriétaire

**Réponses du propriétaire (2026-12-10, dans le fil de la tranche)** : Q-x-e-1 « oui » — le responsable et l'échéance de l'action
doivent figurer **sur la ligne de chaque réserve** (passage P-1 à ouvrir par la coordination ; la tranche ne touche pas ces fichiers
sans attribution). Q-x-e-2 « tes propositions et recommandation » — la recommandation est retenue : **documents seulement**
(bilan, REX), pas les éléments d'un registre « Enseignement ».

- Q-x-e-1 : faut-il voir, **sur la ligne de chaque réserve**, le responsable et l'échéance de l'action qui la lève (passage P-1), ou le
  tableau des actions en cours à côté suffit-il ? Choix prudent appliqué : le tableau à côté.
- Q-x-e-2 : les enseignements montrés à la création doivent-ils aussi inclure les éléments d'un registre « Enseignement » ? Choix
  prudent : documents seulement.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- Suite e2e complète non rejouée ; suites d'intégration et unit-web complètes non rejouées (voisins seulement).
- Méthodes du Studio à plusieurs types d'action : seules les actions du premier type figurent au dossier.
