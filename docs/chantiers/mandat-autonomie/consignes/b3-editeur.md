# Consigne de la tranche b3-editeur (mandat D-288, éditeur du diaporama de comité, partie 2, vague 11)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/b3-editeur.md`. Taille : M (deux étapes, un commit chacune). Registre : CH-387.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-b3-diaporama, partie « éditeur » ; écarts L2bis-B1, B7). Partie 1 livrée : b3-notes
  (vague 10, notes, frise, graphique, photo, schéma, titre en espace réservé), lis sa note `livraisons/b3-notes.md`. Cette consigne prévaut.
- Choix de la coordination (réversible) : le diaporama diffusé d'un point est déjà un document versionné du projet (l3-4b) et se corrige
  dans l'éditeur des présentations (deck-doc-g, `SlideTextEditor.tsx`). L'éditeur se complète donc là, pas dans un second éditeur.
  La charte `.potx` (B2) reste exclue.

**Tranches parallèles (vague 11).** heures (CH-385), r4-propositions (CH-386), b3-editeur (CH-387), x-c-connecteurs (CH-388),
natif-vues (CH-389), jalon-ferme (CH-390) : fichiers deux à deux disjoints. tablettes-e2e (CH-391) viendra après leur intégration. Ne
touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 11 »). Rappel du propriétaire
(2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de
l'application (`src/backend`). Rien n'est encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères

1. **Diapositives (L2bis-B1).** Dans « Modifier dans Project OS » d'une présentation (diaporama diffusé ou PPTX reçu), Claire réordonne,
   duplique ou retire une diapositive ; chaque enregistrement est une nouvelle version, la précédente reste intacte à l'octet. Une
   diapositive qui porte une partie que Project OS ne sait pas recopier sans perte (média lié, contrôle, partie inconnue) est montrée
   « verrouillée » pour la duplication, avec son motif.
2. **Cellules (L2bis-B7).** Vérifie que les cellules de tableau d'un diaporama diffusé se modifient (voie deck-doc-g) ; complète
   seulement ce qui manque.
3. **Choix du diaporama gardés.** Les choix « Notes et images du diaporama… » d'un point (b3-notes) sont gardés avec le point, d'une
   ouverture à l'autre, et un point diffusé garde ceux de sa diffusion. Choix provisoire de la coordination, en attente de la réponse du
   propriétaire (question 1 de b3-notes) : écris-le à part (un commit) pour qu'il se retire seul si la réponse est non.

## 2. Fichiers attribués

- `src/core/presentations/` (dont `slide-text.ts`, `deck-build.ts`), `src/backend/modules/documents/pptx.ts`,
  `src/renderer/features/documents/SlideTextEditor.tsx`.
- `src/backend/modules/reports/service.ts`, `migrations.ts` du module rapports (ajout seul), contrat `src/core/contracts/api/reports.ts`
  (ajout seul ; seule tranche), `src/renderer/features/reports/ReportsTab.tsx`.
- `docs/guide/08-documents-modeles.md` (présentations) ; phrases du guide 04 dans ta note. Essais neufs `mandat-b3-editeur*`.
- Le contrat `documents.ts` n'est pas à toi : si une méthode neuve semble nécessaire, demande-la dans ta note (passage de la
  coordination, avec ses droits) plutôt que de l'écrire.

## 3. Règles

- Une diapositive retirée ou dupliquée met à jour **toutes** les relations (`presentation.xml`, `_rels`, `[Content_Types].xml`, notes,
  médias partagés) ; un paquet relu par python-pptx et ouvert par LibreOffice en essai d'intégration.
- Une nouvelle migration a son empreinte posée par la coordination : donne-la dans ta note.

## 4. Recette

Unitaire des opérations sur le paquet (ordre, duplication avec notes et images, retrait, refus motivés), intégration (version 2 écrite,
version 1 intacte à l'octet, relecture python-pptx et LibreOffice), e2e : diffuser un point, réordonner et dupliquer dans l'éditeur,
rouvrir le point et retrouver ses notes. Voisins : `mandat-deck-doc-g*`, `mandat-b3-notes*`, `mandat-b2-diaporama*`, `bao-7-diaporama*`,
`mandat-l3-4b*`, `fmt-pptx*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
