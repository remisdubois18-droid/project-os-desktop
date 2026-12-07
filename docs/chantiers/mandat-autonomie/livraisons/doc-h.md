# Livraison — tranche Doc-H (D-288, lot 2, vague 2) : comparer et fusionner deux versions natives d'un livrable (S15-b)

Branche `claude/mandat-doc-h`, base `7a2401a84`. Ligne du registre visée : S15-b.
Statut : **livré** sous Linux, sur l'application construite, dans un espace individuel et en espace d'équipe (accès limité, API) ;
Word réel, Windows et deux postes réels restent à essayer (voir « Limites »).

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Page du document → **Modifier dans Project OS** (Doc-A) : il complète son brouillon.
2. Un autre auteur enregistre une version entre-temps : **Enregistrer comme version N** est refusé (Doc-A, inchangé), le brouillon
   reste à l'écran.
3. Nouveau bouton du refus : **Comparer et fusionner**. La dernière version est relue en blocs (`documents.readNative`) et comparée
   au brouillon, à partir de la version d'où part le brouillon, **bloc par bloc** (puis ligne par ligne et cellule par cellule dans
   un tableau). Chaque bloc porte son état : « Identique », « Repris de mon brouillon », « Repris de la version N », « Fusionné
   (lignes distinctes) », « Passage verrouillé gardé tel quel », « Retiré dans … » ; un résumé compte chaque état et les conflits.
4. Un bloc (ou une ligne, ou une cellule) changé des deux côtés est un **conflit** : les deux contenus sont montrés, aucun bouton
   n'est coché ; **Enregistrer la fusion comme version N+1** reste grisé (« Reste k choix à faire : rien n'est choisi à votre
   place ») tant que chaque conflit n'est pas tranché (**Garder mon brouillon**, **Garder la version N**, et pour deux ajouts au même
   endroit **Garder les deux**).
5. **Enregistrer la fusion comme version N+1** : nouvelle version DOCX par `documents.saveNativeVersion` (version de départ = la
   version arrivée, qui reste intacte, comme les précédentes) ; note « Modifiée dans Project OS — Fusion de mon brouillon (à partir
   de la version M) et de la version N[ — note saisie] ».
6. Si une autre version arrive **pendant** la fusion : refus (rien d'écrit), **Comparer de nouveau avec la version N+1** relance la
   comparaison avec le même brouillon. **Revenir à mon brouillon** referme la comparaison ; les choix du refus de Doc-A (**Voir la
   version N**, **Enregistrer mon brouillon comme version N+1**, **Abandonner mon brouillon**) restent proposés.

## Règle (une seule implémentation : `src/core/documents/native-merge.ts`)

- **Repérage** : le brouillon est repéré dans la version de départ par ses rangs `from` (blocs et lignes de tableau) ; la version
  arrivée l'est par la plus longue suite commune de `node-diff3` (`diffIndices`, bibliothèque déjà utilisée, MIT), puis, dans chaque
  écart, par l'appariement croissant des blocs de même genre (même libellé pour un champ) les plus proches (part commune en tête et en
  queue).
- **Décision par bloc, par ligne, par cellule** : `mergeMinutesSections` de `src/core/meetings/merge.ts`, **importée telle quelle**
  (non modifiée, non recopiée), appelée avec une section unique : un côté inchangé → l'autre ; même changement → gardé une fois ;
  lignes distinctes d'un texte simple → fusion `node-diff3` ; sinon conflit. Un bloc mis en forme, à valeur reliée, un tableau ou un
  passage verrouillé est comparé comme une ligne unique (repris d'un côté ou en conflit, jamais coupé). Un tableau changé des deux
  côtés : colonnes (même largeur exigée, sinon conflit du tableau entier), puis lignes (ajouts, suppressions), puis cellules.
- **Ajouts et suppressions** : d'un seul côté → repris ; ajouts différents au même endroit → conflit à trois choix ; supprimé d'un
  côté et modifié de l'autre → conflit.
- **Passages verrouillés** : jamais fusionnés ni proposés au choix ; celui de la version arrivée est toujours gardé à l'octet (une
  fois) ; une suppression par la version arrivée fait foi (le brouillon ne peut pas modifier un passage verrouillé).
- **Valeurs reliées** : un bloc repris du brouillon garde son rang dans la version arrivée (donc son lien) seulement si ce bloc y est
  identique à celui de départ ; repris au terme d'un conflit, il est réécrit **sans rang** : le lien est retiré, jamais rattaché à
  un autre texte (règle « jamais deviné » de Doc-A).
- Passage de `merge.ts` : la fonction s'arrête au premier conflit et traite une section absente comme un conflit (structure). Elle
  convient telle quelle appelée bloc par bloc ; la structure (ajouts, suppressions) est traitée dans `native-merge.ts`. Aucun
  changement demandé (voir « Points ouverts »).

## Fichiers

- `src/core/documents/native-merge.ts` (nouveau) : `mergeNativeVersions`, `missingChoices`, `nativeMergeEdits`.
- `src/renderer/features/documents/NativeMergePanel.tsx` (nouveau) : écran de comparaison et de fusion.
- `src/renderer/features/documents/NativeEditor.tsx` : bouton **Comparer et fusionner** dans le refus ; `draftEdit` (demande d'un
  bloc du brouillon, extraite de `nativeEdits` sans changement de sortie) ; `draftForMerge` (brouillon comparé).
