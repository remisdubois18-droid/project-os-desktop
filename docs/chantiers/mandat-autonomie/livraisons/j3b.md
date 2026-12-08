# Livraison j3b — demande de décision d'un jalon, message prêt à copier (mandat D-288, vague 4)

- Branche `claude/mandat-j3b`, base `d8e89efb99301f19765665242e219fcc03e574a2` (consigne `consignes/j3b.md`, session ouverte sous D-292).
- Décision appliquée : **D-290 Q19** (pas de suivi dans la V1, un message prêt à copier pour transmettre le document) ; D-289 Q3
  (Go MEP strict : « Nommez le décideur ») ; D-291 Q25 (accès limité essayé seulement comme espace d'équipe simulé).
- Données fictives (Claire, Marie Martin, Luc Petit, Olga).
- Relance 1 de la coordination (moment C, verdict « prête avec corrections ») traitée : voir la section « Relance 1 » en fin de note.
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la coordination.

## Ce que le chef de projet peut faire

Dans **Étapes et jalons**, Claire clique sur **Préparer la demande de décision…** (sous le jalon, sur un point de validation qui a un
décideur, ou dans **Clôture du projet**). La fenêtre **Demande de décision** lui montre un message adressé à Marie Martin, qu'elle copie
et colle dans sa messagerie. Ce message dit le jalon, le document et la version à transmettre, la preuve exigée et ce qui manque.
Rien n'est écrit, rien n'est envoyé, aucune trace n'est gardée.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| **EXT-A-5** : demande de décision envoyée par un message à copier, sans trace | unitaire `mandat-j3b-message` (8) ; unit-web `mandat-j3b-demande-decision` (8) ; e2e `mandat-j3b-demande-decision` (2) : presse-papiers relu côté principal, `history.list` inchangé (espace et projet) |
| Ressaisie « demande de décision copiée » du registre | même e2e : le message copié contient destinataire, jalon, PV de recette en version 2 (version validée : 1), preuve exigée, « visa de Marie Martin (« Sponsor ») manquant sur la version 2 » |
| **S04-c**, en partie | la demande au décideur est préparée depuis le jalon ; le suivi de la demande n'est pas fait (Q19 : pas de suivi en V1) |

Pannes jouées (e2e) : presse-papiers indisponible (le `clipboard.write` du processus principal lève une erreur : bandeau d'erreur, texte
toujours affiché) ; rôle Sponsor retiré (la consigne remplace le bouton) ; version non lisible avec les droits du compte (Olga, rôle
« Éléments sans documents », espace d'équipe simulé : ni `PV-1`, ni « version 2 », ni lien « Ouvrir le document »).

Non couvert : la clôture n'est essayée qu'en unit-web (rendu statique du bouton et de la consigne), pas en e2e ; le collage dans une
messagerie réelle (Q12) ; le suivi de la demande (hors V1, Q19).

## Changements visibles

- Bouton **Préparer la demande de décision…** (nom accessible précisant le jalon : « … du point « Go MEP »… », « … du jalon « … »… »,
  « … de la clôture… ») : sous le jalon de l'étape, sur chaque point non décidé ou refusé qui a un décideur, à la clôture d'un projet actif.
- Sans personne nommée au rôle décideur : la consigne « Nommez le décideur dans « Rôles du projet » (rôle « Sponsor ») pour préparer
  la demande de décision. » remplace le bouton. Sans rôle décideur dans la méthode : rien n'est affiché.
- Fenêtre **Demande de décision** : destinataire avec la phrase « Project OS ne connaît que son nom : choisissez son adresse dans votre
  messagerie. Rien n’est envoyé ni enregistré. » ; choix du format (les quatre formats existants, « Mail » par défaut) ; aperçu de
  l'objet et du corps, sélectionnable ; **Copier** ; pour chaque document lisible qui a une version, **Ouvrir le document** et le rappel
  « Exporter une copie (.docx)… ».
- Message (texte standard « Demande de décision » inchangé) : objet « <projet> — Décision attendue : <jalon> » ; « Bonjour Marie
  Martin, » ; puces « Jalon », « Décideur », « Délégataires prévus par la méthode » (jalon réservé) ; intertitres « Documents à
  examiner » (référence, « version N à transmettre (version validée : M) », preuve exigée) et « Ce qui manque » (prérequis non remplis,
  texte du noyau pour ce compte ; points obligatoires non décidés pour une sortie d'étape).
- Aucun comportement existant changé : les jalons, décisions, documents et textes standards restent identiques.

## Règles (une seule implémentation chacune)

- Message : `milestoneDecisionRequest` (`src/core/communications/decision-request.ts`), fonction pure ; rendu par `renderCommunication`
  avec les seules variables `projet`, `date`, `auteur` ; `{{` des textes saisis neutralisé (`{ {`), remplacements par fonction (aucun
  motif `$&`). Aucun standard nouveau (17), aucune variable nouvelle.
- Documents : `statusesAt` sur `expectedDocumentRows` (importé de `ExpectedDocuments.tsx`, signature inchangée) ; preuve : `evidenceWords` ;
  version courante et validée : `documents.get`. Porteur cité (relance 1) : déclaration simple, `providedIds[0] ?? openCarrierIds[0]`
  du noyau, comme l'écran ; preuve plus exigeante, l'écran choisit avec les faits des pièces, que la fenêtre ne lit pas : un seul
  porteur en cours est cité, plusieurs, aucun (voir « Passages demandés à la coordination »).
- Ce qui manque : `CheckResult` non remplis (`message : détail`) tels que rendus par le noyau ; aucune liste fermée des genres de manque
  (un manque nouveau du noyau s'affichera par son texte) ; points obligatoires non décidés (`missingPointsText`, seule source de la
  phrase, aussi pour l'écran du jalon) ; clôture : `PHASES_FIRST_NOTE` tant que `phasesComplete` est faux (`closureRequestTarget`).
- Décideur : `approval.role` (jalon réservé) sinon la personne du rôle décideur (`roles`, ou `decider` pour la clôture).

## Contrat et migration

Aucun contrat modifié, aucune migration, aucun droit nouveau (`communications.copy` reste une lecture). Rien à écrire au § 8 de
`docs/CONTRACTS.md` ; si la coordination veut une ligne : « 2026-12-07 — mandat D-288, j3b : aucun contrat ; fonction du noyau
`milestoneDecisionRequest` (`src/core/communications/decision-request.ts`), réexportée par `src/core/communications/index.ts`. »

## Fichiers modifiés

- `src/core/communications/decision-request.ts` (nouveau), `src/core/communications/index.ts` (une ligne d'export)
- `src/renderer/features/projects/DecisionRequestDialog.tsx` (nouveau), `PhasesTab.tsx`, `ClosurePanel.tsx`
- `docs/guide/15-communications.md` (section « Demande de décision d’un jalon »)
- `tests/unit/mandat-j3b-message.test.ts`, `tests/unit-web/mandat-j3b-demande-decision.test.ts`, `tests/e2e/mandat-j3b-demande-decision.spec.ts` (nouveaux)
- cette note

## Commandes exécutées (Linux) et résultats

- Rouges sur la base (worktree jetable de `d8e89efb9`, essais seuls copiés) : unitaire 8 échecs sur 8 ; unit-web : fichier en échec
  (`DecisionRequestDialog.tsx` absent) ; e2e (base construite) : 2 échecs sur 2 (bouton introuvable).
- `npx vitest run tests/unit/mandat-j3b-message.test.ts tests/unit-web/mandat-j3b-demande-decision.test.ts` : 16 sur 16.
- Voisins (`mandat-j3-*`, `mandat-l2-preuve-jalon`, essais `communications`, `phase-roles`, `aud-5-*`, `aud-7-*`, unitaires, unit-web,
  intégration) : 29 fichiers, 188 essais, tous verts (après la reprise).
- `npx vitest run tests/unit/` : 756 fichiers verts, 2 ignorés (11 144 essais).
- `npx vitest run tests/unit-web/` : 494 fichiers verts, 1 en échec : `ui-sombre-clair-identique` (« la base est lisible (historique git
  présent) »), **même échec sur la base** (clone à l'historique tronqué), sans rapport avec la tranche.
- `npm run typecheck` : vert ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` (statique) : aucun chevauchement.
- `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` :
  - avant la reprise : j3b, `mandat-j3-go-mep`, `mandat-l2-preuve-jalon`, `communications`, `aud-3-communications`,
    `mandat-l3-1b-communications`, `phase-roles` : 12 sur 12 ; les 24 autres parcours qui passent par « Étapes et jalons » ou
    « Clôturer le projet » : 61 sur 61 ;
  - après la reprise (reconstruit) : j3b, `mandat-j3-go-mep`, `mandat-l2-preuve-jalon`, `phase-roles`, `sm14-points`, `fin-b1-archivage`,
    `phases`, `communications` : 13 sur 13.

## Mutations (une à la fois, essai rouge puis restauration)

| Mutation | Résultat |
|---|---|
| écriture ajoutée à la copie (`communications.create`) | 3 rouges |
| libellé du rôle à la place de la personne (« Bonjour Sponsor ») | 4 rouges |
| message préparé sans personne nommée | 1 rouge |
| document non lu inclus (noyau : filtre retiré) | 2 rouges |
| document non lu inclus (écran : porteur cité malgré le refus) | 1 rouge |
| version validée à la place de la courante (écran) | 1 rouge |
| version validée à la place de la courante (noyau) | 2 rouges |
| neutralisation des `{{` retirée | 1 rouge |
| premier porteur en cours au lieu du porteur « fait » | 1 rouge |
| bouton sur un point déjà validé | 1 rouge |
| élément sans fichier géré lu par `documents.get` | 1 rouge |

## Commits

- `4831d82a0d0219b0d7378bb8a3f713589ba7eaa2` — essais rouges (unitaire, unit-web, e2e)
- `e7d1a5ebd4970ebba8a7efe1d7a4e8a9dc4a0947` — implémentation
- `6965d24ff7b4fbcd2b52d1e8eb87699fc4e022de` — typage de l'e2e
- `7095ad93dcb78191b3fb43116d6c3f868d7a5fca` — reprise après relecture indépendante, guide 15
- le commit de cette note (tête de la branche)

## Reprise après relecture indépendante

Relecture par un agent en lecture seule, sur le diff et les consignes, sans mes conclusions. Retenu et corrigé :

1. Clôture : `phases.overview` (lecture des obligations effectives) n'est plus appelé à chaque affichage du panneau, seulement à
   l'ouverture de la fenêtre, qui attend sa réponse (repli : la méthode seule si la lecture échoue).
2. Élément porteur d'une sorte sans fichier géré : cité « pas de fichier géré dans Project OS », sans appel, au lieu d'être dit illisible.
3. Plusieurs porteurs : le porteur cité est celui que montre « Documents à fournir » (qui fournit, sinon « fait », sinon en cours).
4. Texte du document illisible : plus de « autre » faux ; il dit « ni sa référence ni sa version ne sont citées ».
5. Fenêtre ouverte : la cible (prérequis, points manquants) est recalculée à chaque lecture de la vue ; la lecture des documents se refait
   si les obligations changent.
6. Porteur absent de ce que le compte lit : « aucun document lisible ne le porte pour l’instant » (au lieu de « aucun document à joindre »).
7. Point déjà validé ou passé par exception : plus de bouton (non décidé ou refusé : le bouton reste).
9. Titre d'un essai unit-web corrigé ; essais ajoutés : plusieurs porteurs, élément non géré, point validé.

Non retenu : le point 4 dans sa seconde partie (« Ce qui manque » cite le libellé de la méthode pour un document illisible) — c'est le
texte du noyau réduit au compte, comme le demande la consigne ; ni la référence, ni la version, ni le verdict n'y figurent. Le point 9
(fenêtre réelle non exercée en unit-web) est couvert par l'e2e, l'unit-web n'ayant pas de DOM.

## Choix de la session, à confirmer

- **Auteur de la signature** : lu par `useCurrentPerson` (`access.status`, puis `profile.get` sur un poste seul) ; lectures confirmées
  par la coordination (relance 1). Sans nom lu, la signature dit « à compléter », et l'écran le signale.
- **Document illisible** : retiré de « Documents à examiner », seul leur nombre est dit ; « Ce qui manque » garde le texte du noyau.
- **Clôture** : le panneau lit `phases.overview` à l'ouverture de la fenêtre (obligations effectives, lecture confirmée par la
  coordination, relance 1).
- **Panne de lecture d'un document** (relance 1) : référence citée, « version non lue (la lecture a échoué, réessayez) » ; seul le refus
  (`FORBIDDEN`) cache le document.
- **Point décidé** : pas de bouton sur un point validé ou passé par exception ; il reste sur un point refusé.
- **Sortie d'étape** : « Ce qui manque » ajoute les points obligatoires non décidés (`missingPoints`, texte de l'écran).
- **Format par défaut** : « Mail (objet + corps) ».
- Bouton visible même sans le droit de décider (la copie est une lecture) ; masqué pour un projet non actif.

## Passages demandés à la coordination

**Porteur cité avec les faits des pièces (relance 1, N3, CH-12).** `ExpectedDocuments.tsx` et `obligations.ts` (tenus par j2b)
n'exportent pas la lecture des faits des pièces et des visas : elle est dans le `useQuery` de `ExpectedDocuments` (l. ~96-114 sur la
base), avec la fonction locale `readCircuits`. Passage proposé :

- dans `src/renderer/features/projects/ExpectedDocuments.tsx`, extraire et exporter
  `readEvidenceFacts(model: MethodModel, items: readonly Item[], phaseKey: string | null): Promise<Map<string, DocumentEvidenceFacts>>`
  (corps actuel du `useQuery` : porteurs des documents de l'étape qui exigent plus qu'une déclaration, `documents.get`, `readCircuits`,
  `evidenceFactsOf`) et l'appeler depuis le `useQuery` existant (comportement inchangé) ;
- dans `DecisionRequestDialog.tsx` (`readDecisionDocuments`), construire `sources` avec cette fonction et les rôles, le passer à
  `expectedDocumentRows`, puis citer `providedIds[0] ?? openCarrierIds[0]` à tous les niveaux, en retirant la branche `several`.

Raison : un seul choix du porteur (celui de l'écran), sans seconde règle. En attendant, la fenêtre ne cite aucun porteur quand
plusieurs portent un document à preuve exigée.

## Phrases du guide pour la coordination

Guide 05 (`docs/guide/05-phases-jalons.md`, tenu par j2b), à la fin de la section « Décider un jalon » :

> Pour demander la décision à la personne qui décide, **Préparer la demande de décision…** (sous le jalon, sur un point de validation
> qui a un décideur, ou à la clôture) prépare un message prêt à copier : destinataire, jalon, documents et version à transmettre,
> preuve exigée et ce qui manque. Rien n’est envoyé ni enregistré ; voir le [chapitre 15](15-communications.md). Si personne n’est
> nommé au rôle décideur, l’écran dit « Nommez le décideur dans « Rôles du projet » ».

## Questions pour le propriétaire

Aucune nouvelle question bloquante. Les choix ci-dessus sont réversibles.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; le collage dans Outlook, Teams ou une autre messagerie n'est pas essayé.
- Pas de suivi de la demande (D-290 Q19) : la personne doit se souvenir qu'elle l'a envoyée.
- Le manque « visa avec réserves » de j2b, s'il vient du texte des prérequis du noyau, sera repris par le message après intégration.
  Les sections « à rédiger » de j2b ne viennent que de l'écran « Documents à fournir », pas des prérequis du noyau : le message **ne les
  reprend pas** (à rejouer après intégration : `mandat-j3b-demande-decision` e2e et unit-web).
- Plusieurs éléments qui portent un document à preuve exigée : aucun n'est cité (renvoi à « Documents à fournir ») tant que le passage
  ci-dessus n'est pas fait.
- **N8** : un élément dont la sorte a perdu le trait « document » (changement de méthode) est cité « pas de fichier géré dans Project
  OS », sans version, même s'il avait des versions avant ; aucun code de plus (limite écrite à la demande de la coordination).

## Relance 1 (moment C de la vague 4)

Consigne : `docs/chantiers/mandat-autonomie/consignes/j3b-relance1.md` (révision `4fda044c2` de `claude/mandat-autonomie-cp`), relecture
de la tête `f53d6ca97`. Branche du mandat non fusionnée.

| Point | Correction | Preuve |
|---|---|---|
| **B1** clôture « rien ne manque » alors que des étapes ne sont pas passées | `closureRequestTarget` (export de `ClosurePanel.tsx`) ajoute `PHASES_FIRST_NOTE` (phrase existante, non récrite) dans `extraMissing` tant que `phasesComplete` est faux ; `missingTexts` le lit | unit-web « B1 » ; e2e : parcours de clôture (étape non passée, message qui le dit, jamais « Aucun prérequis non rempli ») ; mutations M9, M10 |
| N2 fenêtre de clôture montée deux fois | montée quand la lecture de **cette** ouverture est arrivée (`expected.data.open === requesting`), jamais d'après `loading` ; une relecture après un avis garde la donnée et la fenêtre | e2e : format « Texte brut » gardé après une écriture du projet ; mutation (retour à `!loading`) : e2e rouge (« toBeChecked » échoue) |
| N3 même porteur que « Documents à fournir » | déclaration simple : statut du noyau comme l'écran ; preuve exigée : un seul porteur cité, plusieurs : aucun (« voyez « Documents à fournir » ») ; passage demandé ci-dessus ; titre d'essai corrigé | unit-web « porteur cité » ; mutation M12 |
| N5 phrase en double | `missingPointsText` (DecisionRequestDialog) seule source, employée par `PhasesTab` | unit-web « une seule source » |
| N6 bouton d'export | libellé exact `Exporter une copie (<extension>)…` (`identicalCopyExtension` de la version courante), seulement pour une version intacte ; guide 15 | unit-web « bouton d’export » ; mutation M13 |
| N7 aperçu | « Objet : … » au seul format mail ; Teams : texte copié ; Word : HTML du noyau (comme `CommunicationsTab`) | unit-web « aperçu fidèle » ; mutation M14 |
| N9 refus et panne | `FORBIDDEN` : document caché ; autre échec : référence citée, « version non lue » ; guide 15 : référence et version cachées, nom de la méthode possible dans « Ce qui manque » | unit-web « panne de lecture » ; mutation M11 |
| N10 signature | « À compléter dans le texte copié : Auteur. » (`rendered.missing`) | unit-web « signature absente » ; mutation M15 |
| N1 lectures | essai étendu à `ClosurePanel.tsx`, `PhasesTab.tsx`, `use-current-person.ts` : méthodes exactes de chaque fichier ; celles du chemin de la demande sont des lectures au catalogue | unit-web « aucune écriture, aucun envoi » |
| N4 note | section « Limites » corrigée (sections « à rédiger ») | — |
| N11 nom exporté | `neutralize` renommé `neutralizeBraces` | typecheck |
| N8 | limite écrite, sans code | — |

Mutations de la relance (une à la fois, restaurées) : M9 étapes non passées non reprises (1 rouge) ; M10 `extraMissing` ignoré (1) ;
M11 panne présentée comme refus (1) ; M12 porteur choisi sans les faits (1) ; M13 export pour une version non intacte (1) ; M14 objet
affiché pour tous les formats (1) ; M15 « à compléter » non montré (1) ; fenêtre de clôture montée d'après `loading` (e2e rouge).
Mutations de la livraison rejouées sur le code de la relance : écriture ajoutée à la copie (3 rouges), libellé du rôle (4), message sans
personne nommée (1), document non lu inclus, noyau (2) et écran (1), version validée à la place de la courante, écran (2) et noyau (2),
neutralisation retirée (1).

Commandes et résultats (Linux) :
- `npx vitest run tests/unit/mandat-j3b-message.test.ts tests/unit-web/mandat-j3b-demande-decision.test.ts` : 23 sur 23.
- voisins de la consigne (29 fichiers : `mandat-j3-*`, `mandat-l2-preuve-jalon`, `communications`, `phase-roles`, `aud-5-*`, `aud-7-*`) :
  195 essais verts.
- `npm run typecheck` : vert ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` : aucun chevauchement.
- e2e (application reconstruite) : `mandat-j3b-demande-decision` (2, dont le parcours de clôture), `mandat-j3-go-mep`, `mandat-l2-preuve-jalon`,
  `phase-roles`, `communications`, `aud-3-communications`, `mandat-l3-1b-communications` et les 24 parcours qui passent par « Étapes et
  jalons » ou « Clôturer le projet » : 73 sur 73.

Commit de la relance : `d4c2434bce5c27f0d5381f664ad52ae811f2379d` (code, essais, guide 15, note) ; puis le commit de cette ligne (tête de la branche).
