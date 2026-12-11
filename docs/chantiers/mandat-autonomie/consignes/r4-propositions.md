# Consigne de la tranche r4-propositions (mandat D-288, propositions typées par point, vague 11)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/r4-propositions.md`. Taille : L (deux étapes, un commit chacune). Registre : CH-386.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A4). Cette consigne prévaut.
- Décision : **D-289** (Q6 : l'assistant est facultatif, local de préférence). Tout ce qui est proposé reste une **proposition** : rien
  n'est écrit sans un geste humain. Sans assistant, le parcours manuel reste entier.

**Tranches parallèles (vague 11).** heures (CH-385), r4-propositions (CH-386), b3-editeur (CH-387), x-c-connecteurs (CH-388),
natif-vues (CH-389), jalon-ferme (CH-390) : fichiers deux à deux disjoints. tablettes-e2e (CH-391) viendra après leur intégration. Ne
touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 11 »). Rappel du propriétaire
(2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de
l'application (`src/backend`). Rien n'est encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères

1. **Propositions point par point (RD-3b).** Depuis la transcription ou le compte rendu, l'assistant rend, point d'ordre du jour par
   point, des propositions typées : action, décision, réserve, question. Chacune garde son extrait et son point d'origine.
2. **Ce qui n'a pas été décidé (RD-3d).** Une négation (« lundi non validé »), une hypothèse (« si le budget suit ») ou une date remplacée
   (« mardi, finalement jeudi » → jeudi) arrive « à confirmer » et va dans la section « Points à confirmer » du compte rendu, jamais comme
   décision ou action ferme.
3. **Revue.** Dans la revue de la réunion, Claire accepte, corrige ou écarte chaque proposition ; une réponse mal formée de l'assistant
   est refusée en le disant, sans rien écrire.

## 2. Fichiers attribués

- `src/core/providers/assistants.ts` (`MEETING_ACTIONS_SYSTEM`, `parseMeetingActions`), `src/backend/modules/providers/service.ts`.
- `src/core/contracts/api/recordings.ts` (ajout seul ; seule tranche), `src/core/meetings/minutes.ts` (section des points à confirmer).
- `src/renderer/features/meetings/ReviewPanel.tsx`, `ProposalDialog.tsx`.
- `docs/guide/09-reunions-enregistrements.md`. Essais neufs `mandat-r4*`, jeu « Tablettes » sur assistant simulé.

## 3. Règles

- CTRL-5 avec AP-FINALISATION ; CR-MODELE si `MinutesPanel.tsx` devait être touché (il ne l'est pas sans le demander).
- L'analyse du texte reçu de l'assistant est une fonction pure, essayée sur des réponses correctes, tronquées, hostiles et hors format.
- La qualité réelle de l'extraction en français reste à qualifier (Q12) : dis-le, ne la prétends pas.

## 4. Recette

Unitaire de l'analyse (types, « à confirmer », négation, hypothèse, date remplacée, refus), intégration avec un assistant simulé (jeu
« Tablettes »), e2e : propositions par point, une acceptée, une « à confirmer » lue au compte rendu. Voisins : `assistants*`, `providers*`,
`minutes*`, `meetings*`, `mandat-rd-4g*`, `w3-3-reunion-assistee*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
