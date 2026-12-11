# Consigne de la tranche x-c-connecteurs (mandat D-288, connecteurs : provenance, cause d'échec, fournisseur remplacé, vague 11)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/x-c-connecteurs.md`. Taille : M (deux étapes, un commit chacune). Registre : CH-388.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A13 ; S35-a, S35-c, S36-b). Lis aussi `livraisons/x-t-essais.md` (écart 1, S28) et
  `livraisons/envois.md`. Cette consigne prévaut.
- La coordination lève l'ordre « après B-6 » du plan : la messagerie (D-306) est faite par envois (vague 10).

**Tranches parallèles (vague 11).** heures (CH-385), r4-propositions (CH-386), b3-editeur (CH-387), x-c-connecteurs (CH-388),
natif-vues (CH-389), jalon-ferme (CH-390) : fichiers deux à deux disjoints. tablettes-e2e (CH-391) viendra après leur intégration. Ne
touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 11 »). Rappel du propriétaire
(2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de
l'application (`src/backend`). Rien n'est encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères

1. **Provenance lisible (S35-a).** Sur la fiche d'un élément repris d'un outil, Claire lit « Repris de <outil> le <date> » (et la référence
   externe quand elle existe), sans ouvrir le journal.
2. **Cause d'un échec (S35-c).** Après un échec de synchronisation, l'historique dit la cause en mots (connexion, droits, format, limite)
   et si elle est **temporaire** (« réessayez plus tard ») ou non ; un rejeu ne crée pas de doublon.
3. **Fournisseur remplacé (S36-b).** Avec deux fournisseurs simulés, Claire remplace l'un par l'autre ; les éléments déjà repris ne sont ni
   dupliqués ni perdus, et la provenance dit le nouveau fournisseur pour ce qui vient de lui.
4. **Ticket renommé (S28, écart 1 de x-t-essais).** Choix provisoire de la coordination, en attente de la réponse du propriétaire : après
   un rapprochement par le titre, Project OS retient le numéro du ticket, de sorte qu'un ticket renommé dans l'outil est retrouvé par son
   numéro, sans doublon. Écris-le à part (un commit) et remplace alors l'essai « écart constaté » de x-t-essais S28 par l'attente
   « retrouvé par son numéro, sans doublon » (ces deux essais te sont attribués pour cela).

## 2. Fichiers attribués

- `src/core/contracts/api/connectors.ts` (ajout seul ; seule tranche), `src/core/contracts/entities.ts` (provenance, ajout seul).
- `src/backend/modules/connectors/service.ts`, `src/backend/modules/imports/service.ts`, `src/core/imports/plan.ts` (`byExternal`).
- `src/renderer/features/connectors/SyncHistory.tsx`, `SyncPanel.tsx`, `src/renderer/features/projects/ItemEditor.tsx` (provenance).
- `tests/e2e/mandat-x-t-s28.spec.ts`, `tests/integration/mandat-x-t-s28.test.ts` (point 4 seulement). Phrases des guides 10 et 12 dans
  ta note. Essais neufs `mandat-x-c*`.

## 3. Règles

- CTRL-5 avec CF-FINALISATION (contrat `connectors.ts`) : vérifie le registre.
- Une cause d'échec se classe par une fonction pure, essayée sur chaque erreur connue des connecteurs ; une erreur inconnue reste
  « cause non reconnue », jamais devinée.
- Aucun secret ni texte de requête dans la cause montrée ou journalisée.

## 4. Recette

Unitaire du classement des causes, intégration avec deux fournisseurs simulés (échec temporaire puis rejeu, remplacement, ticket
renommé), e2e : lire la provenance sur la fiche et la cause dans l'historique. Voisins : `connectors*`, `imports*`, `mandat-x-t-s28*`,
`mandat-x-t-s35*`, `glpi*`, `sync*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
