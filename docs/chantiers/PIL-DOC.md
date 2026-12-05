# PIL-DOC — Pilotage : guide et commentaires remis à l'état réel

- Chantier inscrit le 2026-12-05 par la coordination (D-282) ; dernière tranche du chantier PIL (pilotage et comptes rendus), clos à
  cette inscription, d'après son bilan de reprise `docs/chantiers/bilans-2026-12-05/PIL.md` (§ 3 A2, D-PIL-6) ; passage CH-311.
  *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- **Niveau 2 : Sonnet 5.5, effort moyen.** Branche `claude/pil-doc`, partie de `claude/orch-sauvegarde`. **UC** : UC-15, UC-19,
  UC-20, UC-22. Passage **CH-311**. En parallèle de CR-MODELE (fichiers disjoints).
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier PIL-DOC`.

## Constat de départ (bilan, vérifié par lecture)

- `docs/guide/05-phases-jalons.md` l. ~186-188 dit « La première est libre ; les suivantes s'appuient sur une **demande de changement
  approuvée** » : faux, une référence de simple constat reste permise (essai `tests/integration/pil-reference-constat.test.ts`). Même
  phrase fausse dans l'en-tête de `src/renderer/features/projects/BaselinesTab.tsx` l. 1-5.
- Le chapitre 5 ne dit rien des boutons absents avec une note (« vous n'avez pas le droit… », PIL-B) ni de la règle « voir tout le
  projet » (PIL-V) ; le chapitre 1 (l. ~86-96) ne décrit pas « Ce qui me concerne » par défaut dans « Mon travail » (PIL-M).

## Fichiers attribués

- `docs/guide/05-phases-jalons.md` (§ « Changements majeurs et références » et une phrase sur les boutons absents et « voir tout le
  projet »)
- `docs/guide/01-installer-demarrer.md` (§ « L'écran d'arrivée : « Mon travail » » seulement)
- `src/renderer/features/projects/BaselinesTab.tsx` (commentaire d'en-tête l. 1-5 seulement)
- nouveau `tests/unit/pil-guide-constat.test.ts`
- ce journal

## Travail

1. Essai **rouge d'abord** (`pil-guide-constat`) : la phrase fausse est absente du chapitre 5 et de l'en-tête de `BaselinesTab.tsx` ;
   la phrase juste (une référence de simple constat est permise ; les suivantes peuvent s'appuyer sur une demande approuvée) est
   présente.
2. Écrire les phrases justes, en mots simples, avec un exemple à prénoms (Marc, projet Alpha). Décrire ce que fait le produit
   aujourd'hui, sans promettre la grille des droits simples (en pause, D-282).
3. Vérifications : `node docs/guide/verifier-guide.mjs`, `npm run typecheck`, vitest (`pil-guide-constat`, `pil-*`). Aucun code de
   comportement changé.

**Jamais** : le registre, `.github/`, un fichier de `src/` hors du commentaire nommé.

## Corrections de la relecture du moment A (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-282.)*

Relecture indépendante (niveau 1, Opus 5.5) : « prête avec corrections » (mineures).

1. **Essai rouge réel** : comparer **après normalisation** (sans `**`, sans les préfixes ` * `, blancs fusionnés, `’` ramené à `'`) ;
   constater l'essai rouge à la tête avant toute correction.
2. **Bornes** : dans le chapitre 5, seulement la puce l. ~186-188 ; témoins à garder verts : `tests/unit/cal-mots-depart.test.ts`
   (l. ~145, lit la phrase voisine « +10 jours de travail » l. ~191), `tests/unit-web/t10-recherche-textes.test.ts` (importe le
   chapitre 1), `tests/unit/bao8-mots-outil.test.ts` (balaie `BaselinesTab.tsx`).
3. **« Ce qui me concerne »** : décrire le comportement **actuel** (choix (b) tant que le propriétaire n'a pas répondu à Q1) : actions
   dont le champ « personne » porte votre nom, réunions dont vous êtes participant, et leurs propositions (`my-work/data.ts` l. ~9-13).
   Ne pas recopier mot pour mot les notes des boutons absents (textes définitifs à EQUIPE-DROITS, B2) ; ne rien dire du cas de
   l'invité (B3).

## Journal
