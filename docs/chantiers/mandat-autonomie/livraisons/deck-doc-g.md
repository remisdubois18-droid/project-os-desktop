# Livraison deck-doc-g — diaporama diffusé puis corrigé dans Project OS (mandat D-288, vague 9, CH-373)

- **Statut : partiel.** Texte et cellule de tableau : livrés et prouvés sur l'application construite. Notes de l'orateur : prouvées sur un
  diaporama produit qui en porte (unitaire) ; **le diaporama d'un point n'en porte aucune**, donc le geste « corriger les notes » n'est pas
  possible sur une édition diffusée sans un passage hors de la tranche (voir « Passages demandés »).
- Base : `claude/mandat-autonomie-cp` à `6a8f3df1860e73a21479901aa3460b4e06a32912`. Branche : `claude/project-thread-blki01` (branche
  désignée par la session, COMMUN § 6).

## Ce que le chef de projet peut faire

Claire diffuse le point en diaporama (« Diffuser… », « Diaporama (PPTX) »), ouvre l'édition dans « Documents », choisit « Modifier dans
Project OS », corrige un titre, une puce et une cellule du tableau « Retards » sans PowerPoint, et enregistre une version 2. La version 1,
celle qui est rattachée au point, reste identique à l'octet au fichier diffusé.

## Hypothèse vérifiée (critère de la consigne)

**Question.** Les repères FMT-PPTX du diaporama généré verrouillent-ils ses paragraphes dans l'éditeur doc-g ?

