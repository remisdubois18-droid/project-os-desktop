# Consigne de la tranche suites-cr (mandat D-288, suites des réponses du propriétaire Q6 à Q8, vague 12)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/suites-cr.md`. Taille : M (trois étapes, un commit chacune). Registre : CH-392.
- Source : `livraisons/tablettes-e2e.md` (R1, B1, B2 ; questions Q-TAB-1 à 3) et `docs/DECISIONS.md` D-310 (Q6, Q7, Q8). Lis aussi
  `livraisons/envois.md` (« Reprendre ces destinataires ») et `livraisons/heures.md`. Cette consigne prévaut.

**Tranches parallèles (vague 12).** suites-cr (CH-392) et x-c-titre (CH-393) : fichiers disjoints. Ne touche à aucun fichier attribué à
l'autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 12 »). Rappel du propriétaire (2026-12-10) : Project OS est un logiciel
local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de l'application (`src/backend`). Rien n'est
encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères (décisions du propriétaire, D-310)

1. **Adresse d'un participant (Q6).** Claire peut noter, **facultativement**, l'adresse d'un participant de réunion. À l'envoi du compte
   rendu, un geste « Ajouter les participants » remplit les destinataires avec les adresses connues, et dit en mots combien de
   participants n'ont pas d'adresse. Aucune adresse n'est exigée ; un participant sans adresse reste valable partout.
2. **Réserve levée dite au compte rendu (Q7).** Quand une réserve inscrite à l'ordre du jour est levée pendant la réunion (depuis la
   liste ou depuis le point), le brouillon du compte rendu **propose** une ligne « Réserve <titre> levée le <date> » à cet endroit.
   C'est une proposition du brouillon, modifiable et supprimable comme le reste ; rien n'est écrit sans que Claire publie.
3. **Correction d'un compte rendu passé (Q8).** Corriger le compte rendu d'une réunion passée (coquille, phrase) **garde l'état des
   réserves et des éléments liés au jour de la réunion** : une levée faite plus tard ne retire pas la réserve des « Réserves ouvertes »
   du compte rendu de ce jour-là. La version 2 publiée dit l'état du jour de la réunion ; si l'état a changé depuis, Claire le lit en
   mots (sans être forcée de régénérer). Rejoue le constat B2 de tablettes-e2e : il doit passer de « constat » à « attendu vérifié ».

## 2. Fichiers attribués

- `src/core/contracts/api/meetings.ts` (ajout seul ; seule tranche), migrations réunions (`src/backend/modules/meetings/migrations.ts`,
  une migration nouvelle, empreinte dans ta note pour la coordination), `src/backend/modules/meetings/service.ts`,
  `src/core/meetings/minutes.ts` et le lecteur des sections liées du brouillon (déclare-le s'il est ailleurs, la coordination l'attribue).
- `src/renderer/features/meetings/Participants.tsx`, `MinutesPanel.tsx`, `MinutesRegenerateConflicts.tsx`,
  `src/renderer/components/send-by-mail/SendByMail.tsx` et `MeetingSends.tsx` (le geste « Ajouter les participants » seulement).
- `tests/e2e/mandat-l2bis-tablettes.spec.ts` (constats B1 et B2 seulement : remplacer l'annotation par l'attente). Essais neufs
  `mandat-suites-cr*`. Phrases des guides 09 et 12 dans ta note.

## 3. Règles

- L'export anonymisé : classe chaque colonne nouvelle dans `tests/integration/sav-anon-inventaire.test.ts` (l'adresse est une donnée
  personnelle : elle est retirée de l'export anonymisé). Indique le classement dans ta note ; la coordination l'intègre.
- Les droits : une adresse se lit et s'écrit avec les droits des participants ; aucune adresse dans le journal en clair.
- L'état « du jour de la réunion » se lit de ce qui est déjà gardé (historique, instantané de génération) ; s'il faut garder plus, une
  seule petite table ou colonne, décrite dans ta note.

## 4. Recette

Intégration (adresse facultative, ajout aux destinataires, ligne proposée à la levée, correction d'un CR passé qui garde l'état du jour),
e2e des trois gestes dans l'interface, et `mandat-l2bis-tablettes` vert. Voisins : `mandat-envois*`, `meetings*`, `mandat-r1-*`,
`mandat-heures*`, `sav-anon*`, `minutes*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
