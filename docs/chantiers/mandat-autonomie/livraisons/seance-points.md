# Livraison seance-points — préparer la réunion de comité depuis un point, projeter un schéma, garder la pièce présentée (mandat D-288, vague 8, CH-368)

- Branche `claude/mandat-seance-points`, base `5e40bbc290206923873307c606a75af15d54bc79` (branche `claude/mandat-autonomie-cp`).
- Consigne : `docs/chantiers/mandat-autonomie/consignes/seance-points.md` ; cadrage `cadrage/v8-inventaire-lots2.md` (V8-seance-points).
- Décisions de rattachement : D-42 (supports de séance), D-288 (mandat), D-289 Q4 (poste seul ; « invités » hors V1).
- UC : UC-29 (préparer), UC-30 (tenir la séance), UC-34 (suites de la séance).
- **Statut : livré** sur la branche (à intégrer et revérifier sur le produit assemblé par la coordination). L2bis-E1 reste
  **partiel sur un point** : la provenance d'un élément saisi est une note de son point, pas une donnée vérifiée par le service
  (voir « Choix à confirmer » 3 et « Questions pour le propriétaire »).

## Ce que le chef de projet peut faire

Depuis un point d'avancement, il prépare en un clic la réunion de comité : la réunion est choisie (ou créée), les décisions
attendues sont à l'ordre du jour et les pièces du point sont jointes à leur version. En séance, il projette aussi un schéma du
projet, et un élément saisi pendant la projection d'une pièce garde la pièce et la diapositive présentées.

## Lignes couvertes