**Résultat (vérifié).** Non pour l'écrivain lui-même : `buildDeck` (chemin de `report.exportDeck`, donc de « Diffuser… » en PPTX) ne pose
aucun repère. Les repères ne viennent que de la génération depuis un modèle importé (`drawingml.ts`, `pptx-divergence.ts`), voie que
« Diffuser… » n'emprunte pas. Chaque paragraphe produit est un seul passage d'une seule mise en forme : aucun verrou. Preuve : unitaire
`mandat-deck-doc-g.test.ts` (« aucun repère… », « aucun paragraphe verrouillé… »), e2e (aucun « verrouillé » dans le bandeau ni dans
l'éditeur).

**Défaut trouvé (relecture indépendante, puis vérifié).** Une **donnée** du point qui porte des caractères de repère (valeur collée depuis
une présentation repérée, dans un commentaire ou un titre d'élément) passait telle quelle dans le diaporama (`escapeXml` ne les retire
pas) ; l'éditeur verrouillait alors ce paragraphe (« valeur repérée pour la relecture des écarts »). **Corrigé à la source** dans
`deck-build.ts` : `clip` (passage obligé de tout texte écrit, notes et texte de remplacement compris) retire les repères par la règle
unique `stripMarkers`. Ces caractères sont invisibles : rien ne change à l'écran, ni dans ce que lit PowerPoint, ni dans le rendu exporté.
Rouge sur la base prouvé (worktree jetable de `6a8f3df18`, fichier d'essai seul : 1 échec sur 5), vert après.

## Lignes couvertes

| Ligne | Preuve | Couverture |
|---|---|---|
| L2bis-B7 (voie courte : cellules modifiables) | e2e `mandat-deck-doc-g.spec.ts` (cellule « Titre » du tableau « Retards »), unitaire | **couverte** sur une édition diffusée réelle |
| L2bis-B10 (voie courte : notes) | unitaire (notes d'un diaporama produit avec notes : lues, réécrites, relues) | **partielle** : le diaporama d'un point n'a pas de notes (`speakerNotes` jamais demandé par `exportDeck`) |
| T-PPTX sur un fichier produit par Project OS | unitaire (relecture et réécriture par `readNativeSlides` / `editNativeSlides`, seules les parties visées changent), e2e | **couverte** |
| Original intact à l'octet | e2e : empreinte du fichier diffusé = édition rattachée = V1, avant et après V2, V3, V4 | couverte |
| Panne : version concurrente | e2e : V3 de Marie pendant la seconde saisie de Claire ; refus dit, brouillon gardé, reprise en V4 depuis V2 (V3 gardée, non fusionnée) | couverte |
| Diaporama exporté avant la tranche | Un fichier produit par la base n'a de repère que si une donnée en portait ; sinon il est identique à l'octet à celui d'aujourd'hui (aucun autre changement de l'écrivain) et reste lisible et modifiable comme avant. Celui qui en porte reste lisible, la puce concernée restant verrouillée (comportement inchangé des fichiers reçus) | raisonnement + unitaire sur la règle |

## Changements visibles

- Un diaporama de point dont une donnée portait des caractères de repère invisibles ne les contient plus : la puce correspondante est
  modifiable dans Project OS. Aucun autre octet du paquet ne change pour un diaporama sans tels caractères (essais voisins `mandat-b2-*`,
  `mandat-l3-4*` et `mandat-l3-5*` verts sans retouche).

## Contrat et migration

Aucun changement de contrat, aucune migration.

## Fichiers modifiés

- `src/core/presentations/deck-build.ts` (en-tête, import de `stripMarkers`, `clip`).
- `tests/unit/mandat-deck-doc-g.test.ts` (nouveau, 5 essais).
- `tests/e2e/mandat-deck-doc-g.spec.ts` (nouveau, 1 parcours).
- Cette note.

## Commandes exécutées (Linux, conteneur)

| Commande | Résultat |
|---|---|
| Préparation COMMUN § 6 (+ complément de la coordination : `prepare-wasm`, ONE `--target wasm`, `bubblewrap`) | toutes réussies ; `prepare-access` a d'abord échoué (HTTP 429 Jackcess), réussi au second essai ; `bubblewrap` installé après `apt-get update` |
| `git cat-file -e 990da057^{commit}` | réussi (historique complet) |
| Essai rouge sur la base (worktree `6a8f3df18`, fichier d'essai seul) | 1 échec (donnée repérée), 4 réussis |
| `npx vitest run tests/unit/mandat-deck-doc-g.test.ts` | **5 réussis** |
| Voisins (`mandat-doc-g*`, `mandat-l3-4b*`, `mandat-l3-5*`, `mandat-b2*`, `fmt-pptx*`, `pptx*`, `slides*`, tout essai citant `buildDeck`, `exportDeck`, `reportDeckSlides`, `deck-build`, `slide-text`, `documents/pptx`) : unit, intégration, unit-web | **51 fichiers, 529 réussis, 1 ignoré** |
| `npx vitest run tests/unit/` | 794 fichiers réussis, 2 ignorés, **2 en échec** (`formats-matrix`, `formats-pieces` : lecteur ONE confiné, `bubblewrap` absent) ; après installation de `bubblewrap` : ces 2 fichiers **44 réussis, 1 ignoré**. Bilan : tout vert, 11 753 essais dont 55 ignorés |
| `npm run typecheck` | code 0 |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` : `mandat-deck-doc-g`, `mandat-doc-g-fichiers-recus`, `mandat-l3-4b-edition-diffusee`, `mandat-l3-5-point`, `mandat-l3-5b-porteur` | **8 réussis** |

## Mutations (une à la fois, restauration vérifiée)

| | Mutation | Essais devenus rouges |
|---|---|---|
| M1 | l'écrivain encadre chaque texte de caractères de repère | unitaire : 4 sur 4 (avant l'ajout du 5ᵉ) ; e2e : rouge (« verrouillé » dans le bandeau) |
| M2 | cadre des notes écrit `type="obj"` au lieu de `body` | unitaire : 2 |
| M3 | toute cellule de tableau tenue pour fusionnée (`slide-text.ts`) | unitaire : 2 |
| M4 | `clip` sans `stripMarkers` (le correctif retiré) | unitaire : 1 ; e2e : rouge (« verrouillé » dans le bandeau) |

## Reprise après relecture indépendante (agent en lecture seule)

Retenu :
- le geste nominal « Enregistrer comme version 2 » est maintenant joué ; la panne arrive pendant une seconde saisie (V3 de Marie, reprise
  en V4) ; le contenu de V4 est vérifié (faite depuis V2, V3 non fusionnée) ;
- l'essai « aucun repère » ne pouvait pas rougir : ajout d'un essai avec une donnée repérée, qui a trouvé le défaut corrigé ici ;
- paquet écrit par `packageBytes` du produit (plus de copie de l'écriture du zip dans l'essai) ; comparaison des noms de parties avant
  la comparaison par position ;
- notes absentes du diaporama d'un point et titre non reconnu : dits ci-dessous.

Non retenu : chaînes XML exactes dans les assertions (voulu : preuve que police et taille du produit sont gardées) ; libellés
« Diapositive 1, paragraphe 1 » (ils décrivent le comportement actuel, voir la limite sur le titre ; à revoir si le titre devient un
espace réservé).

## Choix de la session, à confirmer

1. Retirer les caractères de repère des données écrites dans un diaporama produit (invisibles, aucune perte de texte lisible).
2. Ne pas activer les notes de l'orateur du diaporama de point dans cette tranche (fichier non attribué, changement visible pour tous
   les diaporamas de point, essai `mandat-b2-diaporama` à reprendre).
3. Ne pas transformer le titre des diapositives produites en espace réservé « titre » (changerait ce que lit PowerPoint, interdit par la
   consigne).

## Passages demandés à la coordination

- **Notes de l'orateur du diaporama de point (B10, geste complet).** `src/backend/modules/reports/service.ts`, `exportDeck`, appel
  `reportDeckSlides({ … })` (l. 639 à la base) : ajouter `speakerNotes: true`, ou un paramètre facultatif de `report.exportDeck`
  (`src/core/contracts/api/reports.ts`, ajout seul) repris par « Diffuser… » (`diffuse-steps.ts`). Raison : sans notes dans le fichier,
  l'éditeur n'a rien à corriger (il n'ajoute pas de partie de notes, règle Doc-G). Effet : `tests/integration/mandat-b2-diaporama.test.ts`
  (l. 97-98, notes nulles exigées) à reprendre ; déjà signalé par `livraisons/b2.md`. Après ce passage, l'e2e de cette tranche peut
  ajouter la ligne « Notes de la diapositive 1, paragraphe 1 ».

## Phrases du guide pour la coordination

Guide 08 (tenu par doc-f), paragraphe sur « Modifier dans Project OS » d'une présentation, à ajouter :

> Un diaporama diffusé depuis un point d’avancement se corrige ici comme une présentation reçue : titres, puces et cellules de tableau
> sont modifiables ; chaque enregistrement fait une nouvelle version, et l’édition rattachée au point reste celle qui a été diffusée.

## Questions pour le propriétaire

- B10 : faut-il que le diaporama d'un point porte par défaut des notes de l'orateur (provenance et date des données), pour pouvoir les
  corriger ensuite dans Project OS ? Choix prudent retenu : non, en attendant (comportement actuel inchangé).

## Limites

- **Titre non reconnu** : les diapositives produites écrivent leur titre dans une zone de texte, pas dans un espace réservé « titre ».
  L'éditeur l'affiche donc « Paragraphe 1 » (libellé « Diapositive N, paragraphe 1 »), et PowerPoint ne voit pas de titre (mode plan,
  vérificateur d'accessibilité). La correction reste possible. À traiter avec V8-b3-diaporama (éditeur et charte).
- Notes : voir le statut et le passage demandé.
- Q12 : aucun poste Windows ni PowerPoint réel joué ; aucun fichier Office réel. Le zip produit est relu par l'adaptateur du produit
  seulement.

## Commits

- `b21dff9741942945b5b7a5b7ed38588762efe389` — code et essais.
- Commit de cette note : voir la tête de la branche.