- `docs/guide/08-documents-modeles.md` : un paragraphe sous « Modifier dans Project OS ».
- Essais : `tests/unit/mandat-doc-h-fusion.test.ts`, `tests/integration/mandat-doc-h-fusion.test.ts`,
  `tests/e2e/mandat-doc-h-fusion.spec.ts`.
- Aucun contrat touché (`src/core/contracts/api/*` inchangé), aucune migration, aucune bibliothèque nouvelle.

## Choix de la session, à confirmer

1. **Point d'entrée** : la comparaison s'ouvre depuis le refus d'un brouillon (seul cas où les trois côtés sont connus sans
   provenance enregistrée). Comparer deux versions **déjà enregistrées** depuis la liste des versions (`DocumentView.tsx`, non
   attribué) demanderait de connaître leur version commune : la note « à partir de la version M » n'est qu'un texte. Non construit.
2. **Côté de départ** : le résultat se rend par rapport à la version arrivée (`baseVersion` = `sourceVersion` = N) : ses blocs repris
   sont gardés à l'octet, ce qui préserve tout ce que Project OS ne sait pas réécrire.
3. **Conflit après « Garder mon brouillon »** : bloc réécrit sans rang (valeur reliée retirée). Réversible : la version arrivée reste.
4. **Ajouts au même endroit** : « Garder les deux » met mon ajout avant le sien.
5. **Q1 (non répondue)** : la fusion ne couvre que les DOCX lisibles en blocs ; une version arrivée non lisible en blocs (autre
   format, trop grosse) est dite, aucune fusion proposée.

## Vérifications exécutées (Linux, 2026-12-07)

- **Rouge d'abord** sur une copie de la base `7a2401a84` (essais copiés seuls) : vitest `tests/unit/mandat-doc-h-fusion.test.ts`
  et `tests/integration/mandat-doc-h-fusion.test.ts` → 2 fichiers en échec (module `native-merge` absent) ; build puis e2e
  `tests/e2e/mandat-doc-h-fusion.spec.ts` → échec à l'étape 4 : le refus de Doc-A s'affiche, aucun bouton « Comparer et fusionner »
  (les étapes 1 à 3 du parcours passent sur la base : le scénario est bien celui de Doc-A).
- **Vert** : vitest `mandat-doc-h-fusion` (unitaire 19, intégration 5), `documents-natif` (14, Doc-A), `meetings-merge` (règle
  réutilisée) : 4 fichiers, 49 essais verts ; `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ;
  `npm run lint:overlaps` (statique) : aucun chevauchement.
- **E2e** (build, `PROJECT_OS_REQUIRE_ACCESS=1`) : `mandat-doc-h-fusion.spec.ts` 2/2 (V3 fusionnée ; panne pendant la fusion puis
  V4) ; voisins `documents-natif-pv.spec.ts` 2/2, `documents.spec.ts` 3/3, `bao21-visa.spec.ts` 1/1 (7 réussis sur le même build,
  le second parcours Doc-H rejoué vert après la correction ci-dessous).
- **Mutations** (vitest, une à la fois, unitaire + intégration, restauration vérifiée par `cmp`) : M1 conflit tranché d'office du
  côté du brouillon (3 rouges) ; M2 passage verrouillé mis au choix (2) ; M4 rang de départ gardé sur un bloc repris au terme d'un
  conflit (2, dont l'intégration : lien rattaché à un autre texte) ; M5 choix non exigé (4) ; M7 règle sans `node-diff3` (2).
  Hors vitest (essai lancé par un banc `esbuild` de la session) : M6 appariement sans proximité → l'essai de repérage rougit.
- **Panne** : version arrivée pendant la fusion → `CONFLICT`, versions inchangées (API et écran), nouvelle comparaison, V4.
  Choix manquant : aucune demande, bouton grisé. **Accès limité** (intégration, espace d'équipe) : un lecteur des documents lit les
  deux versions mais l'enregistrement de la fusion est refusé (`FORBIDDEN`) ; un compte sans le projet ne lit aucune des deux
  versions ni n'enregistre ; rien d'écrit. À l'écran, un compte sans droit d'enregistrer n'ouvre pas l'édition (Doc-A, CH-328),
  donc jamais la fusion.
- **Défaut trouvé par l'e2e et corrigé** : la remise à zéro des choix quand le brouillon change se déclenchait aussi à la simple
  relecture des mêmes versions (rafraîchissement après l'arrivée d'une version) : le bouton restait grisé. Les choix ne sont
  désormais remis à zéro que si le résultat de la comparaison change.

## Limites

- Word réel et Windows non essayés (Q12) ; deux postes réels non essayés (la concurrence est simulée par l'API sur un poste).
- Mise en forme dans un paragraphe : deux mises en forme différentes du même paragraphe sont un conflit (aucune fusion fine des
  passages).
- Comparaison de deux versions enregistrées sans brouillon : non (choix 1).
- Un paragraphe devenu verrouillé dans la version arrivée (par exemple stylé dans Word) apparaît comme retiré puis ajouté verrouillé :
  le passage verrouillé est gardé, le texte du brouillon est proposé au choix.

## Points ouverts pour la coordination

- Aucune ligne de `docs/CONTRACTS.md` § 8 (contrat inchangé). Aucun fichier non attribué touché.