| Ligne | Livré | Preuve (U unit-web, I intégration, E e2e) |
|---|---|---|
| L2bis-A1 (entrée Points) | « Préparer la réunion de comité… » sur chaque point (onglet « Points d'avancement ») → onglet « Réunions » ouvert par `showTab('meetings', { reportId })` (modèle l3-1b, `reports` n'importe rien de `meetings`) → fenêtre « Préparer la réunion de comité » : prochaine réunion de comité à venir proposée, sinon « Nouvelle réunion » (objet « Comité — point du JJ/MM/AAAA », date, type) → décisions attendues à l'ordre du jour (`decisionsToAdd`, b4) et pièces du point (figées, ajoutées après, éditions diffusées) jointes à **leur version du point** (`attachDocumentVersion`, b4, contrôle d'empreinte) ; pièce altérée, sans version, illisible pour le compte ou déjà jointe (même empreinte) : dite, passée ; la réunion s'ouvre à « Préparation », le point déjà choisi dans le Dossier de séance | U (8 essais) ; E parcours 1 et 2 |
| L2bis-D4 (schémas natifs) | Console de séance : groupe « Schémas du projet » (`documents.listDiagrams`, mêmes droits ; non archivés, avec version) ; version rangée relue (`documents.readDiagram`), dessinée par le SVG du noyau (`diagramSvg`, celui de l'export PNG), ouverte comme une image d'une page par la visionneuse de séance (`DeckSession.openImage`), « Version N présentée », écran public en JPEG | U (3 essais) ; E parcours 1 (console et écran public) |
| L2bis-E1 (`QuickObjectDialog`) | « Saisir un élément… » pendant la projection d'une **pièce de la réunion** : la pièce et la diapositive à l'ouverture du formulaire sont dites dans la fenêtre puis notées sur le point de l'élément : « Saisi pendant la projection de « … », diapositive n — empreinte xxxxxxxxxxxx. » (mêmes mots que la vue « Version présentée » de b4) ; nouvel essai après une coupure : seule l'étape manquante est rejouée ; sans projection, ou schéma / document du projet non joint : rien n'est noté | U (4 essais) ; E parcours 1 (diapositive 2 gardée) et 2 (aucune note) |
| Suite B-1 (table des touches) | `DocumentViewer.tsx` n'a plus de table propre : `viewerKeyPage` lit `slideKeyCommand` et `pageAfter` de `deck-session.ts` (mêmes pages pour les six touches ; « B » et « . » ne tournent aucune page) | U (1 essai, dont garde sur la source) |

Non couvert : « données du projet » projetées (partie de L2bis-D4 hors consigne) ; diaporama du point joint d'office (il reste le
geste « Joindre le diaporama du point », fenêtre d'enregistrement, choix 2) ; accès limité en espace d'équipe simulé (aucune méthode
neuve, aucune lecture nouvelle : les lectures passent par `documents.get`, `documents.listDiagrams`, `documents.readDiagram`,
`report.get` existants sous les droits du compte ; aucun parcours à deux comptes joué).

## Changements visibles

- Points d'avancement : bouton « Préparer la réunion de comité… » sur chaque point (méthode avec un type de réunion, projet modifiable).
- Réunions : fenêtre « Préparer la réunion de comité » ; message de résultat (décisions ajoutées, pièces jointes, pièces non jointes et
  leur motif) ; la réunion préparée s'ouvre, son Dossier de séance positionné sur le point.
- Tenue › Diapositives : groupe « Schémas du projet » dans « Présentation ».
- Saisir un élément : ligne « Pièce présentée : « … », diapositive n. Elle sera notée avec l'élément… » ; note sur le point de
  l'élément créé (visible dans la Tenue et reprise par le compte rendu comme toute note de point) ; message de succès qui le dit.
- Visionneuse de documents : aucune différence de comportement (même table, mêmes pages).
- Guide 09, § Préparer une réunion : un paragraphe.

## Contrat, migration, droits

Aucun contrat (`src/core/contracts/**` intact), aucune migration, aucune méthode ni entrée de droit nouvelle. Aucun fichier backend
touché. Aucune bibliothèque nouvelle. Aucune feuille de style touchée.

## Règles réemployées (une seule implémentation)

- b4 : `decisionsToAdd`, `attachDocumentVersion` (appelées par `prefillFromReport`), `presentedNow`/`rememberPresented` (étendues
  sans changer la forme envoyée à « Proposer… » : `presentedPiece` lit la même mémoire).
- b1 : `slideKeyCommand`, `pageAfter` (seule table des touches).
- Schémas : `diagramSvg` du noyau, le même dessin que `features/diagrams/png-export.ts` (lu, non modifié ; non importable depuis
  `meetings` par la garde des frontières) ; rendu par `DeckSession.openImage` existant.

## Fichiers modifiés

- `src/renderer/features/reports/ReportsTab.tsx` (`prepareMeetingFromPoint`, `PrepareMeetingAction`).
- `src/renderer/features/meetings/MeetingsTab.tsx` (`committeeMeetingType`, `nextCommitteeMeeting`, fenêtre de préparation).
- `src/renderer/features/meetings/PreparationPanel.tsx` (`reportPieces`, `prefillFromReport`, `prefillSentence`,
  `requestSeanceReport` / `peekSeanceReport` / `takeSeanceReport`).
- `src/renderer/features/meetings/SlidesPane.tsx` (`projectSlideDocuments`, `loadDiagramImage`, source `diagram`, `presentedPiece`,
  `presentedNote`).
- `src/renderer/features/meetings/QuickObjectDialog.tsx` (`createQuickObject`, provenance).
- `src/renderer/components/viewer/DocumentViewer.tsx` (`viewerKeyPage`).
- `docs/guide/09-reunions-enregistrements.md` (un paragraphe).
- Essais neufs : `tests/unit-web/mandat-seance-points.test.ts`, `tests/e2e/mandat-seance-points.spec.ts`.
- Cette note.

## Commandes exécutées et résultats

- Historique : `git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` réussi.
- Rouge sur la base (essais seuls) : unit-web `mandat-seance-points` **16 échecs sur 16** ; e2e `mandat-seance-points.spec.ts`
  sur une copie de la base construite (`git worktree add`, `node scripts/build.mjs`) **2 échecs sur 2** (bouton absent).
- Vert sur la branche : unit-web `mandat-seance-points` 17/17 (après reprise) ; e2e `mandat-seance-points.spec.ts` 2/2 (rejoué après
  reprise avec `mandat-b4-dossier-seance` et `bao-7-meteo` : 5/5).
- Voisins unitaires et unit-web (`mandat-b1*`, `mandat-b4*`, `mandat-l3-4*`, `meetings*`, `bao-7*`, `reports*`, visionneuse, schémas) :
  44 fichiers, **469/469**. Un premier passage a montré 2 échecs dans `tests/unit-web/bao-7-meteo-ecrans.test.ts` (contexte d'essai sans
  méthode) : corrigé dans le bouton (absent quand la méthode n'est pas connue), puis vert.
- Intégration voisine (`mandat-b4*`, `mandat-l3-4*`, `meetings*`) : 13 fichiers, **95/95** (backend inchangé).
- Essais qui lisent les guides (`tests/unit`, `tests/unit-web` citant `docs/guide`) : 30 fichiers, 404/404.
- e2e voisins sur l'application reconstruite : `mandat-seance-points`, `mandat-b1-console`, `mandat-b4-dossier-seance`, `meetings-slides`
  (LibreOffice réel), `meetings-public-screen`, `meetings-slide-page`, `meetings`, `scr-seance-compte-rendu`, `w3-3-reunion-assistee`,
  `mandat-l3-4-situation-31`, `mandat-l3-4b-edition-diffusee`, `bao-7-diaporama`, `bao-7-meteo`, `b1-visionneuse` : **29 réussis,
  1 ignoré** (`b1-visionneuse` « LibreOffice absent », à lancer avec sa variable, branche existante).
- `npm run typecheck` vert ; `npm run lint:boundaries` « conformes » ; `npm run lint:overlaps` « aucun chevauchement trouvé ».

## Mutations (une à la fois, essai rouge, puis restauration)

| Mutation | Résultat |
|---|---|
| M1 pièce présentée perdue (`createQuickObject` ne note plus) | unit-web 2 échecs |
| M2 dossier vide (aucune pièce du point jointe) | unit-web 2 échecs |
| M3 schémas non proposés (`diagrams: []`) | unit-web 1 échec |
| M4 doublon joint (empreinte déjà jointe ignorée) | unit-web 1 échec |
| M5 nom de la pièce perdu dans la mémoire de projection | unit-web 1 échec |
| M6 réunion annulée ou terminée proposée (reprise R4) | unit-web 1 échec |
| M7 droits de la réunion ignorés (reprise R3) | unit-web 1 échec |

## Commits

- `faa7dfd79b674b6a02a414d926c216d1a07d29ff` — étape 1 (A1).
- `a6e11e37f1ad980679bc04b053cee3e678dabf1c` — étape 2 (D4, table des touches).
- `912095c55935c94e46e1e3f2d278834d8c792be1` — étape 3 (E1, e2e, guide).
- Note de livraison, puis reprise après relecture : voir l'historique de la branche (deux derniers commits).

## Reprise après relecture indépendante (agent en lecture seule, sans mes conclusions)

| Réserve | Verdict | Suite |
|---|---|---|
| R1 note de livraison absente | Juste au moment de la relecture | Note écrite et poussée (`seance-points.md`) |
| R2 la provenance entre dans le compte rendu sans être dite | Juste | Dit dans le guide 09 et ci-dessous (choix 3) ; conservé : la trace « version présentée » a sa place dans le compte rendu, et la note reste modifiable |
| R3 droits de la réunion ignorés (`editable`) | Juste | `prefillFromReport` lit `editable` : sans droit sur l'ordre du jour, aucune décision ; sans droit sur le contenu, aucune pièce ; chaque cas dit (`refused`) ; essai et mutation M7 |
| R4 réunion annulée ou terminée proposée | Juste | `stillOpen` (catégorie ni `done` ni `cancelled`) pour la proposition et la liste ; essai et mutation M6 |
| R5 clic avant le chargement des types | Juste | « Préparer la réunion » désactivé tant que `meetings.config` n'a pas répondu |
| R6 nouvel essai : objet, date, type changés ignorés | Juste | Après création, les champs sont figés et la fenêtre dit « La réunion R-n a déjà été créée par l'essai précédent : elle est reprise telle quelle. » |
| R7 guide : « s'ouvre à l'étape Préparation » non garanti (réunion tenue) | Juste | Phrase du guide corrigée (« La réunion s'ouvre, le point déjà choisi dans son Dossier de séance ») |
| R8 bouton visible pour un compte sans droit sur les réunions | Partiellement | Non retenu : en V1 (D-289) un seul compte ; le bouton suit le modèle de « Préparer le rapport » (sans contrôle fin), le serveur refuse et la fenêtre le dit |
| R9 textes (« ses pièces jointes » ambigu, « Prérempli ») | Juste | Corrigés |
| R10 nouvel essai de la fenêtre et réunion existante proposée non couverts de bout en bout | Juste en partie | La réunion existante est choisie dans l'e2e de panne (seconde préparation, aucun doublon) ; le nouvel essai après échec partiel de la fenêtre reste couvert par lecture seulement (limite) |

## Choix de la session, à confirmer

1. **Réunion « de comité »** : la méthode n'a pas de notion de comité. La fenêtre propose par défaut le premier type de réunion dont la
   clé ou le libellé contient « comité » (accents et casse ignorés), et la prochaine réunion datée à venir de ce type ; sinon « Nouvelle
   réunion ». Simple valeur par défaut : la personne choisit la réunion (toute réunion à venir est listée) et le type. Réversible.
2. **Diaporama du point non joint d'office** : il passe par la fenêtre d'enregistrement (choix 3 de b4) ; le point est positionné dans
   le Dossier de séance, « Joindre le diaporama du point » reste un geste. Une **édition diffusée** du point (l3-4b), elle, est une
   version d'un document et est jointe d'office comme les autres pièces.
3. **Provenance d'un élément saisi = note de son point** (API existantes, aucun contrat) : pas d'événement du journal ni de vérification
   par le service, à la différence des propositions (b4, `meetings.proposal_presented`). Gardée dans la réunion (lue par ses lecteurs,
   qui voient déjà ses pièces) plutôt qu'en commentaire de l'élément (un lecteur de l'élément qui ne lit pas la réunion aurait reçu le
   nom d'une pièce de la réunion). La note est modifiable par la personne. **Elle est reprise par le compte rendu** (comme toute note
   de point, `src/core/meetings/minutes.ts`) : changement visible du compte rendu d'une réunion où l'on saisit pendant une projection.
4. **Pièce gardée = celle de l'ouverture du formulaire** (dite dans la fenêtre), et non celle au moment d'« Enregistrer » ; « Proposer… »
   (hors tranche) lit, lui, au moment de l'envoi.
5. **Schéma ou document du projet projeté** : aucune provenance (choix 1 de b4 conservé) ; joindre d'abord la version au dossier.
6. **Pièces du point** : jointes à la version du jour du point (et non à la version courante) ; une version disparue est dite
   « la version N n'existe plus ».

Questions du suivi touchées : Q12 (matériel, voir limites). Aucune autre.

## Passages demandés à la coordination

- `docs/CONTRACTS.md` § 8 : rien (aucun contrat).
- `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (CH-368) : fonctions « préparer la réunion de comité depuis un point »
  (`ReportsTab.tsx` bouton, `MeetingsTab.tsx` fenêtre, `PreparationPanel.tsx` `prefillFromReport`), « schémas projetés en séance »
  (`SlidesPane.tsx`), « provenance d'un élément saisi en séance » (`QuickObjectDialog.tsx`), « table des touches unique » (déjà B-1).
- Pour fermer L2bis-E1 côté service (si le propriétaire le veut, voir questions) : méthode neuve `meetings.notePresented`
  `{ meetingId, itemId, presented }` dans `meetings/service.ts` qui réemploie `presentedSource` et écrit un événement
  `meetings.item_presented` (ajout seul) ; entrées de `catalog.ts`, `partial-write.ts`, `domains.ts`, `profiles.ts`,
  `recovery-fields.ts` (P-6) ; les essais de totaux des droits (`equipe-droits-s2b-totaux` et voisins) changeraient. Non fait ici.

## Phrases du guide pour la coordination

Guide 04 (`docs/guide/04-*.md`, § « Points d'avancement », tenu par suites-libelles pendant la vague), à la suite des boutons d'un point :

> **Préparer la réunion de comité…** ouvre l'onglet « Réunions » sur ce point : choisissez la réunion de comité à venir (ou une
> nouvelle réunion) ; ses décisions attendues sont ajoutées à l'ordre du jour et ses pièces jointes au dossier de séance, à leur
> version du jour du point. Voir le guide 9, « Préparer une réunion ».

## Questions pour le propriétaire

1. Provenance d'un élément saisi en séance : une note du point suffit-elle, ou faut-il une trace du service comme pour les propositions
   (méthode neuve, droits P-6) ? Choix prudent retenu : la note (réversible, aucun contrat).
2. Faut-il une notion de « réunion de comité » dans la méthode (type marqué), plutôt qu'une reconnaissance par le nom ? Choix prudent :
   valeur par défaut par le nom, toujours modifiable.

## Limites

- **Q12** : aucun poste Windows, ni vidéoprojecteur, ni fichier Office réel joué ; écran public observé dans l'application assemblée
  sous Linux (fenêtre réelle d'Electron, sans second écran physique).
- Grands schémas : rendus à 1 280 points de large (hauteur bornée à 6 000) comme les images ; le texte très fin d'un très grand schéma
  peut être peu lisible à l'écran public (le PDF du schéma reste possible en pièce jointe).
- Accès limité : aucune lecture nouvelle ; aucun parcours d'équipe à deux comptes joué pour cette tranche.
- La note de provenance est du texte du point : elle peut être modifiée ou effacée par la personne.
- Nouvel essai de la fenêtre « Préparer la réunion de comité » après un échec partiel (réunion créée, préremplissage coupé) : non joué
  en essai (lecture du code et relecture seulement).
