# Consigne de la tranche suites-libelles (mandat D-288, messages et liens justes, réserves suivies, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-suites-libelles`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/suites-libelles.md`.
- Taille : M (petits points, un commit par point).
- Passage au registre : CH-366.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-lots2.md` (V8-pv-libelles, § 6) et `v8-inventaire-reste.md` (A8, A15) ;
  notes `livraisons/ch-rd.md`, `ch-rd-m.md`, `doc-b3.md`, `l3-5c.md`. Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions** : D-288 ; D-294, D-295 (réserves) ; aucune règle changée hors des textes et de la liaison des réserves suivies.

**Tranches parallèles.** anon-v2 (CH-362), kanban-focus (CH-363), jalons-suites (CH-364), doc-i (CH-365 : `documents.ts` et, dans
`documents/service.ts`, `readNative` et l'export PDF), s21-options (CH-367), seance-points (CH-368). Ne touche pas au contrat
`documents.ts`.

## 1. Points (un commit chacun)

1. **« closez-le »** (`src/backend/modules/docreviews/service.ts`, refus d'un second circuit ouvert, l. 314 environ) → « Clôturez ou retirez
   le circuit ouvert avant d'en ouvrir un autre. » (mots exacts des boutons de l'écran : vérifie-les) ; essais qui citent ce message.
2. **Libellés du catalogue des droits** (`src/core/access/catalog.ts`, deux lignes) : `documents.exportNative` ne dit plus « (DOCX, PDF) »
   seulement (il exporte aussi PPTX et XLSX : vérifie) ; `meetings.slideDeck` ne dit plus « Dériver le PDF d'une présentation jointe » si
   la méthode fait autre chose (vérifie). Les compteurs figés ne changent pas (libellés seulement) ; essais qui citent ces libellés.
3. **Réserves suivies dans le PV de mise en production** (`src/core/documents/library-deliverables.ts`, liste `reserves_suivies`,
   l. 243 environ ; liaison par `src/core/documents/sources.ts` ou `auto-bindings.ts`) : la liste est **remplie** à la génération (réserves
   suivies du projet, avec l'action, son responsable et son échéance), au lieu de « à remplir ». Choix réversible à écrire : alias de la
   liste existante ou version 2 du modèle.
4. **Éléments reliés sur la fiche** (`src/renderer/features/projects/ItemEditor.tsx`, section « Éléments reliés ») : la fiche d'une action
   montre la réserve et la décision qui lui sont reliées (liens `relates` de ch-rd), avec un lien vers chacune.
5. **Phrase du portefeuille** (`src/renderer/features/portfolio/IndicatorsPanel.tsx`) : quand la lecture des points échoue, une phrase le
   dit (suite de l3-5c), au lieu d'un nombre trompeur.
6. **Guide 04** : les trois « lien introuvable » signalés par `node docs/guide/verifier-guide.mjs` (exemples en code) corrigés.
7. **Événement de génération** (`src/backend/modules/documents/service.ts`, l'appel `this.record(..., 'generated', ...)` seulement) : si la
   note de doc-b3 relève un texte de Journal inexact, corrige-le ; sinon dis « rien à faire ».

**Lignes couvertes.** L2.3-c (suite ch-rd-m), CH-RD (suites), suites des vagues 2, 5 et 7 bis. UC-14, UC-16, UC-22.

## 2. Fichiers attribués

Ceux nommés au § 1, **parties nommées seulement** ; essais neufs `tests/unit*/mandat-suites-libelles*.test.ts`,
`tests/integration/mandat-suites-libelles*.test.ts` ; attentes nommées des essais existants qui citent un texte changé ;
`docs/guide/04-projets-vues.md` (liens) ; une phrase du guide 07 au besoin ; la phrase pour le guide 08 (tenu par doc-i) va dans ta
note ; note.

## 3. Règles et passages

- Un texte changé est cherché partout (`grep`) : écran, essais, guides. Aucune règle de droit, aucun compteur changé.
- `catalog.ts` est un fichier commun : deux lignes seulement (annonce P-6 à EQUIPE-DROITS, en pause).
- Passages : tout essai existant hors de tes fichiers devenu faux, avec l'attente exacte.

## 5. Recette

Un essai par point (rouge d'abord quand c'est un comportement : points 3, 4, 5). Voisins : `mandat-ch-rd*`, `mandat-doc-b*`,
`mandat-l3-5c*`, `bao21-*`, `equipe-droits-*`, `documents*` ; `node docs/guide/verifier-guide.mjs` sans « lien introuvable ».

## 6. Contrat, migration, droit, taille

Aucun contrat, aucune migration, aucun droit. **Taille : M.**

## Fin

1. Rejoue le § 5, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Écris ta note (points, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
